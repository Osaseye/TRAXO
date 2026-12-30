//+------------------------------------------------------------------+
//|                                                 TRAXO_Bridge.mq5 |
//|                     TRAXO Native Execution Bridge for MetaTrader |
//|                                         https://traxo-ng.vercel.app |
//+------------------------------------------------------------------+
//| ZERO STRATEGY IP — Pure Execution Relay + Tick-Level BE/TP2      |
//|                                                                  |
//| SETUP IN METATRADER 5 (Exness LIVE / Exness Cent / HFM / Prop):  |
//| 1. Open Tools -> Options -> Expert Advisors                      |
//|    Check "Allow Algorithmic Trading"                             |
//|    Check "Allow WebRequest for listed URL" and add:              |
//|      https://traxo-backend-oemf.onrender.com                     |
//| 2. Copy this file to MQL5/Experts/TRAXO_Bridge.mq5               |
//| 3. Open in MetaEditor -> press F7 (Compile)                      |
//| 4. Attach to ANY single chart (e.g. XAUUSD M1)                   |
//| 5. Paste your Bridge Key (traxo_br_...) from TRAXO Settings      |
//|    -> Broker Connections -> Native Execution Bridge              |
//| 6. Note: One chart handles ALL your TRAXO symbols automatically! |
//+------------------------------------------------------------------+
#property copyright "TRAXO Quantitative Systems"
#property link      "https://traxo-ng.vercel.app"
#property version   "1.00"
#property strict

#include <Trade\Trade.mqh>

//--- Inputs
input string InpBridgeKey            = "";                                         // TRAXO Bridge Key (traxo_br_...)
input string InpServerUrl            = "https://traxo-backend-oemf.onrender.com";  // TRAXO Backend URL
input int    InpPollSeconds          = 2;                                          // Command Poll Interval (sec)
input int    InpSyncSeconds          = 10;                                         // Account Sync Interval (sec)
input bool   InpEnableDynamicBeTrail = true;                                       // Tick-Level Dynamic TP1/BE/TP2 Trailing
input long   InpMagicNumber          = 202612;                                     // TRAXO Magic Number
input int    InpSlippagePoints       = 35;                                         // Max Slippage (points)
input string InpSymbolPrefix         = "";                                         // Optional Broker Symbol Prefix
input string InpSymbolSuffix         = "";                                         // Optional Broker Symbol Suffix (e.g. m, c, .raw)
input int    InpPendingExpiryHours   = 4;                                          // Auto-Expire Pending LIMIT Orders (hours)

//--- Trade object
CTrade trade;

//--- Tracked state for Dynamic TP1/BE/TP2
struct TrackedTradeMeta {
   ulong  ticket;
   double entryPrice;
   double initialRisk;
   double tp1;
   double tp2;
   bool   beMoved;
   bool   trail15Moved;
   bool   trail20Moved;
};

TrackedTradeMeta g_tracked[];
datetime g_lastPollTime = 0;
datetime g_lastSyncTime = 0;
bool     g_busyPoll     = false;
bool     g_busySync     = false;

//+------------------------------------------------------------------+
//| Helper: Find or Add TrackedTradeMeta                             |
//+------------------------------------------------------------------+
int FindTrackedIndex(ulong ticket) {
   int n = ArraySize(g_tracked);
   for(int i = 0; i < n; i++) {
      if(g_tracked[i].ticket == ticket) return i;
   }
   return -1;
}

void UpsertTrackedTrade(ulong ticket, double entry, double sl, double tp1, double tp2) {
   if(ticket == 0 || entry <= 0 || sl <= 0) return;
   double risk = MathAbs(entry - sl);
   if(risk <= 0) return;

   int idx = FindTrackedIndex(ticket);
   if(idx < 0) {
      idx = ArraySize(g_tracked);
      ArrayResize(g_tracked, idx + 1);
      g_tracked[idx].ticket       = ticket;
      g_tracked[idx].beMoved      = false;
      g_tracked[idx].trail15Moved = false;
      g_tracked[idx].trail20Moved = false;
   }
   g_tracked[idx].entryPrice  = entry;
   g_tracked[idx].initialRisk = risk;
   g_tracked[idx].tp1         = tp1;
   g_tracked[idx].tp2         = tp2;
}

void PruneClosedTrackedTrades() {
   int n = ArraySize(g_tracked);
   int writeIdx = 0;
   for(int i = 0; i < n; i++) {
      if(PositionSelectByTicket(g_tracked[i].ticket)) {
         if(writeIdx != i) g_tracked[writeIdx] = g_tracked[i];
         writeIdx++;
      }
   }
   if(writeIdx < n) ArrayResize(g_tracked, writeIdx);
}

//+------------------------------------------------------------------+
//| Helper: JSON String Escaping & Parsing                           |
//+------------------------------------------------------------------+
string JsonEscape(string s) {
   StringReplace(s, "\\", "\\\\");
   StringReplace(s, "\"", "\\\"");
   StringReplace(s, "\r", " ");
   StringReplace(s, "\n", " ");
   return s;
}

string ExtractJsonString(const string &json, const string &key) {
   string needle = "\"" + key + "\"";
   int kPos = StringFind(json, needle);
   if(kPos < 0) return "";
   int colon = StringFind(json, ":", kPos + StringLen(needle));
   if(colon < 0) return "";
   int start = colon + 1;
   int len = StringLen(json);
   while(start < len && (StringGetCharacter(json, start) == ' ' || StringGetCharacter(json, start) == '\t')) start++;
   if(start >= len || StringGetCharacter(json, start) != '\"') return "";
   start++;
   string out = "";
   for(int i = start; i < len; i++) {
      ushort ch = StringGetCharacter(json, i);
      if(ch == '\\' && i + 1 < len) {
         i++;
         out += ShortToString(StringGetCharacter(json, i));
         continue;
      }
      if(ch == '\"') break;
      out += ShortToString(ch);
   }
   return out;
}

