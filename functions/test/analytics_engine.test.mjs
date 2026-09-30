import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const source = fs.readFileSync(
    new URL('../../frontend/analytics/analytics.engine.js', import.meta.url),
    'utf8'
);

function loadEngine() {
    const context = vm.createContext({ window: {} });
    vm.runInContext(source, context);
    return context.window.VibeLinkConversationAnalytics;
}

function buildConversations({ disagreement = false } = {}) {
    const supportiveLines = [
        'Cum te simți și de ce crezi că s-a întâmplat asta?',
        'Pentru mine a fost greu, dar vreau să înțeleg.',
        'Înțeleg. Ce ai avea nevoie acum?',
        'Cred că am nevoie să mă asculți.',
        'Are sens, sunt aici și te cred.',
        'Nu m-am gândit la perspectiva asta.',
        'Poate că putem privi ambele variante împreună.',
        'Asta înseamnă că putem continua calm.'
    ];
    const disagreementLines = [
        'Nu sunt de acord, însă înțeleg perspectiva ta.',
        'Văd diferit situația, dar putem clarifica fără să ne atacăm.'
    ];
    const lines = disagreement ? supportiveLines.concat(disagreementLines) : supportiveLines;

    return Array.from({ length: 2 }, (_, conversationIndex) => ({
        id: `conversation-${conversationIndex}`,
        messages: Array.from({ length: 32 }, (_, messageIndex) => ({
            id: `${conversationIndex}-${messageIndex}`,
            senderId: messageIndex % 2 ? 'partner' : 'user',
            text: lines[messageIndex % lines.length],
            timestamp: conversationIndex * 100000 + messageIndex * 1000
        }))
    }));
}

test('does not invent scores when conversation evidence is insufficient', () => {
    const result = loadEngine().analyze([]);

    assert.equal(result.confidence.level, 'empty');
    assert.equal(result.categories.flow.score, null);
    assert.equal(result.components.disagreement.available, false);
});

test('keeps disagreement unavailable when no explicit disagreement occurred', () => {
    const result = loadEngine().analyze(buildConversations());

    assert.equal(result.confidence.level, 'developing');
    assert.equal(result.components.disagreement.available, false);
    assert.equal(result.components.disagreement.score, null);

    for (const category of Object.values(result.categories)) {
        assert.ok(category.score >= 0 && category.score <= 100);
    }
});

test('exposes constructive disagreement only when explicit evidence exists', () => {
    const result = loadEngine().analyze(buildConversations({ disagreement: true }));

    assert.equal(result.components.disagreement.available, true);
    assert.ok(result.components.disagreement.evidence >= 2);
    assert.ok(result.components.disagreement.score >= 0);
    assert.ok(result.moments.length <= 3);
});
