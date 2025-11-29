/* frontend/themes/language_manager.script.js */
console.log("Language Manager Loaded 🌐");

const LanguageProvider = {
    // Citim limba salvată sau default 'en'
    currentLang: localStorage.getItem('appLang') || 'en',
    
    // Dicționarul tău de traduceri (Lasă-l pe cel plin pe care îl ai deja!)
    translations: {
        en: {
            "nav_home": "Home", "nav_search": "Search", "nav_analytics": "Analytics", "nav_premium": "Premium",
            "nav_profile": "Profile", "nav_achievements": "Achievements", "nav_notifications": "Notifications", "nav_more": "More",
            "settings_title": "Settings", "adv_settings_title": "Advanced Settings", "adv_settings_desc": "Manage complex configurations.",
            "cat_account": "Account", "cat_preferences": "Preferences", "cat_security": "Security & Privacy", "cat_data": "Data Safety", "cat_support": "About & Support", "cat_management": "Account Management",
            "link_edit_profile": "Edit Profile", "link_visibility": "Profile Visibility", "link_active_status": "Active Status",
            "link_avatar": "Avatar", "link_saved": "Saved Content", "link_notif": "Notifications", "link_emotions": "Preferred Emotions",
            "link_country": "Country & Region", "link_time": "Manage Time", "link_language": "Language", "link_currency": "Currency",
            "link_explicit": "Explicit Content Filter", "link_access": "Accessibility", "link_account_sec": "Account Security",
            "link_privacy": "Privacy Policy", "link_terms": "Terms & Conditions", "link_perms": "App Permissions", "link_safety": "Safety Center",
            "link_blocked": "Blocked Users", "link_download": "Download Data", "link_about": "About App", "link_share": "Share App",
            "link_update": "App Updates", "link_report": "Report Issue", "link_help": "Help", "link_faq": "FAQ", "link_log": "Activity Log",
            "link_add_account": "Add Account", "link_logout": "Sign Out", "link_delete": "Delete Account",
            "lang_title": "Language", "lang_desc": "Choose your preferred language.", "lang_app_language": "App Language",
            
            "acc_dark_mode": "Dark Mode", "acc_dark_desc": "Enable darker color scheme",
            "acc_screen_reader": "Screen Reader", "acc_reader_desc": "Enable screen reader support",
            "acc_font_size": "Font Size", "acc_font_desc": "Adjust text size",
            "acc_contrast": "High Contrast", "acc_contrast_desc": "Increase color contrast",
            "acc_motion": "Reduce Motion", "acc_motion_desc": "Stop animations",
            "acc_highlight": "Action Visibility", "acc_highlight_desc": "Highlight interactive elements"
        },
        ro: {
            "nav_home": "Acasă", "nav_search": "Caută", "nav_analytics": "Analiză", "nav_premium": "Premium",
            "nav_profile": "Profil", "nav_achievements": "Realizări", "nav_notifications": "Notificări", "nav_more": "Mai multe",
            "settings_title": "Setări", "adv_settings_title": "Setări Avansate", "adv_settings_desc": "Gestionează configurațiile complexe.",
            "cat_account": "Cont", "cat_preferences": "Preferințe", "cat_security": "Securitate", "cat_data": "Date", "cat_support": "Suport", "cat_management": "Gestionare",
            "link_edit_profile": "Editare Profil", "link_visibility": "Vizibilitate", "link_active_status": "Status Activ",
            "link_avatar": "Avatar", "link_saved": "Salvate", "link_notif": "Notificări", "link_emotions": "Emoții",
            "link_country": "Țară", "link_time": "Timp", "link_language": "Limbă", "link_currency": "Monedă",
            "link_explicit": "Filtru Conținut", "link_access": "Accesibilitate", "link_account_sec": "Securitate Cont",
            "link_privacy": "Confidențialitate", "link_terms": "Termeni", "link_perms": "Permisiuni", "link_safety": "Siguranță",
            "link_blocked": "Blocați", "link_download": "Descarcă Date", "link_about": "Despre", "link_share": "Distribuie",
            "link_update": "Actualizări", "link_report": "Raportează", "link_help": "Ajutor", "link_faq": "Întrebări", "link_log": "Jurnal",
            "link_add_account": "Adaugă Cont", "link_logout": "Deconectare", "link_delete": "Șterge Cont",
            "lang_title": "Limbă", "lang_desc": "Alege limba preferată.", "lang_app_language": "Limba Aplicației",
            
            "acc_dark_mode": "Mod Întunecat", "acc_dark_desc": "Activează schema închisă",
            "acc_screen_reader": "Cititor Ecran", "acc_reader_desc": "Suport pentru nevăzători",
            "acc_font_size": "Mărime Font", "acc_font_desc": "Ajustează textul",
            "acc_contrast": "Contrast Ridicat", "acc_contrast_desc": "Culori mai puternice",
            "acc_motion": "Reduce Mișcarea", "acc_motion_desc": "Oprește animațiile",
            "acc_highlight": "Evidențiere Acțiuni", "acc_highlight_desc": "Contur elemente active"
        }
        // ... (Adaugă restul limbilor tale aici)
    },

    init: function() {
        // Când pagina se încarcă (sau se reîncarcă), traducem tot ce găsim
        this.translatePage();
    },

    setLanguage: function(langCode) {
        // Dacă e deja limba asta, nu facem reload degeaba
        if (this.currentLang === langCode) return;

        console.log(`[Manager] Setare limbă: ${langCode}. Se execută Reload...`);
        
        // 1. Salvăm limba
        localStorage.setItem('appLang', langCode);
        this.currentLang = langCode;

        // 2. HARD RELOAD (Asta face ca tot ecranul să se reîncarce cu limba nouă)
        location.reload(); 
    },

    translatePage: function() {
        // Caută orice element cu data-i18n și îi pune textul
        const elements = document.querySelectorAll('[data-i18n]');
        
        elements.forEach(el => {
            const key = el.getAttribute('data-i18n');
            let text = null;

            if (this.translations[this.currentLang] && this.translations[this.currentLang][key]) {
                text = this.translations[this.currentLang][key];
            } else if (this.translations['en'][key]) {
                text = this.translations['en'][key];
            }
            
            if (text) {
                if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
                    el.placeholder = text;
                } else {
                    el.innerText = text;
                }
            }
        });
    }
};

// Pornim managerul imediat ce e încărcat
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => LanguageProvider.init());
} else {
    LanguageProvider.init();
}

window.LanguageProvider = LanguageProvider;