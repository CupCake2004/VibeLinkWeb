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