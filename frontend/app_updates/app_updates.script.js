// app_updates.script.js

window.initAppUpdates = function(containerId) {
    // 1. Găsim containerul principal
    const container = document.getElementById(containerId);
    if (!container) return;

    // 2. Găsim DOAR zona de jos (Timeline)
    // Scriptul NU SE ATINGE de Header (.header-container)
    const timelineContainer = container.querySelector('.timeline-container');
    
    // Dacă nu găsim zona de timeline, ne oprim. Nu stricăm nimic altceva.
    if (!timelineContainer) return;

    // 3. Datele pentru timeline (Lista de versiuni)
    const updatesData = [
        {
            version: "1.0.0 Beta",
            dateKey: "update_date_launch",
            titleKey: "update_title_launch",
            changes: [
                { icon: "fas fa-flag", textKey: "update_msg_welcome" },
                { icon: "fas fa-code-branch", textKey: "update_msg_beta" }
            ]
        }
    ];

    // 4. Injectăm HTML DOAR în timeline-container
    timelineContainer.innerHTML = updatesData.map(update => `
        <div class="update-card">
            <div class="update-header">
                <span class="version-badge">${update.version}</span>
                <span class="update-date" data-i18n="${update.dateKey}">...</span>
            </div>
            <div class="update-content">
                <h3 data-i18n="${update.titleKey}">...</h3>
                <ul class="update-list">
                    ${update.changes.map(item => `
                        <li>
                            <i class="${item.icon}"></i>
                            <span data-i18n="${item.textKey}">...</span>
                        </li>
                    `).join('')}
                </ul>
            </div>
        </div>
    `).join('');

    // 5. Facem containerul vizibil
    container.style.display = 'block';

    // 6. Activăm traducerile (dacă există sistemul)
    if (typeof LanguageProvider !== 'undefined') {
        LanguageProvider.translatePage();
    }
};