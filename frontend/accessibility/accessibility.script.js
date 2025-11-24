// accessibility.script.js
console.log("Accessibility: Max Zoom 200% ♿");

// --- 1. SINCRONIZARE VIZUALĂ LA PORNIRE ---
(function initVisualState() {
    setTimeout(() => {
        if (typeof ThemeProvider === 'undefined') return;

        // Switch-uri
        const dmToggle = document.getElementById('acc-dark-mode-toggle');
        if (dmToggle) { const currentTheme = localStorage.getItem(ThemeProvider.KEYS.THEME); dmToggle.checked = (currentTheme === 'dark'); }
        const srToggle = document.getElementById('acc-screen-reader');
        if (srToggle) srToggle.checked = (localStorage.getItem(ThemeProvider.KEYS.SCREEN_READER) === 'true');
        const rmToggle = document.getElementById('acc-reduce-motion');
        if (rmToggle) rmToggle.checked = (localStorage.getItem(ThemeProvider.KEYS.REDUCE_MOTION) === 'true');
        const hlToggle = document.getElementById('acc-highlight-actions');
        if (hlToggle) hlToggle.checked = (localStorage.getItem(ThemeProvider.KEYS.HIGHLIGHT) === 'true');

        // --- FONT SIZE (MODIFICAT PENTRU 200%) ---
        const fsSlider = document.getElementById('font-size-slider');
        const savedFontSlider = localStorage.getItem('fontSliderVal') || '0';
        
        if (fsSlider) {
            fsSlider.value = savedFontSlider;
            const label = document.getElementById('font-size-value');
            
            // MODIFICARE: 100 + valoare (0->100%, 100->200%)
            const totalZoom = 100 + parseInt(savedFontSlider);
            
            if (savedFontSlider === '0') {
                label.innerText = 'Normal';
            } else {
                label.innerText = totalZoom + '%';
            }
            
            // Trimitem la manager
            if (typeof ThemeProvider !== 'undefined') ThemeProvider.setFontSize(savedFontSlider);
        }

        // --- CONTRAST (Rămâne la fel) ---
        const cSlider = document.getElementById('contrast-slider');
        const savedContrastVal = localStorage.getItem('contrastSliderVal') || '0';
        if (cSlider) {
            cSlider.value = savedContrastVal;
            const label = document.getElementById('contrast-value');
            if (savedContrastVal === '0') label.innerText = 'Normal';
            else label.innerText = '+' + savedContrastVal;
            if (typeof ThemeProvider !== 'undefined') ThemeProvider.setContrast(savedContrastVal);
        }

    }, 100);
})();

// --- 2. EVENIMENTE ---
document.body.addEventListener('change', function(event) {
    const targetId = event.target.id;
    if (targetId === 'acc-dark-mode-toggle') { if (typeof ThemeProvider !== 'undefined') ThemeProvider.toggleTheme(); }
    if (targetId === 'acc-screen-reader') localStorage.setItem(ThemeProvider.KEYS.SCREEN_READER, event.target.checked);
    if (targetId === 'acc-reduce-motion') { if (typeof ThemeProvider !== 'undefined') ThemeProvider.setReduceMotion(event.target.checked); }
    if (targetId === 'acc-highlight-actions') { if (typeof ThemeProvider !== 'undefined') ThemeProvider.setHighlightActions(event.target.checked); }
});

// --- SLIDERE (INPUT) ---
document.body.addEventListener('input', function(event) {
    
    // FONT SIZE (AICI E MODIFICAREA PENTRU 200%)
    if (event.target.id === 'font-size-slider') {
        const val = parseInt(event.target.value);
        const label = document.getElementById('font-size-value');
        
        // Calculăm afișajul: 100 + valoare
        const totalZoom = 100 + val;

        if (val === 0) label.innerText = 'Normal';
        else label.innerText = totalZoom + '%';
        
        // Trimitem valoarea brută (0-100) la Manager
        if (typeof ThemeProvider !== 'undefined') ThemeProvider.setFontSize(val);
        localStorage.setItem('fontSliderVal', val);
    }

    // CONTRAST
    if (event.target.id === 'contrast-slider') {
        const val = event.target.value;
        const label = document.getElementById('contrast-value');
        if (val === '0') label.innerText = 'Normal';
        else label.innerText = '+' + val;

        if (typeof ThemeProvider !== 'undefined') ThemeProvider.setContrast(val);
        localStorage.setItem('contrastSliderVal', val);
    }
});