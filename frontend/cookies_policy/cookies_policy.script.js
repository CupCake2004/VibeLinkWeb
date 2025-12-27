console.log("✅ Cookies Policy Script Loaded via Settings Controller");

// Funcția critică așteptată de settings.html
window.initCookiesPolicy = function(containerId) {
    console.log(`🚀 Init Cookies Policy în containerul: ${containerId}`);
    
    // 1. Resetăm Scroll-ul la zero (să fim sus)
    // Căutăm zona de conținut specifică overlay-ului
    const contentArea = document.querySelector('#settings-overlay-container .legal-content');
    if (contentArea) {
        contentArea.scrollTop = 0;
    }

    // 2. Activăm logica de Scroll Spy (ca să se coloreze meniul când dai scroll)
    setupScrollSpy();
};

// Funcție helper pentru navigare fluidă
window.scrollToSection = function(event, sectionId) {
    event.preventDefault();
    
    const section = document.getElementById(sectionId);
    // Căutăm containerul care are scroll (legal-content)
    const container = document.querySelector('#settings-overlay-container .legal-content');
    
    if (section && container) {
        // Calculăm poziția relativă
        const topPos = section.offsetTop - 40; // 40px padding
        container.scrollTo({
            top: topPos,
            behavior: 'smooth'
        });
        
        // Actualizăm vizual clasa active
        document.querySelectorAll('.ls-link').forEach(l => l.classList.remove('active'));
        if(event.currentTarget) event.currentTarget.classList.add('active');
    }
};

function setupScrollSpy() {
    const container = document.querySelector('#settings-overlay-container .legal-content');
    const sections = document.querySelectorAll('.observer-section');
    const navLinks = document.querySelectorAll('.ls-link');

    if (!container || sections.length === 0) return;

    container.addEventListener('scroll', () => {
        let current = '';
        
        sections.forEach(section => {
            const sectionTop = section.offsetTop;
            const sectionHeight = section.clientHeight;
            // Ajustăm offset-ul pentru a detecta secțiunea corectă
            if (container.scrollTop >= (sectionTop - 150)) {
                current = section.getAttribute('id');
            }
        });

        navLinks.forEach(link => {
            link.classList.remove('active');
            if (link.getAttribute('href').includes(current)) {
                link.classList.add('active');
            }
        });
    });
}