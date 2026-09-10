import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const testDirectory = path.dirname(fileURLToPath(import.meta.url));
const functionsDirectory = path.resolve(testDirectory, '..');
const projectDirectory = path.resolve(functionsDirectory, '..');

const backendSource = await readFile(
  path.join(functionsDirectory, 'index.js'),
  'utf8'
);

const frontendSource = await readFile(
  path.join(projectDirectory, 'frontend', 'vibe_journal', 'vibe_journal.script.js'),
  'utf8'
);

const journalStyleSource = await readFile(
  path.join(projectDirectory, 'frontend', 'vibe_journal', 'vibe_journal.style.css'),
  'utf8'
);

const appHtmlSource = await readFile(
  path.join(projectDirectory, 'frontend', 'app', 'app.html'),
  'utf8'
);

const themeManagerSource = await readFile(
  path.join(projectDirectory, 'frontend', 'themes', 'theme_manager.script.js'),
  'utf8'
);

const nativeLayoutScaleSource = await readFile(
  path.join(projectDirectory, 'frontend', 'layout', 'native_layout_scale.script.js'),
  'utf8'
);

const loginHtmlSource = await readFile(
  path.join(projectDirectory, 'frontend', 'login', 'index.html'),
  'utf8'
);

const firestoreRulesSource = await readFile(
  path.join(projectDirectory, 'firestore.rules'),
  'utf8'
);

