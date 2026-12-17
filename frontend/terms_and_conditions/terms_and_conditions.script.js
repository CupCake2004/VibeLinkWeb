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
    "terms_brand_badge": [
        "Versiunea 1.0",
        "Version 1.0"
    ],
    "terms_sidebar_note_title": [
        "În vigoare",
        "In force"
    ],
    "terms_sidebar_note_text": [
        "Termenii se aplică din 17 decembrie 2026 și descriu funcțiile disponibile acum.",
        "These terms apply from 17 December 2026 and describe the features available today."
    ],
    "terms_page_subtitle": [
        "Regulile pentru folosirea VibeLink: contul, conversațiile anonime, jocurile, Reveal și conexiunile.",
        "The rules for using VibeLink: your account, anonymous conversations, games, Reveal and connections."
    ],
    "terms_draft_badge": [
        "În vigoare din 17.12.2026",
        "Effective 17 Dec 2026"
    ],
    "terms_overview_text_one": [
        "Acești termeni sunt acordul dintre tine și operatorul VibeLink. Creând un cont sau folosind aplicația, îi accepți.",
        "These terms are the agreement between you and the operator of VibeLink. By creating an account or using the app you accept them."
    ],
    "terms_overview_text_two": [
        "VibeLink te pune în legătură cu persoane necunoscute pentru conversații anonime și criptate de 15, 30 sau 45 de minute, care pot fi prelungite dacă amândoi vreți.",
        "VibeLink connects you with strangers for anonymous, encrypted conversations of 15, 30 or 45 minutes that can be extended if both of you want."
    ],
    "terms_overview_text_three": [
        "Modul în care prelucrăm datele este descris în Politica de confidențialitate, iar stocarea din browser în Politica privind modulele cookie.",
        "How we process data is described in the Privacy Policy, and browser storage in the Cookie Policy."
    ],
    "terms_summary_user_text": [
        "Folosești aplicația cu respect, în nume propriu, și îți protejezi contul.",
        "You use the app respectfully, in your own name, and protect your account."
    ],
    "terms_summary_service_text": [
        "Oferim conversații criptate, jocuri, Reveal cu acord reciproc, conexiuni, un jurnal și statistici.",
        "We provide encrypted conversations, games, Reveal with mutual consent, connections, a journal and statistics."
    ],
    "terms_summary_agreement_text": [
        "Poți înceta oricând; putem limita accesul celor care încalcă regulile.",
        "You can stop at any time; we may limit access for people who break the rules."
    ],
    "terms_eligibility_description": [
        "Pentru a folosi VibeLink ai nevoie de un cont, cu e-mail sau ca invitat.",
        "To use VibeLink you need an account, with e-mail or as a guest."
    ],
    "terms_account_age_text": [
        "Trebuie să ai cel puțin 18 ani. Conturile persoanelor mai tinere sunt închise când aflăm de ele.",
        "You must be at least 18 years old. Accounts of younger people are closed when we learn about them."
    ],
    "terms_account_information_text": [
        "Datele din cont trebuie să fie corecte și să-ți aparțină. Nu te da drept altă persoană. Unele funcții (conexiuni, analiza AI) cer un cont cu e-mail verificat.",
        "Account details must be accurate and yours. Do not impersonate anyone. Some features (connections, AI analysis) require an account with a verified e-mail."
    ],
    "terms_account_security_text": [
        "Păstrează parola secretă și activează verificarea în doi pași. Ești responsabil pentru ce se face din contul tău.",
        "Keep your password secret and turn on two-step verification. You are responsible for what happens in your account."
    ],
    "terms_account_note_text": [
        "Dacă observi o autentificare necunoscută, schimbă parola și deconectează celelalte dispozitive din Setări avansate → Parolă și securitate.",
        "If you notice an unknown sign-in, change your password and sign out other devices in Advanced settings → Password and security."
    ],
    "terms_conduct_description": [
        "Conversațiile sunt anonime, dar regulile sunt aceleași ca între oameni care se respectă.",
        "Conversations are anonymous, but the rules are those between people who respect each other."
    ],
    "terms_allowed_item_one": [
        "Conversații sincere și respectuoase.",
        "Honest, respectful conversations."
    ],
    "terms_allowed_item_two": [
        "Jocuri și Reveal doar cu acordul ambilor.",
        "Games and Reveal only with both people’s consent."
    ],
    "terms_allowed_item_three": [
        "Încheierea, blocarea sau raportarea unei conversații oricând.",
        "Ending, blocking or reporting a conversation at any time."
    ],
    "terms_allowed_item_four": [
        "Păstrarea pentru tine a ceea ce nu vrei să împărtășești.",
        "Keeping to yourself what you do not want to share."
    ],
    "terms_forbidden_item_one": [
        "Hărțuirea, amenințările, discursul instigator la ură și conținutul sexual nesolicitat.",
        "Harassment, threats, hate speech and unsolicited sexual content."
    ],
    "terms_forbidden_item_two": [
        "Contactul sexual cu minori sau orice conținut care exploatează minori.",
        "Sexual contact with minors or any content that exploits minors."
    ],
    "terms_forbidden_item_three": [
        "Spamul, înșelătoriile, cererile de bani și reclamele.",
        "Spam, scams, requests for money and advertising."
    ],
    "terms_forbidden_item_four": [
        "Încercarea de a afla identitatea partenerului fără acordul lui sau publicarea datelor altcuiva.",
        "Trying to find out a partner’s identity without consent or publishing someone else’s data."
    ],
    "terms_conduct_text_one": [
        "Mesajele fiind criptate, nu le citim. Raportarea și blocarea sunt principalele unelte de siguranță; un raport poate include contextul pe care ni-l trimiți tu.",
        "Because messages are encrypted we do not read them. Reporting and blocking are the main safety tools; a report can include the context you send us."
    ],
    "terms_conduct_text_two": [
        "Persoanele blocate nu mai sunt potrivite cu tine.",
        "People you block are no longer matched with you."
    ],
    "terms_content_description": [
        "Conținutul tău rămâne al tău.",
        "Your content remains yours."
    ],
    "terms_content_ownership_text": [
        "Mesajele, jurnalul, răspunsurile și profilul îți aparțin. Ești responsabil pentru ce trimiți.",
        "Messages, journal, answers and profile belong to you. You are responsible for what you send."
    ],
    "terms_content_platform_text": [
        "Aplicația, designul, jocurile, întrebările și marca VibeLink aparțin operatorului.",
        "The app, its design, games, questions and the VibeLink brand belong to the operator."
    ],
    "terms_license_text_one": [
        "Ne permiți să stocăm, să transmitem și să afișăm conținutul tău doar cât e necesar pentru funcționarea aplicației (de exemplu livrarea mesajelor cifrate sau afișarea profilului).",
        "You allow us to store, transmit and display your content only as needed to run the app (for example delivering encrypted messages or showing your profile)."
    ],
    "terms_license_text_two": [
        "Reflecțiile și imaginile din jurnal sunt generate de AI pentru uzul tău personal.",
        "Journal reflections and images are AI-generated for your personal use."
    ],
    "terms_service_description": [
        "Funcțiile pot evolua.",
        "Features may evolve."
    ],
    "terms_service_changes_text": [
        "Putem adăuga, modifica sau scoate funcții. Schimbările importante sunt anunțate în aplicație.",
        "We may add, change or remove features. Important changes are announced in the app."
    ],
    "terms_service_availability_text": [
        "Aplicația este oferită așa cum este, fără garanția disponibilității permanente; pot exista întreruperi pentru mentenanță.",
        "The app is provided as is, without a guarantee of permanent availability; there may be maintenance interruptions."
    ],
    "terms_service_external_text": [
        "Unele funcții folosesc servicii externe: Google Firebase, Google Vertex AI (jurnal), DeepInfra (analiza AI, cu acordul ambilor) și Brevo (e-mail). Analiza AI produce estimări, nu evaluări psihologice.",
        "Some features use external services: Google Firebase, Google Vertex AI (journal), DeepInfra (AI analysis, with both people’s consent) and Brevo (e-mail). The AI analysis produces estimates, not psychological assessments."
    ],
    "terms_termination_description": [
        "Putem limita sau închide accesul celor care încalcă acești termeni.",
        "We may limit or close access for people who break these terms."
    ],
    "terms_process_review_text": [
        "Analizăm raportările și semnalele automate de abuz.",
        "We review reports and automatic abuse signals."
    ],
    "terms_process_action_text": [
        "Măsurile merg de la avertisment și restricții temporare până la închiderea contului.",
        "Measures range from a warning and temporary restrictions to closing the account."
    ],
    "terms_process_appeal_text": [
        "Poți contesta o măsură din Setări → Raportează o problemă.",
        "You can appeal a measure in Settings → Report a problem."
    ],
    "terms_termination_note_text": [
        "Poți dezactiva sau șterge contul oricând; ștergerea devine definitivă după 30 de zile.",
        "You can deactivate or delete your account at any time; deletion becomes final after 30 days."
    ],
    "terms_liability_description": [
        "Răspunderea noastră este limitată în măsura permisă de lege.",
        "Our liability is limited to the extent permitted by law."
    ],
    "terms_warranty_text": [
        "Nu garantăm că un partener îți va plăcea sau că informațiile spuse de alții sunt adevărate.",
        "We do not guarantee that you will like a partner or that what others tell you is true."
    ],
    "terms_liability_limit_text": [
        "Nu răspundem pentru conținutul trimis de alți utilizatori sau pentru întâlnirile din afara aplicației. Nimic din acești termeni nu limitează drepturile tale de consumator.",
        "We are not responsible for content sent by other users or for meetings outside the app. Nothing in these terms limits your consumer rights."
    ],
    "terms_disputes_text": [
        "Încercăm mai întâi să rezolvăm amiabil orice nemulțumire trimisă din aplicație.",
        "We first try to settle amicably any complaint sent from the app."
    ],
    "terms_law_text": [
        "Se aplică legea română; litigiile sunt soluționate de instanțele competente din România, fără a afecta drepturile consumatorilor.",
        "Romanian law applies; disputes are settled by the competent courts in Romania, without affecting consumer rights."
    ],
    "terms_legal_placeholder": [
        "Datele de identificare ale operatorului (denumire, sediu, cod de identificare) vor fi publicate aici.",
        "The operator’s identification details (name, registered address, registration number) will be published here."
    ],
    "terms_updates_text_one": [
        "Putem actualiza termenii când aplicația se schimbă.",
        "We may update the terms when the app changes."
    ],
    "terms_updates_text_two": [
        "Folosirea aplicației după intrarea în vigoare a unei versiuni noi înseamnă acceptarea ei.",
        "Using the app after a new version takes effect means accepting it."
    ],
    "terms_updates_note_text": [
        "Schimbările importante sunt anunțate în aplicație înainte să se aplice.",
        "Important changes are announced in the app before they apply."
    ],
    "terms_version_value": [
        "1.0",
        "1.0"
    ],
    "terms_updated_value": [
        "17 decembrie 2026",
        "17 December 2026"
    ]
});

