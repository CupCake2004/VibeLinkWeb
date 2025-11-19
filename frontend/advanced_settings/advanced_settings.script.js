// advanced_settings.script.js

console.log("--- Advanced Settings Script Loaded ---");

// Funcție care adaugă funcționalitate butoanelor
// Aceasta se auto-execută când fișierul este încărcat
(function initAdvancedSettings() {
    
    // Căutăm toate rândurile cu clasa .adv-row din interiorul containerului #advanced
    const rows = document.querySelectorAll('#advanced .adv-row');

    console.log("Am găsit " + rows.length + " butoane în setări avansate.");

    rows.forEach(row => {
        row.addEventListener('click', function() {
            // Aici luăm textul din buton ca să știm pe ce am apăsat (ex: "Schimbă parolă")
            const actionName = this.querySelector('.adv-main-text').innerText;
            
            console.log("Ai apăsat pe: " + actionName);

            // LOGICA PENTRU FIECARE BUTON
            if (actionName.includes("Date și publicitate")) {
                alert("Deschid setările de Date și Publicitate...");
                // Aici vei putea pune codul să deschidă altă pagină sau modal
            } 
            else if (actionName.includes("Schimbă email")) {
                alert("Aici vom schimba adresa de email.");
            }
            else if (actionName.includes("Schimbă parolă")) {
                alert("Formular schimbare parolă...");
            }
            else if (actionName.includes("Verificare în doi pași")) {
                alert("Configurare 2FA");
            }
        });
    });

})();