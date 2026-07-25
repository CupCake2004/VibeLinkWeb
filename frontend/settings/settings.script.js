const isLocalhost =
    window.location.hostname ===
        '127.0.0.1' ||
    window.location.hostname ===
        'localhost';

const BASE_PATH =
    isLocalhost
        ? '/frontend'
        : '';

const SETTINGS_ASSET_SESSION_VERSION =
    Date.now().toString();

const SETTINGS_INIT_TIMEOUT_MS =
    5000;

const SETTINGS_SUBPAGE_TRANSITION_MS =
    480;

const settingsContainerRequests =
    new Map();

let settingsSubpageState =
    null;

let settingsSubpageCloseTimer =
    null;


function getVersionedSettingsPath(
    path,
    version =
        SETTINGS_ASSET_SESSION_VERSION
) {
    if (
        !isLocalhost ||
        !path
    ) {
        return path;
    }

    const separator =
        path.includes('?')
            ? '&'
            : '?';

    return `${path}${separator}v=${version}`;
}


function findSettingsAsset(
    type,
    path
) {
    const selector =
        type === 'css'
            ? 'link[rel="stylesheet"]'
            : 'script[src]';

    const attribute =
        type === 'css'
            ? 'href'
            : 'src';

    const targetUrl =
        new URL(
            path,
            window.location.href
        );

    return Array.from(
        document.querySelectorAll(
            selector
        )
    ).find(
        (element) => {
            if (
                element.dataset
                    .settingsAsset ===
                path
            ) {
                return true;
            }

            const source =
                element.getAttribute(
                    attribute
                );

            if (!source) {
                return false;
            }

            const sourceUrl =
                new URL(
                    source,
                    window.location.href
                );

            return (
                sourceUrl.origin ===
                    targetUrl.origin &&
                sourceUrl.pathname ===
                    targetUrl.pathname
            );
        }
    );
}


