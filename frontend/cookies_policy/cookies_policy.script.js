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