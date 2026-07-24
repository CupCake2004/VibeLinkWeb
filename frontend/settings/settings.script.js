const isLocalhost = window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost';
const BASE_PATH = isLocalhost ? '/frontend' : '';
const SETTINGS_ASSET_SESSION_VERSION =
    Date.now().toString();


function getVersionedSettingsPath(
    path,
    version = SETTINGS_ASSET_SESSION_VERSION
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
    ).find((element) => {
        if (
            element.dataset
                .settingsAsset === path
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
    });
}

const settingsPaths = {
    'theme_manager': { script: `${BASE_PATH}/themes/theme_manager.script.js`, isModule: true },
    'language_manager': { script: `${BASE_PATH}/themes/language_manager.script.js`, isModule: true },
    'country_region': { html: `${BASE_PATH}/country_region/country_region.html`, script: `${BASE_PATH}/country_region/country_region.script.js`, style: `${BASE_PATH}/country_region/country_region.style.css`, init: 'initCountryRegion', isModule: true },
    'edit-profile': { html: `${BASE_PATH}/profile_content/profile_content.html`, script: `${BASE_PATH}/profile_content/profile_content.script.js`, style: `${BASE_PATH}/profile_content/profile_content.style.css`, init: 'initProfileEdit', isModule: true },
    'account_security': { html: `${BASE_PATH}/account_security/account_security.html`, script: `${BASE_PATH}/account_security/account_security.script.js`, style: `${BASE_PATH}/account_security/account_security.style.css`, init: 'initAccountSecurity', isModule: true },
    'explicit_content': { html: `${BASE_PATH}/explicit_content/explicit_content.html`, script: `${BASE_PATH}/explicit_content/explicit_content.script.js`, style: `${BASE_PATH}/explicit_content/explicit_content.style.css`, init: 'initExplicitContent', isModule: true },
    'daily_limit': { html: `${BASE_PATH}/daily_limit/daily_limit.html`, script: `${BASE_PATH}/daily_limit/daily_limit.script.js`, style: `${BASE_PATH}/daily_limit/daily_limit.style.css`, init: 'initDailyLimit', isModule: true },
    'language': { html: `${BASE_PATH}/language/language.html`, script: `${BASE_PATH}/language/language.script.js`, style: `${BASE_PATH}/language/language.style.css`, init: 'initLanguageList', isModule: true },
    'currency': { html: `${BASE_PATH}/currency/currency.html`, script: `${BASE_PATH}/currency/currency.script.js`, style: `${BASE_PATH}/currency/currency.style.css`, init: 'initCurrencyPage', isModule: true },
    'preferred_emotions': { html: `${BASE_PATH}/preferred_emotions/preferred_emotions.html`, script: `${BASE_PATH}/preferred_emotions/preferred_emotions.script.js`, style: `${BASE_PATH}/preferred_emotions/preferred_emotions.style.css`, init: 'initPreferredEmotions', isModule: true },
    'advanced_settings': { html: `${BASE_PATH}/advanced_settings/advanced_settings.html`, script: `${BASE_PATH}/advanced_settings/advanced_settings.script.js`, style: `${BASE_PATH}/advanced_settings/advanced_settings.style.css`, init: 'initAdvancedSettings', isModule: true },
    'saved_content': { html: `${BASE_PATH}/saved_content/saved_content.html`, script: `${BASE_PATH}/saved_content/saved_content.script.js`, style: `${BASE_PATH}/saved_content/saved_content.style.css`, init: 'initSavedItems', isModule: true },
    'time_management': { html: `${BASE_PATH}/time_management/time_management.html`, script: `${BASE_PATH}/time_management/time_management.script.js`, style: `${BASE_PATH}/time_management/time_management.style.css`, init: 'initTimeManagement', isModule: true },
    'notifications': { html: `${BASE_PATH}/notifications/notifications.html`, script: `${BASE_PATH}/notifications/notifications.script.js`, style: `${BASE_PATH}/notifications/notifications.style.css`, init: 'initNotifications', isModule: true },
    'accessibility': { html: `${BASE_PATH}/accessibility/accessibility.html`, script: `${BASE_PATH}/accessibility/accessibility.script.js`, style: `${BASE_PATH}/accessibility/accessibility.style.css`, init: 'initAccessibility', isModule: true },
    'cookies_policy': { html: `${BASE_PATH}/cookies_policy/cookies_policy.html`, script: `${BASE_PATH}/cookies_policy/cookies_policy.script.js`, style: `${BASE_PATH}/cookies_policy/cookies_policy.style.css`, init: 'initCookiesPolicy', isModule: false, type: 'overlay' },
    'privacy_policy': { html: `${BASE_PATH}/privacy_policy/privacy_policy.html`, script: `${BASE_PATH}/privacy_policy/privacy_policy.script.js`, style: `${BASE_PATH}/privacy_policy/privacy_policy.style.css`, init: 'initPrivacyPolicy', isModule: false, type: 'overlay' },
    'terms_and_conditions': { html: `${BASE_PATH}/terms_and_conditions/terms_and_conditions.html`, script: `${BASE_PATH}/terms_and_conditions/terms_and_conditions.script.js`, style: `${BASE_PATH}/terms_and_conditions/terms_and_conditions.style.css`, init: 'initTermsConditions', isModule: false, type: 'overlay' },
    'visibility': { html: `${BASE_PATH}/visibility/visibility.html`, script: `${BASE_PATH}/visibility/visibility.script.js`, style: `${BASE_PATH}/visibility/visibility.style.css`, isModule: true, init: 'initVisibility' },
    'blocked_users': { html: `${BASE_PATH}/blocked_users/blocked_users.html`, script: `${BASE_PATH}/blocked_users/blocked_users.script.js`, style: `${BASE_PATH}/blocked_users/blocked_users.style.css`, init: 'loadBlockedUsers', isModule: true },
    'avatar': { html: `${BASE_PATH}/avatar/avatar.html`, script: `${BASE_PATH}/avatar/avatar.script.js`, style: `${BASE_PATH}/avatar/avatar.style.css`, init: 'initAvatar', isModule: true },
    'safety_center': { html: `${BASE_PATH}/safety_center/safety_center.html`, script: `${BASE_PATH}/safety_center/safety_center.script.js`, style: `${BASE_PATH}/safety_center/safety_center.style.css`, init: 'initSafetyCenter', isModule: true },
    'download_data': { html: `${BASE_PATH}/download_data/download_data.html`, script: `${BASE_PATH}/download_data/download_data.script.js`, style: `${BASE_PATH}/download_data/download_data.style.css`, init: 'initDownloadData', isModule: true },
    'about_app': { html: `${BASE_PATH}/about_app/about_app.html`, script: `${BASE_PATH}/about_app/about_app.script.js`, style: `${BASE_PATH}/about_app/about_app.style.css` },
    'share_app': { html: `${BASE_PATH}/share_app/share_app.html`, script: `${BASE_PATH}/share_app/share_app.script.js`, style: `${BASE_PATH}/share_app/share_app.style.css`, init: 'initShareApp', isModule: true },
    'app_updates': { html: `${BASE_PATH}/app_updates/app_updates.html`, script: `${BASE_PATH}/app_updates/app_updates.script.js`, style: `${BASE_PATH}/app_updates/app_updates.style.css`, init: 'initAppUpdates' },
    'report_issue': { html: `${BASE_PATH}/report_issue/report_issue.html`, script: `${BASE_PATH}/report_issue/report_issue.script.js`, style: `${BASE_PATH}/report_issue/report_issue.style.css`, init: 'initReportIssue', isModule: true },
    'faq': { html: `${BASE_PATH}/faq/faq.html`, script: `${BASE_PATH}/faq/faq.script.js`, style: `${BASE_PATH}/faq/faq.style.css`, init: 'initFaq', isModule: true },
    'activity_log': { html: `${BASE_PATH}/activity_log/activity_log.html`, script: `${BASE_PATH}/activity_log/activity_log.script.js`, style: `${BASE_PATH}/activity_log/activity_log.style.css` },
    'add_account': { html: `${BASE_PATH}/add_account/add_account.html`, script: `${BASE_PATH}/add_account/add_account.script.js`, style: `${BASE_PATH}/add_account/add_account.style.css`, init: 'initAddAccount', isModule: true },
    'sign_out': { html: `${BASE_PATH}/sign_out/sign_out.html`, script: `${BASE_PATH}/sign_out/sign_out.script.js`, style: `${BASE_PATH}/sign_out/sign_out.style.css` },
    'delete_account': { html: `${BASE_PATH}/delete_account/delete_account.html`, script: `${BASE_PATH}/delete_account/delete_account.script.js`, style: `${BASE_PATH}/delete_account/delete_account.style.css`, init: 'initDeleteAccount', isModule: true }
};