double ExtractJsonDouble(const string &json, const string &key) {
   string needle = "\"" + key + "\"";
   int kPos = StringFind(json, needle);
   if(kPos < 0) return 0.0;
   int colon = StringFind(json, ":", kPos + StringLen(needle));
   if(colon < 0) return 0.0;
   int start = colon + 1;
   int len = StringLen(json);
   while(start < len && (StringGetCharacter(json, start) == ' ' || StringGetCharacter(json, start) == '\t' || StringGetCharacter(json, start) == '\"')) start++;
   string numStr = "";
   for(int i = start; i < len; i++) {
      ushort ch = StringGetCharacter(json, i);
      if((ch >= '0' && ch <= '9') || ch == '.' || ch == '-' || ch == '+' || ch == 'e' || ch == 'E') {
         numStr += ShortToString(ch);
      } else {
         break;
      }
   }
   if(StringLen(numStr) == 0) return 0.0;
   return StringToDouble(numStr);
}

//+------------------------------------------------------------------+
//| Helper: Resolve Broker Symbol (Exness m / c / .raw / GOLD)       |
//+------------------------------------------------------------------+
string ResolveBrokerSymbol(string rawSymbol) {
   string clean = rawSymbol;
   StringReplace(clean, "/", "");
   StringReplace(clean, " ", "");
   StringToUpper(clean);

   string candidates[];
   int count = 0;

   // 1. User-specified prefix/suffix
   if(StringLen(InpSymbolPrefix) > 0 || StringLen(InpSymbolSuffix) > 0) {
      ArrayResize(candidates, count + 1);
      candidates[count++] = InpSymbolPrefix + clean + InpSymbolSuffix;
   }

   // 2. Exact & common Exness / ECN / Cent suffixes
   string suffixes[] = { "", "m", "c", ".raw", ".pro", ".i", ".a", "_i", ".std" };
   for(int i = 0; i < ArraySize(suffixes); i++) {
      ArrayResize(candidates, count + 1);
      candidates[count++] = clean + suffixes[i];
   }

   // 3. Gold aliases
   if(clean == "XAUUSD") {
      string goldAliases[] = { "XAUUSDm", "XAUUSDc", "GOLD", "GOLDm", "GOLDc", "GOLD.raw", "XAUUSD.raw" };
      for(int i = 0; i < ArraySize(goldAliases); i++) {
         ArrayResize(candidates, count + 1);
         candidates[count++] = goldAliases[i];
      }
   }

   // Try direct SymbolSelect first
   for(int i = 0; i < count; i++) {
      if(SymbolSelect(candidates[i], true)) {
         if(SymbolInfoDouble(candidates[i], SYMBOL_BID) > 0 || SymbolInfoInteger(candidates[i], SYMBOL_DIGITS) > 0) {
            return candidates[i];
         }
      }
   }

   // Fallback: scan all broker symbols for substring match
   int total = SymbolsTotal(false);
   for(int i = 0; i < total; i++) {
      string name = SymbolName(i, false);
      string upper = name;
      StringToUpper(upper);
      if(StringFind(upper, clean) == 0) {
         if(SymbolSelect(name, true)) return name;
      }
   }

   return "";
}

//+------------------------------------------------------------------+
//| Helper: Normalize Lots & Prices                                  |
//+------------------------------------------------------------------+
double NormalizeVolume(const string &sym, double lots) {
   double minVol  = SymbolInfoDouble(sym, SYMBOL_VOLUME_MIN);
   double maxVol  = SymbolInfoDouble(sym, SYMBOL_VOLUME_MAX);
   double stepVol = SymbolInfoDouble(sym, SYMBOL_VOLUME_STEP);
   if(minVol <= 0) minVol = 0.01;
   if(maxVol <= 0) maxVol = 100.0;
   if(stepVol <= 0) stepVol = 0.01;

   double clamped = MathMax(minVol, MathMin(maxVol, lots));
   double stepped = MathFloor((clamped + 1e-9) / stepVol) * stepVol;
   if(stepped < minVol) stepped = minVol;
   int volDigits = (stepVol >= 1.0) ? 0 : (stepVol >= 0.1 ? 1 : 2);
   return NormalizeDouble(stepped, volDigits);
}

double NormalizePrice(const string &sym, double price) {
   if(price <= 0) return 0.0;
   int digits = (int)SymbolInfoInteger(sym, SYMBOL_DIGITS);
   return NormalizeDouble(price, digits);
}

//+------------------------------------------------------------------+
//| HTTP Helper via MT5 WebRequest                                   |
//+------------------------------------------------------------------+
bool SendHttpRequest(string method, string endpoint, string body, string &responseText, int &httpStatus) {
   string baseUrl = InpServerUrl;
   while(StringLen(baseUrl) > 0 && StringSubstr(baseUrl, StringLen(baseUrl) - 1, 1) == "/") {
      baseUrl = StringSubstr(baseUrl, 0, StringLen(baseUrl) - 1);
   }
   string url = baseUrl + endpoint;
   string headers = "Content-Type: application/json\r\n" +
                    "X-TRAXO-Bridge-Key: " + InpBridgeKey + "\r\n";

   char postData[];
   if(StringLen(body) > 0) {
      int len = StringToCharArray(body, postData, 0, WHOLE_ARRAY, CP_UTF8);
      if(len > 0 && postData[len - 1] == 0) ArrayResize(postData, len - 1);
   } else {
      ArrayResize(postData, 0);
   }

   char result[];
   string resultHeaders = "";
   ResetLastError();
   httpStatus = WebRequest(method, url, headers, 8000, postData, result, resultHeaders);

   if(httpStatus == -1) {
      int err = GetLastError();
      if(err == 4014 || err == 4060) {
         Print("[TRAXO Bridge] WebRequest blocked! Add ", baseUrl, " in Tools -> Options -> Expert Advisors -> Allow WebRequest for listed URL.");
      } else {
         Print("[TRAXO Bridge] WebRequest error (", method, " ", endpoint, "): code=", err);
      }
      return false;
   }

   responseText = CharArrayToString(result, 0, WHOLE_ARRAY, CP_UTF8);
   return (httpStatus >= 200 && httpStatus < 300);
}

