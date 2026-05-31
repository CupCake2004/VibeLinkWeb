console.log("Settings Controller - FINAL INTEGRATION ✅");

const BASE_PATH = '/frontend'; 

const settingsPaths = {
    // --- GLOBAL MANAGERS ---
    'theme_manager': { 
        script: `${BASE_PATH}/themes/theme_manager.script.js`,
        isModule: true 
    },
    'language_manager': { 
        script: `${BASE_PATH}/themes/language_manager.script.js`,
        isModule: true 
    },

    // --- FIREBASE MODULES ---
    'country_region': { 
        html: `${BASE_PATH}/country_region/country_region.html`, 
        script: `${BASE_PATH}/country_region/country_region.script.js`, 
        style: `${BASE_PATH}/country_region/country_region.style.css`, 
        init: 'initCountryRegion', 
        isModule: true 
    },
    'edit-profile': { 
        html: `${BASE_PATH}/profile_content/profile_content.html`, 
        script: `${BASE_PATH}/profile_content/profile_content.script.js`, 
        style: `${BASE_PATH}/profile_content/profile_content.style.css`, 
        init: 'initProfileEdit', 
        isModule: true 
    },
    'account_security': { 
        html: `${BASE_PATH}/account_security/account_security.html`, 
        script: `${BASE_PATH}/account_security/account_security.script.js`, 
        style: `${BASE_PATH}/account_security/account_security.style.css`, 
        init: 'initAccountSecurity', 
        isModule: true 
    },
    'explicit_content': { 
        html: `${BASE_PATH}/explicit_content/explicit_content.html`, 
        script: `${BASE_PATH}/explicit_content/explicit_content.script.js`, 
        style: `${BASE_PATH}/explicit_content/explicit_content.style.css`, 
        init: 'initExplicitContent', 
        isModule: true 
    },
    'daily_limit': { 
        html: `${BASE_PATH}/daily_limit/daily_limit.html`, 
        script: `${BASE_PATH}/daily_limit/daily_limit.script.js`, 
        style: `${BASE_PATH}/daily_limit/daily_limit.style.css`, 
        init: 'initDailyLimit', 
        isModule: true 
    },
    'language': { 
        html: `${BASE_PATH}/language/language.html`, 
        script: `${BASE_PATH}/language/language.script.js`, 
        style: `${BASE_PATH}/language/language.style.css`, 
        init: 'initLanguageList', 
        isModule: true 
    },
    'currency': { 
        html: `${BASE_PATH}/currency/currency.html`, 
        script: `${BASE_PATH}/currency/currency.script.js`, 
        style: `${BASE_PATH}/currency/currency.style.css`, 
        init: 'initCurrencyPage', 
        isModule: true 
    },
    'preferred_emotions': { 
        html: `${BASE_PATH}/preferred_emotions/preferred_emotions.html`, 
        script: `${BASE_PATH}/preferred_emotions/preferred_emotions.script.js`, 
        style: `${BASE_PATH}/preferred_emotions/preferred_emotions.style.css`, 
        init: 'initPreferredEmotions', 
        isModule: true 
    },
    'advanced_settings': { 
        html: `${BASE_PATH}/advanced_settings/advanced_settings.html`, 
        script: `${BASE_PATH}/advanced_settings/advanced_settings.script.js`, 
        style: `${BASE_PATH}/advanced_settings/advanced_settings.style.css`, 
        init: 'initAdvancedSettings', 
        isModule: true 
    },
    'saved_content': { 
        script: `${BASE_PATH}/saved_content/saved_content.script.js`, 
        style: `${BASE_PATH}/saved_content/saved_content.style.css`, 
        init: 'initSavedItems', 
        isModule: true 
    },
    
    // --- STANDARD MODULES ---
    'time_management': { 
        html: `${BASE_PATH}/time_management/time_management.html`, 
        script: `${BASE_PATH}/time_management/time_management.script.js`, 
        style: `${BASE_PATH}/time_management/time_management.style.css`, 
        init: 'initTimeManagement' 
    },
    'notifications': { 
        html: `${BASE_PATH}/notifications/notifications.html`, 
        script: `${BASE_PATH}/notifications/notifications.script.js`, 
        style: `${BASE_PATH}/notifications/notifications.style.css`, 
        init: 'initNotifications' 
    },
    'accessibility': { 
        html: `${BASE_PATH}/accessibility/accessibility.html`, 
        script: `${BASE_PATH}/accessibility/accessibility.script.js`, 
        style: `${BASE_PATH}/accessibility/accessibility.style.css`, 
        init: 'initAccessibility' 
    },

    // --- FULL SCREEN MODULES (OVERLAY - LEGAL) ---
    'cookies_policy': { 
        html: `${BASE_PATH}/cookies_policy/cookies_policy.html`, 
        script: `${BASE_PATH}/cookies_policy/cookies_policy.script.js`, 
        style: `${BASE_PATH}/cookies_policy/cookies_policy.style.css`,
        init: 'initCookiesPolicy', 
        isModule: false,
        type: 'overlay'
    },
    'privacy_policy': { 
        html: `${BASE_PATH}/privacy_policy/privacy_policy.html`, 
        script: `${BASE_PATH}/privacy_policy/privacy_policy.script.js`, 
        style: `${BASE_PATH}/privacy_policy/privacy_policy.style.css`,
        init: 'initPrivacyPolicy',
        isModule: false,
        type: 'overlay'
    },
    'terms_conditions': { 
        html: `${BASE_PATH}/terms_conditions/terms_conditions.html`, 
        script: `${BASE_PATH}/terms_conditions/terms_conditions.script.js`, 
        style: `${BASE_PATH}/terms_conditions/terms_conditions.style.css`,
        init: 'initTermsConditions',
        isModule: false,
        type: 'overlay'
    },

    'visibility': { 
        html: `${BASE_PATH}/visibility/visibility.html`, 
        script: `${BASE_PATH}/visibility/visibility.script.js`, 
        style: `${BASE_PATH}/visibility/visibility.style.css`,
        isModule: true,
        init: 'initVisibility' 
    },

    'blocked_users': { 
        html: `${BASE_PATH}/blocked_users/blocked_users.html`,
        script: `${BASE_PATH}/blocked_users/blocked_users.script.js`, 
        style: `${BASE_PATH}/blocked_users/blocked_users.style.css`, 
        init: 'loadBlockedUsers', 
        isModule: true
    },

    'active_status': { 
        html: `${BASE_PATH}/active_status/active_status.html`, 
        script: `${BASE_PATH}/active_status/active_status.script.js`, 
        style: `${BASE_PATH}/active_status/active_status.style.css` 
    },
    'avatar': { 
        html: `${BASE_PATH}/avatar/avatar.html`, 
        script: `${BASE_PATH}/avatar/avatar.script.js`, 
        style: `${BASE_PATH}/avatar/avatar.style.css` 
    },
    'safety_center': { 
        html: `${BASE_PATH}/safety_center/safety_center.html`, 
        script: `${BASE_PATH}/safety_center/safety_center.script.js`, 
        style: `${BASE_PATH}/safety_center/safety_center.style.css` 
    },
    'download_data': { 
        html: `${BASE_PATH}/download_data/download_data.html`, 
        script: `${BASE_PATH}/download_data/download_data.script.js`, 
        style: `${BASE_PATH}/download_data/download_data.style.css` 
    },
    'about_app': { 
        html: `${BASE_PATH}/about_app/about_app.html`, 
        script: `${BASE_PATH}/about_app/about_app.script.js`, 
        style: `${BASE_PATH}/about_app/about_app.style.css` 
    },
    'share_app': { 
        html: `${BASE_PATH}/share_app/share_app.html`, 
        script: `${BASE_PATH}/share_app/share_app.script.js`, 
        style: `${BASE_PATH}/share_app/share_app.style.css` 
    },
    
    // --- APP UPDATES ---
    'app_updates': { 
        html: `${BASE_PATH}/app_updates/app_updates.html`, 
        script: `${BASE_PATH}/app_updates/app_updates.script.js`,
        style: `${BASE_PATH}/app_updates/app_updates.style.css`,
        init: 'initAppUpdates'
    },

    'report_issue': { 
        html: `${BASE_PATH}/report_issue/report_issue.html`, 
        script: `${BASE_PATH}/report_issue/report_issue.script.js`, 
        style: `${BASE_PATH}/report_issue/report_issue.style.css` 
    },
    'help': { 
        html: `${BASE_PATH}/help/help.html`, 
        script: `${BASE_PATH}/help/help.script.js`, 
        style: `${BASE_PATH}/help/help.style.css` 
    },
    'faq': { 
        html: `${BASE_PATH}/faq/faq.html`, 
        script: `${BASE_PATH}/faq/faq.script.js`, 
        style: `${BASE_PATH}/faq/faq.style.css`, 
        init: 'initFaq',
        isModule: true 
    },
    'activity_log': { 
        html: `${BASE_PATH}/activity_log/activity_log.html`, 
        script: `${BASE_PATH}/activity_log/activity_log.script.js`, 
        style: `${BASE_PATH}/activity_log/activity_log.style.css` 
    },
    'add_account': { 
        html: `${BASE_PATH}/add_account/add_account.html`, 
        script: `${BASE_PATH}/add_account/add_account.script.js`, 
        style: `${BASE_PATH}/add_account/add_account.style.css` 
    },
    'sign_out': { 
        html: `${BASE_PATH}/sign_out/sign_out.html`, 
        script: `${BASE_PATH}/sign_out/sign_out.script.js`, 
        style: `${BASE_PATH}/sign_out/sign_out.style.css` 
    },
    'delete_account': { 
        html: `${BASE_PATH}/delete_account/delete_account.html`, 
        script: `${BASE_PATH}/delete_account/delete_account.script.js`, 
        style: `${BASE_PATH}/delete_account/delete_account.style.css` 
    }
};

