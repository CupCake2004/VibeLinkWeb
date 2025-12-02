/* frontend/country_region/country_region.script.js */
console.log("Country Region (Scroll Fix) Logic Loaded 🌍");

const COUNTRIES_DB = [
    { code: 'RO', name: 'Romania' },
    { code: 'US', name: 'United States' },
    { code: 'GB', name: 'United Kingdom' },
    { code: 'DE', name: 'Germany' },
    { code: 'FR', name: 'France' },
    { code: 'IT', name: 'Italy' },
    { code: 'ES', name: 'Spain' },
    { code: 'MD', name: 'Moldova' },
    { code: 'HU', name: 'Hungary' },
    { code: 'RU', name: 'Russia' },
    { code: 'CN', name: 'China' },
    { code: 'JP', name: 'Japan' },
    { code: 'KR', name: 'South Korea' },
    { code: 'IN', name: 'India' },
    { code: 'CA', name: 'Canada' },
    { code: 'AU', name: 'Australia' },
    { code: 'BR', name: 'Brazil' },
    { code: 'MX', name: 'Mexico' },
    { code: 'ZA', name: 'South Africa' },
    { code: 'EG', name: 'Egypt' }
];

let filteredList = [...COUNTRIES_DB];

window.initCountryRegion = function() {
    console.log(">> INIT: Country Region.");
    
    const searchInput = document.getElementById('country-search-input');
    if (searchInput) {
        searchInput.addEventListener('input', (e) => {
            const val = e.target.value.toLowerCase();
            filteredList = COUNTRIES_DB.filter(c => 
                c.name.toLowerCase().includes(val) || 
                c.code.toLowerCase().includes(val)
            );
            renderList();
        });
    }
    
    renderList();
};

function renderList() {
    const container = document.getElementById('country-list-wrapper');
    if (!container) return;

    container.innerHTML = '';
    const savedCode = localStorage.getItem('selectedCountryCode') || 'RO';

    filteredList.forEach(country => {
        const isSelected = (country.code === savedCode);
        
        const card = document.createElement('div');
        card.className = `country-item ${isSelected ? 'selected' : ''}`;
        card.onclick = () => selectCountry(country.code);

        // Bifa Dreapta
        const rightIconHtml = `
            <div class="check-container">
                <div class="radio-circle">
                    <i class="fa-solid fa-check"></i>
                </div>
            </div>`;

        // Text Stânga
        card.innerHTML = `
            <div class="country-text-group">
                <span class="country-code-title">${country.code}</span>
                <span class="country-full-name">${country.name}</span>
            </div>
            ${rightIconHtml}
        `;

        container.appendChild(card);
    });
}

function selectCountry(code) {
    localStorage.setItem('selectedCountryCode', code);
    renderList();
}

if (typeof window.goBackToSettingsMenu === 'undefined') {
    window.goBackToSettingsMenu = function() {
        if(typeof switchTab === 'function') window.switchTab(null, 'edit-profile');
    };
}