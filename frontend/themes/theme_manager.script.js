import { auth, db } from '../login/firebase-config.js';
import { doc, getDoc, setDoc } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";

console.log("Theme Manager: Connected to user_accessibility ♿☁️");

const ThemeProvider = {
    KEYS: {
        THEME: 'themeMode',           
        CONTRAST: 'contrastLevel',    
        FONT_SIZE: 'fontSizeLevel',   
        REDUCE_MOTION: 'reduceMotion',
        HIGHLIGHT: 'highlightActions',
        SCREEN_READER: 'screenReader' 
    },

    // Lista containerelor (Module Importate)
    MODULE_CONTAINERS: [
        'country_region', 'edit-profile', 'account_security', 'explicit_content', 
        'daily_limit', 'language', 'currency', 'preferred_emotions',
        'time_management', 'notifications', 'accessibility', 'active_status',
        'avatar', 'saved_content', 'advanced_settings', 'privacy_policy',
        'terms_conditions', 'app_permissions', 'safety_center', 'blocked_users',
        'download_data', 'about_app', 'share_app', 'app_updates',
        'report_issue', 'help', 'faq', 'activity_log', 'add_account',
        'sign_out', 'delete_account'
    ],

    currentUser: null,
    COLLECTION: 'user_accessibility',

    // --- CULORILE TALE ORIGINALE ---
    colorsLightStart: { start: [69, 104, 220], end: [176, 106, 179], cardAlpha: 0.4, icon: [69, 104, 220] },
    colorsLightTarget: { start: [25, 118, 210], end: [123, 31, 162], cardAlpha: 0.95, icon: [148, 0, 211] },
    colorsDarkStart:  { start: [26, 26, 46], end: [44, 62, 80], card: [44, 62, 80], icon: [224, 195, 252] },
    colorsDarkTarget:  { start: [17, 17, 17], end: [34, 34, 34], card: [17, 17, 17], icon: [255, 64, 129] },

    init: function() {
        try {
            this.injectSmartStyles(); // Aici reparăm vizual cardurile, săgețile și SCROLLBAR-ul
            this.loadAllLocal();
            
            if (auth) {
                onAuthStateChanged(auth, async (user) => {
                    if (user) {
                        this.currentUser = user;
                        await this.syncFromCloud();
                    } else {
                        this.currentUser = null;
                    }
                });
            }
            console.log("Theme Manager Initialized ✅");
        } catch (e) {
            console.error("Theme Manager Init Error:", e);
        }
    },

    // --- FUNCȚIE CRITICĂ: Injectează stilurile lipsă ---
    injectSmartStyles: function() {
        if (document.getElementById('accessibility-smart-style')) return;

        // 1. SELECTORI TEXT (Alb/Negru)
        const textSelectors = `
            body, p, h1, h2, h3, h4, h5, h6, 
            span, div, li, label, td, strong, b, em, small,
            input, textarea, select, button, a,
            .meta-title, .meta-desc, .settings-title,
            .modal-content, .popup-text
        `;

        // 2. SELECTORI ICONIȚE & SĂGEȚI (Culoare Brand)
        const iconSelectors = `
            i, .fas, .far, .fab, .fa, svg, .icon, 
            .arrow-icon, .fa-chevron-right, 
            .meta-icon-wrapper i,
            .settings-nav-item i,
            .check-icon
        `;

        const style = document.createElement('style');
        style.id = 'accessibility-smart-style';
        style.innerHTML = `
            /* ========================================= */
            /* 🟢 CUSTOM SCROLLBAR (DISCORD STYLE) 🟢 */
            /* ========================================= */
            
            /* Lățimea barei */
            ::-webkit-scrollbar {
                width: 8px;
                height: 8px;
            }

            /* Fundalul pistei (Track) */
            ::-webkit-scrollbar-track {
                background: rgba(0, 0, 0, 0.1); 
                border-radius: 4px;
            }

            /* Butonul de scroll (Thumb) */
            ::-webkit-scrollbar-thumb {
                background: var(--nav-icon-active); /* Culoarea dinamică a temei */
                border-radius: 4px;
                opacity: 0.8;
            }

            /* Hover pe scrollbar */
            ::-webkit-scrollbar-thumb:hover {
                background: var(--text-main); /* Se face culoarea textului la hover */
                opacity: 0.6;
            }

            /* ========================================= */
            /* 🟢 SCROLL ENABLED: GLOBAL 🟢 */
            /* ========================================= */
            html {
                overflow-y: auto !important; /* Permite scroll vertical */
                overflow-x: hidden !important; /* Blochează scroll orizontal */
            }
            
            body {
                width: 100% !important;
                min-height: 100vh !important;
                margin: 0 !important;
                padding: 0 !important;
                overflow-x: hidden !important;
            }

            /* ========================================= */
            /* 1. REPARAT CARDURI MENIU (Să arate a carduri) */
            /* ========================================= */
            .settings-nav-item {
                background-color: rgba(255, 255, 255, 0.15) !important; /* Fundal vizibil */
                border: 1px solid rgba(255, 255, 255, 0.3) !important;  /* Bordură vizibilă */
                border-radius: 12px !important;
                backdrop-filter: blur(10px) !important;
                margin-bottom: 8px !important;
                box-shadow: 0 4px 6px rgba(0,0,0,0.05) !important;
            }

            /* ========================================= */
            /* 2. REPARAT SĂGEȚILE (Culoare Brand) */
            /* ========================================= */
            .settings-nav-item::after {
                /* Forțăm culoarea variabilei de iconițe */
                color: var(--nav-icon-active) !important; 
                opacity: 1 !important; /* Să fie complet vizibile */
            }
            .meta-box .arrow-icon {
                color: var(--nav-icon-active) !important;
                opacity: 1 !important;
            }

            /* ========================================= */
            /* 3. LOGICA TEXT vs ICONIȚE */
            /* ========================================= */
            
            /* TEXT -> Alb/Negru */
            ${textSelectors} {
                color: var(--text-main);
                transition: color 0.3s ease;
            }

            /* MODULE -> Text Forțat Alb/Negru */
            ${this.MODULE_CONTAINERS.map(id => `#${id} :not(i):not(.icon)`).join(',\n')} {
                color: var(--text-main) !important;
            }

            /* ICONIȚE -> Culoare Brand (Mov/Albastru) */
            ${iconSelectors} {
                color: var(--nav-icon-active) !important;
                fill: var(--nav-icon-active) !important;
            }

            /* PLACEHOLDERS */
            ::placeholder, input::placeholder {
                color: var(--text-main) !important;
                opacity: 0.6;
            }
            
            /* Input Focus */
            input:focus, textarea:focus, select:focus {
                border-color: var(--nav-icon-active) !important;
                color: var(--text-main) !important;
            }
        `;
        document.head.appendChild(style);
        console.log("🎨 Smart Styles Injected: Custom Scrollbar, Cards & Colors");
    },

    // --- LOGICĂ FIREBASE ---
    saveSettingToCloud: async function(key, value) {
        if (!this.currentUser || !db) return;
        try {
            const docRef = doc(db, this.COLLECTION, this.currentUser.uid);
            await setDoc(docRef, { [key]: value, last_updated: new Date() }, { merge: true });
        } catch (e) { console.error("Eroare salvare:", e); }
    },

    syncFromCloud: async function() {
        if (!this.currentUser || !db) return;
        try {
            const docRef = doc(db, this.COLLECTION, this.currentUser.uid);
            const docSnap = await getDoc(docRef);
            if (docSnap.exists()) {
                const data = docSnap.data();
                if (data.themeMode) this.setThemeMode(data.themeMode, false);
                if (data.contrastLevel) this.setContrast(data.contrastLevel, false);
                if (data.fontSizeLevel) this.setFontSize(data.fontSizeLevel, false);
                if (data.reduceMotion !== undefined) this.setReduceMotion(data.reduceMotion, false);
                if (data.highlightActions !== undefined) this.setHighlightActions(data.highlightActions, false);
                if (data.screenReader !== undefined) this.setScreenReader(data.screenReader, false);
            }
        } catch (e) { console.error("Eroare sync:", e); }
    },

    // --- HELPER LOCAL ---
    loadAllLocal: function() {
        this.loadTheme();
        this.loadContrast();
        this.loadFontSize();
        this.loadMotion();
        this.loadHighlight();
    },

    lerp: function(start, end, t) { return start + (end - start) * t; },

    // --- SETĂRI ---

    // 1. THEME
    loadTheme: function() {
        const savedTheme = localStorage.getItem(this.KEYS.THEME);
        if (savedTheme === 'dark') document.documentElement.setAttribute('data-theme', 'dark');
        else document.documentElement.removeAttribute('data-theme');
        this.loadContrast(); 
    },
    setThemeMode: function(mode, saveToCloud = true) {
        if (mode === 'dark') {
            document.documentElement.setAttribute('data-theme', 'dark');
            localStorage.setItem(this.KEYS.THEME, 'dark');
        } else {
            document.documentElement.removeAttribute('data-theme');
            localStorage.setItem(this.KEYS.THEME, 'light');
        }
        
        const themeIcon = document.getElementById('theme-toggle-icon');
        if (themeIcon) {
            themeIcon.className = mode === 'dark' ? 'fa-solid fa-moon' : 'fa-solid fa-sun';
        }

        this.loadContrast(); 
        if (saveToCloud) this.saveSettingToCloud('themeMode', mode);
    },
    toggleTheme: function(forceDark) {
        let isDark = false;
        if (typeof forceDark === 'boolean') {
            isDark = forceDark;
        } else {
            const currentAttr = document.documentElement.getAttribute('data-theme');
            isDark = (currentAttr !== 'dark');
        }
        this.setThemeMode(isDark ? 'dark' : 'light');
    },

    // 2. CONTRAST (Definește --text-main și --nav-icon-active)
    loadContrast: function() {
        const val = localStorage.getItem(this.KEYS.CONTRAST) || '0';
        this.applyContrast(val);
    },
    setContrast: function(value, saveToCloud = true) {
        localStorage.setItem(this.KEYS.CONTRAST, value);
        this.applyContrast(value);
        if (saveToCloud) this.saveSettingToCloud('contrastLevel', value);
    },
    applyContrast: function(value) {
        let sliderVal = parseInt(value);
        if (isNaN(sliderVal)) sliderVal = 0;
        const t = sliderVal / 50; 

        const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
        const startSet = isDark ? this.colorsDarkStart : this.colorsLightStart;
        const targetSet = isDark ? this.colorsDarkTarget : this.colorsLightTarget;

        const r1 = this.lerp(startSet.start[0], targetSet.start[0], t);
        const g1 = this.lerp(startSet.start[1], targetSet.start[1], t);
        const b1 = this.lerp(startSet.start[2], targetSet.start[2], t);
        const r2 = this.lerp(startSet.end[0], targetSet.end[0], t);
        const g2 = this.lerp(startSet.end[1], targetSet.end[1], t);
        const b2 = this.lerp(startSet.end[2], targetSet.end[2], t);

        let cardColorString;
        if (isDark) {
            const rc = this.lerp(startSet.card[0], targetSet.card[0], t);
            const gc = this.lerp(startSet.card[1], targetSet.card[1], t);
            const bc = this.lerp(startSet.card[2], targetSet.card[2], t);
            cardColorString = `rgb(${rc}, ${gc}, ${bc})`;
        } else {
            const alpha = this.lerp(startSet.cardAlpha, targetSet.cardAlpha, t);
            cardColorString = `rgba(255, 255, 255, ${alpha})`;
        }

        // CALCUL CULOARE ICONIȚE
        const ri = this.lerp(startSet.icon[0], targetSet.icon[0], t);
        const gi = this.lerp(startSet.icon[1], targetSet.icon[1], t);
        const bi = this.lerp(startSet.icon[2], targetSet.icon[2], t);

        const root = document.documentElement.style;
        root.setProperty('--bg-gradient-start', `rgb(${r1}, ${g1}, ${b1})`);
        root.setProperty('--bg-gradient-end', `rgb(${r2}, ${g2}, ${b2})`);
        root.setProperty('--card-bg', cardColorString);
        
        // Variabila pentru ICONIȚE
        root.setProperty('--nav-icon-active', `rgb(${ri}, ${gi}, ${bi})`); 
        
        // Variabila pentru TEXT
        root.setProperty('--text-main', isDark ? '#ffffff' : '#000000');
    },

    // 3. FONT SIZE, MOTION, HIGHLIGHT, READER
    loadFontSize: function() { const val = localStorage.getItem(this.KEYS.FONT_SIZE) || '0'; this.applyFontSize(val); },
    setFontSize: function(value, saveToCloud = true) { localStorage.setItem(this.KEYS.FONT_SIZE, value); this.applyFontSize(value); if (saveToCloud) this.saveSettingToCloud('fontSizeLevel', value); },
    
    applyFontSize: function(value) {
        let intVal = parseInt(value); if (isNaN(intVal)) intVal = 0;
        const zoomFactor = 1 + (intVal * 0.0015);
        let padding = 22 - (intVal * 0.1); if (padding < 10) padding = 10;
        const root = document.documentElement.style;
        root.setProperty('--app-zoom', zoomFactor);
        root.setProperty('--dynamic-card-padding', `${padding}px`);
        
        // --- FIX PENTRU ZOOM ---
        document.body.style.zoom = zoomFactor;
        
        // Am scos condiția care bloca overflow-ul pe mobil. 
        // Acum scroll-ul e gestionat de injectSmartStyles
    },
    
    loadMotion: function() { const isReduce = localStorage.getItem(this.KEYS.REDUCE_MOTION) === 'true'; this.applyMotion(isReduce); },
    setReduceMotion: function(isReduce, saveToCloud = true) { localStorage.setItem(this.KEYS.REDUCE_MOTION, isReduce); this.applyMotion(isReduce); if (saveToCloud) this.saveSettingToCloud('reduceMotion', isReduce); },
    applyMotion: function(disable) { if (disable) document.body.classList.add('reduce-motion'); else document.body.classList.remove('reduce-motion'); },
    loadHighlight: function() { const isHighlight = localStorage.getItem(this.KEYS.HIGHLIGHT) === 'true'; this.applyHighlight(isHighlight); },
    setHighlightActions: function(isActive, saveToCloud = true) { localStorage.setItem(this.KEYS.HIGHLIGHT, isActive); this.applyHighlight(isActive); if (saveToCloud) this.saveSettingToCloud('highlightActions', isActive); },
    applyHighlight: function(active) { if (active) document.body.classList.add('highlight-mode'); else document.body.classList.remove('highlight-mode'); },
    setScreenReader: function(isActive, saveToCloud = true) { localStorage.setItem(this.KEYS.SCREEN_READER, isActive); if (saveToCloud) this.saveSettingToCloud('screenReader', isActive); }
};

if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', () => ThemeProvider.init()); } else { ThemeProvider.init(); }
window.ThemeProvider = ThemeProvider;