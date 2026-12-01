import { jwtVerify } from 'jose';

// The Access policy is the first gate. The origin independently checks the
// signature, application audience, issuer, expiry, and permitted player.
export async function canPlay(token, keys, { issuer, audience, email }) {
  if (!token || !keys || !issuer || !audience || !email) return false;
  try {
    const { payload } = await jwtVerify(token, keys, {
      issuer, audience, algorithms: ['RS256'],
      requiredClaims: ['exp', 'sub', 'email', 'type'],
    });
    return payload.type === 'app' && typeof payload.email === 'string' &&
      payload.email.toLowerCase() === email.toLowerCase();
  } catch {
    return false;
  }
}