const settingsPaths = {
    theme_manager: {
        script:
            `${BASE_PATH}/themes/theme_manager.script.js`,

        isModule:
            true
    },

    language_manager: {
        script:
            `${BASE_PATH}/themes/language_manager.script.js`,

        isModule:
            true
    },

    country_region: {
        html:
            `${BASE_PATH}/country_region/country_region.html`,

        script:
            `${BASE_PATH}/country_region/country_region.script.js`,

        style:
            `${BASE_PATH}/country_region/country_region.style.css`,

        init:
            'initCountryRegion',

        isModule:
            true
    },

    'edit-profile': {
        html:
            `${BASE_PATH}/profile_content/profile_content.html`,

        script:
            `${BASE_PATH}/profile_content/profile_content.script.js`,

        style:
            `${BASE_PATH}/profile_content/profile_content.style.css`,

        init:
            'initProfileEdit',

        isModule:
            true
    },

    account_security: {
        html:
            `${BASE_PATH}/account_security/account_security.html`,

        script:
            `${BASE_PATH}/account_security/account_security.script.js`,

        style:
            `${BASE_PATH}/account_security/account_security.style.css`,

        init:
            'initAccountSecurity',

        isModule:
            true
    },

    explicit_content: {
        html:
            `${BASE_PATH}/explicit_content/explicit_content.html`,

        script:
            `${BASE_PATH}/explicit_content/explicit_content.script.js`,

        style:
            `${BASE_PATH}/explicit_content/explicit_content.style.css`,

        init:
            'initExplicitContent',

        isModule:
            true
    },

    daily_limit: {
        html:
            `${BASE_PATH}/daily_limit/daily_limit.html`,

        script:
            `${BASE_PATH}/daily_limit/daily_limit.script.js`,

        style:
            `${BASE_PATH}/daily_limit/daily_limit.style.css`,

        init:
            'initDailyLimit',

        destroy:
            'destroyDailyLimit',

        isModule:
            true
    },

    language: {
        html:
            `${BASE_PATH}/language/language.html`,

        script:
            `${BASE_PATH}/language/language.script.js`,

        style:
            `${BASE_PATH}/language/language.style.css`,

        init:
            'initLanguageList',

        isModule:
            true
    },

    currency: {
        html:
            `${BASE_PATH}/currency/currency.html`,

        script:
            `${BASE_PATH}/currency/currency.script.js`,

        style:
            `${BASE_PATH}/currency/currency.style.css`,

        init:
            'initCurrencyPage',

        isModule:
            true
    },

    preferred_emotions: {
        html:
            `${BASE_PATH}/preferred_emotions/preferred_emotions.html`,

        script:
            `${BASE_PATH}/preferred_emotions/preferred_emotions.script.js`,

        style:
            `${BASE_PATH}/preferred_emotions/preferred_emotions.style.css`,

        init:
            'initPreferredEmotions',

        isModule:
            true
    },

    advanced_settings: {
        html:
            `${BASE_PATH}/advanced_settings/advanced_settings.html`,

        script:
            `${BASE_PATH}/advanced_settings/advanced_settings.script.js`,

        style:
            `${BASE_PATH}/advanced_settings/advanced_settings.style.css`,

        init:
            'initAdvancedSettings',

        isModule:
            true
    },

    contact_information: {
        html:
            `${BASE_PATH}/contact_information/contact_information.html`,

        script:
            `${BASE_PATH}/contact_information/contact_information.script.js`,

        style:
            `${BASE_PATH}/contact_information/contact_information.style.css`,

        init:
            'initContactInformation',

        destroy:
            'destroyContactInformation',

        isModule:
            true
    },

    saved_content: {
        html:
            `${BASE_PATH}/saved_content/saved_content.html`,

        script:
            `${BASE_PATH}/saved_content/saved_content.script.js`,

        style:
            `${BASE_PATH}/saved_content/saved_content.style.css`,

        init:
            'initSavedItems',

        isModule:
            true
    },

    time_management: {
        html:
            `${BASE_PATH}/time_management/time_management.html`,

        script:
            `${BASE_PATH}/time_management/time_management.script.js`,

        style:
            `${BASE_PATH}/time_management/time_management.style.css`,

        init:
            'initTimeManagement',

        isModule:
            true
    },

    notifications: {
        html:
            `${BASE_PATH}/notifications/notifications.html`,

        script:
            `${BASE_PATH}/notifications/notifications.script.js`,

        style:
            `${BASE_PATH}/notifications/notifications.style.css`,

        init:
            'initNotifications',

        isModule:
            true
    },

    accessibility: {
        html:
            `${BASE_PATH}/accessibility/accessibility.html`,

        script:
            `${BASE_PATH}/accessibility/accessibility.script.js`,

        style:
            `${BASE_PATH}/accessibility/accessibility.style.css`,

        init:
            'initAccessibility',

        isModule:
            true
    },

    cookies_policy: {
        html:
            `${BASE_PATH}/cookies_policy/cookies_policy.html`,

        script:
            `${BASE_PATH}/cookies_policy/cookies_policy.script.js`,

        style:
            `${BASE_PATH}/cookies_policy/cookies_policy.style.css`,

        init:
            'initCookiesPolicy',

        isModule:
            false,

        type:
            'overlay'
    },

    privacy_policy: {
        html:
            `${BASE_PATH}/privacy_policy/privacy_policy.html`,

        script:
            `${BASE_PATH}/privacy_policy/privacy_policy.script.js`,

        style:
            `${BASE_PATH}/privacy_policy/privacy_policy.style.css`,

        init:
            'initPrivacyPolicy',

        isModule:
            false,

        type:
            'overlay'
    },

    terms_and_conditions: {
        html:
            `${BASE_PATH}/terms_and_conditions/terms_and_conditions.html`,

        script:
            `${BASE_PATH}/terms_and_conditions/terms_and_conditions.script.js`,

        style:
            `${BASE_PATH}/terms_and_conditions/terms_and_conditions.style.css`,

        init:
            'initTermsConditions',

        isModule:
            false,

        type:
            'overlay'
    },

    visibility: {
        html:
            `${BASE_PATH}/visibility/visibility.html`,

        script:
            `${BASE_PATH}/visibility/visibility.script.js`,

        style:
            `${BASE_PATH}/visibility/visibility.style.css`,

        init:
            'initVisibility',

        isModule:
            true
    },

    blocked_users: {
        html:
            `${BASE_PATH}/blocked_users/blocked_users.html`,

        script:
            `${BASE_PATH}/blocked_users/blocked_users.script.js`,

        style:
            `${BASE_PATH}/blocked_users/blocked_users.style.css`,

        init:
            'loadBlockedUsers',

        isModule:
            true
    },

    avatar: {
        html:
            `${BASE_PATH}/avatar/avatar.html`,

        script:
            `${BASE_PATH}/avatar/avatar.script.js`,

        style:
            `${BASE_PATH}/avatar/avatar.style.css`,

        init:
            'initAvatar',

        isModule:
            true
    },

    safety_center: {
        html:
            `${BASE_PATH}/safety_center/safety_center.html`,

        script:
            `${BASE_PATH}/safety_center/safety_center.script.js`,

        style:
            `${BASE_PATH}/safety_center/safety_center.style.css`,

        init:
            'initSafetyCenter',

        isModule:
            true
    },

    download_data: {
        html:
            `${BASE_PATH}/download_data/download_data.html`,

        script:
            `${BASE_PATH}/download_data/download_data.script.js`,

        style:
            `${BASE_PATH}/download_data/download_data.style.css`,

        init:
            'initDownloadData',

        isModule:
            true
    },

    about_app: {
        html:
            `${BASE_PATH}/about_app/about_app.html`,

        script:
            `${BASE_PATH}/about_app/about_app.script.js`,

        style:
            `${BASE_PATH}/about_app/about_app.style.css`,

        init:
            'initAboutApp',

        destroy:
            'destroyAboutApp'
    },

    share_app: {
        html:
            `${BASE_PATH}/share_app/share_app.html`,

        script:
            `${BASE_PATH}/share_app/share_app.script.js`,

        style:
            `${BASE_PATH}/share_app/share_app.style.css`,

        init:
            'initShareApp',

        isModule:
            true
    },

    app_updates: {
        html:
            `${BASE_PATH}/app_updates/app_updates.html`,

        script:
            `${BASE_PATH}/app_updates/app_updates.script.js`,

        style:
            `${BASE_PATH}/app_updates/app_updates.style.css`,

        init:
            'initAppUpdates',

        destroy:
            'destroyAppUpdates'
    },

    report_issue: {
        html:
            `${BASE_PATH}/report_issue/report_issue.html`,

        script:
            `${BASE_PATH}/report_issue/report_issue.script.js`,

        style:
            `${BASE_PATH}/report_issue/report_issue.style.css`,

        init:
            'initReportIssue',

        isModule:
            true
    },

    faq: {
        html:
            `${BASE_PATH}/faq/faq.html`,

        script:
            `${BASE_PATH}/faq/faq.script.js`,

        style:
            `${BASE_PATH}/faq/faq.style.css`,

        init:
            'initFaq',

        destroy:
            'destroyFaq',

        isModule:
            true
    },

    activity_log: {
        html:
            `${BASE_PATH}/activity_log/activity_log.html`,

        script:
            `${BASE_PATH}/activity_log/activity_log.script.js`,

        style:
            `${BASE_PATH}/activity_log/activity_log.style.css`,

        init:
            'initActivityLog',

        destroy:
            'destroyActivityLog'
    },

    add_account: {
        html:
            `${BASE_PATH}/add_account/add_account.html`,

        script:
            `${BASE_PATH}/add_account/add_account.script.js`,

        style:
            `${BASE_PATH}/add_account/add_account.style.css`,

        init:
            'initAddAccount',

        isModule:
            true
    },

    sign_out: {
        html:
            `${BASE_PATH}/sign_out/sign_out.html`,

        script:
            `${BASE_PATH}/sign_out/sign_out.script.js`,

        style:
            `${BASE_PATH}/sign_out/sign_out.style.css`,

        autoInit:
            true
    },

    delete_account: {
        html:
            `${BASE_PATH}/delete_account/delete_account.html`,

        script:
            `${BASE_PATH}/delete_account/delete_account.script.js`,

        style:
            `${BASE_PATH}/delete_account/delete_account.style.css`,

        init:
            'initDeleteAccount',

        isModule:
            true
    }
};


