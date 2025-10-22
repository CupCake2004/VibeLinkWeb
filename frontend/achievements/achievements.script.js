console.log("Script-ul pentru pagina Achievements s-a încărcat.");

// Aici vei adăuga logica specifică pentru:
// 1. Preluarea datelor despre achievements (probabil din Firestore)
// 2. Generarea dinamică a cardurilor de achievement în '.achievements-grid'
// 3. Actualizarea progresului pentru fiecare achievement

// Exemplu: Funcție care ar putea prelua datele (simulată)
const loadAchievements = async () => {
    console.log("Se încarcă datele despre achievements...");
    // TODO: Înlocuiește cu un apel real la Firestore
    
    // Simulare date primite
    const userAchievements = [
        { id: 'first_chat', name: 'Primul Chat', description: 'Ai început prima ta conversație.', unlocked: true, progress: 1, total: 1 },
        { id: 'friendly', name: 'Prietenos', description: 'Conectează-te cu 10 utilizatori diferiți.', unlocked: false, progress: 3, total: 10 },
        { id: 'explorer', name: 'Explorator', description: 'Folosește funcția de căutare de 5 ori.', unlocked: false, progress: 0, total: 5 },
        { id: 'premium', name: 'Premium', description: 'Devino membru Premium.', unlocked: false, progress: 0, total: 1 }
    ];

    const grid = document.querySelector('.achievements-grid');
    if (grid) {
        grid.innerHTML = ''; // Golește cardurile exemplu din HTML
        
        userAchievements.forEach(ach => {
            const card = document.createElement('div');
            card.classList.add('achievement-card');
            card.classList.toggle('unlocked', ach.unlocked);
            card.classList.toggle('locked', !ach.unlocked);

            const iconClass = ach.unlocked ? 'fas fa-check-circle' : getIconForAchievement(ach.id); // Funcție ajutătoare pt iconițe
            const progressPercent = ach.total > 0 ? (ach.progress / ach.total) * 100 : (ach.unlocked ? 100 : 0);

            card.innerHTML = `
                <i class="${iconClass} achievement-icon"></i>
                <h2>${ach.name}</h2>
                <p>${ach.description}</p>
                <div class="progress-bar">
                    <div class="progress" style="width: ${progressPercent}%;"></div>
                </div>
                ${!ach.unlocked && ach.total > 1 ? `<span class="progress-text">${ach.progress} / ${ach.total}</span>` : ''}
            `;
            grid.appendChild(card);
        });
    }
};

// Funcție ajutătoare pentru a mapa ID-ul achievement-ului la o iconiță Font Awesome
const getIconForAchievement = (id) => {
    switch(id) {
        case 'first_chat': return 'fas fa-comments';
        case 'friendly': return 'fas fa-user-friends';
        case 'explorer': return 'fas fa-star';
        case 'premium': return 'fas fa-crown';
        default: return 'fas fa-question-circle'; // Iconiță default
    }
};

// Încărcăm datele la pornirea paginii
loadAchievements();