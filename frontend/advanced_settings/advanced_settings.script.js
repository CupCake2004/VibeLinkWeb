console.log(
    'Advanced Settings Script Loaded'
);

let advancedSettingsRoot =
    null;

let advancedSettingsController =
    null;

const ADVANCED_SETTINGS_TARGETS =
    new Set([
        'contact_information',
        'password_security',
        'account_ownership',
        'ads_preferences',
        'information_permissions',
        'payments_subscriptions'
    ]);


function getAdvancedSettingsTranslation(
    key
) {
    return (
        window.LanguageProvider
            ?.getText?.(key) ||
        key
    );
}


function translateAdvancedSettingsPage() {
    window.LanguageProvider
        ?.translatePage?.();

    advancedSettingsRoot
        ?.querySelectorAll(
            '[data-i18n-aria-label]'
        )
        .forEach(
            (element) => {
                element.setAttribute(
                    'aria-label',

                    getAdvancedSettingsTranslation(
                        element.dataset
                            .i18nAriaLabel
                    )
                );
            }
        );
}


async function openAdvancedSettingsCategory(
    target,
    triggerElement
) {
    if (
        !ADVANCED_SETTINGS_TARGETS.has(
            target
        )
    ) {
        console.warn(
            'Unknown advanced settings target:',
            target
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

    if (
        !window.settingsPaths?.[
            target
        ]
    ) {
        console.info(
            `Advanced settings module "${target}" is not registered yet.`
        );

        return;
    }

    await window.openSettingsSubpage(
        target,
        'advanced_settings',
        triggerElement
    );
}


function returnToMainSettings() {
    if (
        typeof window
            .goBackToSettingsMenu !==
            'function'
    ) {
        console.error(
            'Settings back navigation is not available.'
        );

        return;
    }

    window.goBackToSettingsMenu();
}


function handleAdvancedSettingsClick(
    event
) {
    const backButton =
        event.target.closest(
            '[data-advanced-back]'
        );

    if (
        backButton &&
        advancedSettingsRoot
            ?.contains(
                backButton
            )
    ) {
        returnToMainSettings();
        return;
    }

    const categoryButton =
        event.target.closest(
            '[data-settings-target]'
        );

    if (
        !categoryButton ||
        !advancedSettingsRoot
            ?.contains(
                categoryButton
            )
    ) {
        return;
    }

    const target =
        categoryButton.dataset
            .settingsTarget;

    void openAdvancedSettingsCategory(
        target,
        categoryButton
    );
}


function destroyAdvancedSettings() {
    advancedSettingsController
        ?.abort();

    advancedSettingsController =
        null;

    advancedSettingsRoot
        ?.removeAttribute(
            'data-ready'
        );

    advancedSettingsRoot =
        null;
}


function initAdvancedSettings(
    containerId =
        'advanced_settings'
) {
    const container =
        document.getElementById(
            containerId
        );

    const root =
        container?.matches?.(
            '#advanced-settings'
        )
            ? container
            : container?.querySelector?.(
                '#advanced-settings'
            ) ||
              document.getElementById(
                  'advanced-settings'
              );

    if (!root) {
        console.warn(
            'Advanced Settings root was not found.'
        );

        return;
    }

    if (
        advancedSettingsRoot &&
        advancedSettingsRoot !== root
    ) {
        destroyAdvancedSettings();
    }

    if (
        root.dataset.ready ===
            'true'
    ) {
        advancedSettingsRoot =
            root;

        translateAdvancedSettingsPage();
        return;
    }

    advancedSettingsRoot =
        root;

    advancedSettingsRoot.dataset
        .ready =
            'true';

    advancedSettingsController =
        new AbortController();

    advancedSettingsRoot
        .addEventListener(
            'click',
            handleAdvancedSettingsClick,
            {
                signal:
                    advancedSettingsController
                        .signal
            }
        );

    window.addEventListener(
        'vibelink:language-changed',
        translateAdvancedSettingsPage,
        {
            signal:
                advancedSettingsController
                    .signal
        }
    );

    translateAdvancedSettingsPage();
}


window.initAdvancedSettings =
    initAdvancedSettings;

window.destroyAdvancedSettings =
    destroyAdvancedSettings;

if (
    document.getElementById(
        'advanced-settings'
    )
) {
    initAdvancedSettings(
        'advanced-settings'
    );
}