window.settingsPaths =
    settingsPaths;


window.addEventListener(
    'popstate',

    function() {
        const overlay =
            document.getElementById(
                'settings-overlay-container'
            );

        if (
            overlay &&
            overlay.style.display ===
                'block'
        ) {
            closeOverlayVisualOnly();
        }
    }
);


function closeOverlayVisualOnly() {
    const container =
        document.getElementById(
            'settings-overlay-container'
        );

    if (container) {
        container.style.display =
            'none';

        container.innerHTML =
            '';
    }
}


function getSettingsSubpageElements() {
    return {
        drawer:
            document.getElementById(
                'settings-subpage-drawer'
            ),

        mount:
            document.getElementById(
                'settings-subpage-content'
            ),

        primaryContent:
            document.getElementById(
                'settings-primary-content'
            )
    };
}


function cleanupSettingsSubpage(
    restoreFocus = true
) {
    if (settingsSubpageCloseTimer) {
        window.clearTimeout(
            settingsSubpageCloseTimer
        );

        settingsSubpageCloseTimer =
            null;
    }

    const {
        drawer,
        mount,
        primaryContent
    } =
        getSettingsSubpageElements();

    const previousState =
        settingsSubpageState;

    if (
        previousState?.moduleName
    ) {
        const config =
            settingsPaths[
                previousState
                    .moduleName
            ];

        runDestroyFunction(
            config?.destroy,
            previousState.moduleName
        );
    }

    settingsSubpageState =
        null;

    if (drawer) {
        drawer.classList.remove(
            'is-open',
            'is-closing'
        );

        drawer.hidden =
            true;

        drawer.setAttribute(
            'aria-hidden',
            'true'
        );

        drawer.removeAttribute(
            'aria-label'
        );
    }

    if (mount) {
        mount.replaceChildren();
    }

    if (primaryContent) {
        primaryContent.classList.remove(
            'is-subpage-open'
        );

        primaryContent.inert =
            false;

        primaryContent.removeAttribute(
            'aria-hidden'
        );
    }

    if (
        restoreFocus &&
        previousState
            ?.triggerElement
            ?.isConnected
    ) {
        previousState
            .triggerElement
            .focus({
                preventScroll:
                    true
            });
    }
}


