document.addEventListener('DOMContentLoaded', () => {
    initPremiumLogic();
});

window.initPremiumView = function() {
    initPremiumLogic();
};

function initPremiumLogic() {
    const cards = document.querySelectorAll('.plan-card');
    const subscribeButtons = document.querySelectorAll('.subscribe-btn');

    cards.forEach(card => {
        card.removeEventListener('click', handleCardSelection);
        card.addEventListener('click', handleCardSelection);
    });

    subscribeButtons.forEach(btn => {
        btn.removeEventListener('click', handleSubscription);
        btn.addEventListener('click', handleSubscription);
    });

    function handleCardSelection(e) {
        if (e.target.closest('.subscribe-btn')) return;
        
        cards.forEach(c => c.classList.remove('selected'));
        e.currentTarget.classList.add('selected');
    }

    async function handleSubscription(e) {
        e.stopPropagation();
        const btn = e.currentTarget;
        const cardElement = btn.closest('.plan-card');
        let planName = 'Premium Plan';
        
        if (cardElement) {
            planName = cardElement.getAttribute('data-plan');
            cards.forEach(c => c.classList.remove('selected'));
            cardElement.classList.add('selected');
        } else {
            planName = btn.textContent.includes('Plus') ? 'Vibe Plus' : 'Vibe Pro';
        }
        
        const originalText = btn.innerHTML;

        if (btn.disabled) return;
        btn.disabled = true;

        btn.innerHTML = `<div class="loader-spinner"></div> Processing...`;
        btn.style.opacity = '0.9';

        try {
            await new Promise(resolve => setTimeout(resolve, 1500));
            
            btn.innerHTML = `<i class="fas fa-check"></i> Connected`;
            
            setTimeout(() => {
                alert(`Routing to secure payment gateway for ${planName}...`);
                btn.innerHTML = originalText;
                btn.disabled = false;
                btn.style.opacity = '1';
            }, 800);

        } catch (error) {
            btn.innerHTML = `<i class="fas fa-times"></i> Error`;
            setTimeout(() => {
                btn.innerHTML = originalText;
                btn.disabled = false;
                btn.style.opacity = '1';
            }, 2000);
        }
    }
}