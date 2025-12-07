/* frontend/time_management/time_management.script.js */

window.initTimeManagement = function() {
    console.log(">> INIT: Time Management UI Drawing...");

    const chartContainer = document.getElementById('weekly-chart');
    const todayValElement = document.getElementById('time-today-value');
    const avgValElement = document.getElementById('time-average-value');
    
    // Verificare elemente
    if (!chartContainer) {
        setTimeout(window.initTimeManagement, 200);
        return;
    }

    // 1. ETICHETE
    const lp = window.LanguageProvider;
    const dayLabels = [
        (lp && lp.getText('day_mo')) || 'M',
        (lp && lp.getText('day_tu')) || 'T',
        (lp && lp.getText('day_we')) || 'W',
        (lp && lp.getText('day_th')) || 'T',
        (lp && lp.getText('day_fr')) || 'F',
        (lp && lp.getText('day_sa')) || 'S',
        (lp && lp.getText('day_su')) || 'S'
    ];

    // 2. DATE TRACKER
    let data = {
        values: [0, 0, 0, 0, 0, 0, 0],
        labels: dayLabels, 
        todayIndex: new Date().getDay() === 0 ? 6 : new Date().getDay() - 1,
        today: 0,
        totalAvg: 0
    };

    if (typeof window.TimeTracker !== 'undefined') {
        const realData = window.TimeTracker.getCurrentWeekData();
        if (realData) {
            data = realData;
            data.labels = dayLabels; 
        }
    } else {
        console.warn("⚠️ TimeTracker not loaded yet.");
    }

    // 3. ACTUALIZARE TEXTE
    if(todayValElement) todayValElement.innerText = formatMinutes(data.today);
    if(avgValElement) avgValElement.innerText = formatMinutes(data.totalAvg);

    // 4. GRAFIC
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

        setTimeout(() => { bar.style.height = heightPercent + '%'; }, 50);
        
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
    
    if(window.LanguageProvider && window.LanguageProvider.translatePage) {
         window.LanguageProvider.translatePage();
    }
    
    // --- AICI SE FACE LEGĂTURA ---
    setupDailyLimitNavigation();
};

function formatMinutes(mins) {
    if (!mins || mins <= 0) return "0m";
    if (mins < 60) return `${mins}m`;
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

// === NAVIGARE CĂTRE LIMITA ZILNICĂ ===
function setupDailyLimitNavigation() {
    // Selectăm primul element .time-item (acela este Limita Zilnică în HTML-ul tău)
    const timeItems = document.querySelectorAll('.time-item');
    const dailyLimitRow = timeItems[0]; 

    if (dailyLimitRow) {
        console.log("✅ Buton Limită Zilnică găsit. Atașez click listener.");
        
        dailyLimitRow.style.cursor = 'pointer'; 
        
        dailyLimitRow.onclick = function() {
            console.log("🖱️ Click pe Limită Zilnică!");
            
            // Folosim loadSettingsModule (pentru Overlay)
            if (typeof window.loadSettingsModule === 'function') {
                window.loadSettingsModule('daily_limit');
            } else {
                console.error("❌ Eroare: Nu găsesc funcția loadSettingsModule!");
            }
        };
    } else {
        console.error("❌ Nu am găsit rândul cu Limita Zilnică (.time-item)!");
    }
}