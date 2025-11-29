/* frontend/accessibility/accessibility.script.js */
console.log("Accessibility Module Loaded ♿");

// Funcția de pornire (apelată din settings.script.js)
window.initAccessibility = function() {
    console.log(">> INIT Accessibility UI...");

    // Referință la Managerul Global
    const TM = window.ThemeProvider;

    if (!TM) {
        console.error("Eroare: ThemeProvider nu este încărcat!");
        return;
    }

    // 1. DARK MODE TOGGLE
    const dmToggle = document.getElementById('acc-dark-mode-toggle');
    if (dmToggle) {
        // Citim din localStorage
        const isDark = localStorage.getItem(TM.KEYS.THEME) === 'dark';
        dmToggle.checked = isDark;

        dmToggle.onchange = (e) => {
            TM.toggleTheme(e.target.checked);
        };
    }

    // 2. SCREEN READER (Doar salvează preferința momentan)
    const srToggle = document.getElementById('acc-screen-reader');
    if (srToggle) {
        srToggle.checked = (localStorage.getItem(TM.KEYS.SCREEN_READER) === 'true');
        srToggle.onchange = (e) => {
            localStorage.setItem(TM.KEYS.SCREEN_READER, e.target.checked);
        };
    }

    // 3. FONT SIZE SLIDER
    const fontSlider = document.getElementById('font-size-slider');
    const fontLabel = document.getElementById('font-size-value');
    
    if (fontSlider) {
        // Citim valoarea salvată (0-100)
        const savedFont = localStorage.getItem(TM.KEYS.FONT_SIZE) || '0';
        fontSlider.value = savedFont;
        updateFontLabel(savedFont, fontLabel);

        fontSlider.oninput = (e) => {
            const val = e.target.value;
            updateFontLabel(val, fontLabel);
            TM.setFontSize(val); // Aplică live
        };
    }

    // 4. CONTRAST SLIDER
    const contrastSlider = document.getElementById('contrast-slider');
    const contrastLabel = document.getElementById('contrast-value');

    if (contrastSlider) {
        const savedContrast = localStorage.getItem(TM.KEYS.CONTRAST) || '0';
        contrastSlider.value = savedContrast;
        updateContrastLabel(savedContrast, contrastLabel);

        contrastSlider.oninput = (e) => {
            const val = e.target.value;
            updateContrastLabel(val, contrastLabel);
            TM.setContrast(val); // Aplică live (schimbă gradientul)
        };
    }

    // 5. REDUCE MOTION
    const motionToggle = document.getElementById('acc-reduce-motion');
    if (motionToggle) {
        motionToggle.checked = (localStorage.getItem(TM.KEYS.REDUCE_MOTION) === 'true');
        motionToggle.onchange = (e) => {
            TM.setReduceMotion(e.target.checked);
        };
    }

    // 6. HIGHLIGHT ACTIONS
    const highToggle = document.getElementById('acc-highlight-actions');
    if (highToggle) {
        highToggle.checked = (localStorage.getItem(TM.KEYS.HIGHLIGHT) === 'true');
        highToggle.onchange = (e) => {
            TM.setHighlightActions(e.target.checked);
        };
    }
    
    // Traducem instant interfața proaspăt încărcată
    if (window.LanguageProvider) {
        window.LanguageProvider.translatePage();
    }
};

// Helper pentru etichete
function updateFontLabel(val, el) {
    if (!el) return;
    if (val == '0') el.innerText = 'Normal';
    else el.innerText = '+' + val + '%';
}

function updateContrastLabel(val, el) {
    if (!el) return;
    if (val == '0') el.innerText = 'Normal';
    else el.innerText = '+' + val;
}