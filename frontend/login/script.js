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
import { doc, getDoc, setDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";

console.log("Login Script: Security Sync Added 🛡️✅");

// ============================================================
// 0. FIX PENTRU "FLASH" (Execuție Imediată)
// ============================================================
(function applyThemeImmediately() {
    const savedTheme = localStorage.getItem('appTheme') || localStorage.getItem('themeMode');
    if (savedTheme === 'dark') {
        document.documentElement.setAttribute('data-theme', 'dark');
    } else {
        document.documentElement.removeAttribute('data-theme');
    }
})();

document.addEventListener('DOMContentLoaded', async () => {

    // ============================================================
    // A. CURĂȚARE DATE + LOGOUT
    // ============================================================
    
    // Setăm provider-ul global
    if (window.ThemeProvider) {
        const currentT = document.documentElement.getAttribute('data-theme');
        window.ThemeProvider.currentTheme = currentT === 'dark' ? 'dark' : 'light';
    }

    if(auth) await signOut(auth);

    const keysToRemove = [
        'appLang', 'appCurrency', 'appCountryCode', 'dailyLimit',
        'explicitContentSettings', 'notificationSettings', 'accountSecurityState' 
    ];
    
    keysToRemove.forEach(key => localStorage.removeItem(key));
    
    console.log("🧹 Datele utilizatorului șterse.");

    // B. ELEMENTE UI
    const socialLoginView = document.getElementById('social-login-view');
    const emailFormView = document.getElementById('email-form-view');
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

    // --- LOGICA CENTRALĂ (CU SALVARE LOCALĂ SECURITATE) ---
    async function createOrUpdateUserProfile(user) {
        console.log("Processing user:", user.uid);
        const userRef = doc(db, "users", user.uid);
        const settingsRef = doc(db, "user_settings", user.uid);
        const securityRef = doc(db, "user_security", user.uid); 

        try {
            // A. Profil de bază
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

            // B. Setări Generale
            const settingsSnap = await getDoc(settingsRef);
            const defaultNotifications = {
                master: true,
                vib_general: true,
                vib_app: true,
                vib_messages: true
            };

            if (!settingsSnap.exists()) {
                // --- UTILIZATOR NOU ---
                console.log("⚠️ Setări lipsă! Generăm...");
                const defaults = await detectLocationAndDefaults();
                const currentTheme = localStorage.getItem('appTheme') || 'light';

                await setDoc(settingsRef, {
                    language: defaults.language,
                    currency: defaults.currency,
                    country: defaults.country,
                    country_code: defaults.country_code,
                    theme: currentTheme, 
                    explicit_content: { isEnabled: false, filterLevel: null },
                    notifications: defaultNotifications,
                    daily_limit: 0,
                    auto_detected: true,
                    repaired_at: serverTimestamp()
                });

                // Salvăm local
                localStorage.setItem('appLang', defaults.language);
                localStorage.setItem('appCurrency', defaults.currency);
                localStorage.setItem('appCountryCode', defaults.country_code);
                localStorage.setItem('explicitContentSettings', JSON.stringify({ isEnabled: false, filterLevel: null }));
                localStorage.setItem('notificationSettings', JSON.stringify(defaultNotifications));

            } else {
                // --- UTILIZATOR EXISTENT ---
                const saved = settingsSnap.data();
                console.log("📥 Setări descărcate:", saved);
                
                if (saved.language) localStorage.setItem('appLang', saved.language);
                if (saved.currency) localStorage.setItem('appCurrency', saved.currency);
                if (saved.country_code) localStorage.setItem('appCountryCode', saved.country_code);
                
                // Explicit Content
                if (saved.explicit_content) {
                    localStorage.setItem('explicitContentSettings', JSON.stringify(saved.explicit_content));
                } else {
                    await setDoc(settingsRef, { explicit_content: { isEnabled: false, filterLevel: null } }, { merge: true });
                    localStorage.setItem('explicitContentSettings', JSON.stringify({ isEnabled: false, filterLevel: null }));
                }

                // Notifications
                if (saved.notifications) {
                    localStorage.setItem('notificationSettings', JSON.stringify(saved.notifications));
                } else {
                    await setDoc(settingsRef, { notifications: defaultNotifications }, { merge: true });
                    localStorage.setItem('notificationSettings', JSON.stringify(defaultNotifications));
                }

                // Daily Limit
                if (saved.daily_limit !== undefined) {
                    localStorage.setItem('dailyLimit', saved.daily_limit);
                }

                // Tema
                if (saved.theme) {
                    localStorage.setItem('appTheme', saved.theme);
                    if(saved.theme === 'dark') document.documentElement.setAttribute('data-theme', 'dark');
                    else document.documentElement.removeAttribute('data-theme');
                }
            }

            // C. SECURITATE CONT (user_security) - CU SALVARE LOCALĂ
            const securitySnap = await getDoc(securityRef);
            
            // Setările default pentru securitate
            const defaultSecurity = {
                anti_malware: true,       
                suspicious_app: false,    
                file_check: true,         
                vpn_active: false,        
                phishing_alert: true,     
                file_encryption: true,    
                last_scan_score: null,
                last_scan_date: null
            };

            if (!securitySnap.exists()) {
                console.log("🛡️ Creating Security Profile...");
                await setDoc(securityRef, defaultSecurity);
                // SALVĂM LOCAL (Nou)
                localStorage.setItem('accountSecurityState', JSON.stringify(defaultSecurity));
            } else {
                console.log("🛡️ Security Profile Loaded.");
                // SALVĂM LOCAL (Existent)
                const secData = securitySnap.data();
                localStorage.setItem('accountSecurityState', JSON.stringify(secData));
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
        document.getElementById('form-submit-btn').innerText = isLogin ? 'Register' : 'Log In';
        e.target.innerText = isLogin ? 'Already have an account? Log In' : "Don't have an account? Register";
    });
});