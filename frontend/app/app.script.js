document.addEventListener('DOMContentLoaded', () => {

    const navItems = document.querySelectorAll('.nav-item');
    const themeToggleButton = document.querySelector('.header-right .icon-btn');

    // --- Logica de Navigare (SIMPLIFICATĂ) ---
    navItems.forEach(item => {
        item.addEventListener('click', () => {
            const page = item.dataset.page;

            // Navigare simplă, prin schimbarea paginii
            // Pentru "home", ne întoarcem la app.html
            if (page === 'home') {
                 window.location.href = 'app.html';
            } 
            // Pentru restul, construim calea și navigăm
            else {
                 window.location.href = `../${page}/${page}.html`;
            }
        });
    });

    // --- Logica de Test pentru Temă ---
    if(themeToggleButton) {
        themeToggleButton.addEventListener('click', () => {
            document.body.classList.toggle('dark-mode');
        });
    }

    // Aici putem rula logica specifică DOAR paginii Acasă, dacă suntem pe ea
    if (document.getElementById('home-initial-view')) {
        const connectBtn = document.getElementById('connect-now-btn');
        if (connectBtn) {
            connectBtn.addEventListener('click', () => {
                // ... logica pentru căutare partener ...
                 alert("Se caută partener...");
            });
        }
    }
});
