console.log("Settings Controller - FUNCTIONALITY FIX ✅");

// 1. CONFIGURARE CĂI
const settingsPaths = {
    // MANAGERII GLOBALI
    'theme_manager': { script: '../themes/theme_manager.script.js' },
    'language_manager': { script: '../themes/language_manager.script.js' },

    // MODULELE
    'time_management': { 
        html: '../time_management/time_management.html',
        script: '../time_management/time_management.script.js', 
        extraScript: '../time_management/time_tracker.script.js', // Tracker-ul e vital pentru cilindri
        style: '../time_management/time_management.style.css',
        init: 'initTimeManagement' // Această funcție o definim în fișierul de mai jos
    },
    'accessibility': { 
        html: '../accessibility/accessibility.html',
        script: '../accessibility/accessibility.script.js', 
        style: '../accessibility/accessibility.style.css',
        init: 'initAccessibility' // Această funcție o definim în fișierul de mai jos
    },
    'language': { 
        html: '../language/language.html',
        script: '../language/language.script.js', 
        style: '../language/language.style.css', 
        
        // MODIFICARE AICI: Funcția de pornire corectă
        init: 'initLanguageList' 
    },
    'currency': { 
        html: '../currency/currency.html',
        script: '../currency/currency.script.js', 
        style: '../currency/currency.style.css', 
        init: 'filterCurrencies' 
    },
    'daily_limit': { 
        html: '../daily_limit/daily_limit.html', 
        script: '../daily_limit/daily_limit.script.js', 
        style: '../daily_limit/daily_limit.style.css',
        init: 'initDailyLimit' // FIX: Această funcție am definit-o anterior în daily_limit.script.js
    },
    // ... restul modulelor standard ...
    'notifications': { html: '../notifications/notifications.html', script: '../notifications/notifications.script.js', style: '../notifications/notifications.style.css' },
    'active_status': { html: '../active_status/active_status.html', script: '../active_status/active_status.script.js', style: '../active_status/active_status.style.css' },
    'avatar': { html: '../avatar/avatar.html', script: '../avatar/avatar.script.js', style: '../avatar/avatar.style.css' },
    'saved_content': { html: '../saved_content/saved_content.html', script: '../saved_content/saved_content.script.js', style: '../saved_content/saved_content.style.css' },
    'daily_limit': { html: '../daily_limit/daily_limit.html', script: '../daily_limit/daily_limit.script.js', style: '../daily_limit/daily_limit.style.css' },
    'advanced_settings': { html: '../advanced_settings/advanced_settings.html', script: '../advanced_settings/advanced_settings.script.js', style: '../advanced_settings/advanced_settings.style.css' },
    'preferred_emotions': { html: '../preferred_emotions/preferred_emotions.html', script: '../preferred_emotions/preferred_emotions.script.js', style: '../preferred_emotions/preferred_emotions.style.css' },
    'country_region': { html: '../country_region/country_region.html', script: '../country_region/country_region.script.js', style: '../country_region/country_region.style.css' },
    'explicit_content': { html: '../explicit_content/explicit_content.html', script: '../explicit_content/explicit_content.script.js', style: '../explicit_content/explicit_content.style.css' },
    'account_security': { html: '../account_security/account_security.html', script: '../account_security/account_security.script.js', style: '../account_security/account_security.style.css' },
    'privacy_policy': { html: '../privacy_policy/privacy_policy.html', script: '../privacy_policy/privacy_policy.script.js', style: '../privacy_policy/privacy_policy.style.css' },
    'terms_conditions': { html: '../terms_conditions/terms_conditions.html', script: '../terms_conditions/terms_conditions.script.js', style: '../terms_conditions/terms_conditions.style.css' },
    'app_permissions': { html: '../app_permissions/app_permissions.html', script: '../app_permissions/app_permissions.script.js', style: '../app_permissions/app_permissions.style.css' },
    'safety_center': { html: '../safety_center/safety_center.html', script: '../safety_center/safety_center.script.js', style: '../safety_center/safety_center.style.css' },
    'blocked_users': { html: '../blocked_users/blocked_users.html', script: '../blocked_users/blocked_users.script.js', style: '../blocked_users/blocked_users.style.css' },
    'download_data': { html: '../download_data/download_data.html', script: '../download_data/download_data.script.js', style: '../download_data/download_data.style.css' },
    'about_app': { html: '../about_app/about_app.html', script: '../about_app/about_app.script.js', style: '../about_app/about_app.style.css' },
    'share_app': { html: '../share_app/share_app.html', script: '../share_app/share_app.script.js', style: '../share_app/share_app.style.css' },
    'app_updates': { html: '../app_updates/app_updates.html', script: '../app_updates/app_updates.script.js', style: '../app_updates/app_updates.style.css' },
    'report_issue': { html: '../report_issue/report_issue.html', script: '../report_issue/report_issue.script.js', style: '../report_issue/report_issue.style.css' },
    'help': { html: '../help/help.html', script: '../help/help.script.js', style: '../help/help.style.css' },
    'faq': { html: '../faq/faq.html', script: '../faq/faq.script.js', style: '../faq/faq.style.css' },
    'activity_log': { html: '../activity_log/activity_log.html', script: '../activity_log/activity_log.script.js', style: '../activity_log/activity_log.style.css' },
    'add_account': { html: '../add_account/add_account.html', script: '../add_account/add_account.script.js', style: '../add_account/add_account.style.css' },
    'sign_out': { html: '../sign_out/sign_out.html', script: '../sign_out/sign_out.script.js', style: '../sign_out/sign_out.style.css' },
    'delete_account': { html: '../delete_account/delete_account.html', script: '../delete_account/delete_account.script.js', style: '../delete_account/delete_account.style.css' }
};