//+------------------------------------------------------------------+
//| Acknowledge Command Execution to TRAXO                           |
//+------------------------------------------------------------------+
void SendAck(string commandId, bool ok, string brokerOrderId, string brokerPositionId, double executedPrice, string errorMsg, bool partial = false, double remainingVolume = 0.0) {
   string payload = "{" +
      "\"commandId\":\"" + JsonEscape(commandId) + "\"," +
      "\"ok\":" + (ok ? "true" : "false") + "," +
      "\"partial\":" + (partial ? "true" : "false") + "," +
      "\"remainingVolume\":" + DoubleToString(remainingVolume, 2) + "," +
      "\"brokerOrderId\":\"" + JsonEscape(brokerOrderId) + "\"," +
      "\"brokerPositionId\":\"" + JsonEscape(brokerPositionId) + "\"," +
      "\"executedPrice\":" + DoubleToString(executedPrice, 5) + "," +
      "\"error\":\"" + JsonEscape(errorMsg) + "\"" +
   "}";

   string resp = "";
   int status = 0;
   SendHttpRequest("POST", "/api/bridge/ack", payload, resp, status);
}

//+------------------------------------------------------------------+
//| F09 Idempotency Guard: Persisted Executed OPEN Command IDs       |
//+------------------------------------------------------------------+
string CmdGuardVarName(string cmdId) {
   return "TRAXO_CMD_" + cmdId;
}

bool HasExecutedOpenCommand(string cmdId, ulong &existingOrder, ulong &existingPos, double &existingPrice) {
   existingOrder = 0;
   existingPos   = 0;
   existingPrice = 0.0;
   if(StringLen(cmdId) == 0) return false;

   for(int i = PositionsTotal() - 1; i >= 0; i--) {
      ulong ticket = PositionGetTicket(i);
      if(ticket > 0) {
         string cmt = PositionGetString(POSITION_COMMENT);
         if(StringFind(cmt, cmdId) >= 0) {
            existingPos   = ticket;
            existingPrice = PositionGetDouble(POSITION_PRICE_OPEN);
            return true;
         }
      }
   }

   for(int i = OrdersTotal() - 1; i >= 0; i--) {
      ulong orderTicket = OrderGetTicket(i);
      if(orderTicket > 0) {
         string cmt = OrderGetString(ORDER_COMMENT);
         if(StringFind(cmt, cmdId) >= 0) {
            existingOrder = orderTicket;
            existingPrice = OrderGetDouble(ORDER_PRICE_OPEN);
            return true;
         }
      }
   }

   if(GlobalVariableCheck(CmdGuardVarName(cmdId))) {
      return true;
   }
   return false;
}

void PersistExecutedOpenCommand(string cmdId) {
   if(StringLen(cmdId) == 0) return;
   GlobalVariableSet(CmdGuardVarName(cmdId), (double)TimeCurrent());
   GlobalVariablesFlush();
}

