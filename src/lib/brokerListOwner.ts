export interface BrokerListOwner {
  uid?: string;
  mode?: string;
  accountId?: string;
  accountNumber?: string;
  brokerEnvironment?: string;
  environment?: string;
  bridgePlatform?: string;
  brokerName?: string;
}

// Account, position and order responses arrive independently. Never relabel a
// ticket from an older response with a new account, even if the numbers match.
export function ownsBrokerList(
  uid: string | null,
  account: BrokerListOwner | null,
  owner?: BrokerListOwner
): boolean {
  if (!uid || !owner || !account || owner.uid !== uid || owner.mode !== account.mode) return false;
  if (account.uid && account.uid !== uid) return false;
  if (account.mode === 'paper') return true;
  const environment = account.brokerEnvironment || account.environment;
  if (!owner.accountId || owner.accountId !== (account.accountId || account.accountNumber) ||
      (environment !== 'live' && environment !== 'demo') || environment !== owner.brokerEnvironment) return false;
  if (account.mode === 'ctrader') return true;
  return account.mode === 'bridge' && !!owner.bridgePlatform && !!owner.brokerName &&
    owner.bridgePlatform === account.bridgePlatform && owner.brokerName === account.brokerName;
}
