// Local QA only. Served instead of Firebase imports by ads-preview.server.mjs.
// Nothing in this file is included in Firebase Hosting.
export const auth = { currentUser: { uid: "community-ui-fixture", isAnonymous: false } };
export const db = {};
export const startSecurityAlertsBootstrap = () => {};
export const doc = (db, name, uid) => ({ name, uid });
export const collection = (db, name) => ({ name });
export const query = (ref, ...constraints) => ref;
export const limit = () => ({});
export const orderBy = () => ({});
export const where = () => ({});
export const documentId = () => "id";
export const serverTimestamp = () => null;
export const setDoc = async () => {};
export const getDoc = async () => ({ exists: () => false });
export function onAuthStateChanged(auth, callback) {
  let stopped = false;
  queueMicrotask(() => { if (!stopped) callback(auth.currentUser); });
  return () => { stopped = true; };
}
export function onSnapshot(ref, options, callback) {
  let stopped = false;
  const items = [
    ["Alex", "Am descoperit astăzi un traseu nou prin oraș. Voi ce locuri recomandați pentru o plimbare liniștită?"],
    ["Mara", "A little reminder to take a break from your screen and enjoy a few minutes outside."],
    ["Andrei", "Lucrez la un proiect de fotografie. Îmi place cât de diferit arată același loc dimineața și seara."],
    ["Ioana", "Ce carte v-a ținut treji până târziu în ultima vreme? Caut ceva nou pentru weekend."],
    ["Radu", "Azi am gătit prima pâine acasă. Nu a ieșit perfect, dar a fost distractiv să încerc ceva nou."],
    ["Elena", "Un weekend fără planuri poate fi exact ce trebuie uneori. ☀️"],
    ["Community member", "Sharing ideas, meeting new people and discovering stories from around the world."],
    ["Membru", "O postare mai lungă pentru verificarea afișării pe telefon. ".repeat(6)],
  ];
  const docs = items.map(([authorName, text], index) => ({ id: `local-post-${index}`,
    data: () => ({ authorName, text, timestamp: { toMillis: () => Date.UTC(2026, 7, 31, 10, index) }, isAnonymous: false }) }));
  const value = ref.name === "users_profile" ? { dateOfBirth: "1990-01-01" }
    : ref.name === "user_ad_preferences" ? { personalizationEnabled: false } : null;
  queueMicrotask(() => { if (!stopped) callback({ metadata: { fromCache: false, hasPendingWrites: false },
    exists: () => value !== null, data: () => value, docs: ref.name === "live_feed" ? docs : [] }); });
  return () => { stopped = true; };
}