//+------------------------------------------------------------------+
//| Execute Single Command JSON Object                               |
//+------------------------------------------------------------------+
void ExecuteCommandJson(const string &cmdJson) {
   string cmdId      = ExtractJsonString(cmdJson, "id");
   string cmdType    = ExtractJsonString(cmdJson, "type");
   string rawSymbol  = ExtractJsonString(cmdJson, "symbol");
   string action     = ExtractJsonString(cmdJson, "action");
   string entryType  = ExtractJsonString(cmdJson, "entryType");
   string strategyId = ExtractJsonString(cmdJson, "strategyId");
   double price      = ExtractJsonDouble(cmdJson, "price");
   double sl         = ExtractJsonDouble(cmdJson, "sl");
   double tp1        = ExtractJsonDouble(cmdJson, "tp1");
   double tp2        = ExtractJsonDouble(cmdJson, "tp2");
   double reqVol     = ExtractJsonDouble(cmdJson, "volume");

   if(StringLen(cmdId) == 0) return;
   StringToUpper(cmdType);
   StringToUpper(action);
   StringToUpper(entryType);

   // Account Isolation Guard: verify targetAccountLogin and targetEnvironment before executing any command
   string targetLogin = ExtractJsonString(cmdJson, "targetAccountLogin");
   string targetEnv   = ExtractJsonString(cmdJson, "targetEnvironment");
   StringToLower(targetEnv);
   string currentLogin = IntegerToString(AccountInfoInteger(ACCOUNT_LOGIN));
   string currentEnv   = (AccountInfoInteger(ACCOUNT_TRADE_MODE) == ACCOUNT_TRADE_MODE_REAL) ? "live" : "demo";

   if(ExtractJsonString(cmdJson, "targetPlatform") != "mt5_ea" ||
      ExtractJsonString(cmdJson, "targetBrokerName") != AccountInfoString(ACCOUNT_COMPANY) ||
      StringLen(targetLogin) == 0 ||
      StringLen(targetEnv) == 0 ||
      targetLogin != currentLogin ||
      targetEnv != currentEnv) {
      string mismatchErr = (StringLen(targetLogin) == 0 || StringLen(targetEnv) == 0)
         ? ("Account/environment mismatch: missing target binding (target=" + targetLogin + "/" + targetEnv + ", terminal=" + currentLogin + "/" + currentEnv + ")")
         : ("Account/environment mismatch (target=" + targetLogin + "/" + targetEnv + ", terminal=" + currentLogin + "/" + currentEnv + ")");
      Print("[TRAXO Bridge] REJECTED command ", cmdId, ": ", mismatchErr);
      SendAck(cmdId, false, "", "", 0.0, mismatchErr);
      return;
   }

   //--- CLOSE_ALL_POSITIONS
   if(cmdType == "CLOSE_ALL_POSITIONS") {
      int closed = 0;
      for(int i = PositionsTotal() - 1; i >= 0; i--) {
         ulong ticket = PositionGetTicket(i);
         if(ticket == 0) continue;
         if(trade.PositionClose(ticket)) closed++;
      }
      for(int i = OrdersTotal() - 1; i >= 0; i--) {
         ulong orderTicket = OrderGetTicket(i);
         if(orderTicket == 0) continue;
         trade.OrderDelete(orderTicket);
      }
      Print("[TRAXO Bridge] Flattened account: closed ", closed, " positions.");
      SendAck(cmdId, true, "", "", 0.0, "");
      SyncAccountToTraxo();
      return;
   }

   //--- CLOSE_POSITION
   if(cmdType == "CLOSE_POSITION") {
      string posIdStr = ExtractJsonString(cmdJson, "brokerPositionId");
      if(StringLen(posIdStr) == 0) posIdStr = ExtractJsonString(cmdJson, "positionId");
      ulong targetTicket = (ulong)StringToInteger(posIdStr);
      if(targetTicket > 0 && PositionSelectByTicket(targetTicket)) {
         bool ok = trade.PositionClose(targetTicket);
         uint retcode = trade.ResultRetcode();
         if(ok && retcode == TRADE_RETCODE_DONE) {
            SendAck(cmdId, true, IntegerToString((long)trade.ResultOrder()), posIdStr, trade.ResultPrice(), "", false, 0.0);
         } else if(ok && retcode == TRADE_RETCODE_DONE_PARTIAL) {
            double remVol = 0.0;
            if(PositionSelectByTicket(targetTicket)) {
               remVol = PositionGetDouble(POSITION_VOLUME);
            }
            string partialMsg = "MT5 partial close (remainingVolume=" + DoubleToString(remVol, 2) + ")";
            Print("[TRAXO Bridge] PARTIAL CLOSE #", posIdStr, ": ", partialMsg);
            SendAck(cmdId, false, IntegerToString((long)trade.ResultOrder()), posIdStr, trade.ResultPrice(), partialMsg, true, remVol);
         } else {
            string errMsg = "MT5 close failed retcode=" + IntegerToString((int)retcode) + ": " + trade.ResultRetcodeDescription();
            SendAck(cmdId, false, IntegerToString((long)trade.ResultOrder()), posIdStr, trade.ResultPrice(), errMsg, false, 0.0);
         }
         SyncAccountToTraxo();
         return;
      }
      SendAck(cmdId, false, "", posIdStr, 0.0, "Position not found");
      return;
   }

   //--- CANCEL_ORDER
   if(cmdType == "CANCEL_ORDER") {
      string ordIdStr = ExtractJsonString(cmdJson, "brokerOrderId");
      ulong targetOrd = (ulong)StringToInteger(ordIdStr);
      if(targetOrd > 0 && OrderSelect(targetOrd)) {
         bool ok = trade.OrderDelete(targetOrd);
         SendAck(cmdId, ok, ordIdStr, "", 0.0, ok ? "" : trade.ResultRetcodeDescription());
         SyncAccountToTraxo();
         return;
      }
      SendAck(cmdId, false, ordIdStr, "", 0.0, "Order not found");
      return;
   }

   //--- OPEN_ORDER (or legacy PLACE_ORDER)
   if(cmdType != "OPEN_ORDER" && cmdType != "PLACE_ORDER") {
      SendAck(cmdId, false, "", "", 0.0, "Unsupported command type: " + cmdType);
      return;
   }

   // F09 Idempotency Guard: never place duplicate OPEN orders on retries or restarts.
   ulong dupOrd = 0;
   ulong dupPos = 0;
   double dupPrice = 0.0;
   if(HasExecutedOpenCommand(cmdId, dupOrd, dupPos, dupPrice)) {
      Print("[TRAXO Bridge] Skipping duplicate OPEN_ORDER commandId=", cmdId, " (already executed); re-ACKing.");
      SendAck(
         cmdId,
         true,
         dupOrd > 0 ? IntegerToString((long)dupOrd) : "",
         dupPos > 0 ? IntegerToString((long)dupPos) : "",
         dupPrice,
         ""
      );
      return;
   }

   string sym = ResolveBrokerSymbol(rawSymbol);
   if(StringLen(sym) == 0) {
      Print("[TRAXO Bridge] Symbol not found on broker: ", rawSymbol);
      SendAck(cmdId, false, "", "", 0.0, "Symbol not found on broker: " + rawSymbol);
      return;
   }

   double lots = NormalizeVolume(sym, reqVol > 0 ? reqVol : 0.01);
   double bid  = SymbolInfoDouble(sym, SYMBOL_BID);
   double ask  = SymbolInfoDouble(sym, SYMBOL_ASK);
   if(bid <= 0 || ask <= 0) {
      SendAck(cmdId, false, "", "", 0.0, "No live quote for " + sym);
      return;
   }

   bool isBuy = (action == "BUY");
   double slNorm = NormalizePrice(sym, sl);
   double tpTarget = (tp1 > 0) ? tp1 : tp2;
   double tpNorm = NormalizePrice(sym, tpTarget);

   // Strict SL-side safety check: NEVER zero out a breached SL or open a naked unprotected position!
   double refPrice = isBuy ? ask : bid;
   if(slNorm > 0) {
      bool slBreached = (isBuy && slNorm >= refPrice) || (!isBuy && slNorm <= refPrice);
      if(slBreached) {
         string errMsg = "SL already breached (side=" + action + ", live=" + DoubleToString(refPrice, 5) + ", sl=" + DoubleToString(slNorm, 5) + ")";
         Print("[TRAXO Bridge] REJECTED ", action, " ", sym, ": ", errMsg);
         SendAck(cmdId, false, "", "", refPrice, errMsg);
         return;
      }
   }
   if(tpNorm > 0) {
      if(isBuy && tpNorm <= refPrice) tpNorm = 0.0;
      if(!isBuy && tpNorm >= refPrice) tpNorm = 0.0;
   }

   string comment = "TRAXO|" + StringSubstr(cmdId, 0, 24);
   trade.SetExpertMagicNumber(InpMagicNumber);
   trade.SetDeviationInPoints(InpSlippagePoints);
   trade.SetTypeFillingBySymbol(sym);

   bool ok = false;
   bool placedLimit = false;
   bool attemptedLimit = false;

   if(entryType == "LIMIT" && price > 0) {
      double limitPrice = NormalizePrice(sym, price);
      bool validLimit = (isBuy && limitPrice < ask) || (!isBuy && limitPrice > bid);
      if(validLimit) {
         attemptedLimit = true;
         datetime expiryTime = TimeCurrent() + MathMax(1, InpPendingExpiryHours) * 3600;
         // Persist cmdId BEFORE calling broker order placement API so crashes/restarts cannot duplicate.
         PersistExecutedOpenCommand(cmdId);
         ok = isBuy
            ? trade.BuyLimit(lots, limitPrice, sym, slNorm, tpNorm, ORDER_TIME_SPECIFIED, expiryTime, comment)
            : trade.SellLimit(lots, limitPrice, sym, slNorm, tpNorm, ORDER_TIME_SPECIFIED, expiryTime, comment);
         placedLimit = ok;
      } else {
         // Price already crossed limit: only convert to MARKET if drift <= 0.5R
         double slDist = (slNorm > 0) ? MathAbs(limitPrice - slNorm) : 0.0;
         double drift  = MathAbs(refPrice - limitPrice);
         if(slDist > 0 && drift > slDist * 0.5) {
            Print("[TRAXO Bridge] REJECTED stale LIMIT ", action, " ", sym, ": drifted > 0.5R past entry");
            SendAck(cmdId, false, "", "", refPrice, "Stale LIMIT drifted > 0.5R past entry");
            return;
         }
      }
   }

   // Direct MARKET execution (never blindly retry a failed valid LIMIT as MARKET!)
   if(!attemptedLimit && !placedLimit) {
      // Persist cmdId BEFORE calling broker order placement API so crashes/restarts cannot duplicate.
      PersistExecutedOpenCommand(cmdId);
      ok = isBuy
         ? trade.Buy(lots, sym, 0.0, slNorm, tpNorm, comment)
         : trade.Sell(lots, sym, 0.0, slNorm, tpNorm, comment);
   }

   if(ok) {
      ulong orderTicket = trade.ResultOrder();
      double execPrice  = trade.ResultPrice();
      if(execPrice <= 0) execPrice = refPrice;

      // Locate resulting position ticket (for MARKET fills)
      ulong posTicket = 0;
      if(!placedLimit) {
         if(PositionSelectByTicket(orderTicket)) {
            posTicket = orderTicket;
         } else {
            for(int i = PositionsTotal() - 1; i >= 0; i--) {
               ulong t = PositionGetTicket(i);
               if(t > 0 && PositionGetString(POSITION_SYMBOL) == sym && PositionGetInteger(POSITION_MAGIC) == InpMagicNumber) {
                  posTicket = t;
                  break;
               }
            }
         }
         if(posTicket > 0 && slNorm > 0) {
            UpsertTrackedTrade(posTicket, execPrice, slNorm, tp1, tp2);
         }
      }

      Print("[TRAXO Bridge] FILLED ", action, " ", sym, " ", DoubleToString(lots, 2), " lots @ ", DoubleToString(execPrice, (int)SymbolInfoInteger(sym, SYMBOL_DIGITS)));
      SendAck(cmdId, true, IntegerToString((long)orderTicket), posTicket > 0 ? IntegerToString((long)posTicket) : "", execPrice, "");
      SyncAccountToTraxo();
   } else {
      string errText = "MT5 retcode " + IntegerToString((int)trade.ResultRetcode()) + ": " + trade.ResultRetcodeDescription();
      Print("[TRAXO Bridge] ORDER FAILED ", action, " ", sym, " -> ", errText);
      SendAck(cmdId, false, "", "", 0.0, errText);
   }
}

