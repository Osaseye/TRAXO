import crypto from 'crypto';
import { roundToDigits, getInstrumentSpec } from '../../config/instruments';
import { getDb } from '../storage/sqliteDb';
import { amendCTraderPositionSlTp } from './adapters/ctraderAdapter';
import { getUserOAuthRecord } from './oauthBrokerService';
import type { OAuthBrokerProvider } from './types';

export interface LiveManagedPosition {
  id: string;
  uid: string;
  provider: OAuthBrokerProvider;
  brokerPositionId: string;
  symbol: string;
  action: 'BUY' | 'SELL';
  entryPrice: number;
  initialSl: number;
  currentSl: number;
  tp1: number | null;
  tp2: number | null;
  volume: number;
  beMoved: boolean;
  trailStep: number; // 0 = initial, 1 = BE (+0.1R), 2 = +0.5R, 3 = +1.0R
  status: 'OPEN' | 'CLOSED';
  createdAt: number;
  updatedAt: number;
}

export interface OAuthExecutionLogRecord {
  id: string;
  uid: string;
  provider: OAuthBrokerProvider;
  eventType: 'ORDER' | 'BE_MOVE' | 'TRAIL_MOVE';
  symbol: string;
  action: string;
  volume: number;
  price: number | null;
  sl: number | null;
  tp: number | null;
  brokerOrderId: string | null;
  brokerPositionId: string | null;
  ok: boolean;
  latencyMs: number;
  error: string | null;
  createdAt: number;
}

let tablesInitialized = false;
const inFlightAmends = new Set<string>();

function ensureLiveManagerTables(): void {
  if (tablesInitialized) return;
  const db = getDb();
  db.exec(`
    CREATE TABLE IF NOT EXISTS broker_live_managed_positions (
      id TEXT PRIMARY KEY,
      uid TEXT NOT NULL,
      provider TEXT NOT NULL,
      broker_position_id TEXT NOT NULL,
      symbol TEXT NOT NULL,
      action TEXT NOT NULL,
      entry_price REAL NOT NULL,
      initial_sl REAL NOT NULL,
      current_sl REAL NOT NULL,
      tp1 REAL,
      tp2 REAL,
      volume REAL NOT NULL DEFAULT 0.01,
      be_moved INTEGER NOT NULL DEFAULT 0,
      trail_step INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'OPEN',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_live_managed_sym_status
      ON broker_live_managed_positions(symbol, status);

    CREATE TABLE IF NOT EXISTS broker_oauth_executions (
      id TEXT PRIMARY KEY,
      uid TEXT NOT NULL,
      provider TEXT NOT NULL,
      event_type TEXT NOT NULL DEFAULT 'ORDER',
      symbol TEXT NOT NULL,
      action TEXT NOT NULL,
      volume REAL NOT NULL DEFAULT 0,
      price REAL,
      sl REAL,
      tp REAL,
      broker_order_id TEXT,
      broker_position_id TEXT,
      ok INTEGER NOT NULL DEFAULT 0,
      latency_ms INTEGER NOT NULL DEFAULT 0,
      error TEXT,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_oauth_exec_uid_time
      ON broker_oauth_executions(uid, created_at DESC);
  `);
  tablesInitialized = true;
}

