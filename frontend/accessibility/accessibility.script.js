console.log("Accessibility Module Loaded");

window.initAccessibility = function() {
    console.log(">> INIT Accessibility UI...");

    const TM = window.ThemeProvider;

    if (!TM) {
        console.error("Error: ThemeProvider is not loaded!");
        return;
    }

    const dmToggle = document.getElementById('acc-dark-mode-toggle');
    if (dmToggle) {
        const isDark = localStorage.getItem(TM.KEYS.THEME) === 'dark';
        dmToggle.checked = isDark;
        dmToggle.onchange = (e) => {
            TM.toggleTheme(e.target.checked);
        };
    }

    const srToggle = document.getElementById('acc-screen-reader');
    if (srToggle) {
        srToggle.checked = (localStorage.getItem(TM.KEYS.SCREEN_READER) === 'true');
        srToggle.onchange = (e) => {
            TM.setScreenReader(e.target.checked);
        };
    }

    const fontSlider = document.getElementById('font-size-slider');
    const fontLabel = document.getElementById('font-size-value');
    
    if (fontSlider) {
        const savedFont = localStorage.getItem(TM.KEYS.FONT_SIZE) || '0';
        fontSlider.value = savedFont;
        updateFontLabel(savedFont, fontLabel);

        fontSlider.oninput = (e) => {
            const val = e.target.value;
            updateFontLabel(val, fontLabel);
            TM.setFontSize(val);
        };
    }

    const contrastSlider = document.getElementById('contrast-slider');
    const contrastLabel = document.getElementById('contrast-value');

    if (contrastSlider) {
        const savedContrast = localStorage.getItem(TM.KEYS.CONTRAST) || '0';
        contrastSlider.value = savedContrast;
        updateContrastLabel(savedContrast, contrastLabel);

        contrastSlider.oninput = (e) => {
            const val = e.target.value;
            updateContrastLabel(val, contrastLabel);
            TM.setContrast(val);
        };
    }

    const motionToggle = document.getElementById('acc-reduce-motion');
    if (motionToggle) {
        motionToggle.checked = (localStorage.getItem(TM.KEYS.REDUCE_MOTION) === 'true');
        motionToggle.onchange = (e) => {
            TM.setReduceMotion(e.target.checked);
        };
    }

    const highToggle = document.getElementById('acc-highlight-actions');
    if (highToggle) {
        highToggle.checked = (localStorage.getItem(TM.KEYS.HIGHLIGHT) === 'true');
        highToggle.onchange = (e) => {
            TM.setHighlightActions(e.target.checked);
        };
    }
    
    if (window.LanguageProvider) {
        window.LanguageProvider.translatePage();
    }
};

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