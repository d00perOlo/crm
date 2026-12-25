import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { NextFunction, Request, Response } from 'express';
import type { KnowledgeAuditLogger } from './auditLog.ts';
import type { KnowledgeRole, KnowledgeUserPublic } from './types.ts';
import { VALID_KNOWLEDGE_ROLES } from './types.ts';

interface StoredKnowledgeUser {
  id: string;
  username: string;
  displayName: string;
  role: KnowledgeRole;
  salt: string;
  passwordHash: string;
  createdAt: string;
}

interface AuthStoreFile {
  users: StoredKnowledgeUser[];
  updatedAt: string;
}

interface TokenPayload {
  jti: string;
  sub: string;
  username: string;
  displayName: string;
  role: KnowledgeRole;
  iat: number;
  exp: number;
}

export interface KnowledgeAuthenticatedRequest extends Request {
  knowledgeUser?: KnowledgeUserPublic;
  knowledgeTokenJti?: string;
}

const EPHEMERAL_SESSION_SECRET = crypto.randomBytes(32);
const TOKEN_TTL_MS = 8 * 60 * 60 * 1000;

function getSessionSecret(): Buffer {
  const fromEnv = process.env.MILVITA_SESSION_SECRET?.trim();
  if (fromEnv && fromEnv.length >= 16) {
    return crypto.createHash('sha256').update(fromEnv).digest();
  }
  return EPHEMERAL_SESSION_SECRET;
}

function getEnvAdminPasscode(): string | null {
  const raw = process.env.MILVITA_ADMIN_PASSCODE?.trim();
  if (!raw) return null;
  return raw;
}

function resolveAuthFilePath(): string {
  const dataRoot = process.env.MILVITA_DATA_DIR
    ? path.resolve(process.env.MILVITA_DATA_DIR)
    : path.resolve(process.cwd(), 'data');
  return path.resolve(dataRoot, 'knowledge_auth.json');
}

function hashPasscode(passcode: string, salt: string): string {
  return crypto.scryptSync(passcode, salt, 64).toString('hex');
}