(() => {
    "use strict";

    const TERMS_ANIMATION_DURATION = 340;

    let termsState = null;

    function translateTerms(key) {
        return (
            window.LanguageProvider?.getText?.(key) ||
            key
        );
    }

    function translateTermsPage(overlay) {
        window.LanguageProvider?.translatePage?.();

        overlay
            .querySelectorAll(
                "[data-i18n-aria-label]"
            )
            .forEach((element) => {
                element.setAttribute(
                    "aria-label",
                    translateTerms(
                        element.dataset.i18nAriaLabel
                    )
                );
            });
    }

    function findTermsElements(containerId) {
        if (containerId) {
            const container =
                document.getElementById(containerId);

            if (!container) {
                return {
                    container: null,
                    overlay: null
                };
            }

            const overlay =
                container.matches?.(
                    "[data-terms-overlay]"
                )
                    ? container
                    : container.querySelector(
                        "[data-terms-overlay]"
                    );

            return {
                container,
                overlay
            };
        }

        const overlay =
            document.querySelector(
                "[data-terms-overlay]"
            );

        return {
            container: overlay,
            overlay
        };
    }

    function activateTermsContainer(
        container,
        overlay
    ) {
        const displayMode =
            container === overlay
                ? "grid"
                : "flex";

        container.style.setProperty(
            "position",
            "fixed",
            "important"
        );

        container.style.setProperty(
            "top",
            "0",
            "important"
        );

        container.style.setProperty(
            "right",
            "0",
            "important"
        );

        container.style.setProperty(
            "bottom",
            "0",
            "important"
        );

        container.style.setProperty(
            "left",
            "0",
            "important"
        );

        container.style.setProperty(
            "width",
            "100%",
            "important"
        );

        container.style.setProperty(
            "height",
            "100%",
            "important"
        );

        container.style.setProperty(
            "z-index",
            "10000",
            "important"
        );

        container.style.setProperty(
            "overflow",
            "hidden",
            "important"
        );

        container.style.setProperty(
            "display",
            displayMode,
            "important"
        );
    }

    function hideTermsContainer(container) {
        container?.style.setProperty(
            "display",
            "none",
            "important"
        );
    }

    function getTermsFocusableElements() {
        const overlay =
            termsState?.overlay;

        if (!overlay) {
            return [];
        }

        return Array.from(
            overlay.querySelectorAll(
                [
                    "a[href]",
                    "button:not([disabled])",
                    "[tabindex]:not([tabindex='-1'])"
                ].join(",")
            )
        ).filter((element) => {
            return (
                !element.hidden &&
                element.offsetParent !== null
            );
        });
    }

    function trapTermsFocus(event) {
        if (
            event.key !== "Tab" ||
            !termsState
        ) {
            return;
        }

        const focusableElements =
            getTermsFocusableElements();

        if (focusableElements.length === 0) {
            event.preventDefault();
            return;
        }

        const firstElement =
            focusableElements[0];

        const lastElement =
            focusableElements[
                focusableElements.length - 1
            ];

        if (
            event.shiftKey &&
            document.activeElement === firstElement
        ) {
            event.preventDefault();
            lastElement.focus();
            return;
        }

        if (
            !event.shiftKey &&
            document.activeElement === lastElement
        ) {
            event.preventDefault();
            firstElement.focus();
        }
    }

    function handleTermsKeydown(event) {
        if (!termsState) {
            return;
        }

        if (event.key === "Escape") {
            event.preventDefault();
            closeTermsOverlay();
            return;
        }

        trapTermsFocus(event);
    }

    function setActiveTermsSection(sectionId) {
        const overlay =
            termsState?.overlay;

        if (!overlay || !sectionId) {
            return;
        }

        overlay
            .querySelectorAll("[data-terms-nav]")
            .forEach((link) => {
                const isActive =
                    link.dataset.termsNav === sectionId;

                link.classList.toggle(
                    "is-active",
                    isActive
                );

                if (isActive) {
                    link.setAttribute(
                        "aria-current",
                        "location"
                    );
                } else {
                    link.removeAttribute(
                        "aria-current"
                    );
                }
            });
    }

    function updateTermsScrollSpy() {
        if (!termsState) {
            return;
        }

        termsState.scrollFrame = null;

        const {
            overlay,
            scrollArea
        } = termsState;

        const sections = Array.from(
            overlay.querySelectorAll(
                "[data-terms-section]"
            )
        );

        if (sections.length === 0) {
            return;
        }

        const scrollPosition =
            scrollArea.scrollTop + 170;

        let activeSection =
            sections[0].id;

        sections.forEach((section) => {
            if (
                section.offsetTop <= scrollPosition
            ) {
                activeSection = section.id;
            }
        });

        setActiveTermsSection(activeSection);
    }

    function scheduleTermsScrollSpy() {
        if (
            !termsState ||
            termsState.scrollFrame !== null
        ) {
            return;
        }

        termsState.scrollFrame =
            window.requestAnimationFrame(
                updateTermsScrollSpy
            );
    }

    function scrollToTermsSection(sectionId) {
        if (
            !termsState ||
            !sectionId
        ) {
            return;
        }

        const {
            overlay,
            scrollArea
        } = termsState;

        const section =
            overlay.querySelector(
                `#${sectionId}`
            );

        if (!section) {
            return;
        }

        scrollArea.scrollTo({
            top: section.offsetTop - 24,
            behavior: "smooth"
        });

        setActiveTermsSection(sectionId);
    }

    function handleTermsClick(event) {
        const closeButton = event.target.closest(
            "[data-terms-close]"
        );

        if (closeButton) {
            closeTermsOverlay();
            return;
        }

        const navigationLink = event.target.closest(
            "[data-terms-nav]"
        );

        if (!navigationLink) {
            return;
        }

        event.preventDefault();

        scrollToTermsSection(
            navigationLink.dataset.termsNav
        );
    }

    function handleTermsPopState() {
        if (termsState) {
            closeTermsOverlay();
        }
    }

    function startTermsEntrance() {
        const state = termsState;

        if (!state) {
            return;
        }

        state.firstAnimationFrame =
            window.requestAnimationFrame(() => {
                if (
                    !termsState ||
                    termsState !== state
                ) {
                    return;
                }

                state.secondAnimationFrame =
                    window.requestAnimationFrame(() => {
                        if (
                            !termsState ||
                            termsState !== state
                        ) {
                            return;
                        }

                        state.overlay.classList.add(
                            "is-open"
                        );

                        state.overlay.classList.remove(
                            "is-closing"
                        );

                        state.closeButton?.focus();
                    });
            });
    }

    function cancelTermsFrames(state) {
        if (!state) {
            return;
        }

        if (
            state.firstAnimationFrame !== null
        ) {
            window.cancelAnimationFrame(
                state.firstAnimationFrame
            );

            state.firstAnimationFrame = null;
        }

        if (
            state.secondAnimationFrame !== null
        ) {
            window.cancelAnimationFrame(
                state.secondAnimationFrame
            );

            state.secondAnimationFrame = null;
        }

        if (state.scrollFrame !== null) {
            window.cancelAnimationFrame(
                state.scrollFrame
            );

            state.scrollFrame = null;
        }
    }

    function finalizeTermsClose(state) {
        if (
            !state ||
            state.finalized
        ) {
            return;
        }

        state.finalized = true;

        window.clearTimeout(
            state.closeTimeout
        );

        cancelTermsFrames(state);

        state.controller?.abort();

        state.overlay.classList.remove(
            "is-open",
            "is-closing"
        );

        state.overlay.hidden = true;

        state.overlay.removeAttribute(
            "data-ready"
        );

        hideTermsContainer(
            state.container
        );

        document.body.classList.remove(
            "terms-overlay-open"
        );

        if (termsState === state) {
            termsState = null;
        }

        if (
            state.previousFocus &&
            typeof state.previousFocus.focus ===
                "function"
        ) {
            window.requestAnimationFrame(() => {
                state.previousFocus.focus();
            });
        }
    }

    function closeTermsOverlay(
        immediate = false
    ) {
        const state = termsState;

        if (
            !state ||
            state.isClosing
        ) {
            return;
        }

        state.isClosing = true;

        cancelTermsFrames(state);

        state.overlay.classList.remove(
            "is-open"
        );

        state.overlay.classList.add(
            "is-closing"
        );

        if (immediate) {
            finalizeTermsClose(state);
            return;
        }

        const handleTransitionEnd = (
            event
        ) => {
            if (
                event.target !== state.overlay ||
                event.propertyName !== "transform"
            ) {
                return;
            }

            state.overlay.removeEventListener(
                "transitionend",
                handleTransitionEnd
            );

            finalizeTermsClose(state);
        };

        state.overlay.addEventListener(
            "transitionend",
            handleTransitionEnd
        );

        state.closeTimeout =
            window.setTimeout(() => {
                state.overlay.removeEventListener(
                    "transitionend",
                    handleTransitionEnd
                );

                finalizeTermsClose(state);
            }, TERMS_ANIMATION_DURATION + 80);
    }

    window.destroyTermsConditions =
        function destroyTermsConditions() {
            closeTermsOverlay(true);
        };

    window.initTermsConditions =
        function initTermsConditions(
            containerId
        ) {
            if (termsState) {
                closeTermsOverlay(true);
            }

            const {
                container,
                overlay
            } = findTermsElements(containerId);

            if (!container) {
                console.error(
                    "[Terms] Parent container not found.",
                    containerId
                );

                return;
            }

            if (!overlay) {
                console.error(
                    "[Terms] Overlay element not found."
                );

                return;
            }

            const scrollArea =
                overlay.querySelector(
                    "#terms-scroll-area"
                );

            if (!scrollArea) {
                console.error(
                    "[Terms] Scroll area not found."
                );

                return;
            }

            const controller =
                new AbortController();

            const closeButton =
                overlay.querySelector(
                    "[data-terms-close]"
                );

            termsState = {
                container,
                overlay,
                scrollArea,
                closeButton,
                controller,
                previousFocus:
                    document.activeElement,
                firstAnimationFrame: null,
                secondAnimationFrame: null,
                scrollFrame: null,
                closeTimeout: null,
                isClosing: false,
                finalized: false
            };

            activateTermsContainer(
                container,
                overlay
            );

            overlay.hidden = false;
            overlay.dataset.ready = "true";

            overlay.classList.remove(
                "is-open",
                "is-closing"
            );

            document.body.classList.add(
                "terms-overlay-open"
            );

            translateTermsPage(overlay);

            overlay.addEventListener(
                "click",
                handleTermsClick,
                {
                    signal:
                        controller.signal
                }
            );

            scrollArea.addEventListener(
                "scroll",
                scheduleTermsScrollSpy,
                {
                    signal:
                        controller.signal,
                    passive: true
                }
            );

            document.addEventListener(
                "keydown",
                handleTermsKeydown,
                {
                    signal:
                        controller.signal
                }
            );

            window.addEventListener(
                "popstate",
                handleTermsPopState,
                {
                    signal:
                        controller.signal
                }
            );

            scrollArea.scrollTop = 0;

            setActiveTermsSection(
                "terms-overview"
            );

            startTermsEntrance();
        };

    function initializeStandaloneTermsPage() {
        const overlay =
            document.querySelector(
                "[data-terms-overlay]"
            );

        if (
            !overlay ||
            overlay.parentElement !== document.body
        ) {
            return;
        }

        window.initTermsConditions();
    }

    if (document.readyState === "loading") {
        document.addEventListener(
            "DOMContentLoaded",
            initializeStandaloneTermsPage,
            { once: true }
        );
    } else {
        initializeStandaloneTermsPage();
    }
})();