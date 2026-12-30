using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Net.Http;
using System.Text;
using System.Text.Json;
using cAlgo.API;
using cAlgo.API.Internals;

namespace cAlgo.Robots
{
    /// <summary>
    /// TRAXO Native cTrader Cloud & Desktop Execution Bridge
    /// - Zero strategy IP inside: polls your personal TRAXO Bridge Key for approved signals.
    /// - Executes natively inside cTrader (immune to external Open API CHANNEL_IS_BLOCKED).
    /// - Syncs live balance, equity, margin & open positions back to TRAXO Dashboard & Telegram.
    /// - Runs native tick-level Dynamic TP1 -> Break-Even -> TP2 trailing protection.
    /// </summary>
    [Robot(TimeZone = TimeZones.UTC, AccessRights = AccessRights.FullAccess)]
    public class TRAXO_Bridge : Robot
    {
        [Parameter("TRAXO Bridge Key", DefaultValue = "")]
        public string BridgeKey { get; set; }

        [Parameter("TRAXO Server URL", DefaultValue = "https://traxo-backend-oemf.onrender.com")]
        public string ServerUrl { get; set; }

        [Parameter("Poll Interval (sec)", DefaultValue = 2, MinValue = 1, MaxValue = 15)]
        public int PollIntervalSeconds { get; set; }

        [Parameter("Account Sync (sec)", DefaultValue = 10, MinValue = 5, MaxValue = 60)]
        public int SyncIntervalSeconds { get; set; }

        [Parameter("Enable Native TP1/BE/TP2 Trail", DefaultValue = true)]
        public bool EnableDynamicBeTrail { get; set; }

        [Parameter("Symbol Prefix (optional)", DefaultValue = "")]
        public string SymbolPrefix { get; set; }

        [Parameter("Symbol Suffix (optional)", DefaultValue = "")]
        public string SymbolSuffix { get; set; }

        [Parameter("Pending Limit Expiry (hours)", DefaultValue = 4, MinValue = 1, MaxValue = 24)]
        public int PendingLimitExpiryHours { get; set; }

        private HttpClient _http;
        private int _tickCounter;
        private bool _pollBusy;
        private bool _syncBusy;

        private class ManagedPosState
        {
            public long PositionId;
            public string SymbolName;
            public TradeType Side;
            public double EntryPrice;
            public double InitialSl;
            public double? Tp2;
            public bool BeMoved;
            public int TrailStep;
        }

        private readonly Dictionary<long, ManagedPosState> _managed = new Dictionary<long, ManagedPosState>();
        private readonly HashSet<string> _executedOpenCmdIds = new HashSet<string>(StringComparer.Ordinal);
        private string _executedCmdStorePath;

        private void LoadExecutedCommandIds()
        {
            try
            {
                string dir = Path.Combine(
                    Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                    "TRAXO_Bridge"
                );
                Directory.CreateDirectory(dir);
                _executedCmdStorePath = Path.Combine(dir, "executed_open_cmds_" + Account.Number + ".txt");
                if (File.Exists(_executedCmdStorePath))
                {
                    foreach (var line in File.ReadAllLines(_executedCmdStorePath))
                    {
                        var trimmed = (line ?? "").Trim();
                        if (!string.IsNullOrEmpty(trimmed)) _executedOpenCmdIds.Add(trimmed);
                    }
                }
            }
            catch (Exception ex)
            {
                Print("[TRAXO Bridge] Executed command store init warning: {0}", ex.Message);
            }
        }

