console.log("Settings Controller - FULL MODULE SUPPORT ✅");

// 1. CONFIGURARE CĂI (CĂI ABSOLUTE)
const BASE_PATH = '/frontend'; 

const settingsPaths = {
    // MANAGERII GLOBALI
    'theme_manager': { script: `${BASE_PATH}/themes/theme_manager.script.js` },
    'language_manager': { script: `${BASE_PATH}/themes/language_manager.script.js` },

    // --- MODULELE FIREBASE (isModule: true) ---
    'country_region': { 
        html: `${BASE_PATH}/country_region/country_region.html`, 
        script: `${BASE_PATH}/country_region/country_region.script.js`, 
        style: `${BASE_PATH}/country_region/country_region.style.css`,
        init: 'initCountryRegion',
        isModule: true 
    },

    'edit-profile': {
        script: `${BASE_PATH}/profile_content/profile_content.script.js`,
        html: `${BASE_PATH}/profile_content/profile_content.html`,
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
        init: 'filterCurrencies',
        isModule: true 
    },

    'preferred_emotions': { 
        html: `${BASE_PATH}/preferred_emotions/preferred_emotions.html`, 
        script: `${BASE_PATH}/preferred_emotions/preferred_emotions.script.js`, 
        style: `${BASE_PATH}/preferred_emotions/preferred_emotions.style.css`,
        init: 'initPreferredEmotions',
        isModule: true 
    },

    // --- MODULELE STANDARD ---
    'time_management': { 
        html: `${BASE_PATH}/time_management/time_management.html`,
        script: `${BASE_PATH}/time_management/time_management.script.js`, 
        style: `${BASE_PATH}/time_management/time_management.style.css`,
        init: 'initTimeManagement',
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

    'advanced_settings': { 
        html: `${BASE_PATH}/advanced_settings/advanced_settings.html`, 
        script: `${BASE_PATH}/advanced_settings/advanced_settings.script.js`, 
        style: `${BASE_PATH}/advanced_settings/advanced_settings.style.css`,
        init: 'initAdvancedSettings', 
        isModule: true 
    },

    'saved_content': { 
        // HTML
        html: `${BASE_PATH}/saved_content/saved_content.html`, 
        script: `${BASE_PATH}/saved_content/saved_content.script.js`, 
        style: `${BASE_PATH}/saved_content/saved_content.style.css`,
        init: 'initSavedItems', 
        isModule: true 
    },

    'active_status': { html: `${BASE_PATH}/active_status/active_status.html`, script: `${BASE_PATH}/active_status/active_status.script.js`, style: `${BASE_PATH}/active_status/active_status.style.css` },
    'avatar': { html: `${BASE_PATH}/avatar/avatar.html`, script: `${BASE_PATH}/avatar/avatar.script.js`, style: `${BASE_PATH}/avatar/avatar.style.css` },
    'advanced_settings': { html: `${BASE_PATH}/advanced_settings/advanced_settings.html`, script: `${BASE_PATH}/advanced_settings/advanced_settings.script.js`, style: `${BASE_PATH}/advanced_settings/advanced_settings.style.css` },
    'privacy_policy': { html: `${BASE_PATH}/privacy_policy/privacy_policy.html`, script: `${BASE_PATH}/privacy_policy/privacy_policy.script.js`, style: `${BASE_PATH}/privacy_policy/privacy_policy.style.css` },
    'terms_conditions': { html: `${BASE_PATH}/terms_conditions/terms_conditions.html`, script: `${BASE_PATH}/terms_conditions/terms_conditions.script.js`, style: `${BASE_PATH}/terms_conditions/terms_conditions.style.css` },
    'app_permissions': { html: `${BASE_PATH}/app_permissions/app_permissions.html`, script: `${BASE_PATH}/app_permissions/app_permissions.script.js`, style: `${BASE_PATH}/app_permissions/app_permissions.style.css` },
    'safety_center': { html: `${BASE_PATH}/safety_center/safety_center.html`, script: `${BASE_PATH}/safety_center/safety_center.script.js`, style: `${BASE_PATH}/safety_center/safety_center.style.css` },
    'blocked_users': { html: `${BASE_PATH}/blocked_users/blocked_users.html`, script: `${BASE_PATH}/blocked_users/blocked_users.script.js`, style: `${BASE_PATH}/blocked_users/blocked_users.style.css` },
    'download_data': { html: `${BASE_PATH}/download_data/download_data.html`, script: `${BASE_PATH}/download_data/download_data.script.js`, style: `${BASE_PATH}/download_data/download_data.style.css` },
    'about_app': { html: `${BASE_PATH}/about_app/about_app.html`, script: `${BASE_PATH}/about_app/about_app.script.js`, style: `${BASE_PATH}/about_app/about_app.style.css` },
    'share_app': { html: `${BASE_PATH}/share_app/share_app.html`, script: `${BASE_PATH}/share_app/share_app.script.js`, style: `${BASE_PATH}/share_app/share_app.style.css` },
    'app_updates': { html: `${BASE_PATH}/app_updates/app_updates.html`, script: `${BASE_PATH}/app_updates/app_updates.script.js`, style: `${BASE_PATH}/app_updates/app_updates.style.css` },
    'report_issue': { html: `${BASE_PATH}/report_issue/report_issue.html`, script: `${BASE_PATH}/report_issue/report_issue.script.js`, style: `${BASE_PATH}/report_issue/report_issue.style.css` },
    'help': { html: `${BASE_PATH}/help/help.html`, script: `${BASE_PATH}/help/help.script.js`, style: `${BASE_PATH}/help/help.style.css` },
    'faq': { html: `${BASE_PATH}/faq/faq.html`, script: `${BASE_PATH}/faq/faq.script.js`, style: `${BASE_PATH}/faq/faq.style.css` },
    'activity_log': { html: `${BASE_PATH}/activity_log/activity_log.html`, script: `${BASE_PATH}/activity_log/activity_log.script.js`, style: `${BASE_PATH}/activity_log/activity_log.style.css` },
    'add_account': { html: `${BASE_PATH}/add_account/add_account.html`, script: `${BASE_PATH}/add_account/add_account.script.js`, style: `${BASE_PATH}/add_account/add_account.style.css` },
    'sign_out': { html: `${BASE_PATH}/sign_out/sign_out.html`, script: `${BASE_PATH}/sign_out/sign_out.script.js`, style: `${BASE_PATH}/sign_out/sign_out.style.css` },
    'delete_account': { html: `${BASE_PATH}/delete_account/delete_account.html`, script: `${BASE_PATH}/delete_account/delete_account.script.js`, style: `${BASE_PATH}/delete_account/delete_account.style.css` }
};

// 2. NAVIGARE TAB-URI (OPTIMIZATĂ ȘI ROBUSTĂ)
window.switchTab = function(event, tabId) {
    console.log(`🔄 SwitchTab solicitat pentru: ${tabId}`);

    // A. Ascunde toate tab-urile
    const tabs = document.querySelectorAll('.tab-content');
    tabs.forEach(tab => tab.style.display = 'none');

    // B. Dezactivează vizual toate butoanele din meniu
    const navItems = document.querySelectorAll('.settings-nav-item, .meta-box');
    navItems.forEach(item => item.classList.remove('active'));

    // C. Verifică dacă elementul țintă există
    const selectedTab = document.getElementById(tabId);
    if (selectedTab) {
        selectedTab.style.display = 'block';
        
        // FORȚĂM încărcarea chiar dacă pare încărcat, pentru primul tab
        window.loadSettingsModule(tabId);
    } else {
        console.warn(`⚠️ Tab-ul cu ID "${tabId}" nu a fost găsit în DOM!`);
    }

    // D. Activează butonul vizual
    if (event && event.currentTarget) {
        event.currentTarget.classList.add('active');
    } else {
        // Căutăm butonul în DOM
        const autoLink = document.querySelector(`.settings-nav-item[onclick*="'${tabId}'"]`);
        if (autoLink) {
            autoLink.classList.add('active');
        }
    }
};

// Încărcare dinamică (Wrapper)
window.loadContent = function(pageName) {
    window.switchTab(null, pageName);
};

// 3. ÎNCĂRCAREA MODULELOR
window.loadSettingsModule = function(moduleName) {
    const config = settingsPaths[moduleName];
    if (!config) return;

    const container = document.getElementById(moduleName);

    // Funcția care rulează logica după încărcare
    const runLogic = () => {
        window.injectAsset('css', config.style);
        
        window.injectAsset('js', config.script, () => {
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
        }, config.isModule); 
    };

    // Dacă HTML-ul lipsește, îl descărcăm
    if (config.html && container && container.innerHTML.trim() === "") {
        console.log(`📥 Descarc HTML pentru: ${moduleName}`);
        fetch(config.html)
            .then(res => res.text())
            .then(html => {
                container.innerHTML = html;
                runLogic();
            })
            .catch(err => console.error(`🚨 Eroare HTML la încărcarea ${moduleName}:`, err));
    } else {
        // Dacă HTML-ul e deja acolo, rulăm logica oricum (poate scriptul nu a rulat)
        runLogic();
    }
};

// 4. INJECTOR UNIVERSAL (MODUL SUPPORT)
window.injectAsset = function(type, path, callback, isModule = false) {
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
        // Verificăm dacă scriptul există deja
        const existingScript = document.querySelector(`script[src="${path}"]`);
        
        if (!existingScript) {
            const script = document.createElement('script');
            script.src = path;
            
            if (isModule) {
                script.type = 'module';
            }

            script.onload = () => { 
                console.log(`✅ Script nou încărcat: ${path}`);
                if (callback) callback(); 
            };
            script.onerror = () => console.error(`🚨 EROARE JAVASCRIPT: ${path}`);
            document.body.appendChild(script);
        } else {
            // Scriptul există deja.
            // Pentru module, nu putem forța re-execuția ușor, dar rulăm callback-ul
            console.log(`♻️ Script deja existent: ${path}`);
            if (callback) callback();
        }
    }
};

