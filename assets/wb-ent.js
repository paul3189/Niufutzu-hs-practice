/* 講義權限與列印頁購買者信箱（產品部，T-261109-05 C 段，2026-11-09；11-19 老師「統一印信箱吧」：改印遮罩信箱，不印姓名）
 *
 * 給講義頁（handouts/{章}/index.html）與本章練習本（practice.html）用。教材部只要接兩個地方：
 *   1. 載入：<script defer src="../../assets/wb-ent.js"></script>
 *      （講義頁已經由 handout-chat.js 動態載入 wb-cloud.js；這支會等 WBCloud 出現，沒有就當沒登入）
 *   2. 列印頁頁尾放一個空元素：<span data-wb-buyer></span>
 *      列印前（和登入狀態變了時）這裡會填「購買者：ab***@gmail.com・限本人使用」；沒買或沒登入填「牛夫子數學・限購買者本人使用」。
 *      信箱遮罩和入口（worker/gate/gate.js maskEmail）同一個格式：帳號前 2 字＋***＋@網域（帳號只有 1～2 字時留第 1 字＋*）。
 *      完整版頁面另有入口在頁尾寫的同一行（[data-wb-srv-buyer]），列印作答頁時只印這一行。
 *
 * 可以呼叫（都回 Promise）：
 *   WBEnt.access(ch)    → { ch, full, why, email, signedIn }（email＝遮罩過的信箱，看得到完整內容時才有）
 *                         why：open（還沒上鎖，全部開放）／chapter（買了這章）／tmp（付款後臨時開通 24 小時，T-261217-pd5）／plan（方案含全站講義）／free（登入了但沒買）／guest（沒登入）
 *                         tmp 時另有 until（到期時間，毫秒）；臨時開通只能線上看、不能列印
 *   WBEnt.canPrint(ch)  → true／false（作答頁、簡答頁的列印鈕可以先問這個；還沒上鎖時一律 true）
 *                         2026-11-24 老師裁定甲：進階會員（why＝plan）只能線上看，列印／下載 PDF 只限單章買斷的章 → plan 回 false
 *   WBEnt.printDeny(ch) → 不能列印時要給的一句話（""＝可以列印）；教材部的列印鈕擋下時請顯示這句
 *   WBEnt.buyerLine(ch) → 頁尾那一行字
 * 事件：document 上會發 "wb-ent"（detail＝access 的結果），登入、登出後再發一次。
 *
 * 鎖頭（plans.js 的 WB_HANDOUT.lock 要是 true 才會鎖；預設 false＝照舊全部開放）：
 *   講義頁、詳解本：第 freeSec 節之後的內容藏起來，換成說明卡片（2026-11-13 起單章購買還沒上線，卡片只說明開放給哪些方案、連到方案頁）。
 *   練習本：L1 開放試做，L2 以後藏起來。站長帳號一律全開。
 *   window.WB_ENT_LOCKED＝鎖住的錨點（data-anchor／id），給講義教練與搜尋用。
 *   這是畫面上的鎖。2026-11-19 起詳解本、練習本、產生器、說明 JSON 真的擋了：網站上只有試閱版（tools/gate_build.py 切），
 *   完整版要有通行證才拿得到（worker/gate/gate.js；這支登入後自動去拿，見 syncPass）。講義主頁第二段再擋。
 * 頁面可以在 <body> 加 data-wb-ch="g11a-ch03" 指定章；沒加就從網址 handouts/{章}/ 判斷。 */
