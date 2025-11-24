/* frontend/currency/currency.script.js */
console.log("Currency Logic Loaded & Initialized 💰");

const CURRENCIES_DB = [
    { code: 'USD', name: 'United States Dollar', symbol: '$' },
    { code: 'EUR', name: 'Euro', symbol: '€' },
    { code: 'RON', name: 'Romanian Leu', symbol: 'L' },
    { code: 'GBP', name: 'British Pound Sterling', symbol: '£' },
    { code: 'JPY', name: 'Japanese Yen', symbol: '¥' },
    { code: 'CHF', name: 'Swiss Franc', symbol: 'CHF' },
    { code: 'CAD', name: 'Canadian Dollar', symbol: '$' },
    { code: 'AUD', name: 'Australian Dollar', symbol: '$' },
    { code: 'CNY', name: 'Chinese Yuan', symbol: '¥' },
    { code: 'INR', name: 'Indian Rupee', symbol: '₹' },
    { code: 'RUB', name: 'Russian Ruble', symbol: '₽' },
    { code: 'BRL', name: 'Brazilian Real', symbol: 'R$' },
    { code: 'MXN', name: 'Mexican Peso', symbol: '$' },
    { code: 'ZAR', name: 'South African Rand', symbol: 'R' }
];

// --- INIȚIALIZARE GARANTATĂ ---
// Încercăm să populăm lista imediat ce scriptul se încarcă
initCurrencyList();

// Încercăm din nou când documentul e gata (pentru siguranță)
document.addEventListener('DOMContentLoaded', () => {
    initCurrencyList();
    // Și încă o dată puțin după, în caz că HTML-ul întârzie
    setTimeout(initCurrencyList, 100);
    setTimeout(initCurrencyList, 500);
});

// Aceasta este funcția care pornește totul
function initCurrencyList() {
    const container = document.getElementById('currency-list');
    
    // Dacă containerul nu există sau ARE DEJA conținut, ne oprim
    // (Verificarea innerHTML.trim() !== "" previne re-randarea inutilă dacă e deja populat)
    if (!container) return;
    if (container.innerHTML.trim() !== "") return; 

    console.log("Populating Currency List...");
    renderCurrencyList(CURRENCIES_DB);
}

// Funcția de Randare
function renderCurrencyList(list) {
    const container = document.getElementById('currency-list');
    if (!container) return;

    container.innerHTML = '';
    const currentCurrency = localStorage.getItem('appCurrency') || 'USD';

    list.forEach(curr => {
        const isSelected = (curr.code === currentCurrency);
        
        const card = document.createElement('div');
        card.className = `currency-item ${isSelected ? 'selected' : ''}`;
        card.onclick = () => window.selectCurrency(curr.code);

        // Conținutul: Cod (Simbol) / Nume Complet
        const rightIconHtml = `
            <div class="check-container">
                <div class="radio-circle">
                    <i class="fa-solid fa-check"></i>
                </div>
            </div>`;

        card.innerHTML = `
            <div class="currency-text-group">
                <span class="currency-name">${curr.code} (${curr.symbol})</span>
                <span class="currency-code">${curr.name}</span>
            </div>
            ${rightIconHtml}
        `;

        container.appendChild(card);
    });
}

// Selectare Monedă
window.selectCurrency = function(code) {
    localStorage.setItem('appCurrency', code);
    console.log("Monedă selectată:", code);

    // Re-randăm lista pentru a muta bifa vizual
    // Luăm valoarea din search ca să nu pierdem filtrarea dacă utilizatorul a căutat ceva
    const searchInput = document.getElementById('currency-search-input');
    const searchTerm = searchInput ? searchInput.value : "";
    
    window.filterCurrencies(searchTerm);
};

// Filtrare (Căutare)
window.filterCurrencies = function(term) {
    if(!term) term = "";
    const lowerTerm = term.toLowerCase();

    const filtered = CURRENCIES_DB.filter(c => 
        c.name.toLowerCase().includes(lowerTerm) || 
        c.code.toLowerCase().includes(lowerTerm)
    );
    
    // Când filtrăm, golim containerul și îl repopulăm cu rezultatele filtrate
    const container = document.getElementById('currency-list');
    if (container) container.innerHTML = ''; // Reset forțat pentru randare nouă
    
    renderCurrencyList(filtered);
};