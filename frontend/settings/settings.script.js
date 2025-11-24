/* frontend/settings/settings.script.js */
console.log("Settings Script - Manual Paths Version ✅");

// 1. Funcția standard de vizualizare (Tab-uri)
function switchTab(event, tabId) {
    const tabs = document.querySelectorAll('.tab-content');
    tabs.forEach(tab => tab.style.display = 'none');

    const navItems = document.querySelectorAll('.settings-nav-item, .meta-box');
    navItems.forEach(item => item.classList.remove('active'));

    const selectedTab = document.getElementById(tabId);
    if (selectedTab) {
        selectedTab.style.display = 'block';
    }

    if (event && event.currentTarget) {
        event.currentTarget.classList.add('active');
    }
}

// 2. Funcția Principală de Încărcare
function loadContent(pageName) {
    // Mapping pentru compatibilitate (dacă apelăm cu loadContent în loc de switchTab)
    // Acestea sunt paginile care sunt DEJA în HTML
    const staticPages = ['edit-profile', 'language', 'currency', 'time_management', 'accessibility'];
    
    if (staticPages.includes(pageName)) {
        switchTab(null, pageName);
        return; // Nu facem fetch, doar schimbăm tab-ul
    }

    // Pentru restul (care trebuie încărcate dinamic)
    loadDynamicContent(pageName);
}

