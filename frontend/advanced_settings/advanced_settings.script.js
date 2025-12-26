console.log("--- Advanced Settings Script Loaded (Module Mode) ---");

// Definim funcția globală pe care o va apela settings.script.js
window.initAdvancedSettings = function() {
    
    console.log("🚀 Inițializare Advanced Settings...");

    const items = document.querySelectorAll('.advanced-list-wrapper .adv-item');

    if (items.length === 0) {
        console.warn("⚠️ Nu am găsit elementele .adv-item! HTML-ul poate nu e încărcat.");
        return;
    }

    console.log(`Am găsit ${items.length} carduri în setări avansate.`);

    items.forEach(item => {
        // Scoatem vechile listenere (preventiv, deși la reload HTML se pierd oricum)
        const newClone = item.cloneNode(true);
        item.parentNode.replaceChild(newClone, item);

        newClone.addEventListener('click', function() {
            // Verificăm ID-ul acțiunii (data-action)
            const action = this.getAttribute('data-action');
            
            console.log("Acțiune detectată: " + action);

            switch (action) {
                case 'data_ads':
                    if(typeof window.showToast === 'function') window.showToast("Se deschide Date și publicitate...");
                    break;
                
                case 'change_email':
                    if(typeof window.showToast === 'function') window.showToast("Funcție schimbare email...");
                    break;

                case 'change_password':
                    console.log("Navigare către schimbare parolă");
                    break;

                case 'two_factor':
                    console.log("Navigare către 2FA");
                    break;

                default:
                    console.warn("Acțiune necunoscută:", action);
            }
        });
    });
};