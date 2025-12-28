console.log("✅ Complex Cookies Dashboard Loaded");

window.initCookiesPolicy = function(containerId) {
    console.log(`🚀 Init Dashboard Cookies în: ${containerId}`);
    
    const container = document.getElementById(containerId);
    if(container) {
        container.style.display = "block";
        const scrollArea = container.querySelector('#complex-scroll-area');
        if(scrollArea) scrollArea.scrollTop = 0;
    }

    setTimeout(() => {
        setupComplexScrollSpy();
    }, 300);
};

window.scrollToSection = function(event, sectionId) {
    event.preventDefault();
    const section = document.getElementById(sectionId);
    const scrollContainer = document.getElementById('complex-scroll-area');
    
    if (section && scrollContainer) {
        const topPos = section.offsetTop - 30;
        scrollContainer.scrollTo({ top: topPos, behavior: 'smooth' });
        
        document.querySelectorAll('.c-link').forEach(l => l.classList.remove('active'));
        if(event.currentTarget) event.currentTarget.classList.add('active');
    }
};

function setupComplexScrollSpy() {
    const container = document.getElementById('complex-scroll-area');
    const sections = document.querySelectorAll('.observer-section');
    const navLinks = document.querySelectorAll('.c-link');

    if (!container || sections.length === 0) return;

    container.addEventListener('scroll', () => {
        let current = '';
        sections.forEach(section => {
            const sectionTop = section.offsetTop;
            if (container.scrollTop >= (sectionTop - 250)) {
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