test('journal asks the active low-cost image model for exactly one generated image', () => {
  assert.match(backendSource, /gemini-3\.1-flash-lite-image/);
  assert.match(backendSource, /candidateCount:\s*1/);
  assert.match(backendSource, /responseModalities:\s*\[\s*"TEXT",\s*"IMAGE"\s*\]/);
  assert.match(backendSource, /aspectRatio:\s*"16:9"/);
  assert.match(backendSource, /async function generateImage\s*\(/);
  assert.doesNotMatch(backendSource, /async function generateImages\s*\(/);
});

test('the text model still creates the dynamic visual prompt used by the image model', () => {
  assert.match(backendSource, /gemini-2\.5-flash-lite/);
  assert.match(
    backendSource,
    /"visualPrompt": A descriptive, comma-separated prompt for an AI image generator/
  );
  assert.match(backendSource, /generateImage\(\s*aiData\.visualPrompt\s*\)/);
});

test('backend and frontend use the single-image journal contract', () => {
  assert.match(backendSource, /visualPrompt:\s*aiData\.visualPrompt,\s*image/);
  assert.doesNotMatch(backendSource, /\bimg1\b/);
  assert.doesNotMatch(backendSource, /\bimg2\b/);
  assert.match(frontendSource, /const image = aiData\?\.image \|\| null/);
  assert.doesNotMatch(frontendSource, /\bimg1\b/);
  assert.doesNotMatch(frontendSource, /\bimg2\b/);
  assert.match(frontendSource, /saveToHistory\(paletteName, image, reflectionText\)/);
  assert.match(frontendSource, /renderHoldInterface\(paletteName, image, reflectionText\)/);
});

test('journal blocks duplicate initialization and duplicate generation clicks', () => {
  assert.match(frontendSource, /this\.initializedWrapper === this\.wrapper/);
  assert.match(frontendSource, /if \(this\.generationInProgress\) return;/);
  assert.match(frontendSource, /this\.generationInProgress = true;/);
});

test('journal callables require App Check', () => {
  assert.match(backendSource, /JOURNAL_CALLABLE_OPTIONS\s*=\s*\{[\s\S]*?enforceAppCheck:\s*true/);
});

test('loading copy does not expose AI provider names', () => {
  assert.doesNotMatch(frontendSource, /Gemini is shaping/i);
  assert.doesNotMatch(frontendSource, /Imagen paints/i);
});

test('journal uses a native textarea without synthetic caret behavior', () => {
  assert.doesNotMatch(frontendSource, /inputField\.focus\(\)/);
  assert.match(frontendSource, /<textarea[\s\S]*?id="vj-whisper-input"[\s\S]*?maxlength="5000"[\s\S]*?>/);
  assert.match(frontendSource, /placeholder="Write what you feel in at least three words\.\.\."/);
  assert.doesNotMatch(frontendSource, /contenteditable=/);
  assert.doesNotMatch(frontendSource, /WHISPER_CARET_ANCHOR/);
  assert.doesNotMatch(frontendSource, /&#8288;/);
  assert.doesNotMatch(frontendSource, /createRange\(/);
  assert.doesNotMatch(frontendSource, /replaceChildren\(/);
  assert.doesNotMatch(frontendSource, /execCommand\(/);
  assert.doesNotMatch(frontendSource, /class="vj-whisper-editor-surface"/);
  assert.match(frontendSource, /getWhisperWordCount\(input\?\.value\)/);
  assert.match(frontendSource, /String\(input\?\.value \|\| ''\)\.trim\(\)/);
  assert.match(frontendSource, /if \(!generateBtn\?\.disabled\) \{\s*this\.goToWitnessScreen\(\);/);
  assert.doesNotMatch(journalStyleSource, /#vj-whisper-input[\s\S]*?translateZ\(0\)/);
  assert.doesNotMatch(journalStyleSource, /#vj-whisper-input:empty::before/);
  assert.doesNotMatch(journalStyleSource, /\.vj-whisper-placeholder/);
  assert.doesNotMatch(journalStyleSource, /\.vj-whisper-editor-surface/);
  assert.doesNotMatch(journalStyleSource, /\bzoom\s*:/);
  assert.match(journalStyleSource, /#vj-whisper-input::placeholder/);
  assert.match(journalStyleSource, /height:\s*var\(--vj-editor-min-height\)/);
  assert.match(journalStyleSource, /font-size:\s*var\(--vj-editor-font-size\)/);
  assert.doesNotMatch(journalStyleSource, /^@import/m);
  assert.match(appHtmlSource, /family=Playfair\+Display/);
  assert.match(appHtmlSource, /root\.dataset\.layoutScaleReady = 'true'/);
  assert.match(appHtmlSource, /root\.dataset\.nativeLayoutScale = 'true'/);
  assert.doesNotMatch(appHtmlSource, /root\.style\.zoom\s*=/);
  assert.match(themeManagerSource, /root\.style\.removeProperty\('zoom'\)/);
  assert.doesNotMatch(themeManagerSource, /root\.style\.zoom\s*=/);
  assert.doesNotMatch(themeManagerSource, /pendingFontSizeLevel = sliderValue/);
});

test('journal offers a stable return path and an immediately visible daily prompt', () => {
  assert.match(frontendSource, /id="vj-whisper-back"/);
  assert.match(frontendSource, /backBtn\?\.addEventListener\('click', \(\) => this\.returnToIntroScreen\(\)\)/);
  assert.match(frontendSource, /returnToIntroScreen:\s*function\(\)/);
  assert.match(frontendSource, /getLocallyCachedPrompt/);
  assert.match(frontendSource, /this\.displayDailyPrompt\([\s\S]*?this\.getFallbackPromptForToday\(\)/);
  assert.doesNotMatch(frontendSource, /Loading daily prompt/);
  assert.match(journalStyleSource, /\.vj-stage-back\s*\{/);
});

test('the app preserves its former visual scale without CSS zoom', () => {
  assert.match(nativeLayoutScaleSource, /const LAYOUT_SCALE = 0\.75;/);
  assert.match(nativeLayoutScaleSource, /px\|vh\|vw\|vmin\|vmax/);
  assert.match(nativeLayoutScaleSource, /const processedSheetVersions = new WeakMap\(\)/);
  assert.match(nativeLayoutScaleSource, /attributeFilter: \["href"\]/);
  assert.match(nativeLayoutScaleSource, /scaleStylesheet\(link\.sheet, true\)/);
  assert.match(nativeLayoutScaleSource, /return stylesheetUrl\.origin === window\.location\.origin/);
  assert.match(nativeLayoutScaleSource, /ownerNode\.id === "global-accessibility-styles"/);
  assert.match(loginHtmlSource, /root\.dataset\.nativeLayoutScale = "true"/);
  assert.match(loginHtmlSource, /native_layout_scale\.script\.js\?v=20260910-4/);
  assert.doesNotMatch(loginHtmlSource, /root\.style\.zoom\s*=/);
  assert.doesNotMatch(appHtmlSource, /\.style\.zoom\s*=/);
  assert.doesNotMatch(themeManagerSource, /\.style\.zoom\s*=/);
  assert.match(themeManagerSource, /root\.style\.removeProperty\('zoom'\)/);
});

test('journal enforces the 3–100 word contract and a 5,000 character safety ceiling', () => {
  assert.match(frontendSource, /const MIN_WHISPER_WORDS = 3;/);
  assert.match(frontendSource, /const MAX_WHISPER_WORDS = 100;/);
  assert.match(frontendSource, /const MAX_WHISPER_CHARACTERS = 5000;/);
  assert.match(backendSource, /const JOURNAL_MAX_INPUT_CHARACTERS = 5000;/);
  assert.match(backendSource, /userText\.length > JOURNAL_MAX_INPUT_CHARACTERS/);
  assert.match(backendSource, /wordCount < 3 \|\|\s*wordCount > 100/);
  assert.match(firestoreRulesSource, /function hasValidJournalTextFields\(data\)/);
  assert.match(firestoreRulesSource, /data\.userText\.size\(\) <= 5000/);
  assert.match(firestoreRulesSource, /data\.reflection\.size\(\) <= 5000/);
  assert.match(firestoreRulesSource, /data\.prompt\.size\(\) <= 5000/);
});
