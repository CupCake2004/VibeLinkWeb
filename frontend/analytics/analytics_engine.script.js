// analytics.engine.js
// AURA NEURAL ENGINE (Simulare NLP & Analiză Vectorială)

const AURA_BRAIN = {
    // 1. ANALIZATOR SINTACTIC
    analyze: function(rawText) {
        // Protecție: Dacă textul e gol sau invalid, returnăm datele default imediat
        if (!rawText || typeof rawText !== 'string' || rawText.trim().length < 2) {
            return this.getDefaultData();
        }

        const text = rawText.toLowerCase();
        // Tokenizare: găsim doar cuvinte (fără simboluri)
        const tokens = text.match(/\b\w+\b/g) || [];

        // Protecție Critică: Evităm împărțirea la zero
        if (tokens.length === 0) return this.getDefaultData();

        // --- A. DENSITATE LEXICALĂ ---
        const uniqueWords = new Set(tokens);
        const lexicalDensity = (uniqueWords.size / tokens.length) * 100;

        // --- B. ENTROPIE (Coerență) ---
        let entropy = 0;
        uniqueWords.forEach(word => {
            const count = tokens.filter(t => t === word).length;
            const p = count / tokens.length;
            entropy -= p * Math.log2(p);
        });

        // --- C. VECTORIZARE ---
        let vectors = {
            positivity: 0,
            intensity: 0,
            depth: 0,
            grounding: 0
        };

        tokens.forEach((token, index) => {
            if (token.match(/simt|iub|suflet|dor|inima/)) vectors.depth += 1.5;
            if (token.match(/gand|ratiu|logi|plan|analiz/)) vectors.grounding += 1.2;
            if (token.match(/fric|team|durere|intun|greu/)) {
                vectors.positivity -= 1.5;
                vectors.intensity += 1.0;
            }
            if (token.match(/super|bine|feric|multum|pace/)) vectors.positivity += 1.2;
            
            // Cuvintele de la început au impact mai mare
            if (index === 0) vectors.intensity += 0.2;
        });

        // --- D. SCORURI FINALE ---
        // Folosim || 0 pentru a ne asigura că nu trimitem niciodată NaN către grafic
        const energyScore = this.clamp((vectors.intensity * 20) + (lexicalDensity / 2), 10, 95) || 50;
        
        let coherenceScore = 100 - (Math.abs(entropy - 3.5) * 20);
        coherenceScore = this.clamp(coherenceScore, 20, 100) || 50;

        const depthScore = this.clamp(vectors.depth * 15 + (tokens.length > 50 ? 20 : 0), 10, 100) || 30;
        const resonanceScore = this.clamp(50 + (vectors.positivity * 10), 10, 100) || 50;
        const stabilityScore = this.clamp(100 - (vectors.intensity * 10) - (Math.abs(entropy - 3) * 10), 10, 90) || 50;
        const focusScore = this.clamp(lexicalDensity, 30, 100) || 50;

        const moodState = vectors.positivity < -2 ? 'tension' : 'harmony';

        return {
            radar: [energyScore, coherenceScore, depthScore, resonanceScore, stabilityScore, focusScore],
            waveIntensity: coherenceScore,
            depthLevel: depthScore,
            mood: moodState,
            debug: { entropy, lexicalDensity, vectors }
        };
    },

    clamp: function(val, min, max) {
        return Math.min(Math.max(val, min), max);
    },

    getDefaultData: function() {
        return {
            radar: [50, 50, 50, 50, 50, 50],
            waveIntensity: 50,
            depthLevel: 30,
            mood: 'neutral'
        };
    }
};

// Export global sigur
window.AURA_BRAIN = AURA_BRAIN;