export type BrokerVenueId = 'paper' | 'webhook' | 'ctrader' | 'tradovate';
export type OAuthBrokerProvider = 'ctrader' | 'tradovate';
export type BrokerEnvironment = 'demo' | 'live';
export type WebhookPreset = 'generic' | 'traderspost' | 'pickmytrade' | 'pineconnector';
export type WebhookTriggerMode = 'auto' | 'manual' | 'both';

export interface UserOAuthBrokerRecord {
  uid: string;
  provider: OAuthBrokerProvider;
  environment: BrokerEnvironment;
  enabled: boolean;
  status: 'connected' | 'expired' | 'error';
  accountId: string | null;
  accountLabel: string | null;
  accessTokenEncrypted: string;
  refreshTokenEncrypted: string;
  tokenExpiresAt: number | null;
  lastError: string | null;
  updatedAt: number;
}

export interface PublicOAuthBrokerSummary {
  provider: OAuthBrokerProvider;
  name: string;
  markets: string;
  supportedBrokers: string;
  serverConfigured: boolean;
  redirectUri: string;
  requiredEnvVars: string[];
  connected: boolean;
  enabled: boolean;
  environment: BrokerEnvironment;
  status: 'disconnected' | 'connected' | 'expired' | 'error';
  accountId: string | null;
  accountLabel: string | null;
  tokenExpiresAt: number | null;
  lastError: string | null;
  updatedAt: number | null;
}

export interface UserWebhookConfigRecord {
  uid: string;
  enabled: boolean;
  url: string;
  preset: WebhookPreset;
  triggerMode: WebhookTriggerMode;
  secretEncrypted: string;
  updatedAt: number;
}

export interface PublicWebhookConfig {
  enabled: boolean;
  url: string;
  preset: WebhookPreset;
  triggerMode: WebhookTriggerMode;
  hasSecret: boolean;
  secretHint: string | null;
  updatedAt: number | null;
}

export interface WebhookDeliveryLogRecord {
  id: string;
  uid: string;
  url: string;
  preset: WebhookPreset;
  symbol: string;
  action: string;
  triggerSource: 'auto' | 'manual' | 'test';
  ok: boolean;
  httpStatus: number | null;
  latencyMs: number;
  responsePreview: string | null;
  error: string | null;
  createdAt: number;
}

export interface ExternalTradeDispatchPayload {
  tradeId?: string;
  signalId?: string;
  symbol: string;
  action: 'BUY' | 'SELL';
  entryType: 'MARKET' | 'LIMIT' | 'STOP';
  price: number;
  sl?: number;
  tp1?: number;
  tp2?: number;
  volume: number;
  riskAmountUsd?: number;
  timeframe?: string;
  strategyId?: string;
  strategyLabel?: string;
  confidence?: number;
  rr?: number;
  triggerSource: 'auto' | 'manual' | 'test';
}
