"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const projectRoot = path.resolve(__dirname, "..", "..");

function readProjectFile(relativePath) {
  return fs.readFileSync(path.join(projectRoot, relativePath), "utf8");
}

test("new account verification starts before awaited profile initialization", () => {
  const login = readProjectFile("frontend/login/script.js");
  const registrationStart = login.indexOf("async function handleRegistration");
  const registrationEnd = login.indexOf("async function resendVerificationEmail", registrationStart);
  const registration = login.slice(registrationStart, registrationEnd);
  const createPosition = registration.indexOf("createUserWithEmailAndPassword");
  const verificationPosition = registration.indexOf("const verificationRequest");
  const profilePosition = registration.indexOf("const profileInitialization");
  const waitPosition = registration.indexOf("await verificationRequest");
  const profileWaitPosition = registration.indexOf("await profileInitialization");

  assert.ok(registrationStart >= 0);
  assert.ok(createPosition >= 0);
  assert.ok(verificationPosition > createPosition);
  assert.ok(profilePosition > verificationPosition);
  assert.ok(waitPosition > profilePosition);
  assert.ok(profileWaitPosition > waitPosition);
});