window.openSettingsSubpage =
async function(
    moduleName,
    parentModuleName,
    triggerElement =
        document.activeElement
) {
    const config =
        settingsPaths[
            moduleName
        ];

    if (
        !config ||
        config.type ===
            'overlay'
    ) {
        console.error(
            `[Settings] Invalid subpage module: ${moduleName}`
        );

        return false;
    }

    const {
        drawer,
        mount,
        primaryContent
    } =
        getSettingsSubpageElements();

    if (
        !drawer ||
        !mount ||
        !primaryContent
    ) {
        console.error(
            '[Settings] The subpage drawer structure is missing.'
        );

        return false;
    }

    if (
        settingsSubpageState
            ?.moduleName ===
            moduleName &&
        drawer.classList.contains(
            'is-open'
        )
    ) {
        return true;
    }

    if (settingsSubpageState) {
        cleanupSettingsSubpage(
            false
        );
    }

    settingsSubpageState = {
        moduleName,

        parentModuleName,

        triggerElement:
            triggerElement instanceof
                HTMLElement
                ? triggerElement
                : null
    };

    mount.replaceChildren();

    drawer.scrollTop =
        0;

    const loaded =
        await window
            .loadSettingsModule(
                moduleName,
                'subpage'
            );

    if (
        !loaded ||
        settingsSubpageState
            ?.moduleName !==
            moduleName
    ) {
        cleanupSettingsSubpage(
            false
        );

        return false;
    }

    drawer.hidden =
        false;

    drawer.setAttribute(
        'aria-hidden',
        'false'
    );

    drawer.setAttribute(
        'aria-label',
        moduleName.replaceAll(
            '_',
            ' '
        )
    );

    primaryContent.inert =
        true;

    primaryContent.setAttribute(
        'aria-hidden',
        'true'
    );

    void drawer.offsetWidth;

    window.requestAnimationFrame(
        () => {
            window.requestAnimationFrame(
                () => {
                    if (
                        settingsSubpageState
                            ?.moduleName !==
                        moduleName
                    ) {
                        return;
                    }

                    drawer.classList.add(
                        'is-open'
                    );

                    primaryContent.classList.add(
                        'is-subpage-open'
                    );

                    drawer.classList.remove(
                        'is-closing'
                    );
                }
            );
        }
    );

    settingsSubpageCloseTimer =
        window.setTimeout(
            () => {
                settingsSubpageCloseTimer =
                    null;

                drawer.querySelector(
                    'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
                )?.focus({
                    preventScroll:
                        true
                });
            },

            SETTINGS_SUBPAGE_TRANSITION_MS
        );

    return true;
};


