const initAboutApp = () => {
    
    const githubBtn = document.getElementById('btn-github');
    const twitterBtn = document.getElementById('btn-twitter');
    const websiteBtn = document.getElementById('btn-website');

    if (githubBtn) {
        githubBtn.addEventListener('click', () => {
            window.open('https://github.com/', '_blank');
        });
    }

    if (twitterBtn) {
        twitterBtn.addEventListener('click', () => {
            window.open('https://twitter.com/', '_blank');
        });
    }

    if (websiteBtn) {
        websiteBtn.addEventListener('click', () => {
            window.open('https://yourwebsite.com/', '_blank');
        });
    }

    if (window.LanguageProvider && typeof window.LanguageProvider.translatePage === 'function') {
        window.LanguageProvider.translatePage();
    }
};

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAboutApp);
} else {
    initAboutApp();
}

window.initAboutApp = initAboutApp;