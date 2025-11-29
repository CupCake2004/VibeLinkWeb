console.log("Language UI: Loaded 🌍");

const ALL_LANGUAGES = [
    { code: 'en', name: 'English', native: 'English' },
    { code: 'af', name: 'Afrikaans', native: 'Afrikaans' },
    { code: 'ro', name: 'Romanian', native: 'Română' },
    { code: 'es', name: 'Spanish', native: 'Español' },
    { code: 'de', name: 'German', native: 'Deutsch' },
    { code: 'fr', name: 'French', native: 'Français' },
    { code: 'it', name: 'Italian', native: 'Italiano' },
    // ... restul listei ...
];

window.initLanguageList = function() {
    console.log(">> INIT Language List...");
    const container = document.getElementById('languages-list');
    
    if (!container) { 
        // Mai încercăm puțin dacă nu e gata HTML-ul
        setTimeout(window.initLanguageList, 100); 
        return; 
    }
    
    renderList();
};

function renderList(filterText = '') {
    const container = document.getElementById('languages-list');
    if(!container) return;
    
    container.innerHTML = '';
    
    // Citim limba curentă
    const currentLang = localStorage.getItem('appLang') || 'en';
    const lowerFilter = filterText.toLowerCase();

    const filtered = ALL_LANGUAGES.filter(l => 
        l.name.toLowerCase().includes(lowerFilter) || 
        l.native.toLowerCase().includes(lowerFilter)
    );

    filtered.forEach(lang => {
        const isSelected = (lang.code === currentLang);
        
        const item = document.createElement('div');
        item.className = `lang-item ${isSelected ? 'selected' : ''}`;
        
        // CLICK SIMPLU: Doar apelăm funcția de schimbare
        item.onclick = () => window.changeAppLanguage(lang.code);

        item.innerHTML = `
            <div class="lang-text-group">
                <span class="lang-native">${lang.native}</span>
                ${lang.name !== lang.native ? `<span class="lang-en">${lang.name}</span>` : ''}
            </div>
            
            <div class="check-container">
                <div class="radio-circle">
                    <i class="fa-solid fa-check"></i>
                </div>
            </div>
        `;

        container.appendChild(item);
    });
}

window.filterLanguages = function(term) {
    const input = document.getElementById('lang-search-input');
    if(input) renderList(input.value);
};

// --- LOGICA SIMPLĂ DE CLICK ---
window.changeAppLanguage = function(code) {
    // 1. Feedback vizual imediat (ca să știe userul că a apăsat)
    document.body.style.cursor = 'wait'; 
    document.body.style.opacity = '0.7'; // Efect de "loading" pe tot ecranul

    // 2. Apelăm Managerul care va da RELOAD la pagină
    if (typeof LanguageProvider !== 'undefined') {
        LanguageProvider.setLanguage(code);
    } else {
        // Fallback de urgență
        localStorage.setItem('appLang', code);
        location.reload();
    }
};