//+------------------------------------------------------------------+
//| Poll TRAXO Backend for Queued Commands                           |
//+------------------------------------------------------------------+
string EncodeBrokerName(string name) {
   uchar bytes[];
   int size = StringToCharArray(name, bytes, 0, WHOLE_ARRAY, CP_UTF8);
   string encoded = "";
   for(int i = 0; i < size - 1; i++)
      encoded += StringFormat("%%%02X", (int)bytes[i]);
   return encoded;
}

void PollCommandsFromTraxo() {
   if(g_busyPoll) return;
   g_busyPoll = true;

   string resp = "";
   int status = 0;
   string pollLogin = IntegerToString(AccountInfoInteger(ACCOUNT_LOGIN));
   string pollEnv   = (AccountInfoInteger(ACCOUNT_TRADE_MODE) == ACCOUNT_TRADE_MODE_REAL) ? "live" : "demo";
   string pollEndpoint = "/api/bridge/poll?accountLogin=" + pollLogin + "&environment=" + pollEnv
      + "&platform=mt5_ea&brokerName=" + EncodeBrokerName(AccountInfoString(ACCOUNT_COMPANY));
   bool ok = SendHttpRequest("GET", pollEndpoint, "", resp, status);
   if(!ok || StringLen(resp) == 0) {
      g_busyPoll = false;
      return;
   }

   int arrStart = StringFind(resp, "\"commands\"");
   if(arrStart < 0) { g_busyPoll = false; return; }
   int bracketStart = StringFind(resp, "[", arrStart);
   if(bracketStart < 0) { g_busyPoll = false; return; }

   // Parse top-level objects inside "commands": [ {...}, {...} ]
   int len = StringLen(resp);
   int depth = 0;
   int objStart = -1;
   bool inString = false;

   for(int i = bracketStart + 1; i < len; i++) {
      ushort ch = StringGetCharacter(resp, i);
      if(ch == '\\' && inString) { i++; continue; }
      if(ch == '\"') { inString = !inString; continue; }
      if(inString) continue;

      if(ch == '{') {
         if(depth == 0) objStart = i;
         depth++;
      } else if(ch == '}') {
         depth--;
         if(depth == 0 && objStart >= 0) {
            string cmdObj = StringSubstr(resp, objStart, i - objStart + 1);
            ExecuteCommandJson(cmdObj);
            objStart = -1;
         }
      } else if(ch == ']' && depth == 0) {
         break;
      }
   }

   g_busyPoll = false;
}

