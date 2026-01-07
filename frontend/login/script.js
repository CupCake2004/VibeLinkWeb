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
import { doc, getDoc, setDoc, updateDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";

console.log("Login Script: HISTORY INIT & LOGIC 🚀");

const DEFAULT_ANDROID_AVATAR = 'https://firebasestorage.googleapis.com/v0/b/vibelink3-888ba.appspot.com/o/default_profile_pic.png?alt=media';
const DEFAULT_TIME_BANK = 30; // Minute primite la start
const STREAK_BONUS = 10;      // Minute bonus pentru streak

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

// --- Helper Logică Streak ---
function calculateStreakAndBank(currentData) {
    const today = new Date();
    today.setHours(0, 0, 0, 0); // Resetăm ora

    let lastLogin = new Date(currentData.lastLoginDate || 0);
    lastLogin.setHours(0, 0, 0, 0);

    const diffTime = Math.abs(today - lastLogin);
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    let newStreak = currentData.currentStreak || 1;
    let newBank = currentData.timeBank !== undefined ? currentData.timeBank : DEFAULT_TIME_BANK;
    
    // Logica de actualizare
    if (diffDays === 0) {
        // Aceeași zi
        console.log("📅 Login în aceeași zi.");
    } else if (diffDays === 1) {
        // Zi consecutivă
        newStreak += 1;
        newBank += STREAK_BONUS;
        console.log(`🔥 Streak crescut! ${newStreak} Zile.`);
    } else {
        // Streak rupt
        newStreak = 1;
        console.log("💔 Streak rupt. Resetat.");
    }

    return {
        streak: newStreak,
        timeBank: newBank,
        lastLoginDate: new Date().toISOString()
    };
}

document.addEventListener('DOMContentLoaded', async () => {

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
        
        // REFERINȚE
        const userRef = doc(db, "users", user.uid);
        const profileRef = doc(db, "users_profile", user.uid);
        const settingsRef = doc(db, "user_settings", user.uid);
        const securityRef = doc(db, "user_security", user.uid); 
        const visibilityRef = doc(db, "user_visibility", user.uid);
        const homeRef = doc(db, "home", user.uid); 

        try {
            const userSnap = await getDoc(userRef);
            const profileSnap = await getDoc(profileRef);
            const homeSnap = await getDoc(homeRef);

            // 1. DETERMINĂM NUMELE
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

            // 2. PROFIL DE BAZĂ
            if (!userSnap.exists() || !profileSnap.exists()) {
                await setDoc(userRef, {
                    uid: user.uid,
                    email: user.email || null,
                    createdAt: serverTimestamp(),
                    is2FAEnabled: false,
                    accountType: user.isAnonymous ? 'anonymous' : 'registered'
                }, { merge: true });

                await setDoc(profileRef, {
                    name: name,
                    photoUrl: photoUrl,
                    bio: "Hey there! I am using VibeLink.",
                    website: "",
                    gender: "unspecified",
                    showSuggestions: true, 
                    lastUpdated: serverTimestamp()
                }, { merge: true });

            } else {
                if (user.isAnonymous) {
                    if (profileSnap.exists()) {
                        const pData = profileSnap.data();
                        if(pData.name) name = pData.name; 
                    }
                } else {
                    await setDoc(profileRef, {
                        name: name,
                        photoUrl: photoUrl,
                        lastUpdated: serverTimestamp()
                    }, { merge: true });
                }
            }

            // 3. SETĂRI GENERALE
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

            // 4. SECURITATE
            const securitySnap = await getDoc(securityRef);
            if (!securitySnap.exists()) {
                const realIP = await getPublicIP();
                await setDoc(securityRef, {
                    real_ip: realIP,
                    real_os: getOS(),
                    auth_method: user.providerData[0]?.providerId || 'password',
                    first_login: serverTimestamp()
                });
            }
            
            // 5. VIZIBILITATE
            const visibilitySnap = await getDoc(visibilityRef);
            if (!visibilitySnap.exists()) {
                await setDoc(visibilityRef, { isPrivate: false, updatedAt: serverTimestamp() });
            }

            // 6. HOME & GAMIFICATION (AICI AM ADĂUGAT ISTORICUL)
            
            let homeDataToSave = {};

            if (!homeSnap.exists()) {
                // --> SCENARIU 1: USER NOU
                console.log("🆕 Creating Home Profile...");
                homeDataToSave = {
                    email: user.email || null,
                    displayName: name, 
                    photoURL: photoUrl,
                    currentStreak: 1, 
                    lastLoginDate: new Date().toISOString(),
                    timeBank: DEFAULT_TIME_BANK, 
                    createdAt: serverTimestamp(),
                    themePreference: 'system',
                    // AICI E ACTUALIZAREA CRITICĂ:
                    recentHistory: [] // <--- Inițializăm lista goală de istoric
                };
                await setDoc(homeRef, homeDataToSave);
            } else {
                // --> SCENARIU 2: USER VECHI (UPDATE)
                const existingHome = homeSnap.data();
                
                // Calculăm Streak
                const newStatus = calculateStreakAndBank(existingHome);

                homeDataToSave = {
                    currentStreak: newStatus.streak,
                    timeBank: newStatus.timeBank,
                    lastLoginDate: newStatus.lastLoginDate
                };

                // Dacă nu are încă recentHistory creat (de la o versiune veche), nu îl stricăm,
                // îl lăsăm pe scriptul de Home să se descurce sau putem face un merge aici.
                // Dar setDoc cu merge:true de mai jos va actualiza doar ce trebuie.

                if (!user.isAnonymous) {
                    homeDataToSave.displayName = name;
                    homeDataToSave.photoURL = photoUrl;
                }

                await updateDoc(homeRef, homeDataToSave);
                console.log("✅ Home Profile Updated:", homeDataToSave);
            }

        } catch (error) {
            console.error("❌ DB Init Error:", error);
        }
    }

    // --- HANDLERS LOGARE ---
    const handleLogin = async (method) => {
        showLoader(true);
        try {
            await signOut(auth); 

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
            
            await signOut(auth);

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