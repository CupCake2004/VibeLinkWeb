/* frontend/login/script.js */

// 1. IMPORTURI
import { auth, db, googleProvider } from './firebase-config.js';
import { 
    signInWithPopup,
    signInWithEmailAndPassword,
    createUserWithEmailAndPassword,
    signInAnonymously,
    signOut,
    onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";

import { 
    doc, 
    getDoc, 
    setDoc, 
    serverTimestamp 
} from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";

console.log("Login Script: Robust Logic Update 🛡️🌍");

document.addEventListener('DOMContentLoaded', async () => {

    // ============================================================
    // A. RESETARE NUCLEARĂ (Curățenie la start)
    // ============================================================
    console.log("🧹 Execut Resetare Totală...");
    
    // 1. Logout Firebase
    if(auth) await signOut(auth);

    // 2. Ștergere LocalStorage
    localStorage.clear(); 
    
    // 3. Resetare Vizuală (CSS)
    document.documentElement.removeAttribute('data-theme');
    document.documentElement.style = "";
    document.body.style = "";
    document.body.className = "";

    // 4. Resetare ThemeManager (memorie)
    if (window.ThemeProvider) {
        window.ThemeProvider.currentTheme = 'light';
        window.ThemeProvider.currentUser = null;
    }
    console.log("✨ Gata pentru user nou.");
    // ============================================================

    // B. ELEMENTE UI
    const socialLoginView = document.getElementById('social-login-view');
    const emailFormView = document.getElementById('email-form-view');
    const subtitle = document.getElementById('subtitle');
    const loader = document.getElementById('loader');
    const errorMessage = document.getElementById('error-message');

    function showLoader(show) {
        if(loader) show ? loader.classList.remove('hidden') : loader.classList.add('hidden');
    }
    
    function showError(msg) {
        if(errorMessage) {
            errorMessage.innerText = msg;
            errorMessage.style.display = 'block';
        } else {
            alert(msg);
        }
    }

    // --- C. DETECTARE AUTOMATĂ LOCAȚIE & SETĂRI ---
    async function detectLocationAndDefaults() {
        try {
            console.log("🌍 Detecting user location...");
            const response = await fetch('https://ipapi.co/json/');
            const data = await response.json();

            const detectedData = {
                country: data.country_name || "United States",
                country_code: data.country_code || "US",
                currency: data.currency || "USD",
                language: "en"
            };

            // Logică simplă pentru limba Română
            if (data.country_code === 'RO' || data.country_code === 'MD') {
                detectedData.language = 'ro';
            }

            console.log("📍 Detectat:", detectedData);
            return detectedData;
        } catch (error) {
            console.warn("⚠️ Fallback location (API block/error):", error);
            return {
                country: "United States",
                country_code: "US",
                currency: "USD",
                language: "en"
            };
        }
    }

    // --- D. GENERATOR NUME ANONIM ---
    function generateRandomName() {
        const adjs = ['Swift', 'Cosmic', 'Bold', 'Lazy', 'Happy'];
        const nouns = ['Panda', 'Tiger', 'Eagle', 'Fox', 'Wolf'];
        return adjs[Math.floor(Math.random()*adjs.length)] + nouns[Math.floor(Math.random()*nouns.length)] + Math.floor(Math.random()*1000);
    }

    // --- E. LOGICA CENTRALĂ DE PROFIL ȘI SETĂRI (BLINDATĂ) ---
    async function createOrUpdateUserProfile(user) {
        console.log("Processing user:", user.uid);
        const userRef = doc(db, "users", user.uid);
        const settingsRef = doc(db, "users", user.uid, "user_settings", "general");
        
        try {
            // 1. Verificăm Profilul Principal (Există Userul?)
            const userSnap = await getDoc(userRef);
            if (!userSnap.exists()) {
                console.log("🆕 User Nou - Creăm profil...");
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
            } else {
                console.log("✅ Profil User existent.");
            }

            // 2. Verificăm Setările (Limbă, Monedă) - INDEPENDENT DE PROFIL!
            // Asta repară conturile vechi care nu au setări
            const settingsSnap = await getDoc(settingsRef);
            
            if (!settingsSnap.exists()) {
                console.log("⚠️ Setări lipsă! Rulăm detectarea automată...");
                
                // Generăm setările acum
                const defaults = await detectLocationAndDefaults();

                await setDoc(settingsRef, {
                    language: defaults.language,
                    currency: defaults.currency,
                    country: defaults.country,
                    country_code: defaults.country_code,
                    auto_detected: true,
                    repaired_at: serverTimestamp()
                });

                // Aplicăm local imediat
                localStorage.setItem('appLang', defaults.language);
                localStorage.setItem('appCurrency', defaults.currency);
                localStorage.setItem('appCountryCode', defaults.country_code);
                console.log("✅ Setări generate și salvate!");

            } else {
                // Userul are setări, le folosim pe ale lui
                const saved = settingsSnap.data();
                console.log("📥 Setări descărcate:", saved);
                
                if (saved.language) localStorage.setItem('appLang', saved.language);
                if (saved.currency) localStorage.setItem('appCurrency', saved.currency);
                if (saved.country_code) localStorage.setItem('appCountryCode', saved.country_code);
            }

        } catch (error) {
            console.error("❌ Eroare Profil/Setări:", error);
            showError("Database Error: " + error.message);
        }
    }

    // --- F. HANDLERS PENTRU BUTOANE ---

    // 1. ANONIM
    const handleAnonymousLogin = async () => {
        showLoader(true);
        try {
            const result = await signInAnonymously(auth);
            await createOrUpdateUserProfile(result.user);
            window.location.href = '../app/app.html';
        } catch(e) { showError(e.message); showLoader(false); }
    };

    // 2. GOOGLE
    const handleGoogleLogin = async () => {
        showLoader(true);
        try {
            googleProvider.setCustomParameters({ prompt: 'select_account' });
            const result = await signInWithPopup(auth, googleProvider);
            await createOrUpdateUserProfile(result.user);
            window.location.href = '../app/app.html';
        } catch(e) { showError(e.message); showLoader(false); }
    };

    // 3. EMAIL
    const handleEmailAuth = async (e) => {
        e.preventDefault();
        const email = document.getElementById('email').value;
        const pass = document.getElementById('password').value;
        showLoader(true);
        try {
            const isLogin = document.getElementById('form-submit-btn').innerText.includes('Log');
            let result;
            if (isLogin) result = await signInWithEmailAndPassword(auth, email, pass);
            else result = await createUserWithEmailAndPassword(auth, email, pass);
            
            await createOrUpdateUserProfile(result.user);
            window.location.href = '../app/app.html';
        } catch(e) { showError(e.message); showLoader(false); }
    };

    // --- G. EVENT LISTENERS ---
    
    const btnAnon = document.getElementById('anonymous-signin-btn');
    if(btnAnon) btnAnon.addEventListener('click', handleAnonymousLogin);

    const btnGoogle = document.getElementById('google-signin-btn');
    if(btnGoogle) btnGoogle.addEventListener('click', handleGoogleLogin);

    const emailForm = document.getElementById('email-form');
    if(emailForm) emailForm.addEventListener('submit', handleEmailAuth);

    // Navigare UI (Toggle Forms)
    const btnEmailShow = document.getElementById('email-signin-btn');
    if(btnEmailShow) btnEmailShow.addEventListener('click', () => {
        socialLoginView.classList.add('hidden');
        emailFormView.classList.remove('hidden');
    });

    const btnBack = document.getElementById('back-to-social-btn');
    if(btnBack) btnBack.addEventListener('click', () => {
        emailFormView.classList.add('hidden');
        socialLoginView.classList.remove('hidden');
    });

    const btnToggle = document.getElementById('toggle-mode-btn');
    if(btnToggle) btnToggle.addEventListener('click', (e) => {
        e.preventDefault();
        const title = document.getElementById('subtitle');
        const btn = document.getElementById('form-submit-btn');
        const isLogin = btn.innerText.includes('Log');
        if(isLogin) {
            title.innerText = 'Register with Email';
            btn.innerText = 'Register';
            btnToggle.innerText = 'Already have an account? Log In';
        } else {
            title.innerText = 'Log in with Email';
            btn.innerText = 'Log In';
            btnToggle.innerText = "Don't have an account? Register";
        }
    });
});