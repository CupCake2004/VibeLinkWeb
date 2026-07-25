console.log(
    'Contact Information Script Loaded'
);

const CONTACT_INFORMATION_PARENT =
    'advanced_settings';

const CONTACT_INFORMATION_TARGETS =
    new Set([
        'email_address',
        'phone_number',
        'recovery_methods'
    ]);

const ContactInformationPage = {
    root:
        null,

    backButton:
        null,

    infoButton:
        null,

    tooltipWrapper:
        null,

    eventController:
        null,


    getTranslation(key) {
        return (
            window.LanguageProvider
                ?.getText?.(key) ||
            key
        );
    },


    translatePage() {
        window.LanguageProvider
            ?.translatePage?.();

        this.root
            ?.querySelectorAll(
                '[data-i18n-aria-label]'
            )
            .forEach(
                (element) => {
                    element.setAttribute(
                        'aria-label',

                        this.getTranslation(
                            element.dataset
                                .i18nAriaLabel
                        )
                    );
                }
            );
    },


    goBack() {
        if (
            typeof window
                .closeSettingsSubpage !==
                'function'
        ) {
            console.error(
                'Settings subpage back navigation is not available.'
            );

            return;
        }

        window.closeSettingsSubpage(
            CONTACT_INFORMATION_PARENT
        );
    },


    setTooltipOpen(
        shouldOpen
    ) {
        if (
            !this.infoButton ||
            !this.tooltipWrapper
        ) {
            return;
        }

        this.tooltipWrapper
            .classList.toggle(
                'is-open',
                shouldOpen
            );

        this.infoButton
            .setAttribute(
                'aria-expanded',
                String(
                    shouldOpen
                )
            );
    },


    async openContactOption(
        target,
        triggerElement
    ) {
        if (
            !CONTACT_INFORMATION_TARGETS
                .has(
                    target
                )
        ) {
            console.warn(
                'Unknown contact information target:',
                target
            );

            return;
        }

        if (
            !window.settingsPaths?.[
                target
            ]
        ) {
            console.info(
                `Contact information module "${target}" is not registered yet.`
            );

            return;
        }

        if (
            typeof window
                .openSettingsSubpage !==
                'function'
        ) {
            console.error(
                'Settings subpage navigation is not available.'
            );

            return;
        }

        await window.openSettingsSubpage(
            target,
            'contact_information',
            triggerElement
        );
    },


    handleClick(event) {
        const backButton =
            event.target.closest(
                '#contact-information-back'
            );

        if (
            backButton &&
            this.root?.contains(
                backButton
            )
        ) {
            this.goBack();
            return;
        }

        const infoButton =
            event.target.closest(
                '#contact-information-info'
            );

        if (
            infoButton &&
            this.root?.contains(
                infoButton
            )
        ) {
            this.setTooltipOpen(
                true
            );
            return;
        }

        const optionButton =
            event.target.closest(
                '[data-contact-target]'
            );

        if (
            !optionButton ||
            !this.root?.contains(
                optionButton
            )
        ) {
            return;
        }

        void this.openContactOption(
            optionButton.dataset
                .contactTarget,
            optionButton
        );
    },


    handleFocusIn(event) {
        if (
            event.target.closest(
                '#contact-information-info'
            )
        ) {
            this.setTooltipOpen(
                true
            );
        }
    },


    handleFocusOut(event) {
        if (
            this.tooltipWrapper
                ?.contains(
                    event.relatedTarget
                )
        ) {
            return;
        }

        this.setTooltipOpen(
            false
        );
    },


    handleDocumentClick(
        event
    ) {
        if (
            !this.tooltipWrapper
                ?.classList.contains(
                    'is-open'
                ) ||
            this.tooltipWrapper
                .contains(
                    event.target
                )
        ) {
            return;
        }

        this.setTooltipOpen(
            false
        );
    },


    handleKeydown(event) {
        if (
            event.key !==
                'Escape' ||
            !this.tooltipWrapper
                ?.classList.contains(
                    'is-open'
                )
        ) {
            return;
        }

        this.setTooltipOpen(
            false
        );

        this.infoButton
            ?.focus({
                preventScroll:
                    true
            });
    },


    refresh() {
        if (!this.root) {
            return;
        }

        this.translatePage();
    },


    init(containerId) {
        const container =
            document.getElementById(
                containerId
            );

        const root =
            container?.matches?.(
                '#contact-information'
            )
                ? container
                : container
                    ?.querySelector?.(
                        '#contact-information'
                    ) ||
                  document.getElementById(
                      'contact-information'
                  );

        if (!root) {
            console.warn(
                'Contact Information root was not found.'
            );

            return;
        }

        if (
            this.root &&
            this.root !== root
        ) {
            this.destroy();
        }

        if (
            root.dataset.ready ===
                'true'
        ) {
            this.root =
                root;

            this.refresh();
            return;
        }

        const backButton =
            root.querySelector(
                '#contact-information-back'
            );

        const infoButton =
            root.querySelector(
                '#contact-information-info'
            );

        const tooltipWrapper =
            root.querySelector(
                '.contact-information__tooltip-wrapper'
            );

        if (
            !backButton ||
            !infoButton ||
            !tooltipWrapper
        ) {
            console.error(
                'Contact Information structure is incomplete.'
            );

            return;
        }

        this.root =
            root;

        this.backButton =
            backButton;

        this.infoButton =
            infoButton;

        this.tooltipWrapper =
            tooltipWrapper;

        this.eventController =
            new AbortController();

        const {
            signal
        } =
            this.eventController;

        root.dataset.ready =
            'true';

        root.addEventListener(
            'click',
            (event) => {
                this.handleClick(
                    event
                );
            },
            {
                signal
            }
        );

        root.addEventListener(
            'focusin',
            (event) => {
                this.handleFocusIn(
                    event
                );
            },
            {
                signal
            }
        );

        this.tooltipWrapper
            .addEventListener(
                'focusout',
                (event) => {
                    this.handleFocusOut(
                        event
                    );
                },
                {
                    signal
                }
            );

        document.addEventListener(
            'click',
            (event) => {
                this.handleDocumentClick(
                    event
                );
            },
            {
                signal
            }
        );

        document.addEventListener(
            'keydown',
            (event) => {
                this.handleKeydown(
                    event
                );
            },
            {
                signal
            }
        );

        window.addEventListener(
            'vibelink:language-changed',
            () => {
                this.refresh();
            },
            {
                signal
            }
        );

        this.translatePage();
    },


    destroy() {
        this.setTooltipOpen(
            false
        );

        this.eventController
            ?.abort();

        this.eventController =
            null;

        this.root
            ?.removeAttribute(
                'data-ready'
            );

        this.root =
            null;

        this.backButton =
            null;

        this.infoButton =
            null;

        this.tooltipWrapper =
            null;
    }
};


export function initContactInformation(
    containerId =
        'settings-subpage-content'
) {
    ContactInformationPage.init(
        containerId
    );
}


export function destroyContactInformation() {
    ContactInformationPage.destroy();
}


window.initContactInformation =
    initContactInformation;

window.destroyContactInformation =
    destroyContactInformation;