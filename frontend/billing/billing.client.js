import { app, auth, db } from '../login/firebase-config.js';
import { BILLING_BACKEND_DEPLOYED } from './billing.config.js';
import { onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js';
import { doc, collection, query, orderBy, limit, onSnapshot } from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js';
import { getFunctions, httpsCallable } from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-functions.js';
const functions = getFunctions(app, 'us-central1');
export const billingClient = {
  auth: (next) => onAuthStateChanged(auth, next),
  configuration: async () => BILLING_BACKEND_DEPLOYED
    ? (await httpsCallable(functions, 'getBillingConfiguration')()).data
    : { enabled: false, mode: 'sandbox' },
  checkout: async (plan) => (await httpsCallable(functions, 'createCheckoutSession')({ plan })).data,
  portal: async () => (await httpsCallable(functions, 'createBillingPortalSession')()).data,
  watch: (uid, next, error) => onSnapshot(doc(db, 'subscription_entitlements', uid), { includeMetadataChanges: true },
    (snap) => next(snap.data() || { status: 'free' }, !snap.metadata.fromCache && !snap.metadata.hasPendingWrites), error),
  transactions: (uid, next, error) => onSnapshot(query(collection(db, 'billing_transactions', uid, 'items'), orderBy('created', 'desc'), limit(50)),
    (snap) => next(snap.docs.map((item) => item.data())), error),
};
