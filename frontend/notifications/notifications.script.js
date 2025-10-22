console.log("Script-ul pentru pagina Notificări s-a încărcat.");

// Referințe către elemente
const markReadBtn = document.querySelector('.mark-read-btn'); // S-ar putea să nu mai existe
const notificationItems = document.querySelectorAll('.notification-item');
const filterLink = document.querySelector('.filter-link');

// Funcție pentru a marca o notificare ca citită (vizual)
const markAsRead = (item) => {
    // În noul design, nu mai avem clase 'read'/'unread',
    // poate doar scoatem un indicator vizual dacă e cazul.
    console.log("Marcăm ca citit (vizual):", item);
};

// Adaugă funcționalitate la link-ul "Filtrează"
if (filterLink) {
    filterLink.addEventListener('click', () => {
        console.log('Se deschide meniul de filtrare...');
        // TODO: Implementează logica pentru filtru
        alert('Funcționalitatea de filtrare va fi implementată.');
    });
}

// Adaugă funcționalitate de click pe fiecare notificare
notificationItems.forEach(item => {
    item.addEventListener('click', (event) => {
        // Verificăm dacă s-a dat click pe butonul de acțiune
        if (event.target.classList.contains('action-button')) {
            console.log('S-a apăsat butonul de acțiune!');
            alert('Acțiune specifică notificării (ex: Urmărește).');
            // Oprim propagarea ca să nu se marcheze ca citit
            event.stopPropagation(); 
        } else {
            console.log('S-a apăsat pe notificare (marcare ca citit).');
            markAsRead(item);
            // TODO: Trimite la server actualizarea pentru această notificare specifică.
            // TODO: Navighează undeva dacă e cazul (ex: profilul utilizatorului)
        }
    });
});

// TODO: Implementează preluarea notificărilor reale din Firestore
// și generarea dinamică a listei în '.notifications-content'.