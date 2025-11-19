document.addEventListener('DOMContentLoaded', () => {

    const navItems = document.querySelectorAll('.nav-item');
    const appContent = document.getElementById('app-content');
    const themeToggleButton = document.querySelector('.header-right .icon-btn');
    const initialHomeElementsHTML = {
        initial: document.getElementById('home-initial-view')?.outerHTML || '',
        searching: document.getElementById('home-searching-view')?.outerHTML || '',
        connected: document.getElementById('home-connected-view')?.outerHTML || ''
    };

    const initializeHomePage = () => {
        const connectBtn = appContent.querySelector('#connect-now-btn');
        if (connectBtn) {
            const newBtn = connectBtn.cloneNode(true);
            connectBtn.parentNode.replaceChild(newBtn, connectBtn);
            newBtn.addEventListener('click', startSearchLogic); // Folosim funcția definită mai jos
        }
    };

    // Funcția logică separată pentru butonul Start Search
    const startSearchLogic = () => {
         const initialView = appContent.querySelector('#home-initial-view');
         const searchingView = appContent.querySelector('#home-searching-view');
         const connectedView = appContent.querySelector('#home-connected-view');
         if (initialView && searchingView && connectedView) {
             initialView.classList.add('hidden');
             connectedView.classList.add('hidden');
             searchingView.classList.remove('hidden');
             console.log("Începe căutarea...");
             setTimeout(() => {
                 console.log("Găsit!");
                 searchingView.classList.add('hidden');
                 const partnerIdSpan = appContent.querySelector('#partner-id');
                 if (partnerIdSpan) partnerIdSpan.textContent = 'xyz-sim';
                 connectedView.classList.remove('hidden');
             }, 3000);
         }
    };


    const loadContent = async (pageName) => {
        const filePath = `../${pageName}/${pageName}-content.html`;
        appContent.innerHTML = `<div style="padding: 50px; text-align: center; color: var(--text-color-light);">Se încarcă ${pageName}...</div>`;
        appContent.style.background = 'var(--content-bg)';

        try {
            console.log(`Încerc să încarc: ${filePath}`);
            const response = await fetch(filePath);
            if (!response.ok) {
                const fallbackPath = `../${pageName}/${pageName}.html`;
                console.warn(`Fișierul ${filePath} nu a fost găsit. Încerc ${fallbackPath}`);
                const fallbackResponse = await fetch(fallbackPath);
                if (!fallbackResponse.ok) {
                     throw new Error(`Nici ${filePath}, nici ${fallbackPath} nu au fost găsite (Eroare ${fallbackResponse.status}). Verifică numele și calea.`);
                }
                 const fallbackContent = await fallbackResponse.text();
                 const bodyMatch = fallbackContent.match(/<body[^>]*>([\s\S]*)<\/body>/i);
                 appContent.innerHTML = bodyMatch ? bodyMatch[1] : fallbackContent;
            } else {
                 const content = await response.text();
                 appContent.innerHTML = content;
            }

            if (pageName === 'profil') {
                attachEditProfileButtonLogic();
            }

        } catch (error) {
            console.error("EROARE LA ÎNCĂRCAREA CONȚINUTULUI:", error);
            appContent.innerHTML = `<div style="padding: 40px; text-align: center; color: red;"><h2>Eroare la încărcare</h2><p>${error.message}</p></div>`;
        }
    };

    const attachEditProfileButtonLogic = () => {
         const goToSettingsButton = appContent.querySelector('#go-to-settings-btn');
         if (goToSettingsButton) {
             const newEditBtn = goToSettingsButton.cloneNode(true);
             goToSettingsButton.parentNode.replaceChild(newEditBtn, goToSettingsButton);
             newEditBtn.addEventListener('click', () => {
                 window.location.href = '../settings/settings.html';
             });
         }
    };

    // --- Funcția CENTRALĂ care gestionează ce conținut se afișează ---
    const handleNavigation = (pageName) => {
         // Scoate clasa activă de la vechiul item
         document.querySelector('.nav-item.active')?.classList.remove('active');
         // Adaugă clasa activă la noul item (dacă există)
         const activeItem = document.querySelector(`.nav-item[data-page="${pageName}"]`);
         if(activeItem) activeItem.classList.add('active');
         else {
              // Dacă venim cu un hash invalid, activăm Home
              document.querySelector(`.nav-item[data-page="home"]`)?.classList.add('active');
              pageName = 'home'; // Forțăm afișarea home
         }

         console.log(`Navigare către: ${pageName}`);

         // Încarcă conținutul corespunzător
         if (pageName === 'home') {
             appContent.innerHTML = initialHomeElementsHTML.initial + initialHomeElementsHTML.searching + initialHomeElementsHTML.connected;
             appContent.style.background = 'linear-gradient(135deg, var(--bg-gradient-start), var(--bg-gradient-end))';
             initializeHomePage(); // Re-atașăm logica butonului Start Search
         } else if (pageName === 'more') {
             appContent.innerHTML = `<div style="padding: 40px; text-align: center; color: var(--text-color, black);"><h1>Meniul 'Mai multe'</h1><p>(În construcție)</p></div>`;
             appContent.style.background = 'var(--content-bg)';
         } else {
             // Toate celelalte secțiuni (profil, search etc.) se încarcă dinamic
             loadContent(pageName);
         }
    };

    // --- Logica de Navigare (Sidebar Clicks) ---
    navItems.forEach(item => {
        item.addEventListener('click', (event) => {
            // Prevenim acțiunea default DOAR dacă e click pe sidebar
            // (pentru a nu interfera cu link-ul Back din settings)
            event.preventDefault(); 
            const page = item.dataset.page;
            // Actualizăm hash-ul ȘI încărcăm conținutul
            window.location.hash = page; 
            // handleNavigation(page); // NU mai chemăm aici, lăsăm hashchange să o facă
        });
    });

    // --- ASCULTĂTOR NOU: Reacționează la schimbările de HASH ---
    window.addEventListener('hashchange', () => {
        const newHash = window.location.hash.substring(1);
        console.log(`Hash-ul s-a schimbat în: #${newHash}`);
        handleNavigation(newHash || 'home'); // Reîncarcă conținutul pe baza noului hash
    });


    // --- Logica de Test pentru Temă ---
    if(themeToggleButton) {
        themeToggleButton.addEventListener('click', () => {
            document.body.classList.toggle('dark-mode');
        });
    }

    // --- Inițializare ---
    // Verificăm HASH-ul la încărcarea inițială a paginii
    const initialHash = window.location.hash.substring(1); 
    const pageToLoad = initialHash || 'home'; 
    handleNavigation(pageToLoad); // Încărcăm conținutul corect de la început

}); // Sfârșit DOMContentLoaded