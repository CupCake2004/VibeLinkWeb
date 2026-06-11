/* frontend/themes/language_manager.script.js */
console.log("Language Manager Loaded 🌐");

const LanguageProvider = {
    // Citim limba salvată sau default 'en'
    currentLang: localStorage.getItem('appLang') || 'en',
    
    // Dicționarul COMPLET de traduceri
    translations: {
        en: {
            "updates_page_title": "Latest Updates",
            "updates_page_subtitle": "See what's new in the app.",
            "update_title_launch": "Official Beta Launch",
            "update_msg_welcome": "Welcome to version 1.0.0!",
            "update_msg_beta": "This is a Beta version. Features may be improved over time.",
            "blocked_mgmt_title": "Blocked Accounts",
            "blocked_list_title": "Blocking Registry",
            "blocked_list_desc": "People listed here cannot see your profile or message you.",
            "blocked_empty_state": "You haven't blocked anyone yet.",
            "btn_unblock": "Unblock",
            "unblock_confirm": "Are you sure you want to unblock this user?",

            // --- REALIZĂRI (ACHIEVEMENTS) ---
            // --- ACHIEVEMENTS (NEW) ---
            "ach_chatterbox_title": "Chatterbox",
            "ach_chatterbox_desc": "Send {n} messages.",
            "ach_vibe_title": "Vibe Master",
            "ach_vibe_desc": "Hit max vibe {n} times.",
            "ach_expressive_title": "Expressive",
            "ach_expressive_desc": "Use emojis {n} times.",
            "ach_streak_title": "On Fire",
            "ach_streak_desc": "Active for {n} consecutive days.",
            "ach_journalist_title": "Journalist",
            "ach_journalist_desc": "Complete {n} daily quests.",
            "ach_time_traveler_title": "Time Traveler",
            "ach_time_traveler_desc": "Accumulate {n} minutes.",
            "ach_marathon_title": "Marathoner",
            "ach_marathon_desc": "Talk for {n} min in one session.",
            "ach_weekend_title": "Weekend Warrior",
            "ach_weekend_desc": "Active {n} weekends in a row.",
            "ach_night_owl_title": "Night Owl",
            "ach_night_owl_desc": "Send {n} night messages.",
            "ach_early_bird_title": "Early Bird",
            "ach_early_bird_desc": "Send {n} morning messages.",
            "ach_lightning_title": "Lightning",
            "ach_lightning_desc": "Reply in under 3s {n} times.",
            
            // --- ACHIEVEMENTS HTML PAGE STATIC TEXTS ---
            "btn_xp_levels": "XP Levels",
            "ach_tooltip_text": "To start calculating your level, you must initiate at least one valid conversation.",
            "modal_ranks_title": "Ranks Hierarchy",

            // --- PLACEHOLDERS (CĂUTARE) ---
            "search_lang_placeholder": "Search language...",
            "search_curr_placeholder": "Search currency...",
            "search_country_placeholder": "Search country...",

            "link_terms": "Terms & Conditions",
            "link_privacy": "Privacy Policy",
            "link_cookies": "Cookies Policy",
            "link_legal_center": "Legal Center",

            "saved_title": "Saved Items",
            "tab_media": "Media",
            "tab_links": "Links",
            "tab_stickers": "Stickers",
            "loading_text": "Loading...",
            "empty_saved_list": "Nothing saved here yet.",
            "error_auth_required": "You must be logged in to view saved items.",
            "error_load_data": "Error loading data.",
            "confirm_delete": "Are you sure you want to delete this item?",
            "toast_delete_success": "Item deleted successfully!",
            "empty_media": "No photos or videos saved yet.",
            "empty_links": "No links saved yet.",
            "empty_stickers": "No stickers saved yet.",

            // --- SECURITATE CONT (Module Noi) ---
            "security_title": "Security Center",
            "sec_subtitle": "Active Monitoring & Protection",

            "saved_page_title": "Saved Items",
            "saved_tab_media": "Media",
            "saved_tab_links": "Links",
            "saved_tab_stickers": "Stickers",
            "saved_status_loading": "Initializing...",
            "saved_btn_dev_generate": "Generate Test Data (Dev)",
    
            "saved_empty_media": "No Media items saved.",
            "saved_empty_links": "No Links saved.",
            "saved_empty_stickers": "No Stickers saved.",
            "saved_auth_required": "Authentication required.",
            
            // Titluri Panouri
            "sec_score_title": "SECURITY SCORE",
            "sec_log_title": "ACTIVITY LOG",
            "sec_diag_title": "SYSTEM DIAGNOSTIC",
            "sec_finger_title": "DIGITAL FINGERPRINT",
            "sec_net_title": "NETWORK LATENCY (ms)",
            "sec_mods_title": "MODULE STATUS",

            // Statusuri Scanare
            "sec_state_standby": "STANDBY",
            "sec_state_run": "RUNNING...",
            "sec_state_verify": "INTEGRITY CHECK...",
            "sec_state_traffic": "TRAFFIC ANALYSIS...",
            "sec_state_audit": "CREDENTIAL AUDIT...",
            "sec_state_final": "FINALIZING...",
            "sec_state_complete": "DIAGNOSTIC COMPLETE",
            "sec_btn_start": "START DIAGNOSTIC",
            "sec_btn_repeat": "REPEAT DIAGNOSTIC",

            // Etichete Scor
            "sec_label_eval": "ANALYZING...",
            "sec_label_none": "NOT EVALUATED",
            "sec_qual_excel": "EXCELLENT",
            "sec_qual_good": "GOOD",
            "sec_qual_vuln": "VULNERABLE",

            // Amprentă & Rețea
            "sec_sys_os": "SYSTEM:",
            "sec_sys_browser": "BROWSER:",
            "sec_sys_ip": "PUBLIC IP:",
            "sec_sys_proto": "PROTOCOL:",
            "sec_net_conn": "CONNECTION:",
            "sec_net_active": "ACTIVE",
            "sec_net_proto": "PROTOCOL:",

            // Jurnal & Recomandări
            "sec_log_now": "NOW",
            "sec_log_monitor": "MONITORING:",
            "sec_log_auth": "AUTHENTICATION:",
            "sec_log_success": "SUCCESS",
            "sec_log_provider": "PROVIDER:",
            "sec_log_create": "ACCOUNT CREATED:",
            
            "sec_rec_email": "Verify email address",
            "sec_rec_photo": "Complete profile photo",
            "sec_rec_ok_title": "ALL SYSTEMS GO",
            "sec_rec_ok_desc": "No critical vulnerabilities.",
            "sec_rec_warn_title": "ATTENTION",
            "sec_rec_warn_desc": "for max score.",

            // --- NAVIGARE & MENIURI ---
            "nav_home": "Home", "nav_search": "Search", "nav_analytics": "Analytics", "nav_premium": "Premium",
            "nav_profile": "Profile", "nav_achievements": "Achievements", "nav_notifications": "Notifications", "nav_more": "More",
            "settings_title": "Settings", "adv_settings_title": "Advanced Settings", "adv_settings_desc": "Manage complex configurations.",
            "nav_vibe_journal": "Journal",
            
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
            "curr_title": "Currency", 

            // Timp 
            "time_title": "Time Spent", "time_desc": "See how much time you spend on VibeLink.",
            "time_today": "TODAY", "time_average": "Daily Average", "time_limit_btn": "Set Daily Limit",
            "time_sleep_mode": "Sleep Mode", "time_sleep_desc": "Turn screen grayscale at night",
            
            "limit_title": "Daily Limit", "limit_desc": "Set a maximum time limit per day.", "limit_set_btn": "Save Limit", "limit_cancel_btn": "Remove Limit",
            "status_off": "Off", "notif_stop": "Stops notifications",
            
            // Zile scurte
            "day_mo": "M", "day_tu": "T", "day_we": "W", "day_th": "T", "day_fr": "F", "day_sa": "S", "day_su": "S",

            // --- ADVANCED SETTINGS (NEW) ---
            "adv_page_title": "Advanced Settings",
            "adv_page_desc": "Manage your VibeLink account security, data, and connections.",
            
            "adv_data_title": "Data & Advertising",
            "adv_data_desc": "Manage shared data",
            
            "adv_email_title": "Change Email",
            "adv_email_desc": "Update contact address",
            
            "adv_pass_title": "Change Password",
            "adv_pass_desc": "Secure your account",
            
            "adv_2fa_title": "Two-Factor Authentication",
            "adv_2fa_desc": "Enhanced security",

            // Țară & Regiune
            "country_title": "Country & Region", "country_desc": "Select your preferred region for localized content.", "country_search_hint": "Search country...",

            "acc_title": "Accessibility", "acc_desc": "Customize display and interaction options.",
            "acc_dark_mode": "Dark Mode", "acc_dark_desc": "Enable darker color scheme",
            "acc_screen_reader": "Screen Reader", "acc_reader_desc": "Enable screen reader support",
            "acc_font_size": "Font Size", "acc_font_desc": "Adjust text size",
            "acc_contrast": "High Contrast", "acc_contrast_desc": "Increase color contrast",
            "acc_motion": "Reduce Motion", "acc_motion_desc": "Stop animations",
            "acc_highlight": "Action Visibility", "acc_highlight_desc": "Highlight interactive elements",
            
            "notif_title": "Notifications", "notif_desc": "Manage your alerts and emails.",
            "notif_push": "Push Notifications", "notif_email": "Email Updates", "notif_marketing": "Marketing & Offers",
            "notif_master_title": "Allow Notifications", "notif_master_desc": "Enable or pause all notifications.",
            "notif_types_title": "Notification Types", "notif_messages": "New Messages", "notif_matches": "New Matches", "notif_updates": "App Updates",
            
            "emotions_title": "Preferred Emotions", "emotions_desc": "Select the emotions you want to track.",
            
            "explicit_title": "Explicit Content Filter", "explicit_desc": "Manage how you see sensitive content.",
            "explicit_toggle_title": "Enable Filtering", "explicit_toggle_desc": "Automatically hide sensitive images.",
            "explicit_examples_title": "How it works", "explicit_hidden_label": "Hidden", "explicit_caption_on": "When filter is ON", "explicit_caption_off": "Safe Content", "explicit_options_title": "Protection Level",

            // --- VISIBILITY / PRIVACY (PROFESSIONAL MODE) ---
            "privacy_mgmt_title": "Privacy Administration",
            "privacy_mgmt_desc": "Configure visibility parameters and external interaction protocols.",
            "private_mode_title": "Restricted Profile Mode",
            "private_mode_desc": "Activating this protocol restricts access to biographical data and multimedia content exclusively to validated connections. Unauthorized entities will view only limited public identity information.",
            "system_mechanics_title": "Operational Mechanisms",
            "connection_req_title": "Connection Requests",
            "connection_req_desc": "Establishing connections requires prior explicit approval. You maintain absolute control over personal network expansion.",
            "public_indexing_title": "Indexing & Visibility",
            "public_indexing_desc": "The profile remains indexable in search results; however, detailed content remains visually encrypted until the friendship relation is validated.",
            "msg_filtering_title": "Correspondence Filtering",
            "msg_filtering_desc": "Communications initiated by unaffiliated users are automatically redirected to the secondary request register, without generating intrusive notifications.",

            // --- SECURITATE CONT (NOU) ---
            "security_title": "Security Center",
            "sec_group_threats": "Threat Scanning",
            "sec_group_network": "Network Security",
            "sec_group_data": "Data Management",

            // --- TRADUCERI DINAMICE (DATE) ---
            "lang_en": "English", "lang_ro": "Romanian", "lang_es": "Spanish", "lang_fr": "French", "lang_de": "German", "lang_it": "Italian", "lang_pt": "Portuguese", "lang_ru": "Russian", "lang_ja": "Japanese", "lang_zh": "Chinese", "lang_tr": "Turkish", "lang_hu": "Hungarian",

            "curr_USD": "United States Dollar", "curr_EUR": "Euro", "curr_RON": "Romanian Leu", "curr_GBP": "British Pound Sterling", "curr_JPY": "Japanese Yen", "curr_CHF": "Swiss Franc", "curr_CAD": "Canadian Dollar", "curr_AUD": "Australian Dollar", "curr_CNY": "Chinese Yuan", "curr_INR": "Indian Rupee", "curr_RUB": "Russian Ruble", "curr_BRL": "Brazilian Real", "curr_MXN": "Mexican Peso", "curr_ZAR": "South African Rand",

            // EMOȚII
            "emo_Happy": "Happy", "emo_Enthusiastic": "Enthusiastic", "emo_Loved": "Loved", "emo_Grateful": "Grateful", "emo_Calm": "Calm", "emo_Delighted": "Delighted", "emo_Optimistic": "Optimistic", "emo_Satisfied": "Satisfied", "emo_Relaxed": "Relaxed", "emo_Hopeful": "Hopeful", "emo_Playful": "Playful", "emo_Inspired": "Inspired", "emo_Motivated": "Motivated", "emo_Serene": "Serene", "emo_Peaceful": "Peaceful", "emo_Dreamy": "Dreamy", "emo_Ecstasy": "Ecstasy", "emo_Fascinated": "Fascinated", "emo_Relief": "Relief", "emo_Fulfillment": "Fulfillment",
            "emo_Sad": "Sad", "emo_Lonely": "Lonely", "emo_Frustrated": "Frustrated", "emo_Tired": "Tired", "emo_Anxious": "Anxious", "emo_Melancholy": "Melancholy", "emo_Disappointed": "Disappointed", "emo_Guilty": "Guilty", "emo_Pitiful": "Pitiful", "emo_Ashamed": "Ashamed", "emo_Afraid": "Afraid", "emo_Shy": "Shy", "emo_Bored": "Bored", "emo_Empty": "Empty", "emo_Apathy": "Apathy", "emo_Hurt": "Hurt", "emo_Vulnerable": "Vulnerable", "emo_Abandoned": "Abandoned", "emo_Painful": "Painful",
            "emo_Nervous": "Nervous", "emo_Upset": "Upset", "emo_Manic": "Manic", "emo_Agitated": "Agitated", "emo_Irritated": "Irritated", "emo_Eager": "Eager", "emo_Jealous": "Jealous", "emo_Envy": "Envy", "emo_Annoyed": "Annoyed", "emo_Resentment": "Resentment", "emo_Contempt": "Contempt", "emo_Disgust": "Disgust", "emo_Tense": "Tense", "emo_Stressed": "Stressed", "emo_Agony": "Agony",
            "emo_Surprised": "Surprised", "emo_Curious": "Curious", "emo_Shocked": "Shocked", "emo_Amazed": "Amazed", "emo_Dread": "Dread", "emo_Fear": "Fear", "emo_Confusion": "Confusion", "emo_Astonishment": "Astonishment",
            "emo_Neutral": "Neutral", "emo_Indifferent": "Indifferent", "emo_Romantic": "Romantic", "emo_Nostalgic": "Nostalgic", "emo_Bold": "Bold", "emo_Proud": "Proud", "emo_Brave": "Brave", "emo_Admiring": "Admiring", "emo_Respect": "Respect", "emo_Compassion": "Compassion", "emo_Peace": "Peace", "emo_Trust": "Trust", "emo_Depressed": "Depressed",

            //FAQ
            "faq_title": "FAQ",
            "search_faq_hint": "Search...",
            "faq_tab_general": "General",
            "faq_tab_recent": "Recent",
            "faq_tab_community": "Community",
            "faq_add_question": "Ask a Question",
            "faq_add_question_title": "Add a new question",
            "faq_question_hint": "Your question...",
            "dialog_cancel_button": "Cancel",
            "faq_submit": "Submit",
            "faq_no_results": "No results found.",
            "faq_question_sent_snackbar": "Question sent! We will review it and notify you once approved.",
            "faq_question_error_snackbar": "Error sending question. Try again.",
            "faq_q1": "How do I reset my password?",
            "faq_a1": "Go to settings, select account security, and click on reset password.",
            "faq_q2": "Can I change my username?",
            "faq_a2": "Yes, you can change your username once every 30 days in the profile settings.",
            "faq_q3": "Where can I find saved content?",
            "faq_a3": "Saved content is located in the account tab under 'Saved'.",
            "faq_q4": "How do I report a bug?",
            "faq_a4": "Use the 'Report Issue' tab in the support section.",
            "faq_q5": "Is the app free?",
            "faq_a5": "Yes, the core features of the app are completely free.",
            "faq_q6": "How can I delete my account?",
            "faq_a6": "You can delete your account from the management section at the bottom of the settings."
            

        },
        ro: {

            "updates_page_title": "Ultimele actualizări",
            "updates_page_subtitle": "Vezi noutățile și istoricul versiunilor.",
            "update_date_launch": "Ianuarie 2026",
            "update_title_launch": "Lansare Oficială Beta",
            "update_msg_welcome": "Bun venit în versiunea 1.0.0 a aplicației!",
            "update_msg_beta": "Aceasta este o versiune de testare (Beta). Funcțiile pot fi îmbunătățite.",
            
            "blocked_mgmt_title": "Conturi Blocate",
            "blocked_list_title": "Registrul de Blocări",
            "blocked_list_desc": "Persoanele de aici nu îți pot vedea profilul și nu îți pot scrie.",
            "blocked_empty_state": "Nu ai blocat niciun utilizator momentan.",
            "btn_unblock": "Deblochează",
            "unblock_confirm": "Sigur vrei să deblochezi acest utilizator?",

            // --- REALIZĂRI (ACHIEVEMENTS) ---
            // --- REALIZĂRI (NOU) ---
            "ach_chatterbox_title": "Vorbăreț",
            "ach_chatterbox_desc": "Trimite {n} mesaje.",
            "ach_vibe_title": "Vibe Master",
            "ach_vibe_desc": "Atinge vibe maxim de {n} ori.",
            "ach_expressive_title": "Expresiv",
            "ach_expressive_desc": "Folosește emoji de {n} ori.",
            "ach_streak_title": "Pe Val",
            "ach_streak_desc": "Activ {n} zile la rând.",
            "ach_journalist_title": "Jurnalistul",
            "ach_journalist_desc": "Completează {n} quest-uri zilnice.",
            "ach_time_traveler_title": "Călător în Timp",
            "ach_time_traveler_desc": "Acumulează {n} minute.",
            "ach_marathon_title": "Maratonistul",
            "ach_marathon_desc": "Vorbește {n} min într-o singură sesiune.",
            "ach_weekend_title": "Weekend Warrior",
            "ach_weekend_desc": "Activ {n} weekenduri la rând.",
            "ach_night_owl_title": "Pasăre de Noapte",
            "ach_night_owl_desc": "Trimite {n} mesaje noaptea.",
            "ach_early_bird_title": "Matinalul",
            "ach_early_bird_desc": "Trimite {n} mesaje dimineața.",
            "ach_lightning_title": "Fulgerul",
            "ach_lightning_desc": "Răspunde sub 3s de {n} ori.",
            
            // --- TEXTE STATICE PAGINA REALIZĂRI ---
            "btn_xp_levels": "Niveluri XP",
            "ach_tooltip_text": "Pentru a începe calcularea nivelului tău, trebuie să inițiezi cel puțin o conversație validă.",
            "modal_ranks_title": "Ierarhie Niveluri",
            
            // --- PLACEHOLDERS (CĂUTARE) ---
            "search_lang_placeholder": "Caută limbă...",
            "search_curr_placeholder": "Caută monedă...",
            "search_country_placeholder": "Caută țară...",
            "saved_title": "Elemente Salvate",

            "link_terms": "Termeni și Condiții",
            "link_privacy": "Politică de Confidențialitate",
            "link_cookies": "Politică Module Cookie",
            "link_legal_center": "Centrul Legal",

            "tab_media": "Media",
            "tab_links": "Link-uri",
            "tab_stickers": "Stickere",
            "loading_text": "Se încarcă...",
            "empty_saved_list": "Nu ai nimic salvat aici momentan.",
            "error_auth_required": "Trebuie să fii logat pentru a vedea elementele salvate.",
            "error_load_data": "Eroare la încărcarea datelor.",
            "confirm_delete": "Sigur vrei să ștergi acest element?",
            "toast_delete_success": "Elementul a fost șters!",
            "empty_media": "Nu ai nicio fotografie sau video salvat.",
            "empty_links": "Nu ai niciun link salvat.",
            "empty_stickers": "Nu ai niciun sticker salvat.",

            "settings_title": "Setări",
            "btn_logout": "Deconectare",
            "btn_cancel": "Anulează",
            "logout_confirm_title": "Te deconectezi?",
            "logout_confirm_desc": "Trebuie să te autentifici din nou.",

            // --- SECURITATE CONT (COMPLET) ---
            "security_title": "Centru de Securitate",
            "sec_subtitle": "Monitorizare Activă & Protecție",
            
            "saved_page_title": "Elemente Salvate",
            "saved_tab_media": "Media",
            "saved_tab_links": "Link-uri",
            "saved_tab_stickers": "Stickere",
            "saved_status_loading": "Se inițializează...",
            "saved_btn_dev_generate": "Generare Date Test (Dev)",
    
            "saved_empty_media": "Nu ai niciun element Media salvat.",
            "saved_empty_links": "Nu ai niciun Link salvat.",
            "saved_empty_stickers": "Nu ai niciun Sticker salvat.",
            "saved_auth_required": "Trebuie să fii autentificat.",

            
            // Titluri Panouri
            "sec_score_title": "SCOR SECURITATE",
            "sec_log_title": "JURNAL ACTIVITATE",
            "sec_diag_title": "DIAGNOSTIC SISTEM",
            "sec_finger_title": "AMPRENTĂ DIGITALĂ",
            "sec_net_title": "LATENȚĂ REȚEA (ms)",
            "sec_mods_title": "STARE MODULE",

            // Statusuri Scanare
            "sec_state_standby": "ÎN AȘTEPTARE",
            "sec_state_run": "RULARE...",
            "sec_state_verify": "VERIFICARE INTEGRITATE...",
            "sec_state_traffic": "ANALIZĂ TRAFIC...",
            "sec_state_audit": "AUDIT CREDENȚIALE...",
            "sec_state_final": "FINALIZARE...",
            "sec_state_complete": "DIAGNOSTIC COMPLET",
            "sec_btn_start": "INIȚIERE DIAGNOSTIC",
            "sec_btn_repeat": "REPETĂ DIAGNOSTIC",

            // Etichete Scor
            "sec_label_eval": "ANALIZĂ...",
            "sec_label_none": "NEVALUAT",
            "sec_qual_excel": "EXCELENT",
            "sec_qual_good": "BUN",
            "sec_qual_vuln": "VULNERABIL",

            // Amprentă & Rețea
            "sec_sys_os": "SISTEM:",
            "sec_sys_browser": "BROWSER:",
            "sec_sys_ip": "IP PUBLIC:",
            "sec_sys_proto": "PROTOCOL:",
            "sec_net_conn": "CONEXIUNE:",
            "sec_net_active": "ACTIVĂ",
            "sec_net_proto": "PROTOCOL:",

            // Jurnal & Recomandări
            "sec_log_now": "ACUM",
            "sec_log_monitor": "MONITORIZARE:",
            "sec_log_auth": "AUTENTIFICARE:",
            "sec_log_success": "SUCCES",
            "sec_log_provider": "PROVIDER:",
            "sec_log_create": "CREARE CONT:",
            
            "sec_rec_email": "Verifică adresa de email",
            "sec_rec_photo": "Completează poza profil",
            "sec_rec_ok_title": "TOATE SISTEMELE OK",
            "sec_rec_ok_desc": "Nicio vulnerabilitate critică.",
            "sec_rec_warn_title": "ATENȚIE",
            "sec_rec_warn_desc": "pentru scor maxim.",

            // --- NAVIGARE & MENIURI ---
            "nav_home": "Acasă", "nav_search": "Caută", "nav_analytics": "Analiză", "nav_premium": "Premium",
            "nav_profile": "Profil", "nav_achievements": "Realizări", "nav_notifications": "Notificări", "nav_more": "Mai multe",
            "settings_title": "Setări", "adv_settings_title": "Setări Avansate", "adv_settings_desc": "Gestionează configurațiile complexe.",
            "nav_vibe_journal": "Jurnal",
            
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
            
            // --- TITLURI PAGINI (Module) ---
            "lang_title": "Limbă", "lang_desc": "Alege limba preferată.", "lang_app_language": "Limba Aplicației",
            
            "curr_app_title": "Moneda Aplicației", 
            "curr_desc": "Selectează moneda preferată pentru afișare și tranzacții.", 
            "curr_search_hint": "Caută moneda...",
            "curr_title": "Monedă",

            // Timp
            "time_title": "Management Timp", "time_desc": "Monitorizează utilizarea și setează limite.",
            "time_today": "ASTĂZI", "time_average": "Media Zilnică", "time_limit_btn": "Setează Limită",
            "time_sleep_mode": "Mod Somn", "time_sleep_desc": "Ecran gri pe timpul nopții",
            
            "limit_title": "Limită Zilnică", "limit_desc": "Setează un timp maxim pe zi.", "limit_set_btn": "Salvează Limita", "limit_cancel_btn": "Șterge Limita",
            "status_off": "Oprit", "notif_stop": "Oprește notificările",
            
            // Zile scurte
            "day_mo": "L", "day_tu": "M", "day_we": "M", "day_th": "J", "day_fr": "V", "day_sa": "S", "day_su": "D",

            // --- SETĂRI AVANSATE (NOU) ---
            "adv_page_title": "Setări avansate",
            "adv_page_desc": "Gestionează securitatea, datele și conexiunile contului tău VibeLink.",
            
            "adv_data_title": "Date și publicitate",
            "adv_data_desc": "Gestionează datele partajate",
            
            "adv_email_title": "Schimbă email",
            "adv_email_desc": "Actualizează adresa de contact",
            
            "adv_pass_title": "Schimbă parolă",
            "adv_pass_desc": "Protejează-ți contul",
            
            "adv_2fa_title": "Verificare în doi pași",
            "adv_2fa_desc": "Securitate sporită",
            
            // Țară & Regiune
            "country_title": "Țară și Regiune", "country_desc": "Selectează regiunea preferată pentru conținut localizat.", "country_search_hint": "Caută țara...",

            "acc_title": "Accesibilitate", "acc_desc": "Personalizează afișarea și interacțiunea.",
            "acc_dark_mode": "Mod Întunecat", "acc_dark_desc": "Activează schema închisă",
            "acc_screen_reader": "Cititor Ecran", "acc_reader_desc": "Suport pentru nevăzători",
            "acc_font_size": "Mărime Font", "acc_font_desc": "Ajustează textul",
            "acc_contrast": "Contrast Ridicat", "acc_contrast_desc": "Culori mai puternice",
            "acc_motion": "Reduce Mișcarea", "acc_motion_desc": "Oprește animațiile",
            "acc_highlight": "Evidențiere Acțiuni", "acc_highlight_desc": "Contur elemente active",
            
            "notif_title": "Notificări", "notif_desc": "Gestionează alertele și email-urile.",
            "notif_push": "Notificări Push", "notif_email": "Noutăți pe Email", "notif_marketing": "Marketing & Oferte",
            "notif_master_title": "Permite Notificări", "notif_master_desc": "Activează sau pune pe pauză toate notificările.",
            "notif_types_title": "Tipuri de notificări", "notif_messages": "Mesaje Noi", "notif_matches": "Match-uri Noi", "notif_updates": "Noutăți Aplicație",
            
            // Emoții
            "emotions_title": "Emoții Preferate", "emotions_desc": "Selectează emoțiile pe care vrei să le urmărești.",
            
            "explicit_title": "Filtru Conținut Explicit", "explicit_desc": "Protejează-te de conținut sensibil.",
            "explicit_toggle_title": "Activează Filtrarea", "explicit_toggle_desc": "Ascunde automat imaginile sensibile.",
            "explicit_examples_title": "Cum funcționează", "explicit_hidden_label": "Ascuns", "explicit_caption_on": "Când filtrul este PORNIT", "explicit_caption_off": "Conținut sigur", "explicit_options_title": "Nivel de protecție",

            //FAQ
            "faq_title": "Întrebări frecvente",
            "search_faq_hint": "Caută...",
            "faq_tab_general": "General",
            "faq_tab_recent": "Recent",
            "faq_tab_community": "Comunitate",
            "faq_add_question": "Pune o întrebare",
            "faq_add_question_title": "Adaugă o întrebare nouă",
            "faq_question_hint": "Întrebarea ta...",
            "dialog_cancel_button": "Anulează",
            "faq_submit": "Trimite",
            "faq_no_results": "Nu s-au găsit rezultate.",
            "faq_question_sent_snackbar": "Întrebare trimisă! O vom revizui și te vom anunța după aprobare.",
            "faq_question_error_snackbar": "Eroare la trimitere. Încearcă din nou.",
            "faq_q1": "Cum îmi resetez parola?",
            "faq_a1": "Mergi la setări, secțiunea securitatea contului și apasă pe resetare parolă.",
            "faq_q2": "Îmi pot schimba numele de utilizator?",
            "faq_a2": "Da, îți poți schimba numele o dată la 30 de zile din setările profilului.",
            "faq_q3": "Unde găsesc conținutul salvat?",
            "faq_a3": "Conținutul salvat se află în tab-ul contului, la secțiunea 'Salvate'.",
            "faq_q4": "Cum raportez o problemă?",
            "faq_a4": "Folosește secțiunea 'Raportează o problemă' din meniul de suport.",
            "faq_q5": "Aplicația este gratuită?",
            "faq_a5": "Da, funcțiile de bază ale aplicației sunt complet gratuite.",
            "faq_q6": "Cum îmi pot șterge contul?",
            "faq_a6": "Îți poți șterge contul din secțiunea de management aflată la finalul setărilor.",

            // --- VIZIBILITATE / CONFIDENȚIALITATE (MOD PROFESIONAL) ---
            "privacy_mgmt_title": "Administrare Confidențialitate",
            "privacy_mgmt_desc": "Configurează parametrii de vizibilitate și protocoalele de interacțiune externă.",
            "private_mode_title": "Mod Profil Restricționat",
            "private_mode_desc": "Activarea acestui protocol restricționează accesul la datele biografice și conținutul multimedia exclusiv pentru conexiunile validate. Entitățile neautorizate vor vizualiza doar identitatea publică limitată.",
            "system_mechanics_title": "Mecanisme de Funcționare",
            "connection_req_title": "Solicitări de Conexiune",
            "connection_req_desc": "Stabilirea conexiunilor necesită aprobare explicită prealabilă. Dețineți controlul absolut asupra extinderii rețelei personale.",
            "public_indexing_title": "Indexare și Vizibilitate",
            "public_indexing_desc": "Profilul rămâne indexabil în rezultatele căutării, însă conținutul detaliat este criptat vizual până la validarea relației de prietenie.",
            "msg_filtering_title": "Filtrarea Corespondenței",
            "msg_filtering_desc": "Comunicările inițiate de utilizatori neafiliați sunt redirecționate automat către registrul de solicitări secundare, fără a genera notificări invazive.",

            // --- SECURITATE CONT (NOU) ---
            "security_title": "Centru de Securitate",
            "sec_group_threats": "Scanare Amenințări",
            "sec_group_network": "Securitate Rețea",
            "sec_group_data": "Gestionare Date",

            // --- TRADUCERI DINAMICE (DATE) ---
            "lang_en": "Engleză", "lang_ro": "Română", "lang_es": "Spaniolă", "lang_fr": "Franceză", "lang_de": "Germană", "lang_it": "Italiană", "lang_pt": "Portugheză", "lang_ru": "Rusă", "lang_ja": "Japoneză", "lang_zh": "Chineză", "lang_tr": "Turcă", "lang_hu": "Maghiară",

            "curr_USD": "Dolar American", "curr_EUR": "Euro", "curr_RON": "Leu Românesc", "curr_GBP": "Liră Sterlină", "curr_JPY": "Yen Japonez", "curr_CHF": "Franc Elvețian", "curr_CAD": "Dolar Canadian", "curr_AUD": "Dolar Australian", "curr_CNY": "Yuan Chinezesc", "curr_INR": "Rupie Indiană", "curr_RUB": "Rublă Rusească", "curr_BRL": "Real Brazilian", "curr_MXN": "Peso Mexican", "curr_ZAR": "Rand Sud-African",

            // EMOȚII
            "emo_Happy": "Fericit", "emo_Enthusiastic": "Entuziast", "emo_Loved": "Iubit", "emo_Grateful": "Recunoscător", "emo_Calm": "Calm", "emo_Delighted": "Încântat", "emo_Optimistic": "Optimist", "emo_Satisfied": "Satisfăcut", "emo_Relaxed": "Relaxat", "emo_Hopeful": "Plin de speranță", "emo_Playful": "Jucăuș", "emo_Inspired": "Inspirat", "emo_Motivated": "Motivat", "emo_Serene": "Senin", "emo_Peaceful": "Pașnic", "emo_Dreamy": "Visător", "emo_Ecstasy": "Extaz", "emo_Fascinated": "Fascinat", "emo_Relief": "Ușurare", "emo_Fulfillment": "Împlinire",
            "emo_Sad": "Trist", "emo_Lonely": "Singur", "emo_Frustrated": "Frustrat", "emo_Tired": "Obosit", "emo_Anxious": "Anxios", "emo_Melancholy": "Melancolic", "emo_Disappointed": "Dezamăgit", "emo_Guilty": "Vinovat", "emo_Pitiful": "Jalnic", "emo_Ashamed": "Rușinat", "emo_Afraid": "Speriat", "emo_Shy": "Timid", "emo_Bored": "Plictisit", "emo_Empty": "Gol", "emo_Apathy": "Apatic", "emo_Hurt": "Rănit", "emo_Vulnerable": "Vulnerabil", "emo_Abandoned": "Părăsit", "emo_Painful": "Îndurerat",
            "emo_Nervous": "Nervos", "emo_Upset": "Supărat", "emo_Manic": "Maniacal", "emo_Agitated": "Agitat", "emo_Irritated": "Iritat", "emo_Eager": "Nerăbdător", "emo_Jealous": "Gelos", "emo_Envy": "Invidios", "emo_Annoyed": "Deranjat", "emo_Resentment": "Resentiment", "emo_Contempt": "Dispreț", "emo_Disgust": "Dezgust", "emo_Tense": "Tensionat", "emo_Stressed": "Stresat", "emo_Agony": "Agonie",
            "emo_Surprised": "Surprins", "emo_Curious": "Curios", "emo_Shocked": "Șocat", "emo_Amazed": "Uimit", "emo_Dread": "Groază", "emo_Fear": "Frică", "emo_Confusion": "Confuzie", "emo_Astonishment": "Uimire",
            "emo_Neutral": "Neutru", "emo_Indifferent": "Indiferent", "emo_Romantic": "Romantic", "emo_Nostalgic": "Nostalgic", "emo_Bold": "Îndrăzneț", "emo_Proud": "Mândru", "emo_Brave": "Curajos", "emo_Admiring": "Admirativ", "emo_Respect": "Respect", "emo_Compassion": "Compasiune", "emo_Peace": "Pace", "emo_Trust": "Încredere", "emo_Depressed": "Deprimat",

        }
    },

    init: function() {
        // Traducem tot la start
        this.translatePage();
    },

    setLanguage: function(langCode) {
        if (this.currentLang === langCode) return;
        console.log(`[Manager] Setare limbă: ${langCode}. Se execută Reload...`);
        localStorage.setItem('appLang', langCode);
        this.currentLang = langCode;
        location.reload(); 
    },

    translatePage: function() {
        // 1. Traducem TEXTELE (innerHTML) - Caută elemente cu data-i18n
        const elements = document.querySelectorAll('[data-i18n]');
        elements.forEach(el => {
            const key = el.getAttribute('data-i18n');
            const text = this.getText(key);
            
            if (text) {
                // Dacă e input/textarea și a fost folosit greșit data-i18n, punem placeholder
                if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
                    el.placeholder = text; 
                } else {
                    el.innerHTML = text; // Folosim innerHTML pentru restul
                }
            }
        });

        // 2. Traducem PLACEHOLDER-ele (Specific pentru Input-uri)
        const inputs = document.querySelectorAll('[data-i18n-placeholder]');
        inputs.forEach(el => {
            const key = el.getAttribute('data-i18n-placeholder');
            const text = this.getText(key);
            if (text) {
                el.setAttribute('placeholder', text);
            }
        });
    },
    
    getText: function(key) {
        if (this.translations[this.currentLang] && this.translations[this.currentLang][key]) {
            return this.translations[this.currentLang][key];
        }
        return this.translations['en'][key] || key;
    }
};

// Pornim managerul
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => LanguageProvider.init());
} else {
    LanguageProvider.init();
}

window.LanguageProvider = LanguageProvider;