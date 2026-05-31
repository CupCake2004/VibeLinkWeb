const { onDocumentCreated } = require("firebase-functions/v2/firestore");
const { setGlobalOptions } = require("firebase-functions/v2");
const admin = require("firebase-admin");
const { logger } = require("firebase-functions");

admin.initializeApp();
const db = admin.firestore();

setGlobalOptions({ region: "us-central1" });

const KNOWLEDGE_BASE = {
    "Muzică & Party": ["muzica", "party", "festival", "club", "dans", "radio"],
    "Tech & Coding": ["programare", "cod", "java", "script", "bug", "eroare"],
    "Gaming": ["joc", "play", "steam", "cs", "lol", "fifa", "xbox"],
    "Chill & Lifestyle": ["relax", "somn", "cafea", "vibe", "plimbare"],
    "Scoala & Educatie": ["scoala", "teme", "examen", "invatat", "mate"]
};

function detectTopic(text) {
    if (!text) return null;
    const cleanText = text.toLowerCase();
    for (const [topicName, keywords] of Object.entries(KNOWLEDGE_BASE)) {
        if (keywords.some(keyword => cleanText.includes(keyword))) {
            return topicName;
        }
    }
    return null;
}

exports.updateTrendingOnMessage = onDocumentCreated('messages/{messageId}', async (event) => {
    const snap = event.data;
    if (!snap) {
        return null;
    }

    const text = snap.data().text || "";
    const topicToBoost = detectTopic(text);

    if (!topicToBoost) return null;

    const trendingRef = db.collection("app_data").doc("trending");

    try {
        await db.runTransaction(async (transaction) => {
            const doc = await transaction.get(trendingRef);
            let topics = doc.exists ? (doc.data().topics || []) : [];

            let foundIndex = topics.findIndex(t => t.topic === topicToBoost);
            if (foundIndex >= 0) {
                let oldVol = parseInt(topics[foundIndex].vol) || 0;
                topics[foundIndex].vol = (oldVol + 1) + " msg";
                const item = topics.splice(foundIndex, 1)[0];
                topics.unshift(item);
            } else {
                topics.unshift({ rank: 1, topic: topicToBoost, vol: "1 msg" });
            }

            topics = topics.map((item, index) => ({ ...item, rank: index + 1 })).slice(0, 5);
            transaction.set(trendingRef, { topics: topics }, { merge: true });
        });
    } catch (error) {
        logger.error("Transaction failed: ", error);
    }
    return null;
});