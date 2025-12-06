/* frontend/themes/language_manager.script.js */
console.log("Language Manager Loaded 🌐");

const LanguageProvider = {
    // Citim limba salvată sau default 'en'
    currentLang: localStorage.getItem('appLang') || 'en',
    
    // Dicționarul COMPLET de traduceri
    translations: {
        en: {
            // --- NAVIGARE & MENIURI ---
            "nav_home": "Home", "nav_search": "Search", "nav_analytics": "Analytics", "nav_premium": "Premium",
            "nav_profile": "Profile", "nav_achievements": "Achievements", "nav_notifications": "Notifications", "nav_more": "More",
            "settings_title": "Settings", "adv_settings_title": "Advanced Settings", "adv_settings_desc": "Manage complex configurations.",
           
            "logout_confirm_title": "Log out of VibeLink?",
            "logout_confirm_desc": "You will need to log in again to access your account.",
            "btn_logout": "Log Out",
            "btn_cancel": "Cancel",
            // --- CATEGORII SETĂRI ---
            "cat_account": "Account", "cat_preferences": "Preferences", "cat_security": "Security & Privacy", 
            "cat_data": "Data Safety", "cat_support": "About & Support", "cat_management": "Account Management",

            // --- LINK-URI SETĂRI ---
            "link_edit_profile": "Edit Profile", "link_visibility": "Profile Visibility", "link_active_status": "Active Status",
            "link_avatar": "Avatar", "link_saved": "Saved Content", "link_notif": "Notifications", "link_emotions": "Preferred Emotions",
            "link_country": "Country & Region", "link_time": "Manage Time", "link_language": "Language", "link_currency": "Currency",
            "link_explicit": "Explicit Content Filter", "link_access": "Accessibility", "link_account_sec": "Account Security",
            "link_privacy": "Privacy Policy", "link_terms": "Terms & Conditions", "link_perms": "App Permissions", "link_safety": "Safety Center",
            "link_blocked": "Blocked Users", "link_download": "Download Data", "link_about": "About App", "link_share": "Share App",
            "link_update": "App Updates", "link_report": "Report Issue", "link_help": "Help", "link_faq": "FAQ", "link_log": "Activity Log",
            "link_add_account": "Add Account", "link_logout": "Sign Out", "link_delete": "Delete Account",
            
            // --- TITLURI PAGINI (Module) ---
            "lang_title": "Language", "lang_desc": "Choose your preferred language.", "lang_app_language": "App Language",
            "curr_app_title": "App Currency", 
            "curr_desc": "Select your preferred currency for display and transactions.", 
            "curr_search_hint": "Search currency...",
            
            "curr_title": "Currency", "curr_desc": "Select your preferred currency for prices.", "curr_search_hint": "Search currency...",
            

            // Timp 
           "time_title": "Time Spent",
           "time_desc": "See how much time you spend on VibeLink.",
           "time_today": "TODAY",
           "time_average": "Daily Average",
           "limit_title": "Daily Limit",
           "status_off": "Off",
           "time_sleep_mode": "Sleep Mode",
           "notif_stop": "Stops notifications",
           "limit_desc": "Set a maximum time limit per day.",
           
           // Zile scurte
           "day_mo": "M", "day_tu": "T", "day_we": "W", "day_th": "T", "day_fr": "F", "day_sa": "S", "day_su": "S",

           // Țară & Regiune
           "country_title": "Country & Region",
           "country_desc": "Select your preferred region for localized content.",
           "country_search_hint": "Search country...",


            "acc_title": "Accessibility", "acc_desc": "Customize display and interaction options.",
            "acc_dark_mode": "Dark Mode", "acc_dark_desc": "Enable darker color scheme",
            "acc_screen_reader": "Screen Reader", "acc_reader_desc": "Enable screen reader support",
            "acc_font_size": "Font Size", "acc_font_desc": "Adjust text size",
            "acc_contrast": "High Contrast", "acc_contrast_desc": "Increase color contrast",
            "acc_motion": "Reduce Motion", "acc_motion_desc": "Stop animations",
            "acc_highlight": "Action Visibility", "acc_highlight_desc": "Highlight interactive elements",
            
            "time_title": "Time Management", "time_desc": "Track your usage and set healthy limits.",
            "time_today": "Today", "time_average": "Daily Average", "time_limit_btn": "Set Daily Limit",
            "time_sleep_mode": "Sleep Mode", "time_sleep_desc": "Turn screen grayscale at night",
            
            "limit_title": "Daily Limit", "limit_desc": "Set a maximum usage time per day.", "limit_set_btn": "Save Limit", "limit_cancel_btn": "Remove Limit",
            
            "notif_title": "Notifications", "notif_desc": "Manage your alerts and emails.",
            "notif_push": "Push Notifications", "notif_email": "Email Updates", "notif_marketing": "Marketing & Offers",
            
            "emotions_title": "Preferred Emotions", "emotions_desc": "Select the emotions you want to track.",

            // === TRADUCERI DINAMICE (DATE) ===

            // 1. NUME LIMBI
            "lang_en": "English", "lang_ro": "Romanian", "lang_es": "Spanish", "lang_fr": "French",
            "lang_de": "German", "lang_it": "Italian", "lang_pt": "Portuguese", "lang_ru": "Russian",
            "lang_ja": "Japanese", "lang_zh": "Chinese", "lang_tr": "Turkish", "lang_hu": "Hungarian",

            // 2. NUME MONEDE
            "curr_USD": "United States Dollar", "curr_EUR": "Euro", "curr_RON": "Romanian Leu",
            "curr_GBP": "British Pound Sterling", "curr_JPY": "Japanese Yen", "curr_CHF": "Swiss Franc",
            "curr_CAD": "Canadian Dollar", "curr_AUD": "Australian Dollar", "curr_CNY": "Chinese Yuan",
            "curr_INR": "Indian Rupee", "curr_RUB": "Russian Ruble", "curr_BRL": "Brazilian Real",
            "curr_MXN": "Mexican Peso", "curr_ZAR": "South African Rand",

            // 3. EMOȚII (Cheile trebuie să coincidă cu ce e în preferred_emotions.script.js)
            // Joy & Positivity
            "emo_Happy": "Happy", "emo_Enthusiastic": "Enthusiastic", "emo_Loved": "Loved", "emo_Grateful": "Grateful",
            "emo_Calm": "Calm", "emo_Delighted": "Delighted", "emo_Optimistic": "Optimistic", "emo_Satisfied": "Satisfied",
            "emo_Relaxed": "Relaxed", "emo_Hopeful": "Hopeful", "emo_Playful": "Playful", "emo_Inspired": "Inspired",
            "emo_Motivated": "Motivated", "emo_Serene": "Serene", "emo_Peaceful": "Peaceful", "emo_Dreamy": "Dreamy",
            "emo_Ecstasy": "Ecstasy", "emo_Fascinated": "Fascinated", "emo_Relief": "Relief", "emo_Fulfillment": "Fulfillment",
            // Sadness
            "emo_Sad": "Sad", "emo_Lonely": "Lonely", "emo_Frustrated": "Frustrated", "emo_Tired": "Tired",
            "emo_Anxious": "Anxious", "emo_Melancholy": "Melancholy", "emo_Disappointed": "Disappointed", "emo_Guilty": "Guilty",
            "emo_Pitiful": "Pitiful", "emo_Ashamed": "Ashamed", "emo_Afraid": "Afraid", "emo_Shy": "Shy",
            "emo_Bored": "Bored", "emo_Empty": "Empty", "emo_Apathy": "Apathy", "emo_Hurt": "Hurt",
            "emo_Vulnerable": "Vulnerable", "emo_Abandoned": "Abandoned", "emo_Painful": "Painful",
            // Anger
            "emo_Nervous": "Nervous", "emo_Upset": "Upset", "emo_Manic": "Manic", "emo_Agitated": "Agitated",
            "emo_Irritated": "Irritated", "emo_Eager": "Eager", "emo_Jealous": "Jealous", "emo_Envy": "Envy",
            "emo_Annoyed": "Annoyed", "emo_Resentment": "Resentment", "emo_Contempt": "Contempt", "emo_Disgust": "Disgust",
            "emo_Tense": "Tense", "emo_Stressed": "Stressed", "emo_Agony": "Agony",
            // Surprise
            "emo_Surprised": "Surprised", "emo_Curious": "Curious", "emo_Shocked": "Shocked", "emo_Amazed": "Amazed",
            "emo_Dread": "Dread", "emo_Fear": "Fear", "emo_Confusion": "Confusion", "emo_Astonishment": "Astonishment",
            // Other
            "emo_Neutral": "Neutral", "emo_Indifferent": "Indifferent", "emo_Romantic": "Romantic", "emo_Nostalgic": "Nostalgic",
            "emo_Bold": "Bold", "emo_Proud": "Proud", "emo_Brave": "Brave", "emo_Admiring": "Admiring",
            "emo_Respect": "Respect", "emo_Compassion": "Compassion", "emo_Peace": "Peace", "emo_Trust": "Trust",
            "emo_Depressed": "Depressed"
        },
        ro: {
            // --- NAVIGARE & MENIURI ---
            "nav_home": "Acasă", "nav_search": "Caută", "nav_analytics": "Analiză", "nav_premium": "Premium",
            "nav_profile": "Profil", "nav_achievements": "Realizări", "nav_notifications": "Notificări", "nav_more": "Mai multe",
            "settings_title": "Setări", "adv_settings_title": "Setări Avansate", "adv_settings_desc": "Gestionează configurațiile complexe.",
            
            "logout_confirm_title": "Te deconectezi de la VibeLink?",
            "logout_confirm_desc": "Va trebui să te autentifici din nou pentru a accesa contul.",
            "btn_logout": "Deconectare",
            "btn_cancel": "Anulează",
            // --- CATEGORII SETĂRI ---
            "cat_account": "Cont", "cat_preferences": "Preferințe", "cat_security": "Securitate", 
            "cat_data": "Date", "cat_support": "Suport", "cat_management": "Gestionare",

            // --- LINK-URI SETĂRI ---
            "link_edit_profile": "Editare Profil", "link_visibility": "Vizibilitate", "link_active_status": "Status Activ",
            "link_avatar": "Avatar", "link_saved": "Salvate", "link_notif": "Notificări", "link_emotions": "Emoții",
            "link_country": "Țară", "link_time": "Timp", "link_language": "Limbă", "link_currency": "Monedă",
            "link_explicit": "Filtru Conținut", "link_access": "Accesibilitate", "link_account_sec": "Securitate Cont",
            "link_privacy": "Confidențialitate", "link_terms": "Termeni", "link_perms": "Permisiuni", "link_safety": "Siguranță",
            "link_blocked": "Blocați", "link_download": "Descarcă Date", "link_about": "Despre", "link_share": "Distribuie",
            "link_update": "Actualizări", "link_report": "Raportează", "link_help": "Ajutor", "link_faq": "Întrebări", "link_log": "Jurnal",
            "link_add_account": "Adaugă Cont", "link_logout": "Deconectare", "link_delete": "Șterge Cont",
            
            // --- SETĂRI ECRANE ---
            "lang_title": "Limbă", "lang_desc": "Alege limba preferată.", "lang_app_language": "Limba Aplicației",
            "curr_app_title": "Moneda Aplicației",
            "curr_desc": "Selectează moneda preferată pentru afișare și tranzacții.",
            "curr_search_hint": "Caută moneda...",
            
            "curr_title": "Monedă", "curr_desc": "Selectează moneda pentru prețuri.", "curr_search_hint": "Caută moneda...",

            // Timp
            "time_title": "Timp petrecut",
            "time_desc": "Vezi cât timp petreci pe VibeLink.",
            "time_today": "ASTĂZI",
            "time_average": "Media zilnică",
            "limit_title": "Limită zilnică",
            "status_off": "Oprit",
            "time_sleep_mode": "Mod Somn",
            "notif_stop": "Oprește notificările",
            "limit_desc": "Setează un timp maxim pe zi.",
            
            // Zile scurte
            "day_mo": "L", "day_tu": "M", "day_we": "M", "day_th": "J", "day_fr": "V", "day_sa": "S", "day_su": "D",
            
            // Țară & Regiune
            "country_title": "Țară și Regiune",
            "country_desc": "Selectează regiunea preferată pentru conținut localizat.",
            "country_search_hint": "Caută țara...",

            
            "acc_title": "Accesibilitate", "acc_desc": "Personalizează afișarea și interacțiunea.",
            "acc_dark_mode": "Mod Întunecat", "acc_dark_desc": "Activează schema închisă",
            "acc_screen_reader": "Cititor Ecran", "acc_reader_desc": "Suport pentru nevăzători",
            "acc_font_size": "Mărime Font", "acc_font_desc": "Ajustează textul",
            "acc_contrast": "Contrast Ridicat", "acc_contrast_desc": "Culori mai puternice",
            "acc_motion": "Reduce Mișcarea", "acc_motion_desc": "Oprește animațiile",
            "acc_highlight": "Evidențiere Acțiuni", "acc_highlight_desc": "Contur elemente active",
            
            "time_title": "Management Timp", "time_desc": "Monitorizează utilizarea și setează limite.",
            "time_today": "Astăzi", "time_average": "Media Zilnică", "time_limit_btn": "Setează Limită",
            "time_sleep_mode": "Mod Somn", "time_sleep_desc": "Ecran gri pe timpul nopții",
            
            "limit_title": "Limită Zilnică", "limit_desc": "Setează un timp maxim pe zi.", "limit_set_btn": "Salvează Limita", "limit_cancel_btn": "Șterge Limita",
            
            "notif_title": "Notificări", "notif_desc": "Gestionează alertele și email-urile.",
            "notif_push": "Notificări Push", "notif_email": "Noutăți pe Email", "notif_marketing": "Marketing & Oferte",
            
            "emotions_title": "Emoții Preferate", "emotions_desc": "Selectează emoțiile pe care vrei să le urmărești.",

            // === TRADUCERI DINAMICE (DATE) ===

            // 1. NUME LIMBI
            "lang_en": "Engleză", "lang_ro": "Română", "lang_es": "Spaniolă", "lang_fr": "Franceză",
            "lang_de": "Germană", "lang_it": "Italiană", "lang_pt": "Portugheză", "lang_ru": "Rusă",
            "lang_ja": "Japoneză", "lang_zh": "Chineză", "lang_tr": "Turcă", "lang_hu": "Maghiară",

            // 2. NUME MONEDE
            "curr_USD": "Dolar American", "curr_EUR": "Euro", "curr_RON": "Leu Românesc",
            "curr_GBP": "Liră Sterlină", "curr_JPY": "Yen Japonez", "curr_CHF": "Franc Elvețian",
            "curr_CAD": "Dolar Canadian", "curr_AUD": "Dolar Australian", "curr_CNY": "Yuan Chinezesc",
            "curr_INR": "Rupie Indiană", "curr_RUB": "Rublă Rusească", "curr_BRL": "Real Brazilian",
            "curr_MXN": "Peso Mexican", "curr_ZAR": "Rand Sud-African",

            // 3. EMOȚII
            // Joy
            "emo_Happy": "Fericit", "emo_Enthusiastic": "Entuziast", "emo_Loved": "Iubit", "emo_Grateful": "Recunoscător",
            "emo_Calm": "Calm", "emo_Delighted": "Încântat", "emo_Optimistic": "Optimist", "emo_Satisfied": "Satisfăcut",
            "emo_Relaxed": "Relaxat", "emo_Hopeful": "Plin de speranță", "emo_Playful": "Jucăuș", "emo_Inspired": "Inspirat",
            "emo_Motivated": "Motivat", "emo_Serene": "Senin", "emo_Peaceful": "Pașnic", "emo_Dreamy": "Visător",
            "emo_Ecstasy": "Extaz", "emo_Fascinated": "Fascinat", "emo_Relief": "Ușurare", "emo_Fulfillment": "Împlinire",
            // Sadness
            "emo_Sad": "Trist", "emo_Lonely": "Singur", "emo_Frustrated": "Frustrat", "emo_Tired": "Obosit",
            "emo_Anxious": "Anxios", "emo_Melancholy": "Melancolic", "emo_Disappointed": "Dezamăgit", "emo_Guilty": "Vinovat",
            "emo_Pitiful": "Jalnic", "emo_Ashamed": "Rușinat", "emo_Afraid": "Speriat", "emo_Shy": "Timid",
            "emo_Bored": "Plictisit", "emo_Empty": "Gol", "emo_Apathy": "Apatic", "emo_Hurt": "Rănit",
            "emo_Vulnerable": "Vulnerabil", "emo_Abandoned": "Părăsit", "emo_Painful": "Îndurerat",
            // Anger
            "emo_Nervous": "Nervos", "emo_Upset": "Supărat", "emo_Manic": "Maniacal", "emo_Agitated": "Agitat",
            "emo_Irritated": "Iritat", "emo_Eager": "Nerăbdător", "emo_Jealous": "Gelos", "emo_Envy": "Invidios",
            "emo_Annoyed": "Deranjat", "emo_Resentment": "Resentiment", "emo_Contempt": "Dispreț", "emo_Disgust": "Dezgust",
            "emo_Tense": "Tensionat", "emo_Stressed": "Stresat", "emo_Agony": "Agonie",
            // Surprise
            "emo_Surprised": "Surprins", "emo_Curious": "Curios", "emo_Shocked": "Șocat", "emo_Amazed": "Uimit",
            "emo_Dread": "Groază", "emo_Fear": "Frică", "emo_Confusion": "Confuzie", "emo_Astonishment": "Uimire",
            // Other
            "emo_Neutral": "Neutru", "emo_Indifferent": "Indiferent", "emo_Romantic": "Romantic", "emo_Nostalgic": "Nostalgic",
            "emo_Bold": "Îndrăzneț", "emo_Proud": "Mândru", "emo_Brave": "Curajos", "emo_Admiring": "Admirativ",
            "emo_Respect": "Respect", "emo_Compassion": "Compasiune", "emo_Peace": "Pace", "emo_Trust": "Încredere",
            "emo_Depressed": "Deprimat"
        }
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
    },
    
    // Funcție helper pentru a obține textul direct în JS (utilă pentru liste generate dinamic)
    getText: function(key) {
        if (this.translations[this.currentLang] && this.translations[this.currentLang][key]) {
            return this.translations[this.currentLang][key];
        }
        return this.translations['en'][key] || key;
    }
};

// Pornim managerul imediat ce e încărcat
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => LanguageProvider.init());
} else {
    LanguageProvider.init();
}

window.LanguageProvider = LanguageProvider;