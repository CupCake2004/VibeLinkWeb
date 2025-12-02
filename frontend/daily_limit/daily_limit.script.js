/* frontend/daily_limit/daily_limit.script.js */
console.log("Daily Limit Logic Loaded ⏳");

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

// Inițializare
window.initDailyLimit = function() {
    console.log(">> INIT: daily_limit pornit.");
    renderLimitList();
};

function renderLimitList() {
    const container = document.getElementById('daily-limit-list');
    if (!container) return;

    container.innerHTML = '';
    const currentLimit = parseInt(localStorage.getItem('dailyLimit')) || 0;

    LIMIT_OPTIONS.forEach(opt => {
        const isSelected = (opt.value === currentLimit);
        
        const item = document.createElement('div');
        item.className = `limit-item ${isSelected ? 'selected' : ''}`;
        
        // Salvăm la click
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
    renderLimitList();
};