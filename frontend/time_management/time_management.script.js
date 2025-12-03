console.log("Time Management UI: Connected to Global Tracker 📊");

// Funcția Globală (Apelată din settings.script.js)
window.initTimeManagement = function() {
    console.log(">> INIT: Calculare date și desenare...");

    const chartContainer = document.getElementById('weekly-chart');
    const todayValElement = document.getElementById('time-today-value');
    const avgValElement = document.getElementById('time-average-value');
    
    if (!chartContainer) {
        // Retry mechanism
        setTimeout(window.initTimeManagement, 200);
        return;
    }

    // 1. OBȚINERE DATE (Din Tracker-ul Sincronizat)
    let data = {
        values: [0, 0, 0, 0, 0, 0, 0],
        labels: ['L', 'M', 'M', 'J', 'V', 'S', 'D'],
        todayIndex: new Date().getDay() === 0 ? 6 : new Date().getDay() - 1,
        today: 0,
        totalAvg: 0
    };

    if (typeof TimeTracker !== 'undefined') {
        const realData = TimeTracker.getCurrentWeekData();
        if (realData) {
            data = realData;
        }
    } else {
        console.warn("⚠️ TimeTracker not loaded yet.");
    }

    // 2. ACTUALIZARE TEXTE
    if(todayValElement) todayValElement.innerText = formatMinutes(data.today);
    if(avgValElement) avgValElement.innerText = formatMinutes(data.totalAvg);

    // 3. DESENARE CILINDRI
    chartContainer.innerHTML = ''; 
    const maxVal = Math.max(...data.values, 60); 

    data.values.forEach((minutes, index) => {
        const isToday = (index === data.todayIndex);
        const col = document.createElement('div');
        col.className = 'bar-column';
        
        const track = document.createElement('div');
        track.className = 'bar-track';
        
        const bar = document.createElement('div');
        bar.className = 'chart-bar';
        
        let heightPercent = (minutes / maxVal) * 100;
        if (heightPercent < 5 && minutes > 0) heightPercent = 5;

        // Animatie
        setTimeout(() => {
            bar.style.height = heightPercent + '%';
        }, 50);
        
        if (isToday) bar.classList.add('today');
        bar.title = `${minutes} min`;
        
        const label = document.createElement('div');
        label.className = `day-label ${isToday ? 'today' : ''}`;
        label.innerText = data.labels[index];

        col.appendChild(track);
        col.appendChild(bar);
        col.appendChild(label);
        chartContainer.appendChild(col);
    });
    
    setupDailyLimitNavigation();
};

function formatMinutes(mins) {
    if (!mins || mins <= 0) return "0m";
    if (mins < 60) return `${mins}m`;
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

function setupDailyLimitNavigation() {
    const wrapper = document.querySelector('.time-content-wrapper');
    if (!wrapper) return;
    
    const dailyLimitButton = wrapper.querySelector('.time-options-list .time-item:first-child'); 
    
    if (dailyLimitButton) {
        dailyLimitButton.style.cursor = 'pointer'; 
        dailyLimitButton.onclick = function() {
            if (typeof loadContent === 'function') {
                if (typeof switchTab === 'function') {
                    switchTab(event, 'daily_limit');
                }
                loadContent('daily_limit'); 
            }
        };
    }
}