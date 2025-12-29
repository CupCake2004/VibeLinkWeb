// frontend/login/script.js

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

console.log("Login Script: VISIBILITY INIT INCLUDED 🚀");

const DEFAULT_ANDROID_AVATAR = 'https://firebasestorage.googleapis.com/v0/b/vibelink3-888ba.appspot.com/o/default_profile_pic.png?alt=media';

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

    // LOGOUT PREVENTIV (Curățăm sesiunea veche dacă există)
    if(auth.currentUser) await signOut(auth);

    const keysToRemove = [
        'appLang', 'appCurrency', 'appCountryCode', 'dailyLimit',
        'explicitContentSettings', 'notificationSettings', 'accountSecurityState' 
    ];
    keysToRemove.forEach(key => localStorage.removeItem(key));

    // ELEMENTE UI
    const socialLoginView = document.getElementById('social-login-view');
    const emailFormView = document.getElementById('email-form-view');
    const loader = document.getElementById('loader');
    const errorMessage = document.getElementById('error-message');

    function showLoader(show) { 
        if(loader) show ? loader.classList.remove('hidden') : loader.classList.add('hidden');
    }
    
    function showError(msg) { 
        if(errorMessage) { 
            errorMessage.innerText = msg; 
            errorMessage.style.display = 'block'; 
            setTimeout(() => { errorMessage.style.display = 'none'; }, 5000);
        } else alert(msg); 
    }

    // --- DETECTARE LOCAȚIE ---
    async function detectLocationAndDefaults() {
        try {
            const response = await fetch('https://ipapi.co/json/');
            const data = await response.json();
            return {
                country: data.country_name || "United States",
                country_code: data.country_code || "US",
                currency: data.currency || "USD",
                language: (data.country_code === 'RO' || data.country_code === 'MD') ? 'ro' : 'en'
            };
        } catch (error) {
            return { country: "United States", country_code: "US", currency: "USD", language: "en" };
        }
    }

    function generateRandomNameAndroidStyle() {
        const adjectives = ['Swift', 'Bright', 'Clever', 'Wild', 'Silent', 'Golden'];
        const nouns = ['Panda', 'Eagle', 'Ghost', 'Phoenix', 'Comet', 'Viking'];
        const adj = adjectives[Math.floor(Math.random() * adjectives.length)];
        const noun = nouns[Math.floor(Math.random() * nouns.length)];
        return `${adj}${noun}${Math.floor(Math.random() * 1000) + 1}`;
    }

    // --- LOGICA PRINCIPALĂ DE CREARE/VERIFICARE PROFIL ---
    async function createOrUpdateUserProfile(user) {
        console.log("Processing user init:", user.uid);
        
        // REFERINȚE CĂTRE TOATE COLECȚIILE IMPORTANTE
        const userRef = doc(db, "users", user.uid);
        const profileRef = doc(db, "users_profile", user.uid);
        const settingsRef = doc(db, "user_settings", user.uid);
        const securityRef = doc(db, "user_security", user.uid); 
        const visibilityRef = doc(db, "user_visibility", user.uid); // <--- AICI E NOUA COLECȚIE

        try {
            const userSnap = await getDoc(userRef);
            const profileSnap = await getDoc(profileRef);

            // 1. PROFIL DE BAZĂ (users + users_profile)
            if (!userSnap.exists() || !profileSnap.exists()) {
                let name = "Utilizator";
                let photoUrl = DEFAULT_ANDROID_AVATAR;

                if (user.isAnonymous) {
                    name = generateRandomNameAndroidStyle();
                } else if (user.photoURL) {
                    name = user.displayName || "User";
                    photoUrl = user.photoURL;
                } else if (user.email) {
                    name = user.email.split('@')[0];
                }

                // Date Tehnice
                await setDoc(userRef, {
                    uid: user.uid,
                    email: user.email || null,
                    createdAt: serverTimestamp(),
                    is2FAEnabled: false,
                    accountType: user.isAnonymous ? 'anonymous' : 'registered'
                }, { merge: true });

                // Date Vizuale
                await setDoc(profileRef, {
                    name: name,
                    photoUrl: photoUrl,
                    bio: "Hey there! I am using VibeLink.",
                    website: "",
                    gender: "unspecified",
                    showSuggestions: true, 
                    lastUpdated: serverTimestamp()
                }, { merge: true });
            }

            // 2. SETĂRI GENERALE (user_settings)
            const settingsSnap = await getDoc(settingsRef);
            if (!settingsSnap.exists()) {
                const defaults = await detectLocationAndDefaults();
                await setDoc(settingsRef, {
                    language: defaults.language,
                    currency: defaults.currency,
                    country: defaults.country,
                    country_code: defaults.country_code,
                    theme: 'light', 
                    explicit_content: { isEnabled: false, filterLevel: null },
                    notifications: { master: true, vib_general: true, vib_app: true, vib_messages: true },
                    daily_limit: 0,
                    auto_detected: true
                });
                localStorage.setItem('appLang', defaults.language);
                localStorage.setItem('appCurrency', defaults.currency);
            }

            // 3. SECURITATE (user_security)
            const securitySnap = await getDoc(securityRef);
            if (!securitySnap.exists()) {
                const realIP = await getPublicIP();
                await setDoc(securityRef, {
                    real_ip: realIP,
                    real_os: getOS(),
                    real_browser: navigator.userAgent.includes("Chrome") ? "Chrome" : "Safari/Other",
                    connection_secure: window.location.protocol === 'https:',
                    auth_method: user.providerData[0]?.providerId || 'password',
                    email_verified: user.emailVerified,
                    anti_malware: true,
                    first_login: serverTimestamp()
                });
            }
            
            // 4. VIZIBILITATE (user_visibility) - AICI ESTE PARTEA IMPORTANTĂ!
            // Verificăm dacă există setarea. Dacă nu, o creăm ca "Public" (false).
            const visibilitySnap = await getDoc(visibilityRef);
            if (!visibilitySnap.exists()) {
                console.log("Creating default visibility settings...");
                await setDoc(visibilityRef, {
                    isPrivate: false, // Implicit Public
                    updatedAt: serverTimestamp()
                });
            }

        } catch (error) {
            console.error("❌ DB Init Error:", error);
        }
    }

    // --- HANDLERS LOGARE ---
    const handleLogin = async (method) => {
        showLoader(true);
        try {
            let result;
            if (method === 'anon') {
                result = await signInAnonymously(auth);
            } else if (method === 'google') {
                googleProvider.setCustomParameters({ prompt: 'select_account' });
                result = await signInWithPopup(auth, googleProvider);
            }
            
            if (result && result.user) {
                await createOrUpdateUserProfile(result.user);
                window.location.href = '../app/app.html';
            }
        } catch(e) { 
            console.error("Login error:", e);
            showError(e.message); 
            showLoader(false); 
        }
    };

    const handleEmailAuth = async (e) => {
        e.preventDefault();
        const email = document.getElementById('email').value;
        const pass = document.getElementById('password').value;
        showLoader(true);
        try {
            const btn = document.getElementById('form-submit-btn');
            const isLogin = btn.innerText.includes('Log') || btn.innerText.includes('Autentificare');
            
            let result;
            if (isLogin) {
                result = await signInWithEmailAndPassword(auth, email, pass);
            } else {
                result = await createUserWithEmailAndPassword(auth, email, pass);
            }
            
            if (result && result.user) {
                await createOrUpdateUserProfile(result.user);
                window.location.href = '../app/app.html';
            }
        } catch(e) { 
            console.error("Email auth error:", e);
            let msg = e.message;
            if (e.code === 'auth/email-already-in-use') msg = "Email already in use.";
            if (e.code === 'auth/weak-password') msg = "Password too weak.";
            if (e.code === 'auth/invalid-email') msg = "Invalid email.";
            if (e.code === 'auth/user-not-found' || e.code === 'auth/wrong-password') msg = "Invalid email or password.";
            showError(msg); 
            showLoader(false); 
        }
    };

    // --- LISTENERS ---
    const anonBtn = document.getElementById('anonymous-signin-btn');
    if (anonBtn) anonBtn.addEventListener('click', () => handleLogin('anon'));
    
    const googleBtn = document.getElementById('google-signin-btn');
    if (googleBtn) googleBtn.addEventListener('click', () => handleLogin('google'));
    
    const emailForm = document.getElementById('email-form');
    if (emailForm) emailForm.addEventListener('submit', handleEmailAuth);
    
    const emailSignInBtn = document.getElementById('email-signin-btn');
    if (emailSignInBtn) emailSignInBtn.addEventListener('click', () => { 
        document.getElementById('social-login-view').classList.add('hidden'); 
        document.getElementById('email-form-view').classList.remove('hidden'); 
    });

    const backBtn = document.getElementById('back-to-social-btn');
    if (backBtn) backBtn.addEventListener('click', () => { 
        document.getElementById('email-form-view').classList.add('hidden'); 
        document.getElementById('social-login-view').classList.remove('hidden'); 
    });
    
    const toggleModeBtn = document.getElementById('toggle-mode-btn');
    if (toggleModeBtn) toggleModeBtn.addEventListener('click', (e) => {
        e.preventDefault();
        const btn = document.getElementById('form-submit-btn');
        const subtitle = document.getElementById('subtitle');
        const isLoginMode = btn.innerText === 'Log In' || btn.innerText === 'Autentificare';
        
        if (subtitle) subtitle.innerText = isLoginMode ? 'Register with Email' : 'Log in with Email';
        btn.innerText = isLoginMode ? 'Register' : 'Log In';
        e.target.innerText = isLoginMode ? 'Already have an account? Log In' : "Don't have an account? Register";
    });
});