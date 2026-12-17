// Legal text v1.0 (2026-12-17): registered into the shared language provider so the
// template's data-i18n keys show the real text in the app (the HTML holds the Romanian text).
(function registerLegalText(text) {
    const tables = window.LanguageProvider?.translations;
    if (!tables) return;
    for (const [key, [ro, en]] of Object.entries(text)) {
        (tables.ro ||= {})[key] = ro;
        (tables.en ||= {})[key] = en;
    }
})({
    "privacy_document_title": [
        "VibeLink - Politica de confidențialitate",
        "VibeLink - Privacy Policy"
    ],
    "privacy_sidebar_note_title": [
        "Versiunea 1.0",
        "Version 1.0"
    ],
    "privacy_sidebar_note_description": [
        "În vigoare din 17 decembrie 2026. Descrie funcțiile disponibile acum în VibeLink.",
        "Effective 17 December 2026. Describes the features available in VibeLink today."
    ],
    "privacy_subtitle": [
        "Ce date prelucrează VibeLink, de ce, cine le mai primește și cum le controlezi.",
        "What data VibeLink processes, why, who else receives it and how you control it."
    ],
    "privacy_document_status": [
        "În vigoare din 17.12.2026",
        "Effective 17 Dec 2026"
    ],
    "privacy_test_1": [
        "VibeLink este o aplicație web pentru conversații anonime de 15, 30 sau 45 de minute, cu jocuri, un profil „Descoperă-mă”, un jurnal personal și conexiuni între persoane care au ales să se cunoască.",
        "VibeLink is a web app for anonymous 15, 30 or 45 minute conversations, with games, a “Discover me” profile, a personal journal and connections between people who chose to get to know each other."
    ],
    "privacy_test_2": [
        "Mesajele din conversații sunt criptate cap-coadă pe dispozitivul tău. Serverele noastre transportă doar text cifrat, pe care nu îl pot citi. În conversație, partenerul vede un pseudonim valabil doar pentru acea cameră, nu contul tău.",
        "Conversation messages are end-to-end encrypted on your device. Our servers only carry ciphertext they cannot read. In a conversation your partner sees a pseudonym valid only for that room, not your account."
    ],
    "privacy_test_3": [
        "Identitatea ta (nume afișat și nume de utilizator) și indiciile din „Descoperă-mă” ajung la partener doar prin Reveal, după ce amândoi sunteți de acord. Analiza AI a unei conversații pornește doar cu acordul ambilor participanți.",
        "Your identity (display name and username) and your “Discover me” clues reach your partner only through Reveal, after both of you agree. The AI analysis of a conversation runs only with the consent of both participants."
    ],
    "privacy_test_4": [
        "Colectăm doar ce este necesar pentru funcțiile pe care le folosești.",
        "We collect only what the features you use need."
    ],
    "privacy_test_5": [
        "Datele contului și ale profilului, introduse sau alese de tine:",
        "Account and profile data you enter or choose:"
    ],
    "privacy_test_6": [
        "Adresa de e-mail și parola (parola este gestionată de Firebase Authentication; noi nu o vedem) sau un cont de invitat fără e-mail.",
        "E-mail address and password (the password is handled by Firebase Authentication; we never see it), or a guest account without e-mail."
    ],
    "privacy_test_7": [
        "Prenumele, numele, data nașterii și genul cerute la înregistrare; numele afișat, numele de utilizator, poza sau avatarul, descrierea și alegerea unui profil privat.",
        "First name, last name, date of birth and gender asked at sign-up; display name, username, photo or avatar, description and the choice of a private profile."
    ],
    "privacy_test_8": [
        "Răspunsurile din „Descoperă-mă” (de exemplu muzica preferată sau data nașterii), indiciile permise în jocuri și preferințele tale: limbă, temă, emoții preferate, limită zilnică, filtru de conținut.",
        "Your “Discover me” answers (for example favourite music or birth date), the clues you allow in games and your preferences: language, theme, preferred emotions, daily limit, content filter."
    ],
    "privacy_test_9": [
        "Conținutul pe care îl creezi și activitatea în aplicație:",
        "Content you create and your activity in the app:"
    ],
    "privacy_test_10": [
        "Mesajele din conversații, pe server doar cifrate; textul clar există numai pe dispozitivele participanților.",
        "Conversation messages, stored on the server only in encrypted form; the readable text exists only on the participants’ devices."
    ],
    "privacy_test_11": [
        "Datele conversației: pseudonimele camerei, durata și prelungirile, numărul de mesaje, jocurile (alegeri, scoruri, progresul spre Reveal), blocările și raportările.",
        "Conversation data: room pseudonyms, duration and extensions, message count, games (choices, scores, Reveal progress), blocks and reports."
    ],
    "privacy_test_12": [
        "Jurnalul (texte, reflecții și imagini generate), conexiunile, ghicitoarea zilnică, Time Bank, seria de zile, realizările și timpul petrecut în aplicație.",
        "The journal (entries, generated reflections and images), connections, the daily riddle, Time Bank, streaks, achievements and time spent in the app."
    ],
    "privacy_test_13": [
        "Informații tehnice și de securitate:",
        "Technical and security information:"
    ],
    "privacy_test_14": [
        "Identificatori de dispozitiv și de sesiune, tipul de browser și de sistem, adresa IP și ora autentificărilor (pentru Activitatea de conectare și alertele de securitate); la înregistrare, țara aproximativă după IP, pentru limba și moneda implicite.",
        "Device and session identifiers, browser and system type, IP address and sign-in times (for Login activity and security alerts); at sign-up, the approximate country from the IP, for the default language and currency."
    ],
    "privacy_test_15": [
        "Cheile publice de criptare ale dispozitivului; cheile private rămân în browserul tău.",
        "Your device’s public encryption keys; the private keys stay in your browser."
    ],
    "privacy_test_16": [
        "Semnale anti-abuz de la Firebase App Check (reCAPTCHA) și jurnale tehnice de erori.",
        "Anti-abuse signals from Firebase App Check (reCAPTCHA) and technical error logs."
    ],
    "privacy_test_17": [
        "Folosim datele doar pentru scopurile de mai jos. Nu vindem date personale și nu afișăm reclame.",
        "We use data only for the purposes below. We do not sell personal data and we do not show ads."
    ],
    "privacy_test_18": [
        "Contul, potrivirea cu un partener, livrarea mesajelor criptate, jocurile, Reveal, conexiunile, jurnalul, ghicitoarea zilnică, Time Bank, statisticile și realizările.",
        "Your account, matching with a partner, delivering encrypted messages, games, Reveal, connections, the journal, the daily riddle, Time Bank, statistics and achievements."
    ],
    "privacy_test_19": [
        "Protejarea conturilor (verificare în doi pași, alerte, dispozitive de încredere, recuperare), blocări, raportări și limitarea abuzurilor.",
        "Protecting accounts (two-step verification, alerts, trusted devices, recovery), blocks, reports and limiting abuse."
    ],
    "privacy_test_20": [
        "Remedierea erorilor și fiabilitatea, pe baza jurnalelor tehnice. Nu folosim mesajele tale pentru a antrena modele AI.",
        "Fixing errors and keeping the service reliable, using technical logs. We do not use your messages to train AI models."
    ],
    "privacy_test_21": [
        "E-mailuri despre cont și securitate (coduri de verificare, recuperare, alerte). Nu trimitem mesaje de marketing.",
        "Account and security e-mails (verification codes, recovery, alerts). We do not send marketing messages."
    ],
    "privacy_test_22": [
        "Prelucrăm datele pe temeiurile prevăzute de Regulamentul (UE) 2016/679 (GDPR):",
        "We process data on the legal bases of Regulation (EU) 2016/679 (GDPR):"
    ],
    "privacy_test_23": [
        "Executarea contractului: contul, conversațiile, jocurile, conexiunile și celelalte funcții pe care le folosești.",
        "Performance of the contract: your account, conversations, games, connections and the other features you use."
    ],
    "privacy_test_24": [
        "Fără aceste date aplicația nu poate funcționa; poți înceta oricând folosirea și îți poți șterge contul.",
        "Without this data the app cannot work; you can stop using it and delete your account at any time."
    ],
    "privacy_test_25": [
        "Consimțământ: analiza AI a conversației (acordul ambilor participanți), Reveal (acordul ambilor), notificările din browser, răspunsurile opționale din „Descoperă-mă” și jurnalul.",
        "Consent: the AI conversation analysis (both participants agree), Reveal (both agree), browser notifications, the optional “Discover me” answers and the journal."
    ],
    "privacy_test_26": [
        "Îți poți retrage consimțământul oricând din aplicație; retragerea nu afectează prelucrarea făcută înainte.",
        "You can withdraw consent at any time in the app; this does not affect processing done before."
    ],
    "privacy_test_27": [
        "Interes legitim: securitatea conturilor, prevenirea abuzurilor și a fraudei, jurnalele tehnice.",
        "Legitimate interest: account security, preventing abuse and fraud, technical logs."
    ],
    "privacy_test_28": [
        "Obligații legale: răspunsul la cererile autorităților și păstrarea datelor cerută de lege.",
        "Legal obligations: answering requests from authorities and keeping data where the law requires it."
    ],
    "privacy_test_29": [
        "Datele ajung la alții doar în situațiile de mai jos.",
        "Data reaches others only in the cases below."
    ],
    "privacy_test_30": [
        "Furnizori care prelucrează date în numele nostru: Google (Firebase: autentificare, bază de date, funcții, găzduire, notificări, App Check/reCAPTCHA; Vertex AI Gemini pentru jurnal; Cloud Translation pentru întrebările din FAQ), ipapi.co și ipify (țara și adresa IP la înregistrare), DeepInfra (modelul Qwen pentru analiza AI, doar cu acordul ambilor) și Brevo (e-mailuri de cont și securitate). Unii furnizori pot prelucra date în afara Spațiului Economic European, pe baza garanțiilor contractuale ale furnizorului.",
        "Providers processing data on our behalf: Google (Firebase: authentication, database, functions, hosting, notifications, App Check/reCAPTCHA; Vertex AI Gemini for the journal; Cloud Translation for FAQ questions), ipapi.co and ipify (country and IP address at sign-up), DeepInfra (the Qwen model for the AI analysis, only with both participants’ consent) and Brevo (account and security e-mails). Some providers may process data outside the European Economic Area under the provider’s contractual safeguards."
    ],
    "privacy_test_31": [
        "Putem dezvălui date dacă legea ne obligă (de exemplu la cererea unei instanțe sau autorități) ori pentru a proteja siguranța unei persoane. Mesajele criptate nu le putem citi, deci nu le putem dezvălui în clar.",
        "We may disclose data when the law requires it (for example at the request of a court or authority) or to protect someone’s safety. We cannot read encrypted messages, so we cannot disclose them in readable form."
    ],
    "privacy_test_32": [
        "Partenerul de conversație vede pseudonimul camerei, mesajele și jocurile voastre. Profilul public (nume afișat, utilizator, poză) e vizibil persoanelor autentificate; un profil privat arată doar numele și utilizatorul, iar restul doar conexiunilor. Identitatea și indiciile ajung la partener doar prin Reveal, cu acordul ambilor.",
        "Your conversation partner sees the room pseudonym, your messages and your games. Your public profile (display name, username, photo) is visible to signed-in people; a private profile shows only name and username, the rest only to connections. Identity and clues reach your partner only through Reveal, with both people’s consent."
    ],
    "privacy_sharing_notice_title": [
        "Fără vânzare de date",
        "No sale of data"
    ],
    "privacy_test_33": [
        "Nu vindem date personale, nu le folosim pentru reclame și nu construim profiluri publicitare.",
        "We do not sell personal data, use it for ads or build advertising profiles."
    ],
    "privacy_test_34": [
        "Păstrăm datele cât timp ai cont sau cât este nevoie pentru scopul lor, apoi le ștergem.",
        "We keep data while you have an account or as long as its purpose requires, then delete it."
    ],
    "privacy_test_35": [
        "Mesajele cifrate stau pe server doar până sunt primite, cel mult 7 zile; textul clar rămâne doar în browserele participanților.",
        "Encrypted messages stay on the server only until they are received, at most 7 days; readable text stays only in the participants’ browsers."
    ],
    "privacy_test_36": [
        "Contul, profilul, conexiunile, jurnalul și istoricul rămân până le ștergi sau până ștergi contul. Rezultatele analizei AI se păstrează ca cifre, nu ca text.",
        "Your account, profile, connections, journal and history remain until you delete them or your account. AI analysis results are kept as numbers, not text."
    ],
    "privacy_test_37": [
        "După cererea de ștergere a contului ai 30 de zile în care poți anula; apoi datele sunt șterse definitiv. Arhivele de export expiră după 7 zile. Jurnalele de securitate se păstrează limitat, pentru protecția conturilor.",
        "After you request account deletion you have 30 days to cancel; then the data is permanently deleted. Export archives expire after 7 days. Security logs are kept for a limited time to protect accounts."
    ],
    "privacy_test_38": [
        "Conform GDPR ai drepturile de mai jos; pe cele mai multe le exerciți direct din aplicație.",
        "Under the GDPR you have the rights below; most of them can be used directly in the app."
    ],
    "privacy_test_39": [
        "Setări → Setări avansate → Informații și permisiuni → Accesează informațiile tale.",
        "Settings → Advanced settings → Information and permissions → Access your information."
    ],
    "privacy_test_40": [
        "Corectezi profilul, e-mailul și preferințele din Setări.",
        "Correct your profile, e-mail and preferences in Settings."
    ],
    "privacy_test_41": [
        "Setări avansate → Exportă informațiile: primești o arhivă cu datele tale.",
        "Advanced settings → Export information: you receive an archive with your data."
    ],
    "privacy_test_42": [
        "Setări avansate → Proprietatea contului → Șterge contul. Poți șterge separat intrări din jurnal, istoricul de căutare sau conexiuni.",
        "Advanced settings → Account ownership → Delete account. You can also delete journal entries, search history or connections separately."
    ],
    "privacy_test_43": [
        "Poți dezactiva temporar contul, opri analiza AI și notificările sau face profilul privat.",
        "You can temporarily deactivate the account, turn off the AI analysis and notifications or make your profile private."
    ],
    "privacy_test_44": [
        "Te poți opune prelucrării bazate pe interes legitim. Poți depune plângere la Autoritatea Națională de Supraveghere a Prelucrării Datelor cu Caracter Personal (ANSPDCP, dataprotection.ro).",
        "You can object to processing based on legitimate interest. You can complain to the Romanian data protection authority (ANSPDCP, dataprotection.ro)."
    ],
    "privacy_test_45": [
        "Protejăm datele prin criptare, control al accesului și monitorizare.",
        "We protect data with encryption, access control and monitoring."
    ],
    "privacy_test_46": [
        "Mesajele sunt criptate cap-coadă cu protocolul Signal (OpenE2EE, cu chei post-cuantice); conexiunile folosesc HTTPS, iar regulile bazei de date dau fiecărui cont acces doar la datele sale.",
        "Messages are end-to-end encrypted with the Signal protocol (OpenE2EE, with post-quantum keys); connections use HTTPS and database rules give each account access only to its own data."
    ],
    "privacy_test_47": [
        "Oferim alerte de securitate, verificare în doi pași, coduri și contacte de recuperare și o listă de dispozitive de încredere. Niciun sistem nu este perfect sigur.",
        "We provide security alerts, two-step verification, recovery codes and contacts and a list of trusted devices. No system is perfectly secure."
    ],
    "privacy_test_48": [
        "Folosește o parolă unică și activează verificarea în doi pași.",
        "Use a unique password and turn on two-step verification."
    ],
    "privacy_test_49": [
        "Compară numărul de siguranță din conversație dacă vrei să verifici criptarea.",
        "Compare the safety number in the conversation if you want to check the encryption."
    ],
    "privacy_test_50": [
        "Nu împărtăși date sensibile cu necunoscuți și raportează comportamentele abuzive.",
        "Do not share sensitive data with strangers and report abusive behaviour."
    ],
    "privacy_test_51": [
        "VibeLink este destinat persoanelor de cel puțin 18 ani. Nu colectăm cu bună știință date de la persoane mai tinere.",
        "VibeLink is intended for people aged 18 or older. We do not knowingly collect data from younger people."
    ],
    "privacy_test_52": [
        "Dacă afli că un minor folosește VibeLink, scrie-ne din aplicație (Raportează o problemă) și vom închide contul.",
        "If you learn that a minor uses VibeLink, write to us in the app (Report a problem) and we will close the account."
    ],
    "privacy_test_53": [
        "Filtrul de conținut explicit, blocarea și raportarea sunt disponibile oricui, din conversație și din Setări.",
        "The explicit-content filter, blocking and reporting are available to everyone, in the conversation and in Settings."
    ],
    "privacy_test_54": [
        "Pentru întrebări sau cereri privind datele tale folosește butonul de mai jos (Setări → Raportează o problemă).",
        "For questions or requests about your data use the button below (Settings → Report a problem)."
    ],
    "privacy_test_55": [
        "Când politica se schimbă, actualizăm data versiunii și te anunțăm în aplicație înainte ca schimbările importante să se aplice.",
        "When the policy changes we update the version date and tell you in the app before important changes apply."
    ],
    "privacy_test_56": [
        "Operatorul datelor este administratorul aplicației VibeLink. Datele de identificare ale operatorului (denumire, sediu, cod de identificare) vor fi publicate aici.",
        "The data controller is the operator of the VibeLink app. The controller’s identification details (name, registered address, registration number) will be published here."
    ],
    "privacy_footer_status": [
        "Versiunea 1.0 · 17 decembrie 2026",
        "Version 1.0 · 17 December 2026"
    ]
});

