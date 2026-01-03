/* frontend/app/app.script.js */
console.log("App Logic Loaded & Ready 🚀");

// ============================================================
// 1. SOLUȚIA NUCLEARĂ: FUNCȚII GLOBALE DE NAVIGARE ÎN SETĂRI
// ============================================================

window.settingsPaths = {
    'time_management': { 
        html: '../time_management/time_management.html', 
        script: '../time_management/time_management.script.js', 
        style: '../time_management/time_management.style.css'
    },
    'daily_limit': { 
        html: '../daily_limit/daily_limit.html', 
        script: '../daily_limit/daily_limit.script.js', 
        style: '../daily_limit/daily_limit.style.css'
    }
};

window.switchTab = function(event, tabId) {
    console.log(`🔘 GLOBAL switchTab: Încerc să deschid '${tabId}'`);

    const allTabs = document.querySelectorAll('.tab-content');
    if (allTabs.length === 0) return; 
    
    allTabs.forEach(tab => tab.style.display = 'none');

    const navItems = document.querySelectorAll('.settings-nav-item');
    navItems.forEach(item => item.classList.remove('active'));
    
    if (event && event.currentTarget) {
        event.currentTarget.classList.add('active');
    }

    const targetTab = document.getElementById(tabId);
    if (targetTab) {
        targetTab.style.display = 'block';
        
        if (window.loadSettingsModule) {
            window.loadSettingsModule(tabId);
        }
    } else {
        console.error(`❌ EROARE CRITICĂ: Nu există <div id="${tabId}"> în HTML!`);
    }
};

window.loadSettingsModule = function(moduleName) {
    const config = window.settingsPaths[moduleName];
    if (!config) return; 

    const container = document.getElementById(moduleName);
    if (!container) return;

    if (container.innerHTML.trim() === "") {
        console.log(`📥 Descarc modulul setări: ${moduleName}`);
        
        fetch(config.html)
            .then(res => {
                if(!res.ok) throw new Error(`HTTP ${res.status}`);
                return res.text();
            })
            .then(html => {
                container.innerHTML = html;
                
                if(config.style && !document.querySelector(`link[href="${config.style}"]`)) {
                    const link = document.createElement('link');
                    link.rel = 'stylesheet';
                    link.href = config.style;
                    document.head.appendChild(link);
                }
                
                if(config.script && !document.querySelector(`script[src="${config.script}"]`)) {
                     const script = document.createElement('script');
                     script.src = config.script;
                     document.body.appendChild(script);
                }
            })
            .catch(err => console.error(`🚨 Eroare încărcare ${moduleName}:`, err));
    }
};


// ============================================================
// 2. LOGICA PRINCIPALĂ A APLICAȚIEI (DOM READY)
// ============================================================

