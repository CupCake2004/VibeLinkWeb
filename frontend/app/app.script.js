import { auth } from '../login/firebase-config.js';
import '../time_management/time_tracker.script.js';
import { signOut, deleteUser, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";
import { getDatabase, ref, remove } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-database.js";

console.log("App Logic Loaded & Ready");

const isLocalhost = window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost';
const BASE_PATH = isLocalhost ? '/frontend' : '';

window.settingsPaths = {
    'time_management': {
        html: `${BASE_PATH}/time_management/time_management.html`,
        script: `${BASE_PATH}/time_management/time_management.script.js`,
        initializer: 'initTimeManagement'
    },
    'daily_limit': {
        html: `${BASE_PATH}/daily_limit/daily_limit.html`,
        script: `${BASE_PATH}/daily_limit/daily_limit.script.js`,
        initializer: 'initDailyLimit'
    },
    'activity_log': {
        html: `${BASE_PATH}/activity_log/activity_log.html`,
        script: `${BASE_PATH}/activity_log/activity_log.script.js`,
        initializer: 'initActivityLog'
    },
    'saved_content': {
        html: `${BASE_PATH}/saved_content/saved_content.html`,
        script: `${BASE_PATH}/saved_content/saved_content.script.js`,
        initializer: 'initSavedContent'
    }
};

window.switchTab = function(event, tabId) {
    const allTabs = document.querySelectorAll('.tab-content');
    if (allTabs.length === 0) return;

    allTabs.forEach(tab => {
        tab.style.display = 'none';
        tab.classList.remove('active');
    });

    document.querySelectorAll('.settings-nav-item').forEach(item => item.classList.remove('active'));
    
    if (event && event.currentTarget) {
        event.currentTarget.classList.add('active');
    } else {
        const activeLink = Array.from(document.querySelectorAll('.settings-nav-item')).find(item => {
            const onclick = item.getAttribute('onclick') || '';
            return onclick.includes(`'${tabId}'`) || onclick.includes(`"${tabId}"`);
        });
        if (activeLink) activeLink.classList.add('active');
    }

    const targetTab = document.getElementById(tabId);
    if (targetTab) {
        targetTab.style.display = 'block';
        targetTab.classList.add('active');
        if (window.loadSettingsModule) window.loadSettingsModule(tabId);
    }
};

window.loadSettingsModule = function(moduleName) {
    const config = window.settingsPaths[moduleName];
    if (!config) return;

    const container = document.getElementById(moduleName);
    if (!container) return;

    const initializeModule = () => {
        const initializer =
            window[config.initializer];

        if (
            typeof initializer ===
            'function'
        ) {
            initializer();
        }
    };

    if (container.innerHTML.trim() !== "") {
        initializeModule();
        return;
    }

    fetch(config.html)
        .then(res => {
            if (!res.ok) {
                throw new Error(
                    `Missing settings file: ${config.html}`
                );
            }

            return res.text();
        })
        .then(html => {
            container.innerHTML = html;
            
            if (window.LanguageProvider && typeof window.LanguageProvider.translatePage === 'function') {
                window.LanguageProvider.translatePage();
            }

            if (
                config.script &&
                !document.querySelector(
                    `script[src="${config.script}"]`
                )
            ) {
                const script =
                    document.createElement(
                        'script'
                    );

                script.src =
                    config.script;

                script.type =
                    'module';

                script.onload =
                    initializeModule;

                script.onerror =
                    () => {
                        console.error(
                            `Settings script failed to load: ${config.script}`
                        );
                    };

                document.body.appendChild(
                    script
                );

                return;
            }

            initializeModule();
        })
        .catch(error => {
            console.error(
                'Settings module load failed:',
                error
            );
        });
};

document.addEventListener('DOMContentLoaded', () => {

    const rawProverbs = [
        { key: "prov_1", text: "Energia pe care o emiți este cartea ta de vizită." },
        { key: "prov_2", text: "Oamenii uită ce le-ai spus, dar nu uită cum i-ai făcut să se simtă." },
        { key: "prov_3", text: "Cuvintele pot minți, dar vibrația unui om spune mereu adevărul." }
    ];

    const proverbContainer = document.querySelector('.proverb-marquee-container');
    if (proverbContainer) {
        proverbContainer.innerHTML = ''; 
        proverbContainer.style.position = 'relative';
        proverbContainer.style.height = '100%';
        proverbContainer.style.display = 'flex';
        proverbContainer.style.alignItems = 'center';

        function spawnProverb() {
            const p = rawProverbs[Math.floor(Math.random() * rawProverbs.length)];
            let textToShow = p.text;
            if (window.LanguageProvider) textToShow = window.LanguageProvider.getText(p.key);

            const el = document.createElement('div');
            el.className = 'proverb-text';
            el.textContent = `✨ ${textToShow} ✨`;
            el.style.position = 'absolute'; el.style.whiteSpace = 'nowrap'; el.style.left = '100%';
            el.style.transition = 'left 35s linear'; 
            
            proverbContainer.appendChild(el);
            setTimeout(() => { el.style.left = '-100%'; }, 50);
            setTimeout(() => {
                if(el.parentNode) el.remove();
                const nextWait = Math.floor(Math.random() * (60000 - 20000 + 1)) + 20000;
                setTimeout(spawnProverb, nextWait);
            }, 35000);
        }
        setTimeout(spawnProverb, 1500);
    }

    const overlayContainer = document.getElementById('overlay-container');
    const overlayContent = document.getElementById('dynamic-overlay-content');
    const moreBtn = document.getElementById('more-menu-btn');
    const dropdown = document.getElementById('more-dropdown');
    const navButtons = document.querySelectorAll('.nav-action');
    const views = document.querySelectorAll('.view-section');

    if (moreBtn && dropdown) {
        moreBtn.addEventListener('click', (e) => { e.stopPropagation(); dropdown.classList.toggle('show'); });
        document.addEventListener('click', (e) => { 
            if (!moreBtn.contains(e.target) && !dropdown.contains(e.target)) dropdown.classList.remove('show'); 
        });
    }

    const dropdownPaths = {
        'feed': { html: `${BASE_PATH}/app_feed/app_feed.html`, css: `${BASE_PATH}/app_feed/app_feed.style.css`, js: `${BASE_PATH}/app_feed/app_feed.script.js` },
        'notif': { html: `${BASE_PATH}/app_notifications/app_notifications.html`, css: `${BASE_PATH}/app_notifications/app_notifications.style.css`, js: `${BASE_PATH}/app_notifications/app_notifications.script.js` },
        'profile': { html: `${BASE_PATH}/app_profile/app_profile.html`, css: `${BASE_PATH}/app_profile/app_profile.style.css`, js: `${BASE_PATH}/app_profile/app_profile.script.js` }
    };

    function toggleHeaderDropdown(type, containerId) {
        const container = document.getElementById(containerId);
        const allContainers = document.querySelectorAll('.header-dropdown-container');
        
        const isCurrentlyOpen = container.innerHTML.trim() !== "";
        allContainers.forEach(c => c.innerHTML = '');

        if (!isCurrentlyOpen) {
            const config = dropdownPaths[type];
            
            if (!document.querySelector(`link[href="${config.css}"]`)) {
                const link = document.createElement('link');
                link.rel = 'stylesheet';
                link.href = config.css;
                document.head.appendChild(link);
            }

            fetch(config.html)
                .then(res => res.text())
                .then(html => {
                    container.innerHTML = html;
                    
                    if (window.LanguageProvider && typeof window.LanguageProvider.translatePage === 'function') {
                        window.LanguageProvider.translatePage();
                    }
                    
                    if (!document.querySelector(`script[src="${config.js}"]`)) {
                        const script = document.createElement('script');
                        script.src = config.js;
                        script.type = "module";
                        document.body.appendChild(script);
                    } else {
                        if (window[`init_${type}`]) window[`init_${type}`]();
                    }
                })
                .catch(err => console.error(err));
        }
    }

    const btnFeed = document.getElementById('btn-live-feed');
    const btnNotif = document.getElementById('btn-notifications');
    const btnProfile = document.getElementById('btn-profile-menu');

    if (btnFeed) btnFeed.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleHeaderDropdown('feed', 'dropdown-container-feed');
    });

    if (btnNotif) btnNotif.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleHeaderDropdown('notif', 'dropdown-container-notif');
    });

    if (btnProfile) btnProfile.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleHeaderDropdown('profile', 'dropdown-container-profile');
    });

    document.addEventListener('click', (e) => {
        if (!e.target.closest('.header-action-wrapper')) {
            document.querySelectorAll('.header-dropdown-container').forEach(c => c.innerHTML = '');
        }
    });

    const logoutBtn = document.querySelector('.dropdown-item.logout'); 
    const logoutModal = document.getElementById('logout-modal');
    const cancelLogoutBtn = document.getElementById('cancel-logout-btn');
    const confirmLogoutBtn = document.getElementById('confirm-logout-btn');

    if (logoutBtn && logoutModal) {
        logoutBtn.addEventListener('click', (e) => {
            e.stopPropagation(); 
            if(dropdown) dropdown.classList.remove('show');
            logoutModal.style.display = 'flex';
        });
    }

    if (cancelLogoutBtn && logoutModal) {
        cancelLogoutBtn.addEventListener('click', () => { logoutModal.style.display = 'none'; });
    }

    if (logoutModal) {
        logoutModal.addEventListener('click', (e) => {
            if (e.target === logoutModal) logoutModal.style.display = 'none';
        });
    }

    if (confirmLogoutBtn) {
        confirmLogoutBtn.addEventListener('click', async () => {
            const user = auth.currentUser;
            if (user) {
                try {
                    const dbRT = getDatabase();
                    await remove(ref(dbRT, `status/${user.uid}`));
                    if (user.isAnonymous) await deleteUser(user);
                    else await signOut(auth);
                    window.location.href = `${BASE_PATH}/login/index.html`; 
                } catch (error) {
                    console.error("Logout Error:", error);
                    alert("Firebase Error: " + error.message);
                }
            } else {
                window.location.href = `${BASE_PATH}/login/index.html`;
            }
        });
    }

    navButtons.forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const page = btn.dataset.page;
            const type = btn.dataset.type;
            if (!page) return;
            
            if(dropdown) dropdown.classList.remove('show');
            document.querySelectorAll('.header-dropdown-container').forEach(c => c.innerHTML = '');

            if (type === 'overlay') {
                if (page === 'settings') sessionStorage.removeItem('settings_initial_tab');
                openSettingsOverlay(page);
            } else {
                closeSettingsOverlay(); 
                switchPage(page);
                updateActiveSidebar(btn);
            }
        });
    });

    // --- DEEP LINKING PENTRU FEED ---
    if (window.location.hash.startsWith('#feed-post-')) {
        if (btnFeed) {
            setTimeout(() => {
                btnFeed.click();
            }, 500); 
        }
    }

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
            views.forEach(view => {
                view.style.display = 'none';
                view.classList.add('hidden');
            });

            overlayContainer.style.display = 'flex';
            overlayContainer.classList.add('active');
            
            if (overlayContent.getAttribute('data-loaded') === moduleName) {
                if (moduleName === 'settings') {
                    let targetTab = sessionStorage.getItem('settings_initial_tab') || 'time_management';
                    if (typeof window.switchTab === 'function') window.switchTab(null, targetTab);
                }
            } else {
                loadModule(moduleName, overlayContent);
            }
        }
    }

    function closeSettingsOverlay() {
        if(overlayContainer) {
            overlayContainer.classList.remove('active');
            overlayContainer.style.display = 'none'; 
            
            const activeSidebarBtn = document.querySelector('.sidebar-area .nav-item.active');
            if (activeSidebarBtn && activeSidebarBtn.dataset.page) {
                switchPage(activeSidebarBtn.dataset.page);
            } else {
                switchPage('home');
            }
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
        if (container.getAttribute('data-loaded') === name) return;

        const pathBase = `${BASE_PATH}/${name}/${name}`;

        fetch(`${pathBase}.html`)
            .then(res => {
                if(!res.ok) throw new Error(`Missing file: ${pathBase}.html`);
                return res.text();
            })
            .then(html => {
                const cleanHtml = html.replace(/<link\b[^>]*>/gi, '');
                container.innerHTML = cleanHtml;
                container.setAttribute('data-loaded', name);

                if (window.LanguageProvider && typeof window.LanguageProvider.translatePage === 'function') {
                    window.LanguageProvider.translatePage();
                }

                if (name !== 'home' && !document.querySelector(`link[href="${pathBase}.style.css"]`)) {
                    const link = document.createElement('link');
                    link.rel = 'stylesheet'; 
                    link.href = `${pathBase}.style.css`;
                    document.head.appendChild(link);
                }

                if (!document.querySelector(`script[src="${pathBase}.script.js"]`)) {
                    const script = document.createElement('script');
                    script.src = `${pathBase}.script.js`;
                    script.async = true;
                    script.type = "module"; 
                    
                    script.onload = () => {
                        reInitializeModule(name);
                        if (name === 'settings') {
                            let targetTab = sessionStorage.getItem('settings_initial_tab') || 'time_management';
                            if (typeof window.switchTab === 'function') window.switchTab(null, targetTab);
                        }
                    };
                    document.body.appendChild(script);
                } else {
                    reInitializeModule(name);
                    if (name === 'settings') {
                        let targetTab = sessionStorage.getItem('settings_initial_tab') || 'time_management';
                        if (typeof window.switchTab === 'function') window.switchTab(null, targetTab);
                    }
                }
            })
            .catch(err => console.error(err));
    }

    function reInitializeModule(name) {
        if (name === 'home' && typeof window.initHome === 'function') window.initHome();
        if (name === 'profil' && typeof window.initProfileView === 'function') window.initProfileView();
        if (name === 'analytics' && typeof window.initCharts === 'function') window.initCharts();
        if (name === 'vibe_journal' && typeof window.initVibeJournal === 'function') window.initVibeJournal();
        if (name === 'achievements' && typeof window.initAchievements === 'function') window.initAchievements();
        if (name === 'accessibility' && typeof window.initAccessibility === 'function') window.initAccessibility();
        if (name === 'activity_log' && typeof window.initActivityLog === 'function') window.initActivityLog();
        if (name === 'saved_content' && typeof window.initSavedContent === 'function') window.initSavedContent();
    }
});