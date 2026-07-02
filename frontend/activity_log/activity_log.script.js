window.initActivityLog = async function() {
    const navItems = document.querySelectorAll('.al-nav-item');
    const sections = document.querySelectorAll('.al-section');
    const filterBtns = document.querySelectorAll('.al-filter-btn');

    navItems.forEach(item => {
        item.addEventListener('click', () => {
            navItems.forEach(nav => nav.classList.remove('active'));
            sections.forEach(sec => sec.classList.remove('active'));

            item.classList.add('active');
            const target = item.dataset.target;
            const targetSection = document.getElementById(`sec-${target}`);
            if (targetSection) {
                targetSection.classList.add('active');
            }
        });
    });

    filterBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            filterBtns.forEach(f => f.classList.remove('active'));
            btn.classList.add('active');
            
            const filterType = btn.dataset.filter;
            window.renderConversations(filterType);
        });
    });

    window.renderConversations('all');

    try {
        const firebaseModule = await import('../login/firebase-config.js');
        const auth = firebaseModule.auth;

        auth.onAuthStateChanged((user) => {
            if (user) {
                window.renderAccountHistory(user);
                window.renderSecurityLogs(user);
            } else {
                window.renderAccountHistory(null);
                window.renderSecurityLogs(null);
            }
        });
    } catch (e) {
        console.error(e);
        window.renderAccountHistory(null);
        window.renderSecurityLogs(null);
    }
};

window.logActivity = function(category, iconClass, textKey, metaTextKey, metaStrongText, targetModule = null) {
    try {
        const logs = JSON.parse(localStorage.getItem('vibelink_logs')) || [];
        logs.unshift({
            id: Date.now(),
            category: category,
            iconClass: iconClass,
            textKey: textKey,
            metaTextKey: metaTextKey,
            metaStrongText: metaStrongText,
            targetModule: targetModule,
            timestamp: new Date().toISOString()
        });
        localStorage.setItem('vibelink_logs', JSON.stringify(logs));
        
        if (typeof window.renderAccountHistory === 'function') {
            const authModule = window.auth || null;
            window.renderAccountHistory(authModule ? authModule.currentUser : null);
        }
    } catch (e) {
        console.error(e);
    }
};

window.renderConversations = function(filter) {
    const container = document.getElementById('timeline-conversations');
    if (!container) return;

    if (filter === 'saved') {
        container.innerHTML = `
            <div class="al-empty-card">
                <i class="fa-solid fa-bookmark"></i>
                <h4 data-i18n="al_no_saved_conv"></h4>
                <p data-i18n="al_no_saved_desc"></p>
            </div>
        `;
    } else {
        container.innerHTML = `
            <div class="al-empty-card">
                <i class="fa-solid fa-message"></i>
                <h4 data-i18n="al_no_conv"></h4>
                <p data-i18n="al_no_conv_all_desc"></p>
            </div>
        `;
    }

    if (window.LanguageProvider) window.LanguageProvider.translatePage();
};

window.renderAccountHistory = function(user) {
    const container = document.getElementById('timeline-account');
    if (!container) return;

    let creationText = "";
    if (user && user.metadata && user.metadata.creationTime) {
        const date = new Date(user.metadata.creationTime);
        creationText = date.toLocaleDateString('ro-RO', { day: 'numeric', month: 'long', year: 'numeric' });
    }

    let htmlContent = '';

    try {
        const logs = JSON.parse(localStorage.getItem('vibelink_logs')) || [];
        const accountLogs = logs.filter(l => l.category === 'account');

        if (accountLogs.length > 0) {
            htmlContent += `<div class="al-group-title" data-i18n="al_recent"></div>`;
            accountLogs.forEach(log => {
                const moduleTarget = log.targetModule || 'edit_profile';
                const clickAttr = `onclick="window.switchTab(event, '${moduleTarget}')"`;
                const clickClass = 'clickable';
                
                htmlContent += `
                    <div class="al-log-card ${clickClass}" ${clickAttr}>
                        <div class="al-log-left">
                            <div class="al-log-icon"><i class="fa-solid ${log.iconClass}"></i></div>
                            <div class="al-log-details">
                                <span class="al-log-text" data-i18n="${log.textKey}"></span>
                                <span class="al-log-meta"><span data-i18n="${log.metaTextKey}"></span> <strong>${log.metaStrongText}</strong>.</span>
                            </div>
                        </div>
                        <i class="fa-solid fa-chevron-right al-chevron"></i>
                    </div>
                `;
            });
        }
    } catch (e) {
        console.error(e);
    }

    htmlContent += `
        <div class="al-group-title" data-i18n="al_earlier"></div>

        <div class="al-log-card">
            <div class="al-log-left">
                <div class="al-log-icon"><i class="fa-solid fa-user-plus"></i></div>
                <div class="al-log-details">
                    <span class="al-log-text" data-i18n="al_acc_created"></span>
                    <span class="al-log-meta"><span data-i18n="al_acc_created_desc"></span> <strong>${creationText}</strong>.</span>
                </div>
            </div>
        </div>
    `;
    
    container.innerHTML = htmlContent;
    if (window.LanguageProvider) window.LanguageProvider.translatePage();
};