window.closeSettingsSubpage =
function(
    parentModuleName =
        null
) {
    if (!settingsSubpageState) {
        if (
            parentModuleName &&
            typeof window
                .switchTab ===
                'function'
        ) {
            window.switchTab(
                null,
                parentModuleName
            );
        }

        return;
    }

    const {
        drawer,
        primaryContent
    } =
        getSettingsSubpageElements();

    if (!drawer) {
        cleanupSettingsSubpage(
            true
        );

        return;
    }

    if (settingsSubpageCloseTimer) {
        window.clearTimeout(
            settingsSubpageCloseTimer
        );
    }

    document.activeElement
        ?.blur?.();

    if (primaryContent) {
        primaryContent.inert =
            false;

        primaryContent.removeAttribute(
            'aria-hidden'
        );

        primaryContent.classList.remove(
            'is-subpage-open'
        );
    }

    drawer.classList.remove(
        'is-open'
    );

    drawer.classList.add(
        'is-closing'
    );

    const reduceMotion =
        window.matchMedia(
            '(prefers-reduced-motion: reduce)'
        ).matches ||
        document.documentElement
            .classList.contains(
                'reduce-motion'
            ) ||
        document.body
            .classList.contains(
                'reduce-motion'
            );

    settingsSubpageCloseTimer =
        window.setTimeout(
            () => {
                settingsSubpageCloseTimer =
                    null;

                cleanupSettingsSubpage(
                    true
                );
            },

            reduceMotion
                ? 0
                : SETTINGS_SUBPAGE_TRANSITION_MS
        );
};


window.goBackToSettingsMenu =
function() {
    if (
        typeof window.switchTab !==
            'function'
    ) {
        console.error(
            'Settings tab navigation is not available.'
        );

        return;
    }

    window.switchTab(
        null,
        'edit-profile'
    );
};


window.switchTab =
function(
    event,
    tabId
) {
    event?.preventDefault?.();

    closeOverlayVisualOnly();

    cleanupSettingsSubpage(
        false
    );

    const tabs =
        document.querySelectorAll(
            '.tab-content'
        );

    tabs.forEach(
        (tab) => {
            tab.style.display =
                'none';
        }
    );

    const navItems =
        document.querySelectorAll(
            '.settings-nav-item, .meta-box'
        );

    navItems.forEach(
        (item) => {
            item.classList.remove(
                'active'
            );
        }
    );

    const selectedTab =
        document.getElementById(
            tabId
        );

    if (selectedTab) {
        selectedTab.style.display =
            'block';

        window.loadSettingsModule(
            tabId,
            'tab'
        );
    } else {
        window.loadSettingsModule(
            tabId,
            'tab'
        );
    }

    if (
        event &&
        event.currentTarget
    ) {
        event.currentTarget
            .classList.add(
                'active'
            );
    } else {
        const autoLink =
            document.querySelector(
                `.settings-nav-item[onclick*="'${tabId}'"], .settings-nav-item[data-page="${tabId}"]`
            );

        if (autoLink) {
            autoLink.classList.add(
                'active'
            );

            setTimeout(
                () => {
                    autoLink
                        .scrollIntoView({
                            behavior:
                                'smooth',

                            block:
                                'center'
                        });
                },

                10
            );
        }
    }
};


