import { auth } from './firebase-config.js';
import { verifyPasswordResetCode, confirmPasswordReset, applyActionCode } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";

document.addEventListener('DOMContentLoaded', async () => {
    const urlParams = new URLSearchParams(window.location.search);
    const mode = urlParams.get('mode');
    const actionCode = urlParams.get('oobCode');

    const loader = document.getElementById('action-loader');
    const resetView = document.getElementById('reset-password-view');
    const successView = document.getElementById('action-success-view');
    const actionTitle = document.getElementById('action-title');

    function showToast(message, type = 'error') {
        const container = document.getElementById('toast-container');
        if (!container) return;

        const toast = document.createElement('div');
        toast.className = `custom-toast ${type}`;
        let iconClass = type === 'success' ? 'fa-circle-check' : 'fa-circle-exclamation';
        let color = type === 'success' ? '#34c759' : '#ff3b30';

        toast.innerHTML = `
            <div class="toast-icon-wrap" style="background: ${color}20;">
                <i class="fa-solid ${iconClass}" style="color: ${color}; filter: drop-shadow(0 0 5px ${color});"></i>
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
        default:
            showToast("Unsupported configuration query mode.", "error");
            break;
    }

    async function handleResetPasswordMode() {
        actionTitle.innerText = "Reset Your Password";
        try {
            await verifyPasswordResetCode(auth, actionCode);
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
            await applyActionCode(auth, actionCode);
            loader.classList.add('hidden');
            successView.classList.remove('hidden');
            document.getElementById('success-title').innerText = "Account Activated!";
            document.getElementById('success-desc').innerText = "Your email has been verified. You can now close this tab or return to the app.";
            showToast("Email verified successfully!", "success");
            
            setTimeout(() => {
                window.location.href = 'index.html';
            }, 5000);
        } catch (e) {
            loader.classList.add('hidden');
            showToast("Verification code is invalid or expired.", "error");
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