window.renderSecurityLogs = async function(user) {
    const container = document.getElementById('timeline-security');
    if (!container) return;

    let lastSignIn = "Acum";
    if (user && user.metadata && user.metadata.lastSignInTime) {
        const d = new Date(user.metadata.lastSignInTime);
        lastSignIn = d.toLocaleDateString('ro-RO') + " " + d.toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit' });
    }

    const ua = navigator.userAgent;
    let browser = "Browser";
    let os = "Device";

    if (ua.includes("Chrome")) browser = "Chrome";
    else if (ua.includes("Safari") && !ua.includes("Chrome")) browser = "Safari";
    else if (ua.includes("Firefox")) browser = "Firefox";
    else if (ua.includes("Edg")) browser = "Edge";

    if (ua.includes("Windows")) os = "Windows";
    else if (ua.includes("Mac")) os = "MacOS";
    else if (ua.includes("iPhone")) os = "iPhone";
    else if (ua.includes("Android")) os = "Android";

    let iconClass = "fa-desktop";
    if (os === "Windows") iconClass = "fa-windows fa-brands";
    if (os === "MacOS" || os === "iPhone") iconClass = "fa-apple fa-brands";
    if (os === "Android") iconClass = "fa-android fa-brands";

    let locationData = "Unknown Location";
    try {
        const response = await fetch('https://get.geojs.io/v1/ip/geo.json');
        if (response.ok) {
            const data = await response.json();
            locationData = `${data.city}, ${data.country}`;
        }
    } catch (err) {
        console.error(err);
    }

    let htmlContent = `
        <div class="al-group-title" data-i18n="al_active_sessions"></div>
        
        <div class="al-log-card">
            <div class="al-log-left">
                <div class="al-log-icon"><i class="fa-solid ${iconClass}"></i></div>
                <div class="al-log-details">
                    <span class="al-log-text"><span data-i18n="al_connected_from"></span> ${os} (${browser})</span>
                    <span class="al-log-meta">${lastSignIn} | ${locationData} | <span data-i18n="al_current_device"></span></span>
                </div>
            </div>
        </div>
    `;

    try {
        const logs = JSON.parse(localStorage.getItem('vibelink_logs')) || [];
        const securityLogs = logs.filter(l => l.category === 'security');

        if (securityLogs.length > 0) {
            htmlContent += `<div class="al-group-title" data-i18n="al_earlier"></div>`;
            securityLogs.forEach(log => {
                const moduleTarget = log.targetModule || 'edit_profile';
                const clickAttr = `onclick="window.switchTab(event, '${moduleTarget}')"`;
                const clickClass = 'clickable';

                htmlContent += `
                    <div class="al-log-card ${clickClass}" ${clickAttr}>
                        <div class="al-log-left">
                            <div class="al-log-icon"><i class="fa-solid ${log.iconClass}"></i></div>
                            <div class="al-log-details">
                                <span class="al-log-text" data-i18n="${log.textKey}"></span>
                                <span class="al-log-meta"><span data-i18n="${log.metaTextKey}"></span> <strong>${log.metaStrongText}</strong>.</span>
                            </div>
                        </div>
                        <i class="fa-solid fa-chevron-right al-chevron"></i>
                    </div>
                `;
            });
        }
    } catch (e) {
        console.error(e);
    }

    container.innerHTML = htmlContent;
    if (window.LanguageProvider) window.LanguageProvider.translatePage();
};

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
        if (typeof window.initActivityLog === 'function') window.initActivityLog();
    });
} else {
    if (typeof window.initActivityLog === 'function') window.initActivityLog();
}