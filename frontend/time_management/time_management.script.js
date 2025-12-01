console.log("Time Management: Real Data + Cylinder UI 📊");

// Funcția Globală (Apelată din settings.script.js)
window.initTimeManagement = function() {
    console.log(">> INIT: Calculare date și desenare...");

    const chartContainer = document.getElementById('weekly-chart');
    const todayValElement = document.getElementById('time-today-value');
    const avgValElement = document.getElementById('time-average-value');
    
    if (!chartContainer) return;

    // 1. OBȚINERE DATE (LOGICA REALĂ)
    let data = {
        values: [0, 0, 0, 0, 0, 0, 0],
        labels: ['L', 'M', 'M', 'J', 'V', 'S', 'D'],
        todayIndex: new Date().getDay() === 0 ? 6 : new Date().getDay() - 1,
        today: 0,
        totalAvg: 0
    };

    // Verificăm dacă TimeTracker-ul tău este încărcat
    if (typeof TimeTracker !== 'undefined') {
        console.log("✅ TimeTracker găsit. Folosesc date reale.");
        const realData = TimeTracker.getCurrentWeekData();
        if (realData) {
            data = realData;
        }
    } else {
        console.warn("⚠️ TimeTracker lipsă. Afișez date demo temporar.");
        data.values = [45, 120, 90, 60, 15, 0, 0]; 
        data.today = data.values[data.todayIndex];
        data.totalAvg = Math.round(data.values.reduce((a,b)=>a+b,0)/7);
    }

    // 2. ACTUALIZARE TEXTE
    if(todayValElement) todayValElement.innerText = formatMinutes(data.today);
    if(avgValElement) avgValElement.innerText = formatMinutes(data.totalAvg);

    // 3. DESENARE CILINDRI (Grafic)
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
    
    // 4. ATRIBUIE FUNCȚIA DE NAVIGARE PE BUTOANE
    setupDailyLimitNavigation();
};

// Helper Formater
function formatMinutes(mins) {
    if (!mins || mins <= 0) return "0m";
    if (mins < 60) return `${mins}m`;
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

// Funcție dedicată navigării (FIX VIZIBILITATE & CLICK)
function setupDailyLimitNavigation() {
    // Începem căutarea de la wrapper-ul principal al conținutului Time Management
    const wrapper = document.querySelector('.time-content-wrapper');
    if (!wrapper) {
        console.error("Nu s-a putut găsi wrapper-ul principal al secțiunii Timp Petrecut.");
        return;
    }
    
    // 1. SELECTARE BUTON "Limită zilnică" (primul .time-item)
    // Vom selecta primul .time-item din lista de opțiuni:
    const dailyLimitButton = wrapper.querySelector('.time-options-list .time-item:first-child'); 
    
    if (dailyLimitButton) {
        dailyLimitButton.style.cursor = 'pointer'; 
        
        // 2. ATAȘARE HANDLER
        dailyLimitButton.onclick = function() {
            // Presupunem că ecranul următor are ID-ul 'daily_limit'
            if (typeof loadContent === 'function') {
                console.log(">> NAV: Încărcare ecran 'daily_limit'");
                
                // Schimbăm tab-ul din sidebar și încărcăm conținutul
                if (typeof switchTab === 'function') {
                    // Simulează click-ul pe elementul 'Limită zilnică' din meniul setărilor
                    switchTab(event, 'daily_limit');
                }
                loadContent('daily_limit'); 
            } else {
                console.error("Eroare de navigare: loadContent nu este definit global în settings.script.js.");
            }
        };
    } else {
        console.warn("Nu s-a găsit butonul 'Limită zilnică' pentru a atașa click-ul.");
    }
}

// Funcții Setări (Sleep Mode etc.)
window.toggleSleepMode = function(checked) {
    console.log("Sleep mode:", checked);
    localStorage.setItem('sleepMode', checked);
};

// Inițializare setări UI
function loadSettings() {
    const sleep = localStorage.getItem('sleepMode') === 'true';
    const toggle = document.getElementById('sleep-mode-toggle');
    if(toggle) toggle.checked = sleep;
    
    // Asigurăm că navigarea este setată când se încarcă setările
    // setupDailyLimitNavigation(); // Nu mai e nevoie aici, e în initTimeManagement
}