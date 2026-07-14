import { db, auth } from '../login/firebase-config.js';
import { collection, query, where, orderBy, onSnapshot, writeBatch, doc } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";

window.init_notif = function() {
    const notifContainer = document.getElementById('notifications-container');
    const markReadBtn = document.getElementById('mark-all-read-btn');
    
    const currentUser = auth.currentUser;
    if (!currentUser) return;

    let unreadDocs = []; 

    const notifQuery = query(
        collection(db, "notifications"), 
        where("userId", "==", currentUser.uid),
        orderBy("timestamp", "desc")
    );

    onSnapshot(notifQuery, (snapshot) => {
        unreadDocs = []; 

        if (snapshot.empty) {
            const emptyText = window.LanguageProvider ? window.LanguageProvider.getText('notif_empty') : "You have no new notifications at the moment.";
            notifContainer.innerHTML = `
                <div class="empty-state-dropdown">
                    <i class="fa-solid fa-envelope-open"></i>
                    <p data-i18n="notif_empty">${emptyText}</p>
                </div>
            `;
            return;
        }

        let notifHtml = '';
        snapshot.forEach((docSnap) => {
            const data = docSnap.data();
            
            if (!data.read) unreadDocs.push(docSnap.id);

            let iconHtml = '<i class="fa-solid fa-bell"></i>';
            if (data.type === 'like') iconHtml = '<i class="fa-solid fa-heart" style="color: #ff4757;"></i>';
            if (data.type === 'comment') iconHtml = '<i class="fa-solid fa-comment" style="color: #3498db;"></i>';
            if (data.type === 'system') iconHtml = '<i class="fa-solid fa-circle-exclamation" style="color: #f1c40f;"></i>';

            const bgStyle = data.read ? 'background: transparent;' : 'background: rgba(128,128,128,0.05);';

            notifHtml += `
                <div style="padding: 12px 20px; border-bottom: 1px solid rgba(128,128,128,0.05); display: flex; gap: 15px; align-items: flex-start; ${bgStyle}">
                    <div style="width: 30px; height: 30px; border-radius: 50%; background: rgba(128,128,128,0.1); display: flex; align-items: center; justify-content: center; font-size: 12px; flex-shrink: 0;">
                        ${iconHtml}
                    </div>
                    <div>
                        <h4 style="margin: 0 0 5px 0; font-size: 13px; color: var(--text-main);">${data.title}</h4>
                        <p style="margin: 0; font-size: 11px; color: var(--text-main); opacity: 0.7; line-height: 1.4;">${data.body}</p>
                    </div>
                </div>
            `;
        });

        notifContainer.innerHTML = notifHtml;
        
        if (unreadDocs.length === 0) {
            markReadBtn.style.opacity = '0.3';
            markReadBtn.style.pointerEvents = 'none';
        } else {
            markReadBtn.style.opacity = '1';
            markReadBtn.style.pointerEvents = 'auto';
        }

    }, (error) => {
        console.error("Error fetching notifications: ", error);
        const errorText = window.LanguageProvider ? window.LanguageProvider.getText('notif_error') : "Error loading notifications.";
        notifContainer.innerHTML = `<div style="text-align: center; color: #ff4757; font-size: 12px; padding: 20px;" data-i18n="notif_error">${errorText}</div>`;
    });

    if (markReadBtn) {
        markReadBtn.addEventListener('click', async () => {
            if (unreadDocs.length === 0) return;

            try {
                const batch = writeBatch(db);
                unreadDocs.forEach(id => {
                    const docRef = doc(db, "notifications", id);
                    batch.update(docRef, { read: true });
                });
                
                await batch.commit();
                console.log("Notifications marked as read.");
            } catch (error) {
                console.error("Error marking notifications: ", error);
            }
        });
    }
};

window.init_notif();