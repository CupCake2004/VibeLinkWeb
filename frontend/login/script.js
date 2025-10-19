// MODIFICARE CRUCIALĂ: Importăm din noul fișier de configurare, nu din index.html
import { 
    auth, 
    db, 
    googleProvider,
    signInWithPopup,
    signInWithEmailAndPassword,
    createUserWithEmailAndPassword,
    signInAnonymously,
    doc,
    getDoc
} from './firebase-config.js';

document.addEventListener('DOMContentLoaded', () => {

    // --- SELECȚIA ELEMENTELOR DIN DOM ---
    const socialLoginView = document.getElementById('social-login-view');
    const emailFormView = document.getElementById('email-form-view');
    const subtitle = document.getElementById('subtitle');
    const loader = document.getElementById('loader');
    const googleBtn = document.getElementById('google-signin-btn');
    const emailBtn = document.getElementById('email-signin-btn');
    const anonymousBtn = document.getElementById('anonymous-signin-btn');
    const emailForm = document.getElementById('email-form');
    const emailInput = document.getElementById('email');
    const passwordInput = document.getElementById('password');
    const formSubmitBtn = document.getElementById('form-submit-btn');
    const toggleModeBtn = document.getElementById('toggle-mode-btn');
    const forgotPasswordBtn = document.getElementById('forgot-password-btn');
    const backToSocialBtn = document.getElementById('back-to-social-btn');
    const errorMessage = document.getElementById('error-message');

    // --- STAREA APLICAȚIEI ---
    let isLoginMode = true;
    let isEmailViewVisible = false; // Ne ajută să știm ce să re-afișăm după loader

    // --- FUNCȚII PENTRU MANIPULAREA UI (VERSIUNE ÎMBUNĂTĂȚITĂ) ---
    
    const showLoader = (show) => {
        if (show) {
            loader.classList.remove('hidden');
            socialLoginView.classList.add('hidden');
            emailFormView.classList.add('hidden');
        } else {
            loader.classList.add('hidden');
            // Când ascundem loader-ul, ne asigurăm că afișăm înapoi vederea corectă
            if (isEmailViewVisible) {
                emailFormView.classList.remove('hidden');
            } else {
                socialLoginView.classList.remove('hidden');
            }
        }
    };

    const showError = (message) => {
        errorMessage.textContent = message;
        errorMessage.classList.add('show');
    };
    
    const clearError = () => {
        errorMessage.textContent = '';
        errorMessage.classList.remove('show');
    };

    const updateFormUI = () => {
        clearError();
        emailForm.reset();
        if (isLoginMode) {
            subtitle.textContent = 'Log in with Email';
            formSubmitBtn.textContent = 'Log In';
            toggleModeBtn.textContent = "Don't have an account? Register";
            forgotPasswordBtn.classList.remove('hidden');
        } else {
            subtitle.textContent = 'Register with Email';
            formSubmitBtn.textContent = 'Register';
            toggleModeBtn.textContent = 'Already have an account? Log In';
            forgotPasswordBtn.classList.add('hidden');
        }
    };

    const showEmailForm = () => {
        isLoginMode = true;
        isEmailViewVisible = true; // Setăm starea
        updateFormUI();
        socialLoginView.classList.add('hidden');
        emailFormView.classList.remove('hidden');
    };

    const showSocialLogin = () => {
        isEmailViewVisible = false; // Setăm starea
        subtitle.textContent = 'Log in to continue';
        emailFormView.classList.add('hidden');
        socialLoginView.classList.remove('hidden');
        clearError();
    };

    // --- LOGICA DE AUTENTIFICARE REALĂ CU FIREBASE ---

    const signInWithGoogle = async () => {
        clearError();
        showLoader(true);
        try {
            const result = await signInWithPopup(auth, googleProvider);
            console.log("Autentificare Google reușită:", result.user.displayName);
            // Redirecționare la succes
            window.location.href = '../app/app.html'; // <-- MODIFICARE APLICATĂ
        } catch (error) {
            showError(`Eroare Google: ${error.message}`);
            showLoader(false); // La eroare, ascunde loader-ul și arată înapoi butoanele
        }
    };

    const signInAnonymously = async () => {
        clearError();
        showLoader(true);
        try {
            await signInAnonymously(auth);
            console.log("Autentificare anonimă reușită.");
            window.location.href = '../app/app.html'; // <-- MODIFICARE APLICATĂ
        } catch (error) {
            showError(`Eroare: ${error.message}`);
            showLoader(false);
        }
    };

    const handleEmailFormSubmit = async (event) => {
        event.preventDefault();
        clearError();
        const email = emailInput.value.trim();
        const password = passwordInput.value.trim();

        if (!email || password.length < 6) {
            showError("Te rog, completează corect ambele câmpuri.");
            return;
        }

        showLoader(true);

        try {
            let userCredential;
            if (isLoginMode) {
                userCredential = await signInWithEmailAndPassword(auth, email, password);
            } else {
                userCredential = await createUserWithEmailAndPassword(auth, email, password);
            }
            console.log("Succes:", userCredential.user.email);
            window.location.href = '../app/app.html'; // <-- MODIFICARE APLICATĂ
        } catch (error) {
            switch (error.code) {
                case 'auth/user-not-found': showError('Nu există un cont cu acest email.'); break;
                case 'auth/wrong-password': showError('Parolă incorectă. Încearcă din nou.'); break;
                case 'auth/email-already-in-use': showError('Acest email este deja folosit.'); break;
                default: showError(error.message);
            }
            showLoader(false); // La eroare, ascunde loader-ul și arată înapoi formularul
        }
    };

    // --- ATAȘAREA EVENIMENTELOR ---
    googleBtn.addEventListener('click', signInWithGoogle);
    anonymousBtn.addEventListener('click', signInAnonymously);
    emailBtn.addEventListener('click', showEmailForm);
    backToSocialBtn.addEventListener('click', showSocialLogin);
    toggleModeBtn.addEventListener('click', () => { isLoginMode = !isLoginMode; updateFormUI(); });
    emailForm.addEventListener('submit', handleEmailFormSubmit);
});