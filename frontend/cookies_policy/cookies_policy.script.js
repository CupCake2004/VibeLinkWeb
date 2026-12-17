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
    "cookie_policy_brand_badge": [
        "Versiunea 1.0",
        "Version 1.0"
    ],
    "cookie_policy_sidebar_note_title": [
        "În vigoare",
        "In force"
    ],
    "cookie_policy_sidebar_note_text": [
        "Politica se aplică din 17 decembrie 2026.",
        "This policy applies from 17 December 2026."
    ],
    "cookie_policy_subtitle": [
        "Ce stochează VibeLink în browserul tău și de ce.",
        "What VibeLink stores in your browser and why."
    ],
    "cookie_policy_draft_badge": [
        "În vigoare din 17.12.2026",
        "Effective 17 Dec 2026"
    ],
    "cookie_policy_overview_text_one": [
        "VibeLink folosește un singur cookie propriu și stocare locală în browser, doar pentru funcționare, securitate și preferințe.",
        "VibeLink uses a single first-party cookie and local browser storage, only for operation, security and preferences."
    ],
    "cookie_policy_overview_text_two": [
        "Nu folosim cookie-uri de analiză, de marketing sau de reclame.",
        "We do not use analytics, marketing or advertising cookies."
    ],
    "cookie_policy_overview_text_three": [
        "Detalii despre datele personale găsești în Politica de confidențialitate.",
        "Details about personal data are in the Privacy Policy."
    ],
    "cookie_policy_summary_purpose_text": [
        "Te ținem autentificat, îți protejăm contul și îți păstrăm preferințele.",
        "Keep you signed in, protect your account and remember your preferences."
    ],
    "cookie_policy_summary_choice_text": [
        "Preferințele se schimbă din Setări; datele locale se șterg din browser.",
        "Preferences are changed in Settings; local data is cleared in your browser."
    ],
    "cookie_policy_summary_scope_text": [
        "Se aplică aplicației VibeLink de pe vibelink3-888ba.web.app.",
        "Applies to the VibeLink app on vibelink3-888ba.web.app."
    ],
    "cookie_policy_technologies_description": [
        "Folosim trei tipuri de stocare în browser.",
        "We use three kinds of browser storage."
    ],
    "cookie_policy_technology_cookie_text": [
        "Un cookie propriu, __session, doar dacă marchezi browserul ca dispozitiv de încredere.",
        "One first-party cookie, __session, only if you mark the browser as a trusted device."
    ],
    "cookie_policy_technology_storage_text": [
        "localStorage și sessionStorage pentru preferințe și sesiunea de securitate.",
        "localStorage and sessionStorage for preferences and the security session."
    ],
    "cookie_policy_technology_other_text": [
        "IndexedDB pentru autentificare, cheile de criptare și mesajele decriptate, care nu părăsesc dispozitivul.",
        "IndexedDB for sign-in, encryption keys and decrypted messages, which never leave the device."
    ],
    "cookie_policy_categories_description": [
        "Folosim doar primele două categorii.",
        "We use only the first two categories."
    ],
    "cookie_policy_category_required_text": [
        "Autentificare, securitate, criptare și protecție anti-abuz. Fără ele aplicația nu funcționează.",
        "Sign-in, security, encryption and anti-abuse protection. The app does not work without them."
    ],
    "cookie_policy_category_preferences_text": [
        "Limbă, temă, mărimea textului, filtrul de conținut și limita zilnică. Le schimbi din Setări.",
        "Language, theme, text size, content filter and daily limit. You change them in Settings."
    ],
    "cookie_policy_category_analytics_text": [
        "Nu folosim instrumente de analiză a traficului.",
        "We do not use traffic analytics tools."
    ],
    "cookie_policy_category_marketing_text": [
        "Nu afișăm reclame și nu folosim cookie-uri de marketing.",
        "We do not show ads or use marketing cookies."
    ],
    "cookie_policy_category_pending_status": [
        "Nefolosite",
        "Not used"
    ],
    "cookie_policy_third_parties_description": [
        "Câteva servicii externe pot stoca sau primi date tehnice.",
        "A few external services may store or receive technical data."
    ],
    "cookie_policy_third_parties_text_one": [
        "Google reCAPTCHA, folosit de Firebase App Check, poate seta propriile cookie-uri pentru a deosebi oamenii de programe automate.",
        "Google reCAPTCHA, used by Firebase App Check, may set its own cookies to tell people from automated programs."
    ],
    "cookie_policy_third_parties_text_two": [
        "Fonturile și pictogramele se încarcă de la Google Fonts și cdnjs, care primesc adresa IP a browserului.",
        "Fonts and icons load from Google Fonts and cdnjs, which receive the browser’s IP address."
    ],
    "cookie_policy_retention_description": [
        "Fiecare element are o durată limitată.",
        "Each item has a limited lifetime."
    ],
    "cookie_policy_retention_stage_one_text": [
        "Este creat când te autentifici, alegi o preferință sau marchezi browserul ca de încredere.",
        "It is created when you sign in, choose a preference or mark the browser as trusted."
    ],
    "cookie_policy_retention_stage_two_text": [
        "Este folosit doar de VibeLink, pentru scopul din tabel.",
        "It is used only by VibeLink, for the purpose in the table."
    ],
    "cookie_policy_retention_stage_three_text": [
        "Expiră la durata din tabel, la deconectare sau când ștergi datele browserului.",
        "It expires after the period in the table, when you sign out or when you clear browser data."
    ],
    "cookie_policy_choices_text_one": [
        "Poți șterge cookie-urile și datele site-ului din setările browserului; vei fi deconectat și cheile de criptare locale se vor pierde.",
        "You can delete cookies and site data in your browser settings; you will be signed out and local encryption keys will be lost."
    ],
    "cookie_policy_choices_text_two": [
        "Dispozitivele de încredere se gestionează din Setări avansate → Parolă și securitate → Dispozitive de încredere.",
        "Trusted devices are managed in Advanced settings → Password and security → Trusted devices."
    ],
    "cookie_policy_preferences_unavailable": [
        "Nu este nevoie de un panou de consimțământ: folosim doar stocare necesară și preferințe pe care le alegi tu.",
        "No consent panel is needed: we use only necessary storage and preferences you choose."
    ],
    "cookie_policy_updates_text_one": [
        "Actualizăm această politică dacă se schimbă ce stocăm în browser.",
        "We update this policy if what we store in the browser changes."
    ],
    "cookie_policy_updates_text_two": [
        "Data versiunii arată ultima modificare.",
        "The version date shows the latest change."
    ],
    "cookie_policy_update_note_text": [
        "Dacă vom adăuga cookie-uri opționale, îți vom cere acordul înainte.",
        "If we add optional cookies we will ask for your consent first."
    ],
    "cookie_policy_version_value": [
        "1.0",
        "1.0"
    ],
    "cookie_policy_updated_value": [
        "17 decembrie 2026",
        "17 December 2026"
    ],
    "cookie_policy_table_r1_1": [
        "VibeLink (Firebase Authentication)",
        "VibeLink (Firebase Authentication)"
    ],
    "cookie_policy_table_r1_2": [
        "Te menține autentificat",
        "Keeps you signed in"
    ],
    "cookie_policy_table_r1_3": [
        "IndexedDB în browser",
        "IndexedDB in the browser"
    ],
    "cookie_policy_table_r1_4": [
        "Până te deconectezi",
        "Until you sign out"
    ],
    "cookie_policy_table_r2_1": [
        "VibeLink: dispozitiv de încredere",
        "VibeLink: trusted device"
    ],
    "cookie_policy_table_r2_2": [
        "Recunoaște browserul pe care l-ai marcat ca de încredere",
        "Recognises a browser you marked as trusted"
    ],
    "cookie_policy_table_r2_3": [
        "Cookie __session (HttpOnly, securizat)",
        "__session cookie (HttpOnly, secure)"
    ],
    "cookie_policy_table_r2_4": [
        "30 de zile",
        "30 days"
    ],
    "cookie_policy_table_r3_1": [
        "VibeLink: criptare",
        "VibeLink: encryption"
    ],
    "cookie_policy_table_r3_2": [
        "Cheile private și mesajele conversațiilor, doar pe dispozitivul tău",
        "Private keys and conversation messages, only on your device"
    ],
    "cookie_policy_table_r3_3": [
        "IndexedDB în browser",
        "IndexedDB in the browser"
    ],
    "cookie_policy_table_r3_4": [
        "Până ștergi datele browserului",
        "Until you clear browser data"
    ],
    "cookie_policy_table_r4_1": [
        "VibeLink: securitate",
        "VibeLink: security"
    ],
    "cookie_policy_table_r4_2": [
        "Sesiunea de securitate și confirmarea verificării în doi pași",
        "Security session and two-step verification confirmation"
    ],
    "cookie_policy_table_r4_3": [
        "localStorage, sessionStorage",
        "localStorage, sessionStorage"
    ],
    "cookie_policy_table_r4_4": [
        "Până la 30 de zile",
        "Up to 30 days"
    ],
    "cookie_policy_table_r5_1": [
        "VibeLink: preferințe",
        "VibeLink: preferences"
    ],
    "cookie_policy_table_r5_2": [
        "Limbă, temă, mărimea textului, filtrul de conținut, limita zilnică",
        "Language, theme, text size, content filter, daily limit"
    ],
    "cookie_policy_table_r5_3": [
        "localStorage",
        "localStorage"
    ],
    "cookie_policy_table_r5_4": [
        "Până le schimbi sau ștergi datele browserului",
        "Until you change them or clear browser data"
    ],
    "cookie_policy_table_r6_1": [
        "Google reCAPTCHA (Firebase App Check)",
        "Google reCAPTCHA (Firebase App Check)"
    ],
    "cookie_policy_table_r6_2": [
        "Protejează serverul de abuzuri automate",
        "Protects the server from automated abuse"
    ],
    "cookie_policy_table_r6_3": [
        "Cookie-uri și stocare Google",
        "Google cookies and storage"
    ],
    "cookie_policy_table_r6_4": [
        "Conform politicii Google",
        "Per Google’s policy"
    ],
    "cookie_policy_table_r7_1": [
        "Google Fonts, cdnjs (Font Awesome)",
        "Google Fonts, cdnjs (Font Awesome)"
    ],
    "cookie_policy_table_r7_2": [
        "Fonturi și pictograme",
        "Fonts and icons"
    ],
    "cookie_policy_table_r7_3": [
        "Cerere de rețea; nu setăm cookie-uri",
        "Network request; we set no cookies"
    ],
    "cookie_policy_table_r7_4": [
        "—",
        "—"
    ]
});

