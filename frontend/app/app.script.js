import { auth } from '../login/firebase-config.js';
import { signOut, deleteUser } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";
import { getDatabase, ref, remove } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-database.js";

console.log("App Logic Loaded & Ready");

const isLocalhost = window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost';
const BASE_PATH = isLocalhost ? '/frontend' : '';

window.settingsPaths = {
    'time_management': { 
        html: `${BASE_PATH}/time_management/time_management.html`, 
        script: `${BASE_PATH}/time_management/time_management.script.js`
    },
    'daily_limit': { 
        html: `${BASE_PATH}/daily_limit/daily_limit.html`, 
        script: `${BASE_PATH}/daily_limit/daily_limit.script.js`
    },
    'activity_log': {
        html: `${BASE_PATH}/activity_log/activity_log.html`,
        script: `${BASE_PATH}/activity_log/activity_log.script.js`
    },
    'saved_content': {
        html: `${BASE_PATH}/saved_content/saved_content.html`,
        script: `${BASE_PATH}/saved_content/saved_content.script.js`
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
    if (!container || container.innerHTML.trim() !== "") return;

    fetch(config.html)
        .then(res => res.text())
        .then(html => {
            container.innerHTML = html;
            
            if(config.script && !document.querySelector(`script[src="${config.script}"]`)) {
                 const script = document.createElement('script');
                 script.src = config.script;
                 script.type = "module"; 
                 document.body.appendChild(script);
            }
        });
};

document.addEventListener('DOMContentLoaded', () => {

    const rawProverbs = [
        { key: "prov_1", text: "Energia pe care o emiți este cartea ta de vizită." },
        { key: "prov_2", text: "Oamenii uită ce le-ai spus, dar nu uită cum i-ai făcut să se simtă." },
        { key: "prov_3", text: "Cuvintele pot minți, dar vibrația unui om spune mereu adevărul." },
        { key: "prov_4", text: "Lumina atrage lumina, iar întunericul caută companie." },
        { key: "prov_5", text: "Dacă simți că ceva nu este în regulă, de cele mai multe ori ai dreptate." },
        { key: "prov_6", text: "Nu poți avea o viață pozitivă înconjurat de oameni negativi." },
        { key: "prov_7", text: "Liniștea ta interioară este cel mai scump accesoriu." },
        { key: "prov_8", text: "Vibe-urile bune nu se cumpără, se cultivă." },
        { key: "prov_9", text: "Cine îți consumă energia nu merită timpul tău." },
        { key: "prov_10", text: "Fii tipul de magie pe care vrei să o întâlnești în cameră." },
        { key: "prov_11", text: "Furtunile vin în viața ta nu ca să te distrugă, ci ca să-ți curețe calea." },
        { key: "prov_12", text: "Să te îngrijorezi este ca și cum ai plăti o datorie pe care nu o ai." },
        { key: "prov_13", text: "Furia este un acid care face mai mult rău vasului în care stă." },
        { key: "prov_14", text: "Fericirea nu este o destinație, este modul în care călătorești." },
        { key: "prov_15", text: "Rănile de azi sunt hărțile de putere de mâine." },
        { key: "prov_16", text: "Nu poți opri valurile, dar poți învăța să surfezi." },
        { key: "prov_17", text: "Lacrimile curăță ochii pentru o privire mai clară asupra vieții." },
        { key: "prov_18", text: "Sufletul nu se vindecă prin logică, ci prin timp și acceptare." },
        { key: "prov_19", text: "Cea mai grea bătălie se dă între ceea ce știi și ceea ce simți." },
        { key: "prov_20", text: "Frica bate la ușă; curajul deschide și nu găsește pe nimeni." },
        { key: "prov_21", text: "Să greșești este omenește; să repeți greșeala este o alegere." },
        { key: "prov_22", text: "Suntem cu toții opere de artă în curs de finalizare." },
        { key: "prov_23", text: "Rădăcinile noastre sunt umane, dar aripile noastre sunt spirituale." },
        { key: "prov_24", text: "Nimeni nu este perfect, dar oricine poate fi autentic." },
        { key: "prov_25", text: "Să fii om înseamnă să simți toutul, nu doar părțile frumoase." },
        { key: "prov_26", text: "Empatia este puntea nevăzută dintre două singurătăți." },
        { key: "prov_27", text: "Cea mai mare bogăție a unui om este omenia lui." },
        { key: "prov_28", text: "Suntem diferiți ca frunzele, dar facem parte din același copac." },
        { key: "prov_29", text: "Nu judeca o carte după copertă și nici un om după o singură zi proastă." },
        { key: "prov_30", text: "Masca pe care o porți prea mult timp devine propria ta față." },
        { key: "prov_31", text: "Prietenii adevărați sunt cei care intră când restul lumii iese." },
        { key: "prov_32", text: "Cine te iubește te ajută să crești, nu te ține la umbră." },
        { key: "prov_33", text: "Singurătatea în doi este cea mai grea formă de izolare." },
        { key: "prov_34", text: "Adevărata conexiune nu are nevoie de cuvinte ca să se facă înțeleasă." },
        { key: "prov_35", text: "Nu poți turna apă dintr-o cană goală; ai grijă de tine mai întâi." },
        { key: "prov_36", text: "Oamenii vin în viața ta pentru un motiv, o perioadă sau o viață întreagă." },
        { key: "prov_37", text: "Cuvântul rostit nu mai poate fi intors, ai grijă ce semințe arunci." },
        { key: "prov_38", text: "Cea mai scurtă distanță dintre doi oameni este un zâmbet." },
        { key: "prov_39", text: "Nu poți schimba oamenii, dar poți schimba modul în care reacționezi la ei." },
        { key: "prov_40", text: "Trăiește-ți viața astfel încât vibe-ul tău să rămână în cameră și după ce ai plecat." }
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
            if (window.LanguageProvider) {
                textToShow = window.LanguageProvider.getText(p.key);
            }

            const el = document.createElement('div');
            el.className = 'proverb-text';
            el.textContent = `✨ ${textToShow} ✨`;
            
            el.style.position = 'absolute';
            el.style.whiteSpace = 'nowrap';
            el.style.left = '100%';
            
            el.style.transition = 'left 35s linear'; 
            
            proverbContainer.appendChild(el);
            setTimeout(() => {
                el.style.left = '-100%'; 
            }, 50);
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

    function getDefaultSettingsTabId() {
        const firstNavItem = document.querySelector('.settings-nav-item');
        if (firstNavItem) {
            const onclickAttr = firstNavItem.getAttribute('onclick') || '';
            const match = onclickAttr.match(/switchTab\s*\(\s*[^,]*,\s*['"]([^'"]+)['"]/);
            if (match && match[1]) return match[1];
        }
        const firstTab = document.querySelector('.tab-content');
        if (firstTab) return firstTab.id;
        return null;
    }

    function handleSettingsTabActivation() {
        let targetTab = sessionStorage.getItem('settings_initial_tab');
        if (!targetTab) {
            targetTab = getDefaultSettingsTabId();
        }
        if (targetTab && typeof window.switchTab === 'function') {
            window.switchTab(null, targetTab);
        } else {
            const firstTab = document.querySelector('.tab-content');
            if (firstTab) firstTab.style.display = 'block';
        }
    }

    function routeFromDropdown(e, tabId) {
        e.stopPropagation();
        if (tabId === 'settings' || !tabId) {
            sessionStorage.removeItem('settings_initial_tab');
        } else {
            sessionStorage.setItem('settings_initial_tab', tabId);
        }
        
        if (dropdown) dropdown.classList.remove('show');
        openSettingsOverlay('settings');
    }

    const activityLogDropdownBtn = document.getElementById('dropdown-activity-log');
    const savedContentDropdownBtn = document.getElementById('dropdown-saved-content');
    const settingsDropdownBtn = document.getElementById('dropdown-settings');

    if (activityLogDropdownBtn) {
        activityLogDropdownBtn.addEventListener('click', (e) => routeFromDropdown(e, 'activity_log'));
    }

    if (savedContentDropdownBtn) {
        savedContentDropdownBtn.addEventListener('click', (e) => routeFromDropdown(e, 'saved_content'));
    }

    if (settingsDropdownBtn) {
        settingsDropdownBtn.addEventListener('click', (e) => routeFromDropdown(e, 'settings'));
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

            if (type === 'overlay') {
                if (page === 'settings') {
                    sessionStorage.removeItem('settings_initial_tab');
                }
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
            views.forEach(view => {
                view.style.display = 'none';
                view.classList.add('hidden');
            });

            overlayContainer.style.display = 'flex';
            overlayContainer.classList.add('active');
            
            if (overlayContent.getAttribute('data-loaded') === moduleName) {
                if (moduleName === 'settings') {
                    handleSettingsTabActivation();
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
        if (container.getAttribute('data-loaded') === name) {
            return;
        }

        console.log(`Loading module: ${name}`);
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
                        console.log(`Script loaded for: ${name}`);
                        reInitializeModule(name);
                        if (name === 'settings') {
                            handleSettingsTabActivation();
                        }
                    };
                    document.body.appendChild(script);
                } else {
                    reInitializeModule(name);
                    if (name === 'settings') {
                        handleSettingsTabActivation();
                    }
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

        if (name === 'accessibility' && typeof window.initAccessibility === 'function') {
             window.initAccessibility();
        }

        if (name === 'activity_log' && typeof window.initActivityLog === 'function') {
             window.initActivityLog();
        }

        if (name === 'saved_content' && typeof window.initSavedContent === 'function') {
             window.initSavedContent();
        }
    }
});