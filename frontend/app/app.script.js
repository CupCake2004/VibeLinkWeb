/* frontend/app/app.script.js */
console.log("App Logic Loaded & Ready 🚀");

// Configurare pentru modulele care nu sunt standard (ex: setările)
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
    const allTabs = document.querySelectorAll('.tab-content');
    if (allTabs.length === 0) return; 
    
    allTabs.forEach(tab => tab.style.display = 'none');
    document.querySelectorAll('.settings-nav-item').forEach(item => item.classList.remove('active'));
    
    if (event && event.currentTarget) event.currentTarget.classList.add('active');

    const targetTab = document.getElementById(tabId);
    if (targetTab) {
        targetTab.style.display = 'block';
        if (window.loadSettingsModule) window.loadSettingsModule(tabId);
    }
};

window.loadSettingsModule = function(moduleName) {
    const config = window.settingsPaths[moduleName];
    if (!config) return; 

    const container = document.getElementById(moduleName);
    if (!container || container.innerHTML.trim() !== "") return;

    fetch(config.html)
        .then(res => res.text())
        .then(html => {
            container.innerHTML = html;
            if(config.style && !document.querySelector(`link[href="${config.style}"]`)) {
                const link = document.createElement('link');
                link.rel = 'stylesheet'; link.href = config.style;
                document.head.appendChild(link);
            }
            if(config.script && !document.querySelector(`script[src="${config.script}"]`)) {
                 const script = document.createElement('script');
                 script.src = config.script;
                 script.type = "module"; // IMPORTANT PENTRU FIREBASE
                 document.body.appendChild(script);
            }
        });
};

document.addEventListener('DOMContentLoaded', () => {
    const overlayContainer = document.getElementById('overlay-container');
    const overlayContent = document.getElementById('dynamic-overlay-content');
    const moreBtn = document.getElementById('more-menu-btn');
    const dropdown = document.getElementById('more-dropdown');
    const navButtons = document.querySelectorAll('.nav-action');
    const views = document.querySelectorAll('.view-section');

    // Meniu
    if (moreBtn && dropdown) {
        moreBtn.addEventListener('click', (e) => { e.stopPropagation(); dropdown.classList.toggle('show'); });
        document.addEventListener('click', (e) => { 
            if (!moreBtn.contains(e.target) && !dropdown.contains(e.target)) dropdown.classList.remove('show'); 
        });
    }

    // Navigare
    navButtons.forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const page = btn.dataset.page;
            const type = btn.dataset.type;
            if (!page) return;
            
            if(dropdown) dropdown.classList.remove('show');

            if (type === 'overlay') {
                openSettingsOverlay(page);
            } else {
                closeSettingsOverlay(); 
                switchPage(page);
                updateActiveSidebar(btn);
            }
        });
    });

    // PORNIM CU HOME
    switchPage('home');

    function switchPage(pageId) {
        views.forEach(view => {
            view.style.display = 'none';
            view.classList.add('hidden');
        });
        
        const target = document.getElementById(`${pageId}-view`);
        if (target) {
            target.style.display = 'block'; 
            target.classList.remove('hidden');
            // AICI E CHEIA: Încărcăm modulul dinamic
            loadModule(pageId, target);
        }
    }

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
        if (clickedBtn.classList.contains('nav-item')) clickedBtn.classList.add('active');
        else {
            const page = clickedBtn.dataset.page;
            const sideBtn = document.querySelector(`.sidebar-area .nav-item[data-page="${page}"]`);
            if (sideBtn) sideBtn.classList.add('active');
        }
    }

    // --- ENGINE-UL DE ÎNCĂRCARE ---
    function loadModule(name, container) {
        // Dacă e deja încărcat, doar re-inițializăm
        if (container.getAttribute('data-loaded') === name) {
            reInitializeModule(name);
            return;
        }

        console.log(`Se încarcă modulul: ${name}`);
        // ATENȚIE: Aici sistemul tău caută folder/folder.html și folder/folder.script.js
        const pathBase = `../${name}/${name}`;

        fetch(`${pathBase}.html`)
            .then(res => {
                if(!res.ok) throw new Error(`Fișier lipsă: ${pathBase}.html`);
                return res.text();
            })
            .then(html => {
                container.innerHTML = html;
                container.setAttribute('data-loaded', name);

                // CSS
                if (!document.querySelector(`link[href="${pathBase}.style.css"]`)) {
                    const link = document.createElement('link');
                    link.rel = 'stylesheet'; link.href = `${pathBase}.style.css`;
                    document.head.appendChild(link);
                }

                // JS - Îl injectăm DOAR dacă nu există
                // ATENȚIE: Numele fișierului trebuie să fie home.script.js (cu punct), nu home_script.js
                if (!document.querySelector(`script[src="${pathBase}.script.js"]`)) {
                    const script = document.createElement('script');
                    script.src = `${pathBase}.script.js`;
                    script.async = true;
                    script.type = "module"; // Esențial pentru importurile Firebase
                    
                    script.onload = () => {
                        console.log(`✅ Script încărcat pentru: ${name}`);
                        reInitializeModule(name);
                    };
                    document.body.appendChild(script);
                } else {
                    reInitializeModule(name);
                }
            })
            .catch(err => console.error(err));
    }

    // --- RE-INIȚIALIZARE ---
    function reInitializeModule(name) {
        console.log(`🔄 Re-inițializare logică pentru: ${name}`);
        
        // AICI ERA PROBLEMA: App așteaptă window.initHome, dar scriptul vechi nu-l oferea
        if (name === 'home' && typeof window.initHome === 'function') {
            window.initHome();
        }
        
        if (name === 'profil' && typeof window.initProfileView === 'function') {
            window.initProfileView();
        }
        
        if (name === 'analytics' && typeof window.initCharts === 'function') {
             window.initCharts();
        }
    }
});