// ==========================================
// 2. NATIVE NAVIGATION (BACK BUTTON)
// ==========================================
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

// ==========================================
// 3. TAB NAVIGATION (STANDARD)
// ==========================================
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

    if (event && event.currentTarget) {
        event.currentTarget.classList.add('active');
    } else {
        const autoLink = document.querySelector(`.settings-nav-item[onclick*="'${tabId}'"]`);
        if (autoLink) autoLink.classList.add('active');
    }
};

window.loadContent = function(pageName) {
    window.switchTab(null, pageName);
};

// ==========================================
// 4. OPEN OVERLAY
// ==========================================
window.loadOverlay = function(event, moduleName) {
    console.log(`Opening Native Overlay: ${moduleName}`);
    
    let container = document.getElementById('settings-overlay-container');
    if(!container) return;

    if (container.parentElement !== document.body) {
        document.body.appendChild(container);
    }

    const navItems = document.querySelectorAll('.settings-nav-item, .meta-box');
    navItems.forEach(item => item.classList.remove('active'));

    if (event && event.currentTarget) {
        event.currentTarget.classList.add('active');
    } else {
        const autoLink = document.querySelector(`.settings-nav-item[onclick*="'${moduleName}'"]`);
        if (autoLink) autoLink.classList.add('active');
    }

    container.style.display = 'block';
    history.pushState({ overlay: moduleName }, '', `#${moduleName}`);
    window.loadSettingsModule(moduleName, 'overlay');
};

