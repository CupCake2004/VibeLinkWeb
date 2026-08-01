import { auth } from './firebase-config.js';
import {
    applyActionCode,
    checkActionCode,
    confirmPasswordReset,
    verifyPasswordResetCode
} from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";

const EMAIL_CHANGE_PENDING_KEY =
    "vibelink_email_change_pending";
const EMAIL_CHANGE_CHANNEL_NAME =
    "vibelink_email_change";
const PENDING_SECURITY_ACTIONS_KEY =
    "vibelink_pending_security_actions";

function createSecuritySourceEventId(prefix) {
    const randomId = window.crypto?.randomUUID?.() ||
        `${Date.now()}-${Math.random().toString(36).slice(2)}`;

    return `${prefix}:${randomId}`;
}

function queuePendingSecurityAction(type, email) {
    const normalizedEmail = String(email || "")
        .trim()
        .toLowerCase();

    if (!normalizedEmail) {
        return;
    }

    try {
        const stored = JSON.parse(
            localStorage.getItem(PENDING_SECURITY_ACTIONS_KEY) || "[]"
        );
        const actions = Array.isArray(stored) ? stored : [];

        actions.push({
            type,
            email: normalizedEmail,
            sourceEventId: createSecuritySourceEventId(type),
            createdAt: Date.now(),
        });

        localStorage.setItem(
            PENDING_SECURITY_ACTIONS_KEY,
            JSON.stringify(actions.slice(-10))
        );
    } catch (error) {
        console.error(
            "Pending security action could not be saved.",
            error
        );
    }
}

function notifyOpenVibeLinkTabs(
    channelType,
    windowType
) {
    if ("BroadcastChannel" in window) {
        const channel =
            new BroadcastChannel(
                EMAIL_CHANGE_CHANNEL_NAME
            );

        channel.postMessage({
            type: channelType,
        });

        channel.close();
    }

    if (
        window.opener &&
        !window.opener.closed
    ) {
        window.opener.postMessage(
            {
                type: windowType,
            },
            window.location.origin
        );
    }
}

function markEmailChangeConfirmed(
    confirmedEmail
) {
    try {
        const pendingChange =
            JSON.parse(
                localStorage.getItem(
                    EMAIL_CHANGE_PENDING_KEY
                ) || "null"
            );

        if (
            !pendingChange?.uid ||
            !pendingChange?.newEmail ||
            pendingChange.newEmail
                .trim()
                .toLowerCase() !==
                String(confirmedEmail || "")
                    .trim()
                    .toLowerCase()
        ) {
            return false;
        }

        localStorage.setItem(
            EMAIL_CHANGE_PENDING_KEY,
            JSON.stringify({
                ...pendingChange,
                status: "confirmed",
                confirmedAt: Date.now(),
            })
        );

        notifyOpenVibeLinkTabs(
            "email-change-confirmed",
            "vibelink:email-change-confirmed"
        );

        return true;
    } catch (error) {
        console.error(
            "Email change confirmation state could not be saved.",
            error
        );

        return false;
    }
}

