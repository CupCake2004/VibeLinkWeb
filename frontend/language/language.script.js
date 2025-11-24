/* frontend/language/language.script.js */
console.log("Language UI: Instagram Logic 🌍");

const ALL_LANGUAGES = [
    { code: 'en', name: 'English', native: 'English' },
    { code: 'af', name: 'Afrikaans', native: 'Afrikaans' },
    { code: 'ar', name: 'Arabic', native: 'العربية' },
    { code: 'cs', name: 'Czech', native: 'Čeština' },
    { code: 'da', name: 'Danish', native: 'Dansk' },
    { code: 'de', name: 'German', native: 'Deutsch' },
    { code: 'el', name: 'Greek', native: 'Ελληνικά' },
    { code: 'en-uk', name: 'English (UK)', native: 'English (UK)' },
    { code: 'es', name: 'Spanish', native: 'Español' },
    { code: 'es-es', name: 'Spanish (Spain)', native: 'Español (España)' },
    { code: 'fi', name: 'Finnish', native: 'Suomi' },
    { code: 'fr', name: 'French', native: 'Français' },
    { code: 'he', name: 'Hebrew', native: 'עברית' },
    { code: 'id', name: 'Indonesian', native: 'Bahasa Indonesia' },
    { code: 'it', name: 'Italian', native: 'Italiano' },
    { code: 'ja', name: 'Japanese', native: '日本語' },
    { code: 'ko', name: 'Korean', native: '한국어' },
    { code: 'nl', name: 'Dutch', native: 'Nederlands' },
    { code: 'no', name: 'Norwegian', native: 'Norsk' },
    { code: 'pl', name: 'Polish', native: 'Polski' },
    { code: 'pt', name: 'Portuguese', native: 'Português' },
    { code: 'ro', name: 'Romanian', native: 'Română' },
    { code: 'ru', name: 'Russian', native: 'Русский' },
    { code: 'sv', name: 'Swedish', native: 'Svenska' },
    { code: 'tr', name: 'Turkish', native: 'Türkçe' },
    { code: 'zh', name: 'Chinese', native: '中文' }
];

document.addEventListener('DOMContentLoaded', () => {
    setTimeout(initLanguageList, 100);
});

function initLanguageList() {
    const container = document.getElementById('languages-list');
    if (!container) { setTimeout(initLanguageList, 500); return; }
    renderList();
}

function renderList(filterText = '') {
    const container = document.getElementById('languages-list');
    if(!container) return;
    
    container.innerHTML = '';
    const currentLang = localStorage.getItem('appLang') || 'en';
    const lowerFilter = filterText.toLowerCase();

    const filtered = ALL_LANGUAGES.filter(l => 
        l.name.toLowerCase().includes(lowerFilter) || 
        l.native.toLowerCase().includes(lowerFilter)
    );

    filtered.forEach(lang => {
        const isSelected = (lang.code === currentLang);
        
        const item = document.createElement('div');
        item.className = `lang-item ${isSelected ? 'selected' : ''}`;
        item.onclick = () => changeAppLanguage(lang.code);

        // Structura curată
        item.innerHTML = `
            <div class="lang-text-group">
                <span class="lang-native">${lang.native}</span>
                ${lang.name !== lang.native ? `<span class="lang-en">${lang.name}</span>` : ''}
            </div>
            
            <div class="check-container">
                <div class="radio-circle">
                    <i class="fa-solid fa-check"></i>
                </div>
            </div>
        `;

        container.appendChild(item);
    });
}

window.changeAppLanguage = function(code) {
    localStorage.setItem('appLang', code);
    
    // Update vizual rapid
    const items = document.querySelectorAll('.lang-item');
    items.forEach(i => i.classList.remove('selected'));
    
    if (typeof LanguageProvider !== 'undefined') {
        LanguageProvider.setLanguage(code);
    } else {
        location.reload();
    }
};

window.filterLanguages = function(term) {
    renderList(term);
};