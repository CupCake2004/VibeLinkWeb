import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) =>
  readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

const editorHtml = read("frontend/profile_content/profile_content.html");
const editorScript = read("frontend/profile_content/profile_content.script.js");
const editorStyle = read("frontend/profile_content/profile_content.style.css");
const profileHtml = read("frontend/profil/profil.html");
const profileScript = read("frontend/profil/profil.script.js");
const rules = read("firestore.rules");

test("Profile Studio is a single contextual editor", () => {
  assert.match(editorHtml, /Profile Studio/);
  assert.doesNotMatch(editorHtml, /Profile rhythm/i);
  assert.doesNotMatch(editorHtml, /data-profile-step/);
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
  assert.match(editorScript, /gender:\s*formData\.gender/);
  assert.match(editorScript, /request\.resource\.data|getDoc/);
});

test("interests and First impression are normalized, previewed and saved", () => {
  assert.match(editorScript, /const MAX_INTERESTS = 8/);
  assert.match(editorScript, /normalizeInterests/);
  assert.match(editorScript, /normalizeFirstImpression/);
  assert.match(editorScript, /interests:\s*formData\.interests/);
  assert.match(editorScript, /firstImpression:\s*formData\.firstImpression/);
  assert.match(editorHtml, /name="first-impression-type"/);
  assert.match(editorHtml, /id="edit-profile-preview-impression"/);
  assert.match(editorStyle, /\.edit-profile-impression-card/);
});

test("public profile renders the new conversation identity fields", () => {
  assert.match(profileHtml, /id="display-signature"/);
  assert.match(profileHtml, /id="display-interests"/);
  assert.match(profileHtml, /id="display-first-impression"/);
  assert.match(profileScript, /data\.firstImpression/);
  assert.match(profileScript, /favorite_interest/);
  assert.match(profileScript, /interests\.replaceChildren\(\)/);
});

test("username remains protected from direct profile edits", () => {
  assert.match(editorHtml, /id="inp-username"[^>]*readonly/);
  assert.doesNotMatch(editorScript, /username:\s*formData\.username/);
  assert.match(
    rules,
    /request\.resource\.data\.get\('username', ''\)[\s\S]*resource\.data\.get\('username', ''\)/,
  );
});
