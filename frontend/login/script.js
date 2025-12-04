/* frontend/login/script.js */

// 1. IMPORTURI
import { auth, db, googleProvider } from './firebase-config.js';
import { 
    signInWithPopup, 
    signInWithEmailAndPassword, 
    createUserWithEmailAndPassword, 
    signInAnonymously, 
    signOut 
} from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";
import { doc, getDoc, setDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";

console.log("Login Script: Force Light Mode on Entry ☀️🛡️");

document.addEventListener('DOMContentLoaded', async () => {

    // ============================================================
    // A. RESETARE NUCLEARĂ & FORȚARE LIGHT MODE
    // ============================================================
    console.log("🧹 Execut Resetare Totală...");
    
    // 1. Logout Firebase (ca să nu intre singur)
    if(auth) await signOut(auth);

    // 2. Ștergere COMPLETĂ LocalStorage (uităm tot ce știa browserul)
    localStorage.clear(); 
    
    // 3. FORȚARE VIZUALĂ PE LIGHT MODE (Ignorăm Windows-ul)
    // Scoatem atributul 'data-theme' -> CSS-ul revine la default (Light)
    document.documentElement.removeAttribute('data-theme');
    
    // Ștergem orice stil calculat (gradient, culori) rămas agățat
    document.documentElement.style = "";
    document.body.style = "";
    document.body.className = "";

    // 4. Resetare ThemeManager în memorie (ca să nu aplice nimic automat)
    if (window.ThemeProvider) {
        window.ThemeProvider.currentTheme = 'light'; // Îl forțăm pe Light
        window.ThemeProvider.currentUser = null;
        // Re-aplicăm light mode explicit prin manager
        if(typeof window.ThemeProvider.setThemeMode === 'function') {
            window.ThemeProvider.setThemeMode('light', false);
        }
    }
    console.log("✨ Gata! Ecran curat (Light Mode).");
    // ============================================================

    // B. ELEMENTE UI
    const socialLoginView = document.getElementById('social-login-view');
    const emailFormView = document.getElementById('email-form-view');
    const subtitle = document.getElementById('subtitle');
    const loader = document.getElementById('loader');
    const errorMessage = document.getElementById('error-message');

    function showLoader(show) { if(loader) show ? loader.classList.remove('hidden') : loader.classList.add('hidden'); }
    function showError(msg) { if(errorMessage) { errorMessage.innerText = msg; errorMessage.style.display = 'block'; } else alert(msg); }

    // --- DETECTARE LOCAȚIE ---
    async function detectLocationAndDefaults() {
        try {
            const response = await fetch('https://ipapi.co/json/');
            const data = await response.json();
            const detectedData = {
                country: data.country_name || "United States",
                country_code: data.country_code || "US",
                currency: data.currency || "USD",
                language: "en"
            };
            if (data.country_code === 'RO' || data.country_code === 'MD') detectedData.language = 'ro';
            return detectedData;
        } catch (error) {
            return { country: "United States", country_code: "US", currency: "USD", language: "en" };
        }
    }

    // --- GENERATOR NUME ---
    function generateRandomName() {
        const adjs = ['Swift', 'Cosmic', 'Bold', 'Lazy', 'Happy'];
        const nouns = ['Panda', 'Tiger', 'Eagle', 'Fox', 'Wolf'];
        return adjs[Math.floor(Math.random()*adjs.length)] + nouns[Math.floor(Math.random()*nouns.length)] + Math.floor(Math.random()*1000);
    }

    // --- LOGICA PROFIL ---
    async function createOrUpdateUserProfile(user) {
        console.log("Processing user:", user.uid);
        const userRef = doc(db, "users", user.uid);
        const settingsRef = doc(db, "user_settings", user.uid);
        
        try {
            // A. Profil
            const userSnap = await getDoc(userRef);
            if (!userSnap.exists()) {
                let name = "Utilizator Nou";
                let photoUrl = 'https://firebasestorage.googleapis.com/v0/b/vibelink3-888ba.appspot.com/o/default_profile_pic.png?alt=media';
                if (user.isAnonymous) name = generateRandomName();
                else if (user.displayName) name = user.displayName;
                if (user.photoURL) photoUrl = user.photoURL;

                await setDoc(userRef, {
                    uid: user.uid,
                    email: user.email || null,
                    name: name,
                    photoUrl: photoUrl,
                    createdAt: serverTimestamp(),
                    is2FAEnabled: false
                });
            }

            // B. Setări (Dacă nu există, le generăm; dacă există, le aplicăm)
            const settingsSnap = await getDoc(settingsRef);
            if (!settingsSnap.exists()) {
                console.log("⚠️ Setări lipsă! Generăm defaults...");
                const defaults = await detectLocationAndDefaults();

                await setDoc(settingsRef, {
                    language: defaults.language,
                    currency: defaults.currency,
                    country: defaults.country,
                    country_code: defaults.country_code,
                    auto_detected: true,
                    repaired_at: serverTimestamp()
                });

                localStorage.setItem('appLang', defaults.language);
                localStorage.setItem('appCurrency', defaults.currency);
                localStorage.setItem('appCountryCode', defaults.country_code);
            } else {
                const saved = settingsSnap.data();
                console.log("📥 Setări descărcate:", saved);
                if (saved.language) localStorage.setItem('appLang', saved.language);
                if (saved.currency) localStorage.setItem('appCurrency', saved.currency);
                if (saved.country_code) localStorage.setItem('appCountryCode', saved.country_code);
            }

        } catch (error) {
            console.error("❌ Eroare:", error);
            showError("DB Error: " + error.message);
        }
    }

    // --- HANDLERS ---
    const handleLogin = async (method) => {
        showLoader(true);
        try {
            let result;
            if (method === 'anon') result = await signInAnonymously(auth);
            else if (method === 'google') {
                googleProvider.setCustomParameters({ prompt: 'select_account' });
                result = await signInWithPopup(auth, googleProvider);
            }
            await createOrUpdateUserProfile(result.user);
            window.location.href = '../app/app.html';
        } catch(e) { showError(e.message); showLoader(false); }
    };

    const handleEmailAuth = async (e) => {
        e.preventDefault();
        const email = document.getElementById('email').value;
        const pass = document.getElementById('password').value;
        showLoader(true);
        try {
            const isLogin = document.getElementById('form-submit-btn').innerText.includes('Log');
            let result = isLogin ? await signInWithEmailAndPassword(auth, email, pass) : await createUserWithEmailAndPassword(auth, email, pass);
            await createOrUpdateUserProfile(result.user);
            window.location.href = '../app/app.html';
        } catch(e) { showError(e.message); showLoader(false); }
    };

    // --- LISTENERS ---
    document.getElementById('anonymous-signin-btn')?.addEventListener('click', () => handleLogin('anon'));
    document.getElementById('google-signin-btn')?.addEventListener('click', () => handleLogin('google'));
    document.getElementById('email-form')?.addEventListener('submit', handleEmailAuth);
    
    document.getElementById('email-signin-btn')?.addEventListener('click', () => { socialLoginView.classList.add('hidden'); emailFormView.classList.remove('hidden'); });
    document.getElementById('back-to-social-btn')?.addEventListener('click', () => { emailFormView.classList.add('hidden'); socialLoginView.classList.remove('hidden'); });
    document.getElementById('toggle-mode-btn')?.addEventListener('click', (e) => {
        e.preventDefault();
        const btn = document.getElementById('form-submit-btn');
        const isLogin = btn.innerText.includes('Log');
        document.getElementById('subtitle').innerText = isLogin ? 'Register with Email' : 'Log in with Email';
        btn.innerText = isLogin ? 'Register' : 'Log In';
        e.target.innerText = isLogin ? 'Already have an account? Log In' : "Don't have an account? Register";
    });
});