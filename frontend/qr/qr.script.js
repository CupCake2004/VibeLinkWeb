import { auth, db } from '../login/firebase-config.js';
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";
import { doc, getDoc } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";

console.log("QR Code Script Loaded");

let currentUsername = "user";
let currentColor    = ""; 
let cardBgColor     = "";
let isDarkTheme     = false;
let qrInstance      = null;

const loadQRCodeLibrary = () => {
    return new Promise((resolve) => {
        if (window.QRCode) {
            resolve();
            return;
        }
        const script = document.createElement('script');
        script.src = "https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js";
        script.onload = () => resolve();
        document.head.appendChild(script);
    });
};

// The app opens a profile from ?profile=<uid> (same link as "Share profile");
// vibelink.app is not this app's domain.
const buildProfileURL = () => {
    const url = new URL('/app/app.html', window.location.origin);
    const uid = auth.currentUser?.uid;
    if (uid) url.searchParams.set('profile', uid);
    return url.href;
};

const determineThemeColors = () => {
    const currentThemeMode = localStorage.getItem('appTheme') || localStorage.getItem('themeMode');
    isDarkTheme = (currentThemeMode === 'dark') || document.body.classList.contains('dark-mode') || document.documentElement.getAttribute('data-theme') === 'dark';

    const qrContainer = document.querySelector('.qr-main-container');
    if (qrContainer) {
        if (isDarkTheme) {
            qrContainer.classList.add('qr-dark-active');
        } else {
            qrContainer.classList.remove('qr-dark-active');
        }
    }
    
    cardBgColor = isDarkTheme ? '#1a1a1a' : '#ffffff';
    const defaultFgColor = isDarkTheme ? '#ffffff' : '#1a1a2e';

    const defaultDot = document.getElementById('default-color-dot');
    if (defaultDot) {
        defaultDot.style.background = defaultFgColor;
    }

    if (!currentColor || currentColor === "#1a1a2e" || currentColor === "#ffffff" || currentColor === defaultFgColor) {
        currentColor = defaultFgColor;
    }
};

const generateQR = (url, color) => {
    const qrBox = document.getElementById('qr-code-box');
    if (!qrBox) return;

    qrBox.innerHTML = '';
    qrInstance = null;

    qrInstance = new QRCode(qrBox, {
        text: url,
        width: 180,
        height: 180,
        colorDark: color, 
        colorLight: cardBgColor, 
        correctLevel: QRCode.CorrectLevel.H 
    });
};

const updateColor = (color) => {
    if (color === 'default') {
        currentColor = isDarkTheme ? '#ffffff' : '#1a1a2e';
    } else {
        currentColor = color;
    }

    const usernameEl = document.getElementById('qr-username');
    if (usernameEl) {
        usernameEl.style.color = currentColor;
    }

    generateQR(buildProfileURL(currentUsername), currentColor);

    document.querySelectorAll('.color-dot').forEach(dot => {
        dot.classList.toggle('active', dot.dataset.color === color || (color === 'default' && dot.id === 'default-color-dot'));
    });
};

const downloadQR = () => {
    const qrBox = document.getElementById('qr-code-box');
    if (!qrBox) return;
    
    const canvas = qrBox.querySelector('canvas');
    if (!canvas) return;

    const SIZE = 220;
    const PADDING = 20;
    const out = document.createElement('canvas');
    out.width = SIZE;
    out.height = SIZE + 40; 

    const ctx = out.getContext('2d');

    ctx.fillStyle = cardBgColor;
    if (ctx.roundRect) {
        ctx.roundRect(0, 0, out.width, out.height, 16);
    } else {
        ctx.fillRect(0, 0, out.width, out.height);
    }
    ctx.fill();

    ctx.drawImage(canvas, PADDING, PADDING, SIZE - PADDING * 2, SIZE - PADDING * 2);

    ctx.fillStyle = currentColor;
    ctx.font = 'bold 16px Outfit, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(currentUsername.toUpperCase(), out.width / 2, SIZE + 24);

    const link = document.createElement('a');
    link.download = `vibelink-qr-${currentUsername}.png`;
    link.href = out.toDataURL('image/png');
    link.click();
};

export const initQRView = async () => {
    await loadQRCodeLibrary();

    setTimeout(() => {
        determineThemeColors();

        const usernameEl = document.getElementById('qr-username');
        const colorPicker = document.getElementById('color-picker');
        const downloadBtn = document.getElementById('download-btn');
        const backBtn = document.getElementById('qr-back-btn');

        if (!usernameEl) return;

        onAuthStateChanged(auth, async (user) => {
            if (!user) return;

            try {
                const profileRef = doc(db, "users_profile", user.uid);
                const profileSnap = await getDoc(profileRef);

                if (profileSnap.exists()) {
                    const data = profileSnap.data();
                    currentUsername = data.name || data.username || user.email?.split('@')[0] || "user";
                } else {
                    currentUsername = user.email?.split('@')[0] || "user";
                }
            } catch (err) {
                console.error("Failed to fetch profile:", err);
                currentUsername = user.email?.split('@')[0] || "user";
            }

            usernameEl.textContent = currentUsername.toUpperCase();
            usernameEl.style.color = currentColor;
            generateQR(buildProfileURL(currentUsername), currentColor);
        });

        const themeObserver = new MutationObserver(() => {
            determineThemeColors();
            if (usernameEl && usernameEl.textContent !== "LOADING...") {
                usernameEl.style.color = currentColor;
                generateQR(buildProfileURL(currentUsername), currentColor);
            }
        });
        themeObserver.observe(document.body, { attributes: true, attributeFilter: ['class'] });
        themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class'] });

        if (colorPicker) {
            const newPicker = colorPicker.cloneNode(true);
            colorPicker.parentNode.replaceChild(newPicker, colorPicker);
            newPicker.addEventListener('click', (e) => {
                const dot = e.target.closest('.color-dot');
                if (!dot) return;
                updateColor(dot.dataset.color);
            });
        }

        if (downloadBtn) {
            const newDownloadBtn = downloadBtn.cloneNode(true);
            downloadBtn.parentNode.replaceChild(newDownloadBtn, downloadBtn);
            newDownloadBtn.addEventListener('click', downloadQR);
        }

        if (backBtn) {
            const newBackBtn = backBtn.cloneNode(true);
            backBtn.parentNode.replaceChild(newBackBtn, backBtn);
            newBackBtn.addEventListener('click', () => {
                const profilView = document.getElementById('profil-view');
                if (profilView) {
                    profilView.removeAttribute('data-loaded');
                }
                const profileBtn = document.querySelector('.nav-action[data-page="profil"]');
                if (profileBtn) profileBtn.click();
            });
        }
    }, 100);
};

window.initQRView = initQRView;