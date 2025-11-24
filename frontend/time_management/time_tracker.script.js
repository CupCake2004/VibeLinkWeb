/* frontend/time_management/time_tracker.script.js */
console.log("⏳ Time Tracker: Calendar Week Mode (Mon-Sun)...");

const TimeTracker = {
    STORAGE_KEY: 'vibelink_time_data',

    init: function() {
        setInterval(() => {
            this.addMinute();
        }, 60000);
    },

    getDateKey: function(date) {
        return date.toISOString().split('T')[0]; 
    },

    addMinute: function() {
        const todayKey = this.getDateKey(new Date());
        let data = this.getAllData();

        if (!data[todayKey]) data[todayKey] = 0;
        data[todayKey] += 1;
        
        localStorage.setItem(this.STORAGE_KEY, JSON.stringify(data));
        
        if (typeof window.updateTimeUI === 'function') {
            window.updateTimeUI();
        }
    },

    getAllData: function() {
        const raw = localStorage.getItem(this.STORAGE_KEY);
        return raw ? JSON.parse(raw) : {};
    },

    // --- FIX: RETURNAM SĂPTĂMÂNA CURENTĂ (LUNI -> DUMINICĂ) ---
    getCurrentWeekData: function() {
        const allData = this.getAllData();
        const result = {
            labels: ['Lun', 'Mar', 'Mie', 'Joi', 'Vin', 'Sâm', 'Dum'], // Fix română
            values: [],
            totalAvg: 0,
            today: 0,
            todayIndex: -1
        };

        const now = new Date();
        // Aflăm ziua săptămânii (0=Dum, 1=Lun... 6=Sâm)
        let currentDay = now.getDay(); 
        // Convertim la 0=Luni ... 6=Duminică
        let jsDay = currentDay === 0 ? 6 : currentDay - 1;
        
        result.todayIndex = jsDay; // Salvăm indexul zilei curente pentru highlight

        // Găsim data de Luni a săptămânii curente
        const monday = new Date(now);
        monday.setDate(now.getDate() - jsDay); 

        let totalSum = 0;
        let daysCounted = 0;

        // Iterăm de la 0 (Luni) la 6 (Duminică)
        for (let i = 0; i < 7; i++) {
            const d = new Date(monday);
            d.setDate(monday.getDate() + i);
            
            const key = this.getDateKey(d);
            const minutes = allData[key] || 0;
            
            result.values.push(minutes);
            
            // Calculăm media doar pentru zilele care au trecut (inclusiv azi)
            if (i <= jsDay) {
                totalSum += minutes;
                daysCounted++;
                if (i === jsDay) result.today = minutes;
            }
        }

        result.totalAvg = daysCounted > 0 ? Math.round(totalSum / daysCounted) : 0;
        return result;
    }
};

TimeTracker.init();
window.TimeTracker = TimeTracker;