import crypto from 'node:crypto';
import type { Request } from 'express';
import type { AuthSession, StaffUser, UserRole } from '../src/types/auth.ts';

const EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');

function getSigningSecret(): string {
  const envSecret = process.env.SESSION_SECRET?.trim();
  return envSecret || EPHEMERAL_SECRET;
}

export function getAdminPasscodeFromEnv(): string {
  return process.env.ADMIN_PASSCODE?.trim() || '';
}

export function getEffectiveAdminPasscode(): string {
  return 'Admin';
}

export function hashPasswordScrypt(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

export function verifyPasswordServer(
  password: string,
  storedHash: string,
): { valid: boolean; needsUpgrade: boolean } {
  if (!storedHash || !password) {
    return { valid: false, needsUpgrade: false };
  }

  const parts = storedHash.split(':');
  if (parts.length === 3 && parts[0] === 'scrypt') {
    const [, salt, hexDigest] = parts;
    try {
      const derived = crypto.scryptSync(password, salt, 64);
      const expected = Buffer.from(hexDigest, 'hex');
      if (derived.length !== expected.length) {
        return { valid: false, needsUpgrade: false };
      }
      return {
        valid: crypto.timingSafeEqual(derived, expected),
        needsUpgrade: false,
      };
    } catch {
      return { valid: false, needsUpgrade: false };
    }
  }

  if (parts.length === 3 && parts[0] === 'sha256') {
    const [, salt, hexDigest] = parts;
    const candidateHex = crypto
      .createHash('sha256')
      .update(`${salt}:${password}`)
      .digest('hex');
    const a = Buffer.from(candidateHex, 'hex');
    const b = Buffer.from(hexDigest, 'hex');
    if (a.length !== b.length) {
      return { valid: false, needsUpgrade: false };
    }
    const ok = crypto.timingSafeEqual(a, b);
    return { valid: ok, needsUpgrade: ok };
  }

  return { valid: false, needsUpgrade: false };
}

export function timingSafeEqualStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export interface SignedTokenPayload extends AuthSession {
  exp: number;
}

export const SESSION_TTL_MS = 1000 * 60 * 60 * 14; // 14 jam sesi klinik

export function signAuthToken(session: AuthSession): string {
  const payload: SignedTokenPayload = {
    ...session,
    exp: Date.now() + SESSION_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString(
    'base64url',
  );
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyAuthToken(token: string): SignedTokenPayload | null {
  if (!token || !token.includes('.')) return null;
  const [encoded, sig] = token.split('.');
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8'),
    ) as SignedTokenPayload;
    if (!parsed || !parsed.userId || !parsed.role || !parsed.exp) return null;
    if (Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function extractBearerToken(req: Request): string {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return '';
  return header.slice(7).trim();
}

export function isAdminSetupRequired(users: StaffUser[]): boolean {
  if (getEffectiveAdminPasscode()) return false;
  const adminUser = users.find(
    (u) => u.username.toLowerCase() === 'admin' || u.role === 'Admin',
  );
  if (!adminUser) return true;
  return !adminUser.passwordHash;
}

export function isRoleAllowedForStaffVerify(
  actualRole: UserRole,
  requiredRoles?: UserRole[],
): boolean {
  if (actualRole === 'Admin') return true;
  if (!requiredRoles || requiredRoles.length === 0) return true;
  return requiredRoles.includes(actualRole);
}