//+------------------------------------------------------------------+
//| Sync Live MT5 Account Balance, Equity, Positions to TRAXO        |
//+------------------------------------------------------------------+
void SyncAccountToTraxo() {
   if(g_busySync) return;
   g_busySync = true;

   long   login     = AccountInfoInteger(ACCOUNT_LOGIN);
   long   leverage  = AccountInfoInteger(ACCOUNT_LEVERAGE);
   long   tradeMode = AccountInfoInteger(ACCOUNT_TRADE_MODE);
   string envStr    = (tradeMode == ACCOUNT_TRADE_MODE_REAL) ? "live" : "demo";
   string broker    = AccountInfoString(ACCOUNT_COMPANY);
   string currency  = AccountInfoString(ACCOUNT_CURRENCY);

   double balance    = AccountInfoDouble(ACCOUNT_BALANCE);
   double equity     = AccountInfoDouble(ACCOUNT_EQUITY);
   double margin     = AccountInfoDouble(ACCOUNT_MARGIN);
   double freeMargin = AccountInfoDouble(ACCOUNT_MARGIN_FREE);

   // Serialize open positions
   string posJson = "[";
   int pTotal = PositionsTotal();
   int pCount = 0;
   for(int i = 0; i < pTotal; i++) {
      ulong ticket = PositionGetTicket(i);
      if(ticket == 0) continue;
      string sym     = PositionGetString(POSITION_SYMBOL);
      long   pType   = PositionGetInteger(POSITION_TYPE);
      double vol     = PositionGetDouble(POSITION_VOLUME);
      double openPx  = PositionGetDouble(POSITION_PRICE_OPEN);
      double curPx   = PositionGetDouble(POSITION_PRICE_CURRENT);
      double sl      = PositionGetDouble(POSITION_SL);
      double tp      = PositionGetDouble(POSITION_TP);
      double profit  = PositionGetDouble(POSITION_PROFIT) + PositionGetDouble(POSITION_SWAP);
      string comment = PositionGetString(POSITION_COMMENT);
      long   openTs  = PositionGetInteger(POSITION_TIME) * 1000;

      if(pCount > 0) posJson += ",";
      posJson += "{" +
         "\"id\":\"" + IntegerToString((long)ticket) + "\"," +
         "\"symbol\":\"" + JsonEscape(sym) + "\"," +
         "\"side\":\"" + (pType == POSITION_TYPE_BUY ? "BUY" : "SELL") + "\"," +
         "\"lots\":" + DoubleToString(vol, 2) + "," +
         "\"entryPrice\":" + DoubleToString(openPx, 5) + "," +
         "\"currentPrice\":" + DoubleToString(curPx, 5) + "," +
         "\"sl\":" + DoubleToString(sl, 5) + "," +
         "\"tp\":" + DoubleToString(tp, 5) + "," +
         "\"unrealizedPnl\":" + DoubleToString(profit, 2) + "," +
         "\"openedAt\":" + IntegerToString(openTs) + "," +
         "\"comment\":\"" + JsonEscape(comment) + "\"" +
      "}";
      pCount++;
   }
   posJson += "]";

   // Serialize pending orders
   string ordJson = "[";
   int oTotal = OrdersTotal();
   int oCount = 0;
   for(int i = 0; i < oTotal; i++) {
      ulong ticket = OrderGetTicket(i);
      if(ticket == 0) continue;
      string sym    = OrderGetString(ORDER_SYMBOL);
      long   oType  = OrderGetInteger(ORDER_TYPE);
      double vol    = OrderGetDouble(ORDER_VOLUME_CURRENT);
      double openPx = OrderGetDouble(ORDER_PRICE_OPEN);
      double sl     = OrderGetDouble(ORDER_SL);
      double tp     = OrderGetDouble(ORDER_TP);
      bool   isBuy  = (oType == ORDER_TYPE_BUY_LIMIT || oType == ORDER_TYPE_BUY_STOP || oType == ORDER_TYPE_BUY_STOP_LIMIT);

      if(oCount > 0) ordJson += ",";
      ordJson += "{" +
         "\"id\":\"" + IntegerToString((long)ticket) + "\"," +
         "\"symbol\":\"" + JsonEscape(sym) + "\"," +
         "\"side\":\"" + (isBuy ? "BUY" : "SELL") + "\"," +
         "\"lots\":" + DoubleToString(vol, 2) + "," +
         "\"price\":" + DoubleToString(openPx, 5) + "," +
         "\"sl\":" + DoubleToString(sl, 5) + "," +
         "\"tp\":" + DoubleToString(tp, 5) +
      "}";
      oCount++;
   }
   ordJson += "]";

   // Serialize live broker bid/ask quotes for core TRAXO symbols + chart symbol
   string coreQuoteSyms[] = { "EURUSD", "GBPUSD", "USDJPY", "AUDUSD", "USDCAD", "XAUUSD", "XAGUSD" };
   // Convert broker tick times to UTC without refreshing the age on every sync.
   long offsetMs = ((long)TimeTradeServer() - (long)TimeGMT()) * 1000;
   string quotesJson = "{";
   int qCount = 0;
   string addedQuoteKeys = "|";
   for(int i = 0; i < ArraySize(coreQuoteSyms); i++) {
      string canonical = coreQuoteSyms[i];
      string resolved = ResolveBrokerSymbol(canonical);
      if(StringLen(resolved) == 0) continue;
      MqlTick tick;
      if(!SymbolInfoTick(resolved, tick) || tick.time_msc <= 0) continue;
      long quoteTsMs = tick.time_msc - offsetMs;
      double qBid = tick.bid;
      double qAsk = tick.ask;
      if(qBid <= 0 || qAsk <= 0) continue;
      int qDigits = (int)SymbolInfoInteger(resolved, SYMBOL_DIGITS);
      if(qDigits <= 0 || qDigits > 8) qDigits = 5;
      if(qCount > 0) quotesJson += ",";
      quotesJson += "\"" + JsonEscape(canonical) + "\":{" +
         "\"bid\":" + DoubleToString(qBid, qDigits) + "," +
         "\"ask\":" + DoubleToString(qAsk, qDigits) + "," +
         "\"timestampMs\":" + IntegerToString(quoteTsMs) +
      "}";
      addedQuoteKeys += canonical + "|";
      qCount++;
   }
   string chartSym = _Symbol;
   StringReplace(chartSym, "/", "");
   StringReplace(chartSym, " ", "");
   StringToUpper(chartSym);
   if(StringLen(chartSym) > 0 && StringFind(addedQuoteKeys, "|" + chartSym + "|") < 0) {
      MqlTick chartTick;
      if(SymbolInfoTick(_Symbol, chartTick) && chartTick.time_msc > 0 && chartTick.bid > 0 && chartTick.ask >= chartTick.bid) {
         long quoteTsMs = chartTick.time_msc - offsetMs;
         double cBid = chartTick.bid;
         double cAsk = chartTick.ask;
         int cDigits = (int)SymbolInfoInteger(_Symbol, SYMBOL_DIGITS);
         if(cDigits <= 0 || cDigits > 8) cDigits = 5;
         if(qCount > 0) quotesJson += ",";
         quotesJson += "\"" + JsonEscape(chartSym) + "\":{" +
            "\"bid\":" + DoubleToString(cBid, cDigits) + "," +
            "\"ask\":" + DoubleToString(cAsk, cDigits) + "," +
            "\"timestampMs\":" + IntegerToString(quoteTsMs) +
         "}";
         qCount++;
      }
   }
   quotesJson += "}";

   string payload = "{" +
      "\"platform\":\"mt5_ea\"," +
      "\"brokerName\":\"" + JsonEscape(broker) + "\"," +
      "\"accountLogin\":\"" + IntegerToString(login) + "\"," +
      "\"environment\":\"" + envStr + "\"," +
      "\"currency\":\"" + JsonEscape(currency) + "\"," +
      "\"leverage\":" + IntegerToString(leverage) + "," +
      "\"balance\":" + DoubleToString(balance, 2) + "," +
      "\"equity\":" + DoubleToString(equity, 2) + "," +
      "\"margin\":" + DoubleToString(margin, 2) + "," +
      "\"freeMargin\":" + DoubleToString(freeMargin, 2) + "," +
      "\"positions\":" + posJson + "," +
      "\"orders\":" + ordJson + "," +
      "\"quotes\":" + quotesJson +
   "}";

   string resp = "";
   int status = 0;
   SendHttpRequest("POST", "/api/bridge/sync", payload, resp, status);
   g_busySync = false;
}

