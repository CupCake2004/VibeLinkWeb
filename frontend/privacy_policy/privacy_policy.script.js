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