        private bool HasExecutedOpenCommand(string cmdId, out string existingOrdId, out string existingPosId, out double? existingPrice)
        {
            existingOrdId = null;
            existingPosId = null;
            existingPrice = null;
            if (string.IsNullOrWhiteSpace(cmdId)) return false;

            var existingPos = Positions.FirstOrDefault(p =>
                (!string.IsNullOrEmpty(p.Comment) && p.Comment.IndexOf(cmdId, StringComparison.Ordinal) >= 0) ||
                (!string.IsNullOrEmpty(p.Label) && p.Label.IndexOf(cmdId, StringComparison.Ordinal) >= 0));
            if (existingPos != null)
            {
                existingPosId = existingPos.Id.ToString();
                existingPrice = existingPos.EntryPrice;
                return true;
            }

            var existingOrd = PendingOrders.FirstOrDefault(o =>
                (!string.IsNullOrEmpty(o.Comment) && o.Comment.IndexOf(cmdId, StringComparison.Ordinal) >= 0) ||
                (!string.IsNullOrEmpty(o.Label) && o.Label.IndexOf(cmdId, StringComparison.Ordinal) >= 0));
            if (existingOrd != null)
            {
                existingOrdId = existingOrd.Id.ToString();
                existingPrice = existingOrd.TargetPrice;
                return true;
            }

            return _executedOpenCmdIds.Contains(cmdId);
        }

        private void PersistExecutedOpenCommand(string cmdId)
        {
            if (string.IsNullOrWhiteSpace(cmdId)) return;
            _executedOpenCmdIds.Add(cmdId);
            try
            {
                if (!string.IsNullOrEmpty(_executedCmdStorePath))
                {
                    File.AppendAllText(_executedCmdStorePath, cmdId + Environment.NewLine, Encoding.UTF8);
                }
            }
            catch (Exception ex)
            {
                Print("[TRAXO Bridge] Persist commandId warning: {0}", ex.Message);
            }
        }

        protected override void OnStart()
        {
            if (string.IsNullOrWhiteSpace(BridgeKey) || !BridgeKey.Trim().StartsWith("traxo_br_"))
            {
                Print("[TRAXO Bridge] ERROR: Paste your valid TRAXO Bridge Key (traxo_br_...) in cBot parameters.");
                Stop();
                return;
            }

            LoadExecutedCommandIds();

            _http = new HttpClient { Timeout = TimeSpan.FromSeconds(10) };
            _http.DefaultRequestHeaders.Add("X-TRAXO-Bridge-Key", BridgeKey.Trim());

            Print("[TRAXO Bridge] Started on {0} #{1} ({2}) | Bal: {3} {4}",
                Account.BrokerName, Account.Number, Account.IsLive ? "LIVE" : "DEMO",
                Account.Balance.ToString("F2", CultureInfo.InvariantCulture), Account.Asset.Name);

            SyncAccountToTraxo();
            Positions.Closed += OnPositionClosed;
            Timer.Start(1);
        }

        private void OnPositionClosed(PositionClosedEventArgs args)
        {
            var pos = args.Position;
            if (pos == null) return;
            try
            {
                var tradePayload = new
                {
                    id = pos.Id.ToString(),
                    symbol = pos.SymbolName,
                    direction = pos.TradeType == TradeType.Buy ? "BUY" : "SELL",
                    volume = pos.Quantity,
                    entryPrice = pos.EntryPrice,
                    exitPrice = args.Position.EntryPrice, // Updated below if historical trade exists
                    sl = pos.StopLoss,
                    tp = pos.TakeProfit,
                    pnlUsd = Math.Round(pos.NetProfit, 2),
                    openedAt = pos.EntryTime.ToString("o"),
                    closedAt = Server.Time.ToString("o"),
                    comment = pos.Comment ?? ""
                };

                var hist = History.FindLast(pos.Label, pos.SymbolName);
                object finalTrade = hist != null && hist.PositionId == pos.Id
                    ? new
                    {
                        id = pos.Id.ToString(),
                        symbol = pos.SymbolName,
                        direction = pos.TradeType == TradeType.Buy ? "BUY" : "SELL",
                        volume = pos.Quantity,
                        entryPrice = hist.EntryPrice,
                        exitPrice = hist.ClosingPrice,
                        sl = pos.StopLoss,
                        tp = pos.TakeProfit,
                        pnlUsd = Math.Round(hist.NetProfit, 2),
                        openedAt = hist.EntryTime.ToString("o"),
                        closedAt = hist.ClosingTime.ToString("o"),
                        comment = pos.Comment ?? ""
                    }
                    : (object)tradePayload;

                string json = JsonSerializer.Serialize(new { trades = new[] { finalTrade } });
                string url = ServerUrl.TrimEnd('/') + "/api/bridge/closed";
                var content = new StringContent(json, Encoding.UTF8, "application/json");
                _http.PostAsync(url, content).GetAwaiter().GetResult();
                Print("[TRAXO Bridge] Synced closed trade #{0} {1} ({2:F2} USD)", pos.Id, pos.SymbolName, pos.NetProfit);
            }
            catch (Exception ex)
            {
                Print("[TRAXO Bridge] Closed sync warning: {0}", ex.Message);
            }
        }

