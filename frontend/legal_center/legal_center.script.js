console.log("✅ Legal Center Script Loaded");

// Această funcție ESTE OBLIGATORIE pentru că settings.js o caută!
window.initLegalCenter = function(containerId) {
    console.log(`🚀 Legal Center Initialized in: ${containerId}`);
    
    // Verificare de siguranță: ne asigurăm că overlay-ul e vizibil
    const container = document.getElementById(containerId);
    if (container) {
        container.style.display = 'block';
        container.scrollTop = 0; // Resetăm scroll-ul sus
    }
};