function verifyPasscodeHash(passcode: string, salt: string, expectedHex: string): boolean {
  const derived = crypto.scryptSync(passcode, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function timingSafeComparePlain(input: string, secret: string): boolean {
  const a = crypto.createHash('sha256').update(input).digest();
  const b = crypto.createHash('sha256').update(secret).digest();
  return crypto.timingSafeEqual(a, b);
}

function toPublicUser(u: StoredKnowledgeUser): KnowledgeUserPublic {
  return {
    id: u.id,
    username: u.username,
    displayName: u.displayName,
    role: u.role,
    createdAt: u.createdAt,
  };
}

export function extractClientIp(req: Request): string {
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

export class KnowledgeAuthService {
  private readonly auditLogger: KnowledgeAuditLogger;
  private readonly revokedJtis = new Map<string, number>();
  private writeChain: Promise<void> = Promise.resolve();

  constructor(auditLogger: KnowledgeAuditLogger) {
    this.auditLogger = auditLogger;
  }

  private withWriteLock<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.writeChain.then(fn, fn);
    this.writeChain = run.then(
      () => undefined,
      () => undefined
    );
    return run;
  }

  private pruneRevokedJtis(now = Date.now()): void {
    if (this.revokedJtis.size < 500) return;
    for (const [jti, exp] of this.revokedJtis.entries()) {
      if (exp <= now) {
        this.revokedJtis.delete(jti);
      }
    }
  }

  private async readStore(): Promise<AuthStoreFile> {
    const filePath = resolveAuthFilePath();
    try {
      const raw = await fs.readFile(filePath, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<AuthStoreFile>;
      return {
        users: Array.isArray(parsed.users) ? parsed.users : [],
        updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
      };
    } catch {
      return { users: [], updatedAt: new Date().toISOString() };
    }
  }

  private async writeStore(store: AuthStoreFile): Promise<void> {
    const filePath = resolveAuthFilePath();
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    store.updatedAt = new Date().toISOString();
    const tmpPath = `${filePath}.${crypto.randomUUID()}.tmp`;
    await fs.writeFile(tmpPath, JSON.stringify(store, null, 2), 'utf-8');
    await fs.rename(tmpPath, filePath);
  }

  async isInitialized(): Promise<{ initialized: boolean; passcodeConfigured: boolean }> {
    const passcodeConfigured = getEnvAdminPasscode() !== null;
    if (passcodeConfigured) {
      return { initialized: true, passcodeConfigured: true };
    }
    const store = await this.readStore();
    return {
      initialized: store.users.some((u) => u.role === 'ADMIN'),
      passcodeConfigured: false,
    };
  }

  async setupInitialAdmin(params: {
    username: string;
    displayName: string;
    passcode: string;
    ip: string;
  }): Promise<{ user: KnowledgeUserPublic; token: string; expiresAt: string }> {
    return this.withWriteLock(async () => {
      const status = await this.isInitialized();
      if (status.initialized) {
        throw new Error('Konto administratora zostało już skonfigurowane.');
      }

      const cleanUsername = params.username.trim().toLowerCase();
      const cleanDisplayName = (params.displayName || params.username).trim().slice(0, 60);
      if (!/^[a-z0-9._-]{3,32}$/.test(cleanUsername)) {
        throw new Error('Nazwa użytkownika musi mieć 3–32 znaki (litery, cyfry, . _ -).');
      }
      if (params.passcode.length < 8) {
        throw new Error('Hasło administratora musi mieć minimum 8 znaków.');
      }

      const salt = crypto.randomBytes(16).toString('hex');
      const newUser: StoredKnowledgeUser = {
        id: `usr_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`,
        username: cleanUsername,
        displayName: cleanDisplayName || cleanUsername,
        role: 'ADMIN',
        salt,
        passwordHash: hashPasscode(params.passcode, salt),
        createdAt: new Date().toISOString(),
      };

      const store = await this.readStore();
      store.users.push(newUser);
      await this.writeStore(store);

      const publicUser = toPublicUser(newUser);
      const issued = this.issueToken(publicUser);

      await this.auditLogger.record({
        actorId: publicUser.id,
        actorName: publicUser.displayName,
        actorRole: publicUser.role,
        action: 'AUTH_SETUP',
        outcome: 'SUCCESS',
        ip: params.ip,
        detail: `Utworzono początkowe konto administratora (${publicUser.username}).`,
      });

      return { user: publicUser, ...issued };
    });
  }

  async login(params: {
    username: string;
    passcode: string;
    ip: string;
  }): Promise<{ user: KnowledgeUserPublic; token: string; expiresAt: string } | null> {
    const cleanUsername = params.username.trim().toLowerCase();
    const store = await this.readStore();
    const existingUser = store.users.find((u) => u.username === cleanUsername);

    if (existingUser) {
      if (verifyPasscodeHash(params.passcode, existingUser.salt, existingUser.passwordHash)) {
        const publicUser = toPublicUser(existingUser);
        const issued = this.issueToken(publicUser);
        await this.auditLogger.record({
          actorId: publicUser.id,
          actorName: publicUser.displayName,
          actorRole: publicUser.role,
          action: 'AUTH_LOGIN',
          outcome: 'SUCCESS',
          ip: params.ip,
          detail: `Zalogowano użytkownika ${publicUser.username} (rola: ${publicUser.role}).`,
        });
        return { user: publicUser, ...issued };
      }
    }

    const envPasscode = getEnvAdminPasscode();
    if (
      envPasscode &&
      (cleanUsername === 'admin' || cleanUsername === 'milvita_admin') &&
      timingSafeComparePlain(params.passcode, envPasscode)
    ) {
      const envAdmin: KnowledgeUserPublic = {
        id: 'usr_env_admin',
        username: cleanUsername,
        displayName: 'Administrator MILVITA (ENV)',
        role: 'ADMIN',
        createdAt: new Date().toISOString(),
      };
      const issued = this.issueToken(envAdmin);
      await this.auditLogger.record({
        actorId: envAdmin.id,
        actorName: envAdmin.displayName,
        actorRole: 'ADMIN',
        action: 'AUTH_LOGIN',
        outcome: 'SUCCESS',
        ip: params.ip,
        detail: `Zalogowano administratora środowiskowego (${cleanUsername}).`,
      });
      return { user: envAdmin, ...issued };
    }

    await this.auditLogger.record({
      actorId: cleanUsername || 'anonymous',
      actorName: cleanUsername || 'Nieznany użytkownik',
      actorRole: 'ANONYMOUS',
      action: 'AUTH_LOGIN_FAILED',
      outcome: 'DENIED',
      ip: params.ip,
      detail: `Nieudana próba logowania dla użytkownika "${cleanUsername || '(pusty)'}".`,
    });
    return null;
  }

  async createUser(params: {
    actor: KnowledgeUserPublic;
    username: string;
    displayName: string;
    role: KnowledgeRole;
    passcode: string;
    ip: string;
  }): Promise<KnowledgeUserPublic> {
    return this.withWriteLock(async () => {
      const cleanUsername = params.username.trim().toLowerCase();
      if (!/^[a-z0-9._-]{3,32}$/.test(cleanUsername)) {
        throw new Error('Nazwa użytkownika musi mieć 3–32 znaki (litery, cyfry, . _ -).');
      }
      if (!VALID_KNOWLEDGE_ROLES.includes(params.role)) {
        throw new Error('Nieprawidłowa rola RBAC.');
      }
      if (params.passcode.length < 8) {
        throw new Error('Hasło musi mieć minimum 8 znaków.');
      }

      const store = await this.readStore();
      if (store.users.some((u) => u.username === cleanUsername)) {
        throw new Error(`Użytkownik "${cleanUsername}" już istnieje.`);
      }

      const salt = crypto.randomBytes(16).toString('hex');
      const created: StoredKnowledgeUser = {
        id: `usr_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`,
        username: cleanUsername,
        displayName: (params.displayName || cleanUsername).trim().slice(0, 60),
        role: params.role,
        salt,
        passwordHash: hashPasscode(params.passcode, salt),
        createdAt: new Date().toISOString(),
      };

      store.users.push(created);
      await this.writeStore(store);

      const pub = toPublicUser(created);
      await this.auditLogger.record({
        actorId: params.actor.id,
        actorName: params.actor.displayName,
        actorRole: params.actor.role,
        action: 'USER_CREATED',
        outcome: 'SUCCESS',
        ip: params.ip,
        detail: `Utworzono konto ${pub.username} z rolą ${pub.role}.`,
      });
      return pub;
    });
  }

  async listUsers(): Promise<KnowledgeUserPublic[]> {
    const store = await this.readStore();
    return store.users.map(toPublicUser);
  }

  issueToken(user: KnowledgeUserPublic): { token: string; expiresAt: string } {
    const now = Date.now();
    const exp = now + TOKEN_TTL_MS;
    const payload: TokenPayload = {
      jti: crypto.randomUUID(),
      sub: user.id,
      username: user.username,
      displayName: user.displayName,
      role: user.role,
      iat: now,
      exp,
    };
    const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
    const signature = crypto
      .createHmac('sha256', getSessionSecret())
      .update(encodedPayload)
      .digest('base64url');
    return {
      token: `${encodedPayload}.${signature}`,
      expiresAt: new Date(exp).toISOString(),
    };
  }

  verifyBearerToken(token: string): { user: KnowledgeUserPublic; jti: string } | null {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [encodedPayload, signature] = parts;
    if (!encodedPayload || !signature) return null;

    const expectedSig = crypto
      .createHmac('sha256', getSessionSecret())
      .update(encodedPayload)
      .digest('base64url');

    const sigBuf = Buffer.from(signature);
    const expectedBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
      return null;
    }

    try {
      const payload = JSON.parse(
        Buffer.from(encodedPayload, 'base64url').toString('utf-8')
      ) as TokenPayload;
      if (!payload || typeof payload.exp !== 'number' || Date.now() > payload.exp) {
        return null;
      }
      if (this.revokedJtis.has(payload.jti)) {
        return null;
      }
      if (!VALID_KNOWLEDGE_ROLES.includes(payload.role)) {
        return null;
      }
      return {
        jti: payload.jti,
        user: {
          id: payload.sub,
          username: payload.username,
          displayName: payload.displayName,
          role: payload.role,
          createdAt: new Date(payload.iat).toISOString(),
        },
      };
    } catch {
      return null;
    }
  }

  async revokeToken(
    jti: string | undefined,
    actor: KnowledgeUserPublic | undefined,
    ip: string
  ): Promise<void> {
    if (jti) {
      const now = Date.now();
      this.pruneRevokedJtis(now);
      this.revokedJtis.set(jti, now + TOKEN_TTL_MS);
    }
    if (actor) {
      await this.auditLogger.record({
        actorId: actor.id,
        actorName: actor.displayName,
        actorRole: actor.role,
        action: 'AUTH_LOGOUT',
        outcome: 'SUCCESS',
        ip,
        detail: `Wylogowano sesję użytkownika ${actor.username}.`,
      });
    }
  }

  attachAuthMiddleware() {
    return (req: KnowledgeAuthenticatedRequest, _res: Response, next: NextFunction) => {
      const authHeader = req.headers.authorization;
      if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
        const rawToken = authHeader.slice(7).trim();
        const verified = this.verifyBearerToken(rawToken);
        if (verified) {
          req.knowledgeUser = verified.user;
          req.knowledgeTokenJti = verified.jti;
        }
      }
      next();
    };
  }

  requireAuthenticated() {
    return async (req: KnowledgeAuthenticatedRequest, res: Response, next: NextFunction) => {
      if (!req.knowledgeUser) {
        await this.auditLogger.record({
          actorId: 'anonymous',
          actorName: 'Nieuwierzytelniony klient',
          actorRole: 'ANONYMOUS',
          action: 'ACCESS_DENIED',
          outcome: 'DENIED',
          ip: extractClientIp(req),
          detail: `Odrzucono nieautoryzowane żądanie ${req.method} ${req.path}.`,
        });
        res.status(401).json({
          error: 'Wymagane uwierzytelnienie w Knowledge Center (brak lub wygasły token Bearer).',
        });
        return;
      }
      next();
    };
  }

  requireRole(allowedRoles: KnowledgeRole[]) {
    return async (req: KnowledgeAuthenticatedRequest, res: Response, next: NextFunction) => {
      const user = req.knowledgeUser;
      if (!user) {
        res.status(401).json({ error: 'Wymagane uwierzytelnienie.' });
        return;
      }
      if (!allowedRoles.includes(user.role)) {
        await this.auditLogger.record({
          actorId: user.id,
          actorName: user.displayName,
          actorRole: user.role,
          action: 'ACCESS_DENIED',
          outcome: 'DENIED',
          ip: extractClientIp(req),
          detail: `Brak uprawnień roli ${user.role} dla operacji ${req.method} ${req.path} (wymagane: ${allowedRoles.join(', ')}).`,
        });
        res.status(403).json({
          error: `Brak uprawnień RBAC. Rola ${user.role} nie może wykonać tej operacji (wymagane: ${allowedRoles.join(' / ')}).`,
        });
        return;
      }
      next();
    };
  }
}