        protected override void OnTimer()
        {
            _tickCounter++;
            if (_tickCounter % Math.Max(1, PollIntervalSeconds) == 0 && !_pollBusy)
            {
                PollTraxoCommands();
            }
            if (_tickCounter % Math.Max(5, SyncIntervalSeconds) == 0 && !_syncBusy)
            {
                SyncAccountToTraxo();
            }
        }

        protected override void OnTick()
        {
            if (!EnableDynamicBeTrail || _managed.Count == 0) return;

            var toRemove = new List<long>();
            foreach (var kvp in _managed)
            {
                var pos = Positions.FirstOrDefault(p => p.Id == kvp.Key);
                if (pos == null)
                {
                    toRemove.Add(kvp.Key);
                    continue;
                }

                var st = kvp.Value;
                var sym = Symbols.GetSymbol(st.SymbolName);
                if (sym == null) continue;

                double riskDist = Math.Abs(st.EntryPrice - st.InitialSl);
                if (riskDist <= 0) continue;

                double curPrice = st.Side == TradeType.Buy ? sym.Bid : sym.Ask;
                double profitDist = st.Side == TradeType.Buy ? (curPrice - st.EntryPrice) : (st.EntryPrice - curPrice);
                double currentR = profitDist / riskDist;

                // +1.0R -> Move SL to Break-Even (+0.10R) and extend TP to TP2
                if (!st.BeMoved && currentR >= 1.0)
                {
                    double beSl = st.Side == TradeType.Buy
                        ? Math.Round(st.EntryPrice + riskDist * 0.10, sym.Digits)
                        : Math.Round(st.EntryPrice - riskDist * 0.10, sym.Digits);
                    double? nextTp = st.Tp2.HasValue ? Math.Round(st.Tp2.Value, sym.Digits) : pos.TakeProfit;

                    var res = ModifyPosition(pos, beSl, nextTp, ProtectionType.Absolute);
                    if (res.IsSuccessful)
                    {
                        st.BeMoved = true;
                        st.TrailStep = 1;
                        Print("[TRAXO Bridge] +1.0R BE+TP2 locked on {0} #{1} -> SL={2}, TP={3}",
                            st.SymbolName, pos.Id, beSl, nextTp);
                    }
                }
                // +1.5R -> Trail SL to +0.50R
                else if (st.TrailStep < 2 && currentR >= 1.5)
                {
                    double trailSl = st.Side == TradeType.Buy
                        ? Math.Round(st.EntryPrice + riskDist * 0.50, sym.Digits)
                        : Math.Round(st.EntryPrice - riskDist * 0.50, sym.Digits);
                    var res = ModifyPosition(pos, trailSl, pos.TakeProfit, ProtectionType.Absolute);
                    if (res.IsSuccessful)
                    {
                        st.TrailStep = 2;
                        Print("[TRAXO Bridge] +1.5R Trail locked on {0} #{1} -> SL={2}", st.SymbolName, pos.Id, trailSl);
                    }
                }
                // +2.0R -> Trail SL to +1.00R
                else if (st.TrailStep < 3 && currentR >= 2.0)
                {
                    double trailSl = st.Side == TradeType.Buy
                        ? Math.Round(st.EntryPrice + riskDist * 1.00, sym.Digits)
                        : Math.Round(st.EntryPrice - riskDist * 1.00, sym.Digits);
                    var res = ModifyPosition(pos, trailSl, pos.TakeProfit, ProtectionType.Absolute);
                    if (res.IsSuccessful)
                    {
                        st.TrailStep = 3;
                        Print("[TRAXO Bridge] +2.0R Trail locked on {0} #{1} -> SL={2}", st.SymbolName, pos.Id, trailSl);
                    }
                }
            }

            foreach (var id in toRemove) _managed.Remove(id);
        }