// 2. NAVIGARE TAB-URI
window.switchTab = function(event, tabId) {
    const tabs = document.querySelectorAll('.tab-content');
    tabs.forEach(tab => tab.style.display = 'none');

    const navItems = document.querySelectorAll('.settings-nav-item, .meta-box');
    navItems.forEach(item => item.classList.remove('active'));

    const selectedTab = document.getElementById(tabId);
    if (selectedTab) {
        selectedTab.style.display = 'block';
        window.loadSettingsModule(tabId);
    }

    if (event && event.currentTarget) {
        event.currentTarget.classList.add('active');
    }
};

window.loadContent = function(pageName) {
    window.loadSettingsModule(pageName);
};

// 3. ÎNCĂRCAREA MODULELOR
window.loadSettingsModule = function(moduleName) {
    const config = settingsPaths[moduleName];
    if (!config) return;

    const container = document.getElementById(moduleName);

    // Aceasta e funcția care pornește totul după ce avem HTML-ul
    const runLogic = () => {
        window.injectAsset('css', config.style);
        
        window.injectAsset('js', config.script, () => {
            // Dacă avem script secundar (Tracker), îl încărcăm și pe el
            if (config.extraScript) {
                window.injectAsset('js', config.extraScript, () => {
                    runInitFunction(config.init);
                });
            } else {
                runInitFunction(config.init);
            }
            
            // Traducere automată
            if (typeof LanguageProvider !== 'undefined') {
                LanguageProvider.translatePage();
            }
        });
    };

    // Dacă HTML-ul lipsește, îl descărcăm
    if (config.html && container && container.innerHTML.trim() === "") {
        fetch(config.html)
            .then(res => res.text())
            .then(html => {
                container.innerHTML = html;
                runLogic();
            })
            .catch(err => console.error("Eroare HTML:", err));
    } else {
        // Dacă HTML-ul e deja acolo, rulăm logica direct (re-desenare grafic etc.)
        runLogic();
    }
};

// 4. INJECTOR UNIVERSAL
window.injectAsset = function(type, path, callback) {
    if (!path) {
        if (callback) callback();
        return;
    }
    if (type === 'css') {
        if (!document.querySelector(`link[href="${path}"]`)) {
            const link = document.createElement('link');
            link.rel = 'stylesheet';
            link.href = path;
            document.head.appendChild(link);
        }
    } else if (type === 'js') {
        if (!document.querySelector(`script[src="${path}"]`)) {
            const script = document.createElement('script');
            script.src = path;
            script.onload = () => { if (callback) callback(); };
            document.body.appendChild(script);
        } else {
            if (callback) callback();
        }
    }
};

// AICI E CHEIA: Funcția care pornește logica specifică
function runInitFunction(funcName) {
    if (funcName && typeof window[funcName] === 'function') {
        console.log(`🚀 Execut funcția de start: ${funcName}()`);
        window[funcName]();
    }
}

// 5. START
document.addEventListener('DOMContentLoaded', () => {
    // Încărcăm Managerii Globali
    window.injectAsset('js', settingsPaths.theme_manager.script);
    window.injectAsset('js', settingsPaths.language_manager.script);

    setTimeout(() => {
        window.switchTab(null, 'edit-profile');
    }, 150);
});