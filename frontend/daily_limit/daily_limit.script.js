/* frontend/daily_limit/daily_limit.script.js */
console.log("Daily Limit Logic Loaded ⏳");

// Opțiunile (Minute)
const LIMIT_OPTIONS = [
    { label: 'Off', value: 0 },
    { label: '15m', value: 15 },
    { label: '30m', value: 30 },
    { label: '45m', value: 45 },
    { label: '1h', value: 60 },
    { label: '1h 30m', value: 90 }, // 90 min
    { label: '2h', value: 120 },    // 120 min
    { label: '3h', value: 180 }     // 180 min
];

// Inițializare
document.addEventListener('DOMContentLoaded', () => {
    // Așteptăm să fie injectat HTML-ul
    const checkContainer = setInterval(() => {
        if (document.getElementById('daily-limit-list')) {
            renderLimitList();
            clearInterval(checkContainer);
        }
    }, 100);
});

function renderLimitList() {
    const container = document.getElementById('daily-limit-list');
    if (!container) return;

    container.innerHTML = '';
    // Citim limita curentă (default 0 / Off)
    const currentLimit = parseInt(localStorage.getItem('dailyLimit')) || 0;

    LIMIT_OPTIONS.forEach(opt => {
        const isSelected = (opt.value === currentLimit);
        
        const item = document.createElement('div');
        item.className = `limit-item ${isSelected ? 'selected' : ''}`;
        item.onclick = () => selectLimit(opt.value);

        // Structura: Text Stânga + Bifă Dreapta
        item.innerHTML = `
            <span class="limit-label">${opt.label}</span>
            
            <div class="check-container">
                <div class="radio-circle">
                    <i class="fa-solid fa-check"></i>
                </div>
            </div>
        `;

        container.appendChild(item);
    });
}

// Funcția de setare
window.selectLimit = function(minutes) {
    localStorage.setItem('dailyLimit', minutes);
    console.log(`Daily Limit set to: ${minutes}m`);
    
    // Re-randăm pentru feedback vizual
    renderLimitList();

    // Opțional: Putem să ne întoarcem automat la Time Management după click
    /* setTimeout(() => {
        loadContent('time_management');
    }, 300);
    */
};