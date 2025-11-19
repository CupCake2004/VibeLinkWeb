// accessibility.script.js
console.log("Accessibility Module Logic Loaded ♿");

/*
 * FOLOSIM EVENT DELEGATION
 * Deoarece HTML-ul este injectat dinamic, nu putem pune listeneri direct pe ID-uri
 * care poate nu există încă. Ascultăm tot documentul.
 */

// 1. Ascultăm pentru CLICK-uri și SCHIMBĂRI (Switch-uri)
document.body.addEventListener('change', function(event) {
    const targetId = event.target.id;

    // --- DARK MODE ---
    if (targetId === 'acc-dark-mode-toggle') {
        console.log("🎚️ Dark Mode Toggle");
        if (typeof ThemeProvider !== 'undefined') {
            ThemeProvider.toggleTheme(); // Apelăm funcția din Manager
        } else {
            console.error("Eroare: ThemeProvider nu este încărcat!");
        }
    }

    // --- SCREEN READER ---
    if (targetId === 'acc-screen-reader') {
        const isChecked = event.target.checked;
        localStorage.setItem(ThemeProvider.KEYS.SCREEN_READER, isChecked);
        console.log("Screen Reader:", isChecked);
    }

    // --- REDUCE MOTION ---
    if (targetId === 'acc-reduce-motion') {
        const isChecked = event.target.checked;
        if (typeof ThemeProvider !== 'undefined') {
            ThemeProvider.setReduceMotion(isChecked);
        }
    }

    // --- HIGHLIGHT ACTIONS ---
    if (targetId === 'acc-highlight-actions') {
        const isChecked = event.target.checked;
        if (typeof ThemeProvider !== 'undefined') {
            ThemeProvider.setHighlightActions(isChecked);
        }
    }
});

// 2. Ascultăm pentru INPUT (Slidere - Sliderul trimite evenimente în timp ce tragi de el)
document.body.addEventListener('input', function(event) {
    const targetId = event.target.id;

    // --- FONT SIZE ---
    if (targetId === 'font-size-slider') {
        const val = event.target.value;
        // Actualizăm textul de lângă slider
        const label = document.getElementById('font-size-value');
        if(label) label.innerText = val + '%';
        
        // Apelăm Managerul
        if (typeof ThemeProvider !== 'undefined') {
            ThemeProvider.setFontSize(val);
        }
    }

    // --- CONTRAST ---
    if (targetId === 'contrast-slider') {
        const val = event.target.value;
        // Actualizăm textul
        const label = document.getElementById('contrast-value');
        if(label) label.innerText = (val === '100') ? 'Normal' : '+' + (val - 100) + '%';
        
        // Apelăm Managerul
        if (typeof ThemeProvider !== 'undefined') {
            ThemeProvider.setContrast(val);
        }
    }
});

// 3. Sincronizare Vizuală (Când se încarcă pagina, punem butoanele cum trebuie)
// Rulăm asta cu un mic delay ca să fim siguri că HTML-ul e desenat
setTimeout(() => {
    if (typeof ThemeProvider === 'undefined') return;

    // Dark Mode
    const dmToggle = document.getElementById('acc-dark-mode-toggle');
    if(dmToggle) {
        const currentTheme = localStorage.getItem(ThemeProvider.KEYS.THEME);
        dmToggle.checked = (currentTheme === 'dark');
    }

    // Reduce Motion
    const rmToggle = document.getElementById('acc-reduce-motion');
    if(rmToggle) {
        rmToggle.checked = (localStorage.getItem(ThemeProvider.KEYS.REDUCE_MOTION) === 'true');
    }

    // Highlight
    const hlToggle = document.getElementById('acc-highlight-actions');
    if(hlToggle) {
        hlToggle.checked = (localStorage.getItem(ThemeProvider.KEYS.HIGHLIGHT) === 'true');
    }

    // Font Size
    const fsSlider = document.getElementById('font-size-slider');
    if(fsSlider) {
        const savedFont = localStorage.getItem(ThemeProvider.KEYS.FONT_SIZE) || '100';
        fsSlider.value = savedFont;
        const label = document.getElementById('font-size-value');
        if(label) label.innerText = savedFont + '%';
    }

    // Contrast
    const cSlider = document.getElementById('contrast-slider');
    if(cSlider) {
        const savedContrast = localStorage.getItem(ThemeProvider.KEYS.CONTRAST) || '100';
        cSlider.value = savedContrast;
        const label = document.getElementById('contrast-value');
        if(label) label.innerText = (savedContrast === '100') ? 'Normal' : '+' + (savedContrast - 100) + '%';
    }

}, 200); // 200ms delay