window.addEventListener('popstate', function(event) {
    const overlay = document.getElementById('settings-overlay-container');
    if (overlay && overlay.style.display === 'block') {
        closeOverlayVisualOnly();
    }
});

function closeOverlayVisualOnly() {
    const container = document.getElementById('settings-overlay-container');
    if (container) {
        container.style.display = 'none';
        container.innerHTML = '';
    }
}

window.switchTab = function(event, tabId) {
    closeOverlayVisualOnly();

    const tabs = document.querySelectorAll('.tab-content');
    tabs.forEach(tab => tab.style.display = 'none');

    const navItems = document.querySelectorAll('.settings-nav-item, .meta-box');
    navItems.forEach(item => item.classList.remove('active'));

    const selectedTab = document.getElementById(tabId);
    if (selectedTab) {
        selectedTab.style.display = 'block';
        window.loadSettingsModule(tabId, 'tab');
    } else {
        window.loadSettingsModule(tabId, 'tab');
    }

    // MODIFICARE AICI: Diferențiere între click manual și redirectare
    if (event && event.currentTarget) {
        // Dacă e click manual dintr-un meniu existent, doar îl facem activ, NU scrollăm
        event.currentTarget.classList.add('active');
    } else {
        // Dacă venim din exterior (ex: meniul More), facem auto-scroll lin
        const autoLink = document.querySelector(`.settings-nav-item[onclick*="'${tabId}'"], .settings-nav-item[data-page="${tabId}"]`);
        if (autoLink) {
            autoLink.classList.add('active');
            setTimeout(() => {
                autoLink.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }, 10);
        }
    }
};

