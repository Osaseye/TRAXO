import crypto from 'crypto';
import { isValidUserUid, sanitizeUid } from '../auth/requestAuth';
import { admin } from '../market-data/firebaseAdmin';
import { getDb } from '../storage/sqliteDb';
import { decryptSecret, encryptSecret } from './credentialVault';
import type {
  BrokerEnvironment,
  OAuthBrokerProvider,
  PublicOAuthBrokerSummary,
  UserOAuthBrokerRecord,
} from './types';

const VALID_PROVIDERS = new Set<OAuthBrokerProvider>(['ctrader', 'tradovate']);
const STATE_TTL_MS = 15 * 60 * 1000; // 15 minutes

let oauthTablesReady = false;
const hydratedOAuthUids = new Set<string>();

function getFirestoreDb(): any | null {
  try {
    if (Array.isArray(admin?.apps) && admin.apps.length > 0) {
      return admin.firestore();
    }
  } catch {}
  return null;
}

function getStateSigningSecret(): string {
  return (
    process.env.TRAXO_VAULT_SECRET ||
    process.env.FIREBASE_PRIVATE_KEY ||
    process.env.CTRADER_CLIENT_SECRET ||
    process.env.TRADOVATE_CLIENT_SECRET ||
    'traxo-oauth-state-fallback-secret'
  );
}

function resolveBackendBaseUrl(): string {
  const raw = (
    process.env.PUBLIC_BACKEND_URL ||
    process.env.RENDER_EXTERNAL_URL ||
    'https://traxo-backend-1.onrender.com'
  )
    .trim()
    .replace(/\/+$/, '');
  return raw;
}

function resolveFrontendReturnUrl(customReturnTo?: string): string {
  const defaultUrl = (process.env.FRONTEND_URL || 'https://traxo-ng.vercel.app')
    .trim()
    .replace(/\/+$/, '');
  if (customReturnTo && /^https?:\/\//i.test(customReturnTo)) {
    try {
      const parsed = new URL(customReturnTo);
      const allowedHosts = new Set([
        'traxo-ng.vercel.app',
        'localhost',
        '127.0.0.1',
      ]);
      if (allowedHosts.has(parsed.hostname) || parsed.hostname.endsWith('.vercel.app')) {
        return `${parsed.origin}/settings`;
      }
    } catch {}
  }
  return `${defaultUrl}/settings`;
}

function ensureOAuthTables(): void {
  if (oauthTablesReady) return;
  const db = getDb();
  db.exec(`
    CREATE TABLE IF NOT EXISTS user_broker_oauth_connections (
      uid TEXT NOT NULL,
      provider TEXT NOT NULL,
      environment TEXT NOT NULL DEFAULT 'demo',
      enabled INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'connected',
      account_id TEXT,
      account_label TEXT,
      access_token_encrypted TEXT NOT NULL DEFAULT '',
      refresh_token_encrypted TEXT NOT NULL DEFAULT '',
      token_expires_at INTEGER,
      last_error TEXT,
      updated_at INTEGER NOT NULL,
      PRIMARY KEY (uid, provider)
    );
  `);
  oauthTablesReady = true;
}

interface ProviderStaticConfig {
  provider: OAuthBrokerProvider;
  name: string;
  markets: string;
  supportedBrokers: string;
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  requiredEnvVars: string[];
}

function getProviderConfig(provider: OAuthBrokerProvider): ProviderStaticConfig {
  const baseUrl = resolveBackendBaseUrl();
  if (provider === 'ctrader') {
    const redirectUri =
      (process.env.CTRADER_REDIRECT_URI || '').trim() ||
      `${baseUrl}/api/brokers/oauth/ctrader/callback`;
    return {
      provider: 'ctrader',
      name: 'cTrader Open API',
      markets: 'Forex & Gold (XAUUSD, USDJPY, GBPUSD, EURUSD)',
      supportedBrokers: 'IC Markets, Pepperstone, FTMO, FundedNext, FP Markets, BlackBull',
      clientId: (process.env.CTRADER_CLIENT_ID || '').trim(),
      clientSecret: (process.env.CTRADER_CLIENT_SECRET || '').trim(),
      redirectUri,
      requiredEnvVars: ['CTRADER_CLIENT_ID', 'CTRADER_CLIENT_SECRET'],
    };
  }

  const redirectUri =
    (process.env.TRADOVATE_REDIRECT_URI || '').trim() ||
    `${baseUrl}/api/brokers/oauth/tradovate/callback`;
  return {
    provider: 'tradovate',
    name: 'Tradovate Futures',
    markets: 'CME Micro Futures (MNQ)',
    supportedBrokers: 'Tradovate, Apex Trader Funding, Topstep, MyFundedFutures',
    clientId: (process.env.TRADOVATE_CLIENT_ID || '').trim(),
    clientSecret: (process.env.TRADOVATE_CLIENT_SECRET || '').trim(),
    redirectUri,
    requiredEnvVars: ['TRADOVATE_CLIENT_ID', 'TRADOVATE_CLIENT_SECRET'],
  };
}