window.loadContent =
function(
    pageName
) {
    const selectedTab =
        document.getElementById(
            pageName
        );

    if (
        selectedTab &&
        selectedTab
            .style.display ===
            'block'
    ) {
        return;
    }

    window.switchTab(
        null,
        pageName
    );
};


window.loadOverlay =
async function(
    event,
    moduleName
) {
    if (
        typeof event ===
            'string' &&
        moduleName ===
            undefined
    ) {
        moduleName =
            event;

        event =
            null;
    }

    event?.preventDefault?.();

    const config =
        settingsPaths[
            moduleName
        ];

    if (
        !config ||
        config.type !==
            'overlay'
    ) {
        console.error(
            `[Settings] Invalid overlay module: ${moduleName}`
        );

        return false;
    }

    let container =
        document.getElementById(
            'settings-overlay-container'
        );

    if (!container) {
        console.error(
            '[Settings] The legal overlay container is missing.'
        );

        return false;
    }

    cleanupSettingsSubpage(
        false
    );

    if (
        container.parentElement !==
        document.body
    ) {
        document.body.appendChild(
            container
        );
    }

    const navItems =
        document.querySelectorAll(
            '.settings-nav-item, .meta-box'
        );

    navItems.forEach(
        (item) => {
            item.classList.remove(
                'active'
            );
        }
    );

    if (
        event &&
        event.currentTarget
    ) {
        event.currentTarget
            .classList.add(
                'active'
            );
    } else {
        const autoLink =
            document.querySelector(
                `.settings-nav-item[onclick*="'${moduleName}'"], .settings-nav-item[data-page="${moduleName}"]`
            );

        if (autoLink) {
            autoLink.classList.add(
                'active'
            );

            setTimeout(
                () => {
                    autoLink
                        .scrollIntoView({
                            behavior:
                                'smooth',

                            block:
                                'center'
                        });
                },

                10
            );
        }
    }

    container.style.display =
        'block';

    history.pushState(
        {
            overlay:
                moduleName
        },

        '',

        `#${moduleName}`
    );

    const loaded =
        await window
            .loadSettingsModule(
                moduleName,
                'overlay'
            );

    if (!loaded) {
        closeOverlayVisualOnly();

        if (
            window.location.hash ===
            `#${moduleName}`
        ) {
            history.replaceState(
                null,
                '',
                `${window.location.pathname}${window.location.search}`
            );
        }

        return false;
    }

    return true;
};


window.closeOverlay =
function() {
    const container =
        document.getElementById(
            'settings-overlay-container'
        );

    if (
        container
            ?.style.display !==
        'block'
    ) {
        return;
    }

    if (
        history.state
            ?.overlay
    ) {
        history.back();

        return;
    }

    closeOverlayVisualOnly();
};


