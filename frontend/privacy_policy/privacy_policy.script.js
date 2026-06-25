window.initPrivacyPolicy = function(containerId) {
    const container = document.getElementById(containerId);
    if(container) {
        container.style.setProperty('position', 'fixed', 'important');
        container.style.setProperty('top', '0', 'important');
        container.style.setProperty('left', '0', 'important');
        container.style.setProperty('width', '100%', 'important');
        container.style.setProperty('height', '100%', 'important');
        container.style.setProperty('z-index', '10000', 'important');
        container.style.setProperty('display', 'flex', 'important');
        
        const scrollArea = container.querySelector('#privacy-scroll-area');
        if(scrollArea) scrollArea.scrollTop = 0;

        const onPopState = function() {
            container.style.setProperty('display', 'none', 'important');
            window.removeEventListener('popstate', onPopState);
        };
        window.addEventListener('popstate', onPopState);
    }

    setupPrivacyScrollSpy();
};

window.scrollToSection = function(event, sectionId) {
    event.preventDefault();
    const section = document.getElementById(sectionId);
    const scrollContainer = document.getElementById('privacy-scroll-area');
    
    if (section && scrollContainer) {
        const topPos = section.offsetTop - 30;
        scrollContainer.scrollTo({ top: topPos, behavior: 'smooth' });
        
        const navLinks = scrollContainer.parentElement.querySelectorAll('.c-link');
        navLinks.forEach(l => l.classList.remove('active'));
        if(event.currentTarget) event.currentTarget.classList.add('active');
    }
};

function setupPrivacyScrollSpy() {
    const container = document.getElementById('privacy-scroll-area');
    
    if (!container) return;

    const sections = container.querySelectorAll('.observer-section');
    const navLinks = container.parentElement.querySelectorAll('.c-link');

    if (sections.length === 0) return;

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