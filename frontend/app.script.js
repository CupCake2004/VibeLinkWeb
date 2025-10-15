document.addEventListener('DOMContentLoaded', () => {

    // --- Elemente pentru Navigare ---
    const navItems = document.querySelectorAll('.nav-item');
    const appContent = document.getElementById('app-content');
    const initialHomePageContent = appContent.innerHTML; // Salvăm conținutul inițial al paginii Home

    // --- Elemente pentru Logica HomeScreen ---
    const initialView = document.getElementById('home-initial-view');
    const searchingView = document.getElementById('home-searching-view');
    const connectedView = document.getElementById('home-connected-view');
    const connectBtn = document.getElementById('connect-now-btn');
    const partnerIdSpan = document.getElementById('partner-id');

    // --- Logica pentru Bottom Navigation ---
    navItems.forEach(item => {
        item.addEventListener('click', () => {
            // Șterge clasa 'active' de la item-ul vechi
            document.querySelector('.nav-item.active').classList.remove('active');
            // Adaugă clasa 'active' la item-ul apăsat
            item.classList.add('active');

            const page = item.dataset.page;
            
            // Simulează încărcarea paginilor
            if (page === 'home') {
                appContent.innerHTML = initialHomePageContent;
                // Trebuie să re-atașăm event listener-ul pentru butonul de conectare,
                // deoarece am suprascris HTML-ul
                document.getElementById('connect-now-btn').addEventListener('click', startSearch);
            } else {
                // Afișează un placeholder pentru celelalte pagini
                appContent.innerHTML = `<h1 style="color: black;">Pagina ${page.charAt(0).toUpperCase() + page.slice(1)}</h1>`;
            }
        });
    });

    // --- Logica pentru HomeScreen ---
    const startSearch = () => {
        // 1. Ascunde vederea inițială și afișează loader-ul
        initialView.classList.add('hidden');
        connectedView.classList.add('hidden'); // Asigură-te că și asta e ascunsă
        searchingView.classList.remove('hidden');

        console.log("Începe căutarea unui partener...");

        // 2. Simulează o căutare care durează 3 secunde
        setTimeout(() => {
            console.log("Partener găsit!");
            
            // 3. Ascunde loader-ul și afișează starea de conectat
            searchingView.classList.add('hidden');
            
            // Generează un ID fals de partener
            partnerIdSpan.textContent = 'xyz-123-abc'; 
            connectedView.classList.remove('hidden');

        }, 3000); // 3000 milisecunde = 3 secunde
    };
    
    // Atașează event listener-ul inițial la butonul de conectare
    connectBtn.addEventListener('click', startSearch);

});