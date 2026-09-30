import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";

const read = (path) =>
  readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

const editorHtml = read("frontend/profile_content/profile_content.html");
const editorScript = read("frontend/profile_content/profile_content.script.js");
const editorStyle = read("frontend/profile_content/profile_content.style.css");
const loginScript = read("frontend/login/script.js");
const homeScript = read("frontend/home/home.script.js");
const settingsScript = read("frontend/settings/settings.script.js");
const profileHtml = read("frontend/profil/profil.html");
const profileScript = read("frontend/profil/profil.script.js");
const profileStyle = read("frontend/profil/profil.style.css");
const decorStyle = read("frontend/profile_decor.style.css");
const themeScript = read("frontend/themes/theme_manager.script.js");
const appScript = read("frontend/app/app.script.js");
const nativeScaleScript = read("frontend/layout/native_layout_scale.script.js");
const rules = read("firestore.rules");

test("Public Profile Editor is one continuous editor without step tabs", () => {
  assert.match(editorHtml, /Public Profile Editor/);
  assert.doesNotMatch(editorHtml, /Profile rhythm/i);
  assert.doesNotMatch(editorHtml, /data-profile-step/);
  assert.doesNotMatch(editorHtml, /edit-profile-editor-nav/);
  assert.equal(
    (editorHtml.match(/id="edit-profile-save-button"/g) || []).length,
    1,
  );
  assert.match(editorHtml, /data-editor-panel="photo"/);
  assert.match(editorHtml, /data-editor-panel="identity"/);
  assert.match(editorHtml, /data-editor-panel="voice"/);
  assert.match(editorHtml, /data-editor-panel="interests"/);
  assert.match(editorHtml, /data-editor-panel="discovery"/);
  assert.match(editorHtml, /data-editor-panel="impression"/);
  assert.doesNotMatch(editorHtml, /data-editor-panel="[^"]+"[^>]*hidden/);
  assert.match(editorScript, /panel\.hidden\s*=\s*false/);
  assert.match(editorScript, /scrollContainer\?\.scrollTo/);
  assert.doesNotMatch(editorScript, /panel\.hidden\s*=\s*!isActive/);
  assert.doesNotMatch(editorHtml, /<canvas/i);
  assert.doesNotMatch(editorHtml, /<svg/i);
  assert.match(editorStyle, /profile-hero-reference-wave-v3\.webp/);
  assert.match(
    editorHtml,
    /edit-profile-preview-card[\s\S]*id="edit-profile-completion-progress"/,
  );
});

