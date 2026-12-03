import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';

const require = createRequire(new URL('../../../../functions/package.json', import.meta.url));
const { initializeTestEnvironment, assertSucceeds, assertFails } = require('@firebase/rules-unit-testing');
const { collection, doc, getDoc, getDocs, limit, onSnapshot, query, setDoc, where } = require('firebase/firestore');
const host = '127.0.0.1';
const port = 19389;
const projectId = 'demo-vibelink-structural-access';
const p1 = 'qa-structural-p1-7c92', p2 = 'qa-structural-p2-7c92', other = 'qa-unapproved';
const room = 'conversation_sessions/qa-room-fixture';
const device = uid => `conversation_e2ee_accounts/${uid}/devices/1`;
const grant = (uid, family = 'v2') => `conversation_${family}_pilots/${uid}`;
const rules = await readFile(new URL('./structural-cloud.firestore.rules', import.meta.url), 'utf8');

test('cloud QA rules against isolated emulator', async t => {
  assert.equal(process.env.FIRESTORE_EMULATOR_HOST, `${host}:${port}`, 'only run via the local QA emulator');
  assert.equal(process.env.GCLOUD_PROJECT, projectId, 'do not test on a real Firebase project');
  const env = await initializeTestEnvironment({projectId, firestore:{ rules, host, port }});
  t.after(() => env.cleanup());
  const now = Date.now();
  const active = {participants:[p1,p2], encryptionMode:'e2ee-v1', status:'active', endsAtMs:now + 300_000};
  const approved = uid => ({uid, schemaVersion:1, enabled:true, expiresAtMs:now + 300_000});
  const auth = (uid, overrides) => env.authenticatedContext(uid, {email_verified:true, auth_time:100,
    ...overrides}).firestore();
  const p1db = auth(p1), p2db = auth(p2);
  const inbox = (db, uid, ...options) => query(collection(db, room + '/e2ee_envelopes'),
    where('targetUserId','==',uid), ...options);
  const seed = entries => env.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await Promise.all(Object.entries(entries).map(([path,data]) => setDoc(doc(db,path),data)));
  });
  await seed({
    [room]:active, [room + '/e2ee_envelopes/to-p1']:{targetUserId:p1},
    [room + '/e2ee_envelopes/to-p2']:{targetUserId:p2}, [room + '/messages/plain']:{senderId:p1},
    [grant(p1)]:approved(p1), [grant(p1,'e2ee')]:approved(p1),
    [grant(p2)]:approved(p2), [grant(p2,'e2ee')]:approved(p2),
    [grant(other)]:approved(other), [grant(other,'e2ee')]:approved(other),
    [device(p1)]:{registered:true,enabled:true,minimumAuthTimeSec:100},
    [device(p2)]:{registered:true,enabled:true},
    [device(other)]:{registered:true,enabled:true},
    [`conversation_memberships/${p1}/analysis_sources/source`]:{roomId:'qa-room-fixture'},
    [`conversation_wallets/${p1}`]:{availableMinutes:30},
    [`conversation_wallets/${p2}`]:{availableMinutes:30},
  });

  await t.test('both approved accounts can observe the room and get only their inbox query and wallet', async () => {
    for (const [uid,db,expected] of [[p1,p1db,'to-p1'],[p2,p2db,'to-p2']]) {
      assert.equal((await assertSucceeds(getDoc(doc(db,room)))).data().status,'active');
      const observed = await assertSucceeds(new Promise((resolve,reject) => {
        const stop = onSnapshot(doc(db,room), snapshot => { stop(); resolve(snapshot.data()); }, reject);
      }));
      assert.equal(observed.status,'active');
      assert.deepEqual((await assertSucceeds(getDocs(inbox(db,uid,limit(100))))).docs.map(item => item.id),[expected]);
      await assertSucceeds(getDoc(doc(db,`conversation_wallets/${uid}`)));
      await assertSucceeds(getDoc(doc(db,`user_account_lifecycle/${uid}`)));
    }
  });

  await t.test('mixed, unbounded, cross-account, unauthenticated, and unrelated reads are denied', async () => {
    await Promise.all([
      getDocs(inbox(p1db,p2,limit(100))),
      getDocs(inbox(p1db,p1)), getDocs(inbox(p1db,p1,limit(101))),
      getDocs(query(collection(p1db,room+'/e2ee_envelopes'),limit(100))),
      getDoc(doc(p1db,room+'/e2ee_envelopes/to-p1')),
      getDoc(doc(p1db,room+'/messages/plain')),
      getDoc(doc(p1db,`conversation_wallets/${p2}`)),
      getDoc(doc(p1db,`conversation_memberships/${p1}/analysis_sources/source`)),
      getDocs(collection(p1db,'conversation_sessions')),
      getDoc(doc(p1db,grant(p1))), getDoc(doc(p1db,device(p1))),
      getDoc(doc(auth(other),room)), getDoc(doc(auth(p1,{email_verified:false}),room)),
      getDoc(doc(env.unauthenticatedContext().firestore(),room)),
    ].map(assertFails));
  });

  await t.test('writes remain server-only and stale or disabled devices cannot observe chat', async () => {
    await assertFails(setDoc(doc(p1db,room),active));
    await assertFails(setDoc(doc(p1db,room+'/e2ee_envelopes/to-p1'),{targetUserId:p1}));
    await assertFails(setDoc(doc(p1db,grant(p1)),approved(p1)));
    await assertFails(getDoc(doc(auth(p1,{auth_time:99}),room)));
    await seed({[device(p2)]:{registered:true,enabled:false}});
    await assertFails(getDoc(doc(p2db,room)));
    await seed({[device(p2)]:{registered:true,enabled:true}});
  });

  await t.test('closed room stays observable but inbox closes at status change or expiry; no other pair', async () => {
    await seed({[room]:{...active,participants:[p1,other]}});
    await assertFails(getDoc(doc(p1db,room)));
    await assertFails(getDocs(inbox(p1db,p1,limit(100))));
    await seed({[room]:{...active,endsAtMs:now-1}});
    await assertFails(getDocs(inbox(p1db,p1,limit(100))));
    await seed({[room]:{...active,status:'ended'}});
    assert.equal((await assertSucceeds(getDoc(doc(p2db,room)))).data().status,'ended');
    await assertFails(getDocs(inbox(p2db,p2,limit(100))));
    await seed({[room]:active});
  });

  await t.test('expiry or revocation of either grant stops reads', async () => {
    for (const family of ['v2','e2ee']) {
      await seed({[grant(p1,family)]:{...approved(p1),expiresAtMs:now-1}});
      await assertFails(getDoc(doc(p1db,room)));
      await assertFails(getDocs(inbox(p1db,p1,limit(100))));
      await seed({[grant(p1,family)]:{...approved(p1),enabled:false}});
      await assertFails(getDoc(doc(p1db,room)));
      await seed({[grant(p1,family)]:approved(p1)});
    }
  });
});
