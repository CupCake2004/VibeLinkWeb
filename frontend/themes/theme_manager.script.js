/* frontend/themes/theme_manager.script.js */
/* LOGICA FINALĂ: Gradient, Opacitate Carduri + INTERPOLARE CULOARE ICONIȚE (BLUE -> PURPLE) */

const ThemeProvider = {
    KEYS: {
        THEME: 'themeMode',           
        CONTRAST: 'contrastLevel',    
        FONT_SIZE: 'fontSizeLevel',   
        REDUCE_MOTION: 'reduceMotion',
        HIGHLIGHT: 'highlightActions',
        SCREEN_READER: 'screenReader' 
    },

    // --- DEFINIRE CULORI (RGB ARRAY) ---
    
    // 1. LIGHT MODE
    colorsLightStart: { 
        start: [69, 104, 220],   // #4568DC (Albastru - Gradient Start)
        end: [176, 106, 179],    // #B06AB3 (Roz - Gradient End)
        cardAlpha: 0.4,          // Sticlă
        icon: [69, 104, 220]     // START ICON: Albastru (#4568DC)
    },
    colorsLightTarget: { 
        start: [25, 118, 210],   // Gradientul se închide puțin
        end: [123, 31, 162], 
        cardAlpha: 0.95,         // Devine Opac (Alb)
        
        // --- MODIFICAREA TA AICI: MOVALIU ---
        // Când contrastul e maxim, iconița devine MOV ÎNCHIS/VIOLET
        icon: [148, 0, 211]      // TARGET ICON: Mov (#9400D3)
    },

    // 2. DARK MODE
    colorsDarkStart:  { 
        start: [26, 26, 46],     // #1A1A2E
        end: [44, 62, 80],       // #2C3E50
        card: [44, 62, 80],      // Solid
        icon: [224, 195, 252]    // START ICON: Mov Deschis (#E0C3FC)
    },
    colorsDarkTarget:  { 
        start: [17, 17, 17],     // #111111
        end: [34, 34, 34], 
        card: [17, 17, 17],
        icon: [255, 64, 129]     // TARGET ICON: Roz-Roșu Vibrant (#FF4081)
    },

    init: function() {
        this.loadTheme();
        this.loadContrast();
        this.loadFontSize();
        this.loadMotion();
        this.loadHighlight();
    },

    // --- UTILS ---
    lerp: function(start, end, t) {
        return start + (end - start) * t;
    },

    // --- DARK MODE ---
    loadTheme: function() {
        const savedTheme = localStorage.getItem(this.KEYS.THEME);
        if (savedTheme === 'dark') {
            document.documentElement.setAttribute('data-theme', 'dark');
        } else {
            document.documentElement.removeAttribute('data-theme');
        }
    },
    toggleTheme: function() {
        const currentAttr = document.documentElement.getAttribute('data-theme');
        if (currentAttr === 'dark') {
            document.documentElement.removeAttribute('data-theme');
            localStorage.setItem(this.KEYS.THEME, 'light');
        } else {
            document.documentElement.setAttribute('data-theme', 'dark');
            localStorage.setItem(this.KEYS.THEME, 'dark');
        }
        this.loadContrast(); // Recalculăm culorile instant
    },

    // --- CONTRAST CALCULATION (Creierul Culorilor) ---
    loadContrast: function() {
        const val = localStorage.getItem(this.KEYS.CONTRAST) || '0';
        this.applyContrast(val);
    },
    setContrast: function(value) {
        localStorage.setItem(this.KEYS.CONTRAST, value);
        this.applyContrast(value);
    },
    
    applyContrast: function(value) {
        const sliderVal = parseInt(value); // 0 la 50
        const t = sliderVal / 50; 

        const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
        
        // Alegem setul de culori (Light sau Dark)
        const startSet = isDark ? this.colorsDarkStart : this.colorsLightStart;
        const targetSet = isDark ? this.colorsDarkTarget : this.colorsLightTarget;

        // 1. Gradient Start
        const r1 = this.lerp(startSet.start[0], targetSet.start[0], t);
        const g1 = this.lerp(startSet.start[1], targetSet.start[1], t);
        const b1 = this.lerp(startSet.start[2], targetSet.start[2], t);

        // 2. Gradient End
        const r2 = this.lerp(startSet.end[0], targetSet.end[0], t);
        const g2 = this.lerp(startSet.end[1], targetSet.end[1], t);
        const b2 = this.lerp(startSet.end[2], targetSet.end[2], t);

        // 3. Carduri (Culoare + Opacitate)
        let cardColorString;
        if (isDark) {
            // Dark: Interpolăm culoarea solidă
            const rc = this.lerp(startSet.card[0], targetSet.card[0], t);
            const gc = this.lerp(startSet.card[1], targetSet.card[1], t);
            const bc = this.lerp(startSet.card[2], targetSet.card[2], t);
            cardColorString = `rgb(${rc}, ${gc}, ${bc})`;
        } else {
            // Light: Interpolăm opacitatea (0.4 -> 0.95)
            const alpha = this.lerp(startSet.cardAlpha, targetSet.cardAlpha, t);
            cardColorString = `rgba(255, 255, 255, ${alpha})`;
        }

        // 4. ICONIȚE (Aici se întâmplă schimbarea Albastru -> Mov)
        const ri = this.lerp(startSet.icon[0], targetSet.icon[0], t);
        const gi = this.lerp(startSet.icon[1], targetSet.icon[1], t);
        const bi = this.lerp(startSet.icon[2], targetSet.icon[2], t);

        // --- UPDATE CSS ---
        const root = document.documentElement.style;
        
        // Setăm gradientul
        root.setProperty('--bg-gradient-start', `rgb(${r1}, ${g1}, ${b1})`);
        root.setProperty('--bg-gradient-end', `rgb(${r2}, ${g2}, ${b2})`);
        
        // Setăm cardul
        root.setProperty('--card-bg', cardColorString);
        
        // Setăm iconițele (Butoane, Switch-uri, Iconițe meniu)
        root.setProperty('--nav-icon-active', `rgb(${ri}, ${gi}, ${bi})`); 

        console.log(`Contrast: ${t.toFixed(2)} | Icon RGB: ${ri.toFixed(0)}, ${gi.toFixed(0)}, ${bi.toFixed(0)}`);
    },

    // --- ALTELE ---
    loadFontSize: function() { const val = localStorage.getItem(this.KEYS.FONT_SIZE) || '0'; this.applyFontSize(val); },
    setFontSize: function(value) { localStorage.setItem(this.KEYS.FONT_SIZE, value); this.applyFontSize(value); },
    applyFontSize: function(value) {
        // FORMULA NOUĂ DE ZOOM:
        // 0   => 100% (Normal - Startul tău)
        // 100 => 180% (Mărire puternică)
        
        const zoom = 125 + (parseInt(value) * 0.2); 
        
        document.body.style.zoom = `${zoom}%`;
        console.log(`Font Zoom: ${zoom}%`);
    },

    loadMotion: function() { const isReduce = localStorage.getItem(this.KEYS.REDUCE_MOTION) === 'true'; this.applyMotion(isReduce); },
    setReduceMotion: function(isReduce) { localStorage.setItem(this.KEYS.REDUCE_MOTION, isReduce); this.applyMotion(isReduce); },
    applyMotion: function(disable) {
        if (disable) {
            document.body.classList.add('reduce-motion');
            if (!document.getElementById('motion-blocker')) {
                const style = document.createElement('style');
                style.id = 'motion-blocker';
                style.innerHTML = `* { transition: none !important; animation: none !important; }`;
                document.head.appendChild(style);
            }
        } else {
            document.body.classList.remove('reduce-motion');
            const block = document.getElementById('motion-blocker');
            if(block) block.remove();
        }
    },

    loadHighlight: function() { const isHighlight = localStorage.getItem(this.KEYS.HIGHLIGHT) === 'true'; this.applyHighlight(isHighlight); },
    setHighlightActions: function(isActive) { localStorage.setItem(this.KEYS.HIGHLIGHT, isActive); this.applyHighlight(isActive); },
    applyHighlight: function(active) {
        if (active) document.body.classList.add('highlight-mode');
        else document.body.classList.remove('highlight-mode');
    }
};

document.addEventListener('DOMContentLoaded', () => { ThemeProvider.init(); });
window.ThemeProvider = ThemeProvider;