function loadDynamicContent(sectionName) {
    
    // Caz special pentru Daily Limit: se încarcă într-un container dedicat sau peste time_management
    // Dar în HTML-ul actual avem un div id="daily_limit", deci îl folosim pe acela.
    let containerId = sectionName;
    
    const container = document.getElementById(containerId);
    if (!container) return;

    // Încărcăm doar dacă e gol
    if (container.innerHTML.trim() === "") {

        let htmlPath = '';
        let scriptPath = '';
        let stylePath = ''; 

        // --- DEFINIRE CĂI ---

        if (sectionName === 'daily_limit') {
            htmlPath = '../daily_limit/daily_limit.html';
            scriptPath = '../daily_limit/daily_limit.script.js';
            stylePath = '../daily_limit/daily_limit.style.css';
        }
        else if (sectionName === 'advanced_settings') {
            htmlPath = '../advanced_settings/advanced_settings.html';
            scriptPath = '../advanced_settings/advanced_settings.script.js';
            stylePath = '../advanced_settings/advanced_settings.style.css';
        } 
        else if (sectionName === 'notifications') {
            htmlPath = '../notifications/notifications.html';
            scriptPath = '../notifications/notifications.script.js';
            stylePath = '../notifications/notifications.style.css';
        }
        else if (sectionName === 'preferred_emotions') {
            htmlPath = '../preferred_emotions/preferred_emotions.html';
            scriptPath = '../preferred_emotions/preferred_emotions.script.js';
            stylePath = '../preferred_emotions/preferred_emotions.style.css';
        }
        else if (sectionName === 'country_region') {
            htmlPath = '../country_region/country_region.html';
            scriptPath = '../country_region/country_region.script.js';
            stylePath = '../country_region/country_region.style.css';
        }
        else if (sectionName === 'explicit_content') {
            htmlPath = '../explicit_content/explicit_content.html';
            scriptPath = '../explicit_content/explicit_content.script.js';
            stylePath = '../explicit_content/explicit_content.style.css';
        }
        else if (sectionName === 'active_status') {
            htmlPath = '../active_status/active_status.html';
            scriptPath = '../active_status/active_status.script.js';
            stylePath = '../active_status/active_status.style.css';
        }
        else if (sectionName === 'avatar') {
            htmlPath = '../avatar/avatar.html';
            scriptPath = '../avatar/avatar.script.js';
            stylePath = '../avatar/avatar.style.css';
        }
        else if (sectionName === 'saved_content') {
            htmlPath = '../saved_content/saved_content.html';
            scriptPath = '../saved_content/saved_content.script.js';
            stylePath = '../saved_content/saved_content.style.css';
        }
        else if (sectionName === 'account_security') {
            htmlPath = '../account_security/account_security.html';
            scriptPath = '../account_security/account_security.script.js';
            stylePath = '../account_security/account_security.style.css';
        }
        else if (sectionName === 'privacy_policy') {
            htmlPath = '../privacy_policy/privacy_policy.html';
            scriptPath = '../privacy_policy/privacy_policy.script.js';
            stylePath = '../privacy_policy/privacy_policy.style.css';
        }
        else if (sectionName === 'terms_conditions') {
            htmlPath = '../terms_conditions/terms_conditions.html';
            scriptPath = '../terms_conditions/terms_conditions.script.js';
            stylePath = '../terms_conditions/terms_conditions.style.css';
        }
        else if (sectionName === 'app_permissions') {
            htmlPath = '../app_permissions/app_permissions.html';
            scriptPath = '../app_permissions/app_permissions.script.js';
            stylePath = '../app_permissions/app_permissions.style.css';
        }
        else if (sectionName === 'safety_center') {
            htmlPath = '../safety_center/safety_center.html';
            scriptPath = '../safety_center/safety_center.script.js';
            stylePath = '../safety_center/safety_center.style.css';
        }
        else if (sectionName === 'blocked_users') {
            htmlPath = '../blocked_users/blocked_users.html';
            scriptPath = '../blocked_users/blocked_users.script.js';
            stylePath = '../blocked_users/blocked_users.style.css';
        }
        else if (sectionName === 'download_data') {
            htmlPath = '../download_data/download_data.html';
            scriptPath = '../download_data/download_data.script.js';
            stylePath = '../download_data/download_data.style.css';
        }
        else if (sectionName === 'about_app') {
            htmlPath = '../about_app/about_app.html';
            scriptPath = '../about_app/about_app.script.js';
            stylePath = '../about_app/about_app.style.css';
        }
        else if (sectionName === 'share_app') {
            htmlPath = '../share_app/share_app.html';
            scriptPath = '../share_app/share_app.script.js';
            stylePath = '../share_app/share_app.style.css';
        }
        else if (sectionName === 'app_updates') {
            htmlPath = '../app_updates/app_updates.html';
            scriptPath = '../app_updates/app_updates.script.js';
            stylePath = '../app_updates/app_updates.style.css';
        }
        else if (sectionName === 'report_issue') {
            htmlPath = '../report_issue/report_issue.html';
            scriptPath = '../report_issue/report_issue.script.js';
            stylePath = '../report_issue/report_issue.style.css';
        }
        else if (sectionName === 'help') {
            htmlPath = '../help/help.html';
            scriptPath = '../help/help.script.js';
            stylePath = '../help/help.style.css';
        }
        else if (sectionName === 'faq') {
            htmlPath = '../faq/faq.html';
            scriptPath = '../faq/faq.script.js';
            stylePath = '../faq/faq.style.css';
        }
        else if (sectionName === 'activity_log') {
            htmlPath = '../activity_log/activity_log.html';
            scriptPath = '../activity_log/activity_log.script.js';
            stylePath = '../activity_log/activity_log.style.css';
        }
        else if (sectionName === 'add_account') {
            htmlPath = '../add_account/add_account.html';
            scriptPath = '../add_account/add_account.script.js';
            stylePath = '../add_account/add_account.style.css';
        }
        else if (sectionName === 'sign_out') {
            htmlPath = '../sign_out/sign_out.html';
            scriptPath = '../sign_out/sign_out.script.js';
            stylePath = '../sign_out/sign_out.style.css';
        }
        else if (sectionName === 'delete_account') {
            htmlPath = '../delete_account/delete_account.html';
            scriptPath = '../delete_account/delete_account.script.js';
            stylePath = '../delete_account/delete_account.style.css';
        }

        // --- EXECUTAREA (FETCH) DOAR DACA AVEM CALE ---
        if (htmlPath !== '') {
            // Mai întâi afișăm tabul (ca să se vadă loading-ul sau tranziția)
            switchTab(null, sectionName);

            console.log("Încarc secțiunea: " + sectionName);
            
            fetch(htmlPath)
                .then(response => {
                    if (!response.ok) throw new Error("Fișier HTML lipsă");
                    return response.text();
                })
                .then(htmlData => {
                    container.innerHTML = htmlData;

                    if (stylePath !== '') {
                        const link = document.createElement('link');
                        link.rel = 'stylesheet';
                        link.href = stylePath;
                        document.head.appendChild(link);
                    }

                    if (scriptPath !== '') {
                        const script = document.createElement('script');
                        script.src = scriptPath;
                        document.body.appendChild(script);
                    }
                })
                .catch(error => {
                    console.error(error);
                    container.innerHTML = "<p style='color:red'>Eroare la încărcarea modulului: " + sectionName + "</p>";
                });
        } else {
            // Dacă nu avem cale (e.g. Language, Currency care sunt deja în HTML), doar schimbăm tab-ul
            switchTab(null, sectionName);
        }
    } else {
        // Dacă are deja conținut, doar schimbăm tab-ul
        switchTab(null, sectionName);
    }
}

// Inițializare
document.addEventListener('DOMContentLoaded', () => {
    switchTab(null, 'edit-profile'); 
});