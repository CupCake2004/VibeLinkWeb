'use strict';

const crypto = require('node:crypto');
const { fail } = require('./conversation.logic');

function canonicalBytes(value, size) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]+$/u.test(value))
    fail('invalid-argument', 'invalid-e2ee-generation-proof');
  const bytes = Buffer.from(value, 'base64url');
  if (bytes.length !== size || bytes.toString('base64url') !== value)
    fail('invalid-argument', 'invalid-e2ee-generation-proof');
  return bytes;
}

function fingerprint(identity) {
  if (identity?.version !== 1) fail('invalid-argument', 'invalid-e2ee-identity');
  const dh = Buffer.from(identity.x25519PublicKey || '', 'base64');
  const signing = Buffer.from(identity.ed25519PublicKey || '', 'base64');
  if (dh.length !== 32 || signing.length !== 32 ||
      dh.toString('base64') !== identity.x25519PublicKey ||
      signing.toString('base64') !== identity.ed25519PublicKey)
    fail('invalid-argument', 'invalid-e2ee-identity');
  return crypto.createHash('sha256').update('vibelink-e2ee-identity-v1\0')
    .update(dh).update(signing).digest('base64url');
}

function claimBytes(claim) {
  if (typeof claim?.uid !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/u.test(claim.uid) ||
      !Number.isSafeInteger(claim.previousGeneration) || claim.previousGeneration < 1 ||
      claim.previousGeneration > 1_000_000)
    fail('invalid-argument', 'invalid-e2ee-generation-proof');
  canonicalBytes(claim.previousFingerprint, 32);
  canonicalBytes(claim.nextFingerprint, 32);
  canonicalBytes(claim.nonce, 16);
  return Buffer.from(JSON.stringify(['vibelink-e2ee-generation-v1', claim.uid,
    claim.previousGeneration, claim.previousFingerprint, claim.nextFingerprint, claim.nonce]));
}

function verifyGenerationProof({ uid, previousGeneration, previousIdentity,
  nextIdentity, proof }) {
  if (!proof || !proof.claim || !proof.publicKey ||
      Object.keys(proof).some(key => !['claim', 'publicKey', 'signature'].includes(key)))
    fail('invalid-argument', 'invalid-e2ee-generation-proof');
  const claim = proof.claim;
  if (Object.keys(claim).some(key => !['uid', 'previousGeneration',
    'previousFingerprint', 'nextFingerprint', 'nonce'].includes(key)) ||
      claim.uid !== uid || claim.previousGeneration !== previousGeneration ||
      claim.previousFingerprint !== fingerprint(previousIdentity) ||
      claim.nextFingerprint !== fingerprint(nextIdentity) ||
      claim.previousFingerprint === claim.nextFingerprint)
    fail('failed-precondition', 'stale-e2ee-generation');
  const { publicKey } = proof;
  if (Object.keys(publicKey).some(key => !['kty', 'crv', 'x', 'y'].includes(key)) ||
      publicKey.kty !== 'EC' || publicKey.crv !== 'P-256')
    fail('invalid-argument', 'invalid-e2ee-generation-proof');
  canonicalBytes(publicKey.x, 32); canonicalBytes(publicKey.y, 32);
  const signature = canonicalBytes(proof.signature, 64);
  const message = claimBytes(claim);
  let valid = false;
  try {
    valid = crypto.verify('sha256', message,
      { key: crypto.createPublicKey({ key: publicKey, format: 'jwk' }),
        dsaEncoding: 'ieee-p1363' }, signature);
  } catch (_) { /* Invalid public points or signatures fail closed. */ }
  if (!valid) fail('permission-denied', 'invalid-e2ee-generation-signature');
  return { fingerprint: claim.nextFingerprint, publicKey };
}

module.exports = { fingerprint, claimBytes, verifyGenerationProof };