//+------------------------------------------------------------------+
//| Native Tick-Level Dynamic TP1 / BE / TP2 Trailing Engine         |
//+------------------------------------------------------------------+
void RunDynamicBeTrailing() {
   if(!InpEnableDynamicBeTrail) return;
   PruneClosedTrackedTrades();

   int n = ArraySize(g_tracked);
   for(int i = 0; i < n; i++) {
      ulong ticket = g_tracked[i].ticket;
      if(!PositionSelectByTicket(ticket)) continue;

      string sym     = PositionGetString(POSITION_SYMBOL);
      long   pType   = PositionGetInteger(POSITION_TYPE);
      double curSl   = PositionGetDouble(POSITION_SL);
      double curTp   = PositionGetDouble(POSITION_TP);
      double entry   = g_tracked[i].entryPrice;
      double risk    = g_tracked[i].initialRisk;
      if(risk <= 0) continue;

      bool isBuy = (pType == POSITION_TYPE_BUY);
      double curPx = isBuy ? SymbolInfoDouble(sym, SYMBOL_BID) : SymbolInfoDouble(sym, SYMBOL_ASK);
      double rMult = isBuy ? (curPx - entry) / risk : (entry - curPx) / risk;

      double newSl = curSl;
      double newTp = curTp;
      int stageToCommit = 0;

      // Stage 1: >= +1.0R -> Move SL to BE + 0.10R and extend TP to TP2
      if(!g_tracked[i].beMoved && rMult >= 1.0) {
         double beSl = isBuy ? (entry + risk * 0.10) : (entry - risk * 0.10);
         newSl = NormalizePrice(sym, beSl);
         if(g_tracked[i].tp2 > 0) {
            newTp = NormalizePrice(sym, g_tracked[i].tp2);
         }
         stageToCommit = 1;
      }
      // Stage 2: >= +1.5R -> Trail SL to +0.50R
      else if(!g_tracked[i].trail15Moved && rMult >= 1.5) {
         double tSl = isBuy ? (entry + risk * 0.50) : (entry - risk * 0.50);
         newSl = NormalizePrice(sym, tSl);
         stageToCommit = 2;
      }
      // Stage 3: >= +2.0R -> Trail SL to +1.00R
      else if(!g_tracked[i].trail20Moved && rMult >= 2.0) {
         double tSl = isBuy ? (entry + risk * 1.00) : (entry - risk * 1.00);
         newSl = NormalizePrice(sym, tSl);
         stageToCommit = 3;
      }

      if(stageToCommit > 0) {
         // Ensure SL only moves in the profitable direction
         bool improvesSl = (curSl <= 0) || (isBuy && newSl > curSl) || (!isBuy && newSl < curSl);
         if(improvesSl) {
            if(trade.PositionModify(ticket, newSl, newTp)) {
               if(stageToCommit == 1) g_tracked[i].beMoved = true;
               else if(stageToCommit == 2) g_tracked[i].trail15Moved = true;
               else if(stageToCommit == 3) g_tracked[i].trail20Moved = true;
               Print("[TRAXO Bridge] Dynamic BE/Trail updated #", ticket, " ", sym, " (", DoubleToString(rMult, 2), "R) -> SL=", DoubleToString(newSl, (int)SymbolInfoInteger(sym, SYMBOL_DIGITS)));
            }
         }
      }
   }
}

