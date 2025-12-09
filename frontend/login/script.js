// frontend/login/script.js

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

console.log("Login Script: ANDROID SYNC (Names & Avatars) 🤖✅");

// URL-ul pozei default, copiat EXACT din codul tău de Android (helper.dart)
const DEFAULT_ANDROID_AVATAR = 'https://firebasestorage.googleapis.com/v0/b/vibelink3-888ba.appspot.com/o/default_profile_pic.png?alt=media';

// ============================================================
// 0. FIX PENTRU "FLASH"
// ============================================================
(function applyThemeImmediately() {
    const savedTheme = localStorage.getItem('appTheme') || localStorage.getItem('themeMode');
    if (savedTheme === 'dark') {
        document.documentElement.setAttribute('data-theme', 'dark');
    } else {
        document.documentElement.removeAttribute('data-theme');
    }
})();

// --- Helper pentru IP ---
async function getPublicIP() {
    try {
        const res = await fetch('https://api.ipify.org?format=json');
        const json = await res.json();
        return json.ip;
    } catch (e) { return "Unknown"; }
}

// --- Helper pentru OS ---
function getOS() {
    let os = "Unknown OS";
    if (navigator.userAgent.indexOf("Win") != -1) os = "Windows";
    if (navigator.userAgent.indexOf("Mac") != -1) os = "MacOS";
    if (navigator.userAgent.indexOf("Linux") != -1) os = "Linux";
    if (navigator.userAgent.indexOf("Android") != -1) os = "Android";
    if (navigator.userAgent.indexOf("iPhone") != -1) os = "iOS";
    return os;
}

document.addEventListener('DOMContentLoaded', async () => {

    // A. CURĂȚARE DATE + LOGOUT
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

    // --- GENERATOR NUME (Copiat din helper.dart) ---
    function generateRandomNameAndroidStyle() {
        // Listele exacte din Android
        const adjectives = ['Swift', 'Bright', 'Clever', 'Wild', 'Silent', 'Golden', 'Mystic'];
        const nouns = ['Panda', 'Eagle', 'Ghost', 'Phoenix', 'Comet', 'Viking', 'Shadow'];
        
        const adj = adjectives[Math.floor(Math.random() * adjectives.length)];
        const noun = nouns[Math.floor(Math.random() * nouns.length)];
        const number = Math.floor(Math.random() * 1000) + 1;
        
        return `${adj}${noun}${number}`;
    }

    // --- LOGICA CENTRALĂ DE CREARE PROFIL ---
    async function createOrUpdateUserProfile(user) {
        console.log("Processing user:", user.uid);
        const userRef = doc(db, "users", user.uid);
        const settingsRef = doc(db, "user_settings", user.uid);
        const securityRef = doc(db, "user_security", user.uid); 

        try {
            // A. Verificăm Profilul
            const userSnap = await getDoc(userRef);

            // ACTUALIZARE POZĂ GOOGLE (dacă există)
            // Dacă userul vine cu poză de la Google, o actualizăm. 
            // Dacă nu, NU suprascriem cu null, ca să nu stricăm poza default.
            if (user.photoURL) {
                await setDoc(userRef, { photoUrl: user.photoURL }, { merge: true });
            }

            // CREARE PROFIL NOU (Dacă nu există)
            if (!userSnap.exists()) {
                console.log("🆕 Utilizator nou detectat. Generăm profil Android-Style...");
                
                let name = "Utilizator";
                let photoUrl = DEFAULT_ANDROID_AVATAR; // Implicit poza din Android

                // 1. LOGICA PENTRU NUME ȘI POZĂ
                if (user.isAnonymous) {
                    // CAZ ANONIM: Nume random + Poză Default
                    name = generateRandomNameAndroidStyle();
                    photoUrl = DEFAULT_ANDROID_AVATAR;
                } 
                else if (user.providerData.some(p => p.providerId === 'password')) {
                    // CAZ EMAIL: Nume din email + Poză Default
                    name = user.email ? user.email.split('@')[0] : 'Utilizator Nou';
                    photoUrl = DEFAULT_ANDROID_AVATAR;
                } 
                else if (user.photoURL) {
                    // CAZ GOOGLE: Nume și Poză de la Google
                    name = user.displayName || "Google User";
                    photoUrl = user.photoURL;
                }

                await setDoc(userRef, {
                    uid: user.uid,
                    email: user.email || null,
                    name: name,
                    photoUrl: photoUrl,
                    createdAt: serverTimestamp(),
                    is2FAEnabled: false
                }, { merge: true });
            }

            // B. Setări Generale (Standard)
            const settingsSnap = await getDoc(settingsRef);
            const defaultNotifications = {
                master: true,
                vib_general: true,
                vib_app: true,
                vib_messages: true
            };

            if (!settingsSnap.exists()) {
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

                localStorage.setItem('appLang', defaults.language);
                localStorage.setItem('appCurrency', defaults.currency);
                localStorage.setItem('appCountryCode', defaults.country_code);
                localStorage.setItem('explicitContentSettings', JSON.stringify({ isEnabled: false, filterLevel: null }));
                localStorage.setItem('notificationSettings', JSON.stringify(defaultNotifications));

            } else {
                const saved = settingsSnap.data();
                if (saved.language) localStorage.setItem('appLang', saved.language);
                if (saved.currency) localStorage.setItem('appCurrency', saved.currency);
                if (saved.country_code) localStorage.setItem('appCountryCode', saved.country_code);
                if (saved.theme) {
                    localStorage.setItem('appTheme', saved.theme);
                    if(saved.theme === 'dark') document.documentElement.setAttribute('data-theme', 'dark');
                    else document.documentElement.removeAttribute('data-theme');
                }
            }

            // C. SECURITATE
            const securitySnap = await getDoc(securityRef);
            const realIP = await getPublicIP();
            const realOS = getOS();
            const browserType = navigator.userAgent.includes("Chrome") ? "Chrome" : "Safari/Other";
            const authProvider = user.providerData[0]?.providerId || 'password';
            const isHttps = window.location.protocol === 'https:';

            const defaultSecurity = {
                real_ip: realIP,
                real_os: realOS,
                real_browser: browserType,
                connection_secure: isHttps,
                auth_method: authProvider,
                email_verified: user.emailVerified,
                anti_malware: true, 
                last_scan_score: null,
                last_scan_date: null
            };

            if (!securitySnap.exists()) {
                await setDoc(securityRef, defaultSecurity);
                localStorage.setItem('accountSecurityState', JSON.stringify(defaultSecurity));
            } else {
                const secData = securitySnap.data();
                const updatedSecData = {
                    ...secData,
                    real_ip: realIP,
                    real_os: realOS,
                    connection_secure: isHttps
                };
                await setDoc(securityRef, updatedSecData, { merge: true });
                localStorage.setItem('accountSecurityState', JSON.stringify(updatedSecData));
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