        private Symbol ResolveBrokerSymbol(string canonical)
        {
            string clean = (canonical ?? "").Replace("/", "").Trim().ToUpperInvariant();
            var candidates = new List<string>
            {
                SymbolPrefix + clean + SymbolSuffix,
                clean
            };
            if (clean == "XAUUSD")
            {
                candidates.Add(SymbolPrefix + "GOLD" + SymbolSuffix);
                candidates.Add("GOLD");
                candidates.Add("XAUUSDm");
                candidates.Add("XAUUSD.p");
            }

            foreach (var c in candidates)
            {
                if (string.IsNullOrWhiteSpace(c)) continue;
                var s = Symbols.GetSymbol(c);
                if (s != null) return s;
            }
            return null;
        }

        private void PollTraxoCommands()
        {
            _pollBusy = true;
            try
            {
                string acctLogin = Uri.EscapeDataString(Account.Number.ToString());
                string envStr = Account.IsLive ? "live" : "demo";
                string url = ServerUrl.TrimEnd('/') + "/api/bridge/poll?accountLogin=" + acctLogin + "&environment=" + envStr
                    + "&platform=ctrader_cbot&brokerName=" + Uri.EscapeDataString(Account.BrokerName.Trim());
                var resp = _http.GetAsync(url).GetAwaiter().GetResult();
                if (!resp.IsSuccessStatusCode) return;

                string body = resp.Content.ReadAsStringAsync().GetAwaiter().GetResult();
                using (var doc = JsonDocument.Parse(body))
                {
                    if (!doc.RootElement.TryGetProperty("commands", out var cmds) || cmds.ValueKind != JsonValueKind.Array)
                        return;

                    foreach (var cmd in cmds.EnumerateArray())
                    {
                        ExecuteQueuedCommand(cmd);
                    }
                }
            }
            catch (Exception ex)
            {
                Print("[TRAXO Bridge] Poll warning: {0}", ex.Message);
            }
            finally
            {
                _pollBusy = false;
            }
        }

