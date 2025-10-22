console.log("Script-ul pentru pagina Caută s-a încărcat.");

// Referințe către elementele HTML
const searchInput = document.getElementById('user-search-input');
const resultsContainer = document.querySelector('.search-results-container');
const placeholderText = document.querySelector('.placeholder-text');

// Funcție placeholder pentru căutare (simulată)
const performSearch = (searchTerm) => {
    console.log('Se caută:', searchTerm);
    
    // Simulare: Afișăm rezultate după 1 secundă
    resultsContainer.innerHTML = '<p>Se caută...</p>'; // Afișăm un mesaj de încărcare
    
    setTimeout(() => {
        if (searchTerm.length > 2) {
            // Ștergem mesajul placeholder sau "Se caută..."
            resultsContainer.innerHTML = ''; 
            
            // Afișăm niște rezultate simulate
            for (let i = 0; i < 3; i++) {
                const resultItem = `
                    <div class="search-result-item">
                        <img src="https://placehold.co/40x40/${searchTerm.length % 2 === 0 ? 'B06AB3' : '4568DC'}/FFFFFF?text=${searchTerm.charAt(0).toUpperCase()}${i+1}" alt="Avatar" class="result-avatar">
                        <div class="result-info">
                            <span class="result-name">Utilizator ${searchTerm} ${i+1}</span>
                            <span class="result-email">email${i+1}@test.com</span>
                        </div>
                        <button class="result-action-btn">Profil</button> 
                    </div>`;
                resultsContainer.innerHTML += resultItem;
            }
        } else if (searchTerm.length === 0) {
            // Dacă golim input-ul, afișăm placeholder-ul inițial
            resultsContainer.innerHTML = ''; // Golește rezultatele anterioare
            resultsContainer.appendChild(placeholderText); // Adaugă placeholder-ul
        } else {
             resultsContainer.innerHTML = '<p class="placeholder-text">Introdu cel puțin 3 caractere.</p>';
        }
    }, 1000); // Așteaptă 1 secundă
};


// Ascultător de evenimente pentru input
if (searchInput) {
    let debounceTimer; // Variabilă pentru a întârzia căutarea

    searchInput.addEventListener('input', (event) => {
        const searchTerm = event.target.value.trim();
        
        // Oprim timer-ul anterior dacă utilizatorul tastează rapid
        clearTimeout(debounceTimer);
        
        // Pornim un nou timer. Căutarea se va face doar dacă utilizatorul
        // nu mai tastează nimic timp de 500ms (jumătate de secundă)
        debounceTimer = setTimeout(() => {
            performSearch(searchTerm);
        }, 500); 
    });
}