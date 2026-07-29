console.log(
    'Information & Permissions Script Loaded'
);


const InformationPermissionsPage = {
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
                '#information-permissions-info'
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
                '#information-permissions-info'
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
                '#information-permissions'
            )
                ? container
                : container
                    ?.querySelector?.(
                        '#information-permissions'
                    ) ||
                  document.getElementById(
                      'information-permissions'
                  );

        if (!root) {
            console.warn(
                'Information & Permissions root was not found.'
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
                '#information-permissions-info'
            );

        const tooltipWrapper =
            root.querySelector(
                '.information-permissions__tooltip-wrapper'
            );

        if (
            !infoButton ||
            !tooltipWrapper
        ) {
            console.error(
                'Information & Permissions structure is incomplete.'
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


export function initInformationPermissions(
    containerId =
        'settings-subpage-content'
) {
    InformationPermissionsPage.init(
        containerId
    );
}


export function destroyInformationPermissions() {
    InformationPermissionsPage.destroy();
}


window.initInformationPermissions =
    initInformationPermissions;

window.destroyInformationPermissions =
    destroyInformationPermissions;