window.loadContent = function(pageName) {
    const selectedTab = document.getElementById(pageName);
    if (selectedTab && selectedTab.style.display === 'block') return;
    window.switchTab(null, pageName);
};

window.loadOverlay = function(event, moduleName) {
    let container = document.getElementById('settings-overlay-container');
    if(!container) return;

    if (container.parentElement !== document.body) {
        document.body.appendChild(container);
    }

    const navItems = document.querySelectorAll('.settings-nav-item, .meta-box');
    navItems.forEach(item => item.classList.remove('active'));

    // MODIFICARE AICI: Aceeași logică ca la switchTab
    if (event && event.currentTarget) {
        event.currentTarget.classList.add('active');
    } else {
        const autoLink = document.querySelector(`.settings-nav-item[onclick*="'${moduleName}'"], .settings-nav-item[data-page="${moduleName}"]`);
        if (autoLink) {
            autoLink.classList.add('active');
            setTimeout(() => {
                autoLink.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }, 10);
        }
    }

    container.style.display = 'block';
    history.pushState({ overlay: moduleName }, '', `#${moduleName}`);
    window.loadSettingsModule(moduleName, 'overlay');
};

window.closeOverlay = function() {
    history.back();
};

window.loadSettingsModule = function(moduleName, mode = 'tab') {
    const config = settingsPaths[moduleName];
    if (!config) return;

    let container;
    if (mode === 'overlay' || config.type === 'overlay') {
        container = document.getElementById('settings-overlay-container');
    } else {
        container = document.getElementById(moduleName);
    }

    const runLogic = () => {
        window.injectAsset(
            'css',
            config.style,
            null,
            false,
            isLocalhost
        );
        
        window.injectAsset('js', config.script, () => {
            if (config.extraScript) {
                window.injectAsset('js', config.extraScript, () => {
                    const targetId = (mode === 'overlay' || config.type === 'overlay') ? 'settings-overlay-container' : moduleName;
                    runInitFunction(config.init, targetId);
                });
            } else {
                const targetId = (mode === 'overlay' || config.type === 'overlay') ? 'settings-overlay-container' : moduleName;
                runInitFunction(config.init, targetId);
            }
            if (typeof LanguageProvider !== 'undefined') {
                LanguageProvider.translatePage();
            }
        }, config.isModule); 
    };

    const shouldFetchHtml = config.html && (
        isLocalhost ||
        (mode === 'overlay' || config.type === 'overlay') || 
        (container && container.innerHTML.trim() === "")
    );

    if (shouldFetchHtml) {
        const htmlPath =
            getVersionedSettingsPath(
                config.html,
                Date.now().toString()
            );

        fetch(
            htmlPath,
            isLocalhost
                ? {
                    cache: 'no-store'
                }
                : undefined
        )
            .then(res => res.text())
            .then(html => {
                const cleanHtml = html.replace(/<link\b[^>]*>/gi, '');
                if(container) container.innerHTML = cleanHtml;
                runLogic();
            })
            .catch(err => console.error(err));
    } else {
        runLogic();
    }
};

