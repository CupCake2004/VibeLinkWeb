import { auth, db } from '../login/firebase-config.js'; 
import { collection, onSnapshot, doc, updateDoc, increment, arrayRemove, arrayUnion } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";
import { getFunctions, httpsCallable } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-functions.js";

const CACHE_KEY = 'vibelink_faqs_cache';

window.initFaq = function(containerId) {
    const container = document.getElementById(containerId || 'faq');
    if (!container) return;

    const searchInput = container.querySelector('#faq-search');
    const clearSearchBtn = container.querySelector('#faq-search-clear');
    const tabs = container.querySelectorAll('.faq-tab');
    const contentWrapper = container.querySelector('#faq-content-wrapper');
    const addBtn = container.querySelector('#faq-add-btn');
    
    const modal = document.getElementById('faq-modal');
    const modalCancel = document.getElementById('faq-modal-cancel');
    const modalSubmit = document.getElementById('faq-modal-submit');
    const modalInput = document.getElementById('faq-new-question');
    const modalStatus = document.getElementById('faq-modal-status');

    let allFaqs = [];
    let currentCategory = 'general';
    let searchQuery = '';
    let unsubscribe = null;
    let currentUserUid = null;

    contentWrapper.innerHTML = '';
    if (typeof LanguageProvider !== 'undefined') LanguageProvider.translatePage();

    // 1. Load from Cache for zero-delay
    const cachedData = sessionStorage.getItem(CACHE_KEY);
    if (cachedData) {
        try {
            allFaqs = JSON.parse(cachedData);
            renderFaqs();
        } catch (e) {
            console.warn("FAQ Cache invalid", e);
        }
    }

    // 2. Auth State
    if (auth) {
        onAuthStateChanged(auth, (user) => {
            currentUserUid = user ? user.uid : null;
            if (allFaqs.length > 0) renderFaqs();
        });
    }

    // 3. Connect to Firestore
    const faqsCollection = collection(db, 'faqs');
    unsubscribe = onSnapshot(faqsCollection, (snapshot) => {
        allFaqs = [];
        snapshot.forEach(documentSnapshot => {
            allFaqs.push({ id: documentSnapshot.id, ...documentSnapshot.data() });
        });
        
        sessionStorage.setItem(CACHE_KEY, JSON.stringify(allFaqs));
        renderFaqs();
    }, (error) => {
        console.error("Firestore Read Error:", error);
    });

    function getTimestampValue(val) {
        if (!val) return 0;
        if (typeof val.toMillis === 'function') return val.toMillis();
        if (typeof val.toDate === 'function') return val.toDate().getTime();
        return new Date(val).getTime();
    }

    function renderFaqs() {
        contentWrapper.innerHTML = '';
        let filtered = allFaqs;
        
        // Get the current active language from your LanguageProvider
        const currentLang = (typeof LanguageProvider !== 'undefined') ? LanguageProvider.currentLang : 'en';
        
        if (searchQuery) {
            filtered = allFaqs.filter(f => {
                let qText = '';
                let aText = '';
                
                // Read from MAP based on current language
                if (typeof f.question === 'object' && f.question !== null) {
                    qText = f.question[currentLang] || f.question['en'] || Object.values(f.question)[0] || '';
                } else {
                    qText = f.question || ''; // Fallback if it's just a string
                }

                if (typeof f.answer === 'object' && f.answer !== null) {
                    aText = f.answer[currentLang] || f.answer['en'] || Object.values(f.answer)[0] || '';
                } else {
                    aText = f.answer || '';
                }

                return qText.toLowerCase().includes(searchQuery) || aText.toLowerCase().includes(searchQuery);
            });
        } else {
            filtered = allFaqs.filter(f => f.category === currentCategory);
            if (currentCategory === 'recent') {
                filtered.sort((a, b) => getTimestampValue(b.created) - getTimestampValue(a.created));
            }
        }

        if (filtered.length === 0) {
            contentWrapper.innerHTML = `<p style="text-align:center; color:var(--text-color-subtitle); margin-top:20px;" data-i18n="faq_no_results">No results.</p>`;
            if (typeof LanguageProvider !== 'undefined') LanguageProvider.translatePage();
            return;
        }

        filtered.forEach(faq => {
            const likedByArray = faq.likedBy || [];
            const userLiked = currentUserUid ? likedByArray.includes(currentUserUid) : false;

            let displayQuestion = '...';
            let displayAnswer = '...';

            // Extract the correct language from the Firestore MAP
            if (typeof faq.question === 'object' && faq.question !== null) {
                displayQuestion = faq.question[currentLang] || faq.question['en'] || Object.values(faq.question)[0] || '...';
            } else {
                displayQuestion = faq.question || '...'; 
            }

            if (typeof faq.answer === 'object' && faq.answer !== null) {
                displayAnswer = faq.answer[currentLang] || faq.answer['en'] || Object.values(faq.answer)[0] || '...';
            } else {
                displayAnswer = faq.answer || '...';
            }

            const card = document.createElement('div');
            card.className = 'faq-item-card';
            
           card.innerHTML = `
                <div class="faq-item-header">
                    <div class="faq-item-title-row">
                        <i class="fa-solid fa-circle-question" style="color: var(--nav-icon-active); font-size: 18px; margin-right: 5px;"></i>
                        <p class="faq-question-text">${displayQuestion}</p>
                    </div>
                    <i class="fa-solid fa-chevron-down faq-item-toggle"></i>
                </div>
                <div class="faq-item-meta">
                    <i class="fa-solid fa-thumbs-up ${userLiked ? 'liked' : ''}"></i>
                    <span>${faq.likes || 0}</span>
                </div>
                <div class="faq-item-body">
                    <p>${displayAnswer}</p>
                </div>
            `;

            const header = card.querySelector('.faq-item-header');
            const body = card.querySelector('.faq-item-body');
            const meta = card.querySelector('.faq-item-meta');

            header.addEventListener('click', () => {
                const isExpanded = card.classList.contains('expanded');
                document.querySelectorAll('.faq-item-card').forEach(c => {
                    if (c !== card) {
                        c.classList.remove('expanded');
                        c.querySelector('.faq-item-body').style.maxHeight = null;
                    }
                });
                
                if (!isExpanded) {
                    card.classList.add('expanded');
                    body.style.maxHeight = body.scrollHeight + "px";
                } else {
                    card.classList.remove('expanded');
                    body.style.maxHeight = null;
                }
            });

            meta.addEventListener('click', async (e) => {
                e.stopPropagation();
                if (!currentUserUid) return;

                const faqRef = doc(db, 'faqs', faq.id);

                try {
                    const likeIcon = meta.querySelector('i');
                    const likeCountSpan = meta.querySelector('span');
                    let currentLikes = parseInt(likeCountSpan.textContent) || 0;

                    if (userLiked) {
                        likeIcon.classList.remove('liked');
                        likeCountSpan.textContent = Math.max(0, currentLikes - 1);
                        await updateDoc(faqRef, {
                            likes: increment(-1),
                            likedBy: arrayRemove(currentUserUid)
                        });
                    } else {
                        likeIcon.classList.add('liked');
                        likeCountSpan.textContent = currentLikes + 1;
                        await updateDoc(faqRef, {
                            likes: increment(1),
                            likedBy: arrayUnion(currentUserUid)
                        });
                    }
                } catch (err) {
                    console.error("Like interaction error:", err);
                }
            });

            contentWrapper.appendChild(card);
        });

        if (typeof LanguageProvider !== 'undefined') LanguageProvider.translatePage();
    }

    tabs.forEach(tab => {
        tab.addEventListener('click', (e) => {
            tabs.forEach(t => t.classList.remove('active'));
            e.target.classList.add('active');
            currentCategory = e.target.getAttribute('data-category');
            searchQuery = '';
            searchInput.value = '';
            clearSearchBtn.style.display = 'none';
            renderFaqs();
        });
    });

    searchInput.addEventListener('input', (e) => {
        searchQuery = e.target.value.trim().toLowerCase();
        clearSearchBtn.style.display = searchQuery ? 'block' : 'none';
        renderFaqs();
    });

    clearSearchBtn.addEventListener('click', () => {
        searchInput.value = '';
        searchQuery = '';
        clearSearchBtn.style.display = 'none';
        renderFaqs();
    });

    addBtn.addEventListener('click', () => {
        modalInput.value = '';
        modalStatus.style.display = 'none';
        modal.style.display = 'flex';
    });

    modalCancel.addEventListener('click', () => {
        modal.style.display = 'none';
    });

    modalSubmit.addEventListener('click', async () => {
        const questionText = modalInput.value.trim();
        if (!questionText) return;

        modalSubmit.disabled = true;
        modalStatus.style.display = 'block';
        modalStatus.style.color = '#FFFFFF';
        modalStatus.textContent = '...';

        try {
            const functions = getFunctions();
            const addFAQFunction = httpsCallable(functions, 'addFAQQuestion');
            
            // Trimitem doar textul brut către Cloud Function
            await addFAQFunction({ question: questionText });
            
            modalStatus.style.color = '#00C851';
            modalStatus.setAttribute('data-i18n', 'faq_question_sent_snackbar');
            if (typeof LanguageProvider !== 'undefined') LanguageProvider.translatePage();
            
            setTimeout(() => {
                modal.style.display = 'none';
                modalSubmit.disabled = false;
                modalInput.value = '';
            }, 3000);
        } catch (error) {
            console.error("Cloud Function Add FAQ Error:", error);
            modalStatus.style.color = '#ff4444';
            modalStatus.setAttribute('data-i18n', 'faq_question_error_snackbar');
            if (typeof LanguageProvider !== 'undefined') LanguageProvider.translatePage();
            modalSubmit.disabled = false;
        }
    });
};

if (document.getElementById('faq')) {
    window.initFaq('faq');
}