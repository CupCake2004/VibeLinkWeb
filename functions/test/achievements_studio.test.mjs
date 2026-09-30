import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const modelSource = read('frontend/achievements/achievements.model.js').replaceAll('export ', '');
const definitionsSource = read('frontend/themes/achievement_definitions.js').replaceAll('export ', '');
const i18nSource = read('frontend/achievements/achievements.i18n.js').replaceAll('export ', '');
const { normalizeAchievements, summarizeAchievements, filterAchievements, ACHIEVEMENT_DEFINITIONS, ACHIEVEMENT_TRANSLATIONS } =
    runInNewContext(`${modelSource}\n${definitionsSource}\n${i18nSource}\n({normalizeAchievements,summarizeAchievements,filterAchievements,ACHIEVEMENT_DEFINITIONS,ACHIEVEMENT_TRANSLATIONS});`);

test('real achievement definitions remain compatible with the presentation model', () => {
    const items = normalizeAchievements(ACHIEVEMENT_DEFINITIONS.map(definition => ({
        ...definition,
        thresholds: definition.tiers,
        maxLevel: definition.tiers.length,
        icon: `fa-solid ${definition.icon}`,
    })));
    assert.equal(items.length, 11);
    assert.equal(summarizeAchievements(items).unlocked, 0);
    assert.equal(filterAchievements(items, 'all').length, 11);
});

test('invalid input, duplicate identifiers, levels, progress and icon HTML are guarded', () => {
    assert.equal(normalizeAchievements(null).length, 0);
    const normalized = normalizeAchievements([null,{id:'x',currentLevel:99,maxLevel:4,icon:'<img onerror=x>'},{id:'x'},{id:'y',progress:-1,currentValue:-2}]);
    assert.equal(normalized.length, 2);
    assert.equal(normalized[0].currentLevel, 4);
    assert.equal(normalized[0].progress, 1);
    assert.equal(normalized[0].icon, 'fa-solid fa-trophy');
    assert.equal(normalized[1].currentValue, 0);
});

test('the archive composition and all five raster assets are integrated', () => {
    const html = read('frontend/achievements/achievements.html');
    const css = read('frontend/achievements/achievements.style.css');
    const assetNames = [
        'achievement-map-background.png',
        'particle-cloud-cyan-violet.png',
        'particle-cloud-magenta.png',
        'particle-cloud-cyan-crescent.png',
        'constellation-web-panorama.png',
    ];
    for (const name of assetNames) {
        assert(html.includes(name) || css.includes(name), name);
        assert(existsSync(new URL(`../../frontend/achievements/assets/${name}`, import.meta.url)), name);
    }
    assert.match(html, /class="achievement-page achievements-studio"/);
    assert.match(html, /id="constellationCanvas"/);
    assert.match(html, /class="achievement-details"/);
});