window.injectAsset = function(
    type,
    path,
    callback,
    isModule = false,
    forceReload = false
) {
    if (!path) { if (callback) callback(); return; }

    if (type === 'css') {
        const existingLink =
            findSettingsAsset(
                'css',
                path
            );

        const cssPath =
            getVersionedSettingsPath(
                path,
                forceReload
                    ? Date.now().toString()
                    : SETTINGS_ASSET_SESSION_VERSION
            );

        if (existingLink) {
            existingLink.dataset
                .settingsAsset = path;

            if (forceReload) {
                existingLink.href =
                    cssPath;
            }

            if (callback) {
                callback();
            }

            return;
        }

        const link =
            document.createElement(
                'link'
            );

        link.rel = 'stylesheet';
        link.href = cssPath;
        link.dataset.settingsAsset =
            path;

        document.head.appendChild(
            link
        );

        if (callback) {
            callback();
        }
    } else if (type === 'js') {
        const existingScript =
            findSettingsAsset(
                'js',
                path
            );

        if (!existingScript) {
            const script =
                document.createElement(
                    'script'
                );

            script.src =
                getVersionedSettingsPath(
                    path
                );

            script.dataset.settingsAsset =
                path;

            if (isModule) {
                script.type = 'module';
            }

            script.onload = () => {
                if (callback) {
                    callback();
                }
            };

            document.body.appendChild(
                script
            );
        } else {
            existingScript.dataset
                .settingsAsset = path;

            if (callback) {
                callback();
            }
        }
    }
};

function runInitFunction(funcName, elementId) {
    if (!funcName) return;
    const maxChecks = 50; 
    let attempts = 0;
    
    if (typeof window[funcName] === 'function') {
        window[funcName](elementId);
        return;
    }
    const poller = setInterval(() => {
        if (typeof window[funcName] === 'function') {
            clearInterval(poller);
            window[funcName](elementId);
        } else if (attempts++ >= maxChecks) {
            clearInterval(poller);
        }
    }, 100); 
}

function initSettingsStartup() {
    if (settingsPaths.theme_manager) window.injectAsset('js', settingsPaths.theme_manager.script, null, settingsPaths.theme_manager.isModule);
    if (settingsPaths.language_manager) window.injectAsset('js', settingsPaths.language_manager.script, null, settingsPaths.language_manager.isModule);

    const startCheck = setInterval(() => {
        const profileContainer = document.getElementById('edit-profile');
        if (profileContainer) {
            clearInterval(startCheck);
            const requestedTab = sessionStorage.getItem('settings_initial_tab');
            if (requestedTab) {
                window.switchTab(null, requestedTab);
                sessionStorage.removeItem('settings_initial_tab');
            } else {
                window.switchTab(null, 'edit-profile');
            }
        }
    }, 100); 
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initSettingsStartup);
} else {
    initSettingsStartup();
}