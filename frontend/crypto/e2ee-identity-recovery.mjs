import { createGenerationProof } from './e2ee-generation-proof.mjs';

// This is an explicit lost-device operation, not a fallback from failed sync.
// A transport timeout after the server write is ambiguous: callers must query
// state before retrying, never blindly submit the replacement a second time.
export async function replaceLostE2eeIdentity({ uid, reauthenticate, getState,
  openCandidate, replace, onBeforeReplace = () => {}, webCrypto = crypto } = {}) {
  if (typeof uid !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/u.test(uid) ||
      [reauthenticate, getState, openCandidate, replace, onBeforeReplace]
        .some(fn => typeof fn !== 'function'))
    throw new TypeError('invalid-e2ee-recovery-adapters');
  await reauthenticate();
  const state = await getState();
  if (!state?.registered || !state.recoveryAllowed ||
      !Number.isSafeInteger(state.generation) || state.generation < 1 ||
      state.generation >= 1_000_000 || !state.identity)
    throw new Error('e2ee-recovery-not-allowed');
  const nextGeneration = state.generation + 1;
  const candidate = await openCandidate(nextGeneration);
  try {
    if (candidate?.generation !== nextGeneration || !candidate.publicIdentity ||
        !Number.isInteger(candidate.registrationId))
      throw new Error('invalid-e2ee-recovery-candidate');
    const { privateKey: _privateKey, ...proof } = await createGenerationProof({
      uid, previousGeneration: state.generation, previousIdentity: state.identity,
      nextIdentity: candidate.publicIdentity, webCrypto,
    });
    onBeforeReplace();
    return await replace({ expectedGeneration: state.generation,
      nextIdentity: candidate.publicIdentity,
      registrationId: candidate.registrationId, proof });
  } finally {
    await candidate?.close?.();
  }
}
