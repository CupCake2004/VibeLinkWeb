// frontend/profile/qr-code.js

import { auth, db } from '../login/firebase-config.js';
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";
import { doc, getDoc } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";

console.log("QR Code Screen: Init 🔳");

// ─── State ───────────────────────────────────────────────────────────────────
let currentUsername = "user";
let currentColor    = "#1a1a2e";
let qrInstance      = null;

// ─── DOM refs ────────────────────────────────────────────────────────────────
const qrBox      = document.getElementById('qr-code-box');
const usernameEl = document.getElementById('qr-username');
const colorPicker= document.getElementById('color-picker');
const downloadBtn= document.getElementById('download-btn');
const closeBtn   = document.getElementById('close-btn');

// ─── Build the profile URL ───────────────────────────────────────────────────
function buildProfileURL(username) {
    return `https://vibelink.app/${username}`;
}

// ─── Generate (or re-generate) the QR code ──────────────────────────────────
function generateQR(url, color) {
    // Clear previous
    qrBox.innerHTML = '';
    qrInstance = null;

    qrInstance = new QRCode(qrBox, {
        text:           url,
        width:          180,
        height:         180,
        colorDark:      color,
        colorLight:     "#ffffff",
        correctLevel:   QRCode.CorrectLevel.H   // High = room for logo overlay
    });
}

// ─── Update QR color live ────────────────────────────────────────────────────
function updateColor(color) {
    currentColor = color;

    // Update CSS variable for username + icon tint
    document.documentElement.style.setProperty('--qr-color', color);

    // Re-generate QR with new color
    generateQR(buildProfileURL(currentUsername), color);

    // Update active dot
    document.querySelectorAll('.color-dot').forEach(dot => {
        dot.classList.toggle('active', dot.dataset.color === color);
    });
}

// ─── Download QR as PNG ──────────────────────────────────────────────────────
function downloadQR() {
    // qrcodejs renders a canvas inside the box
    const canvas = qrBox.querySelector('canvas');
    if (!canvas) return;

    // Draw a padded white background + QR onto a new canvas
    const SIZE    = 220;
    const PADDING = 20;
    const out     = document.createElement('canvas');
    out.width  = SIZE;
    out.height = SIZE + 40; // extra space for username text

    const ctx = out.getContext('2d');

    // White background
    ctx.fillStyle = '#ffffff';
    ctx.roundRect(0, 0, out.width, out.height, 16);
    ctx.fill();

    // Draw QR
    ctx.drawImage(canvas, PADDING, PADDING, SIZE - PADDING * 2, SIZE - PADDING * 2);

    // Username text
    ctx.fillStyle = currentColor;
    ctx.font      = 'bold 16px Outfit, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(currentUsername.toUpperCase(), out.width / 2, SIZE + 24);

    // Trigger download
    const link    = document.createElement('a');
    link.download = `vibelink-qr-${currentUsername}.png`;
    link.href     = out.toDataURL('image/png');
    link.click();
}

// ─── Firebase: fetch username from users_profile ─────────────────────────────
onAuthStateChanged(auth, async (user) => {
    if (!user) {
        // Not logged in — go back to login
        window.location.href = '../login/index.html';
        return;
    }

    try {
        const profileRef  = doc(db, "users_profile", user.uid);
        const profileSnap = await getDoc(profileRef);

        if (profileSnap.exists()) {
            const data = profileSnap.data();
            // Prefer 'name' field (as set in login/script.js)
            currentUsername = data.name || data.username || user.email?.split('@')[0] || "user";
        } else {
            currentUsername = user.email?.split('@')[0] || "user";
        }
    } catch (err) {
        console.error("❌ Failed to fetch profile:", err);
        currentUsername = user.email?.split('@')[0] || "user";
    }

    // Render username label
    usernameEl.textContent = currentUsername.toUpperCase();

    // Generate initial QR
    generateQR(buildProfileURL(currentUsername), currentColor);
});

// ─── Color picker clicks ─────────────────────────────────────────────────────
colorPicker.addEventListener('click', (e) => {
    const dot = e.target.closest('.color-dot');
    if (!dot) return;
    updateColor(dot.dataset.color);
});

// ─── Download click ──────────────────────────────────────────────────────────
downloadBtn.addEventListener('click', downloadQR);

// ─── Close button ────────────────────────────────────────────────────────────
closeBtn.addEventListener('click', () => {
    // Go back to profile (adjust path to match your app structure)
    history.back();
});