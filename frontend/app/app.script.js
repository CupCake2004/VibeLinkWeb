/* frontend/app/app.script.js */
console.log("App Logic Loaded & Ready 🚀");

document.addEventListener('DOMContentLoaded', () => {

    // 1. SELECTORI GLOBALI
    const overlayContainer = document.getElementById('overlay-container');
    const overlayContent = document.getElementById('dynamic-overlay-content');
    
    const moreBtn = document.getElementById('more-menu-btn');
    const dropdown = document.getElementById('more-dropdown');
    
    // Selectăm butoanele de navigare
    const navButtons = document.querySelectorAll('.nav-action');
    
    // Selectăm toate paginile (view-urile)
    const views = document.querySelectorAll('.view-section');

    // Init Managers (Dacă există)
    if (typeof ThemeProvider !== 'undefined') ThemeProvider.init(); 
    else console.warn("ThemeProvider lipsă.");

    if (typeof LanguageProvider !== 'undefined') LanguageProvider.init();
    else console.warn("LanguageProvider lipsă.");

    // 2. LOGICA DROPDOWN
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

    // 3. LOGICA BUTON LOGOUT
    const logoutBtn = document.querySelector('.dropdown-item.logout');
    if (logoutBtn) {
        logoutBtn.addEventListener('click', () => {
            if(dropdown) dropdown.classList.remove('show');
            
            const modal = document.getElementById('logout-modal');
            if(modal) {
                modal.style.display = 'flex';
                setTimeout(() => modal.classList.add('show'), 10);
            } else {
                console.error("Nu am găsit modalul de logout!");
            }
        });
    }

    // 4. LOGICA NAVIGARE
    navButtons.forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            
            const page = btn.dataset.page;
            const type = btn.dataset.type;

            console.log(`Click pe: ${page} (Tip: ${type})`);

            if (!page) return;

            // Închide dropdown
            if(dropdown) dropdown.classList.remove('show');

            if (type === 'overlay') {
                // CAZ 1: SETĂRI (Deschide Overlay)
                openSettingsOverlay(page);
                
                // Dezactivăm sidebar-ul (nu vrem buton activ când suntem în setări)
                updateActiveSidebar(null); 
            } else {
                // CAZ 2: NAVIGARE NORMALĂ (Profil, Acasă...)
                
                // === FIX CRITIC: ÎNCHIDEM SETĂRILE COMPLET ===
                closeSettingsOverlay(); 
                
                // Schimbăm pagina
                switchPage(page);
                updateActiveSidebar(btn);
            }
        });
    });

    // Pornim direct cu Home
    switchPage('home');

    // Funcția de schimbare pagină
    function switchPage(pageId) {
        // Ascundem toate paginile
        views.forEach(view => {
            view.style.display = 'none';
            view.classList.add('hidden');
        });
        
        // Afișăm pagina țintă
        const target = document.getElementById(`${pageId}-view`);
        if (target) {
            target.style.display = 'block'; // Forțăm afișarea
            target.classList.remove('hidden');
            
            // Încărcăm conținutul dinamic
            loadModule(pageId, target);
        } else {
            console.error(`Nu am găsit view-ul cu ID: ${pageId}-view`);
        }
    }

    // Deschide Setări
    function openSettingsOverlay(moduleName) {
        if(overlayContainer) {
            overlayContainer.style.display = 'flex';
            setTimeout(() => overlayContainer.classList.add('active'), 10);
            loadModule(moduleName, overlayContent);
        }
    }

    // Închide Setări
    function closeSettingsOverlay() {
        if(overlayContainer) {
            overlayContainer.classList.remove('active');
            overlayContainer.style.display = 'none'; 
        }
    }

    function updateActiveSidebar(clickedBtn) {
        // Scoatem clasa active de pe toate butoanele din sidebar
        document.querySelectorAll('.sidebar-area .nav-item').forEach(b => b.classList.remove('active'));

        if (!clickedBtn) return;

        // Dacă butonul apăsat e chiar în sidebar, îl activăm
        if (clickedBtn.classList.contains('nav-item') && clickedBtn.closest('.sidebar-area')) {
            clickedBtn.classList.add('active');
        } else {
            // Dacă am dat click din header, căutăm corespondentul în sidebar
            const page = clickedBtn.dataset.page;
            const sideBtn = document.querySelector(`.sidebar-area .nav-item[data-page="${page}"]`);
            if (sideBtn) sideBtn.classList.add('active');
        }
    }

    // Import Dinamic
    function loadModule(name, container) {
        // Verificăm dacă e deja încărcat DOAR ca să nu descărcăm iar HTML-ul
        if (container.getAttribute('data-loaded') === name) {
            // == MODIFICARE: Verificăm și HOME și PROFILE ==
            if (name === 'home' && typeof window.initHome === 'function') {
                window.initHome();
            }
            if (name === 'profile' && typeof window.initProfileView === 'function') {
                console.log("🔄 Re-inițializare Profil (Cached)");
                window.initProfileView();
            }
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

                // === FIX TRADUCERE INSTANTANEE ===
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

                // JS
                if (!document.querySelector(`script[src="${pathBase}.script.js"]`)) {
                    const script = document.createElement('script');
                    script.src = `${pathBase}.script.js`;
                    script.async = true;
                    // Am adăugat type="module" ca să meargă importurile Firebase
                    script.type = "module"; 
                    
                    // == MODIFICARE: PORNIREA INIT PENTRU HOME ȘI PROFIL ==
                    script.onload = () => {
                        if (name === 'home' && typeof window.initHome === 'function') {
                            window.initHome();
                        }
                        if (name === 'profile' && typeof window.initProfileView === 'function') {
                            console.log("🚀 Inițializare Profil (Fresh Load)");
                            window.initProfileView();
                        }
                    };
                    
                    document.body.appendChild(script);
                } else {
                    // Dacă scriptul există deja, rulăm init-ul
                   if (name === 'home' && typeof window.initHome === 'function') {
                       window.initHome();
                   }
                   if (name === 'profile' && typeof window.initProfileView === 'function') {
                       console.log("🚀 Inițializare Profil (Script Existent)");
                       window.initProfileView();
                   }
                }
            })
            .catch(err => {
                console.error(err);
                // container.innerHTML = `<p style="padding:20px; color:red;">Eroare încărcare ${name}</p>`;
            });
    }
});