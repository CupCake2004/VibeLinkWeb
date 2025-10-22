console.log("Script-ul pentru pagina Premium s-a încărcat.");

// Referințe către butoanele de abonare
const subscribeButtons = document.querySelectorAll('.subscribe-btn');

subscribeButtons.forEach(button => {
    button.addEventListener('click', () => {
        const plan = button.textContent.includes('Lunar') ? 'Lunar' : 'Anual';
        console.log(`Utilizatorul a ales planul: ${plan}`);
        
        // TODO: Aici vei adăuga logica pentru a iniția procesul de plată
        // (ex: integrare cu Stripe, Google Pay, etc.)
        
        alert(`Ai selectat planul ${plan}. Funcționalitatea de plată va fi implementată.`);
    });
});