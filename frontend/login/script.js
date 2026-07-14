import { auth, db, googleProvider } from './firebase-config.js';
import { signInWithPopup, signInWithEmailAndPassword, createUserWithEmailAndPassword, signInAnonymously, sendEmailVerification, signOut, sendPasswordResetEmail, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";
// AM ADAUGAT collection si addDoc PENTRU NOTIFICARI:
import { doc, getDoc, setDoc, updateDoc, serverTimestamp, collection, addDoc } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";

const DEFAULT_ANDROID_AVATAR = 'https://firebasestorage.googleapis.com/v0/b/vibelink3-888ba.appspot.com/o/default_profile_pic.png?alt=media';
const DEFAULT_TIME_BANK = 30;
let verificationPollInterval = null;
let isRegistering = false; 

// --- FUNCȚIA DE TRIMITERE NOTIFICĂRI ---
async function sendNotification(targetUserId, title, body, type) {
    try {
        await addDoc(collection(db, "notifications"), {
            userId: targetUserId, 
            title: title,
            body: body,
            type: type, 
            read: false,
            timestamp: serverTimestamp()
        });
    } catch (e) {
        console.error("Eroare trimitere notificare: ", e);
    }
}
// ----------------------------------------

async function getPublicIP() {
    try {
        const res = await fetch('https://api.ipify.org?format=json');
        const json = await res.json();
        return json.ip;
    } catch (e) { 
        return "Unknown";
    }
}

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
    
    fetch('login_visual.html')
        .then(response => response.text())
        .then(html => {
            const placeholder = document.getElementById('visual-placeholder');
            if (placeholder) {
                placeholder.innerHTML = html;
                
                if (window.LanguageProvider && typeof window.LanguageProvider.translatePage === 'function') {
                    window.LanguageProvider.translatePage();
                }
                
                if (typeof window.initLoginVisual === 'function') {
                    window.initLoginVisual();
                }
            }
        })
        .catch(err => console.error(err));
        
    const keysToRemove = [
        'appLang', 'appCurrency', 'appCountryCode', 'dailyLimit',
        'explicitContentSettings', 'notificationSettings', 'accountSecurityState' 
    ];
    keysToRemove.forEach(key => localStorage.removeItem(key));

    const socialLoginView = document.getElementById('social-login-view');
    const emailFormView = document.getElementById('email-form-view');
    const registerFormView = document.getElementById('register-form-view');
    const forgotPasswordView = document.getElementById('forgot-password-view');
    const verifyEmailView = document.getElementById('verify-email-view');
    
    const loader = document.getElementById('loader');

    function showLoader(show) { 
        if(loader) show ? loader.classList.remove('hidden') : loader.classList.add('hidden');
    }
    
    function showToast(message, type = 'error') {
        const container = document.getElementById('toast-container');
        if (!container) {
            alert(message);
            return;
        }

        const toast = document.createElement('div');
        toast.className = `custom-toast ${type}`;

        let iconClass = 'fa-circle-exclamation';
        let color = '#ff3b30'; 

        if (type === 'success') {
            iconClass = 'fa-circle-check';
            color = '#34c759'; 
        } else if (type === 'info') {
            iconClass = 'fa-circle-info';
            color = '#007aff'; 
        }

        toast.innerHTML = `
            <div class="toast-icon-wrap" style="background: ${color}20;">
                <i class="fa-solid ${iconClass}" style="color: ${color}; filter: drop-shadow(0 0 5px ${color});"></i>
            </div>
            <div class="toast-text-wrap">
                <span class="toast-title">${message}</span>
            </div>
        `;

        container.appendChild(toast);
        requestAnimationFrame(() => {
            setTimeout(() => {
                toast.classList.add('show');
            }, 10);
        });
        setTimeout(() => {
            toast.classList.remove('show');
            toast.addEventListener('transitionend', () => {
                toast.remove();
            });
        }, 4000);
    }

    onAuthStateChanged(auth, async (user) => {
        if (user && !isRegistering) {
            if (!user.isAnonymous && !user.emailVerified) {
                console.warn("Ghost session detected (unverified user). Signing out automatically.");
                await signOut(auth);
            } else {
                window.location.href = '../app/app.html';
            }
        }
    });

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

    async function createOrUpdateUserProfile(user) {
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

            let name = "User";
            let photoUrl = DEFAULT_ANDROID_AVATAR;

            if (user.isAnonymous) {
                name = generateRandomNameAndroidStyle();
            } else if (user.photoURL) {
                name = user.displayName || "User";
                photoUrl = user.photoURL;
            } else if (user.email) {
                name = user.email.split('@')[0];
            }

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
            
            const visibilitySnap = await getDoc(visibilityRef);

            if (!visibilitySnap.exists()) {
                await setDoc(visibilityRef, { isPrivate: false, updatedAt: serverTimestamp() });
            }

            let homeDataToSave = {};

            if (!homeSnap.exists()) {
                homeDataToSave = {
                    email: user.email || null,
                    displayName: name, 
                    photoURL: photoUrl,
                    currentStreak: 0, 
                    lastDailyQuest: null,
                    lastValidActivity: null,
                    lastStreakUpdate: new Date(0),
                    lastLoginDate: new Date().toISOString(),
                    timeBank: DEFAULT_TIME_BANK, 
                    createdAt: serverTimestamp(),
                    themePreference: 'system',
                    recentHistory: [] 
                };

                await setDoc(homeRef, homeDataToSave);

                // --- TRIMITEM NOTIFICAREA DE BUN VENIT ---
                await sendNotification(
                    user.uid, 
                    "Bun venit pe VibeLink! 🎉", 
                    "Ne bucurăm să te avem în comunitate. Fii primul care sparge gheața în secțiunea Live Feed!", 
                    "system"
                );

            } else {
                homeDataToSave = {
                    lastLoginDate: new Date().toISOString()
                };

                if (!user.isAnonymous) {
                    homeDataToSave.displayName = name;
                    homeDataToSave.photoURL = photoUrl;
                }

                await updateDoc(homeRef, homeDataToSave);
            }

        } catch (error) {
            console.error(error);
        }
    }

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
            showToast(e.message, 'error');
            showLoader(false); 
        }
    };

    const handleEmailAuth = async (e) => {
        e.preventDefault();
        const email = document.getElementById('email').value;
        const pass = document.getElementById('password').value;
        showLoader(true);
        try {
            let result = await signInWithEmailAndPassword(auth, email, pass);
            if (result && result.user) {
                if (!result.user.emailVerified) {
                    await signOut(auth);
                    showToast("Please verify your email address. Check your inbox or spam folder.", 'error');
                    showLoader(false);
                    return;
                }
                
                await createOrUpdateUserProfile(result.user);
                window.location.href = '../app/app.html';
            }
        } catch(e) { 
            let msg = e.message;
            if (e.code === 'auth/invalid-email') msg = "Invalid email format.";
            if (e.code === 'auth/user-not-found' || e.code === 'auth/wrong-password' || e.code === 'auth/invalid-credential') msg = "Invalid email or password.";
            showToast(msg, 'error'); 
            showLoader(false); 
        }
    };

    const handleRegisterAuth = async (e) => {
        e.preventDefault();
        const honeypot = document.getElementById('reg-honeypot');
        if (honeypot && honeypot.value !== '') {
            return;
        }

        const email = document.getElementById('reg-email').value;
        const pass = document.getElementById('reg-password').value;
        
        const passInput = document.getElementById('reg-password');
        if (passInput) {
            passInput.dispatchEvent(new Event('input'));
        }

        const lengthRegex = /.{6,}/;
        const upperRegex = /[A-Z]/;
        const lowerRegex = /[a-z]/;
        const numberSymbolRegex = /[0-9\W_]/;
        
        if (!lengthRegex.test(pass) || !upperRegex.test(pass) || !lowerRegex.test(pass) || !numberSymbolRegex.test(pass)) {
            showToast("Please check the password requirements marked in red.", 'error');
            return;
        }

        showLoader(true);
        isRegistering = true;

        try {
            let result = await createUserWithEmailAndPassword(auth, email, pass);
            if (result && result.user) {
                await createOrUpdateUserProfile(result.user);
                await sendEmailVerification(result.user);
                
                registerFormView.classList.add('hidden');
                verifyEmailView.classList.remove('hidden');
                
                document.getElementById('email-form').reset();
                document.getElementById('register-form').reset();
                
                showLoader(false);

                verificationPollInterval = setInterval(async () => {
                    if (auth.currentUser) {
                        await auth.currentUser.reload();
                        if (auth.currentUser.emailVerified) {
                            clearInterval(verificationPollInterval);
                            isRegistering = false; 
                            await signOut(auth);
                           
                            verifyEmailView.classList.add('hidden');
                            emailFormView.classList.remove('hidden');
                            showToast("Email verified successfully! You can now log in.", 'success');
                        }
                    }
                }, 3000);
            }
        } catch(e) { 
            isRegistering = false;
            let msg = e.message;
            if (e.code === 'auth/email-already-in-use') msg = "Email is already in use.";
            else if (e.code === 'auth/invalid-email') msg = "Invalid email format.";
            else if (e.code === 'auth/weak-password') msg = "Password is too weak.";
            else if (e.code === 'auth/missing-password') msg = "Please enter a password.";
            else if (msg.includes("Firebase:")) msg = "Registration failed. Please check your details.";
            
            showToast(msg, 'error'); 
            showLoader(false); 
        }
    };

    const handleForgotPassword = async (e) => {
        e.preventDefault();
        const email = document.getElementById('forgot-email').value;
        if (!email) {
            showToast("Please enter your email address.", 'error');
            return;
        }
        
        showLoader(true);
        try {
            await sendPasswordResetEmail(auth, email);
            showToast("Password reset link sent! Please check your email.", 'success');
            
            document.getElementById('forgot-form').reset();
            forgotPasswordView.classList.add('hidden');
            emailFormView.classList.remove('hidden');
            
            showLoader(false);
        } catch (e) {
            let msg = e.message;
            if (e.code === 'auth/invalid-email') msg = "Invalid email format.";
            if (e.code === 'auth/user-not-found') msg = "No user found with this email.";
            showToast(msg, 'error');
            showLoader(false);
        }
    };

    const anonBtn = document.getElementById('anonymous-signin-btn');
    if (anonBtn) anonBtn.addEventListener('click', () => handleLogin('anon'));

    const googleBtn = document.getElementById('google-signin-btn');
    if (googleBtn) googleBtn.addEventListener('click', () => handleLogin('google'));
    
    const emailForm = document.getElementById('email-form');
    if (emailForm) emailForm.addEventListener('submit', handleEmailAuth);

    const registerForm = document.getElementById('register-form');
    if (registerForm) registerForm.addEventListener('submit', handleRegisterAuth);

    const forgotForm = document.getElementById('forgot-form');
    if (forgotForm) forgotForm.addEventListener('submit', handleForgotPassword);
    
    const emailSignInBtn = document.getElementById('email-signin-btn');
    if (emailSignInBtn) emailSignInBtn.addEventListener('click', () => { 
        socialLoginView.classList.add('hidden'); 
        emailFormView.classList.remove('hidden'); 
    });

    const backBtn = document.getElementById('back-to-social-btn');
    if (backBtn) backBtn.addEventListener('click', () => { 
        emailFormView.classList.add('hidden'); 
        socialLoginView.classList.remove('hidden'); 
    });

    const toggleRegBtn = document.getElementById('toggle-register-btn');
    const backToLoginBtn = document.getElementById('back-to-login-btn');
    const forgotBtn = document.getElementById('forgot-password-btn');
    const backFromForgotBtn = document.getElementById('back-to-login-from-forgot-btn');

    if(toggleRegBtn) toggleRegBtn.addEventListener('click', (e) => {
        e.preventDefault();
        emailFormView.classList.add('hidden');
        registerFormView.classList.remove('hidden');
    });

    if(backToLoginBtn) backToLoginBtn.addEventListener('click', (e) => {
        e.preventDefault();
        registerFormView.classList.add('hidden');
        emailFormView.classList.remove('hidden');
    });

    if(forgotBtn) forgotBtn.addEventListener('click', (e) => {
        e.preventDefault();
        emailFormView.classList.add('hidden');
        forgotPasswordView.classList.remove('hidden');
    });

    if(backFromForgotBtn) backFromForgotBtn.addEventListener('click', (e) => {
        e.preventDefault();
        forgotPasswordView.classList.add('hidden');
        emailFormView.classList.remove('hidden');
    });

    const togglePassBtns = document.querySelectorAll('.toggle-pass-btn');
    togglePassBtns.forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.preventDefault();
            const input = btn.closest('.password-wrapper').querySelector('input');
            const icon = btn.querySelector('i');
            if (input.type === 'password') {
                input.type = 'text';
                icon.classList.remove('fa-eye');
                icon.classList.add('fa-eye-slash');
            } else {
                input.type = 'password';
                icon.classList.remove('fa-eye-slash');
                icon.classList.add('fa-eye');
            }
        });
    });

    const passOverlay = document.getElementById('password-overlay');
    const regPassInput = document.getElementById('reg-password');
    const suggestedText = document.getElementById('overlay-suggested-password');
    const useSuggestedBtn = document.getElementById('overlay-use-suggested-btn');
    const useOwnBtn = document.getElementById('overlay-use-own-btn');
    
    const strengthContainer = document.getElementById('password-strength-container');
    const strengthFill = document.getElementById('strength-fill');
    const critLength = document.getElementById('crit-length');
    const critUpper = document.getElementById('crit-upper');
    const critLower = document.getElementById('crit-lower');
    const critNumber = document.getElementById('crit-number');

    if(regPassInput && passOverlay) {
        
        regPassInput.addEventListener('input', () => {
            const val = regPassInput.value;
            let score = 0;

            if (strengthContainer) strengthContainer.classList.remove('hidden');

            const lengthRegex = /.{6,}/;
            const upperRegex = /[A-Z]/;
            const lowerRegex = /[a-z]/;
            const numberSymbolRegex = /[0-9\W_]/;

            if (lengthRegex.test(val)) { critLength.className = 'valid'; score++; } 
            else { critLength.className = 'invalid'; }

            if (upperRegex.test(val)) { critUpper.className = 'valid'; score++; } 
            else { critUpper.className = 'invalid'; }

            if (lowerRegex.test(val)) { critLower.className = 'valid'; score++; } 
            else { critLower.className = 'invalid'; }

            if (numberSymbolRegex.test(val)) { critNumber.className = 'valid'; score++; } 
            else { critNumber.className = 'invalid'; }

            if (score === 1) { strengthFill.style.width = '25%'; strengthFill.style.backgroundColor = '#F44336'; }
            else if (score === 2) { strengthFill.style.width = '50%'; strengthFill.style.backgroundColor = '#FF9800'; }
            else if (score === 3) { strengthFill.style.width = '75%'; strengthFill.style.backgroundColor = '#FFEB3B'; }
            else if (score === 4) { strengthFill.style.width = '100%'; strengthFill.style.backgroundColor = '#4CAF50'; }
            else { strengthFill.style.width = '0%'; }
            
            if (val === '') {
                if (strengthContainer) strengthContainer.classList.add('hidden');
            }
        });

        regPassInput.addEventListener('focus', () => {
            if(regPassInput.value === '') {
                const chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*";
                let pass = "";
                for(let i=0; i<16; i++) {
                    pass += chars.charAt(Math.floor(Math.random() * chars.length));
                }
                suggestedText.textContent = pass;
                passOverlay.classList.add('active');
                regPassInput.blur(); 
            } else {
                if (strengthContainer) strengthContainer.classList.remove('hidden');
            }
        });

        useSuggestedBtn.addEventListener('click', (e) => {
            e.preventDefault();
            regPassInput.value = suggestedText.textContent;
            regPassInput.type = "text"; 
            
            const icon = regPassInput.parentElement.querySelector('.toggle-pass-btn i');
            if(icon) {
                icon.classList.remove('fa-eye');
                icon.classList.add('fa-eye-slash');
            }
            
            passOverlay.classList.remove('active');
            regPassInput.dispatchEvent(new Event('input'));
        });

        useOwnBtn.addEventListener('click', (e) => {
            e.preventDefault();
            passOverlay.classList.remove('active');
            
            setTimeout(() => {
                const tempVal = regPassInput.value;
                regPassInput.value = ' ';
                regPassInput.focus();
                regPassInput.value = tempVal;
            }, 10);
        });
    }

    const daySelect = document.getElementById('reg-dob-day');
    if(daySelect) {
        for (let i = 1; i <= 31; i++) {
            let opt = document.createElement('option');
            opt.value = i; opt.textContent = i;
            daySelect.appendChild(opt);
        }
    }

    const yearSelect = document.getElementById('reg-dob-year');
    if(yearSelect) {
        const currentYear = new Date().getFullYear();
        for (let i = currentYear; i >= 1905; i--) {
            let opt = document.createElement('option');
            opt.value = i; opt.textContent = i;
            yearSelect.appendChild(opt);
        }
    }
});