(function initializeConversationAnalytics(global) {
    'use strict';

    const CATEGORY_SCHEMA = Object.freeze([
        { id: 'flow', componentIds: ['structure', 'clarity', 'intent'] },
        { id: 'connection', componentIds: ['listening', 'responsiveness', 'depth'] },
        { id: 'emotional', componentIds: ['affect', 'disagreement'] },
        { id: 'reflection', componentIds: ['reflectiveComplexity'] },
        { id: 'sync', componentIds: ['linguisticSync'] }
    ]);

    const STOP_WORDS = new Set([
        'a','ai','am','ar','as','au','ca','ce','cu','da','dar','de','din','doar','e','ea','el','este','eu','fi','fie','fost','in','la','mai','ma','meu','mi','nu','o','pe','pentru','sa','se','si','sunt','te','tu','un','una','unei','unui','the','a','an','and','are','as','at','be','but','by','for','from','he','her','i','if','in','is','it','me','my','not','of','on','or','our','she','so','that','this','to','we','with','you','your'
    ]);

    const WORDS = Object.freeze({
        positive: ['bine','bun','bucur','feric','frumos','grozav','iub','linistit','mulțum','multum','pace','recunoscator','super','calm','glad','good','great','happy','love','peace','thank','wonderful'],
        negative: ['fric','greu','nerv','rau','rău','trist','durere','furios','anxios','upset','sad','angry','afraid','pain','hard','anxious'],
        hostility: ['idiot','prost','taci','urasc','urăsc','stupid','shut up','hate you','moron','loser'],
        acknowledge: ['inteleg','înțeleg','aud ce','are sens','corect','da,','mhm','exact','multumesc ca','mulțumesc că','i understand','i hear','makes sense','exactly','thank you for'],
        validation: ['e firesc','e normal','ai dreptul','te cred','imi pare rau','îmi pare rău','sunt aici','valid','that is understandable','you have every right','i believe you','i am here','sorry you'],
        openQuestion: ['cum ','de ce ','ce ai ','ce crezi','cum te','poti sa-mi','poți să-mi','tell me','how ','why ','what do you','what made you'],
        disclosure: ['simt','m-am simtit','m-am simțit','pentru mine','mi-e','imi este','îmi este','cred ca','cred că','mi-am dat seama','i feel','i felt','for me','i believe','i realized','i am afraid'],
        disagreement: ['nu sunt de acord','nu cred ca','nu cred că','vad diferit','văd diferit','totusi nu','totuși nu','pe de alta parte','pe de altă parte','disagree','i do not think','i see it differently','however, i','on the other hand'],
        repair: ['adica','adică','voiam sa spun','voiam să spun','m-am exprimat','scuze','am inteles gresit','am înțeles greșit','in other words','what i meant','sorry','i misunderstood','let me rephrase'],
        perspective: ['din perspectiva','poate ca','poate că','pe de alta parte','pe de altă parte','inteleg de ce','înțeleg de ce','din punctul tau','din punctul tău','from your perspective','maybe','on the other hand','i can see why'],
        reconsider: ['m-am razgandit','m-am răzgândit','acum inteleg','acum înțeleg','nu m-am gandit','nu m-am gândit','ai dreptate','reconsider','changed my mind','now i understand','had not considered','you are right'],
        integrate: ['deci putem','asta inseamna','asta înseamnă','impreuna','împreună','in concluzie','în concluzie','tinand cont','ținând cont','therefore','this means','together','taking both','in conclusion'],
        causal: ['pentru ca','pentru că','fiindca','fiindcă','deoarece','asa ca','așa că','because','since','therefore','that is why']
    });

    const FUNCTION_WORDS = ['eu','tu','noi','si','și','dar','ca','că','de','la','in','în','pe','cu','pentru','i','you','we','and','but','that','of','to','in','with','for'];

    function clamp(value, minimum = 0, maximum = 100) {
        if (!Number.isFinite(value)) return null;
        return Math.round(Math.min(maximum, Math.max(minimum, value)));
    }

    function average(values) {
        const usable = values.filter(Number.isFinite);
        return usable.length ? usable.reduce((sum, value) => sum + value, 0) / usable.length : null;
    }

    function tokenize(text) {
        return String(text || '').toLocaleLowerCase().match(/[\p{L}\p{N}']+/gu) || [];
    }

    function meaningfulTokens(text) {
        return tokenize(text).filter(token => token.length > 2 && !STOP_WORDS.has(token));
    }

    function includesAny(text, terms) {
        const normalized = String(text || '').toLocaleLowerCase();
        return terms.some(term => normalized.includes(term));
    }

    function countMatches(messages, terms) {
        return messages.reduce((count, message) => count + (includesAny(message.text, terms) ? 1 : 0), 0);
    }

    function timestampOf(value) {
        if (!value) return 0;
        if (typeof value.toMillis === 'function') return value.toMillis();
        if (typeof value.seconds === 'number') return value.seconds * 1000;
        const parsed = new Date(value).getTime();
        return Number.isFinite(parsed) ? parsed : 0;
    }

    function normalizeConversations(conversations) {
        return (Array.isArray(conversations) ? conversations : [])
            .map((conversation, conversationIndex) => {
                const sourceMessages = Array.isArray(conversation?.messages) ? conversation.messages : [];
                const messages = sourceMessages
                    .filter(message => !message?.isSystem && typeof message?.text === 'string' && message.text.trim())
                    .map((message, messageIndex) => ({
                        id: message.id || `${conversationIndex}-${messageIndex}`,
                        text: message.text.trim(),
                        senderId: String(message.senderId || 'unknown'),
                        timestamp: timestampOf(message.createdAt || message.timestamp),
                        conversationId: conversation.id || String(conversationIndex)
                    }))
                    .sort((left, right) => left.timestamp - right.timestamp);

                return { id: conversation?.id || String(conversationIndex), messages };
            })
            .filter(conversation => conversation.messages.length > 0);
    }

    function adjacentReplyPairs(conversations) {
        const pairs = [];
        conversations.forEach(conversation => {
            for (let index = 1; index < conversation.messages.length; index += 1) {
                const previous = conversation.messages[index - 1];
                const current = conversation.messages[index];
                if (previous.senderId !== current.senderId) pairs.push([previous, current]);
            }
        });
        return pairs;
    }

    function lexicalOverlap(leftText, rightText) {
        const left = new Set(meaningfulTokens(leftText));
        const right = new Set(meaningfulTokens(rightText));
        if (!left.size || !right.size) return 0;
        let intersection = 0;
        left.forEach(token => { if (right.has(token)) intersection += 1; });
        return intersection / Math.max(1, Math.min(left.size, right.size));
    }

    function speakerGroups(messages) {
        const groups = new Map();
        messages.forEach(message => {
            if (!groups.has(message.senderId)) groups.set(message.senderId, []);
            groups.get(message.senderId).push(message);
        });
        return [...groups.entries()].sort((left, right) => right[1].length - left[1].length);
    }

    function functionWordProfile(messages) {
        const tokens = messages.flatMap(message => tokenize(message.text));
        const total = Math.max(1, tokens.length);
        return FUNCTION_WORDS.map(word => tokens.filter(token => token === word).length / total);
    }

    function profileSimilarity(left, right) {
        if (!left?.length || !right?.length) return null;
        const meanDifference = average(left.map((value, index) => Math.abs(value - right[index])));
        return clamp(100 - (meanDifference * 1100), 10, 96);
    }

    function calculateConfidence(conversationCount, messageCount, speakerCount) {
        if (speakerCount < 2 || messageCount < 24) {
            return { level: 'empty', label: 'Not enough conversation yet' };
        }
        if (conversationCount >= 5 && messageCount >= 180) {
            return { level: 'high', label: 'High confidence' };
        }
        return { level: 'developing', label: 'Developing picture' };
    }

    function component(score, evidence, available = true, meta = {}) {
        return { score: available ? clamp(score, 8, 96) : null, evidence, available, meta };
    }

    function emptyResult(conversations, messages, confidence) {
        const components = {
            structure: component(null, 0, false), clarity: component(null, 0, false), intent: component(null, 0, false),
            listening: component(null, 0, false), responsiveness: component(null, 0, false), depth: component(null, 0, false),
            affect: component(null, 0, false), disagreement: component(null, 0, false), reflectiveComplexity: component(null, 0, false),
            linguisticSync: component(null, 0, false)
        };
        const categories = Object.fromEntries(CATEGORY_SCHEMA.map(category => [category.id, { score: null, available: false }]));
        return {
            version: 1,
            generatedAt: Date.now(),
            confidence,
            sample: { conversations: conversations.length, messages: messages.length, speakers: new Set(messages.map(message => message.senderId)).size },
            categories,
            components,
            affect: { valence: null, activation: null },
            strengths: [], growth: [], moments: []
        };
    }

    function analyze(conversationInput, options = {}) {
        const conversations = normalizeConversations(conversationInput);
        const messages = conversations.flatMap(conversation => conversation.messages);
        const groups = speakerGroups(messages);
        const confidence = calculateConfidence(conversations.length, messages.length, groups.length);

        if (confidence.level === 'empty') return emptyResult(conversations, messages, confidence);

        const pairs = adjacentReplyPairs(conversations);
        const totalMessages = messages.length;
        const counts = groups.slice(0, 2).map(([, speakerMessages]) => speakerMessages.length);
        const participationBalance = counts.length === 2 ? 100 - (Math.abs(counts[0] - counts[1]) / Math.max(1, counts[0] + counts[1])) * 100 : 0;
        const possibleTurns = conversations.reduce((sum, conversation) => sum + Math.max(0, conversation.messages.length - 1), 0);
        const alternation = (pairs.length / Math.max(1, possibleTurns)) * 100;
        const repairCount = countMatches(messages, WORDS.repair);
        const structureScore = participationBalance * .52 + alternation * .38 + Math.min(100, repairCount * 18) * .1;

        const lengths = messages.map(message => tokenize(message.text).length).filter(Boolean);
        const averageLength = average(lengths) || 0;
        const readableLength = 100 - Math.min(70, Math.abs(18 - averageLength) * 2.2);
        const overlap = average(pairs.map(([left, right]) => lexicalOverlap(left.text, right.text))) || 0;
        const relevance = Math.min(100, overlap * 260 + 30);
        const clarityMarkers = messages.filter(message => /[.!?]|pentru c[aă]|because|deci|therefore/i.test(message.text)).length / totalMessages * 100;
        const clarityScore = readableLength * .42 + relevance * .38 + Math.min(100, clarityMarkers * 1.8) * .2;

        const questionCount = messages.filter(message => message.text.includes('?')).length;
        const openQuestionCount = countMatches(messages, WORDS.openQuestion);
        const intentSignals = [questionCount, countMatches(messages, WORDS.acknowledge), countMatches(messages, WORDS.disclosure), countMatches(messages, WORDS.causal), repairCount].filter(value => value > 0).length;
        const intentScore = 34 + Math.min(46, intentSignals * 9) + Math.min(16, questionCount / totalMessages * 90);

        const acknowledgementCount = countMatches(messages, WORDS.acknowledge);
        const validationCount = countMatches(messages, WORDS.validation);
        const listeningScore = 28 + Math.min(30, openQuestionCount / totalMessages * 250) + Math.min(24, acknowledgementCount / totalMessages * 260) + Math.min(14, validationCount * 5);

        const replyCoverage = pairs.length / Math.max(1, totalMessages - conversations.length);
        const responseOverlap = average(pairs.map(([left, right]) => lexicalOverlap(left.text, right.text))) || 0;
        const directResponseMarkers = pairs.filter(([, reply]) => includesAny(reply.text, WORDS.acknowledge) || reply.text.includes('?')).length / Math.max(1, pairs.length);
        const responsivenessScore = 25 + replyCoverage * 28 + Math.min(25, responseOverlap * 95) + directResponseMarkers * 22;

        const disclosuresBySpeaker = groups.slice(0, 2).map(([, speakerMessages]) => countMatches(speakerMessages, WORDS.disclosure));
        const disclosureTotal = disclosuresBySpeaker.reduce((sum, value) => sum + value, 0);
        const disclosureBalance = disclosuresBySpeaker.length === 2 && disclosureTotal
            ? 100 - Math.abs(disclosuresBySpeaker[0] - disclosuresBySpeaker[1]) / disclosureTotal * 100
            : 35;
        const depthScore = 28 + Math.min(38, disclosureTotal / totalMessages * 260) + disclosureBalance * .34;

        const positiveCount = countMatches(messages, WORDS.positive);
        const negativeCount = countMatches(messages, WORDS.negative);
        const emotionalExpression = (positiveCount + negativeCount) / totalMessages;
        const hostilityCount = countMatches(messages, WORDS.hostility);
        const empathySignals = acknowledgementCount + validationCount;
        const affectScore = 48 + Math.min(24, emotionalExpression * 150) + Math.min(24, empathySignals / totalMessages * 210) - Math.min(45, hostilityCount * 15);
        const valence = clamp(50 + (positiveCount - negativeCount) / Math.max(1, positiveCount + negativeCount) * 36, 5, 95);
        const activationSignals = messages.filter(message => /!{1,}|\?{2,}|[A-ZĂÂÎȘȚ]{4,}/u.test(message.text)).length;
        const activation = clamp(22 + emotionalExpression * 90 + activationSignals / totalMessages * 160, 8, 96);

        const disagreementCount = countMatches(messages, WORDS.disagreement);
        const constructiveCount = messages.filter(message => includesAny(message.text, [...WORDS.acknowledge, ...WORDS.perspective, ...WORDS.repair])).length;
        const disagreementAvailable = disagreementCount >= 2;
        const disagreementScore = disagreementAvailable
            ? 64 + Math.min(25, constructiveCount / disagreementCount * 18) - Math.min(50, hostilityCount / disagreementCount * 65)
            : null;

        const perspectiveCount = countMatches(messages, WORDS.perspective);
        const reconsiderCount = countMatches(messages, WORDS.reconsider);
        const integrationCount = countMatches(messages, WORDS.integrate);
        const causalCount = countMatches(messages, WORDS.causal);
        const reflectiveScore = 30 + Math.min(24, perspectiveCount / totalMessages * 230) + Math.min(22, reconsiderCount / totalMessages * 300) + Math.min(22, integrationCount / totalMessages * 280) + Math.min(14, causalCount / totalMessages * 120);

        const firstProfile = functionWordProfile(groups[0]?.[1] || []);
        const secondProfile = functionWordProfile(groups[1]?.[1] || []);
        const styleSimilarity = profileSimilarity(firstProfile, secondProfile) ?? 50;
        const meanLengths = groups.slice(0, 2).map(([, speakerMessages]) => average(speakerMessages.map(message => tokenize(message.text).length)) || 0);
        const lengthAdaptation = meanLengths.length === 2
            ? 100 - Math.min(85, Math.abs(meanLengths[0] - meanLengths[1]) / Math.max(1, Math.max(...meanLengths)) * 100)
            : 35;
        const syncScore = styleSimilarity * .62 + lengthAdaptation * .38;

        const components = {
            structure: component(structureScore, totalMessages, true, { participationBalance: clamp(participationBalance), alternation: clamp(alternation), repairs: repairCount }),
            clarity: component(clarityScore, pairs.length, true, { relevance: clamp(relevance), averageWords: Math.round(averageLength) }),
            intent: component(intentScore, intentSignals, true, { questions: questionCount, signalTypes: intentSignals }),
            listening: component(listeningScore, openQuestionCount + acknowledgementCount + validationCount, true, { openQuestions: openQuestionCount, acknowledgements: acknowledgementCount, validations: validationCount }),
            responsiveness: component(responsivenessScore, pairs.length, true, { replyPairs: pairs.length, topicalOverlap: clamp(responseOverlap * 100) }),
            depth: component(depthScore, disclosureTotal, true, { disclosures: disclosureTotal, reciprocity: clamp(disclosureBalance) }),
            affect: component(affectScore, positiveCount + negativeCount, true, { valence, activation, emotionalSignals: positiveCount + negativeCount }),
            disagreement: component(disagreementScore, disagreementCount, disagreementAvailable, { disagreements: disagreementCount, constructiveSignals: constructiveCount }),
            reflectiveComplexity: component(reflectiveScore, perspectiveCount + reconsiderCount + integrationCount + causalCount, true, { perspectives: perspectiveCount, reconsiderations: reconsiderCount, integrations: integrationCount, causalLinks: causalCount }),
            linguisticSync: component(syncScore, totalMessages, true, { styleSimilarity, lengthAdaptation: clamp(lengthAdaptation) })
        };

        const categories = {};
        CATEGORY_SCHEMA.forEach(category => {
            const scores = category.componentIds.map(id => components[id]?.score).filter(Number.isFinite);
            categories[category.id] = { score: clamp(average(scores)), available: scores.length > 0 };
        });

        const rankedCategories = Object.entries(categories)
            .filter(([, value]) => Number.isFinite(value.score))
            .sort((left, right) => right[1].score - left[1].score);

        const moments = selectMoments(messages, options.userId);

        return {
            version: 1,
            generatedAt: Date.now(),
            confidence,
            sample: { conversations: conversations.length, messages: totalMessages, speakers: groups.length },
            categories,
            components,
            affect: { valence, activation },
            strengths: rankedCategories.slice(0, 2).map(([id]) => id),
            growth: rankedCategories.slice(-2).reverse().map(([id]) => id),
            moments
        };
    }

    function selectMoments(messages, userId) {
        const candidates = [];
        const add = (message, type) => {
            if (candidates.some(candidate => candidate.id === message.id)) return;
            candidates.push({
                id: message.id,
                type,
                text: message.text.length > 150 ? `${message.text.slice(0, 147)}…` : message.text,
                owner: userId && message.senderId === userId ? 'you' : 'partner'
            });
        };

        messages.forEach(message => {
            if (includesAny(message.text, WORDS.reconsider) || includesAny(message.text, WORDS.integrate)) add(message, 'reflection');
            else if (includesAny(message.text, WORDS.validation) || includesAny(message.text, WORDS.acknowledge)) add(message, 'connection');
            else if (includesAny(message.text, WORDS.repair)) add(message, 'repair');
        });

        return candidates.slice(0, 3);
    }

    global.VibeLinkConversationAnalytics = Object.freeze({
        version: 1,
        schema: CATEGORY_SCHEMA,
        analyze,
        normalizeConversations
    });
})(window);