        private void ExecuteQueuedCommand(JsonElement cmd)
        {
            string cmdId = cmd.TryGetProperty("id", out var idEl) ? idEl.GetString() : "";
            string type = cmd.TryGetProperty("type", out var tEl) ? tEl.GetString() : "OPEN_ORDER";

            // Account Isolation Guard: verify targetAccountLogin and targetEnvironment before executing any command
            string targetLogin = cmd.TryGetProperty("targetAccountLogin", out var tlEl) && tlEl.ValueKind == JsonValueKind.String
                ? (tlEl.GetString() ?? "").Trim()
                : "";
            string targetEnv = cmd.TryGetProperty("targetEnvironment", out var teEl) && teEl.ValueKind == JsonValueKind.String
                ? (teEl.GetString() ?? "").Trim().ToLowerInvariant()
                : "";
            string currentLogin = Account.Number.ToString();
            string currentEnv = Account.IsLive ? "live" : "demo";

            if (!cmd.TryGetProperty("targetPlatform", out var platform) || platform.GetString() != "ctrader_cbot" ||
                !cmd.TryGetProperty("targetBrokerName", out var broker) || broker.GetString() != Account.BrokerName.Trim() ||
                string.IsNullOrEmpty(targetLogin) ||
                string.IsNullOrEmpty(targetEnv) ||
                !string.Equals(targetLogin, currentLogin, StringComparison.Ordinal) ||
                !string.Equals(targetEnv, currentEnv, StringComparison.OrdinalIgnoreCase))
            {
                string mismatchErr = (string.IsNullOrEmpty(targetLogin) || string.IsNullOrEmpty(targetEnv))
                    ? string.Format(
                        CultureInfo.InvariantCulture,
                        "Account/environment mismatch: missing target binding (target={0}/{1}, terminal={2}/{3})",
                        targetLogin, targetEnv, currentLogin, currentEnv
                    )
                    : string.Format(
                        CultureInfo.InvariantCulture,
                        "Account/environment mismatch (target={0}/{1}, terminal={2}/{3})",
                        targetLogin, targetEnv, currentLogin, currentEnv
                    );
                Print("[TRAXO Bridge] REJECTED command {0}: {1}", cmdId, mismatchErr);
                SendAck(cmdId, false, null, null, null, mismatchErr);
                return;
            }

            if (type == "CLOSE_POSITION")
            {
                string posIdStr = cmd.TryGetProperty("brokerPositionId", out var bpEl) ? bpEl.GetString() : "";
                if (long.TryParse(posIdStr, out long targetId))
                {
                    var pos = Positions.FirstOrDefault(p => p.Id == targetId);
                    if (pos != null)
                    {
                        var closeRes = ClosePosition(pos);
                        if (closeRes.IsSuccessful)
                        {
                            _managed.Remove(targetId);
                            Print("[TRAXO Bridge] CLOSED position #{0} ({1})", targetId, pos.SymbolName);
                            SendAck(cmdId, true, null, posIdStr, pos.CurrentPrice, null);
                        }
                        else
                        {
                            string err = closeRes.Error.HasValue ? closeRes.Error.Value.ToString() : "CLOSE_FAILED";
                            Print("[TRAXO Bridge] CLOSE FAILED #{0}: {1}", targetId, err);
                            SendAck(cmdId, false, null, posIdStr, null, err);
                        }
                        SyncAccountToTraxo();
                        return;
                    }
                }
                SendAck(cmdId, false, null, posIdStr, null, "Position not found");
                return;
            }

            if (type == "CANCEL_ORDER")
            {
                string ordIdStr = cmd.TryGetProperty("brokerOrderId", out var boEl) ? boEl.GetString() : "";
                if (long.TryParse(ordIdStr, out long targetOrdId))
                {
                    var ord = PendingOrders.FirstOrDefault(o => o.Id == targetOrdId);
                    if (ord != null)
                    {
                        var cancelRes = CancelPendingOrder(ord);
                        SendAck(cmdId, cancelRes.IsSuccessful, ordIdStr, null, null,
                            cancelRes.IsSuccessful ? null : (cancelRes.Error.HasValue ? cancelRes.Error.Value.ToString() : "CANCEL_FAILED"));
                        SyncAccountToTraxo();
                        return;
                    }
                }
                SendAck(cmdId, false, ordIdStr, null, null, "Order not found");
                return;
            }

            if (type != "OPEN_ORDER") return;

            // F09 Idempotency Guard: never place duplicate OPEN orders on retries or restarts.
            if (!string.IsNullOrWhiteSpace(cmdId) &&
                HasExecutedOpenCommand(cmdId, out string dupOrdId, out string dupPosId, out double? dupPrice))
            {
                Print("[TRAXO Bridge] Skipping duplicate OPEN_ORDER commandId={0} (already executed); re-ACKing.", cmdId);
                SendAck(cmdId, true, dupOrdId, dupPosId, dupPrice, null);
                return;
            }

            string rawSym = cmd.TryGetProperty("symbol", out var sEl) ? sEl.GetString() : "";
            string action = cmd.TryGetProperty("action", out var aEl) ? aEl.GetString() : "BUY";
            string entryType = cmd.TryGetProperty("entryType", out var eEl) ? eEl.GetString() : "MARKET";
            double lots = cmd.TryGetProperty("volume", out var vEl) && vEl.ValueKind == JsonValueKind.Number ? vEl.GetDouble() : 0.01;
            double? price = cmd.TryGetProperty("price", out var pEl) && pEl.ValueKind == JsonValueKind.Number ? pEl.GetDouble() : (double?)null;
            double? sl = cmd.TryGetProperty("sl", out var slEl) && slEl.ValueKind == JsonValueKind.Number ? slEl.GetDouble() : (double?)null;
            double? tp1 = cmd.TryGetProperty("tp1", out var tp1El) && tp1El.ValueKind == JsonValueKind.Number ? tp1El.GetDouble() : (double?)null;
            double? tp2 = cmd.TryGetProperty("tp2", out var tp2El) && tp2El.ValueKind == JsonValueKind.Number ? tp2El.GetDouble() : (double?)null;
            string stratId = cmd.TryGetProperty("strategyId", out var stEl) ? stEl.GetString() : "auto";

            var sym = ResolveBrokerSymbol(rawSym);
            if (sym == null)
            {
                SendAck(cmdId, false, null, null, null, "Symbol not found on broker: " + rawSym);
                return;
            }

            TradeType side = string.Equals(action, "SELL", StringComparison.OrdinalIgnoreCase) ? TradeType.Sell : TradeType.Buy;
            double volUnits = sym.NormalizeVolumeInUnits(sym.QuantityToVolumeInUnits(lots), RoundingMode.ToNearest);
            if (volUnits < sym.VolumeInUnitsMin) volUnits = sym.VolumeInUnitsMin;

            string comment = !string.IsNullOrWhiteSpace(cmdId)
                ? ("TRAXO:" + cmdId)
                : ("TRAXO:" + (stratId ?? "auto"));
            if (comment.Length > 30) comment = comment.Substring(0, 30);

            TradeResult res;
            double liveRef = side == TradeType.Buy ? sym.Ask : sym.Bid;

            // Strict SL-side safety check: NEVER execute an order if live market price has already breached Stop Loss!
            if (sl.HasValue)
            {
                bool slBreached = (side == TradeType.Buy && liveRef <= sl.Value) ||
                                  (side == TradeType.Sell && liveRef >= sl.Value);
                if (slBreached)
                {
                    string reason = string.Format(CultureInfo.InvariantCulture,
                        "SL already breached (side={0}, live={1}, sl={2})", side, liveRef, sl.Value);
                    Print("[TRAXO Bridge] REJECTED {0} {1}: {2}", action, sym.Name, reason);
                    SendAck(cmdId, false, null, null, liveRef, reason);
                    return;
                }
            }

            if (string.Equals(entryType, "LIMIT", StringComparison.OrdinalIgnoreCase) && price.HasValue)
            {
                double limitP = Math.Round(price.Value, sym.Digits);
                bool limitOnValidSide = (side == TradeType.Buy && limitP < sym.Ask) ||
                                        (side == TradeType.Sell && limitP > sym.Bid);
                if (limitOnValidSide)
                {
                    double? slPips = sl.HasValue ? Math.Round(Math.Abs(limitP - sl.Value) / sym.PipSize, 1) : (double?)null;
                    double? tpPips = tp1.HasValue ? Math.Round(Math.Abs(tp1.Value - limitP) / sym.PipSize, 1) : (double?)null;
                    DateTime expiryUtc = Server.Time.AddHours(Math.Max(1, PendingLimitExpiryHours));
                    // Persist cmdId BEFORE broker order placement so crashes/restarts cannot duplicate.
                    PersistExecutedOpenCommand(cmdId);
                    res = PlaceLimitOrder(side, sym.Name, volUnits, limitP, "TRAXO", slPips, tpPips, ProtectionType.Relative, expiryUtc, comment);
                }
                else
                {
                    // Only fallback to Market if drift past limit is <= 0.5R and SL is strictly on the valid side
                    double slDist = sl.HasValue ? Math.Abs(limitP - sl.Value) : 0;
                    double drift = Math.Abs(liveRef - limitP);
                    if (slDist > 0 && drift > slDist * 0.5)
                    {
                        string reason = "Stale LIMIT drifted > 0.5R past entry";
                        Print("[TRAXO Bridge] REJECTED {0} {1}: {2}", action, sym.Name, reason);
                        SendAck(cmdId, false, null, null, liveRef, reason);
                        return;
                    }
                    double? mSlPips = sl.HasValue ? Math.Round(Math.Abs(liveRef - sl.Value) / sym.PipSize, 1) : (double?)null;
                    double? mTpPips = (tp1.HasValue && ((side == TradeType.Buy && tp1.Value > liveRef) || (side == TradeType.Sell && tp1.Value < liveRef)))
                        ? Math.Round(Math.Abs(tp1.Value - liveRef) / sym.PipSize, 1)
                        : (double?)null;
                    PersistExecutedOpenCommand(cmdId);
                    res = ExecuteMarketOrder(side, sym.Name, volUnits, "TRAXO", mSlPips, mTpPips, comment);
                }
            }
            else
            {
                double? slPips = sl.HasValue ? Math.Round(Math.Abs(liveRef - sl.Value) / sym.PipSize, 1) : (double?)null;
                double? tpPips = (tp1.HasValue && ((side == TradeType.Buy && tp1.Value > liveRef) || (side == TradeType.Sell && tp1.Value < liveRef)))
                    ? Math.Round(Math.Abs(tp1.Value - liveRef) / sym.PipSize, 1)
                    : (double?)null;
                PersistExecutedOpenCommand(cmdId);
                res = ExecuteMarketOrder(side, sym.Name, volUnits, "TRAXO", slPips, tpPips, comment);
            }

            if (res.IsSuccessful)
            {
                long? posId = res.Position != null ? res.Position.Id : (long?)null;
                long? ordId = res.PendingOrder != null ? res.PendingOrder.Id : (long?)null;
                double? execPrice = res.Position != null ? res.Position.EntryPrice : price;

                if (posId.HasValue && sl.HasValue && EnableDynamicBeTrail)
                {
                    _managed[posId.Value] = new ManagedPosState
                    {
                        PositionId = posId.Value,
                        SymbolName = sym.Name,
                        Side = side,
                        EntryPrice = res.Position.EntryPrice,
                        InitialSl = sl.Value,
                        Tp2 = tp2,
                        BeMoved = false,
                        TrailStep = 0
                    };
                }

                Print("[TRAXO Bridge] EXECUTED {0} {1} ({2}L) -> Pos#{3}", action, sym.Name, lots, posId);
                SendAck(cmdId, true, ordId?.ToString(), posId?.ToString(), execPrice, null);
                SyncAccountToTraxo();
            }
            else
            {
                string err = res.Error.HasValue ? res.Error.Value.ToString() : "Broker order rejected";
                Print("[TRAXO Bridge] FAILED {0} {1}: {2}", action, sym.Name, err);
                SendAck(cmdId, false, null, null, null, err);
            }
        }