export function recordOAuthExecutionLog(
  entry: Omit<OAuthExecutionLogRecord, 'id' | 'createdAt'>
): OAuthExecutionLogRecord {
  ensureLiveManagerTables();
  const db = getDb();
  const rec: OAuthExecutionLogRecord = {
    ...entry,
    id: `exec_${crypto.randomBytes(6).toString('hex')}`,
    createdAt: Date.now(),
  };
  db.prepare(`
    INSERT INTO broker_oauth_executions (
      id, uid, provider, event_type, symbol, action, volume, price, sl, tp,
      broker_order_id, broker_position_id, ok, latency_ms, error, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    rec.id,
    rec.uid,
    rec.provider,
    rec.eventType,
    rec.symbol,
    rec.action,
    rec.volume,
    rec.price,
    rec.sl,
    rec.tp,
    rec.brokerOrderId,
    rec.brokerPositionId,
    rec.ok ? 1 : 0,
    rec.latencyMs,
    rec.error,
    rec.createdAt
  );
  return rec;
}

export function listOAuthExecutionLogs(uid: string, limit = 20): OAuthExecutionLogRecord[] {
  ensureLiveManagerTables();
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM broker_oauth_executions WHERE uid = ? ORDER BY created_at DESC LIMIT ?')
    .all(uid, Math.min(50, Math.max(1, limit)));
  return rows.map((r: any) => ({
    id: String(r.id),
    uid: String(r.uid),
    provider: String(r.provider) as OAuthBrokerProvider,
    eventType: String(r.event_type || 'ORDER') as 'ORDER' | 'BE_MOVE' | 'TRAIL_MOVE',
    symbol: String(r.symbol),
    action: String(r.action),
    volume: Number(r.volume || 0),
    price: r.price != null ? Number(r.price) : null,
    sl: r.sl != null ? Number(r.sl) : null,
    tp: r.tp != null ? Number(r.tp) : null,
    brokerOrderId: r.broker_order_id ? String(r.broker_order_id) : null,
    brokerPositionId: r.broker_position_id ? String(r.broker_position_id) : null,
    ok: Boolean(r.ok),
    latencyMs: Number(r.latency_ms || 0),
    error: r.error ? String(r.error) : null,
    createdAt: Number(r.created_at || 0),
  }));
}

export function registerLiveManagedPosition(params: {
  uid: string;
  provider: OAuthBrokerProvider;
  brokerPositionId: string;
  symbol: string;
  action: 'BUY' | 'SELL';
  entryPrice: number;
  initialSl: number;
  tp1?: number | null;
  tp2?: number | null;
  volume: number;
}): void {
  if (!params.brokerPositionId || !Number.isFinite(params.entryPrice) || !Number.isFinite(params.initialSl)) {
    return;
  }
  ensureLiveManagerTables();
  const db = getDb();
  const now = Date.now();
  const id = `lmp_${params.provider}_${params.brokerPositionId}`;
  db.prepare(`
    INSERT OR REPLACE INTO broker_live_managed_positions (
      id, uid, provider, broker_position_id, symbol, action, entry_price, initial_sl,
      current_sl, tp1, tp2, volume, be_moved, trail_step, status, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 'OPEN', ?, ?)
  `).run(
    id,
    params.uid,
    params.provider,
    params.brokerPositionId,
    params.symbol.toUpperCase(),
    params.action,
    params.entryPrice,
    params.initialSl,
    params.initialSl,
    params.tp1 ?? null,
    params.tp2 ?? null,
    params.volume,
    now,
    now
  );
}

/**
 * Dynamic Break-Even (+1.0R → BE +0.10R) & Trailing Stop (+1.5R → +0.50R, +2.0R → +1.00R)
 * Mirrors TRAXO Paper Broker v2 trade management on real cTrader positions.
 */
export async function evaluateLiveManagedPositionsForSymbol(
  symbol: string,
  liveMidPrice: number
): Promise<void> {
  if (!Number.isFinite(liveMidPrice) || liveMidPrice <= 0) return;
  ensureLiveManagerTables();
  const db = getDb();
  const symUpper = String(symbol || '').trim().toUpperCase();
  const rows = db
    .prepare(`SELECT * FROM broker_live_managed_positions WHERE symbol = ? AND status = 'OPEN'`)
    .all(symUpper);
  if (!rows.length) return;

  const digits = getInstrumentSpec(symUpper).digits;

  for (const r of rows as any[]) {
    const id = String(r.id);
    if (inFlightAmends.has(id)) continue;

    const action: 'BUY' | 'SELL' = r.action === 'SELL' ? 'SELL' : 'BUY';
    const entry = Number(r.entry_price);
    const initSl = Number(r.initial_sl);
    const currSl = Number(r.current_sl);
    const tp1 = r.tp1 != null ? Number(r.tp1) : null;
    const tp2 = r.tp2 != null ? Number(r.tp2) : null;
    const riskDist = Math.abs(entry - initSl);
    if (riskDist <= 0) continue;

    // Auto-close tracking if price crossed SL or TP2
    const hitSl = action === 'BUY' ? liveMidPrice <= currSl : liveMidPrice >= currSl;
    const finalTp = tp2 || tp1;
    const hitTp = finalTp != null && (action === 'BUY' ? liveMidPrice >= finalTp : liveMidPrice <= finalTp);
    if (hitSl || hitTp) {
      db.prepare(`UPDATE broker_live_managed_positions SET status = 'CLOSED', updated_at = ? WHERE id = ?`).run(
        Date.now(),
        id
      );
      continue;
    }

    const rProgress =
      action === 'BUY' ? (liveMidPrice - entry) / riskDist : (entry - liveMidPrice) / riskDist;
    const currentStep = Number(r.trail_step || 0);

    let targetStep = currentStep;
    let lockR = 0;
    if (rProgress >= 2.0 && currentStep < 3) {
      targetStep = 3;
      lockR = 1.0;
    } else if (rProgress >= 1.5 && currentStep < 2) {
      targetStep = 2;
      lockR = 0.5;
    } else if (rProgress >= 1.0 && currentStep < 1) {
      targetStep = 1;
      lockR = 0.1; // Break-Even + 0.10R commission lock
    }

    if (targetStep === currentStep) continue;

    const nextSl = roundToDigits(
      action === 'BUY' ? entry + riskDist * lockR : entry - riskDist * lockR,
      digits
    );
    const improvesSl = action === 'BUY' ? nextSl > currSl : nextSl < currSl;
    if (!improvesSl) continue;

    inFlightAmends.add(id);
    const started = Date.now();
    try {
      const oauthRec = await getUserOAuthRecord(String(r.uid), String(r.provider) as OAuthBrokerProvider);
      if (!oauthRec || !oauthRec.enabled) continue;

      if (oauthRec.provider === 'ctrader') {
        const res = await amendCTraderPositionSlTp(
          oauthRec,
          String(r.broker_position_id),
          nextSl,
          tp2 || tp1
        );
        recordOAuthExecutionLog({
          uid: String(r.uid),
          provider: 'ctrader',
          eventType: targetStep === 1 ? 'BE_MOVE' : 'TRAIL_MOVE',
          symbol: symUpper,
          action,
          volume: Number(r.volume || 0.01),
          price: liveMidPrice,
          sl: nextSl,
          tp: tp2 || tp1,
          brokerOrderId: null,
          brokerPositionId: String(r.broker_position_id),
          ok: res.ok,
          latencyMs: Date.now() - started,
          error: res.error,
        });
        if (res.ok) {
          db.prepare(
            `UPDATE broker_live_managed_positions SET current_sl = ?, be_moved = 1, trail_step = ?, updated_at = ? WHERE id = ?`
          ).run(nextSl, targetStep, Date.now(), id);
        }
      }
    } finally {
      inFlightAmends.delete(id);
    }
  }
}