(function () {
  "use strict";
  /* plans.js 載不到時（11-20 老師 IG 實測偶發）：頁上有切掉記號（試閱版）就一律當上鎖，照樣畫頁首條和鎖頭卡，不可以安靜留白 */
  var CFG = function () { return window.WB_HANDOUT || { lock: !!document.querySelector("[data-wb-cut]"), freeSec: 1, fullPlans: [] }; };
  /* 等太久就先用後備值（登入模組、查方案、查訂單都可能在 IG／FB 內嵌瀏覽器裡卡住不回） */
  function within(p, ms, fb) {
    return new Promise(function (res) {
      var done = false, t = setTimeout(function () { if (!done) { done = true; res(fb); } }, ms);
      Promise.resolve(p).then(function (v) { if (!done) { done = true; clearTimeout(t); res(v); } }, function () { if (!done) { done = true; clearTimeout(t); res(fb); } });
    });
  }
  var SLOW = {};   /* 這次判斷卡住、用了後備值的地方（auth／plan／plans） */
  function appName() { try { return window.WBCloud && WBCloud.inAppBrowser && WBCloud.inAppBrowser() ? WBCloud.inAppName() : "browser"; } catch (e) { return "browser"; } }
  var CH = function () { return window.WB_CHAPTERS || {}; };

  function chapterOf(path) {
    var b = document.body && document.body.getAttribute("data-wb-ch");
    if (b) return b;
    var m = /\/handouts\/([a-z0-9-]+)\//i.exec(path || location.pathname);
    return m ? m[1] : null;
  }
  /* 純判斷（測試用）：info = { signedIn, plan, active, chapters }；cfg = WB_HANDOUT */
  function decide(info, ch, cfg) {
    cfg = cfg || CFG(); info = info || {};
    var name = (info.chapters && info.chapters[ch] && info.chapters[ch].name) || "";
    var own = info.chapters && info.chapters[ch];
    if (own && own.tmp) {   /* 臨時開通：方案本來就含全部講義的人照方案算（不會比原本少） */
      if (cfg.lock && info.active && (cfg.fullPlans || []).indexOf(info.plan) >= 0) return { full: true, why: "plan", name: "" };
      return { full: true, why: "tmp", name: name, until: own.until || 0 };
    }
    if (own) return { full: true, why: "chapter", name: name };
    if (!cfg.lock) return { full: true, why: "open", name: "" };   /* 還沒上鎖排在方案前面：不然進階會員反而不能印（Gemini R-1124-12 第 3 點） */
    if (info.active && (cfg.fullPlans || []).indexOf(info.plan) >= 0) return { full: true, why: "plan", name: "" };
    return { full: false, why: info.signedIn ? "free" : "guest", name: "" };
  }
  /* 頁尾購買者：遮罩信箱（11-19 老師「統一印信箱吧」）。cleanName 留著給別的地方用 */
  function maskEmail(em) {
    var m = /^([^@]{1,64})@(.+)$/.exec(String(em == null ? "" : em).trim().toLowerCase());
    if (!m) return "";
    return (m[1].length <= 2 ? m[1].charAt(0) + "*" : m[1].slice(0, 2) + "***") + "@" + m[2];
  }
  function cleanName(v) {
    var t = String(v == null ? "" : v).replace(/[<>"'`\\]/g, "").replace(/\s+/g, " ").trim().slice(0, 20);
    return /@|https?:|www\./i.test(t) ? "" : t;
  }
  function lineFor(r) {
    var e = r && r.full && r.why !== "open" && r.email ? String(r.email).replace(/[<>"'`\\]/g, "") : "";
    return e ? "購買者：" + e + "・限本人使用" : "牛夫子數學・限購買者本人使用";
  }

  /* 等 WBCloud（handout-chat.js 會動態載入）。先等 8 秒：還沒來就先當沒登入畫一次，但繼續等（最多 2 分鐘）；
   * 一來就訂閱登入事件、重新判斷（T-261113-08：平面向量頁很大，登入模組 9 秒多才到，原本逾時後就不再理會，付費會員會被鎖住） */
  var cloudP = null, cloudC = null, subscribed = false;
  function watchCloud() {
    var t0 = Date.now();
    (function poll() {
      if (window.WBCloud && WBCloud.ready) return WBCloud.ready.then(function (ok) { if (ok) gotCloud(WBCloud); }, function () {});
      if (Date.now() - t0 > 120000) return;
      setTimeout(poll, 300);
    })();
  }
  function gotCloud(C) {
    var late = !cloudC; cloudC = C; cloudP = Promise.resolve(C);
    if (!subscribed && C.onAuth) { subscribed = true; C.onAuth(function () { run(); }); }   /* onAuth 會馬上呼叫一次＝重新判斷 */
    else if (late) run();
  }
  function cloud() {
    if (cloudP) return cloudP;
    return new Promise(function (res) {
      var t0 = Date.now();
      (function poll() {
        if (cloudC) return res(cloudC);
        /* 登入模組出現了也只等到 8 秒（原本無限等 Firebase 啟動；IG 裡卡住時頁首條、鎖頭卡都不畫）。之後才好的話 gotCloud 會重新判斷 */
        if (window.WBCloud && WBCloud.ready) return within(WBCloud.ready.then(function (ok) { return ok ? WBCloud : null; }), Math.max(1000, 8000 - (Date.now() - t0)), "slow")
          .then(function (C) { if (C === "slow") { SLOW.auth = 1; C = null; } res(C); });
        if (Date.now() - t0 > 8000) return res(null);
        setTimeout(poll, 150);
      })();
    });
  }
  function access(ch) {
    ch = ch || chapterOf();
    return cloud().then(function (C) {
      var u = C && C.user ? C.user() : null;
      if (!C || !u) return Object.assign({ ch: ch, signedIn: false }, decide({ signedIn: false }, ch));
      /* 站長（老師本人）一律看得到全部 */
      var adm = C.claims ? within(C.claims().then(function (c) { return !!(c && c.admin); }, function () { return false; }), 8000, false) : Promise.resolve(false);
      return adm.then(function (isAdmin) {
        if (isAdmin) return { ch: ch, signedIn: true, full: true, why: "admin", name: "", email: maskEmail(u.email) };
        /* 最後審核中的章只給站長（老師 11-20「會員和班級也先擋」）：會員、單章授權都當沒買（入口 gate.js 也照這樣擋） */
        if ((CH()[ch] || {}).review) return { ch: ch, signedIn: true, full: false, why: "free", name: "" };
        return within(C.plan(), 10000, null).then(function (pl) {
        if (!pl) { SLOW.plan = 1; return Object.assign({ ch: ch, signedIn: true, email: maskEmail(u.email) }, decide({ signedIn: true }, ch)); }
        var r = decide({ signedIn: true, plan: pl.plan, active: pl.active, chapters: pl.chapters || {} }, ch);
        r.email = maskEmail(u.email);   /* 沒買也帶：頁首條顯示「已登入：ab***@gmail.com」（老師 11-20）；列印頁尾 lineFor 只在 full 時用 */
        return Object.assign({ ch: ch, signedIn: true }, r);
        });
      });
    });
  }

  /* ── 頁尾購買者（遮罩信箱） ── */
  var last = null;
  function fillBuyer(r) {
    var t = lineFor(r);
    Array.prototype.forEach.call(document.querySelectorAll("[data-wb-buyer]"), function (el) { el.textContent = t; });
    return t;
  }

  /* ── 鎖頭（WB_HANDOUT.lock） ── */
  function depth() { return /\/handouts\/[^/]+\//.test(location.pathname) ? "../../" : ""; }
  function buyUrl(ch) { return depth() + "handout-buy.html" + (ch ? "#" + ch : ""); }
  /* 去登入：直接開帳號頁登入框，登入後回到這一頁（老師 11-19 實測：原本會跳新訪客快篩） */
  function loginUrl() { return depth() + "wrongbook.html?next=" + encodeURIComponent(location.pathname + location.search + location.hash) + "#settings"; }
  /* 2026-11-13（T-261113-08）只說明開放給哪些方案；2026-11-20 單章買斷 249 上線：卡片多一個「買這一章」（連購買頁） */
  /* 「大考衝刺方案」字樣只在學測模式出現（老師：學測相關還沒覆核前都先關；R-1119-04 第 8 條）。2026-11-23 起大考衝刺不含全部講義（老師裁定；fullPlans 只剩進階），學測模式才出現的「大考衝刺方案都能看」字樣 11-24 照老師裁定刪掉 */
  function gsat() { return !!window.WB_GSAT_MODE; }
  function lockCard(ch, why, what, free) {
    var d = document.createElement("div"), c = CH()[ch], price = c && !c.soon && c.price;  /* soon：單章購買還沒開放，照舊只寫會員方案 */
    var sp = "";   /* 2026-11-24 老師裁定：大考衝刺不含全部講義，學測模式也不再寫「、大考衝刺方案」 */
    d.className = "wb-ent-lock"; d.setAttribute("data-wb-ent-lock", "1");
    if (!c) {   /* plans.js 沒載到、不知道這章的價格：不寫價格也不寫「即將開放」，只說要買、給方案頁和登入 */
      d.innerHTML = "<b>" + esc(what || "後面的內容") + "要購買才看得到</b><p>" + esc(free) + "可以免費試看。</p>" +
        '<a href="' + depth() + 'pricing.html">看方案</a>' + (why === "guest" ? ' <a class="soft" href="' + loginUrl() + '">去登入</a>' : "");
      return d;
    }
    d.innerHTML = "<b>" + esc(what || "後面的內容") + (price ? "要買這一章，或加入進階會員" + sp + "才看得到" : "目前只開放給進階會員") + "</b>" +
      "<p>" + esc(free) + "可以免費試看。" + (price ? "這一章 NT$" + price + " 一次買斷、可列印（完整講義、詳解本、練習本、雲端講義教練整章 200 次）；或加入進階會員" + sp + "，訂閱期間線上看全部講義（列印限單章買斷）。"
        : "要看完整內容（全部小節、詳解本、練習本），請加入進階會員。") +
      (why === "guest" ? "已經買過或是進階會員？按「去登入」，登入後會自動回到這一頁。" : "") + "</p>" +
      (price ? '<a href="' + buyUrl(ch) + '">買這一章 NT$' + price + "</a> " : "") +
      '<a' + (price ? ' class="soft"' : "") + ' href="' + depth() + 'pricing.html">看方案</a>' + (why === "guest" ? ' <a class="soft" href="' + loginUrl() + '">去登入</a>' : "") +
      (price && /\bLine\/|FBAN|FBAV|Instagram/i.test(navigator.userAgent || "") ? '<p class="wb-ent-inapp">' + (why === "guest" ? "在這裡就能買：按上面的「去登入」，用 Email 信箱收 6 位數字登入。買過的人用原本的信箱登入就看得到。" : "在這裡就能買：按上面的「買這一章 NT$" + price + "」。") + "</p>" : "") +
      (price ? '<details class="wb-ent-stuck"><summary>買了還是鎖著？</summary><p>照順序檢查：① 老師開通了嗎：按「我付好了」之後，老師會在 24 小時內對帳開通（到方案頁「我的訂單」看是不是變成「已開通」），開通後重新整理這一頁。② 登入的是同一個帳號嗎：現在登入的 Email 要和訂單視窗上寫的一樣（常見的情況是家長用自己的帳號下單，孩子用另一個帳號登入）。都確認過還是鎖著，請用 LINE @091pqdcd 找老師。</p></details>' : "");
    return d;
  }
  /* 試閱版頁首條（R-1119-04 第 1 條，11-20）：推廣連結都落在講義頁，首屏就要看到「第 1 節免費、整章 249」和登入。
   * 只給看到試閱版的人；買了、會員、站長不出現（gate() 先 unlockAll 會拿掉）。九上圓還沒開賣（soon）：不寫價格，只給會員登入 */
  /* 查不到登入或購買狀態（11-20 老師 IG 實測：偶發頁首條、鎖頭卡都不見）：照沒登入／沒買畫，再加這一句和「重新整理」 */
  function slowHtml(r) {
    if (!r || !r.slow) return "";
    return '<p class="wb-ent-slow">' + (r.signedIn ? "讀不到你的購買紀錄。" : "讀不到你的登入狀態。") + '請按「重新整理」再試一次。' +
      ' <a class="soft" href="#" data-wb-ent-reload="1">重新整理</a></p>';
  }
  function ordersUrl() { return depth() + "pricing.html#myOrders"; }
  /* 頁首條（老師 11-20「三點都照做」）：已登入沒買 → 多一行「已登入：ab***@gmail.com・換帳號」（不放登出）；
   * 有這一章還沒完成的訂單 → 改寫訂單那句＋「去我的訂單」；已買 → 不畫（gate 不會呼叫）。查訂單失敗就照「已登入沒買」 */
  var barFree = "第 1 節";
  function topBar(r, free, order) {
    barFree = free;
    var ch = r.ch, why = r.why, c = CH()[ch], price = c && !c.soon && c.price, guest = why === "guest";
    var old = document.querySelector("[data-wb-ent-bar]"); if (old) old.remove();
    var d = document.createElement("div"); d.className = "wb-ent-bar"; d.setAttribute("data-wb-ent-bar", "1");
    var txt = !c ? "<b>" + esc(free) + (free === "L1" ? " 免費" : "免費試讀") + "</b>"   /* plans.js 沒載到：不寫價格 */
      : price ? "<b>" + esc(free) + (free === "L1" ? " 免費" : "免費試讀") + "</b><span>｜整章 NT$" + price + " 一次買斷</span>"
      : "<b>" + esc(free) + (free === "L1" ? " 免費" : "免費試讀") + "</b><span>｜完整版給進階會員（單章購買即將開放）</span>";
    var btn = (price ? '<a href="' + buyUrl(ch) + '">看怎麼買</a>' : "") +
      (guest ? '<a class="soft" href="' + loginUrl() + '">' + (price ? "已買過？登入" : "會員登入") + "</a>" : "");
    if (order && order.st === "new") { txt = "<b>你有一筆這一章的訂單還沒完成（" + esc(order.code) + "）</b>"; btn = '<a href="' + ordersUrl() + '">去我的訂單</a>'; }
    else if (order && order.st === "paid") { txt = "<b>已收到你的付款通知</b><span>，老師 24 小時內開通（" + esc(order.code) + "）</span>"; btn = '<a class="soft" href="' + ordersUrl() + '">看我的訂單</a>'; }
    var me = r.signedIn && r.email ? '<p class="wb-ent-me">已登入：' + esc(r.email) + '・<a href="' + loginUrl() + '">換帳號</a></p>' : "";
    d.innerHTML = '<p>' + txt + "</p>" + (btn ? '<p class="wb-ent-bar-b">' + btn + "</p>" : "") + me + slowHtml(r);
    var wrap = document.querySelector(".wrap") || document.body;
    wrap.insertBefore(d, wrap.firstChild);
  }
  /* 鎖頭卡最上面的訂單提示（和頁首條同一句） */
  function lockOrder(order) {
    var card = document.querySelector("[data-wb-ent-lock]:not([data-wb-ent-wait])"); if (!card || !order) return;
    var x = card.querySelector(".wb-ent-order"); if (x) x.remove();
    x = document.createElement("p"); x.className = "wb-ent-order";
    x.innerHTML = order.st === "new"
      ? "<b>你有一筆這一章的訂單還沒完成（" + esc(order.code) + "）</b>付完了請到「我的訂單」按「我付好了」；還沒付可以在那裡繼續付款。<br><a href=\"" + ordersUrl() + "\">去我的訂單</a>"
      : "<b>已收到你的付款通知（" + esc(order.code) + "）</b>老師 24 小時內開通，開通後重新整理這一頁就看得到。<br><a class=\"soft\" href=\"" + ordersUrl() + "\">看我的訂單</a>";
    card.insertBefore(x, card.firstChild);
  }
  /* 已登入沒買、這章有價格：查「我的訂單」（和方案頁同一支，不花 AI 費用）。6 秒沒回或失敗 → 不動（維持「已登入」那條） */
  function orderCheck(r, my) {
    var c = CH()[r.ch]; if (!r.signedIn || r.full || !c || c.soon || !c.price || !c.key || !cloudC || !cloudC.pay) return;
    within(cloudC.pay("mine"), 6000, null).then(function (d) {
      if (my !== runSeq || !d || !d.orders) return;
      var mine = d.orders.filter(function (o) { return o && o.item === c.key && (o.st === "new" || o.st === "paid"); })
        .sort(function (a, b) { return (a.st === "paid" ? 0 : 1) - (b.st === "paid" ? 0 : 1) || (b.paidAt || b.t || 0) - (a.paidAt || a.t || 0); })[0];
      if (!mine) return;
      topBar(r, barFree, mine); lockOrder(mine);
    });
  }
  /* 試閱版一打開就先放這張（判斷完 gate() 會換掉），不再等登入模組回來才畫 */
  function pendingCard() {
    var cut = document.querySelector("[data-wb-cut]"); if (!cut || cut.hasAttribute("data-review") || document.querySelector("[data-wb-ent-lock]")) return;
    var d = document.createElement("div"); d.className = "wb-ent-lock"; d.setAttribute("data-wb-ent-lock", "1"); d.setAttribute("data-wb-ent-wait", "1");
    d.innerHTML = "<b>正在確認你的登入和購買狀態…</b>";
    cut.parentElement.insertBefore(d, cut);
  }
  document.addEventListener("click", function (e) {
    var a = e.target && e.target.closest ? e.target.closest("[data-wb-ent-reload]") : null; if (!a) return;
    e.preventDefault(); location.reload();
  });
  /* 講義上的「錯題本」連結帶年段（R-1119-04 第 7 條）：高中章 ?level=hs、國中章 ?level=jh。
   * 連結有的是 handout-chat.js 晚點才畫的（正本在高中教材部），所以在按下去（或鍵盤選到）的那一刻補參數，不改它的檔案 */
  function levelOf() { var c = CH()[chapterOf() || ""]; return c && (c.lv === "hs" || c.lv === "jh") ? c.lv : ""; }
  function addLevel(a) {
    var lv = levelOf(), h = a && a.getAttribute && a.getAttribute("href"); if (!lv || !h || /[?&]level=/.test(h)) return;
    var u; try { u = new URL(h, location.href); } catch (e) { return; }
    if (!/\/wrongbook\.html$/.test(u.pathname)) return;
    if (u.origin !== location.origin && u.hostname !== "wrongbook.niufutzu.com") return;
    var i = h.indexOf("#"), base = i < 0 ? h : h.slice(0, i), hash = i < 0 ? "" : h.slice(i);
    a.setAttribute("href", base + (base.indexOf("?") < 0 ? "?" : "&") + "level=" + lv + hash);
  }
  function fixLevels() { Array.prototype.forEach.call(document.querySelectorAll('a[href*="wrongbook.html"]'), addLevel); }
  ["pointerdown", "focusin", "click", "auxclick", "contextmenu"].forEach(function (t) {
    document.addEventListener(t, function (e) { var a = e.target && e.target.closest ? e.target.closest("a[href]") : null; if (a) addLevel(a); }, true);
  });
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function topOf(el, root) { while (el.parentElement && el.parentElement !== root) el = el.parentElement; return el; }
  function hideFrom(start, root) {
    var el = topOf(start, root), n = 0;
    for (var x = el; x; x = x.nextElementSibling) {
      if (/^(SCRIPT|STYLE|TEMPLATE)$/.test(x.tagName) || x.hasAttribute("data-wb-ent-lock")) continue;
      x.setAttribute("data-wb-locked", "1"); x.hidden = true; n++;
    }
    return el;
  }
  function unlockAll() {
    Array.prototype.forEach.call(document.querySelectorAll("[data-wb-locked]"), function (x) { x.hidden = false; x.removeAttribute("data-wb-locked"); });
    Array.prototype.forEach.call(document.querySelectorAll("[data-wb-ent-lock], [data-wb-ent-bar]"), function (x) { x.remove(); });
    document.documentElement.classList.remove("wb-ent-locked");
    window.WB_ENT_LOCKED = {};
  }
  /* ── 真的擋（做法 B，2026-11-19）：網站上的詳解本、練習本是「試閱版」（tools/gate_build.py 切的，後面真的沒有東西），
   * 切掉的地方有 <div data-wb-cut>。登入後跟入口（worker/gate/gate.js）拿 1 天的通行證，有買的重新整理一次就拿到完整版。
   * 只在正式網址做（本機、pages.dev 沒有入口程式，只有試閱版）。 */
  var GATE_HOSTS = ["wrongbook.niufutzu.com"];
  var REVIEW_TEXT = "這一章最後審核中，敬請期待";
  /* 審核中的章先給幾個免費、已上線的去處（圈選表甲 2，老師 11-24「甲區都做」）：國三的人點進來不會空手走 */
  var JHX = "https://paul3189.github.io/Niufutzu-jh-math/";
  var REVIEW_LINKS = {
    "g9a-ch02": [
      ["圓的工具地圖", JHX + "branch.html?d=circle&wb=index", 1],
      ["圓的直覺道場", JHX + "reflex.html?kp=circle.parts,circle.angle,circle.tangent,circle.arc&wb=index", 1],
      ["國三 3 分鐘弱點快篩", "wrongbook.html?level=jh&diag=1#today=diag", 0]
    ]
  };
  function reviewCard(ch) {
    var d = document.createElement("div"); d.className = "wb-ent-lock"; d.setAttribute("data-wb-ent-lock", "1");
    var go = (REVIEW_LINKS[ch] || []).map(function (x) {
      return '<a class="wb-ent-btn" href="' + (x[2] ? x[1] : depth() + x[1]) + '"' + (x[2] ? ' target="_blank" rel="noopener"' : "") + ">" + x[0] + " →</a>";
    }).join("");
    d.innerHTML = "<b>" + REVIEW_TEXT + "</b>" +
      (go ? '<p>先用這幾個免費工具準備這一章：</p><p class="wb-ent-go">' + go + "</p>" : "") +
      '<p><a class="soft" href="' + depth() + 'index.html">回錯題本首頁</a></p>';
    return d;
  }
  function gateOn() { return GATE_HOSTS.indexOf(location.hostname) >= 0 || !!window.WB_GATE_TEST; }
  function variant() { var m = document.querySelector('meta[name="wb-variant"]'); return m ? m.getAttribute("content") : ""; }
  function passInfo() {
    var m = /(?:^|;\s*)wbg_i=([^;]*)/.exec(document.cookie || ""); if (!m || !m[1]) return null;
    var p = decodeURIComponent(m[1]).split(".");
    return { u: p[0], x: +p[1] || 0, c: p[2] === "*" ? "*" : (p[2] ? p[2].split("~") : []), t: p[3] ? p[3].split("~") : [] };
  }
  function passCovers(p, ch) { return !!p && (p.c === "*" || p.c.indexOf(ch) >= 0); }
  var passBusy = null, passFresh = false, passDev = null;   /* passDev：入口說這台裝置超過上限（T-261217-pd5） */   /* passFresh：這次是剛拿到的新通行證（講義主頁要重新整理一次，說明 JSON 才會換成完整版） */
  function ensurePass(C, u, force) {
    var p = passInfo();
    if (!u) return p ? fetch("/__gate/out", { method: "POST", credentials: "same-origin" }).then(function () { return null; }, function () { return null; }) : Promise.resolve(null);
    if (!force && p && p.u === u.uid && p.x * 1000 - Date.now() > 3 * 3600e3) return Promise.resolve(p);   /* 同一個帳號、還有 3 小時以上：不用再拿 */
    if (passBusy) return passBusy;
    passBusy = (C.idToken ? C.idToken() : Promise.resolve(null)).then(function (t) {
      if (!t) return passInfo();
      if (C.devId) try { C.devId(); } catch (e) {}   /* 先確定裝置碼 cookie 在（入口讀 wbg_d） */
      return fetch("/__gate", { method: "POST", credentials: "same-origin", headers: { Authorization: "Bearer " + t } }).then(function (res) {
        passFresh = true;
        return res.json().then(function (j) { passDev = j && j.dev && j.dev.full ? j.dev : null; }, function () { passDev = null; }).then(passInfo);
      });
    }).catch(function () { return passInfo(); }).then(function (x) { passBusy = null; return x; });
    return passBusy;
  }
  /* 同一頁 30 秒內只自動重新整理一次（入口壞了也不會一直重整） */
  function reloadOnce(dir) {   /* dir：to-full／to-free 分開算（剛換完整版又馬上登出，也要能換回試閱版） */
    var k = "wbg_rl:" + (dir || "") + ":" + location.pathname, t = 0;
    try { t = +sessionStorage.getItem(k) || 0; } catch (e) {}
    if (Date.now() - t < 30000) return false;
    try { sessionStorage.setItem(k, String(Date.now())); } catch (e) {}
    location.reload(); return true;
  }
  function syncPass(ch, r) {
    if (!gateOn()) return;
    cloud().then(function (C) {
      if (!C || !(C.mode && C.mode())) return;   /* 登入狀態還沒確定：先不動（不然付費會員會被當成登出） */
      /* 剛開通的人（協調 11-19 第 3 點）：手上的通行證是開通前拿的、不含這章，但帳號已經看得到 → 這次重新拿（開通會清 Worker 的方案快取，馬上生效） */
      var u = C.user(), p0 = passInfo(), force = !!(u && r.full && p0 && p0.u === u.uid && (!passCovers(p0, ch) ||
        (r.why === "chapter" && (p0.t || []).indexOf(ch) >= 0)));   /* 臨時開通轉正式：換一張可以印的通行證（T-261217-pd5） */
      ensurePass(C, u, force).then(function (p) {
        var v = variant();
        if (v === "free" && passCovers(p, ch) && (r.full || !(CH()[ch] || {}).review) && reloadOnce("to-full")) return;   /* 有買、手上是試閱版 → 換完整版（審核中的章只有站長換：上線前的舊通行證入口已經擋了，不白重整） */
        if (v === "full" && !passCovers(p, ch) && reloadOnce("to-free")) return;  /* 登出或換了沒買的帳號 → 換回試閱版 */
        /* 還沒切試閱版的頁（講義主頁，第二段才切）：頁面一開就讀了說明 JSON，剛拿到通行證時讀到的是試閱版 → 重新整理一次換完整版，
           不然第 2 節以後的按鈕會改問雲端、白扣次數 */
        if (!v && passFresh && passCovers(p, ch) && document.querySelector('script[src*="handout-chat.js"]') && reloadOnce("to-full")) return;
        if (passDev && r.full && !passCovers(p, ch)) { devCard(passDev); return; }
        if (v === "free" && r.full) waitCard(true);
      });
    });
  }
  function waitCard(failed) {
    var cut = document.querySelector("[data-wb-cut]"); if (!cut) return;
    var d = document.querySelector("[data-wb-ent-wait]");
    if (!d) { d = document.createElement("div"); d.className = "wb-ent-lock"; d.setAttribute("data-wb-ent-lock", "1"); d.setAttribute("data-wb-ent-wait", "1"); cut.parentElement.insertBefore(d, cut); }
    d.innerHTML = failed
      ? "<b>完整內容暫時打不開</b><p>你的帳號看得到這一章，但完整內容沒有載入成功。請過一下再重新整理這一頁；還是不行，請用 LINE @091pqdcd 找老師。" +
        (gateOn() ? "" : "（請用 wrongbook.niufutzu.com 這個網址開講義）") + "</p>"
      : "<b>正在打開完整內容…</b><p>你的帳號看得到這一章，頁面會自動重新整理一次。</p>";
  }
  /* 試閱版（第二段，11-19）：目錄、頁內連結、網址 #錨點 指到被切掉的節 → 捲到鎖頭卡並閃一下，不要沒反應 */
  function toLock() {
    var c = document.querySelector("[data-wb-ent-lock]"); if (!c) return false;
    c.scrollIntoView({ block: "center", behavior: "smooth" });
    keepLock();
    c.classList.remove("wb-ent-flash"); void c.offsetWidth; c.classList.add("wb-ent-flash");
    return true;
  }
  /* 捲過去之後版面可能還在長（公式排版、題卡產生、教練按鈕），購買卡會被擠出畫面（T-261130-two）：
   * 之後 12 秒內每 0.4 秒看一次，捲動停了、卡不在畫面才再捲；學生自己動過（滾輪、觸控、按鍵、點擊）就不再碰 */
  var keepT = null;
  function keepLock() {
    if (keepT) keepT();
    var EV = ["wheel", "touchstart", "keydown", "mousedown"], t0 = Date.now(), lastY = null, seen = false, h = null;
    function stop() { clearInterval(h); EV.forEach(function (e) { window.removeEventListener(e, stop, true); }); if (keepT === stop) keepT = null; }
    keepT = stop;
    EV.forEach(function (e) { window.addEventListener(e, stop, { capture: true, passive: true }); });
    h = setInterval(function () {
      var c = document.querySelector("[data-wb-ent-lock]"), y = window.pageYOffset;
      if (!c || Date.now() - t0 > 12000) { stop(); return; }
      if (seen && lastY !== null && y < lastY - 50) { userMoved = true; stop(); return; }   /* 到過購買卡之後往上走＝學生拖捲軸（拖捲軸沒有滑鼠事件）；版面長高只會讓位置變大 */
      var still = y === lastY; lastY = y;
      if (!still) return;   /* 還在捲，不打斷 */
      var r = c.getBoundingClientRect();
      if (r.bottom < 60 || r.top > window.innerHeight - 60) { c.scrollIntoView({ block: "center", behavior: "instant" }); lastY = window.pageYOffset; }
      seen = true;
    }, 400);
  }
  function cutTarget(id) { return !!id && !document.getElementById(id) && !!document.querySelector("[data-wb-cut]"); }
  document.addEventListener("click", function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[href^="#"]') : null; if (!a) return;
    var id = ""; try { id = decodeURIComponent(a.getAttribute("href").slice(1)); } catch (x) {}
    if (cutTarget(id) && toLock()) { e.preventDefault(); e.stopPropagation(); }
  }, true);
  function hashToLock() { var id = ""; try { id = decodeURIComponent(location.hash.slice(1)); } catch (x) {} if (cutTarget(id)) setTimeout(function () { if (!userMoved) toLock(); }, 300); }
  /* 開頁後學生自己動過，就不再自動捲（gate 會再跑一次、登入完成也會再觸發）；點了頁內連結換錨點算新的一次 */
  var userMoved = false;
  ["wheel", "touchstart", "keydown", "mousedown"].forEach(function (e) { window.addEventListener(e, function () { userMoved = true; }, { capture: true, passive: true }); });
  window.addEventListener("hashchange", function () { userMoved = false; hashToLock(); });
  function gate(r) {
    unlockAll();
    var cut = document.querySelector("[data-wb-cut]");
    if (cut) {   /* 試閱版：後面本來就沒有東西，鎖頭卡放在切掉的地方 */
      if (r.full) { waitCard(false); return; }
      if (cut.hasAttribute("data-review")) {   /* 最後審核中的章（老師 11-20：九上圓還沒審，不開放試讀）：網站上沒有內文，只放這一句 */
        cut.parentElement.insertBefore(reviewCard(r.ch), cut);
        document.documentElement.classList.add("wb-ent-locked");
        window.WB_ENT_LOCKED = {};
        return;
      }
      var lc = lockCard(r.ch, r.why, cut.getAttribute("data-what") || "", cut.getAttribute("data-free") || "");
      if (r.slow) lc.insertAdjacentHTML("afterbegin", slowHtml(r));
      cut.parentElement.insertBefore(lc, cut);
      topBar(r, cut.getAttribute("data-free") || "第 1 節");
      document.documentElement.classList.add("wb-ent-locked");
      var lk = {}; (cut.getAttribute("data-anchors") || "").split(",").forEach(function (a) { if (a) lk[a] = 1; });
      window.WB_ENT_LOCKED = lk;
      hashToLock();
      return;
    }
    if (r.full) return;
    var cfg = CFG(), root = document.querySelector(".wrap") || document.body, first = null, what = "";
    var secs = root.querySelectorAll("h2.sec2"), tiers = root.querySelectorAll("section.tier"), free = "";
    /* 講義、詳解本：第 1 節試看（詳解本原設計沒有，比照講義，協調 11-13）；練習本：L1 試做 */
    if (secs.length > (cfg.freeSec || 1)) { first = secs[cfg.freeSec || 1]; what = "第 " + ((cfg.freeSec || 1) + 1) + " 節以後"; free = "第 1 節"; }
    else if (tiers.length > 1) { first = tiers[1]; what = "L2～L5"; free = "L1"; }
    if (!first) return;
    var top = hideFrom(first, root);
    var lc2 = lockCard(r.ch, r.why, what, free);
    if (r.slow) lc2.insertAdjacentHTML("afterbegin", slowHtml(r));
    top.parentElement.insertBefore(lc2, top);
    topBar(r, free);
    document.documentElement.classList.add("wb-ent-locked");
    /* 鎖住的段落清單（給講義教練：鎖住的錨點不回答；搜尋跳到鎖住的段落時顯示卡片） */
    var locked = {};
    Array.prototype.forEach.call(root.querySelectorAll("[data-wb-locked] [data-anchor], [data-wb-locked][data-anchor], [data-wb-locked] [id], [data-wb-locked][id]"), function (x) {
      var a = x.getAttribute("data-anchor") || x.id; if (a) locked[a] = 1;
    });
    window.WB_ENT_LOCKED = locked;
  }
  function css() {
    if (document.getElementById("wb-ent-css")) return;
    var s = document.createElement("style"); s.id = "wb-ent-css";
    s.textContent = ".wb-ent-lock{margin:24px 0;padding:18px 20px;border:2px solid #e3b98f;border-radius:16px;background:#fff8f0;line-height:1.8}" +
      ".wb-ent-lock b{display:block;font-size:1.05rem;color:#5c222b}.wb-ent-lock p{margin:6px 0 10px}" +
      ".wb-ent-lock a{display:inline-block;padding:6px 16px;border-radius:999px;background:#5c222b;color:#fff!important;text-decoration:none!important;font-weight:700;margin:2px 6px 2px 0}" +
      ".wb-ent-lock a.soft{background:#fff;color:#5c222b!important;border:1.5px solid #5c222b}" +
      "[data-wb-locked]{display:none!important}" +   /* 講義的 .sec2 等有自己的 display，hidden 蓋不過 */
      ".wb-ent-stuck{margin-top:10px;font-size:.92rem}.wb-ent-stuck summary{cursor:pointer;font-weight:700;color:#5c222b}.wb-ent-inapp{border:2px solid #e0a84a;background:#fff8e6;border-radius:12px;padding:8px 12px}" +
      "@keyframes wbEntFlash{0%{box-shadow:0 0 0 0 rgba(227,185,143,.9)}100%{box-shadow:0 0 0 14px rgba(227,185,143,0)}}.wb-ent-flash{animation:wbEntFlash 1.2s ease-out 2}" +
      ".wb-ent-bar{margin:10px 0 14px;padding:10px 14px;border:1.5px solid #e3b98f;border-radius:14px;background:#fff8f0;display:flex;flex-wrap:wrap;align-items:center;gap:6px 14px;line-height:1.6}" +
      ".wb-ent-bar p{margin:0}.wb-ent-bar b{color:#5c222b}.wb-ent-bar span{color:#5c222b}.wb-ent-bar-b{display:flex;flex-wrap:wrap;gap:6px}" +
      ".wb-ent-bar a{display:inline-block;padding:4px 14px;border-radius:999px;background:#5c222b;color:#fff!important;text-decoration:none!important;font-weight:700;font-size:.95rem}" +
      ".wb-ent-bar .wb-ent-me{flex-basis:100%;font-size:.88rem;color:#6b5a5d}.wb-ent-bar .wb-ent-me a{display:inline;padding:0;border:0;background:none;color:#5c222b!important;text-decoration:underline!important;font-weight:400;font-size:inherit}" +
      ".wb-ent-slow{flex-basis:100%;margin:4px 0 0!important;padding:6px 10px;border-radius:10px;background:#fdecea;color:#7a2b22;font-size:.92rem}.wb-ent-slow a{padding:2px 12px!important;font-size:.88rem!important;margin-left:4px}" +
      ".wb-ent-order{margin:0 0 10px!important;padding:8px 12px;border-radius:12px;background:#fff1c9;border:1.5px solid #e0a84a}.wb-ent-order b{font-size:1rem!important}" +
      ".wb-ent-bar a.soft{background:#fff;color:#5c222b!important;border:1.5px solid #5c222b}" +
      "@media print{.wb-ent-lock,.wb-ent-bar{display:none}}" +
      /* 進階會員看沒買斷的章：瀏覽器自己的列印（Ctrl＋P、選單「列印」）也只印出一句說明（11-24 裁定甲） */
      /* 選擇器加 :is(#…)／:not(#…) 拉高權重：要壓過講義自己的「這一頁不能直接列印」與作答頁模式（Gemini R-1124-12 第 2 點） */
      "@media print{html.wb-noprint body>:is(*,#wbnp-x){display:none!important}html.wb-noprint body:not(#wbnp-x)::before{content:\"進階會員可以線上看全部講義；列印、下載 PDF 要單章買斷這一章。單章買斷後可列印。\"!important;display:block!important;white-space:normal!important;padding:40px 20px;font-size:18px;color:#5c222b}}" +
      "@media print{html.wb-noprint-tmp body>:is(*,#wbnp-x){display:none!important}html.wb-noprint-tmp body:not(#wbnp-x)::before{content:\"" + TMP_NP + "\"!important;display:block!important;white-space:normal!important;padding:40px 20px;font-size:18px;color:#5c222b}}" +
      ".wb-ent-tmp{margin:10px 0 14px;padding:10px 14px;border:1.5px solid #8fb7e3;border-radius:14px;background:#f0f6ff;line-height:1.7}.wb-ent-tmp p{margin:0}.wb-ent-tmp b{color:#1f4f82}.wb-ent-tmp small{color:#4a5a6b}" +
      ".wb-ent-dev a,.wb-ent-dev button{display:inline-block;padding:6px 16px;border-radius:999px;background:#5c222b;color:#fff!important;border:0;font:inherit;font-weight:700;cursor:pointer;text-decoration:none!important;margin:2px 6px 2px 0}.wb-ent-dev .soft{background:#fff;color:#5c222b!important;border:1.5px solid #5c222b}" +
      "@media print{.wb-ent-tmp{display:none}}";
    document.head.appendChild(s);
  }

  /* ── 付款後臨時開通（老師 11-18 裁定④，T-261217-pd5）：頁首一條藍色說明，不擋內容 ── */
  var TMP_NP = "臨時開通期間只能線上看。老師確認付款、正式開通後就能列印。";
  function whenText(ms) {
    var d = new Date(ms), h = d.getHours(), m = String(d.getMinutes()).padStart(2, "0");
    var day = new Date(); day.setHours(0, 0, 0, 0);
    var dd = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - day) / 864e5);
    return (dd === 0 ? "今天" : dd === 1 ? "明天" : (d.getMonth() + 1) + "/" + d.getDate()) + " " + (h < 12 ? "上午 " : "下午 ") + ((h % 12) || 12) + ":" + m;
  }
  function tmpBar(r) {
    var old = document.querySelector("[data-wb-ent-tmp]"); if (old) old.remove();
    if (!r || r.why !== "tmp") return;
    var d = document.createElement("div"); d.className = "wb-ent-tmp"; d.setAttribute("data-wb-ent-tmp", "1");
    d.innerHTML = "<p><b>臨時開通中</b>：收到你的付款通知，這一章先給你看" + (r.until ? "到 <b>" + esc(whenText(r.until)) + "</b>" : " 24 小時") + "。</p>" +
      "<p><small>這段時間只能線上看，不能列印。老師對帳、正式開通後就能列印，也不會再到期；老師會在 24 小時內處理。到時間還沒開通，請用 LINE @091pqdcd 找老師。</small></p>";
    var wrap = document.querySelector(".wrap") || document.body;
    wrap.insertBefore(d, wrap.firstChild);
  }
  /* ── 同一帳號最多 2 台裝置（T-261217-pd5）：入口回 dev.full 時，這台先看試閱版，給「改用這台」 ── */
  function devCard(info) {
    var cut = document.querySelector("[data-wb-cut]"), d = document.querySelector("[data-wb-ent-wait]");
    if (!d) { d = document.createElement("div"); d.className = "wb-ent-lock"; d.setAttribute("data-wb-ent-lock", "1"); d.setAttribute("data-wb-ent-wait", "1");
      var at = cut || (document.querySelector(".wrap") || document.body).firstChild; at.parentNode.insertBefore(d, at); }
    d.classList.add("wb-ent-dev");
    var n = (info && info.max) || 2;
    d.innerHTML = info && info.why === "swap"
      ? "<b>這個帳號這個月換裝置的次數太多了</b><p>為了避免講義被借給別人用，這台先看試閱版。請在你平常用的手機、平板或電腦上看；要換成這台，請用 LINE @091pqdcd 找老師幫你重設（1 個工作天內）。</p>"
      : "<b>這個帳號已經在另外 " + n + " 台裝置上看講義</b><p>一個帳號同時最多 " + n + " 台裝置可以看。要在這台看，按「改用這台」：最久沒用的那一台之後會需要重新選。</p>" +
        '<p><button type="button" data-wb-dev-take="1">改用這台</button> <a class="soft" href="https://line.me/R/ti/p/@091pqdcd" target="_blank" rel="noopener">不是我登入的？找老師</a></p>';
  }
  function devTake(btn) {
    btn.disabled = true; btn.textContent = "切換中…";
    cloud().then(function (C) {
      if (!C || !C.idToken) throw new Error("no");
      return C.idToken().then(function (t) { return fetch("/__gate", { method: "POST", credentials: "same-origin", headers: { Authorization: "Bearer " + t, "X-WB-Take": "1" } }); });
    }).then(function () { location.reload(); }, function () { btn.disabled = false; btn.textContent = "改用這台"; });
  }
  document.addEventListener("click", function (e) {
    var b = e.target && e.target.closest ? e.target.closest("[data-wb-dev-take]") : null; if (b) { e.preventDefault(); devTake(b); }
  });
  /* 講義頁沒有載 plans.js：這支自己載（和 wb-ent.js 同一個資料夾）；載不到就照預設（不上鎖） */
  var SELF = (document.currentScript && document.currentScript.src) || "";
  /* 錯題本網站＝正式網域、pages.dev 預覽、本機測試（同 handout-chat.js 的 isWbHost）。外站（例如高中練習本 github.io）不抓 plans.js：
   * 那裡沒有 plans.js，抓了只會 404 三次（載不到還會 15 秒後重試）；不抓時照後備值判斷（頁上沒有切掉記號＝不上鎖），和現在外站看到的一樣（12-17 T-261217-pd3） */
  function isWbHost(h) {
    h = String(h == null ? "" : h).toLowerCase().replace(/\.$/, "");
    return h === "" || h === "wrongbook.niufutzu.com" || h === "niufutzu-wrongbook.pages.dev" || /\.niufutzu-wrongbook\.pages\.dev$/.test(h) ||
      h === "localhost" || /\.localhost$/.test(h) || h === "127.0.0.1" || h === "[::1]" || h === "::1";
  }
  var OFFSITE = typeof location !== "undefined" && !isWbHost(location.hostname);
  var plansP = null;
  function plans() {
    if (plansP) return plansP;
    plansP = (window.WB_HANDOUT && window.WB_CHAPTERS) || !SELF || OFFSITE ? Promise.resolve() : new Promise(function (res) {
      var sc = document.createElement("script"); sc.src = SELF.replace(/wb-ent\.js(\?.*)?$/, "plans.js$1");
      sc.onload = function () { res(); };
      sc.onerror = function () { plansP = null; SLOW.plans = 1; res(); };   /* 載不到：下次重試再載一次；這次照「上鎖」畫（CFG 的後備） */
      document.head.appendChild(sc);
    });
    return plansP;
  }
  /* 只套用最新一次判斷（T-261113-08）：頁面一載入的「還沒登入」判斷如果比登入後那次晚回來，不可以蓋掉，不然付費會員會被鎖住 */
  var runSeq = 0, retries = 0;
  function run() {
    var ch = chapterOf(); if (!ch) return;
    css();
    if (!last) pendingCard();
    var my = ++runSeq;
    SLOW = {};
    plans().then(function () { return access(ch); }).then(function (r) {
      if (my !== runSeq) return;
      if (SLOW.auth || SLOW.plan || SLOW.plans) {
        r.slow = Object.keys(SLOW).join("+");
        /* 記一筆（只記卡在哪裡＋哪個 App，不記帳號；同一天同一種只記一次） */
        if (window.WBSrc && WBSrc.fail) WBSrc.fail("ent", (SLOW.plans ? "plans" : SLOW.auth ? "auth" : "plan") + "-" + appName());
        if (retries < 2) { retries++; setTimeout(function () { if (my === runSeq) run(); }, 15000); }   /* 自動再試（最多 2 次） */
      }
      last = r; fillBuyer(r);
      document.documentElement.classList.toggle("wb-noprint", r.why === "plan");   /* 只能線上看、不能印（11-24 裁定甲） */
      document.documentElement.classList.toggle("wb-noprint-tmp", r.why === "tmp");   /* 臨時開通：同樣只能線上看（T-261217-pd5） */
      tmpBar(r);
      if (CFG().lock) { gate(r); if (r.why === "free") orderCheck(r, my); }
      fixLevels();
      try { document.dispatchEvent(new CustomEvent("wb-ent", { detail: r })); } catch (e) {}
      syncPass(ch, r);
      var dm = /[?&]cloud=mock(&|$)/.test(location.search) && /[?&]devfull=(kicked|swap)(&|$)/.exec(location.search);   /* 試用：看裝置上限的卡片長怎樣 */
      if (dm && r.full) devCard({ full: true, why: dm[1], max: 2 });
    });
  }
  window.addEventListener("beforeprint", function () { fillBuyer(last); });
  /* IG／FB 從背景切回、從上一頁回來（頁面被保留）：上次是卡住才畫的，就重新判斷一次 */
  document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible" && last && last.slow) run(); });
  window.addEventListener("pageshow", function (e) { if (e.persisted && last && last.slow) run(); });

  window.WBEnt = {
    chapterOf: chapterOf, decide: decide, isWbHost: isWbHost, cleanName: cleanName, maskEmail: maskEmail, lineFor: lineFor, buyUrl: buyUrl,
    access: access,
    canPrint: function (ch) { return access(ch).then(function (r) { return !!r.full && r.why !== "plan" && r.why !== "tmp"; }); },
    printDeny: function (ch) { return access(ch).then(function (r) { return r.full && r.why !== "plan" && r.why !== "tmp" ? "" : r.why === "tmp" ? TMP_NP : r.why === "plan" ? "進階會員可以線上看全部講義；列印、下載 PDF 要單章買斷這一章。單章買斷後可列印。" : "列印要先買這一章（單章買斷）。"; }); },
    buyerLine: function (ch) { return access(ch).then(lineFor); },
    refresh: run
  };
  if (typeof document === "undefined") return;
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", run); else run();
  /* 登入、登出後重新判斷（登入模組晚到也會接上） */
  watchCloud();
})();
