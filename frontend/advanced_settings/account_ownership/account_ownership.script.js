console.log(
    "Account Ownership Script Loaded"
);

const ACCOUNT_OWNERSHIP_PARENT =
    "advanced_settings";

const ACCOUNT_OWNERSHIP_TARGETS =
    new Set([
        "account_status",
        "deactivation",
        "deletion"
    ]);

// Labels of the Account status entry, registered here so the shared language file is unchanged.
const ACCOUNT_STATUS_ENTRY_LABELS = {
    en: {
        account_ownership_status_title: "Account status",
        account_ownership_status_desc: "See whether your account is active, verified or scheduled for deletion."
    },
    ro: {
        account_ownership_status_title: "Starea contului",
        account_ownership_status_desc: "Vezi dacă contul este activ, verificat sau programat pentru ștergere."
    }
};

for (const [language, labels] of Object.entries(ACCOUNT_STATUS_ENTRY_LABELS)) {
    const table = window.LanguageProvider?.translations?.[language];
    if (table) Object.assign(table, labels);
}

const AccountOwnershipPage = {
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
                "[data-i18n-aria-label]"
            )
            .forEach(
                (element) => {
                    element.setAttribute(
                        "aria-label",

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
                "function"
        ) {
            console.error(
                "Settings subpage back navigation is not available."
            );

            return;
        }

        window.closeSettingsSubpage(
            ACCOUNT_OWNERSHIP_PARENT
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
                "is-open",
                shouldOpen
            );

        this.infoButton
            .setAttribute(
                "aria-expanded",
                String(
                    shouldOpen
                )
            );
    },


    async openOwnershipOption(
        target,
        triggerElement
    ) {
        if (
            !ACCOUNT_OWNERSHIP_TARGETS
                .has(
                    target
                )
        ) {
            console.warn(
                "Unknown account ownership target:",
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
                `Account ownership module "${target}" is not registered yet.`
            );

            return;
        }

        if (
            typeof window
                .openSettingsSubpage !==
                "function"
        ) {
            console.error(
                "Settings subpage navigation is not available."
            );

            return;
        }

        await window.openSettingsSubpage(
            target,
            "account_ownership",
            triggerElement
        );
    },


    handleClick(event) {
        const backButton =
            event.target.closest(
                "#account-ownership-back"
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
                "#account-ownership-info"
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
                "[data-account-ownership-target]"
            );

        if (
            !optionButton ||
            !this.root?.contains(
                optionButton
            )
        ) {
            return;
        }

        void this.openOwnershipOption(
            optionButton.dataset
                .accountOwnershipTarget,
            optionButton
        );
    },


    handleFocusIn(event) {
        if (
            event.target.closest(
                "#account-ownership-info"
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
                    "is-open"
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
                "Escape" ||
            !this.tooltipWrapper
                ?.classList.contains(
                    "is-open"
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
                "#account-ownership"
            )
                ? container
                : container
                    ?.querySelector?.(
                        "#account-ownership"
                    ) ||
                  document.getElementById(
                      "account-ownership"
                  );

        if (!root) {
            console.warn(
                "Account Ownership root was not found."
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
                "true"
        ) {
            this.root =
                root;

            this.refresh();
            return;
        }

        const backButton =
            root.querySelector(
                "#account-ownership-back"
            );

        const infoButton =
            root.querySelector(
                "#account-ownership-info"
            );

        const tooltipWrapper =
            root.querySelector(
                ".account-ownership__tooltip-wrapper"
            );

        if (
            !backButton ||
            !infoButton ||
            !tooltipWrapper
        ) {
            console.error(
                "Account Ownership structure is incomplete."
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
            "true";

        root.addEventListener(
            "click",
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
            "focusin",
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
                "focusout",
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
            "click",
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
            "keydown",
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
            "vibelink:language-changed",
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
                "data-ready"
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


export function initAccountOwnership(
    containerId =
        "settings-subpage-content"
) {
    AccountOwnershipPage.init(
        containerId
    );
}


export function destroyAccountOwnership() {
    AccountOwnershipPage.destroy();
}


window.initAccountOwnership =
    initAccountOwnership;

window.destroyAccountOwnership =
    destroyAccountOwnership;