test("desktop Profile Editor keeps scrolling inside the writing card", () => {
  assert.match(
    settingsScript,
    /classList\.toggle\([\s\S]*?"is-profile-editor-active"[\s\S]*?tabId === "edit-profile"/,
  );
  assert.match(
    editorStyle,
    /\.settings-primary-content\.is-profile-editor-active\s*\{[\s\S]*?overflow-y:\s*hidden;/,
  );
  assert.match(
    editorStyle,
    /\.edit-profile-editor-panels\s*\{[\s\S]*?overflow-y:\s*auto;/,
  );
});

test("identity and signature controls protect the preview geometry", () => {
  assert.match(editorHtml, /id="inp-name"[^>]*maxlength="16"/s);
  assert.match(editorHtml, /id="edit-profile-name-count"/);
  assert.match(editorScript, /const MAX_DISPLAY_NAME_LENGTH = 16/);
  assert.match(editorScript, /slice\(0, MAX_DISPLAY_NAME_LENGTH\)/);
  assert.match(editorHtml, /id="edit-profile-signature-picker"/);
  assert.match(editorHtml, /id="edit-profile-signature-drawer"/);
  assert.equal(
    (editorHtml.match(/data-signature-value=/g) || []).length,
    6,
  );
  assert.match(editorScript, /openSignatureDrawer/);
  assert.match(editorScript, /setSignatureValue/);
  assert.doesNotMatch(editorStyle, /box-shadow:\s*0 0 0 3px/);
});

test("existing profile fields and automatic gender value remain connected", () => {
  for (const id of [
    "edit-profile-avatar",
    "inp-name",
    "inp-username",
    "inp-signature",
    "inp-bio",
    "inp-website",
    "inp-gender",
    "inp-suggestions",
  ]) {
    assert.match(editorHtml, new RegExp(`id="${id}"`));
  }

  assert.match(editorScript, /this\.genderInput\.value\s*=\s*data\.gender/);
  assert.match(
    loginScript,
    /gender:\s*registrationData\?\.gender\s*\|\|\s*"unspecified"/,
  );
  assert.match(loginScript, /await profileInitialization/);
  assert.doesNotMatch(
    homeScript,
    /const healingProfileData = \{[\s\S]*?gender:\s*["']unspecified["']/,
  );
  assert.match(editorScript, /\["custom",\s*"other"\]/);
  assert.match(editorScript, /\["prefer_not_to_say",\s*"unspecified"\]/);
  assert.match(editorScript, /gender:\s*formData\.gender/);
  assert.match(editorScript, /request\.resource\.data|getDoc/);
});

test("interests and First impression are normalized, previewed and saved", () => {
  assert.match(editorScript, /const MAX_INTERESTS = 3/);
  assert.match(editorScript, /const INTEREST_CATALOG = \[/);
  assert.match(editorScript, /const CUSTOM_INTEREST_ICONS = \[/);
  assert.match(editorScript, /renderInterestCatalog/);
  assert.match(editorScript, /--interest-color/);
  assert.match(editorScript, /presentationSeed/);
  assert.match(editorScript, /normalizeInterests/);
  assert.match(editorScript, /normalizeFirstImpression/);
  assert.match(editorScript, /interests:\s*formData\.interests/);
  assert.match(editorScript, /firstImpression:\s*formData\.firstImpression/);
  assert.match(editorHtml, /name="first-impression-type"/);
  assert.equal(
    (editorHtml.match(/name="first-impression-type"/g) || []).length,
    3,
  );
  assert.doesNotMatch(editorHtml, /value="favorite_interest"/);
  assert.match(editorScript, /source\.type === "favorite_interest"/);
  assert.match(editorHtml, /id="edit-profile-preview-impression"/);
  assert.match(editorHtml, /id="edit-profile-interest-catalog"/);
  assert.match(editorStyle, /\.edit-profile-impression-card/);
  assert.match(editorStyle, /\.edit-profile-interest-suggestion/);
  assert.match(editorStyle, /border-bottom: 1px solid/);
});

test("profile motto offers three persisted visual signatures", () => {
  assert.equal(
    (editorHtml.match(/name="profile-motto"/g) || []).length,
    3,
  );
  assert.match(editorHtml, /id="edit-profile-preview-motto"/);
  assert.match(editorScript, /const PROFILE_MOTTOS =/);
  assert.match(editorScript, /profileMotto:\s*formData\.profileMotto/);
  assert.match(profileHtml, /id="display-profile-motto"/);
  assert.match(profileScript, /mottoLabels\[data\.profileMotto\]/);
});

test("Profile visibility opens as a nested page from Profile Studio", () => {
  assert.match(
    editorScript,
    /openSettingsSubpage\(\s*"visibility",\s*"profile_content"/,
  );
});

test("public profile renders the new conversation identity fields", () => {
  assert.match(profileHtml, /id="display-signature"/);
  assert.match(profileHtml, /id="display-interests"/);
  assert.match(profileHtml, /id="display-first-impression"/);
  assert.match(profileScript, /\.slice\(0, 3\)/);
  assert.match(profileScript, /data\.firstImpression/);
  assert.match(profileScript, /favorite_interest/);
  assert.match(profileScript, /interests\.replaceChildren\(\)/);
});

test("My Profile dashboard mirrors the complete reference structure", () => {
  for (const id of [
    "profile-connections-metric",
    "profile-achievements-metric",
    "profile-view-as-others",
    "profile-edit-impression",
    "profile-connections-preview",
    "profile-view-achievements",
    "profile-achievement-badges",
  ]) {
    assert.match(profileHtml, new RegExp(`id="${id}"`));
  }

  assert.doesNotMatch(profileHtml, /<canvas/i);
  assert.doesNotMatch(profileHtml, /<svg/i);
  assert.match(profileStyle, /profile-hero-reference-wave-v3\.webp/);
  assert.match(profileStyle, /profile-impression-reference-wave-v3\.webp/);
  assert.equal(
    existsSync(new URL("../../frontend/assets/profile-hero-reference-wave-v3.webp", import.meta.url)),
    true,
  );
  assert.equal(
    existsSync(new URL("../../frontend/assets/profile-impression-reference-wave-v3.webp", import.meta.url)),
    true,
  );
  assert.equal(
    existsSync(new URL("../../frontend/profile_graphics.runtime.js", import.meta.url)),
    false,
  );
  assert.doesNotMatch(profileScript, /profile_graphics|THREE|WebGL|Canvas/);
  assert.doesNotMatch(editorScript, /profile_graphics|THREE|WebGL|Canvas/);
  assert.match(profileStyle, /--profile-accent:\s*var\(--nav-icon-active\)/);
  assert.match(profileStyle, /--profile-secondary:\s*var\(--bg-gradient-end\)/);
  assert.match(profileStyle, /var\(--theme-contrast-progress, 0\)/);
  assert.match(profileStyle, /background-image:\s*var\(--profile-raster-tint\)/);
  assert.match(profileStyle, /mask-image:\s*var\(--profile-wave-image\)/);
  assert.match(profileStyle, /-webkit-mask-image:\s*var\(--profile-wave-fade\)/);
  assert.match(profileStyle, /mask-image:\s*var\(--profile-wave-fade\)/);
  assert.doesNotMatch(profileHtml, /profile-hero-particle-wave|profile-first-impression-wave/);
  assert.match(profileStyle, /profile-presence-pulse/);
  assert.match(profileStyle, /profile-achievement-badge/);
  assert.match(profileScript, /import \{ ACHIEVEMENT_DEFINITIONS \}/);
  assert.match(profileScript, /normalizeAchievements/);
  assert.match(profileScript, /summarizeAchievements\(progress\)\.unlocked/);
  assert.match(profileScript, /listenToProfileStats/);
  assert.match(profileScript, /onSnapshot\(\s*doc\(db, "users", uid\)/);
  assert.doesNotMatch(profileScript, /achievements_count\s*\?\?/);
  assert.match(profileScript, /publicAchievementSummaryToStats\(profile\.achievementSummary\)/);
  assert.match(profileScript, /profileUnsubscribe = onSnapshot\(/);
  assert.match(profileScript, /!window\.visitingProfileId\) openPage\("achievements"\)/);
  assert.match(profileScript, /listenToConnections/);
  assert.match(profileScript, /window\.openProfileEditorPanel\?\.\(panel\)/);
  assert.match(editorScript, /export function openProfileEditorPanel/);
  assert.match(editorScript, /editorScrollSyncSuspendedUntil/);
});

test("raster layers follow the theme accent, have alpha masks and stay below content", () => {
  assert.match(decorStyle, /--profile-raster-tint:[^;]*var\(--nav-icon-active\)/);
  assert.match(decorStyle, /:root\[data-theme="dark"\]/);
  assert.match(decorStyle, /--profile-raster-blend:\s*multiply/);
  assert.match(decorStyle, /--profile-raster-blend:\s*screen/);
  assert.match(decorStyle, /brightness\([^;]*contrast\([^;]*saturate\(/);
  for (const style of [profileStyle, editorStyle]) {
    assert.match(style, /@import url\("\.\.\/profile_decor.style.css/);
    assert.match(style, /mask-mode:\s*alpha/);
    assert.match(style, /-webkit-mask-size:/);
    assert.match(style, /filter:\s*var\(--profile-raster-filter\)/);
    assert.match(style, /opacity:\s*0\.28/);
    assert.match(style, /opacity:\s*var\(--profile-raster-opacity\)/);
    assert.match(style, /mix-blend-mode:\s*color/);
    assert.match(style, /filter:\s*grayscale\(1\)/);
  }
  assert.equal((profileHtml.match(/class="profile-card-texture"/g) || []).length, 4);
  assert.equal((profileHtml.match(/class="profile-mesh /g) || []).length, 2);
  assert.match(editorHtml, /class="profile-card-texture"/);
  assert.doesNotMatch(decorStyle, /invert\(|filter:\s*contrast\([^)]*\)\s*;/);
});

test("My Profile has no options menu or colored avatar ring; visitor safety options remain", () => {
  assert.match(profileHtml, /id="btn-profile-settings"[^>]*hidden/);
  assert.match(profileHtml, /class="profile-avatar-frame"/);
  assert.doesNotMatch(profileHtml, /avatar-gradient-border/);
  const frame = profileStyle.match(/\.profile-avatar-frame \{([^}]+)\}/)[1];
  assert.match(frame, /background:\s*transparent/);
  assert.match(frame, /border:\s*0/);
  assert.match(frame, /box-shadow:\s*none/);
  assert.match(profileStyle, /\[hidden\] \{ display: none !important; \}/);
  assert.match(profileStyle, /\.action-buttons-wide \{[^}]*grid-template-columns:\s*1fr 1fr;/);
  const button = { style: {}, hidden: true, onclick: null };
  const overlay = { style: { display: "flex" } };
  let visitorOpened = false;
  const begin = profileScript.indexOf("function configureProfileOptions(");
  const end = profileScript.indexOf("function loadVisitorProfile(", begin);
  assert.ok(begin >= 0 && end > begin);
  const configure = runInNewContext(profileScript.slice(begin, end) + "; configureProfileOptions;", {
    document: { getElementById: id => id === "btn-profile-settings" ? button : overlay },
    openSettingsModal: type => { visitorOpened = type === "visitor"; },
  });
  configure(true);
  assert.equal(button.hidden, false);
  assert.equal(button.style.display, "grid");
  button.onclick({ stopPropagation() {} });
  assert.equal(visitorOpened, true);
  overlay.style.display = "flex";
  configure(false);
  assert.equal(button.hidden, true);
  assert.equal(button.style.display, "none");
  assert.equal(button.onclick, null);
  assert.equal(overlay.style.display, "none");
});

test("First Impression blends raster edges without replacing or blurring the ribbon", () => {
  assert.match(profileHtml, /profile-wave-edge-blend/);
  assert.match(profileStyle, /mask-composite:\s*intersect/);
  assert.match(profileStyle, /-webkit-mask-composite:\s*source-in/);
  const impression = profileStyle.match(/\.profile-mesh--impression \{([^}]+)\}/)[1];
  assert.equal((impression.match(/linear-gradient/g) || []).length, 2);
  assert.match(profileStyle, /\.profile-wave-edge-blend::before \{[^}]*filter:\s*blur\(18px\)/);
  assert.match(profileStyle, /\.profile-wave-edge-blend::after \{[^}]*mask-image:\s*var\(--profile-dust-image\)/);
  const detail = profileStyle.match(/\.profile-wave-detail \{([^}]+)\}/)[1];
  assert.doesNotMatch(detail, /blur\(/);
  assert.doesNotMatch(profileHtml, /connections in your network/);
  assert.doesNotMatch(profileHtml, /profile-connections-note/);
  assert.doesNotMatch(profileHtml, /people you chose to keep close/);
});

test("the existing theme contrast method publishes a continuous normalized CSS value", () => {
  const start = themeScript.indexOf("const ACCESSIBILITY_DEFAULTS");
  const end = themeScript.indexOf("window.ThemeProvider = ThemeProvider;");
  const properties = new Map();
  let theme = "light";
  const root = { style: { setProperty: (name, value) => properties.set(name, value) },
    dataset: {}, getAttribute: () => theme };
  const provider = runInNewContext(`${themeScript.slice(start, end)}; ThemeProvider;`, {
    document: { documentElement: root }, window: {}, console,
  });
  for (theme of ["light", "dark"]) {
    let initialAccent;
    for (const level of [0, 13, 50]) {
      provider.applyContrast(level);
      assert.equal(root.dataset.contrastLevel, String(level));
      assert.equal(Number(properties.get("--theme-contrast-progress")), level / 50);
      if (level === 0) initialAccent = properties.get("--nav-icon-active");
      else assert.notEqual(properties.get("--nav-icon-active"), initialAccent);
    }
  }
});

test("Profile follows the same native 75 percent scaling as the other app modules", () => {
  assert.doesNotMatch(appScript, /name === 'profil'[\s\S]*?link\.dataset\.nativeScale = 'preserve'/);
  assert.match(nativeScaleScript, /ownerNode\.dataset\.nativeScale === "preserve"/);
  assert.match(profileScript, /searchParams\.set\("profile", profileId\)/);
  assert.match(appScript, /startupParameters\.get\('profile'\)/);
});

test("username remains protected from direct profile edits", () => {
  assert.match(editorHtml, /id="inp-username"[^>]*readonly/);
  assert.doesNotMatch(editorScript, /username:\s*formData\.username/);
  assert.match(
    rules,
    /request\.resource\.data\.get\('username', ''\)[\s\S]*resource\.data\.get\('username', ''\)/,
  );
});