export function isValidOAuthProvider(raw: unknown): raw is OAuthBrokerProvider {
  return typeof raw === 'string' && VALID_PROVIDERS.has(raw as OAuthBrokerProvider);
}

interface SignedOAuthStatePayload {
  uid: string;
  provider: OAuthBrokerProvider;
  environment: BrokerEnvironment;
  returnTo: string;
  exp: number;
  nonce: string;
}

function signOAuthState(payload: SignedOAuthStatePayload): string {
  const data = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getStateSigningSecret())
    .update(data)
    .digest('base64url');
  return `${data}.${sig}`;
}

export function verifyOAuthState(token: string): SignedOAuthStatePayload | null {
  if (!token || !token.includes('.')) return null;
  const [data, sig] = token.split('.');
  if (!data || !sig) return null;
  const expected = crypto
    .createHmac('sha256', getStateSigningSecret())
    .update(data)
    .digest('base64url');
  if (sig.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8')) as SignedOAuthStatePayload;
    if (!parsed || !isValidUserUid(parsed.uid) || !isValidOAuthProvider(parsed.provider)) {
      return null;
    }
    if (!Number.isFinite(parsed.exp) || Date.now() > parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function mapOAuthRow(row: any): UserOAuthBrokerRecord {
  return {
    uid: String(row.uid),
    provider: String(row.provider) as OAuthBrokerProvider,
    environment: row.environment === 'live' ? 'live' : 'demo',
    enabled: Boolean(row.enabled),
    status:
      row.status === 'expired' || row.status === 'error' ? row.status : 'connected',
    accountId: row.account_id ? String(row.account_id) : null,
    accountLabel: row.account_label ? String(row.account_label) : null,
    accessTokenEncrypted: String(row.access_token_encrypted || ''),
    refreshTokenEncrypted: String(row.refresh_token_encrypted || ''),
    tokenExpiresAt: row.token_expires_at != null ? Number(row.token_expires_at) : null,
    lastError: row.last_error ? String(row.last_error) : null,
    updatedAt: Number(row.updated_at || Date.now()),
  };
}

function upsertOAuthRowLocal(rec: UserOAuthBrokerRecord): void {
  ensureOAuthTables();
  const db = getDb();
  db.prepare(`
    INSERT INTO user_broker_oauth_connections (
      uid, provider, environment, enabled, status, account_id, account_label,
      access_token_encrypted, refresh_token_encrypted, token_expires_at, last_error, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(uid, provider) DO UPDATE SET
      environment = excluded.environment,
      enabled = excluded.enabled,
      status = excluded.status,
      account_id = excluded.account_id,
      account_label = excluded.account_label,
      access_token_encrypted = excluded.access_token_encrypted,
      refresh_token_encrypted = excluded.refresh_token_encrypted,
      token_expires_at = excluded.token_expires_at,
      last_error = excluded.last_error,
      updated_at = excluded.updated_at
  `).run(
    rec.uid,
    rec.provider,
    rec.environment,
    rec.enabled ? 1 : 0,
    rec.status,
    rec.accountId,
    rec.accountLabel,
    rec.accessTokenEncrypted,
    rec.refreshTokenEncrypted,
    rec.tokenExpiresAt,
    rec.lastError,
    rec.updatedAt
  );
}

async function hydrateUserOAuthConnections(uid: string): Promise<void> {
  if (!isValidUserUid(uid) || hydratedOAuthUids.has(uid)) return;
  hydratedOAuthUids.add(uid);
  ensureOAuthTables();

  const fsDb = getFirestoreDb();
  if (!fsDb) return;

  try {
    const snap = await fsDb
      .collection('users')
      .doc(uid)
      .collection('broker_oauth')
      .get()
      .catch(() => null);
    if (!snap || snap.empty) return;
    snap.forEach((doc: any) => {
      const d = doc.data();
      if (!d || !isValidOAuthProvider(d.provider)) return;
      upsertOAuthRowLocal({
        uid,
        provider: d.provider,
        environment: d.environment === 'live' ? 'live' : 'demo',
        enabled: d.enabled !== false,
        status: d.status === 'expired' || d.status === 'error' ? d.status : 'connected',
        accountId: d.accountId ? String(d.accountId) : null,
        accountLabel: d.accountLabel ? String(d.accountLabel) : null,
        accessTokenEncrypted: String(d.accessTokenEncrypted || ''),
        refreshTokenEncrypted: String(d.refreshTokenEncrypted || ''),
        tokenExpiresAt: d.tokenExpiresAt != null ? Number(d.tokenExpiresAt) : null,
        lastError: d.lastError ? String(d.lastError) : null,
        updatedAt: Number(d.updatedAt || Date.now()),
      });
    });
  } catch (err: any) {
    console.warn(`[OAuthBrokers] Hydration notice for uid=${uid}:`, err?.message || err);
  }
}

async function saveOAuthRecord(rec: UserOAuthBrokerRecord): Promise<void> {
  upsertOAuthRowLocal(rec);
  const fsDb = getFirestoreDb();
  if (fsDb) {
    await fsDb
      .collection('users')
      .doc(rec.uid)
      .collection('broker_oauth')
      .doc(rec.provider)
      .set(rec, { merge: true })
      .catch(() => {});
  }
}

export async function getUserOAuthRecord(
  uid: string,
  provider: OAuthBrokerProvider
): Promise<UserOAuthBrokerRecord | null> {
  const cleanUid = sanitizeUid(uid);
  if (!cleanUid) return null;
  await hydrateUserOAuthConnections(cleanUid);
  ensureOAuthTables();
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM user_broker_oauth_connections WHERE uid = ? AND provider = ?')
    .get(cleanUid, provider);
  return row ? mapOAuthRow(row) : null;
}

export async function listUserOAuthBrokerSummaries(
  uid: string
): Promise<PublicOAuthBrokerSummary[]> {
  const cleanUid = sanitizeUid(uid);
  if (!cleanUid) return [];
  await hydrateUserOAuthConnections(cleanUid);

  const providers: OAuthBrokerProvider[] = ['ctrader', 'tradovate'];
  const summaries: PublicOAuthBrokerSummary[] = [];

  for (const provider of providers) {
    const cfg = getProviderConfig(provider);
    const rec = await getUserOAuthRecord(cleanUid, provider);
    const serverConfigured = Boolean(cfg.clientId && cfg.clientSecret);
    const isExpired = Boolean(rec?.tokenExpiresAt && Date.now() > rec.tokenExpiresAt);
    const connected = Boolean(rec && rec.accessTokenEncrypted);

    summaries.push({
      provider,
      name: cfg.name,
      markets: cfg.markets,
      supportedBrokers: cfg.supportedBrokers,
      serverConfigured,
      redirectUri: cfg.redirectUri,
      requiredEnvVars: cfg.requiredEnvVars,
      connected,
      enabled: Boolean(rec?.enabled && connected),
      environment: rec?.environment || 'demo',
      status: !connected ? 'disconnected' : isExpired ? 'expired' : rec?.status || 'connected',
      accountId: rec?.accountId || null,
      accountLabel: rec?.accountLabel || null,
      tokenExpiresAt: rec?.tokenExpiresAt || null,
      lastError: rec?.lastError || null,
      updatedAt: rec?.updatedAt || null,
    });
  }

  return summaries;
}

export function startOAuthBrokerFlow(params: {
  uid: string;
  provider: OAuthBrokerProvider;
  environment?: BrokerEnvironment;
  returnTo?: string;
}): {
  ok: boolean;
  authorizeUrl?: string;
  redirectUri: string;
  needsConfig?: boolean;
  requiredEnvVars?: string[];
  error?: string;
} {
  const cleanUid = sanitizeUid(params.uid);
  if (!cleanUid) {
    return { ok: false, redirectUri: '', error: 'Valid authenticated user required.' };
  }

  const cfg = getProviderConfig(params.provider);
  if (!cfg.clientId || !cfg.clientSecret) {
    return {
      ok: false,
      needsConfig: true,
      redirectUri: cfg.redirectUri,
      requiredEnvVars: cfg.requiredEnvVars,
      error: `${cfg.name} OAuth app credentials (${cfg.requiredEnvVars.join(', ')}) are not yet set on the backend server.`,
    };
  }

  const environment: BrokerEnvironment = params.environment === 'live' ? 'live' : 'demo';
  const state = signOAuthState({
    uid: cleanUid,
    provider: params.provider,
    environment,
    returnTo: resolveFrontendReturnUrl(params.returnTo),
    exp: Date.now() + STATE_TTL_MS,
    nonce: crypto.randomBytes(8).toString('hex'),
  });

  if (params.provider === 'ctrader') {
    const authUrl = new URL('https://id.ctrader.com/my/settings/openapi/grantingaccess/');
    authUrl.searchParams.set('client_id', cfg.clientId);
    authUrl.searchParams.set('redirect_uri', cfg.redirectUri);
    authUrl.searchParams.set('scope', 'trading');
    authUrl.searchParams.set('product', 'web');
    authUrl.searchParams.set('state', state);
    return { ok: true, authorizeUrl: authUrl.toString(), redirectUri: cfg.redirectUri };
  }

  // Tradovate OAuth 2.0
  const authUrl = new URL('https://trader.tradovate.com/oauth');
  authUrl.searchParams.set('client_id', cfg.clientId);
  authUrl.searchParams.set('redirect_uri', cfg.redirectUri);
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set('state', state);
  return { ok: true, authorizeUrl: authUrl.toString(), redirectUri: cfg.redirectUri };
}

export async function completeOAuthBrokerCallback(params: {
  provider: OAuthBrokerProvider;
  code: string;
  state: string;
}): Promise<{ ok: boolean; redirectUrl: string; error?: string }> {
  const verified = verifyOAuthState(params.state);
  const fallbackReturn = resolveFrontendReturnUrl();
  if (!verified || verified.provider !== params.provider) {
    const errUrl = `${fallbackReturn}?broker_error=${encodeURIComponent(
      'Invalid or expired OAuth session state. Please try connecting again.'
    )}`;
    return { ok: false, redirectUrl: errUrl, error: 'Invalid or expired state' };
  }

  const cfg = getProviderConfig(params.provider);
  if (!cfg.clientId || !cfg.clientSecret) {
    const errUrl = `${verified.returnTo}?broker_error=${encodeURIComponent(
      `${cfg.name} OAuth client credentials are missing on the server.`
    )}`;
    return { ok: false, redirectUrl: errUrl, error: 'Missing server OAuth credentials' };
  }

  try {
    let accessToken = '';
    let refreshToken = '';
    let expiresInSec = 3600;
    let accountId: string | null = null;
    let accountLabel: string | null = `${cfg.name} (${verified.environment.toUpperCase()})`;

    if (params.provider === 'ctrader') {
      const tokenUrl = new URL('https://openapi.ctrader.com/apps/token');
      tokenUrl.searchParams.set('grant_type', 'authorization_code');
      tokenUrl.searchParams.set('code', params.code);
      tokenUrl.searchParams.set('redirect_uri', cfg.redirectUri);
      tokenUrl.searchParams.set('client_id', cfg.clientId);
      tokenUrl.searchParams.set('client_secret', cfg.clientSecret);

      const resp = await fetch(tokenUrl.toString(), {
        method: 'GET',
        headers: { Accept: 'application/json' },
      });
      const data: any = await resp.json().catch(() => ({}));
      if (!resp.ok || !data?.accessToken) {
        throw new Error(data?.description || data?.error || `cTrader token exchange failed (${resp.status})`);
      }
      accessToken = String(data.accessToken);
      refreshToken = String(data.refreshToken || '');
      expiresInSec = Number(data.expiresIn) || 2_628_000;
    } else {
      // Tradovate token exchange
      const apiBase =
        verified.environment === 'live'
          ? 'https://live.tradovateapi.com/v1'
          : 'https://demo.tradovateapi.com/v1';

      const resp = await fetch(`${apiBase}/auth/oauthtoken`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          grant_type: 'authorization_code',
          code: params.code,
          client_id: cfg.clientId,
          client_secret: cfg.clientSecret,
          redirect_uri: cfg.redirectUri,
        }),
      });
      const data: any = await resp.json().catch(() => ({}));
      const tok = data?.access_token || data?.accessToken;
      if (!resp.ok || !tok) {
        throw new Error(data?.errorText || data?.error || `Tradovate token exchange failed (${resp.status})`);
      }
      accessToken = String(tok);
      refreshToken = String(data?.refresh_token || data?.refreshToken || '');
      expiresInSec = Number(data?.expires_in) || 4800;

      // Auto-discover primary Tradovate account
      try {
        const acctRes = await fetch(`${apiBase}/account/list`, {
          headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
        });
        if (acctRes.ok) {
          const accounts: any = await acctRes.json().catch(() => []);
          if (Array.isArray(accounts) && accounts.length > 0) {
            const first = accounts.find((a: any) => a?.active) || accounts[0];
            if (first?.id) accountId = String(first.id);
            if (first?.name) {
              accountLabel = `${first.name} (${verified.environment.toUpperCase()})`;
            }
          }
        }
      } catch {}
    }

    const record: UserOAuthBrokerRecord = {
      uid: verified.uid,
      provider: params.provider,
      environment: verified.environment,
      enabled: true,
      status: 'connected',
      accountId,
      accountLabel,
      accessTokenEncrypted: encryptSecret(accessToken),
      refreshTokenEncrypted: refreshToken ? encryptSecret(refreshToken) : '',
      tokenExpiresAt: Date.now() + expiresInSec * 1000,
      lastError: null,
      updatedAt: Date.now(),
    };

    await saveOAuthRecord(record);

    return {
      ok: true,
      redirectUrl: `${verified.returnTo}?broker_connected=${encodeURIComponent(params.provider)}`,
    };
  } catch (err: any) {
    const msg = err?.message || `Failed to complete ${cfg.name} OAuth flow.`;
    return {
      ok: false,
      redirectUrl: `${verified.returnTo}?broker_error=${encodeURIComponent(msg)}`,
      error: msg,
    };
  }
}