test('badge anchoring keeps the route coordinate through the hexagon center', () => {
    const css = read('frontend/achievements/achievements.style.css');
    assert.match(css, /\.achievement-node\s*\{[\s\S]*?transform:\s*translateX\(-50%\)/);
    assert.match(css, /\.achievement-node\s*>\s*\.achievement-badge\s*\{[\s\S]*?top:\s*0;[\s\S]*?transform:\s*translate\(-50%,\s*-50%\)/);
    assert.match(css, /\.node-copy\s*\{[\s\S]*?top:\s*calc\(var\(--node-badge-size\) \* 0\.54 \+ 10px\)/);
    assert.doesNotMatch(css, /\.achievement-map\.has-moved\s+\.drag-hint\s*\{[\s\S]*?opacity:\s*0/);
    const nodeRule = css.match(/\.achievement-node\s*\{([\s\S]*?)\}/)?.[1] || '';
    assert.doesNotMatch(nodeRule, /translate\(-50%,\s*-50%\)/);
});

test('screen uses one ES module Three source and never the standalone bundle', () => {
    const script = read('frontend/achievements/achievements.script.js');
    const html = read('frontend/achievements/achievements.html');
    assert.match(script, /vendor\/three\.module\.min\.js/);
    assert.doesNotMatch(script + html, /app\.bundle\.js/);
    assert(existsSync(new URL('../../frontend/achievements/vendor/three.module.min.js', import.meta.url)));
});

test('the presentation reads real stats without mutating Firebase', () => {
    const script = read('frontend/achievements/achievements.script.js');
    assert.match(script, /onAuthStateChanged\(auth/);
    assert.match(script, /onSnapshot\(\s*doc\(db,\s*"users",\s*user\.uid\)/);
    assert.match(script, /ACHIEVEMENT_DEFINITIONS/);
    assert.doesNotMatch(script, /\b(?:setDoc|updateDoc|addDoc|deleteDoc)\b/);
    assert.doesNotMatch(script, /summary\.unlocked\s*=\s*12/);
});

test('the map is compact and the route only lights through real unlocked achievements', () => {
    const script = read('frontend/achievements/achievements.script.js');
    const css = read('frontend/achievements/achievements.style.css');
    assert.match(css, /\.achievement-board\s*\{[\s\S]*?height:\s*650px;[\s\S]*?min-height:\s*0;/);
    assert.match(script, /new THREE\.LineDashedMaterial/);
    assert.match(script, /const lastUnlockedIndex = achievements\.reduce/);
    assert.match(script, /achievement\.unlocked \? index : lastIndex/);
    assert.match(script, /createLockedPath\(\);\s*createCompletedPath\(\);/);
    assert.doesNotMatch(script, /achievements\.slice\(0,\s*6\)/);
});

test('filters, drag and route lifecycle are accessible and cleaned up', () => {
    const script = read('frontend/achievements/achievements.script.js');
    const html = read('frontend/achievements/achievements.html');
    assert.match(html, /aria-pressed="true"/);
    assert.match(script, /node\.tabIndex\s*=\s*filtered\s*\?\s*-1\s*:\s*0/);
    assert.match(script, /new AbortController\(\)/);
    assert.match(script, /resizeObserver\?\.disconnect\(\)/);
    assert.match(script, /renderer\?\.dispose\?\.\(\)/);
    assert.match(script, /authUnsubscribe\?\.\(\)/);
    assert.match(script, /statsUnsubscribe\?\.\(\)/);
    assert.match(script, /VibeLinkNavigation\?\.openPage/);
});

test('the main app loads the persistence engine and every real achievement has an activity trigger', () => {
    const appHtml = read('frontend/app/app.html');
    const engine = read('frontend/themes/achievement_engine.script.js');
    const activity = read('frontend/home/chat.script.js') + read('frontend/home/home.script.js');

    assert.match(appHtml, /achievement_engine\.script\.js/);
    assert.match(engine, /setDoc\(doc\(db,\s*"users",\s*uid\)/);
    assert.match(engine, /recordMax\(achievementId, value\)/);
    assert.match(engine, /pendingOperations/);

    for (const definition of ACHIEVEMENT_DEFINITIONS) {
        // Retained as a legacy badge, but substring sentiment must not award it.
        if (definition.id === 'vibe_master') {
            assert.doesNotMatch(activity, /increment\(['"]vibe_master['"]/);
            continue;
        }
        const id = definition.id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        assert.match(activity, new RegExp(`(?:increment|recordMax\\?\\.)\\(['\"]${id}['\"]`), definition.id);
    }
});

test('the public profile projection exposes levels without leaking raw activity totals', () => {
    const engine = read('frontend/themes/achievement_engine.script.js');
    const begin = engine.indexOf('export function buildPublicAchievementSummary');
    const end = engine.indexOf('class AchievementEngineClass', begin);
    assert.ok(begin >= 0 && end > begin);
    const buildPublicAchievementSummary = runInNewContext(
        `${engine.slice(begin, end).replace('export ', '')}; buildPublicAchievementSummary;`,
        { ACHIEVEMENT_DEFINITIONS },
    );
    const summary = buildPublicAchievementSummary({ msg_sent: 1320, days_streak: 9, unknown: 999 });
    assert.equal(summary.unlockedCount, 2);
    assert.deepEqual(JSON.parse(JSON.stringify(summary.items)), [
        { id: 'msg_sent', level: 2, maxLevel: 5 },
        { id: 'days_streak', level: 2, maxLevel: 8 },
    ]);
    assert.doesNotMatch(JSON.stringify(summary), /1320|currentValue|stats/);
    assert.match(engine, /doc\(db, "users_profile", uid\)/);
    assert.match(engine, /achievementSummary: buildPublicAchievementSummary\(this\.stats\)/);
});

test('all achievement UI keys exist in English and Romanian', () => {
    const sources = read('frontend/achievements/achievements.html') + read('frontend/achievements/achievements.script.js');
    const keys = new Set(sources.match(/ach_studio_[a-z_]+/g));
    for (const key of keys) for (const language of ['en','ro']) {
        assert(ACHIEVEMENT_TRANSLATIONS[language][key], `${language}:${key}`);
    }
    assert.deepEqual(Object.keys(ACHIEVEMENT_TRANSLATIONS.en).sort(), Object.keys(ACHIEVEMENT_TRANSLATIONS.ro).sort());
});

test('existing router destroys on leave and restores the cached screen', () => {
    const app = read('frontend/app/app.script.js');
    const profile = read('frontend/profil/profil.script.js');
    const closeOverlay = app.slice(
        app.indexOf('function closeSettingsOverlay'),
        app.indexOf('function updateActiveSidebar'),
    );
    assert.match(app, /function destroyAchievementsSafely\(\)/);
    assert.match(app, /pageId !== 'achievements'[\s\S]{0,160}destroyAchievementsSafely\(\)/);
    assert.doesNotMatch(closeOverlay, /switchPage\(/);
    assert.match(app, /name === 'achievements'\) reInitializeModule\(name\)/);
    assert.match(profile, /!window\.visitingProfileId\) openPage\("achievements"\)/);
});
