/* frontend/time_management/time_management.script.js */
console.log("Time Management UI: Calendar View 📅");

document.addEventListener('DOMContentLoaded', () => {
    setTimeout(initTimePage, 100);
});

function initTimePage() {
    const chartContainer = document.getElementById('weekly-chart');
    if (!chartContainer || typeof TimeTracker === 'undefined') { 
        setTimeout(initTimePage, 500); 
        return; 
    }
    
    renderRealData();
    loadSettings();
}

// Funcție globală pentru update live
window.updateTimeUI = function() {
    renderRealData();
};

function renderRealData() {
    // Cerem datele pentru Săptămâna Curentă (Luni-Duminică)
    const data = TimeTracker.getCurrentWeekData();
    
    // Update Texte
    const todayEl = document.getElementById('time-today-value');
    if (todayEl) todayEl.innerText = formatTime(data.today);
    
    const avgEl = document.getElementById('time-average-value');
    if (avgEl) avgEl.innerText = formatTime(data.totalAvg);

    // Update Grafic
    const chartContainer = document.getElementById('weekly-chart');
    if (chartContainer) {
        chartContainer.innerHTML = '';
        
        // Maximul graficului (minim 60 minute ca scară vizuală)
        // Altfel, dacă ai 1 minut, bara ar părea plină 100%
        const maxVal = Math.max(...data.values, 60); 

        data.values.forEach((minutes, index) => {
            const isToday = (index === data.todayIndex);
            const dayLabel = data.labels[index];
            
            // Calculăm înălțimea. 
            // Chiar dacă e 0, CSS-ul (min-height) va arăta baza.
            let heightPercent = (minutes / maxVal) * 100;
            if(heightPercent > 100) heightPercent = 100;

            const col = document.createElement('div');
            col.className = 'bar-column';
            
            col.innerHTML = `
                <div class="bar-track"></div>
                <div class="chart-bar ${isToday ? 'today' : ''}" style="height: ${heightPercent}%" title="${minutes} min"></div>
                <div class="day-label ${isToday ? 'today' : ''}">${dayLabel}</div>
            `;
            
            chartContainer.appendChild(col);
        });
    }
}

function formatTime(mins) {
    if (mins <= 0) return "0m";
    if (mins < 60) return `${mins}m`;
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return `${h}h ${m}m`;
}

// --- SETĂRI ---
window.toggleSleepMode = function(checked) {
    localStorage.setItem('sleepMode', checked);
};

window.openDailyLimitModal = function() { document.getElementById('limit-modal').style.display = 'flex'; };
window.closeDailyLimitModal = function() { document.getElementById('limit-modal').style.display = 'none'; };

window.saveDailyLimit = function() {
    const h = document.getElementById('limit-hours').value || 0;
    const m = document.getElementById('limit-minutes').value || 0;
    const total = (parseInt(h) * 60) + parseInt(m);
    localStorage.setItem('dailyLimit', total);
    loadSettings();
    closeDailyLimitModal();
};

function loadSettings() {
    const sleep = localStorage.getItem('sleepMode') === 'true';
    const toggle = document.getElementById('sleep-mode-toggle');
    if(toggle) toggle.checked = sleep;

    const limit = parseInt(localStorage.getItem('dailyLimit')) || 0;
    const limitText = limit > 0 ? formatTime(limit) : 'Off';
    const el = document.getElementById('daily-limit-status');
    if(el) el.innerText = limitText;
}