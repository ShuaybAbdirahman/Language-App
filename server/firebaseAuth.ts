import crypto from 'node:crypto';
import { jwtVerify, importX509 } from 'jose';

const FIREBASE_PROJECT_ID = 'gen-lang-client-0932804949';
const CERT_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

export const BOOTSTRAPPED_SUPER_ADMIN_EMAIL = 'engshuaybabdirahman@gmail.com';

export interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  isSuperAdmin: boolean;
}

interface CachedCerts {
  certs: Record<string, string>;
  expiresAtMs: number;
}

let cachedCerts: CachedCerts | null = null;

async function getFirebasePublicCerts(): Promise<Record<string, string>> {
  if (cachedCerts && Date.now() < cachedCerts.expiresAtMs) {
    return cachedCerts.certs;
  }

  const res = await fetch(CERT_URL);
  if (!res.ok) {
    throw new Error(`Failed to fetch Firebase public certificates (${res.status}).`);
  }
  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/);
  const ttlMs = maxAgeMatch ? Number(maxAgeMatch[1]) * 1000 : 3600_000;
  const certs = (await res.json()) as Record<string, string>;

  cachedCerts = {
    certs,
    expiresAtMs: Date.now() + ttlMs,
  };
  return certs;
}

function extractKidFromJwtHeader(token: string): string | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const headerJson = Buffer.from(parts[0], 'base64url').toString('utf8');
    const parsed = JSON.parse(headerJson) as { kid?: string; alg?: string };
    return typeof parsed.kid === 'string' ? parsed.kid : null;
  } catch {
    return null;
  }
}

export async function verifyFirebaseBearerToken(
  authHeader: string | undefined
): Promise<VerifiedFirebaseUser | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token || token.length < 32) {
    return null;
  }

  const kid = extractKidFromJwtHeader(token);
  if (!kid) {
    return null;
  }

  const certs = await getFirebasePublicCerts();
  let pem = certs[kid];
  if (!pem) {
    // Force refresh once in case of key rotation
    cachedCerts = null;
    const freshCerts = await getFirebasePublicCerts();
    pem = freshCerts[kid];
  }
  if (!pem) {
    return null;
  }

  const publicKey = await importX509(pem, 'RS256');
  const { payload } = await jwtVerify(token, publicKey, {
    issuer: `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`,
    audience: FIREBASE_PROJECT_ID,
  });

  const uid = typeof payload.sub === 'string' ? payload.sub : '';
  const email = typeof payload.email === 'string' ? payload.email : '';
  const emailVerified = payload.email_verified === true;
  if (!uid || !emailVerified) {
    return null;
  }

  return {
    uid,
    email,
    emailVerified,
    isSuperAdmin: email.toLowerCase() === BOOTSTRAPPED_SUPER_ADMIN_EMAIL.toLowerCase(),
  };
}

export function hashClientIp(ip: string): string {
  return crypto.createHash('sha256').update(ip || 'unknown').digest('hex').slice(0, 24);
}
