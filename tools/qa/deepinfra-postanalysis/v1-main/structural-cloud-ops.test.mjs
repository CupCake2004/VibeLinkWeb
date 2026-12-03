import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { activate, cloudTransport, newTrial, preflight, revoke } from './structural-cloud-ops.mjs';

const config = JSON.parse(await readFile(new URL('./structural-cloud-config.example.json',import.meta.url),'utf8'));
const source = await readFile(new URL('./structural-cloud.firestore.rules',import.meta.url),'utf8');
const pair = config.accounts.map(({uid}) => uid);
const passwordSet = () => ['abc_'.repeat(5),'xyz_'.repeat(5)];
const siteKey = 'dummy_'.repeat(8);
const sdk = {...config.firebase,apiKey:'AIza'+'x'.repeat(35)};
const instant = 1_800_000_000_000;
const trialId = '12345678-1234-4000-8000-123456789012';

function fakeCloud() {
  const state = {
    users:pair.map((uid,i) => ({localId:uid,email:`account${i}@qa.example`,disabled:true})),
    grants:new Map(),
    writes:[],
    history:[],
    failEnable:null,
    rules:source,
  };
  const api = async (url,body) => {
    assert(url.includes('vibelink-structural-qa-7c92') || url.includes('825874147388'));
    if (url.includes('/accounts:batchGet')) return {users:structuredClone(state.users)};
    if (url.includes('/accounts:update')) {
      const user = state.users.find(u => u.localId === body.localId);
      assert(user);
      state.writes.push(['auth',body.localId,body.disableUser]);
      if (body.disableUser === false && body.localId === state.failEnable) throw Error('simulated-update-error');
      user.disabled = body.disableUser;
      if ('emailVerified' in body) user.emailVerified = body.emailVerified;
      if (body.disableUser === true) assert.equal(typeof body.validSince,'string');
      return {localId:user.localId};
    }
    if (url.endsWith('/recaptchaEnterpriseConfig')) return {siteKey};
    if (url.includes('/webApps/')) return sdk;
    if (url.includes('/admin/v2/')) return {client:{permissions:{disabledUserSignup:true}},
      signIn:{email:{enabled:true,passwordRequired:true}}};
    if (url.includes('/releases/cloud.firestore')) return {rulesetName:'projects/vibelink-structural-qa-7c92/rulesets/verified'};
    if (url.includes('/rulesets/')) return {source:{files:[{content:state.rules}]}};
    if (url.includes('?pageSize=1')) return {documents:state.history};
    if (url.endsWith(':commit')) {
      state.writes.push(['commit',body.writes.length]);
      for (const write of body.writes) {
        const key = write.update.name.split('/documents/')[1];
        assert(pair.includes(key.split('/').at(-1)));
        if (write.currentDocument.exists === false) {
          assert(!state.grants.has(key));
          state.grants.set(key,{fields:structuredClone(write.update.fields),updateTime:'created'});
        } else {
          const prior = state.grants.get(key);
          assert.equal(prior.updateTime,write.currentDocument.updateTime);
          assert.deepEqual(write.updateMask,{fieldPaths:['enabled']});
          prior.fields.enabled=write.update.fields.enabled;
        }
      }
      return {};
    }
    return structuredClone(state.grants.get(url.split('/documents/')[1]) ?? null);
  };
  return {api,state};
}

test('preflight rejects old history and changed rules before any write', async () => {
  const {api,state} = fakeCloud();
  assert.deepEqual((await preflight(api)).owners.map(u=>u.localId),pair);
  state.history = [{}];
  await assert.rejects(preflight(api),/history-not-empty/);
  state.history = [];
  state.rules += 'changed';
  await assert.rejects(preflight(api),/rules-do-not-match/);
  assert.deepEqual(state.writes,[]);
});

test('activation creates four grants with shared expiry and cleanup revokes only those grants and accounts', async () => {
  const {api,state} = fakeCloud();
  const trial = newTrial(await preflight(api),instant,trialId);
  const passwords = passwordSet();
  await activate(api,trial,passwords);
  assert.deepEqual(passwords,[null,null]);
  assert.equal(state.grants.size,4);
  for (const {fields} of state.grants.values()) {
    assert.equal(fields.enabled.booleanValue,true);
    assert.equal(Number(fields.expiresAtMs.integerValue),instant+90*60_000);
  }
  await assert.rejects(revoke(api,'wrong-trial',instant),/other-grant-present/);
  assert(state.users.every(user => user.disabled === false));
  await revoke(api,trial.trialId,instant);
  assert(state.users.every(user => user.disabled === true));
  assert([...state.grants.values()].every(g => g.fields.enabled.booleanValue === false));
  await assert.rejects(preflight(api),/no-restart/);
});

test('a failed second activation leaves enough state for safe rollback without retrying activation', async () => {
  const {api,state} = fakeCloud();
  const trial = newTrial(await preflight(api),instant,trialId);
  state.failEnable = pair[1];
  await assert.rejects(activate(api,trial,passwordSet()),/simulated-update-error/);
  assert.equal(state.users[0].disabled,false);
  await revoke(api,trial.trialId,instant);
  assert(state.users.every(user => user.disabled));
  assert.deepEqual(state.writes.filter(row => row[0] === 'auth' && row[2] === false).map(row=>row[1]),pair);
});

test('transport is project-scoped before credentials or network are used', async () => {
  const api = cloudTransport(() => assert.fail('out-of-scope credential access'),() => assert.fail('unexpected network'));
  await assert.rejects(api('https://identitytoolkit.googleapis.com/v1/projects/vibelink3-888ba/accounts:update',{}),/out-of-scope/);
  await assert.rejects(api('https://api.deepinfra.com/v1/openai/chat/completions',{}),/out-of-scope/);
  await assert.rejects(api('https://firebaseappcheck.googleapis.com/v1/projects/825874147388/apps/other/recaptchaEnterpriseConfig'),/out-of-scope/);
});