window.closeOverlay = function() {
    history.back();
};

// ==========================================
// 5. LOAD MODULES
// ==========================================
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
        window.injectAsset('css', config.style);
        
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
        (mode === 'overlay' || config.type === 'overlay') || 
        (container && container.innerHTML.trim() === "")
    );

    if (shouldFetchHtml) {
        fetch(config.html)
            .then(res => res.text())
            .then(html => {
                if(container) container.innerHTML = html;
                runLogic();
            })
            .catch(err => console.error(`HTML Error:`, err));
    } else {
        runLogic();
    }
};

// ==========================================
// 6. UNIVERSAL INJECTOR
// ==========================================
window.injectAsset = function(type, path, callback, isModule = false) {
    if (!path) { if (callback) callback(); return; }
    if (type === 'css') {
        if (!document.querySelector(`link[href="${path}"]`)) {
            const link = document.createElement('link');
            link.rel = 'stylesheet';
            link.href = path;
            document.head.appendChild(link);
        }
    } else if (type === 'js') {
        const existingScript = document.querySelector(`script[src="${path}"]`);
        if (!existingScript) {
            const script = document.createElement('script');
            script.src = path;
            if (isModule) script.type = 'module';
            script.onload = () => { if (callback) callback(); };
            document.body.appendChild(script);
        } else {
            if (callback) callback();
        }
    }
};

// ==========================================
// 7. INIT FUNCTION
// ==========================================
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
            console.error(`Missing function: ${funcName}`);
        }
    }, 100); 
}

// ==========================================
// 8. START 
// ==========================================
function initSettingsStartup() {
    console.log("Settings Module: START");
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