// 5. FUNCȚIE DE INIȚIALIZARE CU POLLING AGRESIV
function runInitFunction(funcName) {
    if (!funcName) return;

    const maxChecks = 50; 
    let attempts = 0;
    
    // Verificăm imediat, poate e deja acolo
    if (typeof window[funcName] === 'function') {
        console.log(`🚀 (Instant) Execut funcția de start: ${funcName}()`);
        window[funcName]();
        return;
    }

    const poller = setInterval(() => {
        if (typeof window[funcName] === 'function') {
            clearInterval(poller);
            console.log(`🚀 (Delayed) Execut funcția de start: ${funcName}()`);
            window[funcName]();
        } else if (attempts++ >= maxChecks) {
            clearInterval(poller);
            console.error(`🚨 EROARE CRITICĂ: Funcția "${funcName}" nu a apărut după 5 secunde.`);
        }
    }, 100); 
}

/* --- NAVIGARE GLOBALĂ BACK --- */
window.goBackToSettingsMenu = function() {
    console.log("🔙 Navigare: Înapoi la meniul principal");
    window.switchTab(null, 'edit-profile'); 
};

// 6. START (REPARAT: FĂRĂ DOMContentLoaded CARE BLOCHEAZĂ)
function initSettingsStartup() {
    console.log("Settings Module: START SEQUENCE INITIATED");

    // Încărcăm managerii globali
    if (settingsPaths.theme_manager) window.injectAsset('js', settingsPaths.theme_manager.script);
    if (settingsPaths.language_manager) window.injectAsset('js', settingsPaths.language_manager.script);

    // Folosim un mic delay pentru a fi siguri că HTML-ul containerului 'edit-profile' e randat
    const startCheck = setInterval(() => {
        const profileContainer = document.getElementById('edit-profile');
        if (profileContainer) {
            clearInterval(startCheck);
            
            // Verificăm cereri specifice
            const requestedTab = sessionStorage.getItem('settings_initial_tab');
            if (requestedTab) {
                console.log(`🚀 Deschidere tab solicitat: ${requestedTab}`);
                window.switchTab(null, requestedTab);
                sessionStorage.removeItem('settings_initial_tab');
            } else {
                console.log("🚀 Deschidere tab implicit: edit-profile");
                window.switchTab(null, 'edit-profile');
            }
        }
    }, 100); // Verifică la fiecare 100ms până apare containerul
}

// Executăm direct (pentru că scriptul se încarcă dinamic, DOM-ul e probabil gata)
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initSettingsStartup);
} else {
    initSettingsStartup();
}