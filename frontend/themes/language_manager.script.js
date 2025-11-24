/* frontend/themes/language_manager.script.js */
/* MANAGER DE TRADUCERI (Cu Restart pentru aplicare sigură) */

const LanguageProvider = {
    currentLang: localStorage.getItem('appLang') || 'en',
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
            "lang_title": "Language", "lang_desc": "Choose your preferred language.", "lang_app_language": "App Language"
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
            "lang_title": "Limbă", "lang_desc": "Alege limba preferată.", "lang_app_language": "Limba Aplicației"
        },
        es: {
            "nav_home": "Inicio", "nav_search": "Buscar", "nav_analytics": "Analítica", "nav_premium": "Premium",
            "nav_profile": "Perfil", "nav_achievements": "Logros", "nav_notifications": "Notificaciones", "nav_more": "Más",
            "settings_title": "Ajustes", "adv_settings_title": "Ajustes Avanzados", "adv_settings_desc": "Gestiona configuraciones complejas.",
            "cat_account": "Cuenta", "cat_preferences": "Preferencias", "cat_security": "Seguridad y Privacidad", "cat_data": "Protección de Datos", "cat_support": "Acerca y Soporte", "cat_management": "Gestión de Cuenta",
            "link_edit_profile": "Editar Perfil", "link_visibility": "Visibilidad del Perfil", "link_active_status": "Estado Activo",
            "link_avatar": "Avatar", "link_saved": "Contenido Guardado", "link_notif": "Notificaciones", "link_emotions": "Emociones Preferidas",
            "link_country": "País y Región", "link_time": "Gestionar Tiempo", "link_language": "Idioma", "link_currency": "Moneda",
            "link_explicit": "Filtro de Contenido Explícito", "link_access": "Accesibilidad", "link_account_sec": "Seguridad de Cuenta",
            "link_privacy": "Política de Privacidad", "link_terms": "Términos y Condiciones", "link_perms": "Permisos de la App", "link_safety": "Centro de Seguridad",
            "link_blocked": "Usuarios Bloqueados", "link_download": "Descargar Datos", "link_about": "Acerca de la App", "link_share": "Compartir App",
            "link_update": "Actualizaciones de la App", "link_report": "Reportar Problema", "link_help": "Ayuda", "link_faq": "FAQ", "link_log": "Registro de Actividad",
            "link_add_account": "Agregar Cuenta", "link_logout": "Cerrar Sesión", "link_delete": "Eliminar Cuenta",
            "lang_title": "Idioma", "lang_desc": "Elige tu idioma preferido.", "lang_app_language": "Idioma de la App"
        },
        de: {
            "nav_home": "Startseite", "nav_search": "Suche", "nav_analytics": "Analyse", "nav_premium": "Premium",
            "nav_profile": "Profil", "nav_achievements": "Erfolge", "nav_notifications": "Benachrichtigungen", "nav_more": "Mehr",
            "settings_title": "Einstellungen", "adv_settings_title": "Erweiterte Einstellungen", "adv_settings_desc": "Verwalte komplexe Konfigurationen.",
            "cat_account": "Konto", "cat_preferences": "Einstellungen", "cat_security": "Sicherheit & Datenschutz", "cat_data": "Datenschutz", "cat_support": "Über & Support", "cat_management": "Kontoverwaltung",
            "link_edit_profile": "Profil bearbeiten", "link_visibility": "Profil Sichtbarkeit", "link_active_status": "Aktiver Status",
            "link_avatar": "Avatar", "link_saved": "Gespeicherte Inhalte", "link_notif": "Benachrichtigungen", "link_emotions": "Bevorzugte Emotionen",
            "link_country": "Land & Region", "link_time": "Zeit verwalten", "link_language": "Sprache", "link_currency": "Währung",
            "link_explicit": "Explizite Inhaltsfilter", "link_access": "Barrierefreiheit", "link_account_sec": "Kontosicherheit",
            "link_privacy": "Datenschutzrichtlinie", "link_terms": "AGB", "link_perms": "App-Berechtigungen", "link_safety": "Sicherheitszentrum",
            "link_blocked": "Blockierte Nutzer", "link_download": "Daten herunterladen", "link_about": "Über App", "link_share": "App teilen",
            "link_update": "App Updates", "link_report": "Problem melden", "link_help": "Hilfe", "link_faq": "FAQ", "link_log": "Aktivitätsprotokoll",
            "link_add_account": "Konto hinzufügen", "link_logout": "Abmelden", "link_delete": "Konto löschen",
            "lang_title": "Sprache", "lang_desc": "Wähle deine bevorzugte Sprache.", "lang_app_language": "App-Sprache"
        },
        fr: {
            "nav_home": "Accueil", "nav_search": "Recherche", "nav_analytics": "Analytique", "nav_premium": "Premium",
            "nav_profile": "Profil", "nav_achievements": "Succès", "nav_notifications": "Notifications", "nav_more": "Plus",
            "settings_title": "Paramètres", "adv_settings_title": "Paramètres avancés", "adv_settings_desc": "Gérer des configurations complexes.",
            "cat_account": "Compte", "cat_preferences": "Préférences", "cat_security": "Sécurité & Confidentialité", "cat_data": "Protection des données", "cat_support": "À propos & Support", "cat_management": "Gestion du compte",
            "link_edit_profile": "Modifier le profil", "link_visibility": "Visibilité du profil", "link_active_status": "Statut actif",
            "link_avatar": "Avatar", "link_saved": "Contenu enregistré", "link_notif": "Notifications", "link_emotions": "Émotions préférées",
            "link_country": "Pays & Région", "link_time": "Gérer le temps", "link_language": "Langue", "link_currency": "Monnaie",
            "link_explicit": "Filtre de contenu explicite", "link_access": "Accessibilité", "link_account_sec": "Sécurité du compte",
            "link_privacy": "Politique de confidentialité", "link_terms": "Conditions d'utilisation", "link_perms": "Permissions de l'app", "link_safety": "Centre de sécurité",
            "link_blocked": "Utilisateurs bloqués", "link_download": "Télécharger les données", "link_about": "À propos de l'app", "link_share": "Partager l'app",
            "link_update": "Mises à jour de l'app", "link_report": "Signaler un problème", "link_help": "Aide", "link_faq": "FAQ", "link_log": "Journal d'activité",
            "link_add_account": "Ajouter un compte", "link_logout": "Déconnexion", "link_delete": "Supprimer le compte",
            "lang_title": "Langue", "lang_desc": "Choisissez votre langue préférée.", "lang_app_language": "Langue de l'application"
        },

        // Pentru restul limbilor (it, pt, nl, da, no, sv, fi, ru, tr, el, cs, ja, ko, zh, he, ar, id, af, en-uk, es-es) urmează același model...
        // Exemplu pentru italiană:
        it: {
            "nav_home": "Home", "nav_search": "Cerca", "nav_analytics": "Analisi", "nav_premium": "Premium",
            "nav_profile": "Profilo", "nav_achievements": "Risultati", "nav_notifications": "Notifiche", "nav_more": "Altro",
            "settings_title": "Impostazioni", "adv_settings_title": "Impostazioni Avanzate", "adv_settings_desc": "Gestisci configurazioni complesse.",
            "cat_account": "Account", "cat_preferences": "Preferenze", "cat_security": "Sicurezza & Privacy", "cat_data": "Sicurezza Dati", "cat_support": "Informazioni & Supporto", "cat_management": "Gestione Account",
            "link_edit_profile": "Modifica Profilo", "link_visibility": "Visibilità Profilo", "link_active_status": "Stato Attivo",
            "link_avatar": "Avatar", "link_saved": "Contenuti Salvati", "link_notif": "Notifiche", "link_emotions": "Emozioni Preferite",
            "link_country": "Paese & Regione", "link_time": "Gestisci Tempo", "link_language": "Lingua", "link_currency": "Valuta",
            "link_explicit": "Filtro Contenuti Espliciti", "link_access": "Accessibilità", "link_account_sec": "Sicurezza Account",
            "link_privacy": "Politica Privacy", "link_terms": "Termini & Condizioni", "link_perms": "Permessi App", "link_safety": "Centro Sicurezza",
            "link_blocked": "Utenti Bloccati", "link_download": "Scarica Dati", "link_about": "Informazioni App", "link_share": "Condividi App",
            "link_update": "Aggiornamenti App", "link_report": "Segnala Problema", "link_help": "Aiuto", "link_faq": "FAQ", "link_log": "Registro Attività",
            "link_add_account": "Aggiungi Account", "link_logout": "Disconnetti", "link_delete": "Elimina Account",
            "lang_title": "Lingua", "lang_desc": "Scegli la lingua preferita.", "lang_app_language": "Lingua dell'App"
        }

        // Restul limbilor urmează același model, se pot completa după necesitate.
    },

    init: function() {
        this.translatePage();
        const overlay = document.getElementById('reloader-overlay');
        if(overlay) setTimeout(() => { overlay.style.display = 'none'; }, 500);
    },

    setLanguage: function(langCode) {
        if (this.currentLang === langCode) return;
        localStorage.setItem('appLang', langCode);
        this.currentLang = langCode;
        const overlay = document.getElementById('reloader-overlay');
        if (overlay) {
            overlay.style.display = 'flex';
            setTimeout(() => overlay.classList.add('visible'), 10);
        }
        console.log(`Limbă setată la: ${langCode}. Restarting...`);
        setTimeout(() => location.reload(), 1000);
    },

    translatePage: function() {
        const elements = document.querySelectorAll('[data-i18n]');
        elements.forEach(el => {
            const key = el.getAttribute('data-i18n');
            let text = null;
            if (this.translations[this.currentLang] && this.translations[this.currentLang][key]) text = this.translations[this.currentLang][key];
            else if (this.translations['en'][key]) text = this.translations['en'][key];
            if (text) {
                if (el.tagName === 'INPUT') el.placeholder = text;
                else el.innerText = text;
            }
        });
    }
};

document.addEventListener('DOMContentLoaded', () => LanguageProvider.init());
window.LanguageProvider = LanguageProvider;
