import { auth } from '../login/firebase-config.js';
import { signOut, deleteUser } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";
import { getDatabase, ref, remove } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-database.js";

console.log("App Logic Loaded & Ready");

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
        targetTab.style.display = '';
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
                 script.type = "module"; 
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

    const logoutBtn = document.querySelector('.dropdown-item.logout'); 
    const logoutModal = document.getElementById('logout-modal');
    const cancelLogoutBtn = document.getElementById('cancel-logout-btn');
    const confirmLogoutBtn = document.getElementById('confirm-logout-btn'); 

    if (moreBtn && dropdown) {
        moreBtn.addEventListener('click', (e) => { e.stopPropagation(); dropdown.classList.toggle('show'); });
        document.addEventListener('click', (e) => { 
            if (!moreBtn.contains(e.target) && !dropdown.contains(e.target)) dropdown.classList.remove('show'); 
        });
    }

    if (logoutBtn && logoutModal) {
        logoutBtn.addEventListener('click', (e) => {
            e.stopPropagation(); 
            if(dropdown) dropdown.classList.remove('show');
            logoutModal.style.display = 'flex';
        });
    }

    if (cancelLogoutBtn && logoutModal) {
        cancelLogoutBtn.addEventListener('click', () => {
            logoutModal.style.display = 'none';
        });
    }

    if (logoutModal) {
        logoutModal.addEventListener('click', (e) => {
            if (e.target === logoutModal) {
                logoutModal.style.display = 'none';
            }
        });
    }

    if (confirmLogoutBtn) {
        confirmLogoutBtn.addEventListener('click', async () => {
            const user = auth.currentUser;
            if (user) {
                try {
                    const dbRT = getDatabase();
                    await remove(ref(dbRT, `status/${user.uid}`));

                    if (user.isAnonymous) {
                        await deleteUser(user);
                    } else {
                        await signOut(auth);
                    }
                    window.location.href = '../login/index.html'; 
                } catch (error) {
                    console.error("Logout Error:", error);
                    alert("Firebase Error: " + error.message);
                }
            } else {
                window.location.href = '../login/index.html';
            }
        });
    }

    navButtons.forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            
            if (btn.classList.contains('active')) {
                return;
            }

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

    switchPage('home');

    function switchPage(pageId) {
        views.forEach(view => {
            view.style.display = 'none';
            view.classList.add('hidden');
        });
        
        const target = document.getElementById(`${pageId}-view`);
        if (target) {
            target.style.display = '';
            target.classList.remove('hidden');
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

    function loadModule(name, container) {
        if (container.getAttribute('data-loaded') === name) {
            return;
        }

        console.log(`Loading module: ${name}`);
        const pathBase = `../${name}/${name}`;

        fetch(`${pathBase}.html`)
            .then(res => {
                if(!res.ok) throw new Error(`Missing file: ${pathBase}.html`);
                return res.text();
            })
            .then(html => {
                container.innerHTML = html;
                container.setAttribute('data-loaded', name);

                if (!document.querySelector(`link[href="${pathBase}.style.css"]`)) {
                    const link = document.createElement('link');
                    link.rel = 'stylesheet'; link.href = `${pathBase}.style.css`;
                    document.head.appendChild(link);
                }

                if (!document.querySelector(`script[src="${pathBase}.script.js"]`)) {
                    const script = document.createElement('script');
                    script.src = `${pathBase}.script.js`;
                    script.async = true;
                    script.type = "module"; 
                    
                    script.onload = () => {
                        console.log(`Script loaded for: ${name}`);
                        reInitializeModule(name);
                    };
                    document.body.appendChild(script);
                } else {
                    reInitializeModule(name);
                }
            })
            .catch(err => console.error(err));
    }

    function reInitializeModule(name) {
        console.log(`Initializing logic for: ${name}`);
        
        if (name === 'home' && typeof window.initHome === 'function') {
            window.initHome();
        }
        
        if (name === 'profil' && typeof window.initProfileView === 'function') {
            window.initProfileView();
        }
        
        if (name === 'analytics' && typeof window.initCharts === 'function') {
             window.initCharts();
        }

        if (name === 'vibe_journal' && typeof window.initVibeJournal === 'function') {
             window.initVibeJournal();
        }
        
        if (name === 'achievements' && typeof window.initAchievements === 'function') {
             window.initAchievements();
        }
    }
});