        private void SendAck(string commandId, bool ok, string orderId, string positionId, double? executedPrice, string error)
        {
            try
            {
                var payload = new
                {
                    commandId,
                    ok,
                    brokerOrderId = orderId,
                    brokerPositionId = positionId,
                    executedPrice,
                    error
                };
                string json = JsonSerializer.Serialize(payload);
                string url = ServerUrl.TrimEnd('/') + "/api/bridge/ack";
                var content = new StringContent(json, Encoding.UTF8, "application/json");
                _http.PostAsync(url, content).GetAwaiter().GetResult();
            }
            catch (Exception ex)
            {
                Print("[TRAXO Bridge] Ack warning: {0}", ex.Message);
            }
        }

        private readonly Dictionary<string, Ticks> quoteFeeds = new Dictionary<string, Ticks>();

        private void AddQuote(Dictionary<string, object> quotes, string key, Symbol symbol)
        {
            if (symbol == null || quotes.ContainsKey(key)) return;
            if (!quoteFeeds.TryGetValue(symbol.Name, out var ticks))
            {
                ticks = MarketData.GetTicks(symbol.Name);
                quoteFeeds[symbol.Name] = ticks;
            }
            if (ticks.Count == 0) return;
            var tick = ticks.LastTick;
            if (tick.Bid <= 0 || tick.Ask < tick.Bid) return;
            var utc = DateTime.SpecifyKind(tick.Time, DateTimeKind.Utc);
            quotes[key] = new { bid = tick.Bid, ask = tick.Ask, timestampMs = new DateTimeOffset(utc).ToUnixTimeMilliseconds() };
        }