export async function toggleOAuthBrokerEnabled(
  uid: string,
  provider: OAuthBrokerProvider,
  enabled: boolean
): Promise<PublicOAuthBrokerSummary> {
  const existing = await getUserOAuthRecord(uid, provider);
  if (!existing || !existing.accessTokenEncrypted) {
    throw new Error(`Connect ${provider} via OAuth before toggling auto-routing.`);
  }
  const next: UserOAuthBrokerRecord = {
    ...existing,
    enabled: Boolean(enabled),
    updatedAt: Date.now(),
  };
  await saveOAuthRecord(next);
  const all = await listUserOAuthBrokerSummaries(uid);
  const found = all.find((item) => item.provider === provider);
  if (!found) throw new Error('Unable to load updated broker connection.');
  return found;
}

export async function disconnectOAuthBroker(
  uid: string,
  provider: OAuthBrokerProvider
): Promise<void> {
  const cleanUid = sanitizeUid(uid);
  if (!cleanUid) return;
  ensureOAuthTables();
  const db = getDb();
  db.prepare('DELETE FROM user_broker_oauth_connections WHERE uid = ? AND provider = ?').run(
    cleanUid,
    provider
  );
  const fsDb = getFirestoreDb();
  if (fsDb) {
    await fsDb
      .collection('users')
      .doc(cleanUid)
      .collection('broker_oauth')
      .doc(provider)
      .delete()
      .catch(() => {});
  }
}

