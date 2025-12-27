console.log("✅ Privacy Policy Script Loaded");

window.initPrivacyPolicy = function(containerId) {
    console.log("🚀 Privacy Policy Initialized");
    
    // Facem scroll sus automat când intrăm în pagină
    const container = document.getElementById(containerId);
    if (container) {
        container.scrollTop = 0;
    }
};