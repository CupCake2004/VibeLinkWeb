// Așteaptă ca întregul conținut al paginii să fie încărcat
document.addEventListener('DOMContentLoaded', () => {

    // --- SELECȚIA ELEMENTELOR DIN DOM ---
    // Vederi principale
    const socialLoginView = document.getElementById('social-login-view');
    const emailFormView = document.getElementById('email-form-view');
    
    // Titluri și Loader
    const subtitle = document.getElementById('subtitle');
    const loader = document.getElementById('loader');
    
    // Butoane din vederea socială
    const googleBtn = document.getElementById('google-signin-btn');
    const emailBtn = document.getElementById('email-signin-btn');
    const anonymousBtn = document.getElementById('anonymous-signin-btn');
    
    // Elemente din formularul de email
    const emailForm = document.getElementById('email-form');
    const emailInput = document.getElementById('email');
    const passwordInput = document.getElementById('password');
    const formSubmitBtn = document.getElementById('form-submit-btn');
    const toggleModeBtn = document.getElementById('toggle-mode-btn');
    const forgotPasswordBtn = document.getElementById('forgot-password-btn');
    const backToSocialBtn = document.getElementById('back-to-social-btn');

    // Mesaj de eroare
    const errorMessage = document.getElementById('error-message');

    // --- STAREA APLICAȚIEI (ECHIVALENTUL STATE DIN FLUTTER) ---
    let isLoginMode = true; // True pentru login, false pentru înregistrare

    // --- FUNCȚII PENTRU MANIPULAREA UI ---
    
    const showLoader = (show) => {
        if (show) {
            loader.classList.remove('hidden');
            // Ascunde ambele vederi principale când loader-ul e activ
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
        emailForm.reset(); // Golește input-urile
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

    // --- LOGICA DE AUTENTIFICARE (AICI SE INTEGREAZĂ FIREBASE) ---

    const signInWithGoogle = async () => {
        clearError();
        showLoader(true);
        console.log("Se încearcă autentificarea cu Google...");
        // TODO: Adaugă aici logica Firebase pentru Google Sign-In
        // Exemplu:
        // try {
        //   const user = await firebase.auth().signInWithPopup(googleProvider);
        //   const isTotpEnabled = await checkTotpStatus(user.uid);
        //   if (isTotpEnabled) { window.location.href = '/verify-totp.html'; }
        //   else { window.location.href = '/app.html'; }
        // } catch (error) { showError(error.message); }
        // finally { showLoader(false); showSocialLogin(); }
        
        // Simulare de succes după 2 secunde
        setTimeout(() => {
            console.log("Autentificare Google reușită (simulare).");
            showLoader(false);
            showSocialLogin();
        }, 2000);
    };

    const signInAnonymously = async () => {
        clearError();
        showLoader(true);
        console.log("Se încearcă autentificarea anonimă...");
        // TODO: Adaugă aici logica Firebase pentru Anonymous Sign-In
        
        // Simulare de eroare după 2 secunde
        setTimeout(() => {
            showError("Autentificarea anonimă a eșuat (simulare).");
            showLoader(false);
            showSocialLogin();
        }, 2000);
    };

    const handleEmailFormSubmit = async (event) => {
        event.preventDefault(); // Previne reîncărcarea paginii
        clearError();

        const email = emailInput.value.trim();
        const password = passwordInput.value.trim();

        // Validare simplă
        if (!email || !password) {
            showError("Email și parola sunt obligatorii.");
            return;
        }
        if (password.length < 6) {
            showError("Parola trebuie să aibă minim 6 caractere.");
            return;
        }

        showLoader(true);
        emailFormView.classList.add('hidden'); // Ascunde formularul pe durata încărcării

        if (isLoginMode) {
            console.log(`Încercare de login cu: ${email}`);
            // TODO: Adaugă aici logica Firebase pentru signInWithEmailAndPassword
        } else {
            console.log(`Încercare de înregistrare cu: ${email}`);
            // TODO: Adaugă aici logica Firebase pentru createUserWithEmailAndPassword
        }
        
        // Simulare
        setTimeout(() => {
             showError(`Operațiunea a eșuat pentru ${email} (simulare).`);
             showLoader(false);
             emailFormView.classList.remove('hidden'); // Reafișează formularul
        }, 2000);
    };

    // --- ATAȘAREA EVENIMENTELOR ---
    googleBtn.addEventListener('click', signInWithGoogle);
    anonymousBtn.addEventListener('click', signInAnonymously);
    emailBtn.addEventListener('click', showEmailForm);
    backToSocialBtn.addEventListener('click', showSocialLogin);

    toggleModeBtn.addEventListener('click', () => {
        isLoginMode = !isLoginMode; // Inversează modul
        updateFormUI();
    });

    emailForm.addEventListener('submit', handleEmailFormSubmit);

});