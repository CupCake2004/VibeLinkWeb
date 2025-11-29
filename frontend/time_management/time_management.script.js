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
        todayIndex: new Date().getDay() === 0 ? 6 : new Date().getDay() - 1, // 0=Duminica -> 6
        today: 0,
        totalAvg: 0
    };

    // Verificăm dacă TimeTracker-ul tău este încărcat
    if (typeof TimeTracker !== 'undefined') {
        console.log("✅ TimeTracker găsit. Folosesc date reale.");
        const realData = TimeTracker.getCurrentWeekData();
        // Ne asigurăm că structura e compatibilă
        if (realData) {
            data = realData;
        }
    } else {
        console.warn("⚠️ TimeTracker lipsă. Afișez date demo temporar.");
        // Date demo DOAR dacă nu s-a încărcat logica, ca să nu vezi gol
        data.values = [45, 120, 90, 60, 15, 0, 0]; 
        data.today = data.values[data.todayIndex];
        data.totalAvg = Math.round(data.values.reduce((a,b)=>a+b,0)/7);
    }

    // 2. ACTUALIZARE TEXTE
    if(todayValElement) todayValElement.innerText = formatMinutes(data.today);
    if(avgValElement) avgValElement.innerText = formatMinutes(data.totalAvg);

    // 3. DESENARE CILINDRI (Folosind structura ta CSS)
    chartContainer.innerHTML = ''; // Curățăm
    
    // Maximul pentru scară (minim 60 min ca să arate bine)
    const maxVal = Math.max(...data.values, 60); 

    data.values.forEach((minutes, index) => {
        const isToday = (index === data.todayIndex);
        
        // Container Coloană
        const col = document.createElement('div');
        col.className = 'bar-column';

        // Track (Fundalul barei - țeava goală)
        const track = document.createElement('div');
        track.className = 'bar-track';

        // Bara Colorată (Lichidul)
        const bar = document.createElement('div');
        bar.className = 'chart-bar';
        
        // Calculăm înălțimea (relativ la 160px max-height din CSS sau procentual)
        // Folosim procentual pentru simplitate, CSS-ul o limitează cu max-height
        let heightPercent = (minutes / maxVal) * 100;
        if (heightPercent > 100) heightPercent = 100;
        
        // Ca să se vadă măcar puțin baza cilindrului dacă e 0
        if (heightPercent < 5 && minutes > 0) heightPercent = 5;

        // Animăm înălțimea
        setTimeout(() => {
            bar.style.height = heightPercent + '%';
        }, 50);
        
        if (isToday) bar.classList.add('today');

        // Tooltip
        bar.title = `${minutes} min`;

        // Eticheta (L, M, M...)
        const label = document.createElement('div');
        label.className = `day-label ${isToday ? 'today' : ''}`;
        label.innerText = data.labels[index];

        // ASAMBLARE:
        // .bar-column
        //    |-- .bar-track
        //    |-- .chart-bar (peste track, controlat din CSS cu absolute bottom)
        //    |-- .day-label
        col.appendChild(track);
        col.appendChild(bar);
        col.appendChild(label);
        
        chartContainer.appendChild(col);
    });
};

// Helper Formater (ex: 1h 30m)
function formatMinutes(mins) {
    if (!mins || mins <= 0) return "0m";
    if (mins < 60) return `${mins}m`;
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return m > 0 ? `${h}h ${m}m` : `${h}h`;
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
}