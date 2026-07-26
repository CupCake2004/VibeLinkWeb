console.log(
    'Ads Preferences Script Loaded'
);


const AdsPreferencesPage = {
    root:
        null,

    infoButton:
        null,

    tooltipWrapper:
        null,

    eventController:
        null,


    getTranslation(
        key
    ) {
        return (
            window.LanguageProvider
                ?.getText?.(
                    key
                ) ||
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


    handleClick(
        event
    ) {
        const infoButton =
            event.target.closest(
                '#ads-preferences-info'
            );

        if (
            infoButton &&
            this.root?.contains(
                infoButton
            )
        ) {
            this.setTooltipOpen(
                !this.tooltipWrapper
                    ?.classList.contains(
                        'is-open'
                    )
            );
        }
    },


    handleFocusIn(
        event
    ) {
        if (
            event.target.closest(
                '#ads-preferences-info'
            )
        ) {
            this.setTooltipOpen(
                true
            );
        }
    },


    handleFocusOut(
        event
    ) {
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


    handleKeydown(
        event
    ) {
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


    init(
        containerId
    ) {
        const container =
            document.getElementById(
                containerId
            );

        const root =
            container?.matches?.(
                '#ads-preferences'
            )
                ? container
                : container
                    ?.querySelector?.(
                        '#ads-preferences'
                    ) ||
                  document.getElementById(
                      'ads-preferences'
                  );

        if (!root) {
            console.warn(
                'Ads Preferences root was not found.'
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

        const infoButton =
            root.querySelector(
                '#ads-preferences-info'
            );

        const tooltipWrapper =
            root.querySelector(
                '.ads-preferences__tooltip-wrapper'
            );

        if (
            !infoButton ||
            !tooltipWrapper
        ) {
            console.error(
                'Ads Preferences structure is incomplete.'
            );

            return;
        }

        this.root =
            root;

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

        this.infoButton =
            null;

        this.tooltipWrapper =
            null;
    }
};


export function initAdsPreferences(
    containerId =
        'settings-subpage-content'
) {
    AdsPreferencesPage.init(
        containerId
    );
}


export function destroyAdsPreferences() {
    AdsPreferencesPage.destroy();
}


window.initAdsPreferences =
    initAdsPreferences;

window.destroyAdsPreferences =
    destroyAdsPreferences;