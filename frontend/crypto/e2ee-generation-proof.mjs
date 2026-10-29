// Browser-only recovery material. The private key is non-extractable and the
// claim binds the proposed identity to the exact prior device generation.
const encoder = new TextEncoder();
const uidPattern = /^[A-Za-z0-9_-]{1,128}$/u;
const b64 = bytes => btoa(String.fromCharCode(...bytes))
  .replace(/\+/gu, '-').replace(/\//gu, '_').replace(/=+$/u, '');
const fromBase64 = value => Uint8Array.from(atob(value), char => char.charCodeAt(0));

export async function identityFingerprint(identity, webCrypto = crypto) {
  if (identity?.version !== 1) throw new TypeError('invalid-e2ee-identity');
  const dh = fromBase64(identity.x25519PublicKey);
  const signing = fromBase64(identity.ed25519PublicKey);
  if (dh.length !== 32 || signing.length !== 32) throw new TypeError('invalid-e2ee-identity');
  const prefix = encoder.encode('vibelink-e2ee-identity-v1\0');
  const bytes = new Uint8Array(prefix.length + 64);
  bytes.set(prefix); bytes.set(dh, prefix.length); bytes.set(signing, prefix.length + 32);
  return b64(new Uint8Array(await webCrypto.subtle.digest('SHA-256', bytes)));
}

export function generationClaimBytes({ uid, previousGeneration, previousFingerprint,
  nextFingerprint, nonce }) {
  if (!uidPattern.test(uid || '') || !Number.isSafeInteger(previousGeneration) ||
      previousGeneration < 1 || previousGeneration > 1_000_000 ||
      !/^[A-Za-z0-9_-]{43}$/u.test(previousFingerprint || '') ||
      !/^[A-Za-z0-9_-]{43}$/u.test(nextFingerprint || '') ||
      !/^[A-Za-z0-9_-]{22}$/u.test(nonce || ''))
    throw new TypeError('invalid-e2ee-generation-claim');
  return encoder.encode(JSON.stringify(['vibelink-e2ee-generation-v1', uid,
    previousGeneration, previousFingerprint, nextFingerprint, nonce]));
}

export async function createGenerationProof({ uid, previousGeneration, previousIdentity,
  nextIdentity, webCrypto = crypto }) {
  const keyPair = await webCrypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' },
    false, ['sign', 'verify']);
  if (keyPair.privateKey.extractable) throw new Error('extractable-generation-key');
  const exported = await webCrypto.subtle.exportKey('jwk', keyPair.publicKey);
  const publicKey = { kty: 'EC', crv: 'P-256', x: exported.x, y: exported.y };
  const nonce = b64(webCrypto.getRandomValues(new Uint8Array(16)));
  const claim = { uid, previousGeneration,
    previousFingerprint: await identityFingerprint(previousIdentity, webCrypto),
    nextFingerprint: await identityFingerprint(nextIdentity, webCrypto), nonce };
  if (claim.previousFingerprint === claim.nextFingerprint)
    throw new Error('unchanged-e2ee-identity');
  const bytes = generationClaimBytes(claim);
  const signature = await webCrypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' },
    keyPair.privateKey, bytes);
  return { claim, publicKey, signature: b64(new Uint8Array(signature)),
    privateKey: keyPair.privateKey };
}
