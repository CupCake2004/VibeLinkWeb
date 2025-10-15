// Așteaptă ca întregul conținut al paginii să fie încărcat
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

    // --- FUNCȚII PENTRU MANIPULAREA UI ---
    
    const showLoader = (show) => {
        if (show) {
            loader.classList.remove('hidden');
            socialLoginView.classList.add('hidden');
            emailFormView.classList.add('hidden');
        } else {
            loader.classList.add('hidden');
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
            passwordInput.placeholder = "enter your password";
        } else {
            subtitle.textContent = 'Register with Email';
            formSubmitBtn.textContent = 'Register';
            toggleModeBtn.textContent = 'Already have an account? Log In';
            forgotPasswordBtn.classList.add('hidden');
            passwordInput.placeholder = "create a strong password";
        }
    };

    const showEmailForm = () => {
        isLoginMode = true;
        updateFormUI();
        socialLoginView.classList.add('hidden');
        emailFormView.classList.remove('hidden');
    };

    const showSocialLogin = () => {
        subtitle.textContent = 'Log in to continue';
        emailFormView.classList.add('hidden');
        socialLoginView.classList.remove('hidden');
        clearError();
    };

    // --- LOGICA DE AUTENTIFICARE (CU REDIRECȚIONARE SIMULATĂ) ---

    const signInWithGoogle = async () => {
        clearError();
        showLoader(true);
        console.log("Se încearcă autentificarea cu Google...");
        
        // Simulare și redirecționare
        setTimeout(() => {
            console.log("Autentificare Google reușită (simulare). Redirecționare...");
            window.location.href = 'app.html';
        }, 1000);
    };

    const signInAnonymously = async () => {
        clearError();
        showLoader(true);
        console.log("Se încearcă autentificarea anonimă...");

        // Simulare și redirecționare
        setTimeout(() => {
            console.log("Autentificare anonimă reușită (simulare). Redirecționare...");
            window.location.href = 'app.html';
        }, 1000);
    };

    const handleEmailFormSubmit = async (event) => {
        event.preventDefault();
        clearError();

        const email = emailInput.value.trim();
        const password = passwordInput.value.trim();

        if (!email || !password) {
            showError("Email și parola sunt obligatorii.");
            return;
        }
        if (password.length < 6) {
            showError("Parola trebuie să aibă minim 6 caractere.");
            return;
        }

        showLoader(true);
        emailFormView.classList.add('hidden');

        // Simulare și redirecționare
        setTimeout(() => {
            console.log("Login/Register reușit (simulare). Redirecționare...");
            window.location.href = 'app.html';
        }, 1000);
    };

    // --- ATAȘAREA EVENIMENTELOR ---
    googleBtn.addEventListener('click', signInWithGoogle);
    anonymousBtn.addEventListener('click', signInAnonymously);
    emailBtn.addEventListener('click', showEmailForm);
    backToSocialBtn.addEventListener('click', showSocialLogin);

    toggleModeBtn.addEventListener('click', () => {
        isLoginMode = !isLoginMode;
        updateFormUI();
    });

    emailForm.addEventListener('submit', handleEmailFormSubmit);

});