document.addEventListener('DOMContentLoaded', async () => {
    const urlParams = new URLSearchParams(window.location.search);
    const mode = urlParams.get('mode');
    const actionCode = urlParams.get('oobCode');

    const loader = document.getElementById('action-loader');
    const resetView = document.getElementById('reset-password-view');
    const successView = document.getElementById('action-success-view');
    const actionTitle = document.getElementById('action-title');
    let resetPasswordEmail = "";

    function showToast(message, type = 'error') {
        const container = document.getElementById('toast-container');
        if (!container) return;

        const toast = document.createElement('div');
        toast.className = `custom-toast ${type}`;
        let iconClass = type === 'success' ? 'fa-circle-check' : 'fa-circle-exclamation';

        toast.innerHTML = `
            <div class="toast-icon-wrap">
                <i class="fa-solid ${iconClass}"></i>
            </div>
            <div class="toast-text-wrap">
                <span class="toast-title">${message}</span>
            </div>
        `;
        container.appendChild(toast);
        requestAnimationFrame(() => setTimeout(() => toast.classList.add('show'), 10));
        setTimeout(() => {
            toast.classList.remove('show');
            toast.addEventListener('transitionend', () => toast.remove());
        }, 4000);
    }

    if (!mode || !actionCode) {
        showToast("Invalid or corrupted link parameters.", "error");
        document.getElementById('loader-text').innerText = "Verification failed.";
        return;
    }

    switch (mode) {
        case 'resetPassword':
            handleResetPasswordMode();
            break;
        case 'verifyEmail':
            handleVerifyEmailMode();
            break;
        case 'verifyAndChangeEmail':
            handleVerifyAndChangeEmailMode();
            break;
        default:
            loader.classList.add('hidden');
            showToast("Unsupported configuration query mode.", "error");
            break;
    }

    async function handleResetPasswordMode() {
        actionTitle.innerText = "Reset Your Password";
        try {
            resetPasswordEmail = await verifyPasswordResetCode(
                auth,
                actionCode
            );
            loader.classList.add('hidden');
            resetView.classList.remove('hidden');
            setupPasswordStrengthEngine();
        } catch (e) {
            loader.classList.add('hidden');
            showToast("The link has expired or has already been used.", "error");
        }
    }

    async function handleVerifyEmailMode() {
        actionTitle.innerText = "Verifying Account";
        try {
            const actionInfo = await checkActionCode(
                auth,
                actionCode
            );
            await applyActionCode(auth, actionCode);
            queuePendingSecurityAction(
                "email_verified",
                actionInfo?.data?.email
            );
            notifyOpenVibeLinkTabs(
                "email-verification-complete",
                "vibelink:email-verification-complete"
            );

            loader.classList.add('hidden');
            successView.classList.remove('hidden');
            document.getElementById('success-title').innerText = "Account Activated!";
            document.getElementById('success-desc').innerText = "Your email has been verified. You can now close this tab or return to the app.";
            showToast("Email verified successfully!", "success");
        } catch (e) {
            loader.classList.add('hidden');
            showToast("Verification code is invalid or expired.", "error");
        }
    }

    async function handleVerifyAndChangeEmailMode() {
        actionTitle.innerText = "Confirming Your New Email";

        let actionApplied = false;

        try {
            const actionInfo =
                await checkActionCode(
                    auth,
                    actionCode
                );

            await applyActionCode(auth, actionCode);
            actionApplied = true;

            markEmailChangeConfirmed(
                actionInfo?.data?.email
            );

            loader.classList.add('hidden');
            successView.classList.remove('hidden');
            document.getElementById('success-title').innerText =
                "Email Address Changed!";
            document.getElementById('success-desc').innerText =
                "Your new address is active. Return to the open VibeLink tab to update the email card.";
            showToast("Email address changed successfully!", "success");
        } catch (error) {
            console.error(
                "Email address change confirmation failed.",
                error
            );

            loader.classList.add('hidden');

            if (actionApplied) {
                successView.classList.remove('hidden');
                document.getElementById('success-title').innerText =
                    "Email Address Changed!";
                document.getElementById('success-desc').innerText =
                    "The new address is active. Return to the open VibeLink tab and check the verification status.";
                showToast(
                    "Return to VibeLink to refresh the email card.",
                    "success"
                );

                return;
            }

            document.getElementById('loader-text').innerText =
                "Email change failed.";
            showToast(
                "The email change link is invalid, expired, or the address is no longer available.",
                "error"
            );
        }
    }

    function setupPasswordStrengthEngine() {
        const passInput = document.getElementById('action-new-password');
        const confirmInput = document.getElementById('action-confirm-password');
        const form = document.getElementById('reset-password-form');
        
        const strengthContainer = document.getElementById('password-strength-container');
        const strengthFill = document.getElementById('strength-fill');
        const critLength = document.getElementById('crit-length');
        const critUpper = document.getElementById('crit-upper');
        const critLower = document.getElementById('crit-lower');
        const critNumber = document.getElementById('crit-number');

        passInput.addEventListener('input', () => {
            const val = passInput.value;
            let score = 0;
            if (val === '') {
                strengthContainer.classList.add('hidden');
                return;
            }
            strengthContainer.classList.remove('hidden');

            const lenTest = /.{6,}/.test(val);
            const upperTest = /[A-Z]/.test(val);
            const lowerTest = /[a-z]/.test(val);
            const numSymTest = /[0-9\W_]/.test(val);

            critLength.className = lenTest ? 'valid' : 'invalid'; if (lenTest) score++;
            critUpper.className = upperTest ? 'valid' : 'invalid'; if (upperTest) score++;
            critLower.className = lowerTest ? 'valid' : 'invalid'; if (lowerTest) score++;
            critNumber.className = numSymTest ? 'valid' : 'invalid'; if (numSymTest) score++;

            if (score === 1) { strengthFill.style.width = '25%'; strengthFill.style.backgroundColor = '#F44336'; }
            else if (score === 2) { strengthFill.style.width = '50%'; strengthFill.style.backgroundColor = '#FF9800'; }
            else if (score === 3) { strengthFill.style.width = '75%'; strengthFill.style.backgroundColor = '#FFEB3B'; }
            else if (score === 4) { strengthFill.style.width = '100%'; strengthFill.style.backgroundColor = '#4CAF50'; }
            else { strengthFill.style.width = '0%'; }
        });

        // Setup show/hide toggle behaviors for input elements
        document.querySelectorAll('.toggle-pass-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.preventDefault();
                const input = btn.closest('.password-wrapper').querySelector('input');
                const icon = btn.querySelector('i');
                if (input.type === 'password') {
                    input.type = 'text';
                    icon.className = 'fa-solid fa-eye-slash';
                } else {
                    input.type = 'password';
                    icon.className = 'fa-solid fa-eye';
                }
            });
        });

        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            const val = passInput.value;
            const confirmVal = confirmInput.value;

            if (!/.{6,}/.test(val) || !/[A-Z]/.test(val) || !/[a-z]/.test(val) || !/[0-9\W_]/.test(val)) {
                showToast("Please check the password requirements marked in red.", "error");
                return;
            }

            if (val !== confirmVal) {
                showToast("Passwords do not match.", "error");
                return;
            }

            resetView.classList.add('hidden');
            loader.classList.remove('hidden');
            document.getElementById('loader-text').innerText = "Updating password...";

            try {
                await confirmPasswordReset(auth, actionCode, val);
                queuePendingSecurityAction(
                    "password_reset_completed",
                    resetPasswordEmail
                );
                loader.classList.add('hidden');
                successView.classList.remove('hidden');
                document.getElementById('success-title').innerText = "Password Updated!";
                document.getElementById('success-desc').innerText = "Your password has been changed successfully. Redirecting to login page...";
                showToast("Password updated successfully!", "success");
                
                setTimeout(() => {
                    window.location.href = 'index.html';
                }, 4000);
            } catch (err) {
                loader.classList.add('hidden');
                resetView.classList.remove('hidden');
                showToast("Failed to update password. Link might be stale.", "error");
            }
        });
    }
});
