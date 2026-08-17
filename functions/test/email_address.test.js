"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const projectRoot = path.resolve(__dirname, "..", "..");

function readProjectFile(relativePath) {
  return fs.readFileSync(path.join(projectRoot, relativePath), "utf8");
}

test("guest email conversion keeps the app session while verification is pending", () => {
  const page = readProjectFile(
    "frontend/advanced_settings/contact_information/email_address/email_address.script.js",
  );
  const start = page.indexOf("async handleIdentitySubmit");
  const end = page.indexOf("getCooldownStorageKey", start);
  const conversion = page.slice(start, end);

  assert.match(conversion, /linkWithCredential/);
  assert.match(conversion, /sendEmailVerification/);
  assert.match(conversion, /applyRegisteredUser/);
  assert.match(conversion, /syncSecuritySession\(linkedUser, \{ force: true \}\)/);
  assert.match(conversion, /setSecuritySessionReplacementInProgress\(true\)/);
  assert.match(conversion, /finally[\s\S]*setSecuritySessionReplacementInProgress\(false\)/);
  assert.doesNotMatch(conversion, /signOut\(auth\)/);
});
