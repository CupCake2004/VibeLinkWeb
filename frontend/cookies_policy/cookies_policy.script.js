window.initCookiesPolicy = function(containerId) {
    const container = document.getElementById(containerId);
    if(container) {
        container.style.setProperty('position', 'fixed', 'important');
        container.style.setProperty('top', '0', 'important');
        container.style.setProperty('left', '0', 'important');
        container.style.setProperty('width', '100%', 'important');
        container.style.setProperty('height', '100%', 'important');
        container.style.setProperty('z-index', '10000', 'important');
        container.style.setProperty('display', 'flex', 'important');
        
        const scrollArea = container.querySelector('#complex-scroll-area');
        if(scrollArea) scrollArea.scrollTop = 0;

        const onPopState = function() {
            container.style.setProperty('display', 'none', 'important');
            window.removeEventListener('popstate', onPopState);
        };
        window.addEventListener('popstate', onPopState);
    }

    setupComplexScrollSpy();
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