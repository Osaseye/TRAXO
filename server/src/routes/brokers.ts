import express from 'express';
import { requireAuthenticatedUid } from '../modules/auth/requestAuth';
import {
  deleteUserWebhookConfig,
  getUserBrokerOverview,
  saveUserWebhookConfig,
  sendTestWebhookForUser,
} from '../modules/brokers/brokerRouter';
import {
  completeOAuthBrokerCallback,
  disconnectOAuthBroker,
  getUserOAuthRecord,
  isValidOAuthProvider,
  selectOAuthBrokerAccount,
  startOAuthBrokerFlow,
  toggleOAuthBrokerEnabled,
} from '../modules/brokers/oauthBrokerService';
import { discoverCTraderAccounts } from '../modules/brokers/adapters/ctraderAdapter';

const router = express.Router();

router.get('/connections', async (req: any, res: any) => {
  try {
    const uid = await requireAuthenticatedUid(req, res);
    if (!uid) return;
    const overview = await getUserBrokerOverview(uid);
    res.json({ ok: true, ...overview });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err?.message || 'Failed to load broker connections' });
  }
});

router.post('/webhook', async (req: any, res: any) => {
  try {
    const uid = await requireAuthenticatedUid(req, res);
    if (!uid) return;
    const { enabled, url, preset, triggerMode, secret, clearSecret } = req.body || {};
    const webhook = await saveUserWebhookConfig(uid, {
      enabled,
      url,
      preset,
      triggerMode,
      secret,
      clearSecret,
    });
    res.json({ ok: true, webhook });
  } catch (err: any) {
    res.status(400).json({ ok: false, error: err?.message || 'Failed to save webhook settings' });
  }
});

router.post('/webhook/test', async (req: any, res: any) => {
  try {
    const uid = await requireAuthenticatedUid(req, res);
    if (!uid) return;
    const delivery = await sendTestWebhookForUser(uid);
    res.json({ ok: delivery.ok, delivery });
  } catch (err: any) {
    res.status(400).json({ ok: false, error: err?.message || 'Failed to send test webhook' });
  }
});

router.delete('/webhook', async (req: any, res: any) => {
  try {
    const uid = await requireAuthenticatedUid(req, res);
    if (!uid) return;
    await deleteUserWebhookConfig(uid);
    res.json({ ok: true });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err?.message || 'Failed to remove webhook' });
  }
});

// Phase 2: One-Click OAuth Broker Routes (cTrader Open API & Tradovate)
router.post('/oauth/:provider/start', async (req: any, res: any) => {
  try {
    const uid = await requireAuthenticatedUid(req, res);
    if (!uid) return;
    const provider = String(req.params?.provider || '').toLowerCase();
    if (!isValidOAuthProvider(provider)) {
      res.status(400).json({ ok: false, error: `Unsupported OAuth broker provider: ${provider}` });
      return;
    }
    const environment = req.body?.environment === 'live' ? 'live' : 'demo';
    const returnTo = typeof req.body?.returnTo === 'string' ? req.body.returnTo : undefined;
    const result = startOAuthBrokerFlow({ uid, provider, environment, returnTo });
    if (!result.ok) {
      res.status(result.needsConfig ? 200 : 400).json(result);
      return;
    }
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err?.message || 'Failed to start broker OAuth flow' });
  }
});

router.get('/oauth/:provider/callback', async (req: any, res: any) => {
  const provider = String(req.params?.provider || '').toLowerCase();
  if (!isValidOAuthProvider(provider)) {
    res.status(400).send('Unsupported broker provider.');
    return;
  }
  const code = String(req.query?.code || '').trim();
  const state = String(req.query?.state || '').trim();
  const oauthError = String(req.query?.error_description || req.query?.error || '').trim();

  if (oauthError) {
    const fallback = (process.env.FRONTEND_URL || 'https://traxo-ng.vercel.app').replace(/\/+$/, '');
    res.redirect(`${fallback}/settings?broker_error=${encodeURIComponent(oauthError)}`);
    return;
  }
  if (!code || !state) {
    const fallback = (process.env.FRONTEND_URL || 'https://traxo-ng.vercel.app').replace(/\/+$/, '');
    res.redirect(
      `${fallback}/settings?broker_error=${encodeURIComponent('Missing OAuth authorization code or state.')}`
    );
    return;
  }

  const result = await completeOAuthBrokerCallback({ provider, code, state });
  res.redirect(result.redirectUrl);
});

router.post('/oauth/:provider/toggle', async (req: any, res: any) => {
  try {
    const uid = await requireAuthenticatedUid(req, res);
    if (!uid) return;
    const provider = String(req.params?.provider || '').toLowerCase();
    if (!isValidOAuthProvider(provider)) {
      res.status(400).json({ ok: false, error: `Unsupported OAuth broker provider: ${provider}` });
      return;
    }
    const connection = await toggleOAuthBrokerEnabled(uid, provider, Boolean(req.body?.enabled));
    res.json({ ok: true, connection });
  } catch (err: any) {
    res.status(400).json({ ok: false, error: err?.message || 'Failed to update broker connection' });
  }
});

router.post('/oauth/ctrader/discover-accounts', async (req: any, res: any) => {
  try {
    const uid = await requireAuthenticatedUid(req, res);
    if (!uid) return;
    const rec = await getUserOAuthRecord(uid, 'ctrader');
    if (!rec || !rec.accessTokenEncrypted) {
      res.status(400).json({ ok: false, error: 'Connect cTrader via OAuth first.' });
      return;
    }
    const accounts = await discoverCTraderAccounts(rec);
    res.json({ ok: true, accounts });
  } catch (err: any) {
    res.status(400).json({ ok: false, error: err?.message || 'Failed to discover cTrader accounts' });
  }
});

router.post('/oauth/:provider/select-account', async (req: any, res: any) => {
  try {
    const uid = await requireAuthenticatedUid(req, res);
    if (!uid) return;
    const provider = String(req.params?.provider || '').toLowerCase();
    if (!isValidOAuthProvider(provider)) {
      res.status(400).json({ ok: false, error: `Unsupported provider: ${provider}` });
      return;
    }
    const connection = await selectOAuthBrokerAccount(
      uid,
      provider,
      String(req.body?.accountId || ''),
      typeof req.body?.accountLabel === 'string' ? req.body.accountLabel : undefined
    );
    res.json({ ok: true, connection });
  } catch (err: any) {
    res.status(400).json({ ok: false, error: err?.message || 'Failed to select broker account' });
  }
});

router.delete('/oauth/:provider', async (req: any, res: any) => {
  try {
    const uid = await requireAuthenticatedUid(req, res);
    if (!uid) return;
    const provider = String(req.params?.provider || '').toLowerCase();
    if (!isValidOAuthProvider(provider)) {
      res.status(400).json({ ok: false, error: `Unsupported OAuth broker provider: ${provider}` });
      return;
    }
    await disconnectOAuthBroker(uid, provider);
    res.json({ ok: true });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err?.message || 'Failed to disconnect broker' });
  }
});

export default router;
