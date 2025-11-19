/* frontend/themes/theme_manager.script.js */
/* MANAGERUL DE TEME ȘI ACCESIBILITATE */

const ThemeProvider = {
    // Chei pentru LocalStorage (Memoria browserului)
    KEYS: {
        THEME: 'themeMode',           // 'light', 'dark'
        CONTRAST: 'contrastLevel',    // 100 (normal) -> 200 (max)
        FONT_SIZE: 'fontSizeLevel',   // 100 (normal) -> 150 (max)
        REDUCE_MOTION: 'reduceMotion',// 'true'/'false'
        HIGHLIGHT: 'highlightActions',// 'true'/'false'
        SCREEN_READER: 'screenReader' // 'true'/'false'
    },

    // 1. INIȚIALIZARE (Rulează când se deschide pagina)
    init: function() {
        console.log("🚀 ThemeProvider: Inițializez setările...");
        
        this.loadTheme();
        this.loadContrast();
        this.loadFontSize();
        this.loadMotion();
        this.loadHighlight();
    },

    // --- A. LOGICA DARK MODE ---
    loadTheme: function() {
        const savedTheme = localStorage.getItem(this.KEYS.THEME);
        // Dacă e salvat 'dark', îl aplicăm. Altfel rămâne default (light).
        if (savedTheme === 'dark') {
            document.documentElement.setAttribute('data-theme', 'dark');
        } else {
            document.documentElement.removeAttribute('data-theme');
        }
    },

    toggleTheme: function() {
        const current = document.documentElement.getAttribute('data-theme');
        if (current === 'dark') {
            // Trecem pe Light
            document.documentElement.removeAttribute('data-theme');
            localStorage.setItem(this.KEYS.THEME, 'light');
            console.log("☀️ Mod Luminos Activat");
        } else {
            // Trecem pe Dark
            document.documentElement.setAttribute('data-theme', 'dark');
            localStorage.setItem(this.KEYS.THEME, 'dark');
            console.log("🌑 Mod Întunecat Activat");
        }
    },

    // --- B. LOGICA CONTRAST (Slider) ---
    loadContrast: function() {
        const val = localStorage.getItem(this.KEYS.CONTRAST) || '100';
        this.applyContrast(val);
    },

    setContrast: function(value) {
        localStorage.setItem(this.KEYS.CONTRAST, value);
        this.applyContrast(value);
    },

    applyContrast: function(value) {
        // Aplicăm un filtru CSS pe tot corpul paginii
        document.body.style.filter = `contrast(${value}%)`;
    },

    // --- C. LOGICA MĂRIME FONT (Slider) ---
    loadFontSize: function() {
        const val = localStorage.getItem(this.KEYS.FONT_SIZE) || '100';
        this.applyFontSize(val);
    },

    setFontSize: function(value) {
        localStorage.setItem(this.KEYS.FONT_SIZE, value);
        this.applyFontSize(value);
    },

    applyFontSize: function(value) {
        // Mărim totul procentual (Zoom)
        document.body.style.zoom = `${value}%`;
    },

    // --- D. REDUCE MOTION (Switch) ---
    loadMotion: function() {
        const isReduce = localStorage.getItem(this.KEYS.REDUCE_MOTION) === 'true';
        this.applyMotion(isReduce);
    },

    setReduceMotion: function(isReduce) {
        localStorage.setItem(this.KEYS.REDUCE_MOTION, isReduce);
        this.applyMotion(isReduce);
    },

    applyMotion: function(disable) {
        if (disable) {
            // Injectăm stiluri care opresc animațiile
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

    // --- E. HIGHLIGHT ACTIONS (Switch) ---
    loadHighlight: function() {
        const isHighlight = localStorage.getItem(this.KEYS.HIGHLIGHT) === 'true';
        this.applyHighlight(isHighlight);
    },

    setHighlightActions: function(isActive) {
        localStorage.setItem(this.KEYS.HIGHLIGHT, isActive);
        this.applyHighlight(isActive);
    },

    applyHighlight: function(active) {
        if (active) {
            document.body.classList.add('highlight-mode');
        } else {
            document.body.classList.remove('highlight-mode');
        }
    }
};

// Pornim motorul automat
document.addEventListener('DOMContentLoaded', () => {
    ThemeProvider.init();
});

// Exportăm global ca să poată fi apelat din alte scripturi
window.ThemeProvider = ThemeProvider;