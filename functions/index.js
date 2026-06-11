const { onDocumentCreated } = require("firebase-functions/v2/firestore");
const { onCall } = require("firebase-functions/v2/https");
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

async function callGemini(promptText, systemInstruction = null, isJson = false) {
    const projectId = 'vibelink3-888ba';
    const modelId = 'gemini-3.5-flash';
    
    const endpoint = `https://aiplatform.googleapis.com/v1/projects/${projectId}/locations/global/publishers/google/models/${modelId}:generateContent`;
    
    const accessToken = await admin.credential.applicationDefault().getAccessToken();

    let requestBody = {
        contents: [
            {
                role: 'user',
                parts: [{ text: promptText }]
            }
        ],
        generationConfig: {}
    };

    if (systemInstruction) {
        requestBody.systemInstruction = {
            parts: [{ text: systemInstruction }]
        };
    }

    if (isJson) {
        requestBody.generationConfig.responseMimeType = "application/json";
    }

    const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${accessToken.access_token}`,
            'Content-Type': 'application/json'
        },
        body: JSON.stringify(requestBody)
    });

    if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Gemini API Fetch Error: ${response.status} - ${errorText}`);
    }

    const data = await response.json();
    
    if (data.candidates && data.candidates.length > 0) {
        return data.candidates[0].content.parts[0].text;
    }
    
    throw new Error("Invalid Gemini response structure");
}

exports.getDailyPrompt = onCall(async (request) => {
    try {
        const promptText = "Generate a single, deep, cinematic, and introspective journaling prompt (maximum 15 words). Speak directly to the user. Do not use quotes. Example: What silent victory did you achieve today?";
        
        const responseText = await callGemini(promptText, null, false);
        const cleanText = responseText.trim();
        
        return { success: true, prompt: cleanText };
    } catch (error) {
        logger.error("Daily Prompt Error:", error.message);
        return { success: false, prompt: "What is taking up the most space in your mind today?" };
    }
});

async function generateImages(promptText) {
    const projectId = 'vibelink3-888ba';
    const location = 'us-central1';
    const modelId = 'imagen-4.0-generate-001';
    const endpoint = `https://${location}-aiplatform.googleapis.com/v1/projects/${projectId}/locations/${location}/publishers/google/models/${modelId}:predict`;

    const accessToken = await admin.credential.applicationDefault().getAccessToken();

    const requestBody = {
        instances: [{ prompt: promptText }],
        parameters: {
            sampleCount: 2,
            outputOptions: { mimeType: "image/jpeg" }
        }
    };

    const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${accessToken.access_token}`,
            'Content-Type': 'application/json'
        },
        body: JSON.stringify(requestBody)
    });

    if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Imagen API error: ${response.status} - ${errorText}`);
    }

    const data = await response.json();
    if (data.predictions && data.predictions.length >= 2) {
        return [
            `data:image/jpeg;base64,${data.predictions[0].bytesBase64Encoded}`,
            `data:image/jpeg;base64,${data.predictions[1].bytesBase64Encoded}`
        ];
    }
    throw new Error("Invalid predictions format");
}

exports.analyzeVibe = onCall(async (request) => {
    const userText = request.data.text;
    
    if (!userText || userText.trim().length === 0) {
        return { success: false, error: "No text provided." };
    }

    let rawOutput = "";

    try {
        const systemPrompt = `
        You are a cinematic mood journal AI. Analyze the following text from the user: "${userText}".
        Respond ONLY with a valid JSON object. Do not use markdown tags like \`\`\`json.
        The JSON must contain exactly these three keys:
        1. "palette": Choose exactly one from: "weeping-grey", "golden-hour", "crimson-passion", "restless-blue", "enigmatic-dark", "emerald-calm".
        2. "reflection": A poetic, cinematic, and empathetic 2-sentence reflection on the user's mood. Speak directly to the user.
        3. "visualPrompt": A descriptive, comma-separated prompt for an AI image generator to create abstract, moody art matching this emotion (e.g., "abstract oil painting, dark stormy ocean, neon lights, cinematic lighting").
        `;

        rawOutput = await callGemini(userText, systemPrompt, true);
        
        const cleanedText = rawOutput.replace(/```json/gi, "").replace(/```/g, "").trim();
        const aiData = JSON.parse(cleanedText);

        let img1 = "";
        let img2 = "";

        try {
            const images = await generateImages(aiData.visualPrompt);
            img1 = images[0];
            img2 = images[1];
        } catch (imgError) {
            logger.error("Image Generation Error:", imgError.message);
            img1 = "https://images.unsplash.com/photo-1541961017774-22349e4a1262?q=80&w=1000&auto=format&fit=crop"; 
            img2 = "https://images.unsplash.com/photo-1579783902614-a3fb3927b6a5?q=80&w=1000&auto=format&fit=crop";
        }

        return {
            success: true,
            palette: aiData.palette,
            reflection: aiData.reflection,
            visualPrompt: aiData.visualPrompt,
            img1: img1,
            img2: img2
        };

    } catch (error) {
        logger.error("AI Generation Error:", error.message);
        if (rawOutput) logger.error("Raw AI Output:", rawOutput);
        return { success: false, error: "The AI is resting. Try again later." };
    }
});