(() => {
    "use strict";

    const COOKIE_POLICY_ANIMATION_DURATION = 340;

    let cookiePolicyState = null;

    function translateCookiePolicy(key) {
        return (
            window.LanguageProvider?.getText?.(key) ||
            key
        );
    }

    function translateCookiePolicyPage(overlay) {
        window.LanguageProvider?.translatePage?.();

        overlay
            .querySelectorAll(
                "[data-i18n-aria-label]"
            )
            .forEach((element) => {
                element.setAttribute(
                    "aria-label",
                    translateCookiePolicy(
                        element.dataset.i18nAriaLabel
                    )
                );
            });
    }

    function findCookiePolicyElements(containerId) {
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
                "[data-cookie-policy-overlay]"
            )
                ? container
                : container.querySelector(
                    "[data-cookie-policy-overlay]"
                );

        return {
            container,
            overlay
        };
    }

    function activateCookiePolicyContainer(
        container,
        overlay
    ) {
        const containerDisplay =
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
            containerDisplay,
            "important"
        );
    }

    function hideCookiePolicyContainer(
        container
    ) {
        if (!container) {
            return;
        }

        container.style.setProperty(
            "display",
            "none",
            "important"
        );
    }

    function getCookiePolicyFocusableElements() {
        const overlay =
            cookiePolicyState?.overlay;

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

    function trapCookiePolicyFocus(event) {
        if (
            event.key !== "Tab" ||
            !cookiePolicyState
        ) {
            return;
        }

        const focusableElements =
            getCookiePolicyFocusableElements();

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

    function handleCookiePolicyKeydown(event) {
        if (!cookiePolicyState) {
            return;
        }

        if (event.key === "Escape") {
            event.preventDefault();
            closeCookiePolicyOverlay();
            return;
        }

        trapCookiePolicyFocus(event);
    }

    function setActiveCookiePolicySection(
        sectionId
    ) {
        const overlay =
            cookiePolicyState?.overlay;

        if (!overlay || !sectionId) {
            return;
        }

        overlay
            .querySelectorAll("[data-cookie-nav]")
            .forEach((link) => {
                const isActive =
                    link.dataset.cookieNav === sectionId;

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

    function updateCookiePolicyScrollSpy() {
        if (!cookiePolicyState) {
            return;
        }

        cookiePolicyState.scrollFrame = null;

        const {
            overlay,
            scrollArea
        } = cookiePolicyState;

        const sections = Array.from(
            overlay.querySelectorAll(
                "[data-cookie-section]"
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

        setActiveCookiePolicySection(
            activeSection
        );
    }

    function scheduleCookiePolicyScrollSpy() {
        if (
            !cookiePolicyState ||
            cookiePolicyState.scrollFrame !== null
        ) {
            return;
        }

        cookiePolicyState.scrollFrame =
            window.requestAnimationFrame(
                updateCookiePolicyScrollSpy
            );
    }

    function scrollToCookiePolicySection(
        sectionId
    ) {
        if (
            !cookiePolicyState ||
            !sectionId
        ) {
            return;
        }

        const {
            overlay,
            scrollArea
        } = cookiePolicyState;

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

        setActiveCookiePolicySection(
            sectionId
        );
    }

    function handleCookiePolicyClick(event) {
        const closeButton = event.target.closest(
            "[data-cookie-close]"
        );

        if (closeButton) {
            closeCookiePolicyOverlay();
            return;
        }

        const navigationLink = event.target.closest(
            "[data-cookie-nav]"
        );

        if (!navigationLink) {
            return;
        }

        event.preventDefault();

        scrollToCookiePolicySection(
            navigationLink.dataset.cookieNav
        );
    }

    function handleCookiePolicyPopState() {
        if (!cookiePolicyState) {
            return;
        }

        closeCookiePolicyOverlay();
    }

    function startCookiePolicyEntrance() {
        const state = cookiePolicyState;

        if (!state) {
            return;
        }

        state.firstAnimationFrame =
            window.requestAnimationFrame(() => {
                if (!cookiePolicyState) {
                    return;
                }

                state.secondAnimationFrame =
                    window.requestAnimationFrame(() => {
                        if (
                            !cookiePolicyState ||
                            cookiePolicyState !== state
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

    function cancelCookiePolicyFrames(state) {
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

    function finalizeCookiePolicyClose(
        state
    ) {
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

        cancelCookiePolicyFrames(state);

        state.controller?.abort();

        state.overlay.classList.remove(
            "is-open",
            "is-closing"
        );

        state.overlay.hidden = true;

        state.overlay.removeAttribute(
            "data-ready"
        );

        hideCookiePolicyContainer(
            state.container
        );

        document.body.classList.remove(
            "cookie-policy-overlay-open"
        );

        if (cookiePolicyState === state) {
            cookiePolicyState = null;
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

    function closeCookiePolicyOverlay(
        immediate = false
    ) {
        const state =
            cookiePolicyState;

        if (
            !state ||
            state.isClosing
        ) {
            return;
        }

        state.isClosing = true;

        cancelCookiePolicyFrames(state);

        state.overlay.classList.remove(
            "is-open"
        );

        state.overlay.classList.add(
            "is-closing"
        );

        if (immediate) {
            finalizeCookiePolicyClose(state);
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

            finalizeCookiePolicyClose(state);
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

                finalizeCookiePolicyClose(state);
            }, COOKIE_POLICY_ANIMATION_DURATION + 80);
    }

    window.destroyCookiesPolicy =
        function destroyCookiesPolicy() {
            closeCookiePolicyOverlay(true);
        };

    window.initCookiesPolicy =
        function initCookiesPolicy(containerId) {
            if (cookiePolicyState) {
                closeCookiePolicyOverlay(true);
            }

            const {
                container,
                overlay
            } = findCookiePolicyElements(
                containerId
            );

            if (!container) {
                console.error(
                    "[CookiePolicy] Parent container not found.",
                    containerId
                );

                return;
            }

            if (!overlay) {
                console.error(
                    "[CookiePolicy] Overlay element not found."
                );

                return;
            }

            const scrollArea =
                overlay.querySelector(
                    "#cookie-policy-scroll-area"
                );

            if (!scrollArea) {
                console.error(
                    "[CookiePolicy] Scroll area not found."
                );

                return;
            }

            const controller =
                new AbortController();

            const closeButton =
                overlay.querySelector(
                    "[data-cookie-close]"
                );

            cookiePolicyState = {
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

            activateCookiePolicyContainer(
                container,
                overlay
            );

            overlay.hidden = false;

            overlay.dataset.ready =
                "true";

            overlay.classList.remove(
                "is-open",
                "is-closing"
            );

            document.body.classList.add(
                "cookie-policy-overlay-open"
            );

            translateCookiePolicyPage(
                overlay
            );

            overlay.addEventListener(
                "click",
                handleCookiePolicyClick,
                {
                    signal:
                        controller.signal
                }
            );

            scrollArea.addEventListener(
                "scroll",
                scheduleCookiePolicyScrollSpy,
                {
                    signal:
                        controller.signal,
                    passive: true
                }
            );

            document.addEventListener(
                "keydown",
                handleCookiePolicyKeydown,
                {
                    signal:
                        controller.signal
                }
            );

            window.addEventListener(
                "popstate",
                handleCookiePolicyPopState,
                {
                    signal:
                        controller.signal
                }
            );

            scrollArea.scrollTop = 0;

            setActiveCookiePolicySection(
                "cookie-policy-overview"
            );

            startCookiePolicyEntrance();
        };
})();