//+------------------------------------------------------------------+
//| Expert initialization function                                   |
//+------------------------------------------------------------------+
int OnInit() {
   if(StringLen(InpBridgeKey) < 12) {
      Print("[TRAXO Bridge] ERROR: Paste your Bridge Key (traxo_br_...) in EA Inputs!");
      Alert("TRAXO Bridge: Missing Bridge Key in EA Inputs.");
      return(INIT_PARAMETERS_INCORRECT);
   }

   trade.SetExpertMagicNumber(InpMagicNumber);
   trade.SetDeviationInPoints(InpSlippagePoints);

   EventSetTimer(1);
   g_lastPollTime = 0;
   g_lastSyncTime = 0;

   Print("[TRAXO Bridge] Initialized on ", AccountInfoString(ACCOUNT_COMPANY), " #", AccountInfoInteger(ACCOUNT_LOGIN), " -> ", InpServerUrl);
   SyncAccountToTraxo();
   return(INIT_SUCCEEDED);
}

//+------------------------------------------------------------------+
//| Expert deinitialization function                                 |
//+------------------------------------------------------------------+
void OnDeinit(const int reason) {
   EventKillTimer();
   Print("[TRAXO Bridge] Stopped (reason=", reason, ")");
}

//+------------------------------------------------------------------+
//| Auto-Expire Stale TRAXO Pending LIMIT Orders (> InpPendingExpiryHours) |
//+------------------------------------------------------------------+
void CleanupExpiredPendingOrders() {
   datetime cutoff = TimeCurrent() - MathMax(1, InpPendingExpiryHours) * 3600;
   for(int i = OrdersTotal() - 1; i >= 0; i--) {
      ulong ticket = OrderGetTicket(i);
      if(ticket == 0) continue;
      string cmt = OrderGetString(ORDER_COMMENT);
      long setupTime = OrderGetInteger(ORDER_TIME_SETUP);
      bool isTraxo = (OrderGetInteger(ORDER_MAGIC) == InpMagicNumber || StringFind(cmt, "TRAXO") == 0);
      if(isTraxo && setupTime > 0 && setupTime < cutoff) {
         if(trade.OrderDelete(ticket)) {
            Print("[TRAXO Bridge] Auto-expired stale pending order #", ticket, " (> ", InpPendingExpiryHours, "h)");
         }
      }
   }
}

//+------------------------------------------------------------------+
//| Sync Closed Deal to TRAXO Journal (/api/bridge/closed)           |
//+------------------------------------------------------------------+
void OnTradeTransaction(const MqlTradeTransaction &trans,
                        const MqlTradeRequest &request,
                        const MqlTradeResult &result) {
   if(trans.type != TRADE_TRANSACTION_DEAL_ADD) return;
   ulong dealTicket = trans.deal;
   if(dealTicket == 0) return;
   if(!HistoryDealSelect(dealTicket)) return;

   long entryType = HistoryDealGetInteger(dealTicket, DEAL_ENTRY);
   if(entryType != DEAL_ENTRY_OUT && entryType != DEAL_ENTRY_INOUT) return;

   string sym      = HistoryDealGetString(dealTicket, DEAL_SYMBOL);
   long   dealType = HistoryDealGetInteger(dealTicket, DEAL_TYPE);
   double volume   = HistoryDealGetDouble(dealTicket, DEAL_VOLUME);
   double exitPx   = HistoryDealGetDouble(dealTicket, DEAL_PRICE);
   double profit   = HistoryDealGetDouble(dealTicket, DEAL_PROFIT)
                   + HistoryDealGetDouble(dealTicket, DEAL_SWAP)
                   + HistoryDealGetDouble(dealTicket, DEAL_COMMISSION);
   long   closeMs  = HistoryDealGetInteger(dealTicket, DEAL_TIME_MSC);
   string comment  = HistoryDealGetString(dealTicket, DEAL_COMMENT);
   string sideStr  = (dealType == DEAL_TYPE_SELL) ? "BUY" : "SELL"; // Closing SELL closes a BUY

   string payload = "{\"trades\":[{" +
      "\"id\":\"" + IntegerToString((long)dealTicket) + "\"," +
      "\"symbol\":\"" + JsonEscape(sym) + "\"," +
      "\"direction\":\"" + sideStr + "\"," +
      "\"volume\":" + DoubleToString(volume, 2) + "," +
      "\"entryPrice\":" + DoubleToString(exitPx, 5) + "," +
      "\"exitPrice\":" + DoubleToString(exitPx, 5) + "," +
      "\"pnlUsd\":" + DoubleToString(profit, 2) + "," +
      "\"closedAt\":" + IntegerToString(closeMs) + "," +
      "\"comment\":\"" + JsonEscape(comment) + "\"" +
   "}]}";

   string resp = "";
   int status = 0;
   if(SendHttpRequest("POST", "/api/bridge/closed", payload, resp, status)) {
      Print("[TRAXO Bridge] Synced closed deal #", dealTicket, " ", sym, " (", DoubleToString(profit, 2), " USD)");
   }
}

//+------------------------------------------------------------------+
//| Timer function (runs every 1 second)                             |
//+------------------------------------------------------------------+
void OnTimer() {
   datetime now = TimeLocal();
   int pollSec = MathMax(1, InpPollSeconds);
   int syncSec = MathMax(5, InpSyncSeconds);

   if(now - g_lastPollTime >= pollSec) {
      g_lastPollTime = now;
      PollCommandsFromTraxo();
   }

   if(now - g_lastSyncTime >= syncSec) {
      g_lastSyncTime = now;
      CleanupExpiredPendingOrders();
      SyncAccountToTraxo();
   }
}

//+------------------------------------------------------------------+
//| Tick function (runs on every market tick)                        |
//+------------------------------------------------------------------+
void OnTick() {
   RunDynamicBeTrailing();
}
//+------------------------------------------------------------------+
