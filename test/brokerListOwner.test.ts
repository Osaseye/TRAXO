import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ownsBrokerList } from '../src/lib/brokerListOwner.ts';

const demo = { uid: 'u', mode: 'ctrader', accountId: '123', brokerEnvironment: 'demo' };
const mt5 = { ...demo, mode: 'bridge', bridgePlatform: 'mt5_ea', brokerName: 'A' };

test('tickets cannot follow a dashboard account refresh or user change', () => {
  assert.ok(ownsBrokerList('u', demo, demo));
  for (const change of [{ accountId: '999' }, { brokerEnvironment: 'live' }, { uid: 'v' }, { mode: 'paper' }]) {
    assert.equal(ownsBrokerList('u', { ...demo, ...change }, demo), false);
  }
  assert.equal(ownsBrokerList('u', demo, undefined), false);
  assert.equal(ownsBrokerList('v', demo, demo), false);
  assert.ok(ownsBrokerList('u', { mode: 'paper' }, { uid: 'u', mode: 'paper' }));
});

test('same-login bridge tickets stay with the issuing broker and platform', () => {
  assert.ok(ownsBrokerList('u', mt5, mt5));
  assert.equal(ownsBrokerList('u', mt5, { ...mt5, brokerName: 'B' }), false);
  assert.equal(ownsBrokerList('u', mt5, { ...mt5, bridgePlatform: 'ctrader_cbot' }), false);
  assert.equal(ownsBrokerList('u', mt5, demo), false);
});
