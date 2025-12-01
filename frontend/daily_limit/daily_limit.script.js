/* frontend/daily_limit/daily_limit.script.js */
console.log("Daily Limit Logic Loaded ⏳");

// Opțiunile (Minute)
const LIMIT_OPTIONS = [
    { label: 'Off', value: 0 },
    { label: '15m', value: 15 },
    { label: '30m', value: 30 },
    { label: '45m', value: 45 },
    { label: '1h', value: 60 },
    { label: '1h 30m', value: 90 },
    { label: '2h', value: 120 },    
    { label: '3h', value: 180 }     
];

// NOU: Funcție de inițializare globală, apelată de scriptul părinte după injectarea HTML-ului
window.initDailyLimit = function() {
    console.log(">> INIT: daily_limit.script.js called by parent.");
    renderLimitList();
    setupBackButtonListener(); 
};


function renderLimitList() {
    const container = document.getElementById('daily-limit-list');
    if (!container) {
        console.error("Eroare de randare: Containerul #daily-limit-list nu a fost găsit.");
        return;
    }

    container.innerHTML = '';
    const currentLimit = parseInt(localStorage.getItem('dailyLimit')) || 0;

    LIMIT_OPTIONS.forEach(opt => {
        const isSelected = (opt.value === currentLimit);
        
        const item = document.createElement('div');
        item.className = `limit-item ${isSelected ? 'selected' : ''}`;
        item.onclick = () => selectLimit(opt.value);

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

window.selectLimit = function(minutes) {
    localStorage.setItem('dailyLimit', minutes);
    console.log(`Daily Limit set to: ${minutes}m`);
    renderLimitList();
};

function setupBackButtonListener() {
    const backButton = document.getElementById('back-to-time-management');
    
    if (backButton && typeof loadContent === 'function') {
        backButton.style.cursor = 'pointer';
        backButton.onclick = function() {
            console.log("<< BACK: Revenire la Time Management");
            loadContent('time_management');
        };
    }
}