window.loadSettingsModule =
async function(
    moduleName,
    mode = 'tab'
) {
    const config =
        settingsPaths[
            moduleName
        ];

    if (!config) {
        console.error(
            `[Settings] Unknown module: ${moduleName}`
        );

        return;
    }

    const usesOverlay =
        mode ===
            'overlay' ||
        config.type ===
            'overlay';

    const usesSubpage =
        mode ===
            'subpage';

    const targetId =
        usesOverlay
            ? 'settings-overlay-container'
            : usesSubpage
                ? 'settings-subpage-content'
                : moduleName;

    const container =
        document.getElementById(
            targetId
        );

    if (!container) {
        console.error(
            `[Settings] Container #${targetId} was not found for module "${moduleName}".`
        );

        return false;
    }

    const requestId =
        (
            settingsContainerRequests
                .get(
                    targetId
                ) ||
            0
        ) + 1;

    settingsContainerRequests
        .set(
            targetId,
            requestId
        );

    const isCurrentRequest =
        () => {
            return (
                settingsContainerRequests
                    .get(
                        targetId
                    ) ===
                requestId
            );
        };

    const shouldFetchHtml =
        Boolean(
            config.html
        ) &&
        (
            isLocalhost ||
            usesOverlay ||
            container.innerHTML
                .trim() ===
                ''
        );

    try {
        if (shouldFetchHtml) {
            const htmlPath =
                getVersionedSettingsPath(
                    config.html,
                    Date.now()
                        .toString()
                );

            const response =
                await fetch(
                    htmlPath,

                    isLocalhost
                        ? {
                            cache:
                                'no-store'
                        }
                        : undefined
                );

            if (!response.ok) {
                throw new Error(
                    `HTTP ${response.status} while loading ${config.html}`
                );
            }

            const html =
                await response.text();

            if (
                !isCurrentRequest()
            ) {
                return false;
            }

            runDestroyFunction(
                config.destroy,
                moduleName
            );

            container.innerHTML =
                html.replace(
                    /<link\b[^>]*>/gi,
                    ''
                );
        }

        await ensureSettingsAsset(
            'css',
            config.style,
            false,
            isLocalhost
        );

        await ensureSettingsAsset(
            'js',
            config.script,
            config.isModule
        );

        if (config.extraScript) {
            await ensureSettingsAsset(
                'js',
                config.extraScript,
                config
                    .extraScriptIsModule
            );
        }

        if (
            !isCurrentRequest()
        ) {
            return false;
        }

        await runInitFunction(
            config.init,
            targetId,
            moduleName,
            config.autoInit
        );

        if (
            !isCurrentRequest()
        ) {
            return false;
        }

        window.LanguageProvider
            ?.translatePage?.();

        return true;
    } catch (error) {
        if (
            !isCurrentRequest()
        ) {
            return false;
        }

        console.error(
            `[Settings] Module "${moduleName}" failed to load:`,
            error
        );

        return false;
    }
};


function ensureSettingsAsset(
    type,
    path,
    isModule = false,
    forceReload = false
) {
    if (!path) {
        return Promise.resolve();
    }

    if (
        type ===
        'css'
    ) {
        const existingLink =
            findSettingsAsset(
                'css',
                path
            );

        const cssPath =
            getVersionedSettingsPath(
                path,

                forceReload
                    ? Date.now()
                        .toString()
                    : SETTINGS_ASSET_SESSION_VERSION
            );

        if (existingLink) {
            existingLink.dataset
                .settingsAsset =
                    path;

            if (forceReload) {
                existingLink.href =
                    cssPath;
            }

            return Promise.resolve();
        }

        const link =
            document.createElement(
                'link'
            );

        link.rel =
            'stylesheet';

        link.href =
            cssPath;

        link.dataset.settingsAsset =
            path;

        document.head.appendChild(
            link
        );

        return Promise.resolve();
    }

    if (
        type !==
        'js'
    ) {
        return Promise.reject(
            new Error(
                `Unsupported settings asset type: ${type}`
            )
        );
    }

    const existingScript =
        findSettingsAsset(
            'js',
            path
        );

    if (existingScript) {
        existingScript.dataset
            .settingsAsset =
                path;

        if (
            existingScript.dataset
                .settingsStatus ===
            'loading'
        ) {
            return new Promise(
                (
                    resolve,
                    reject
                ) => {
                    existingScript
                        .addEventListener(
                            'load',

                            () => {
                                resolve();
                            },

                            {
                                once:
                                    true
                            }
                        );

                    existingScript
                        .addEventListener(
                            'error',

                            () => {
                                reject(
                                    new Error(
                                        `Settings script failed to load: ${path}`
                                    )
                                );
                            },

                            {
                                once:
                                    true
                            }
                        );
                }
            );
        }

        if (
            existingScript.dataset
                .settingsStatus ===
            'failed'
        ) {
            existingScript.remove();

            return ensureSettingsAsset(
                type,
                path,
                isModule,
                forceReload
            );
        }

        return Promise.resolve();
    }

    return new Promise(
        (
            resolve,
            reject
        ) => {
            const script =
                document.createElement(
                    'script'
                );

            script.src =
                getVersionedSettingsPath(
                    path
                );

            script.dataset
                .settingsAsset =
                    path;

            script.dataset
                .settingsStatus =
                    'loading';

            if (isModule) {
                script.type =
                    'module';
            }

            script.onload =
                () => {
                    script.dataset
                        .settingsStatus =
                            'loaded';

                    resolve();
                };

            script.onerror =
                () => {
                    script.dataset
                        .settingsStatus =
                            'failed';

                    reject(
                        new Error(
                            `Settings script failed to load: ${path}`
                        )
                    );
                };

            document.body.appendChild(
                script
            );
        }
    );
}


