/* frontend/time_management/time_management.script.js */

// Funcția Globală (Apelată din settings.script.js când deschizi tab-ul)
window.initTimeManagement = function() {
    console.log(">> INIT: Time Management UI Drawing...");

    const chartContainer = document.getElementById('weekly-chart');
    const todayValElement = document.getElementById('time-today-value');
    const avgValElement = document.getElementById('time-average-value');
    
    // Verificare elemente
    if (!chartContainer) {
        // Dacă HTML-ul nu e încărcat, reîncercăm puțin mai târziu
        setTimeout(window.initTimeManagement, 200);
        return;
    }

    // 1. OBȚINERE ETICHETE TRADUSE (Zilele Săptămânii)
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

    // 2. OBȚINERE DATE DIN TRACKER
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
            data.labels = dayLabels; // Ne asigurăm că etichetele sunt cele traduse
        }
    } else {
        console.warn("⚠️ TimeTracker not loaded yet.");
    }

    // 3. ACTUALIZARE TEXTE (Astăzi & Medie)
    if(todayValElement) todayValElement.innerText = formatMinutes(data.today);
    if(avgValElement) avgValElement.innerText = formatMinutes(data.totalAvg);

    // 4. DESENARE GRAFIC (CILINDRI)
    chartContainer.innerHTML = ''; 
    const maxVal = Math.max(...data.values, 60); // Scala minimă e 60 min (1h)

    data.values.forEach((minutes, index) => {
        const isToday = (index === data.todayIndex);
        
        // Coloana
        const col = document.createElement('div');
        col.className = 'bar-column';
        
        // Șina (fundalul barei)
        const track = document.createElement('div');
        track.className = 'bar-track';
        
        // Bara efectivă (colorată)
        const bar = document.createElement('div');
        bar.className = 'chart-bar';
        
        // Calcul înălțime procentuală
        let heightPercent = (minutes / maxVal) * 100;
        if (heightPercent < 5 && minutes > 0) heightPercent = 5; // Minim vizibil

        // Animație CSS
        setTimeout(() => {
            bar.style.height = heightPercent + '%';
        }, 50);
        
        if (isToday) bar.classList.add('today');
        bar.title = `${minutes} min`;
        
        // Eticheta zilei (L, M, M...)
        const label = document.createElement('div');
        label.className = `day-label ${isToday ? 'today' : ''}`;
        label.innerText = data.labels[index];

        // Asamblare
        col.appendChild(track);
        col.appendChild(bar);
        col.appendChild(label);
        chartContainer.appendChild(col);
    });
    
    // Traducere titluri statice
    if(window.LanguageProvider && window.LanguageProvider.translatePage) {
         window.LanguageProvider.translatePage();
    }
    
    // Setup Navigare către "Limită Zilnică"
    setupDailyLimitNavigation();
};

// Helper pentru formatare (ex: 90m -> 1h 30m)
function formatMinutes(mins) {
    if (!mins || mins <= 0) return "0m";
    if (mins < 60) return `${mins}m`;
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

// Navigare pe click
function setupDailyLimitNavigation() {
    const wrapper = document.querySelector('.time-content-wrapper');
    if (!wrapper) return;
    
    // Selectăm primul card (cel cu Limita Zilnică)
    const dailyLimitButton = wrapper.querySelector('.time-card:first-of-type'); 
    
    if (dailyLimitButton) {
        dailyLimitButton.style.cursor = 'pointer'; 
        dailyLimitButton.onclick = function() {
            if (typeof loadContent === 'function') {
                // Dacă avem sistem de tab-uri, îl folosim
                if (typeof switchTab === 'function') {
                    switchTab(null, 'daily_limit');
                } else {
                    loadContent('daily_limit'); 
                }
            }
        };
    }
}