(function privacyPolicyModule() {
    const OVERLAY_SELECTOR =
        '[data-privacy-overlay]';

    let privacyState = null;


    function getPrivacyOverlay(container) {
        if (
            container?.matches?.(
                OVERLAY_SELECTOR
            )
        ) {
            return container;
        }

        return (
            container?.querySelector?.(
                OVERLAY_SELECTOR
            ) ||
            document.querySelector(
                OVERLAY_SELECTOR
            )
        );
    }


    function translatePrivacyPage(root) {
        window.LanguageProvider
            ?.translatePage?.();

        root
            .querySelectorAll(
                '[data-i18n-aria-label]'
            )
            .forEach((element) => {
                const key =
                    element.dataset
                        .i18nAriaLabel;

                const translation =
                    window.LanguageProvider
                        ?.getText?.(key);

                if (
                    translation &&
                    translation !== key
                ) {
                    element.setAttribute(
                        'aria-label',
                        translation
                    );
                }
            });
    }


    function showPrivacyHost(container) {
        if (
            !container ||
            container === document.body
        ) {
            return;
        }

        container.style.setProperty(
            'position',
            'fixed',
            'important'
        );

        container.style.setProperty(
            'top',
            '0',
            'important'
        );

        container.style.setProperty(
            'left',
            '0',
            'important'
        );

        container.style.setProperty(
            'width',
            '100%',
            'important'
        );

        container.style.setProperty(
            'height',
            '100%',
            'important'
        );

        container.style.setProperty(
            'z-index',
            '10000',
            'important'
        );

        container.style.setProperty(
            'display',
            'flex',
            'important'
        );

        container.style.setProperty(
            'overflow',
            'hidden',
            'important'
        );
    }


    function hidePrivacyHost(container) {
        if (
            !container ||
            container === document.body
        ) {
            return;
        }

        container.style.setProperty(
            'display',
            'none',
            'important'
        );
    }


    function setActiveNavigation(
        root,
        sectionId
    ) {
        root
            .querySelectorAll(
                '[data-privacy-section]'
            )
            .forEach((link) => {
                const isActive =
                    link.dataset
                        .privacySection ===
                    sectionId;

                link.classList.toggle(
                    'is-active',
                    isActive
                );

                if (isActive) {
                    link.setAttribute(
                        'aria-current',
                        'true'
                    );
                } else {
                    link.removeAttribute(
                        'aria-current'
                    );
                }
            });
    }


    function scrollToPrivacySection(
        root,
        sectionId
    ) {
        const scrollArea =
            root.querySelector(
                '#privacy-policy-scroll-area'
            );

        const section =
            root.querySelector(
                `#${CSS.escape(sectionId)}`
            );

        if (
            !scrollArea ||
            !section
        ) {
            return;
        }

        const top =
            section.offsetTop - 28;

        scrollArea.scrollTo({
            top:
                Math.max(0, top),

            behavior:
                window.matchMedia(
                    '(prefers-reduced-motion: reduce)'
                ).matches
                    ? 'auto'
                    : 'smooth'
        });

        setActiveNavigation(
            root,
            sectionId
        );
    }


    function updatePrivacyScrollSpy(
        state
    ) {
        if (
            !state ||
            state.scrollFrame
        ) {
            return;
        }

        state.scrollFrame =
            window.requestAnimationFrame(
                () => {
                    state.scrollFrame = null;

                    const {
                        root,
                        scrollArea,
                        sections
                    } = state;

                    if (
                        !root ||
                        !scrollArea ||
                        sections.length === 0
                    ) {
                        return;
                    }

                    const position =
                        scrollArea.scrollTop +
                        Math.min(
                            240,
                            scrollArea.clientHeight *
                                0.32
                        );

                    let currentId =
                        sections[0].id;

                    sections.forEach(
                        (section) => {
                            if (
                                position >=
                                section.offsetTop
                            ) {
                                currentId =
                                    section.id;
                            }
                        }
                    );

                    setActiveNavigation(
                        root,
                        currentId
                    );
                }
            );
    }


    function finishPrivacyClose(
        state,
        afterClose
    ) {
        if (!state) {
            return;
        }

        window.clearTimeout(
            state.closeTimer
        );

        if (state.scrollFrame) {
            window.cancelAnimationFrame(
                state.scrollFrame
            );
        }

        state.controller?.abort();

        window.removeEventListener(
            'popstate',
            state.onPopState
        );

        state.root.classList.remove(
            'is-open',
            'is-closing'
        );

        state.root.hidden = true;

        state.root.removeAttribute(
            'data-ready'
        );

        hidePrivacyHost(
            state.host
        );

        document.body.style.overflow =
            state.previousBodyOverflow;

        if (privacyState === state) {
            privacyState = null;
        }

        if (
            typeof afterClose ===
            'function'
        ) {
            afterClose();
        }
    }


    function closePrivacyPolicy({
        immediate = false,
        afterClose = null
    } = {}) {
        const state =
            privacyState;

        if (!state) {
            return;
        }

        if (state.isClosing) {
            return;
        }

        state.isClosing = true;

        state.root.classList.remove(
            'is-open'
        );

        state.root.classList.add(
            'is-closing'
        );

        if (
            immediate ||
            window.matchMedia(
                '(prefers-reduced-motion: reduce)'
            ).matches
        ) {
            finishPrivacyClose(
                state,
                afterClose
            );

            return;
        }

        state.closeTimer =
            window.setTimeout(
                () => {
                    finishPrivacyClose(
                        state,
                        afterClose
                    );
                },
                290
            );
    }


    function handlePrivacyClick(
        event,
        state
    ) {
        const navigationLink =
            event.target.closest(
                '[data-privacy-section]'
            );

        if (
            navigationLink &&
            state.root.contains(
                navigationLink
            )
        ) {
            event.preventDefault();

            scrollToPrivacySection(
                state.root,
                navigationLink.dataset
                    .privacySection
            );

            return;
        }

        const closeButton =
            event.target.closest(
                '[data-privacy-close]'
            );

        if (
            closeButton &&
            state.root.contains(
                closeButton
            )
        ) {
            event.preventDefault();

            closePrivacyPolicy();

            return;
        }

        const settingsButton =
            event.target.closest(
                '[data-settings-target]'
            );

        if (
            settingsButton &&
            state.root.contains(
                settingsButton
            )
        ) {
            event.preventDefault();

            const target =
                settingsButton.dataset
                    .settingsTarget;

            closePrivacyPolicy({
                afterClose: () => {
                    if (
                        target ===
                        'export_information'
                    ) {
                        window.switchTab?.(
                            null,
                            'advanced_settings'
                        );

                        void window.openSettingsSubpage?.(
                            'export_information',
                            'advanced_settings',
                            settingsButton
                        );

                        return;
                    }

                    window.switchTab?.(
                        null,
                        target
                    );
                }
            });
        }
    }


    function handlePrivacyKeyboard(
        event
    ) {
        if (
            event.key === 'Escape'
        ) {
            closePrivacyPolicy();
        }
    }


    function buildPrivacyState(
        root,
        host
    ) {
        const controller =
            new AbortController();

        const scrollArea =
            root.querySelector(
                '#privacy-policy-scroll-area'
            );

        return {
            root,
            host,
            controller,
            scrollArea,

            sections:
                Array.from(
                    root.querySelectorAll(
                        '.privacy-observer-section'
                    )
                ),

            closeTimer:
                null,

            scrollFrame:
                null,

            isClosing:
                false,

            previousBodyOverflow:
                document.body.style
                    .overflow,

            onPopState:
                null
        };
    }


    window.initPrivacyPolicy =
        function initPrivacyPolicy(
            containerId
        ) {
            if (privacyState) {
                finishPrivacyClose(
                    privacyState
                );
            }

            const requestedHost =
                containerId
                    ? document.getElementById(
                        containerId
                    )
                    : null;

            const root =
                getPrivacyOverlay(
                    requestedHost
                );

            if (!root) {
                console.error(
                    'Privacy Policy overlay was not found.'
                );

                return;
            }

            const host =
                requestedHost ||
                root.parentElement ||
                document.body;

            showPrivacyHost(host);

            root.hidden = false;

            root.classList.remove(
                'is-open',
                'is-closing'
            );

            root.setAttribute(
                'data-ready',
                'true'
            );

            const state =
                buildPrivacyState(
                    root,
                    host
                );

            privacyState =
                state;

            translatePrivacyPage(
                root
            );

            document.body.style.overflow =
                'hidden';

            if (state.scrollArea) {
                state.scrollArea.scrollTop =
                    0;
            }

            setActiveNavigation(
                root,
                'privacy-overview'
            );

            const { signal } =
                state.controller;

            root.addEventListener(
                'click',
                (event) => {
                    handlePrivacyClick(
                        event,
                        state
                    );
                },
                { signal }
            );

            state.scrollArea
                ?.addEventListener(
                    'scroll',
                    () => {
                        updatePrivacyScrollSpy(
                            state
                        );
                    },
                    {
                        signal,
                        passive: true
                    }
                );

            document.addEventListener(
                'keydown',
                handlePrivacyKeyboard,
                { signal }
            );

            state.onPopState =
                function handlePrivacyPopState() {
                    closePrivacyPolicy();
                };

            window.addEventListener(
                'popstate',
                state.onPopState
            );

            window.requestAnimationFrame(
                () => {
                    window.requestAnimationFrame(
                        () => {
                            if (
                                privacyState ===
                                state
                            ) {
                                root.classList.add(
                                    'is-open'
                                );
                            }
                        }
                    );
                }
            );
        };


    window.destroyPrivacyPolicy =
        function destroyPrivacyPolicy() {
            closePrivacyPolicy({
                immediate: true
            });
        };


    function initializeStandalonePrivacyPage() {
        const root =
            document.querySelector(
                OVERLAY_SELECTOR
            );

        if (
            !root ||
            root.parentElement !==
                document.body ||
            privacyState
        ) {
            return;
        }

        window.initPrivacyPolicy();
    }


    if (
        document.readyState ===
        'loading'
    ) {
        document.addEventListener(
            'DOMContentLoaded',
            initializeStandalonePrivacyPage,
            { once: true }
        );
    } else {
        initializeStandalonePrivacyPage();
    }
})();