window.injectAsset =
function(
    type,
    path,
    callback,
    isModule = false,
    forceReload = false
) {
    const request =
        ensureSettingsAsset(
            type,
            path,
            isModule,
            forceReload
        );

    request
        .then(
            () => {
                callback?.();
            }
        )
        .catch(
            (error) => {
                console.error(
                    '[Settings] Asset injection failed:',
                    error
                );
            }
        );

    return request;
};


function runDestroyFunction(
    funcName,
    moduleName
) {
    if (!funcName) {
        return;
    }

    const destroyer =
        window[
            funcName
        ];

    if (
        typeof destroyer !==
        'function'
    ) {
        return;
    }

    try {
        destroyer();
    } catch (error) {
        console.error(
            `[Settings] Cleanup failed for module "${moduleName}":`,
            error
        );
    }
}


async function runInitFunction(
    funcName,
    elementId,
    moduleName,
    autoInit = false
) {
    if (!funcName) {
        if (autoInit) {
            return;
        }

        throw new Error(
            `No initializer is configured for module "${moduleName}".`
        );
    }

    const deadline =
        Date.now() +
        SETTINGS_INIT_TIMEOUT_MS;

    while (
        typeof window[
            funcName
        ] !==
            'function' &&
        Date.now() <
            deadline
    ) {
        await new Promise(
            (resolve) => {
                window.setTimeout(
                    resolve,
                    50
                );
            }
        );
    }

    const initializer =
        window[
            funcName
        ];

    if (
        typeof initializer !==
        'function'
    ) {
        throw new Error(
            `Initializer "${funcName}" was not registered by module "${moduleName}".`
        );
    }

    await initializer(
        elementId
    );
}


function initSettingsStartup() {
    if (
        window.location.hash ===
        '#undefined'
    ) {
        history.replaceState(
            null,
            '',
            `${window.location.pathname}${window.location.search}`
        );
    }

    if (
        settingsPaths
            .theme_manager
    ) {
        window.injectAsset(
            'js',

            settingsPaths
                .theme_manager
                .script,

            null,

            settingsPaths
                .theme_manager
                .isModule
        );
    }

    if (
        settingsPaths
            .language_manager
    ) {
        window.injectAsset(
            'js',

            settingsPaths
                .language_manager
                .script,

            null,

            settingsPaths
                .language_manager
                .isModule
        );
    }

    const startCheck =
        setInterval(
            () => {
                const profileContainer =
                    document.getElementById(
                        'edit-profile'
                    );

                if (!profileContainer) {
                    return;
                }

                clearInterval(
                    startCheck
                );

                const requestedTab =
                    sessionStorage.getItem(
                        'settings_initial_tab'
                    );

                if (requestedTab) {
                    window.switchTab(
                        null,
                        requestedTab
                    );

                    sessionStorage.removeItem(
                        'settings_initial_tab'
                    );

                    return;
                }

                window.switchTab(
                    null,
                    'edit-profile'
                );
            },

            100
        );
}


if (
    document.readyState ===
    'loading'
) {
    document.addEventListener(
        'DOMContentLoaded',
        initSettingsStartup
    );
} else {
    initSettingsStartup();
}