document.addEventListener('DOMContentLoaded', () => {

    const overlayContainer = document.getElementById('overlay-container');
    const overlayContent = document.getElementById('dynamic-overlay-content');
    const moreBtn = document.getElementById('more-menu-btn');
    const dropdown = document.getElementById('more-dropdown');
    const navButtons = document.querySelectorAll('.nav-action');
    const views = document.querySelectorAll('.view-section');

    if (typeof ThemeProvider !== 'undefined') ThemeProvider.init(); 
    else console.warn("ThemeProvider lipsă.");

    if (typeof LanguageProvider !== 'undefined') LanguageProvider.init();
    else console.warn("LanguageProvider lipsă.");

    // --- SETUP MENU & DROPDOWN ---
    if (moreBtn && dropdown) {
        moreBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            dropdown.classList.toggle('show');
        });

        document.addEventListener('click', (e) => {
            if (!moreBtn.contains(e.target) && !dropdown.contains(e.target)) {
                dropdown.classList.remove('show');
            }
        });
    }

    const logoutBtn = document.querySelector('.dropdown-item.logout');
    if (logoutBtn) {
        logoutBtn.addEventListener('click', () => {
            if(dropdown) dropdown.classList.remove('show');
            const modal = document.getElementById('logout-modal');
            if(modal) {
                modal.style.display = 'flex';
                setTimeout(() => modal.classList.add('show'), 10);
            }
        });
    }

    // --- NAVIGARE ---
    navButtons.forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            
            const page = btn.dataset.page;
            const type = btn.dataset.type;

            console.log(`Click pe: ${page} (Tip: ${type})`);

            if (!page) return;
            if(dropdown) dropdown.classList.remove('show');

            if (type === 'overlay') {
                openSettingsOverlay(page);
                updateActiveSidebar(null); 
            } else {
                closeSettingsOverlay(); 
                switchPage(page);
                updateActiveSidebar(btn);
            }
        });
    });

    switchPage('home');

    // Funcția de schimbare pagină
    function switchPage(pageId) {
        views.forEach(view => {
            view.style.display = 'none';
            view.classList.add('hidden');
        });
        
        const target = document.getElementById(`${pageId}-view`);
        if (target) {
            target.style.display = 'block'; 
            target.classList.remove('hidden');
            loadModule(pageId, target);
        } else {
            console.error(`Nu am găsit view-ul cu ID: ${pageId}-view`);
        }
    }
    window.switchPage = switchPage;


    function openSettingsOverlay(moduleName) {
        if(overlayContainer) {
            overlayContainer.style.display = 'flex';
            setTimeout(() => overlayContainer.classList.add('active'), 10);
            loadModule(moduleName, overlayContent);
        }
    }

    function closeSettingsOverlay() {
        if(overlayContainer) {
            overlayContainer.classList.remove('active');
            overlayContainer.style.display = 'none'; 
        }
    }

    function updateActiveSidebar(clickedBtn) {
        document.querySelectorAll('.sidebar-area .nav-item').forEach(b => b.classList.remove('active'));
        if (!clickedBtn) return;

        if (clickedBtn.classList.contains('nav-item') && clickedBtn.closest('.sidebar-area')) {
            clickedBtn.classList.add('active');
        } else {
            const page = clickedBtn.dataset.page;
            const sideBtn = document.querySelector(`.sidebar-area .nav-item[data-page="${page}"]`);
            if (sideBtn) sideBtn.classList.add('active');
        }
    }

    // --- ENGINE-UL DE ÎNCĂRCARE MODULE (UPDATED) ---
    function loadModule(name, container) {
        // Dacă modulul e deja marcat ca 'loaded', doar re-inițializăm funcțiile specifice
        if (container.getAttribute('data-loaded') === name) {
            reInitializeModule(name);
            return;
        }

        console.log(`Se încarcă modulul: ${name}`);
        const pathBase = `../${name}/${name}`;

        fetch(`${pathBase}.html`)
            .then(res => {
                if(!res.ok) throw new Error(`Fișier lipsă: ${pathBase}.html`);
                return res.text();
            })
            .then(html => {
                container.innerHTML = html;
                container.setAttribute('data-loaded', name);

                // Traduceri
                if (typeof LanguageProvider !== 'undefined') {
                    LanguageProvider.translatePage();
                }

                // CSS
                if (!document.querySelector(`link[href="${pathBase}.style.css"]`)) {
                    const link = document.createElement('link');
                    link.rel = 'stylesheet';
                    link.href = `${pathBase}.style.css`;
                    document.head.appendChild(link);
                }

                // JS (Script Principal)
                if (!document.querySelector(`script[src="${pathBase}.script.js"]`)) {
                    const script = document.createElement('script');
                    script.src = `${pathBase}.script.js`;
                    script.async = true;
                    script.type = "module"; 
                    
                    script.onload = () => {
                        console.log(`✅ Script încărcat pentru: ${name}`);
                        reInitializeModule(name);
                    };
                    
                    document.body.appendChild(script);
                } else {
                    // Dacă scriptul există deja, forțăm re-inițializarea
                    reInitializeModule(name);
                }
            })
            .catch(err => {
                console.error(err);
            });
    }

    // --- FUNCȚIE HELPĂ PENTRU RE-INIȚIALIZARE LOGICĂ ---
    function reInitializeModule(name) {
        console.log(`🔄 Re-inițializare logică pentru: ${name}`);
        
        if (name === 'home' && typeof window.initHome === 'function') {
            window.initHome();
        }
        
        if (name === 'profil' && typeof window.initProfileView === 'function') {
            window.initProfileView();
        }

        // AICI ESTE FIXUL PENTRU ANALYTICS
        if (name === 'analytics') {
            // Verificăm dacă există o funcție de inițializare globală sau dacă trebuie deblocat dashboard-ul
            if (typeof window.unlockDashboard === 'function') {
               // Putem lăsa utilizatorul să apese butonul, 
               // sau dacă e deja deblocat, să re-desenăm graficele.
               // Momentan lăsăm interfața să decidă (butonul "Deblochează").
               console.log("Analytics module ready.");
            }
            // Dacă ai o funcție 'initCharts' expusă global în analytics.script.js, o poți apela aici:
            if (typeof window.initCharts === 'function' && typeof window.unlockDashboard !== 'function') {
                 // Dacă ai scos ecranul de "Lock", pornește direct graficele
                 window.initCharts();
            }
        }
    }
});