export async function saveOAuthRecordDirect(rec: UserOAuthBrokerRecord): Promise<void> {
  await saveOAuthRecord(rec);
}

export async function selectOAuthBrokerAccount(
  uid: string,
  provider: OAuthBrokerProvider,
  accountId: string,
  accountLabel?: string
): Promise<PublicOAuthBrokerSummary> {
  const existing = await getUserOAuthRecord(uid, provider);
  if (!existing || !existing.accessTokenEncrypted) {
    throw new Error(`Connect ${provider} via OAuth before selecting an account.`);
  }
  const cleanId = String(accountId || '').trim();
  if (!cleanId) {
    throw new Error('Valid accountId is required.');
  }
  await saveOAuthRecord({
    ...existing,
    accountId: cleanId,
    accountLabel: accountLabel?.trim() || `${provider.toUpperCase()} #${cleanId}`,
    updatedAt: Date.now(),
  });
  const all = await listUserOAuthBrokerSummaries(uid);
  const found = all.find((item) => item.provider === provider);
  if (!found) throw new Error('Unable to load updated broker connection.');
  return found;
}

export function getDecryptedOAuthAccessToken(rec: UserOAuthBrokerRecord): string {
  return rec.accessTokenEncrypted ? decryptSecret(rec.accessTokenEncrypted) : '';
}