        private void SyncAccountToTraxo()
        {
            _syncBusy = true;
            try
            {
                // Auto-cancel any stale TRAXO pending orders past expiry window (handles legacy GTC orders)
                int expiryHrs = Math.Max(1, PendingLimitExpiryHours);
                foreach (var oldOrd in PendingOrders.ToList())
                {
                    if (oldOrd.Label == "TRAXO" && !oldOrd.ExpirationTime.HasValue)
                    {
                        CancelPendingOrder(oldOrd);
                    }
                }

                var posList = Positions.Select(p => new
                {
                    id = p.Id.ToString(),
                    symbol = p.SymbolName,
                    direction = p.TradeType == TradeType.Buy ? "BUY" : "SELL",
                    volume = p.Quantity,
                    openPrice = p.EntryPrice,
                    sl = p.StopLoss,
                    tp = p.TakeProfit,
                    profit = p.NetProfit,
                    time = p.EntryTime.ToString("o")
                }).ToList();

                var ordList = PendingOrders.Select(o => new
                {
                    id = o.Id.ToString(),
                    symbol = o.SymbolName,
                    side = o.TradeType == TradeType.Buy ? "BUY" : "SELL",
                    volume = o.Quantity,
                    openPrice = o.TargetPrice,
                    time = o.ExpirationTime.HasValue ? o.ExpirationTime.Value.ToString("o") : ""
                }).ToList();

                var quotes = new Dictionary<string, object>();
                var coreSymbols = new[] { "EURUSD", "GBPUSD", "USDJPY", "AUDUSD", "USDCAD", "XAUUSD", "XAGUSD" };
                foreach (var canonical in coreSymbols)
                {
                    try
                    {
                        AddQuote(quotes, canonical, ResolveBrokerSymbol(canonical));
                    }
                    catch { }
                }
                try
                {
                    if (Symbol != null && Symbol.Bid > 0 && Symbol.Ask > 0 && !string.IsNullOrWhiteSpace(Symbol.Name))
                    {
                        string chartSym = Symbol.Name.Replace("/", "").Trim().ToUpperInvariant();
                        AddQuote(quotes, chartSym, Symbol);
                    }
                }
                catch { }

                var payload = new
                {
                    platform = "ctrader_cbot",
                    brokerName = Account.BrokerName,
                    accountLogin = Account.Number.ToString(),
                    environment = Account.IsLive ? "live" : "demo",
                    currency = Account.Asset.Name,
                    leverage = Account.PreciseLeverage,
                    balance = Math.Round(Account.Balance, 2),
                    equity = Math.Round(Account.Equity, 2),
                    margin = Math.Round(Account.Margin, 2),
                    freeMargin = Math.Round(Account.FreeMargin, 2),
                    positions = posList,
                    orders = ordList,
                    quotes = quotes
                };

                string json = JsonSerializer.Serialize(payload);
                string url = ServerUrl.TrimEnd('/') + "/api/bridge/sync";
                var content = new StringContent(json, Encoding.UTF8, "application/json");
                _http.PostAsync(url, content).GetAwaiter().GetResult();
            }
            catch (Exception ex)
            {
                Print("[TRAXO Bridge] Sync warning: {0}", ex.Message);
            }
            finally
            {
                _syncBusy = false;
            }
        }

        protected override void OnStop()
        {
            Positions.Closed -= OnPositionClosed;
            Timer.Stop();
            _http?.Dispose();
            Print("[TRAXO Bridge] Stopped.");
        }
    }
}
