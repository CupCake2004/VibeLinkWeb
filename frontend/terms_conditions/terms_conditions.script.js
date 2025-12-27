console.log("✅ Terms Script Loaded");

// ATENȚIE: Numele trebuie să fie exact 'initTermsConditions'
window.initTermsConditions = function(containerId) {
    console.log(`🚀 Terms Initialized`);
    
    const container = document.getElementById(containerId);
    if (container) {
        container.scrollTop = 0;
    }
};