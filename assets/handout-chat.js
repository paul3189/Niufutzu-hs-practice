/* ══════════════════════════════════════════════════════════════════════════
   牛夫子可對話講義與手寫算式批改引擎（handout-chat.js）
   ──────────────────────────────────────────────────────────────────────────
   功能：
   1. 自動為講義章節、觀念框（.callout）、範例（.ex）、類題（.sim）、進階／大考題（.q）
      與詳解本（.sol）掛載知識圖譜錨點（data-anchor / data-kp / data-tool / data-prac）。
   2. 三種互動觸發：
      - 反白選取文字／公式 → 浮動工具列（問牛夫子這段｜為什麼這樣推｜這裡常錯什麼｜畫重點）
      - 段落與範例右上角一排文字按鈕（免選字即可直接問觀念、問步驟、看易錯點）
      - 範例／類題／習題內嵌「手寫算式白板＆拍算式批改」
      （2026-11-03 第三輪：介面不用 emoji，圖示見 ICONS、樣式見 handout-chat.css）（支援觸控筆／滑鼠手寫、拍照上傳、打字驗收）
   3. 蘇格拉底式講義教練抽屜：
      - 內建平面向量全章 25+ 核心觀念與題型知識庫（免登入 0 延遲 0 成本即可體驗完整蘇格拉底引導＋互動小測驗）
      - 已登入錯題本帳號時，自動升級串接雲端 Worker `POST /explain` 與 `POST /check-work`（每段落支援 5 輪追問）
      - 省成本規則（T-261103-09，老師 11-03 裁定；同日「還沒懂流程」再改）：段落按鈕與反白框選（src=btn／sel）第 1 輪一律本地回答；
        有寫好答案的追問膠囊，登入也先給本地答案。回答底下常駐「救援區」：還沒懂？請牛夫子換個講法（src=deep，雲端）、
        收進錯題本・問老師（askTodo）、範例／類題／習題才有的看這題完整詳解。雲端只走：換個講法、詳解「問這步」、
        沒有內建答案的追問、自己打字（登入、而且 WB_EXPLAIN 開了才上；3 個字以下的泛問前端先擋）。每次送 hv（講義版本）、ch、anchorId、src、askType、stepIdx，
        Worker 依此查快取（命中不扣次）。雲端檔（wrongbook-config／firebase-config／wb-cloud／wb-ai）由本檔動態載入：
        錯題本網站載得到就接雲端；高中教材原始資料夾載不到，就停在本地模式。
   4. 弱點訊號回流（jhmath.wb.explain.v1 ↔ WBPlanAlgo）：
      - 自動統計本章發問熱點與提問類型（觀念推導／步驟跳步／易錯陷阱／定義符號）
      - 同考點或同工具發問 ≥ 2 次自動標記「觀念卡點預警」，一鍵導流至分級練習本、工具地圖、架構卡與錯題本。
   ══════════════════════════════════════════════════════════════════════════ */
(function () {
  "use strict";

  var EXPLAIN_KEY = "jhmath.wb.explain.v1";
  var HL_KEY = "jhmath.wb.highlights.v1";
  var WB_HS_KEY = "jhmath.wrongbook.hs.v1";

  var CH_ID = "", CH_TITLE = "", DEFAULT_KP = "";   /* 由各章 chat-config.js 的 window.HC_CHAPTER 設定 */
  /* 講義版本號＝本檔的 ?v=（講義改版就換，雲端舊快取自然不再命中）；ASSET_BASE＝本檔所在資料夾，載雲端檔用 */
  var ME_SRC = (document.currentScript && document.currentScript.src) || "";
  var HV = (ME_SRC.match(/[?&]v=([A-Za-z0-9._-]+)/) || [])[1] || "";
  var ASSET_BASE = ME_SRC ? ME_SRC.replace(/[?#].*$/, "").replace(/[^\/]*$/, "") : "";
  /* 本章觀念摘要：送給雲端放在 system（同章固定，吃提示快取），讓模型知道這本講義的範圍與用語 */
  var CH_SUMMARY = "";   /* 章摘要、工具表、小節表、內建講解都在各章 chat-config.js（window.HC_CHAPTER；11-19 拆檔） */
  var MAP_BASE = /wrongbook\.niufutzu\.com|github\.io/.test(location.hostname || "")
    ? "https://paul3189.github.io/Niufutzu-hs-math/"
    : "../../";
  var WB_HREF = /wrongbook\.niufutzu\.com/.test(location.hostname || "")
    ? "../../wrongbook.html"
    : "https://wrongbook.niufutzu.com/wrongbook.html";
  /* 錯題本網站＝正式網域、pages.dev 預覽（含分支預覽）、本機測試；其他網域都是「外站」（例如高中練習本 paul3189.github.io，12-17 T-261217-pd3）。
   * 外站沒有錯題本帳號與雲端：教練鈕會叫已付費的會員去買、「收進錯題本」只存在外站瀏覽器裡。所以外站不畫教練、收題、作答區，
   * 不抓 wrongbook-config.js 與說明 JSON、不送人次，只在頁首放一次連到錯題本同一頁的連結。 */
  function isWbHost(h) {
    h = String(h == null ? "" : h).toLowerCase().replace(/\.$/, "");
    return h === "" || h === "wrongbook.niufutzu.com" || h === "niufutzu-wrongbook.pages.dev" || /\.niufutzu-wrongbook\.pages\.dev$/.test(h) ||
      h === "localhost" || /\.localhost$/.test(h) || h === "127.0.0.1" || h === "[::1]" || h === "::1";
  }
  var OFFSITE = !isWbHost(location.hostname);
  /* 去登入：直接開帳號頁登入框，登入後回到這一頁（老師 11-19 實測：只連 wrongbook.html，沒登入的新訪客會被帶去快篩）。
     寫法同產品部 wb-ent.js 的 loginUrl()；wrongbook.js 的 nextUrl() 只收同網站、單一 / 開頭的路徑 */
  function loginHref() {
    var u = String(WB_HREF).replace(/[?#].*$/, "");
    if (/^(https?:)?\/\//.test(u)) return u + "#settings";   /* 不在錯題本網站（例如公開站）：這一頁的路徑在錯題本上不存在，不帶 next */
    return u + "?next=" + encodeURIComponent(location.pathname + location.search + location.hash) + "#settings";
  }

  /* ── 0. 介面圖示（2026-11-03 第三輪：不用 emoji，改單色線條 SVG；線寬 1.5、round cap、繼承文字色） ── */
  function svgIc(name, body) {
    return '<svg class="ic ic-' + name + '" viewBox="0 0 16 16" aria-hidden="true" focusable="false">' + body + '</svg>';
  }
  var ICONS = {
    close: svgIc("close", '<path d="M4 4l8 8M12 4l-8 8"/>'),
    send: svgIc("send", '<path d="M2.5 8h10M9 4.5L12.5 8 9 11.5"/>'),
    arrow: svgIc("arrow", '<path d="M6 4l4 4-4 4"/>'),
    pen: svgIc("pen", '<path d="M10.5 2.5l3 3-8 8H2.5v-3z"/><path d="M9 4l3 3"/>'),
    undo: svgIc("undo", '<path d="M5.5 3.5L2.5 6.5l3 3"/><path d="M2.5 6.5H10a3.5 3.5 0 0 1 0 7H7"/>'),
    trash: svgIc("trash", '<path d="M2.5 4.5h11M6.5 4.5V3h3v1.5M4 4.5l.7 9h6.6l.7-9"/>'),
    taller: svgIc("taller", '<path d="M8 2.5v11M5.5 5L8 2.5 10.5 5M5.5 11L8 13.5 10.5 11"/>'),
    camera: svgIc("camera", '<path d="M2.5 5.5h2.5l1.2-2h3.6l1.2 2h2.5v7h-11z"/><circle cx="8" cy="9" r="2.2"/>'),
    check: svgIc("check", '<path d="M3 8.5l3.2 3L13 4.5"/>'),
    cross: svgIc("cross", '<path d="M4.5 4.5l7 7M11.5 4.5l-7 7"/>'),
    /* 11-04 框選工具列改版（T-261104-20） */
    bulb: svgIc("bulb", '<path d="M6 12.5h4M6.5 14.5h3"/><path d="M5.2 10.2A4.2 4.2 0 1 1 10.8 10.2c-.6.5-.8 1-.8 1.8H6c0-.8-.2-1.3-.8-1.8z"/>'),
    alert: svgIc("alert", '<path d="M8 2.5l6 11H2z"/><path d="M8 6.5v3.2M8 11.6v.2"/>'),
    marker: svgIc("marker", '<path d="M9.5 2.5l4 4-6 6H3.5v-4z"/><path d="M2.5 14.5h11"/>'),
    note: svgIc("note", '<path d="M2.5 2.5h11v7l-4 4h-7z"/><path d="M9.5 13.5v-4h4"/>'),
    cloud: svgIc("cloud", '<path d="M4.5 12.5a3 3 0 0 1-.4-6A4 4 0 0 1 11.8 6a3.2 3.2 0 0 1-.3 6.5z"/>'),
    eraser: svgIc("eraser", '<path d="M9.5 2.8l3.7 3.7-6.2 6.2H4.3L2.8 11.2a1 1 0 0 1 0-1.4z"/><path d="M6.2 6.1l3.7 3.7M7 12.7h6.5"/>')
  };
  /* 觸控為主的裝置（手機、平板）：框選工具列放選取區下方、便利貼用底部半屏 */
  var COARSE = !!(window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
  /* 牛夫子頭像：跟著本檔位置找 mascot/web/cow_stand.png（高中站、錯題本站都有） */
  var MASCOT_SRC = (function () {
    var s = document.currentScript && document.currentScript.src;
    if (s && /handout-chat\.js/.test(s)) return s.replace(/handout-chat\.js.*$/, "mascot/web/cow_stand.png");
    return "../../assets/mascot/web/cow_stand.png";
  })();
  function mascotImg(cls) {
    return '<img class="' + (cls || "") + '" src="' + MASCOT_SRC + '" alt="" aria-hidden="true">';
  }
  /* 按鈕暫時改字（例如「已收進錯題本」）後還原：還原用的原始內容記在 data-label，不靠比對文字 */
  function flashBtn(btn, html, ms) {
    if (!btn.hasAttribute("data-label")) btn.setAttribute("data-label", btn.innerHTML);
    btn.innerHTML = html;
    btn.classList.add("is-done");
    if (ms) setTimeout(function () {
      btn.innerHTML = btn.getAttribute("data-label");
      btn.classList.remove("is-done");
    }, ms);
  }
  var SUBMIT_HTML = ICONS.send + "審閱算式";

  /* ── 1. 平面向量工具地圖節點與分級練習本對照表 ── */
  var TOOLS = [];

  var TOOL_MAP = {};
  TOOLS.forEach(function (t) { TOOL_MAP[t.id] = t; });

  /* 各小節與範例對應的工具與練習本題型 */
  var SEC_META = {};
  var EXTRA_SEC = {};   /* 沒有節號的大標題（進階、難題、大考、附錄），findNearestSec 第一次碰到時填 */
  /* 範例區的 h3（s1-ex、s2-ex、s3-ex）不在表裡：退回所屬的節（11-03 B 段修：原本一律退回第 1 節，第 3 節的範例送雲端時也標成第 1 節） */
  function secMetaOf(sec) { if (EXTRA_SEC[sec]) return EXTRA_SEC[sec]; sec = String(sec || "").replace(/^d([123])(?=-|$)/, "s$1"); return SEC_META[sec] || SEC_META[sec.split("-")[0]] || SEC_META["s1"] || SEC_META[Object.keys(SEC_META)[0]] || {}; }

  /* ── 2. 知識庫（KB）：各章 chat-config.js 提供（平面向量 11-19 從本檔拆出，見 handouts/g11a-ch03/chat-config.js） ── */
  var KB = [];

  /* ── 2b. 其他章（國中講義）的設定入口：頁面先載 window.HC_CHAPTER 再載本檔，有給的欄位就蓋掉上面的平面向量預設；
     沒有 HC_CHAPTER（高中現有講義）一切照舊。欄位說明見 高中數學教學系統/assets/handout-chat_章設定說明.md */
  var CH_GRADE = 0, CH_LEVEL = "hs", CH_TOPIC = "", CH_FORMULA = "公式";
  var MAP_DOMAIN = "", MAP_HREF = null;
  var FRAME_LINK = null;
  var CFG_ON = false, OFFLINE_DIAG = null;
  var PRAC_PART = {};   /* 章設定 pracPart：練習本題型 → 講義第幾節 */
  var KB_PARTS = [];   /* 章設定 kbParts：完整版有內建講解的節；試閱版少掉的節＝鎖住（11-19 付費真的擋） */
  var CH_GUIDE = { anchorId: "", sec: "", secTitle: "觀念導覽", tool: "", prac: "", sel: "", ctx: "" };   /* 浮動按鈕「問牛夫子」在沒選段落時打開的導覽（章設定 guide 蓋掉） */
  (function applyChapterConfig(c) {
    if (!c || typeof c !== "object") return;
    CFG_ON = c.diag !== "vector";   /* diag:"vector"＝用本檔內建的向量版本地批改（平面向量） */
    if (c.id) CH_ID = String(c.id);
    if (c.title) CH_TITLE = String(c.title);
    if (c.topic) { CH_TOPIC = String(c.topic); CH_FORMULA = CH_TOPIC + "的公式"; }
    if (c.formula) CH_FORMULA = String(c.formula);
    if (+c.grade) CH_GRADE = +c.grade;
    if (c.level) CH_LEVEL = String(c.level);
    if (c.defaultKp) DEFAULT_KP = String(c.defaultKp);
    if (c.summary) CH_SUMMARY = Array.isArray(c.summary) ? c.summary.join("\n") : String(c.summary);
    if (c.mapBase) MAP_BASE = String(c.mapBase);
    if (c.mapDomain) MAP_DOMAIN = String(c.mapDomain);
    if (typeof c.mapHref === "function") MAP_HREF = c.mapHref;
    if (c.frame === null || c.frame === false) FRAME_LINK = null;
    else if (c.frame && c.frame.href) FRAME_LINK = { href: String(c.frame.href), label: String(c.frame.label || "架構卡") };
    if (c.wbHref) WB_HREF = String(c.wbHref);
    if (Array.isArray(c.tools) && c.tools.length) { TOOLS = c.tools; TOOL_MAP = {}; TOOLS.forEach(function (t) { TOOL_MAP[t.id] = t; }); }
    if (c.secMeta && typeof c.secMeta === "object") SEC_META = c.secMeta;
    if (Array.isArray(c.kb) && c.kb.length) KB = c.kb;
    if (Array.isArray(c.kbParts)) KB_PARTS = c.kbParts.map(Number);
    if (c.pracPart && typeof c.pracPart === "object") PRAC_PART = c.pracPart;
    if (c.guide && typeof c.guide === "object") CH_GUIDE = c.guide;
    else if (c.tools || c.secMeta) {   /* 有換工具表卻沒給 guide：用第一個小節與第一個工具，免得導覽還停在平面向量 */
      var k0 = Object.keys(SEC_META)[0] || "", t0 = TOOLS[0] || {};
      CH_GUIDE = { anchorId: k0, sec: k0, secTitle: CH_TOPIC + "觀念導覽", tool: t0.id || "", prac: t0.prac || "", sel: CH_TITLE, ctx: CH_TOPIC + "全章重點" };
    }
    if (typeof c.offlineDiag === "function") OFFLINE_DIAG = c.offlineDiag;
  })(window.HC_CHAPTER);
  /* 付費真的擋（11-19）：試閱版 chat-config.js 只留第 1 節的條目。少掉的節＝鎖住，問到時顯示購買說明，不拿別節的條目頂替 */
  var LOCKED_PARTS = KB_PARTS.filter(function (p) { return !KB.some(function (k) { return +k.part === p; }); });
  var FREE_PARTS = KB_PARTS.filter(function (p) { return LOCKED_PARTS.indexOf(p) < 0; });
  function partOfSec(sec) {
    var m = secMetaOf(sec);
    if (m && +m.part) return +m.part;
    var t = /^(?:第 ?)?(\d+)(?:-| ?節)/.exec((m && m.title) || "");
    return t ? +t[1] : 0;
  }
  function secLocked(sec) { return LOCKED_PARTS.length > 0 && LOCKED_PARTS.indexOf(partOfSec(sec)) >= 0; }
  /* 練習本沒有分節（卡片都算 s1）：改看題型代號（檢測題、錯題複習的 data-hc-prac；生成卡的 data-key），
     查章設定 pracPart 屬於第幾節；那一節鎖住就鎖（例如試閱版 L1 的內積題）。卡片的 data-tool 是從條目推的，試閱版不可靠，不用 */
  /* 加按鈕那一輪（tagAndInjectDOM）正在處理的題目：錨點就是它自己的 id／data-anchor 時直接用它，
   * 不用每題整頁搜一次 [data-anchor]（平面向量主講義 49 萬個元素，一題搜三次，載入多 1 秒多；12-07 T-261207-pdA-jank） */
  var pracHint = null;
  function pracOfAnchor(anchorId) {
    if (!anchorId) return "";
    if (pracHint && pracHint.id === anchorId) return pracKeyEl(pracHint.el);
    var el = null;
    try { el = document.querySelector('[data-anchor="' + String(anchorId).replace(/["\\]/g, "\\$&") + '"]'); } catch (e) {}
    if (!el) el = document.getElementById(anchorId);   /* 加按鈕時 data-anchor 還沒寫上（練習本 .gcard 的 id 就是錨點）；12-02 */
    return pracKeyEl(el);
  }
  /* 題目元素 → 題型代號：檢測題 data-hc-prac、生成卡 .gcard[data-key]、固定題 div.fx[data-gen]（id「L3-1」→「L3.<data-gen>」，12-02 國中教材部問固定題怎麼對節） */
  function pracKeyEl(el) {
    if (!el || !el.closest) return "";
    var h = el.closest("[data-hc-prac]");
    if (h) return h.getAttribute("data-hc-prac") || "";
    var g = el.closest(".gcard[data-key]");
    if (g) return g.getAttribute("data-key") || "";
    var f = el.closest("div.fx[data-gen]");
    var m = f && /^(L\d+)-/.exec(f.id || ""), gen = f && f.getAttribute("data-gen");
    return m && gen ? m[1] + "." + gen : "";
  }
  /* 練習本題目（data-hc-prac／.gcard[data-key]）直接照題型找條目（12-02 R-1202-02：原本拿題目文字去比，比不到就落到第一張卡，
   * 九上圓 93 題有 57 題、平面向量 109 題有 72 題講到別的觀念）。順序：條目的 prac 相同 → 工具的 prac 相同、找那個工具的條目
   * → pracPart 查出第幾節、拿那一節的第一個條目。都查不到回 null，照舊比文字。 */
  function kbHits(kb, text) {   /* 條目的 match 在題目文字裡命中幾次（只拿來排序） */
    if (!kb.match || !text) return 0;
    try { var re = new RegExp(kb.match.source, kb.match.flags.replace("g", "") + "g"), m = text.match(re); return m ? m.filter(Boolean).length : 0; } catch (e) { return 0; }
  }
  function bestKb(list, text) {
    var best = null, bh = 0;
    for (var i = 0; i < list.length; i++) { var h = kbHits(list[i], text); if (h > bh) { bh = h; best = list[i]; } }
    return best;
  }
  function firstOfPart(list, p) {   /* 比不中文字時：照章設定 secMeta 的順序，拿這一節最前面小節的條目（條目本身不照節排，九上圓第 3 節第一條是尺規作圖） */
    var keys = Object.keys(SEC_META);
    for (var i = 0; i < keys.length; i++) {
      if (keys[i].indexOf("-") < 0 || (p && +(SEC_META[keys[i]].part || 0) !== p)) continue;
      for (var j = 0; j < list.length; j++) if (list[j].match && list[j].match.test(keys[i])) return list[j];
    }
    return list[0];
  }
  function kbOfPrac(k, text) {
    if (!k || !KB.length) return null;
    var base = k.split(".").slice(0, 2).join("."), i, j, br = "";
    for (i = 0; i < KB.length; i++) if (KB[i].prac === k || KB[i].prac === base) return KB[i];
    for (i = 0; i < TOOLS.length; i++) {
      if (TOOLS[i].prac !== k && TOOLS[i].prac !== base) continue;
      for (j = 0; j < KB.length; j++) if (KB[j].tool === TOOLS[i].id) return KB[j];
      br = br || String(TOOLS[i].id).split("/").slice(0, 2).join("/") + "/";   /* 工具沒有自己的條目：找同一個地圖分支的條目 */
    }
    var p = +(PRAC_PART[k] || PRAC_PART[base] || PRAC_PART[k.split(".")[0]] || 0);
    var pool = p ? KB.filter(function (x) { return (+x.part || 1) === p; }) : [];   /* 沒寫 part 的條目沒有 gate 標記＝第 1 節 */
    if (br) {
      var sameBr = (pool.length ? pool : KB).filter(function (x) { return String(x.tool || "").indexOf(br) === 0; });
      if (sameBr.length) return bestKb(sameBr, text) || firstOfPart(sameBr, p);
    }
    if (pool.length) return bestKb(pool, text) || firstOfPart(pool, p);
    /* 章設定沒列節的題型（L2、L3 多半是）：題目文字比中最多次的條目；一個都沒比中就交回原本的比法 */
    return bestKb(KB, text);
  }
  function pracLocked(anchorId) {
    if (!LOCKED_PARTS.length) return false;
    var k = pracOfAnchor(anchorId);
    if (!k) return false;
    var p = +(PRAC_PART[k] || PRAC_PART[k.split(".")[0]] || 0);
    if (!p && /^L[2-9]/.test(k)) return true;   /* 試閱版練習本只開 L1（L2 以後整區切掉）；表上沒列的 L2 以後題型一律當鎖住 */
    return !!p && LOCKED_PARTS.indexOf(p) >= 0;
  }
  /* 鎖住時的替身條目：比對不到任何字、沒有追問；sendTurn 會攔下來改顯示 lockNoteHtml()。
     explain／trap 給一句說明，觀念框才會照樣出現「白話拆解／常錯陷阱」按鈕（按了看到購買說明，不是整排按鈕不見） */
  var LOCK_TXT = "這一段的講義教練講解要買這一章或加入方案才看得到；第 1 節的講解可以免費試看。";
  var LOCK_KB = { locked: true, match: /(?!)/, ids: [], anchors: [], tool: "", prac: "", explain: LOCK_TXT, trap: LOCK_TXT, followups: [] };
  /* 工具地圖連結：有 mapHref(tool) 用它；工具自帶 mapHref 字串也行；都沒有就用高中 branch.html 格式 */
  function mapLinkOf(t) {
    t = t || {};
    if (MAP_HREF) { try { var h = MAP_HREF(t, MAP_BASE); if (h) return String(h); } catch (e) {} }
    if (t.mapHref) return /^(https?:)?\/\//.test(t.mapHref) ? t.mapHref : MAP_BASE + t.mapHref;
    return MAP_BASE + "branch.html#d=" + encodeURIComponent(MAP_DOMAIN) + "&t=" + encodeURIComponent(t.branch || "") + "&x=" + encodeURIComponent(t.n || "");
  }
  function frameLinkHtml(cls) {
    if (!FRAME_LINK) return "";
    var h = /^(https?:)?\/\//.test(FRAME_LINK.href) ? FRAME_LINK.href : MAP_BASE + FRAME_LINK.href;
    return '<a' + (cls ? ' class="' + cls + '"' : '') + ' href="' + esc(h) + '">' + esc(FRAME_LINK.label) + '</a>';
  }

  /* ── 3. 工具函式與本機紀錄讀寫 ── */
  /* 12-05 老師實測：雲端批改（/check-work）回傳的算式有時沒加 $，畫面印出 \sqrt{4^2-3^2} 原始碼。
     成對的 $…$ 以外，把含 TeX 指令（\sqrt…）或上下標（^、貼著字的 _）的半形連續字串補上 $…$（12-05 協調驗收補：一段裡有的加 $、有的沒加也要補；____ 填空線不算）。
     星號不算在內，免得吃掉 **粗體**。 */
  /* 12-07 老師實測：雲端批改的追問寫成「c⃗=x a⃗+y b⃗」，用的是 Unicode 組合箭頭（U+20D7），頁面字型沒有這個字，畫面變方框。
     先把組合箭頭、組合上橫線換成 TeX，再交給 autoTex 補 $…$ 走 KaTeX：
     大寫兩個以上（AB⃗、A⃗B⃗）→ \overrightarrow{AB}；單一字母（a⃗）→ \vec{a}；上橫線（AB̅）→ \overline{AB}。 */
  function uniMath(s) {
    if (!/[⃑⃗̄̅]/.test(s)) return s;
    function wrap(arrow) {
      return function (m, g) { return (g.length > 1 ? (arrow ? "\\overrightarrow{" : "\\overline{") : (arrow ? "\\vec{" : "\\overline{")) + g + "}"; };
    }
    return s
      .replace(/(?:[A-Z][⃑⃗]){2,}/g, function (m) { return "\\overrightarrow{" + m.replace(/[⃑⃗]/g, "") + "}"; })
      .replace(/(?:[A-Z][̄̅]){2,}/g, function (m) { return "\\overline{" + m.replace(/[̄̅]/g, "") + "}"; })
      .replace(/([A-Z]{2,}|[A-Za-z])[⃑⃗]/g, wrap(true))
      .replace(/([A-Z]{2,}|[A-Za-z])[̄̅]/g, wrap(false))
      .replace(/[⃑⃗̄̅]/g, "");   /* 接在其他字後面的落單組合字元：拿掉，不留方框 */
  }
  function autoTex(s) {
    s = uniMath(String(s == null ? "" : s));
    var TEX = /\\[A-Za-z]|\^|[A-Za-z0-9})\]]_|_[A-Za-z0-9{(]/;   /* 底線要貼著字母數字才算下標；____ 填空線不算 */
    if (!TEX.test(s)) return s;
    /* 已成對的 $…$、$…$ 照舊，只處理它們以外的字；落單的 $ 那一段不動 */
    return s.split(/(\$\$[\s\S]*?\$\$|\$[^$]*\$)/).map(function (seg, i) {
      if (i % 2 || seg.indexOf("$") >= 0 || !TEX.test(seg)) return seg;
      return seg.replace(/[!-)+-~](?:[ -)+-~]*[!-)+-~])?/g, function (run) {
        return TEX.test(run) ? "$" + run + "$" : run;
      });
    }).join("");
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function renderKatex(el) {
    if (!el || !window.renderMathInElement) return;
    try {
      window.renderMathInElement(el, {
        delimiters: [
          { left: "$$", right: "$$", display: true },
          { left: "$", right: "$", display: false },
          { left: "\\(", right: "\\)", display: false },
          { left: "\\[", right: "\\]", display: true }
        ],
        throwOnError: false
      });
    } catch (e) {}
  }
  /* 標題取字（11-10 T-261110-01）：標題裡有 KaTeX 時 textContent 會把 MathML、TeX 原碼、畫面字黏成一串
   * （例：範例 7 標題裡的公式，位置欄會出現 MathML 的字＋TeX 原碼＋畫面字三份）。改成「$TeX$」，畫面上再用 renderKatex 排。 */
  function labelOf(el) {
    if (!el) return "";
    var c = mpUndo(el.cloneNode(true));
    /* 詳解本標題的「回題目」、加深加廣徽章、作答區都不是標題字（R-1111-13） */
    c.querySelectorAll(".hc-inline-bar, .hc-block-bar, .hc-workpad, .hc-do-row, button, .back, .badge, .qsrc, .pro-hint-row, .pro-ex-key-row, .ex-practice, .exf-row, .pro-hint, .eff-inline").forEach(function (n) { n.remove(); });
    c.querySelectorAll(".katex-display, .katex").forEach(function (k) {
      if (!k.parentNode) return;
      var a = texAnn(k);
      k.parentNode.replaceChild(document.createTextNode(a ? "$" + a.textContent + "$" : k.textContent), k);
    });
    c.querySelectorAll("svg.ic[aria-label]").forEach(function (s) {
      if (!s.parentNode) return;
      s.parentNode.replaceChild(document.createTextNode("（" + s.getAttribute("aria-label") + "）"), s);
    });
    return (c.textContent || "").replace(/\s+/g, " ").trim();
  }
  /* 截斷含 $TeX$ 的字串（2026-11-15）：以畫面可見字數估算長度，絕不在 $…$ 或 $$…$$ 中間切斷，避免漏出 \overrightarrow 等未閉合原始碼 */
  function sliceTex(s, maxVis) {
    s = String(s == null ? "" : s).trim();
    maxVis = maxVis || 60;
    if (!s) return "";
    var tokenRe = /\$\$[\s\S]*?\$\$|\$[^$]+?\$/g;
    var out = "", vis = 0, lastIdx = 0, truncated = false, m;
    function addPlain(txt) {
      if (!txt || truncated) return;
      var stray = txt.indexOf("$");
      if (stray >= 0) { txt = txt.slice(0, stray); truncated = true; }
      if (vis + txt.length > maxVis) {
        out += txt.slice(0, Math.max(0, maxVis - vis)).replace(/\s+$/, "");
        vis = maxVis;
        truncated = true;
      } else {
        out += txt;
        vis += txt.length;
      }
    }
    while ((m = tokenRe.exec(s)) !== null) {
      if (m.index > lastIdx) addPlain(s.slice(lastIdx, m.index));
      if (truncated) break;
      var tok = m[0];
      var tokVis = Math.max(2, tok.replace(/\$/g, "").replace(/\\[a-zA-Z]+/g, "").replace(/[{}\s_^\-]/g, "").length);
      if (vis > 0 && vis + tokVis > maxVis + 14) {
        truncated = true;
        break;
      }
      out += tok;
      vis += tokVis;
      lastIdx = tokenRe.lastIndex;
    }
    if (!truncated && lastIdx < s.length) addPlain(s.slice(lastIdx));
    out = out.replace(/\s+$/, "");
    return out + (truncated && out.length < s.length ? "…" : "");
  }
  /* 存進錯題本的文字用純文字：$TeX$ 換成 KaTeX MathML 的字（∣ta⃗+b⃗∣），不留反斜線（錯題本出處欄不排公式） */
  /* MathML 轉一行純文字（R-1111-13）：分數寫成 a/b、根號寫 √、次方用上標字，\text{} 裡的空白保留。
   * 原本直接取 textContent，\frac{1}{2} 會變成「12」、x^2 變成「x2」、\sqrt{3} 變成「3」。 */
  var SUP_CH = { "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹", "+": "⁺", "-": "⁻", "−": "⁻", "(": "⁽", ")": "⁾", "n": "ⁿ" };
  var SUB_CH = { "0": "₀", "1": "₁", "2": "₂", "3": "₃", "4": "₄", "5": "₅", "6": "₆", "7": "₇", "8": "₈", "9": "₉", "+": "₊", "-": "₋", "−": "₋", "(": "₍", ")": "₎" };
  function mapChars(s, tbl) {
    var o = "";
    for (var i = 0; i < s.length; i++) { if (!tbl[s[i]]) return null; o += tbl[s[i]]; }
    return o;
  }
  function wrapP(s) { return s.length > 1 && /[+\-−±×·÷\/ ,=<>≤≥]/.test(s) ? "(" + s + ")" : s; }
  function mmlText(n) {
    if (n.nodeType === 3) return (n.nodeValue || "").replace(/\s+|[⁢-⁤]/g, "").replace(/⁡/g, " ");   /* cos A 中間的「函數作用」字元換成空格 */
    if (n.nodeType !== 1) return "";
    var tag = (n.localName || n.nodeName || "").toLowerCase(), kids = [];
    for (var i = 0; i < n.childNodes.length; i++) if (n.childNodes[i].nodeType === 1) kids.push(n.childNodes[i]);
    var all = function () { var s = ""; for (var j = 0; j < n.childNodes.length; j++) s += mmlText(n.childNodes[j]); return s; };
    if (tag === "annotation" || tag === "annotation-xml") return "";
    if (tag === "mtext") return (n.textContent || "").replace(/\s+/g, " ");
    if (tag === "mspace") return "";
    if (tag === "mfrac" && kids.length === 2) return wrapP(mmlText(kids[0])) + "/" + wrapP(mmlText(kids[1]));
    if (tag === "msqrt") { var r = all(); return "√" + (r.length > 1 ? "(" + r + ")" : r); }
    if (tag === "mroot" && kids.length === 2) {
      var b = mmlText(kids[0]), ix = mmlText(kids[1]);
      return (mapChars(ix, SUP_CH) || ix) + "√" + (b.length > 1 ? "(" + b + ")" : b);
    }
    if ((tag === "msup" || tag === "msub" || tag === "msubsup") && kids.length >= 2) {
      var base = mmlText(kids[0]), out = base;
      var sub = tag === "msup" ? "" : mmlText(kids[1]), sup = tag === "msub" ? "" : mmlText(kids[tag === "msup" ? 1 : 2] || kids[1]);
      if (sub) out += mapChars(sub, SUB_CH) || ("_" + wrapP(sub));
      if (sup) out += /^[′″‴']+$/.test(sup) ? sup : (mapChars(sup, SUP_CH) || ("^" + (sup.length > 1 ? "(" + sup + ")" : sup)));
      return out;
    }
    /* 12-08 T-261208-pdA-tail3：\vec{a} 的 MathML 是 a 加組合箭頭（U+20D7），字型沒有這個字的手機在錯題本出處欄會變方框（本機 390 寬重現過），改寫成「向量a」 */
    if (tag === "mover" && kids.length === 2 && /^[⃑⃗]$/.test((kids[1].textContent || "").trim())) return "向量" + mmlText(kids[0]);
    return all();
  }
  function plainTex(s) {
    var one = function (m, t) {
      try {
        if (window.katex && katex.renderToString) {
          var d = document.createElement("div");
          d.innerHTML = katex.renderToString(t, { output: "mathml", throwOnError: false });
          var mm = d.querySelector("math") || d;
          var out = mmlText(mm).replace(/[⃑⃗]/g, "").replace(/\s+/g, " ").trim();   /* 其他位置落單的組合箭頭也拿掉，不留方框 */
          if (out && out.indexOf("\\") < 0) return out;
        }
      } catch (e) {}
      return t.replace(/\\(left|right|,|;|!| )/g, "").replace(/\\[a-zA-Z]+/g, "").replace(/[{}\\]/g, "");
    };
    return String(s == null ? "" : s)
      .replace(/\$\$?([^$]+)\$\$?/g, one)
      .replace(/\\\(([\s\S]+?)\\\)/g, one)
      .replace(/\\\[([\s\S]+?)\\\]/g, one);
  }
  function readExplainLogs() {
    try {
      var a = JSON.parse(localStorage.getItem(EXPLAIN_KEY) || "[]");
      return Array.isArray(a) ? a : [];
    } catch (e) { return []; }
  }
  function addExplainLog(rec) {
    var list = readExplainLogs();
    list.unshift(Object.assign({
      ch: CH_ID,
      kp: DEFAULT_KP,
      t: Date.now()
    }, rec || {}));
    if (list.length > 200) list = list.slice(0, 200);
    try { localStorage.setItem(EXPLAIN_KEY, JSON.stringify(list)); } catch (e) {}
    renderTopbar();
    if (window.WBLearn) WBLearn.changed();   /* 登入時 wb-cloud 3 秒內同步上雲端 */
  }
  function readHighlights() {
    try {
      var a = JSON.parse(localStorage.getItem(HL_KEY) || "[]");
      return Array.isArray(a) ? a : [];
    } catch (e) { return []; }
  }
  function saveHighlight(anchorId, text, secTitle) {
    var list = readHighlights();
    if (!list.some(function (x) { return x.anchorId === anchorId; })) {
      list.unshift({ ch: CH_ID, anchorId: anchorId, text: String(text || "").slice(0, 160), secTitle: plainTex(secTitle || ""), t: Date.now() });
      try { localStorage.setItem(HL_KEY, JSON.stringify(list.slice(0, 100))); } catch (e) {}
    }
    var el = document.querySelector('[data-anchor="' + anchorId + '"]') || document.getElementById(anchorId);
    if (el) el.classList.add("hc-marked-block");
    renderTopbar();
  }
  function removeHighlight(anchorId) {
    var list = readHighlights().filter(function (x) { return x.anchorId !== anchorId; });
    try { localStorage.setItem(HL_KEY, JSON.stringify(list)); } catch (e) {}
    var el = document.querySelector('[data-anchor="' + anchorId + '"]') || document.getElementById(anchorId);
    if (el) el.classList.remove("hc-marked-block");
    renderTopbar();
  }

  /* 存進錯題本（2026-11-03 產品部修）：跟 wrongbook.html 同一份 localStorage jhmath.wb.v1 = {ver, entries:{id:entry}}。
   *   有 wb-store.js（window.WB，loadCloud 會載）→ WB.add：補齊欄位、排程用預設（stage 0 當天重算）、登入時 wb-cloud 立刻推雲端；
   *   還沒載到（file:// 預覽或載入中）→ 照 wb-store normalize 的格式直接寫進 entries，下次開錯題本登入時同步會把它推上雲端。
   *   err 是陣列（錯因 id）；level 是 wb-store 的難度 1～3，預設 2；kp 是內部考點碼，學生頁不顯示。
   *   之前寫在 jhmath.wrongbook.hs.v1（錯題本讀不到），migrateOldWb() 開頁時搬一次再刪掉。回傳 null＝沒存成功。 */
  var WB_KEY = "jhmath.wb.v1";
  var WB_ERR_IDS = ["concept", "unread", "method", "prior", "step", "compute", "trap", "misread", "careless"];
  function wbErr(x) {
    var a = (Array.isArray(x) ? x : [x || "concept"]).map(function (s) { return { time: "careless", rush: "careless" }[s] || s; })
      .filter(function (s) { return WB_ERR_IDS.indexOf(s) >= 0; });
    return a.length ? a : ["concept"];
  }
  /* 收進錯題本的考點（T-261217-pd6）：高中一章一個考點（G-05），照舊用章設定的 defaultKp。
   *   國中一章跨好幾個地圖主題（九上圓＝parts／arc／tangent／angle），全部記成 defaultKp 會讓切線題的處方、複習都落到「圓的基本元素」。
   *   國中改照這一段的工具（沒有就用小節的工具）所在的主題；工具表的 branch 就是地圖主題 id（和 WB_KP 的 key 相同），工具可另寫 kp 蓋掉。 */
  function kpFor(tool, sec) {
    if (CH_LEVEL !== "jh") return DEFAULT_KP;
    var t = TOOL_MAP[tool] || (sec ? TOOL_MAP[(secMetaOf(sec) || {}).tool] : null);
    return (t && (t.kp || t.branch)) || DEFAULT_KP;
  }
  function wbFields(item) {
    var f = {
      src: plainTex(item.src || (CH_TITLE + "・" + (item.secTitle || "可對話講義"))).slice(0, 200),
      q: cutTex(item.q, 2000),   /* 不切在 $…$ 中間（T-261129-wbq） */
      ans: cutTex(item.ans || "（見講義解析）", 500),
      sol: cutTex(item.sol, item.longSol ? 7800 : 2500),
      mine: cutTex(item.mine, 1000),
      kp: item.kp || DEFAULT_KP,
      grade: +item.grade || CH_GRADE,
      level: (+item.level >= 1 && +item.level <= 3) ? +item.level : 2,
      err: wbErr(item.err),
      key: cutTex(item.key, 300),   /* 雲端規則 key ≤ 300（以前切 500，超過的會上不了雲端） */
      note: cutTex(item.note, 1000)
    };
    /* 練習本收錯題（T-261128-wbprac）：題圖 fig、詳解圖 sfig 都是 SVG 字串；超過雲端上限 40,000 字就不帶，不切半張圖 */
    if (item.fig && String(item.fig).length <= 40000) f.fig = String(item.fig);
    if (item.sfig && String(item.sfig).length <= 40000) f.sfig = String(item.sfig);
    if (item.slip && typeof item.slip === "object") f.slip = item.slip;
    if (item.askTodo) f.askTodo = true;   /* 要問老師（救援區「收進錯題本・問老師」） */
    ["id", "ts", "date", "updated"].forEach(function (k) { if (item[k]) f[k] = item[k]; });   /* 搬舊資料時保留原 id 與時間 */
    return f;
  }
  /* 沒有 wb-store 時直接寫；欄位對齊 wb-store normalize()。讀到壞掉的資料就不寫（不要蓋掉學生的錯題本） */
  function wbWriteRaw(list) {
    var raw = localStorage.getItem(WB_KEY), st;
    if (raw) { try { st = JSON.parse(raw); } catch (e) { return null; } if (!st || typeof st !== "object" || !st.entries) return null; }
    else st = { ver: 1, entries: {} };
    var out = list.map(function (f) {
      var now = Date.now(), ts = f.ts || now;
      var e = Object.assign({
        id: "wb_" + now.toString(36) + "_" + Math.random().toString(36).slice(2, 8),
        ts: ts, date: new Date(ts + 8 * 36e5).toISOString().slice(0, 10),
        fig: "", sfig: "", cur: [], think: "", stage: 0, hist: [], vars: [], photo: false, npic: false, deleted: false,
        slip: null, fav: false, card: "", ansSrc: "", vhash: "", vwarn: false, vchecked: false, due: null, end: null
      }, f);
      e.updated = f.updated || ts;
      st.entries[e.id] = e;
      return e;
    });
    localStorage.setItem(WB_KEY, JSON.stringify(st));
    return out;
  }
  function saveToWrongbook(item) {
    try {
      var f = wbFields(item);
      if (window.WB && WB.add) return WB.add(f);
      return (wbWriteRaw([f]) || [])[0] || null;
    } catch (e) { console.warn("[handout-chat] 收進錯題本失敗", e); return null; }
  }
  function migrateOldWb() {
    var raw;
    try { raw = localStorage.getItem(WB_HS_KEY); } catch (e) { return; }
    if (!raw) return;
    var old = null;
    try { old = JSON.parse(raw); } catch (e) {}
    var items = (old && Array.isArray(old.items)) ? old.items : (Array.isArray(old) ? old : []);
    try {
      var fs = items.filter(function (x) { return x && typeof x === "object"; }).map(wbFields);
      var ok = !fs.length || (window.WB && WB.add ? fs.every(function (f) { return WB.add(f); }) : wbWriteRaw(fs));
      if (ok) localStorage.removeItem(WB_HS_KEY);
    } catch (e) { console.warn("[handout-chat] 舊錯題搬移失敗", e); }
  }
  /* 切到 n 字以內，不在 $…$ 中間切斷（切點前的 $ 是奇數個就退到那個 $ 前面） */
  function cutTex(s, n) {
    s = String(s == null ? "" : s);
    if (s.length <= n) return s;
    var c = s.slice(0, n - 1);
    if ((c.match(/\$/g) || []).length % 2) c = c.slice(0, c.lastIndexOf("$"));
    return c.replace(/\s+$/, "") + "…";
  }

  /* ── 3b. 練習本收錯題（T-261128-wbprac，老師 11-28「先做1和3」）──
   * 固定題 .fx：題目 .fxq、答案 .fxa、詳解 .fxs（做法 .move＋詳解圖 .solfig svg.sfig）；有打開「類題」就收畫面上那一版 .simbox。
   * 產生器卡 .gcard：收當下那一題 .gq、.ga、.gs（種子記在來源）。
   * 只讀這一張卡自己的 DOM：試閱版頁面上本來就沒有 L2～L5，收錯題不會多帶出別題或付費內容。 */
  var BOOK_BLOCK = /^(div|p|li|ol|ul|table|tr|h[1-6]|figure|figcaption|blockquote)$/i;
  function bookText(el) {
    /* 和 labelOf 一樣把 KaTeX 換回 $TeX$，但保留換行（詳解好幾行，黏成一行很難讀）；圖、按鈕、教練加的東西都拿掉 */
    if (!el) return "";
    var c = mpUndo(el.cloneNode(true));
    c.querySelectorAll(".hc-inline-bar, .hc-block-bar, .hc-workpad, .hc-do-row, button, .simbox, .gc, .seed").forEach(function (n) { n.remove(); });
    c.querySelectorAll("svg.ic").forEach(function (s) {   /* 選項對錯的小圖示（✓／✗）換成字，不然「(2) 錯」的判斷會不見 */
      var t = s.getAttribute("aria-label") ? "（" + s.getAttribute("aria-label") + "）" : s.classList.contains("ic-ok") ? "○" : s.classList.contains("ic-no") ? "×" : "";
      s.parentNode.replaceChild(document.createTextNode(t), s);
    });
    c.querySelectorAll("svg").forEach(function (n) { if (!n.closest(".katex") && n.parentNode) n.parentNode.removeChild(n); });   /* 圖另外帶；KaTeX 裡的 svg（根號）下面整個換成 $TeX$ */
    c.querySelectorAll(".katex-display, .katex").forEach(function (k) {
      if (!k.parentNode) return;
      var a = texAnn(k);
      var disp = k.classList.contains("katex-display");
      k.parentNode.replaceChild(document.createTextNode(a ? (disp ? "\n$" + a.textContent + "$\n" : "$" + a.textContent + "$") : k.textContent), k);
    });
    c.querySelectorAll("br").forEach(function (b) { b.parentNode.replaceChild(document.createTextNode("\n"), b); });
    c.querySelectorAll("li").forEach(function (li, i) {
      var ol = li.parentNode && li.parentNode.tagName === "OL";
      li.insertBefore(document.createTextNode(ol ? (Array.prototype.indexOf.call(li.parentNode.children, li) + 1) + ". " : "・"), li.firstChild);
    });
    c.querySelectorAll("*").forEach(function (n) { if (BOOK_BLOCK.test(n.tagName)) n.appendChild(document.createTextNode("\n")); });
    return (c.textContent || "").split("\n").map(function (l) { return l.replace(/[ \t ]+/g, " ").trim(); })
      .filter(Boolean).join("\n").trim();
  }
  /* 把一張卡裡的圖（可能好幾張）疊成一張 SVG：每張用巢狀 <svg> 保留自己的 viewBox，上下排、間隔 12 */
  function svgBox(s) {
    var vb = (s.getAttribute("viewBox") || "").trim().split(/[\s,]+/).map(Number);
    if (vb.length === 4 && vb[2] > 0 && vb[3] > 0) return vb;
    var w = parseFloat(s.getAttribute("width")) || 320, h = parseFloat(s.getAttribute("height")) || 240;
    return [0, 0, w, h];
  }
  function stackSvgs(list) {
    list = Array.prototype.filter.call(list || [], function (s) { return !(s.closest && s.closest(".katex")) && !s.classList.contains("ic"); });
    if (!list.length) return "";
    var NS = "http://www.w3.org/2000/svg";
    if (list.length === 1) {
      var one = list[0].cloneNode(true), b1 = svgBox(list[0]);
      one.setAttribute("viewBox", b1.join(" ")); one.removeAttribute("class"); one.removeAttribute("style");
      if (!one.getAttribute("xmlns")) one.setAttribute("xmlns", NS);
      return one.outerHTML;
    }
    var W = 0, H = 0, parts = [];
    list.forEach(function (s) {
      var b = svgBox(s), n = s.cloneNode(true);
      n.removeAttribute("class"); n.removeAttribute("style"); n.removeAttribute("xmlns");
      n.setAttribute("viewBox", b.join(" ")); n.setAttribute("x", "0"); n.setAttribute("y", String(H));
      n.setAttribute("width", String(b[2])); n.setAttribute("height", String(b[3]));
      parts.push(n.outerHTML); W = Math.max(W, b[2]); H += b[3] + 12;
    });
    H -= 12;
    var label = list.map(function (s) { return s.getAttribute("aria-label") || ""; }).filter(Boolean).join("；");
    return '<svg xmlns="' + NS + '" viewBox="0 0 ' + W + " " + H + '" width="' + W + '" role="img" aria-label="' + esc(label).slice(0, 600) + '">' + parts.join("") + "</svg>";
  }
  function figWithin(root) {
    if (!root) return "";
    lzAll(root);   /* 己 */
    var s = stackSvgs(root.querySelectorAll("svg"));
    return s.length <= 40000 ? s : stackSvgs([root.querySelector("svg")].filter(Boolean));   /* 太大就只帶第一張 */
  }
  function stripAnsWord(s) { return String(s || "").replace(/^\s*答案[：:]\s*/, ""); }
  /* 回傳 null＝不是練習本的題卡，照講義原本的收法 */
  function practicePayload(box) {
    if (!box || !box.classList) return null;
    if (box.classList.contains("gcard") && box.querySelector(".gq")) {
      var gl = box.querySelector(".gt span:first-child"), seed = ((box.querySelector(".gt .seed") || {}).textContent || "").replace(/[^0-9]/g, "");
      return {
        src: CH_TITLE + "・練習本 " + (gl ? labelOf(gl) : "") + (seed ? "（第 " + seed + " 號題）" : ""),
        q: bookText(box.querySelector(".gq")),
        fig: figWithin(box.querySelector(".gq")),
        ans: stripAnsWord(bookText(box.querySelector(".ga"))) || "（練習本沒有給答案）",
        sol: bookText(box.querySelector(".gs")),
        sfig: figWithin(box.querySelector(".gs")),
        longSol: true
      };
    }
    var fx = box.classList.contains("fx") ? box : null;
    if (!fx || !fx.querySelector(":scope > .fxq")) return null;
    var no = fx.querySelector(".fxh .no"), kw = fx.querySelector(".fxh .kw");
    var noTxt = no ? labelOf(no) : (fx.id || ""), kwTxt = kw ? labelOf(kw) : "";
    var sim = fx.querySelector(":scope > .simbox");
    var move = fx.querySelector(":scope > .fxs .move");
    if (sim && sim.querySelector(".sq")) {
      /* 畫面上打開的是「類題」（換過數字）：收那一版；類題沒有逐步詳解，附上同型原題的做法 */
      var sseed = ((sim.querySelector(".seed") || {}).textContent || "").replace(/[^0-9]/g, "");
      return {
        src: CH_TITLE + "・練習本 " + noTxt + " 類題" + (sseed ? "（第 " + sseed + " 號題）" : ""),
        q: bookText(sim.querySelector(".sq")),
        fig: figWithin(sim.querySelector(".sq")),
        ans: stripAnsWord(bookText(sim.querySelector(".ga"))) || "（練習本沒有給答案）",
        sol: "這是練習本「類題」換過數字的版本，沒有逐步詳解。" + (move ? "\n同型原題的" + bookText(move) : ""),
        sfig: "",
        key: kwTxt,
        longSol: true
      };
    }
    return {
      src: CH_TITLE + "・練習本 " + noTxt,
      q: bookText(fx.querySelector(":scope > .fxq")),
      fig: figWithin(fx.querySelector(":scope > .fxq")),
      ans: bookText(fx.querySelector(":scope > .fxa")) || "（練習本沒有給答案）",
      sol: bookText(fx.querySelector(":scope > .fxs")),
      sfig: figWithin(fx.querySelector(":scope > .fxs")),
      key: kwTxt,
      longSol: true
    };
  }
  /* ── 3c. 主講義、詳解本收錯題（T-261129-wbq，老師 11-29：收進來的題目有沒正常顯示的文字或算式）──
   * 範例 .ex、類題 .sim、段考進階／大考題 .q、詳解本 .sol：題幹只收題目本體（不含標題、「用到」、破題點、完整解、圖裡的標字），
   * 答案、詳解、題圖、詳解圖各放各的欄，和練習本同一套欄位。
   * 題目頁沒寫詳解、詳解本沒寫題目的，存完再去同一章另一頁補（同站、帶自己的通行證；沒買的人拿到的是試閱版，補不到就維持原樣）。 */
  function hText(el, drop) {
    if (!el) return "";
    var c = mpUndo(el.cloneNode(true));
    if (drop) c.querySelectorAll(drop).forEach(function (n) { n.remove(); });
    c.querySelectorAll(".hc-st-btn, script, style").forEach(function (n) { n.remove(); });
    c.querySelectorAll(".st > .n").forEach(function (n) { n.parentNode.replaceChild(document.createTextNode(n.textContent.trim() + ". "), n); });   /* 步驟編號 */
    /* 原始碼裡的換行不是真的換行 */
    var w = document.createTreeWalker(c, NodeFilter.SHOW_TEXT), n;
    while ((n = w.nextNode())) n.nodeValue = n.nodeValue.replace(/[ \t\r\n]+/g, " ");
    c.querySelectorAll("td, th").forEach(function (t) { if (!t.closest(".katex")) t.appendChild(document.createTextNode("　")); });
    return bookText(c).replace(/\$\$([^$]+)\$\$/g, function (m, t) { return "\n$" + t.trim() + "$\n"; })
      .split("\n").map(function (l) { return l.trim(); }).filter(Boolean).join("\n");
  }
  var H_Q_DROP = ".ex-head, .sim-head, .qno, .layer-tag, .stars, .qsrc, .ex-use, .ex-key, .ans-box, .ans-btn, .solink, .pro-hint-row, .pro-ex-key-row, .ex-practice, .exf-row, .pro-hint, .eff-inline, details, .stepbox, .final, .alt, .pit, .hc-block-bar, .hc-workpad, .hc-do-row, .fig, .solfig, figure, .back";
  /* 題目區的圖：「圖一」「圖二」這種短圖說寫進圖裡，疊在一起才分得出來 */
  function hFig(root, drop) {
    if (!root) return "";
    var c = mpUndo(root.cloneNode(true)), NS = "http://www.w3.org/2000/svg";
    if (drop) c.querySelectorAll(drop).forEach(function (n) { n.remove(); });
    c.querySelectorAll(".fig, figure").forEach(function (f) {
      var cap = f.querySelector(".caption, .cap, figcaption"), sv = f.querySelector("svg:not(.ic)"), t = cap ? cap.textContent.trim() : "";
      if (!sv || !t || t.length > 6 || sv.closest(".katex")) return;
      var b = svgBox(sv), x = document.createElementNS(NS, "text");
      x.setAttribute("x", String(b[0] + b[2] / 2)); x.setAttribute("y", String(b[1] + b[3] + 18));
      x.setAttribute("text-anchor", "middle"); x.setAttribute("font-size", "15"); x.setAttribute("fill", "#3a2a2e");
      x.textContent = t; sv.appendChild(x);
      sv.setAttribute("viewBox", [b[0], b[1], b[2], b[3] + 26].join(" ")); sv.removeAttribute("height");
    });
    return figWithin(c);
  }
  var H_FIG_DROP = ".ex-key, details, .stepbox, .ans-box, .final, .alt, .pit, .hc-block-bar, .hc-workpad, .hc-do-row, .sol-fig, .solfig";
  function finalText(el) { return el ? hText(el).replace(/^\s*(?:答案?|答)[：:]\s*/, "") : ""; }
  /* 一張題卡裡看得到的題目 */
  function hQuestion(box) {
    if (box.classList.contains("sol")) {
      var qq = box.querySelector(":scope > .qq");
      return { q: qq ? hText(qq, ".fig, .solfig, figure") : "", fig: qq ? hFig(qq) : "" };
    }
    var root = box.querySelector(":scope > .ex-body") || box, c = mpUndo(root.cloneNode(true));
    if (box.classList.contains("q")) { var b = Array.prototype.find.call(c.children, function (x) { return x.tagName === "B"; }); if (b) b.remove(); }   /* 題名另外放來源 */
    return { q: hText(c, H_Q_DROP), fig: hFig(root, H_FIG_DROP) };
  }
  /* 一張題卡裡看得到的答案與詳解 */
  function hSolution(box) {
    var isSol = box.classList.contains("sol"), root = isSol ? box : box.querySelector(":scope > details.fullsol");
    var ab = box.querySelector(":scope > .ans-box"), fin = (root || box).querySelector(".final");
    return {
      ans: finalText(fin) || (ab ? hText(ab) : ""),
      sol: root ? hText(root, "summary, .eff-det, .sol-h, .qq, .back, .final, .hc-block-bar, .hc-workpad, .hc-do-row") : "",
      sfig: root ? hFig(root, "summary, .eff-det, .qq, .hc-block-bar, .hc-workpad, .hc-do-row") : ""
    };
  }
  /* 回傳 null＝不是講義的題卡 */
  function handoutPayload(box) {
    if (!box || !box.classList || !["ex", "sim", "q", "sol"].some(function (k) { return box.classList.contains(k); })) return null;
    var lab = box.getAttribute("data-hc-label") || box._hcLabel || "", b;
    if (box.classList.contains("q") && (b = Array.prototype.find.call(box.children, function (x) { return x.tagName === "B"; }))) lab += " " + labelOf(b);
    var qs = hQuestion(box), so = hSolution(box);
    return { src: CH_TITLE + "・講義 " + lab.replace(/\s+/g, " ").trim(), q: qs.q, fig: qs.fig, ans: so.ans, sol: so.sol, sfig: so.sfig, longSol: true, _box: box };
  }
  function wbPayload(box) {
    var p = practicePayload(box) || handoutPayload(box);
    if (p && !p.q) p.q = "（題目見" + p.src + "）";
    if (p && !p.ans) p.ans = "（見講義詳解）";
    return p;
  }
  /* 存好之後補缺的：題目頁 → 詳解本的 #s-…（.solink 指到的那一題），詳解本 → 題目頁（.back 指到的那一題） */
  var pageDocs = {};
  function pageDoc(url) {
    if (!pageDocs[url]) pageDocs[url] = fetch(url, { credentials: "same-origin" }).then(function (r) { return r.ok ? r.text() : ""; })
      .then(function (t) { if (!t) delete pageDocs[url]; return t ? new DOMParser().parseFromString(t, "text/html") : null; })
      .catch(function () { delete pageDocs[url]; return null; });
    return pageDocs[url];
  }
  /* 還沒補完就離開那一頁，卡會停在「（題目見…）」（T-261130-two）：要補的先記在本機 FILL_KEY，補完刪掉；
   * 沒補完的，之後開任何講義頁（init）或錯題本（wrongbook.js 有待補才載本檔、HC_FILL_ONLY）接著補。
   * 一筆 = { id, u: 另一頁的路徑, h: 題目代號, q／s／a: 存的時候的樣子, tail, t, n: 試過幾次 }。只補「還是存的時候的樣子」的欄位，學生改過的不動。 */
  var FILL_KEY = "jhmath.wb.fill.v1";
  function fillList() {
    var l = []; try { l = JSON.parse(localStorage.getItem(FILL_KEY) || "[]"); } catch (e) {}
    return (Array.isArray(l) ? l : []).filter(function (x) {   /* 只收本站講義的路徑 */
      return x && typeof x === "object" && typeof x.id === "string" && /^(?:\/[\w-]+)?\/handouts\/[\w-]+\/(?:index|solutions)\.html$/.test(x.u) && /^[\w-]{1,60}$/.test(x.h) && Date.now() - x.t < 7 * 864e5 && (x.n || 0) < 6;
    });
  }
  function fillSave(l) { try { if (l.length) localStorage.setItem(FILL_KEY, JSON.stringify(l.slice(-60))); else localStorage.removeItem(FILL_KEY); } catch (e) {} }
  function fillDrop(x) { fillSave(fillList().filter(function (y) { return !(y.id === x.id && y.h === x.h); })); }
  function fillRun(x) {
    return pageDoc(new URL(x.u, location.href).href).then(function (d) {
      if (!d) return;   /* 網路沒通：留在清單，下次再補 */
      var el = d.getElementById(x.h), e = WB.get(x.id), o = el && e ? handoutPayload(el) : null, patch = {};
      if (o) {
        if (/^（題目見/.test(x.q) && e.q === x.q && o.q) { patch.q = cutTex(o.q, 2000); if (!e.fig && o.fig && o.fig.length <= 40000) patch.fig = o.fig; }
        if (x.ns && e.sol === x.s && o.sol) { patch.sol = cutTex(o.sol + (x.tail || ""), 7800); if (!e.sfig && o.sfig && o.sfig.length <= 40000) patch.sfig = o.sfig; }
        if (/^（見講義/.test(x.a) && e.ans === x.a && o.ans) patch.ans = cutTex(o.ans, 500);
        if (Object.keys(patch).length) WB.update(x.id, patch);
      }
      fillDrop(x);   /* 補好了，或另一頁沒有這題（試閱版）、卡已刪：不再試 */
    });
  }
  function fillDrain() {
    var l = fillList();
    if (!l.length) { fillSave(l); return; }
    if (!window.fetch || !window.WB || !WB.get || !WB.update) return;
    l.forEach(function (x) { x.n = (x.n || 0) + 1; }); fillSave(l);
    l.reduce(function (p, x) { return p.then(function () { return fillRun(x); }); }, Promise.resolve()).catch(function (e) { console.warn("[handout-chat] 補收錯題失敗", e); });
  }
  /* 等 wb-store 載好再補上次沒補完的 */
  function fillBoot() {
    if (!fillList().length) return;
    var n = 0, h = setInterval(function () { if (window.WB && WB.update) { clearInterval(h); fillDrain(); } else if (++n > 60) clearInterval(h); }, 500);
  }
  function fillFromSibling(saved, p) {
    var box = p && p._box;
    if (!saved || !box || !window.fetch || !window.WB || !WB.update) return;
    var noQ = /^（題目見/.test(p.q), noS = !p.sol;
    if (!noQ && !noS) return;
    var a = box.classList.contains("sol") ? box.querySelector(".sol-h .back a") : box.querySelector(":scope > a.solink");
    var href = a ? a.getAttribute("href") || "" : box.id && !box.classList.contains("sol") ? "solutions.html#s-" + box.id.replace(/^[aq]-/, "") : "";   /* 平面向量的進階題沒有詳解本連結，照題號對 */
    var m = /^((?:index|solutions)\.html)#([\w-]+)$/.exec(href);
    if (!m) return;
    var x = { id: saved.id, u: new URL(m[1], location.href).pathname, h: m[2], q: saved.q, s: saved.sol, a: saved.ans, ns: noS ? 1 : 0, tail: p._tail || "", t: Date.now(), n: 0 };
    fillSave(fillList().concat([x]));
    fillRun(x);
  }
  /* 題卡收進錯題本（區塊按鈕、作答區、側欄、問老師共用） */
  function saveBox(p, extra) {
    var saved = saveToWrongbook(Object.assign({}, p, extra));
    fillFromSibling(saved, p);
    return saved;
  }
  function boxOfAnchor(id) {
    var el = null;
    try { el = id && (document.querySelector('[data-anchor="' + String(id).replace(/["\\]/g, "\\$&") + '"]') || document.getElementById(id)); } catch (e) {}
    return el;
  }
  /* 側欄、問老師：講的是某一題就收那一題（講解接在本書詳解後面）；不是題目就收框選的字或那一段，不收 textContent */
  function saveCtx(ctxObj, extra, talk) {
    var box = boxOfAnchor(ctxObj.anchorId), p = wbPayload(box);
    if (!p) return saveToWrongbook(Object.assign({
      src: CH_TITLE + "・" + (ctxObj.secTitle || ""), secTitle: ctxObj.secTitle,
      q: cutTex((!ctxObj.selIsLabel && ctxObj.sel) || (box && hText(box, ".hc-inline-bar, .hc-block-bar, .hc-workpad")) || ctxObj.sel || ctxObj.ctx || "", 600), sol: talk || ""
    }, extra));
    p._tail = talk ? "\n牛夫子的講解：\n" + talk : "";
    return saveBox(p, Object.assign({ secTitle: ctxObj.secTitle, sol: (p.sol + p._tail).trim() }, extra, { ans: p.ans }));
  }
  function wbSavedLabel(saved, word) {
    return saved ? ICONS.check + word + "（#" + esc(saved.id.slice(-4)) + "）" : "沒存成功，請再按一次或到錯題本手動新增";
  }

  /* ── 4. 根據區塊文字自動匹配最佳知識庫條目與工具 ── */
  // 題目 id → 知識條目：詳解本的 s- 前綴、步驟的 -stN 後綴先去掉，類題（sim）和同號範例同一條
  function exKey(anchorId) {
    var m = String(anchorId || "").replace(/^s-/, "").replace(/-st\d+$/, "").match(/^(?:ex|sim)(\d+-n?\d+)$/);   /* 新題代號 ex3-n2701（T-261130-fp） */
    return m ? "ex" + m[1] : "";
  }
  /* selText＝學生反白的內容（selTeX 換回的 $TeX$）：反白命中的條目優先於題號與所在節（老師 11-03：框三角不等式卻回正六邊形） */
  /* HC_CHAPTER.selSecFirst（國中 11-05：框葉形卻回扇形周長）：框選時只在「本節條目」裡找——
   *   本節條目＝match 裡寫了目前小節代號（例 /…|s1-4/）的條目。框的字命中本節的小條目、追問或條目就用；
   *   都沒命中就用本節條目的通用解釋，不拿別節的題目充數。本節沒有條目（範例區等）才照舊全章找。沒開的章行為不變。 */
  var SEL_SEC_FIRST = !!(window.HC_CHAPTER && window.HC_CHAPTER.selSecFirst);
  function kbIsHome(kb, secId) { return !!secId && /^s\d+-\d+$/.test(secId) && kb.match.test(secId); }
  function homeKbs(secId) { return SEL_SEC_FIRST ? KB.filter(function (k) { return kbIsHome(k, secId); }) : []; }

  /* 依 anchorId / 題號精準查找 KB 或 sub（T-261115-07：避免同節多個觀念框因共用 secId 而全部落入同一條 KB） */
  function matchAnchorOnly(anchorId) {
    if (!anchorId) return null;
    var rawId = String(anchorId).replace(/^s-/, "").replace(/-st\d+$/, "");
    var key = exKey(anchorId);
    for (var i = 0; i < KB.length; i++) {
      var subs = KB[i].subs || [];
      for (var j = 0; j < subs.length; j++) {
        var sa = subs[j].anchors || [], sids = subs[j].ids || [];
        if (sa.indexOf(anchorId) >= 0 || sa.indexOf(rawId) >= 0 || sids.indexOf(rawId) >= 0 || (key && sids.indexOf(key) >= 0)) {
          return { kb: KB[i], sub: subs[j], level: "sub", exact: true };
        }
      }
    }
    for (var k = 0; k < KB.length; k++) {
      var ka = KB[k].anchors || [], kids = KB[k].ids || [];
      if (ka.indexOf(anchorId) >= 0 || ka.indexOf(rawId) >= 0 || kids.indexOf(rawId) >= 0 || (key && kids.indexOf(key) >= 0)) {
        return { kb: KB[k], sub: null, level: "kb", exact: true };
      }
    }
    return null;
  }

  /* 區塊級精準配對（觀念框按鈕、範例／類題按鈕、詳解步驟按鈕與 DOM 標記共用） */
  function matchBlockFocus(anchorId, secId, labelTxt, text) {
    if (secLocked(secId)) return { kb: LOCK_KB, sub: null, level: "kb", exact: true };
    var byAnc = matchAnchorOnly(anchorId);
    if (byAnc) return byAnc;
    var probe = [labelTxt || "", text || ""].join(" ").trim();
    /* 練習本題目：先照題型找條目，只在那個條目的小條目裡比文字（小條目自己標了別的題型就不用）；12-02 R-1202-02 */
    var pk = pracOfAnchor(anchorId), pkb = kbOfPrac(pk, probe);
    if (pkb) {
      var pbase = pk.split(".").slice(0, 2).join("."), psubs = pkb.subs || [];
      for (var pj = 0; probe && pj < psubs.length; pj++) {
        var ps = psubs[pj];
        if (ps.match && ps.match.test(probe) && (!ps.prac || ps.prac === pk || ps.prac === pbase)) return { kb: pkb, sub: ps, level: "sub", exact: false };
      }
      return { kb: pkb, sub: null, level: "kb", exact: false };
    }
    if (probe) {
      /* 1. 先找本節 KB 的 subs 與主條目 */
      for (var h = 0; h < KB.length; h++) {
        if (!kbIsHome(KB[h], secId)) continue;
        var hsubs = KB[h].subs || [];
        for (var hj = 0; hj < hsubs.length; hj++) {
          if (hsubs[hj].match && hsubs[hj].match.test(probe)) {
            return { kb: KB[h], sub: hsubs[hj], level: "sub", exact: !!(labelTxt && hsubs[hj].match.test(labelTxt)) };
          }
        }
      }
      /* 2. 再找全章 KB 的 subs */
      for (var i = 0; i < KB.length; i++) {
        var subs = KB[i].subs || [];
        for (var j = 0; j < subs.length; j++) {
          if (subs[j].match && subs[j].match.test(probe)) {
            return { kb: KB[i], sub: subs[j], level: "sub", exact: !!(labelTxt && subs[j].match.test(labelTxt)) };
          }
        }
      }
    }
    var mk = matchKb(anchorId, secId, text, "");
    var exactKb = !!(labelTxt && mk && mk.match && mk.match.test(labelTxt));
    return { kb: mk, sub: null, level: "kb", exact: exactKb };
  }

  function matchKb(anchorId, secId, text, msg, selText) {
    if (secLocked(secId)) return LOCK_KB;
    var hk = selText ? homeKbs(secId) : [];
    if (hk.length) { for (var h0 = 0; h0 < hk.length; h0++) if (hk[h0].match.test(selText)) return hk[h0]; return hk[0]; }
    if (selText) for (var s0 = 0; s0 < KB.length; s0++) if (KB[s0].match.test(selText)) return KB[s0];
    var byAnc = matchAnchorOnly(anchorId);
    if (byAnc) return byAnc.kb;
    var byPrac = kbOfPrac(pracOfAnchor(anchorId), [text || "", msg || ""].join(" "));
    if (byPrac) return byPrac;
    /* 先比對不含 secId 的文字，避免同節排前面的 KB 靠 |s1-4 等節次代號攔截同節其他觀念框 */
    var textOnly = [anchorId || "", text || "", msg || ""].join(" ");
    for (var i = 0; i < KB.length; i++) {
      if (KB[i].match.test(textOnly)) return KB[i];
    }
    if (secId) {
      for (var s1 = 0; s1 < KB.length; s1++) {
        if (KB[s1].match.test(secId)) return KB[s1];
      }
    }
    var sm = secMetaOf(secId);
    for (var j = 0; j < KB.length; j++) {
      if (KB[j].tool === sm.tool) return KB[j];
    }
    return LOCKED_PARTS.length || !KB.length ? LOCK_KB : KB[0];   /* 試閱版：對不到本節條目就不拿別節的頂替 */
  }

  /* 框選的精準配對（11-04 T-261104-20，方案 §6-3）：小條目 → 大條目的追問（追問帶 match）→ 大條目。
   *   KB 條目可以帶 subs: [{ match, explain, why, fig, trap, checkQ, checkOpts, followups }]，
   *   追問 {q, a} 可以帶 match（學生框的字命中就把這條追問的答案放最上面）。
   *   回傳 { kb, sub, fq, level: "sub" | "fq" | "kb" }；level＝"kb" 代表只配到整節，抽屜頂部要明講。 */
  function matchFocus(anchorId, secId, text, msg, selText) {
    if (selText) {
      var hk = homeKbs(secId);
      if (hk.length) {
        for (var h = 0; h < hk.length; h++) {
          var hs = hk[h].subs || [];
          for (var hj = 0; hj < hs.length; hj++) if (hs[hj].match && hs[hj].match.test(selText)) return { kb: hk[h], sub: hs[hj], level: "sub" };
        }
        for (var h2 = 0; h2 < hk.length; h2++) {
          var hf = hk[h2].followups || [];
          for (var hq = 0; hq < hf.length; hq++) if (hf[hq] && typeof hf[hq] === "object" && hf[hq].a && hf[hq].match && hf[hq].match.test(selText)) return { kb: hk[h2], fq: hf[hq], level: "fq" };
        }
        var byAncH = matchAnchorOnly(anchorId);
        if (byAncH && byAncH.sub) return byAncH;
        return { kb: matchKb(anchorId, secId, text, msg, selText), level: "kb" };
      }
      for (var i = 0; i < KB.length; i++) {
        var subs = KB[i].subs || [];
        for (var j = 0; j < subs.length; j++) if (subs[j].match && subs[j].match.test(selText)) return { kb: KB[i], sub: subs[j], level: "sub" };
      }
      for (var a = 0; a < KB.length; a++) {
        var fs = KB[a].followups || [];
        for (var b = 0; b < fs.length; b++) {
          var f = fs[b];
          if (f && typeof f === "object" && f.a && f.match && f.match.test(selText)) return { kb: KB[a], fq: f, level: "fq" };
        }
      }
    }
    var byAnc = matchAnchorOnly(anchorId);
    if (byAnc && byAnc.sub) return byAnc;
    return { kb: matchKb(anchorId, secId, text, msg, selText), level: "kb" };
  }
  function hasFormula(s) { return /\$[^$]+\$/.test(String(s || "")); }

  function formatExplainHtml(raw) {
    var s = esc(raw || "");
    s = s.replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>");
    return s.split(/\n+/).map(function (line) {
      return "<p>" + line + "</p>";
    }).join("");
  }

  /* 追問膠囊（2026-11-03 產品部，老師裁定「照建議修」）：KB 的 followups 可以是字串，也可以是 {q, a}；
   *   有 a＝講義內建的答案，沒登入（或雲端失敗）時直接顯示；沒有 a 的追問、自己打字的問題，本地不假裝回答。
   *   高中教材部的答案檔 [{kbMatch, q, a}] 用 addFollowupAnswers() 併進來（q 要一字不差對上 KB 裡的追問）。 */
  function fqText(f) { return typeof f === "string" ? f : (f && f.q) || ""; }
  function fqClean(s) { return String(s || "").replace(/^\u{1F525}\s*/u, "").trim(); }
  function fqFind(kb, q) {
    var qc = fqClean(q);
    var lists = [kb].concat(KB);
    KB.forEach(function (x) { (x.subs || []).forEach(function (s) { lists.push(s); }); });   /* 小條目自己的追問也要找得到 */
    for (var i = 0; i < lists.length; i++) {
      var fs = (lists[i] && lists[i].followups) || [];
      for (var j = 0; j < fs.length; j++) if (typeof fs[j] === "object" && fs[j].a && fqClean(fqText(fs[j])) === qc) return fs[j];
    }
    return null;
  }
  function fqAnswer(kb, q) { var f = fqFind(kb, q); return f ? f.a : ""; }
  /* useExplain：追問的答案直接用所屬條目的 explain（避免同一段推導寫兩份） */
  KB.forEach(function (k) { (k.followups || []).forEach(function (f) { if (f && typeof f === "object" && f.useExplain && !f.a) { f.a = k.explain; if (!f.fig && k.fig) f.fig = k.fig; } }); });
  /* 自己打字的問題（2026-11-12 老師實測「為什麼係數和要等於1」答不了）：只在本條目、帶 match 的追問明確命中時才回內建答案 */
  function fqTyped(kb, msg) {
    var fs = (kb && kb.followups) || [];
    for (var i = 0; i < fs.length; i++) if (fs[i] && typeof fs[i] === "object" && fs[i].a && fs[i].match && fs[i].match.test(String(msg || ""))) return fs[i];
    return null;
  }
  /* 逐題說明（idNotes：題號 → 這一題最關鍵的一步），範例、類題各自一條 */
  function idNoteOf(kb, anchorId) {
    var key = String(anchorId || "").replace(/^s-/, "").replace(/-st\d+$/, "");
    var n = kb && kb.idNotes && kb.idNotes[key];
    return n ? n + "\n\n" : "";
  }

  /* 圖（2026-11-04 產品部，老師原則「幾何最直白的解釋就是畫出來給他看」）：KB 條目和追問 {q, a} 都可以帶 fig。
   *   fig 可以是：圖鍵字串（先查 window.HC_CHAPTER_FIGS = { 圖鍵: "<svg…>" }，國中放在 chat-figs.js；
   *   查不到就當講義裡現有圖的 id，"dpsvg" 或 "#dpsvg"）、inline SVG 字串（"<svg …>…</svg>"）、
   *   物件 { key | ref | svg, cap: "圖說" }，或以上的陣列（最多 3 張）。
   *   抽屜裡顯示在說明文字下面，點了放大；找不到的圖略過並在主控台提醒。 */
  function figList(fig) {
    if (!fig) return [];
    var arr = Array.isArray(fig) ? fig : [fig];
    return arr.map(function (f) {
      if (typeof f === "string") f = /^\s*<svg[\s>]/i.test(f) ? { svg: f } : { key: f };
      if (f && f.key && !f.svg && !f.ref) {
        var bank = window.HC_CHAPTER_FIGS || {}, k = String(f.key).replace(/^#/, "");
        f = Object.assign({}, f, bank[k] ? { svg: bank[k] } : { ref: k });
      }
      return f && (f.svg || f.ref) ? f : null;
    }).filter(Boolean).slice(0, 3);
  }
  function cleanSvg(str) {
    return String(str || "").replace(/<script[\s\S]*?<\/script\s*>/gi, "").replace(/<foreignObject[\s\S]*?<\/foreignObject\s*>/gi, "")
      .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "").replace(/(href\s*=\s*["']?)\s*javascript:/gi, "$1#");
  }
  /* SVG 只有 width/height 沒有 viewBox 時補上，抽屜裡才能縮到 max-width:100% 不被裁掉 */
  function fixViewBox(sv, from) {
    if (sv.getAttribute("viewBox")) return;
    var w = parseFloat(from.getAttribute("width")), h = parseFloat(from.getAttribute("height"));
    if (w && h) sv.setAttribute("viewBox", "0 0 " + w + " " + h);
  }
  function figInner(f) {
    if (f.svg) {
      if (!/^\s*<svg[\s>]/i.test(f.svg)) return "";
      var box = document.createElement("div"); box.innerHTML = cleanSvg(f.svg);
      var sv = box.querySelector("svg");
      if (!sv) return "";
      fixViewBox(sv, sv);
      return sv.outerHTML;
    }
    var id = String(f.ref).replace(/^#/, ""), el = document.getElementById(id);
    if (!el || el.closest("#hc-drawer")) { console.warn("[handout-chat] KB 的圖找不到（圖鍵不在 HC_CHAPTER_FIGS、講義也沒有這個 id）：", id); return ""; }
    lzAll(el);   /* 己：指到的是空位 svg 時先掛回原頁那張 */
    var c = mpUndo(el.cloneNode(true));
    c.removeAttribute("id");
    if (c.tagName && c.tagName.toLowerCase() === "svg") fixViewBox(c, el);
    return c.outerHTML;
  }
  function figsHtml(figs) {
    var items = (figs || []).map(function (f) {
      var inner = figInner(f);
      return inner ? '<figure class="hc-fig" tabindex="0" role="button" aria-label="點開放大圖">' +
        '<div class="hc-fig-img">' + inner + '</div>' +
        '<figcaption>' + (f.cap ? esc(f.cap) + "　" : "") + '<span class="hc-fig-zoom">點圖放大</span></figcaption></figure>' : "";
    }).join("");
    return items ? '<div class="hc-figs">' + items + '</div>' : "";
  }
  function openFigZoom(fig) {
    var img = fig.querySelector(".hc-fig-img");
    if (!img) return;
    var ov = document.createElement("div");
    ov.className = "hc-figzoom";
    ov.setAttribute("role", "dialog");
    ov.setAttribute("aria-label", "放大圖");
    var cap = fig.querySelector("figcaption"), capTxt = cap ? cap.textContent.replace("點圖放大", "").trim() : "";
    ov.innerHTML = '<div class="hc-figzoom-box"><button type="button" class="hc-figzoom-x" aria-label="關閉">×</button>' +
      '<div class="hc-figzoom-img">' + img.innerHTML + '</div>' + (capTxt ? '<div class="hc-figzoom-cap">' + esc(capTxt) + '</div>' : "") + '</div>';
    function close() { ov.remove(); document.removeEventListener("keydown", onKey, true); fig.focus(); }
    function onKey(e) { if (e.key === "Escape") { e.stopPropagation(); e.preventDefault(); close(); } }
    ov.addEventListener("click", function (e) { if (e.target === ov || e.target.closest(".hc-figzoom-x")) close(); });
    document.addEventListener("keydown", onKey, true);
    document.body.appendChild(ov);
    ov.querySelector(".hc-figzoom-x").focus();
  }
  function bindFigs(root) {
    (root.querySelectorAll(".hc-fig") || []).forEach(function (f) {
      f.addEventListener("click", function () { openFigZoom(f); });
      f.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openFigZoom(f); } });
    });
  }
  /* ── 正文圖點開放大（12-02 R-1202-03 A）：主講義、詳解本、練習本的 SVG 圖在手機縮到字看不清楚（實際字級 < 11px）時，
   * 圖下面出現「點我放大」、點圖或點鈕都開側欄同一個放大框。按鈕沒有文字（字用 CSS 畫），不影響說明指紋；
   * 互動元件（.interactive-box）、教練介面、按鈕裡的小圖示不算。 */
  var FZ_SKIP = ".topbar, #hc-drawer,#hc-pop, #hc-mark-pop, .hc-topbar, .hc-figzoom, .hc-workpad, .hc-note-sheet, .interactive-box, button, a, .hc-fig, .katex, mjx-container";
  function fzCandidates() {
    var out = [];
    document.querySelectorAll("svg").forEach(function (sv) {
      if (sv.parentNode && sv.parentNode.closest && sv.parentNode.closest("svg")) return;
      if (sv.closest(FZ_SKIP)) return;
      if (sv.hasAttribute("data-lz")) return;   /* 己：還沒掛的空位（沒有字）不判，掛上來再量（lzsvg-mount） */
      var vb = (sv.getAttribute("viewBox") || "").split(/[\s,]+/).map(parseFloat);
      var vw = vb.length === 4 ? vb[2] : parseFloat(sv.getAttribute("width"));
      if (!(vw >= 120 && vw <= 3000)) return;   /* KaTeX 根號、箭頭的 svg viewBox 寬 400000 */
      out.push({ sv: sv, vw: vw });
    });
    return out;
  }
  function fzMeasure() {
    /* 先全部量完再一起改：量一張、插一顆鈕、再量下一張，長頁面每張都會整頁重排（12-03 平面向量主講義因此 load 要 20 多秒） */
    var rows = fzCandidates().map(function (c) {
      var w = c.sv.getBoundingClientRect().width, t = w ? c.sv.querySelector("text") : null, fs = 13;
      if (t) { var f = parseFloat(getComputedStyle(t).fontSize); if (f > 0 && f < 60) fs = f; }
      return { sv: c.sv, w: w, small: !w ? false : (t ? fs * (w / c.vw) < 11 : w / c.vw < 0.6) };
    });
    rows.forEach(function (r) {
      var sv = r.sv;
      if (!r.small) { if (sv.__hcFz) sv.classList.remove("hc-fz-small"); return; }   /* 收起來的（證明、詳解、類題）打開後再量；不夠小的不插鈕 */
      if (!sv.__hcFz) {
        sv.__hcFz = 1;
        sv.classList.add("hc-fz");
        var b = document.createElement("button");
        b.type = "button"; b.className = "hc-fz-btn"; b.setAttribute("aria-label", "放大這張圖");
        b.addEventListener("click", function (e) { e.preventDefault(); e.stopPropagation(); openSvgZoom(sv, b); });
        sv.insertAdjacentElement("afterend", b);
        sv.addEventListener("click", function (e) {
          if (!sv.classList.contains("hc-fz-small")) return;
          e.preventDefault(); e.stopPropagation(); openSvgZoom(sv, b);
        });
      }
      sv.classList.add("hc-fz-small");
    });
  }
  var fzTimer = 0;
  /* 量圖放到瀏覽器閒下來的時候做（最多等 1.5 秒）：量尺寸要版面是最新的，忙的時候量會逼整頁當場重排，
   * 平面向量主講義載入時因此多卡 2 秒（12-07 T-261207-pdA-jank）。閒下來時版面通常已經排好，量起來幾乎不花時間 */
  function fzIdle() {
    if (window.requestIdleCallback) window.requestIdleCallback(function () { fzMeasure(); }, { timeout: 1500 });
    else fzMeasure();
  }
  function fzSoon(ms) { clearTimeout(fzTimer); fzTimer = setTimeout(fzIdle, ms || 250); }
  function initFigZoom() {
    /* 等頁面 load 完（KaTeX 排完）才開始量：載入中摺疊一直開合，每次都量會拖慢載入（12-03 量到多 2 秒） */
    var ready = false;
    function start() { if (ready) return; ready = true; fzSoon(300); setTimeout(fzIdle, 2500); }
    if (document.readyState === "complete") start(); else window.addEventListener("load", start);
    window.addEventListener("resize", function () { if (ready) fzSoon(300); });
    document.addEventListener("toggle", function () { if (ready) fzSoon(300); }, true);   /* details 打開 */
    document.addEventListener("lzsvg-mount", function () { if (ready) fzSoon(300); });   /* 己：晚掛的圖掛上來了 */
    document.addEventListener("click", function (e) {
      if (!ready || (e.target && e.target.closest && e.target.closest("#hc-drawer, .hc-figzoom"))) return;
      fzSoon(400);   /* 看證明、看類題、產生新題 */
    }, true);
  }
  /* ── 頂欄：目前在哪一節＋詳解本／練習本跳題（12-02 R-1202-03 C）──
   * 頁面的 .topbar 是教材部的，這裡只在執行時往裡面加一個節名欄和一顆「跳題」鈕，寬度在 handout-chat.css 放寬。 */
  var TN_HEAD_SKIP = ".hc-topbar, #hc-drawer, .ex, .sim, .sol, .fx, .gcard, .callout, .bx, .q, .hc-focus, .hc-figzoom";
  function tnHeads() {
    var wrap = document.querySelector("main.wrap") || document.querySelector(".wrap");
    if (!wrap) return [];
    return Array.prototype.filter.call(wrap.querySelectorAll("h2, h3"), function (h) {
      return !h.closest(TN_HEAD_SKIP) && h.getClientRects().length && (h.textContent || "").trim();
    });
  }
  function tnHeadHtml(h) {
    var c = mpUndo(h.cloneNode(true));
    c.querySelectorAll("button, .badge, .tag, .hc-inline-bar, .hc-block-bar, a.back, .back").forEach(function (n) { n.remove(); });
    c.querySelectorAll("[id]").forEach(function (n) { n.removeAttribute("id"); });
    return c.innerHTML.replace(/\s+/g, " ").trim();
  }
  function initTopNav() {
    var inner = document.querySelector(".topbar .topbar-inner");
    if (!inner || inner.querySelector(".hc-tb-sec")) return;
    var bar = inner.parentNode;
    var secEl = document.createElement("span");
    secEl.className = "hc-tb-sec";
    secEl.setAttribute("aria-live", "polite");
    var crumb = inner.querySelector(".crumb");
    if (crumb) crumb.insertAdjacentElement("afterend", secEl); else inner.appendChild(secEl);
    var heads = [], lastKey = "", ticking = false;
    function refreshHeads() { heads = tnHeads(); }
    function update() {
      ticking = false;
      var y = (bar.getBoundingClientRect().bottom || 0) + 16, h2 = null, h3 = null;
      for (var i = 0; i < heads.length; i++) {
        var t = heads[i].getBoundingClientRect().top;
        if (t > y) break;
        if (heads[i].tagName === "H2") { h2 = heads[i]; h3 = null; } else h3 = heads[i];
      }
      var key = (h2 ? heads.indexOf(h2) : -1) + ":" + (h3 ? heads.indexOf(h3) : -1);
      if (key === lastKey) return;
      lastKey = key;
      if (!h2 && !h3) { secEl.innerHTML = ""; inner.classList.remove("hc-tb-has-sec"); return; }
      secEl.innerHTML = (h2 ? '<span class="hc-tb-s2">' + tnHeadHtml(h2) + '</span>' : "") +
        (h3 ? '<span class="hc-tb-s3">' + (h2 ? "▸ " : "") + tnHeadHtml(h3) + '</span>' : "");
      inner.classList.add("hc-tb-has-sec");
    }
    function soon() { if (!ticking) { ticking = true; setTimeout(update, 80); } }   /* 不用 rAF：背景分頁 rAF 會停 */
    /* 標題清單延後重抓、合併多次觸發：載入時頁面會一次開合很多摺疊，每次都量會反覆整頁重排（12-03） */
    var headTimer = 0;
    function headsSoon(ms) { clearTimeout(headTimer); headTimer = setTimeout(function () { refreshHeads(); lastKey = ""; update(); }, ms || 300); }
    headsSoon(1500);
    window.addEventListener("scroll", function () { if (heads.length) soon(); }, { passive: true });
    window.addEventListener("resize", function () { headsSoon(300); });
    document.addEventListener("toggle", function () { headsSoon(400); }, true);
    secEl.addEventListener("click", function () {
      var h = heads.filter(function (x, i) { return i <= +lastKey.split(":")[0] && x.tagName === "H2"; }).pop();
      if (h) tnGo(h);
    });
    if (!document.getElementById("jh-search-btn") && /^(solutions|practice)$/.test(PG_PAGE)) initJump(inner, bar);
  }
  function tnGo(el) {
    var bar = document.querySelector(".topbar"), off = bar ? bar.getBoundingClientRect().bottom + 8 : 8;
    window.scrollTo({ top: window.pageYOffset + el.getBoundingClientRect().top - off, behavior: "auto" });
    el.classList.add("hc-jump-flash");
    setTimeout(function () { el.classList.remove("hc-jump-flash"); }, 1600);
  }
  function tnNorm(s) {
    return String(s || "").replace(/[０-９]/g, function (d) { return String.fromCharCode(d.charCodeAt(0) - 0xFEE0); })
      .replace(/[－‐–—−]/g, "-").replace(/[\s　]+/g, "").toLowerCase();
  }
  function jumpIndex() {
    var out = [];
    function add(el, label, sub) {
      if (!el || !label || !el.getClientRects().length) return;
      out.push({ el: el, label: label.replace(/\s+/g, " ").trim(), sub: (sub || "").replace(/\s+/g, " ").trim() });
    }
    document.querySelectorAll(".wrap .sol").forEach(function (s) {
      var h = s.querySelector(".sol-h"); if (!h) return;
      var t = (h.firstChild && h.firstChild.nodeType === 3 ? h.firstChild.nodeValue : h.textContent) || "";
      var p = t.split(/[｜|]/);
      add(s, p[0], p.slice(1).join("｜"));
    });
    document.querySelectorAll(".wrap div.fx").forEach(function (f) {
      var no = f.querySelector(".fxh .no"), kw = f.querySelector(".fxh .kw");
      add(f, no ? no.textContent : f.id, kw ? kw.textContent : "");
    });
    document.querySelectorAll(".wrap .gcard[data-key]").forEach(function (g) {
      var t = g.querySelector(".gt span");
      add(g, (g.getAttribute("data-key") || "").split(".")[0], t ? t.textContent : "");
    });
    tnHeads().forEach(function (h) { if (h.tagName === "H2") add(h, h.textContent, ""); });
    return out;
  }
  function initJump(inner, bar) {
    var btn = document.createElement("button");
    btn.type = "button"; btn.className = "hc-tb-jump"; btn.setAttribute("aria-expanded", "false");
    btn.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="6.5" cy="6.5" r="4.5" fill="none" stroke="currentColor" stroke-width="1.8"/><line x1="10" y1="10" x2="14.5" y2="14.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg><span>跳題</span>';
    btn.title = "輸入題號（例如 2-14、A5、L3-12）或關鍵字跳過去";
    var sp = inner.querySelector(".spacer");
    if (sp && sp.nextSibling) inner.insertBefore(btn, sp.nextSibling); else inner.appendChild(btn);
    var panel = document.createElement("div");
    panel.className = "hc-jump-panel"; panel.hidden = true;
    panel.innerHTML = '<form class="hc-jump-form"><input type="search" class="hc-jump-in" placeholder="題號或關鍵字：2-14、A5、L3-12、內積" aria-label="跳到哪一題" autocomplete="off"><button type="submit">跳過去</button></form><div class="hc-jump-list" role="listbox"></div>';
    bar.appendChild(panel);
    var input = panel.querySelector(".hc-jump-in"), list = panel.querySelector(".hc-jump-list"), hits = [];
    function search() {
      var q = tnNorm(input.value);
      if (!q) { hits = []; list.innerHTML = '<div class="hc-jump-empty">打題號就好，例如「2-14」「A5」「L3-12」；也可以打題名裡的字。</div>'; return; }
      var idx = jumpIndex();
      var exact = [], part = [];
      idx.forEach(function (x) {
        var l = tnNorm(x.label), s = tnNorm(x.sub);
        if (l === q || new RegExp("(^|[^0-9a-z])" + q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "$").test(l)) exact.push(x);
        else if (l.indexOf(q) >= 0 || s.indexOf(q) >= 0) part.push(x);
      });
      hits = exact.concat(part).slice(0, 12);
      list.innerHTML = hits.length ? hits.map(function (x, i) {
        return '<button type="button" class="hc-jump-item" data-i="' + i + '"><b>' + esc(x.label) + '</b>' + (x.sub ? '<span>' + esc(sliceTex(x.sub, 40)) + '</span>' : "") + '</button>';
      }).join("") : '<div class="hc-jump-empty">找不到「' + esc(input.value.trim()) + '」。題目要在畫面上（沒鎖住的層級）才找得到。</div>';
      renderKatex(list);
    }
    function close() { panel.hidden = true; btn.setAttribute("aria-expanded", "false"); }
    function go(i) { var x = hits[i]; if (!x) return; close(); tnGo(x.el); }
    btn.addEventListener("click", function () {
      panel.hidden = !panel.hidden; btn.setAttribute("aria-expanded", String(!panel.hidden));
      if (!panel.hidden) { search(); input.focus(); input.select(); }
    });
    input.addEventListener("input", search);
    input.addEventListener("keydown", function (e) { if (e.key === "Escape") { close(); btn.focus(); } });
    panel.querySelector(".hc-jump-form").addEventListener("submit", function (e) { e.preventDefault(); go(0); });
    list.addEventListener("click", function (e) { var b = e.target.closest(".hc-jump-item"); if (b) go(+b.getAttribute("data-i")); });
    document.addEventListener("click", function (e) { if (!panel.hidden && !panel.contains(e.target) && !btn.contains(e.target)) close(); });
  }
  function openSvgZoom(sv, back) {
    lzAll(sv);   /* 己 */
    var c = sv.cloneNode(true);
    c.removeAttribute("id"); c.removeAttribute("width"); c.removeAttribute("height");
    c.classList.remove("hc-fz", "hc-fz-small");
    c.removeAttribute("style");
    fixViewBox(c, sv);
    if (!c.getAttribute("viewBox")) { var r = sv.getBBox ? sv.getBBox() : null; if (r && r.width) c.setAttribute("viewBox", [r.x, r.y, r.width, r.height].join(" ")); }
    var host = sv.closest("figure"), cap = host && host.querySelector("figcaption");
    var capTxt = cap ? cap.textContent.trim() : (sv.getAttribute("aria-label") || "");
    var box = document.createElement("div");
    box.className = "hc-fig";
    box.innerHTML = '<div class="hc-fig-img"></div><figcaption></figcaption>';
    box.querySelector(".hc-fig-img").appendChild(c);
    box.querySelector("figcaption").textContent = capTxt;
    box.focus = function () { try { back.focus(); } catch (e) {} };
    openFigZoom(box);
  }
  function addFollowupAnswers(list) {
    var miss = [];
    (list || []).forEach(function (x) {
      if (!x || !x.q || !x.a) return;
      var hit = false;
      KB.forEach(function (kb) {
        if (x.kbMatch && !(kb.match.source === x.kbMatch || kb.match.test(x.kbMatch))) return;
        (kb.followups || []).forEach(function (f, j) {
          if (fqText(f).trim() === String(x.q).trim()) { kb.followups[j] = { q: fqText(f), a: x.a, fig: x.fig || (typeof f === "object" && f.fig) || undefined }; hit = true; }
        });
      });
      if (!hit) miss.push(x.q);
    });
    if (miss.length) console.warn("[handout-chat] 這些追問在 KB 裡找不到一字不差的題目：", miss);
    return miss;
  }
  window.HandoutChatFollowups = { add: addFollowupAnswers };

  /* 小條目與追問的圖（2026-11-05 高中教材部，HANDOUT_SPEC §5-2「算式說明要配圖」）：
   *   章節的 chat-figs.js（要在本檔之前載入）放 window.HC_CHAPTER_FIGS = { 圖鍵: "<svg…>" } 與
   *   window.HC_KB_FIGS = { sub: { "10-1": {key, cap} }, fq: [ { kb: 4, q: "追問原文（一字不差）", fig: {key, cap} } ] }。
   *   小條目用「第幾條-第幾個」；追問用問題原文對應（答案檔併入時會把字串追問換成物件，用編號會錯位）。 */
  function kbByNo(n) {
    n = +n;
    for (var i = 0; i < KB.length; i++) if (+KB[i].no === n) return KB[i];
    return KB.some(function (k) { return k.no != null; }) ? null : KB[n - 1];   /* 有 no 的章：試閱版拿掉的條目就是沒有 */
  }
  function addKbFigs(spec) {
    if (!spec) return;
    var miss = [];
    Object.keys(spec.sub || {}).forEach(function (k) {
      var m = /^(\d+)-(\d+)$/.exec(k), kb = m && kbByNo(m[1]), s = kb && kb.subs && kb.subs[+m[2] - 1];
      if (s) s.fig = spec.sub[k]; else if (kb || !m) miss.push("sub " + k);
    });
    (spec.fq || []).forEach(function (x) {
      var kb = kbByNo(x.kb), hit = false;
      ((kb && kb.followups) || []).forEach(function (f, j) {
        if (typeof f !== "object" || fqText(f).trim() !== String(x.q).trim()) return;   /* 字串追問沒有內建答案，不掛圖 */
        f.fig = x.fig; hit = true;
      });
      if (!hit && kb) miss.push("fq " + x.kb + "：" + x.q);
    });
    if (miss.length) console.warn("[handout-chat] 這些圖對不到 KB：", miss);
  }
  if (window.HC_KB_FIGS) addKbFigs(window.HC_KB_FIGS);
  window.HandoutChatFigs = { add: addKbFigs };

  /* 本地答不了的問題：照實說，再列出有內建答案的追問 */
  function honestLocal(kb, ctxObj, cloudErr) {
    var answered = (kb.followups || []).filter(function (f) { return typeof f === "object" && f.a; });
    var why = cloudErr ? (/次數|輪|額度/.test(String(cloudErr)) ? String(cloudErr) + "\n這題講義內建的教練答不了，可以先收進錯題本、標成要問老師。" : "雲端的牛夫子暫時連不上，講義內建的教練答不了這一題。可以先收進錯題本、標成要問老師。")
      : !cloudLoaded() ? "這題講義內建的教練答不了；到錯題本網站登入後，可以問雲端的牛夫子。"
      : !explainReady() ? "這題講義內建的教練答不了。雲端的牛夫子即將開放，現在可以先收進錯題本、標成要問老師。"
      : "這題要登入錯題本後問雲端的牛夫子，講義內建的教練答不了。";
    return {
      explain: why + (answered.length ? "\n先看看下面這幾個常見追問，點了就有答案。" : ""),
      checkQuestion: "", checkOpts: [],
      quickFollowups: answered,
      askType: "def", toolId: ctxObj.tool || kb.tool, practiceAnchor: ctxObj.prac || kb.prac,
      source: "kb", honest: true
    };
  }

  /* 組出本地知識庫的蘇格拉底回覆（依學生點的是「講解」「為什麼」「常錯陷阱」或追問自動切換焦點）
   *   how.src＝fq（追問膠囊）有內建答案就回答案；fq 沒答案、free（自己打字）→ honestLocal */
  function buildLocalResponse(ctxObj, msg, how) {
    how = how || {};
    var kb = matchKb(ctxObj.anchorId, ctxObj.sec, (ctxObj.sel || "") + " " + (ctxObj.ctx || ""), msg, ctxObj.selIsLabel ? "" : (ctxObj.sel || ""));
    if (how.src === "fq" || how.src === "free") {
      var fqHit = how.src === "fq" ? fqFind(kb, msg) : fqTyped(kb, msg), ans = fqHit ? fqHit.a : "";
      if (!ans) return honestLocal(kb, ctxObj, how.cloudErr);
      return {
        explain: ans, figs: figList(fqHit.fig), checkQuestion: fqHit.checkQ || fqHit.checkQuestion || "", checkOpts: fqHit.checkOpts || [],
        quickFollowups: (kb.followups || []).filter(function (f) { return fqClean(fqText(f)) !== fqClean(msg); }),
        askType: /常錯|陷阱/.test(msg || "") ? "trap" : /為什麼|怎麼來/.test(msg || "") ? "why" : "def",
        toolId: ctxObj.tool || kb.tool, practiceAnchor: ctxObj.prac || kb.prac, source: "kb",
        hotFaq: !!(fqHit.hot || fqHit.faq || /^\u{1F525}/u.test(fqText(fqHit)))
      };
    }
    /* 按鈕帶來的題型（how.askType）優先；以前用問句猜，框到的字裡有「注意」「為什麼」會猜錯 */
    var isTrap = how.askType ? how.askType === "trap" : /常錯|陷阱|坑|注意/.test(msg || "");
    var isWhy = how.askType ? how.askType === "why" : /為什麼|推導|怎麼來|證明/.test(msg || "");
    var isStep = how.askType ? how.askType === "step" : /哪一步|步驟|跳太快|怎麼算|下手/.test(msg || "");
    var askType = isTrap ? "trap" : isWhy ? "why" : isStep ? "step" : "def";

    /* 框選（src=sel）：先找小條目、帶 match 的追問，配不到才用整條（方案 §6-2、6-3） */
    if (how.src === "sel" && !ctxObj.selIsLabel) {
      var fc = matchFocus(ctxObj.anchorId, ctxObj.sec, (ctxObj.sel || "") + " " + (ctxObj.ctx || ""), msg, ctxObj.sel || "");
      var fk = fc.kb, sub = fc.sub, wantWhy = hasFormula(ctxObj.sel);
      var base = {
        toolId: ctxObj.tool || fk.tool, practiceAnchor: ctxObj.prac || fk.prac, source: "kb",
        askType: askType, level: fc.level
      };
      if (sub) {
        var subWhy = sub.why && (wantWhy || !sub.explain) ? "\n\n**為什麼這樣推**：\n" + sub.why : "";
        return Object.assign(base, {
          explain: isTrap ? (sub.trap || fk.trap) : (sub.explain || "") + subWhy,
          trapBroad: isTrap && !sub.trap,
          figs: figList(sub.fig),
          checkQuestion: isTrap ? "" : (sub.checkQ || ""), checkOpts: isTrap ? [] : (sub.checkOpts || []),
          quickFollowups: sub.followups || []
        });
      }
      if (fc.fq) {
        return Object.assign(base, {
          explain: isTrap ? fk.trap : fc.fq.a, trapBroad: isTrap,
          figs: isTrap ? [] : figList(fc.fq.fig), checkQuestion: "", checkOpts: [],
          quickFollowups: (fk.followups || []).filter(function (f) { return f !== fc.fq; })
        });
      }
      if (isTrap) {
        return Object.assign(base, {
          explain: fk.trap, trapBroad: true, figs: [], checkQuestion: "", checkOpts: [],
          quickFollowups: fk.followups || []
        });
      }
      kb = fk;
      return Object.assign(base, {
        explain: idNoteOf(kb, ctxObj.anchorId) + kb.explain + (kb.why && wantWhy ? "\n\n**為什麼這樣推**：\n" + kb.why : ""),
        figs: figList(kb.fig), checkQuestion: kb.checkQ, checkOpts: kb.checkOpts || [],
        quickFollowups: kb.followups || []
      });
    }

    var bf = matchBlockFocus(ctxObj.anchorId, ctxObj.sec, ctxObj.selIsLabel ? ctxObj.sel : "", (ctxObj.sel || "") + " " + (ctxObj.ctx || ""));
    kb = bf.kb;
    var bsub = bf.sub, target = bsub || kb;
    var effTool = (bsub && bsub.tool) || ctxObj.tool || kb.tool;
    var effPrac = (bsub && bsub.prac) || ctxObj.prac || kb.prac;
    var expTxt = target.explain || kb.explain || "";
    var trapTxt = target.trap || kb.trap || "";
    var explainBody = idNoteOf(kb, ctxObj.anchorId) + expTxt + (target.why && isWhy ? "\n\n**為什麼這樣推**：\n" + target.why : "");
    if (isTrap) {
      explainBody = trapTxt + "\n\n**回頭看觀念**：\n" + expTxt.split("\n")[0] + "\n" + (expTxt.split("\n")[1] || "");
    } else if (isStep && ctxObj.ctx) {
      explainBody = idNoteOf(kb, ctxObj.anchorId) + "**這題的破題步驟**：\n" +
        /* 以前寫「你標出的「範例 3-1」」：這裡只有按鈕會到（框選在上面 src=sel 那段先回了），傳進來的是範例標題或「第 N 步」，不是學生標的條件（12-03 老師「先修這兩個」） */
        "① **先認出關鍵條件**：" + "這題屬於「" + (TOOL_MAP[effTool] ? TOOL_MAP[effTool].n : CH_TOPIC) + "」" + "。\n" +
        "② **用到的工具**：\n" + expTxt + "\n" +
        "③ **下筆前先注意**：\n" + trapTxt.split("\n").slice(0, 2).join("\n");
    }

    return {
      explain: explainBody,
      figs: figList(bsub ? bsub.fig : kb.fig),
      checkQuestion: target.checkQ || kb.checkQ,
      checkOpts: target.checkOpts || kb.checkOpts || [],
      quickFollowups: (bsub && bsub.followups && bsub.followups.length ? bsub.followups : kb.followups) || ["為什麼這個公式成立？", "這裡段考最常錯什麼？", "給我一個帶簡單數字的例子"],
      askType: askType,
      toolId: effTool,
      practiceAnchor: effPrac,
      source: "kb"
    };
  }

  /* ── 5. 自動掃描 DOM 並掛載可對話錨點與按鈕 ── */
  /* 這一段屬於哪一節（回傳 SEC_META 的鍵）。12-02 R-1202-02 改寫，原本只認 id 開頭 s／d＋數字，會：
   *   平面向量情境題 h3#s2-ctx（在第 1 節裡）當成第 2 節、試閱版被鎖；詳解本 h3#d2-ctx 同樣；
   *   章末 h2#adv／#hard／#exam 往回找到第 3 節；九上圓詳解本 h2#sol1～3 不認得、全當第 1 節；練習本全當第 1 節。
   * 現在：小標題 id 在 SEC_META 才用；不在就往回找所屬的大標題 h2.sec2（s／d／sol＋數字→"sN"）；
   * 沒有節號的大標題（進階、難題、大考、附錄）用它自己的標題；練習本（沒有節）照題型查 pracPart。 */
  function secMarkOf(n, topOnly) {
    var id = n.id;
    if (!id) return null;
    if (!topOnly && SEC_META[id] && /^(s|d)\d/.test(id)) return id;
    var m = /^(?:s|d|sol)(\d+)$/.exec(id);
    if (m) return "s" + m[1];
    if (n.tagName === "H2" && n.classList.contains("sec2")) {
      if (!EXTRA_SEC[id]) {
        var c = mpUndo(n.cloneNode(true));
        c.querySelectorAll(".badge").forEach(function (b) { b.remove(); });
        var no = c.querySelector(".sec-no"), noT = no ? no.textContent.trim() : "";
        if (no) no.remove();
        EXTRA_SEC[id] = { part: 0, title: ((noT ? noT + " " : "") + c.textContent.replace(/\s+/g, " ").trim()).trim(), tool: "", prac: "" };
      }
      return id;
    }
    if (!topOnly && (n.tagName === "H3" || /^(s|d)\d/.test(id))) return "?";   /* 章設定沒有的小標題（範例區 s1-ex、情境題 s2-ctx…）：改找所屬大標題 */
    return null;
  }
  function findNearestSec(el) {
    var cur = el, top = false;
    while (cur && cur !== document.body) {
      var k = secMarkOf(cur, top);
      if (k === "?") top = true; else if (k) return k;
      var prev = cur.previousElementSibling;
      while (prev) {
        k = secMarkOf(prev, top);
        if (k === "?") top = true; else if (k) return k;
        prev = prev.previousElementSibling;
      }
      cur = cur.parentElement;
    }
    var pk = pracKeyEl(el);
    if (pk) {
      var pp = +(PRAC_PART[pk] || PRAC_PART[pk.split(".").slice(0, 2).join(".")] || PRAC_PART[pk.split(".")[0]] || 0);
      if (pp && SEC_META["s" + pp]) return "s" + pp;
    }
    return "s1";
  }

  /* 分段排公式（lazymath.js，T-261208-pdA-lazy2）：公式捲到附近才排。要讀一段的文字算指紋、送教練前，先確保那段排好；
   * 沒載 lazymath（教材部本機預覽、其他頁）時這些都直接放行，和原本一樣 */
  function lm() { var L = window.LazyMath; return L && L.active && L.active() ? L : null; }   /* 每次現查：這支比 lazymath.js（defer）先跑，start 在 DOMContentLoaded 才呼叫 */
  function lmEnsure(el) { var L = lm(); if (L && el) L.ensure(el); }
  function lmDone(el) { var L = lm(); return !L || L.isDone(el); }
  /* 排好後重新比對用的段落文字：和 tagAndInjectDOM 當時一樣，不算教練自己後來插進段裡的「問這步」「作答」按鈕 */
  function retagText(box) { return extractBlockContext(box, ", .hc-st-btn, .hc-do-row"); }

  function extractBlockContext(el, more) {
    if (!el) return "";
    var clone = mmlFill(mpUndo(el.cloneNode(true)));   /* 丙：補回 MathML 文字（T-261208-pdA-lz） */
    clone.querySelectorAll(".hc-inline-bar, .hc-block-bar, .hc-workpad, .pro-hint-row, .pro-ex-key-row, .ex-practice, .exf-row, .pro-hint, .eff-inline, .proof-slot" + (more || "")).forEach(function (n) { n.remove(); });   /* .proof-slot：點開「看證明」才填進來，匯出時是空的（12-02 N1） */
    return (clone.textContent || "").replace(/\s+/g, " ").trim().slice(0, 900);
  }

  function tagAndInjectDOM() {
    var wrap = document.querySelector("main.wrap") || document.querySelector(".wrap");
    if (!wrap) return;

    var hlSet = {};
    readHighlights().forEach(function (h) { if (h.ch === CH_ID) hlSet[h.anchorId] = 1; });

    /* (A) 觀念框 .callout / .bx */
    wrap.querySelectorAll(".callout, .bx, .bx-niu").forEach(function (box, idx) {
      /* 附錄的證明框不加「白話拆解｜常錯陷阱」（老師 11-03：證明沒什麼常錯陷阱）；反白問牛夫子照樣能用 */
      if (box.classList.contains("proof")) return;
      /* 「本章大意」這種總覽框不加按鈕（老師 11-04：總覽上放白話拆解／常錯陷阱很怪）；
         其他框要關掉就在框上加 data-no-chat */
      if (box.hasAttribute("data-no-chat")) return;
      var coT = box.querySelector(".co-title, .t, .bx-h");
      if (coT && /^\s*本章大意/.test(coT.textContent || "")) return;
      var sec = findNearestSec(box);
      var anchorId = box.id || ("callout-" + sec + "-" + (idx + 1));
      pracHint = (box.getAttribute("data-anchor") === anchorId || box.id === anchorId) ? { id: anchorId, el: box } : null;
      var text = extractBlockContext(box);
      var titleEl = box.querySelector(".co-title, .t, .bx-h");
      var rawTitle = (titleEl && labelOf(titleEl)) || "觀念";
      var bf = matchBlockFocus(anchorId, sec, rawTitle, text);
      var kb = bf.kb, bsub = bf.sub;
      box.setAttribute("data-anchor", anchorId);
      box.setAttribute("data-sec", sec);
      box.setAttribute("data-kp", DEFAULT_KP);
      box.setAttribute("data-tool", (bsub && bsub.tool) || kb.tool);
      box.setAttribute("data-prac", (bsub && bsub.prac) || kb.prac);
      if (hlSet[anchorId]) box.classList.add("hc-marked-block");

      /* 老師 11-15：如果該觀念框本身已經足夠白話（或沒有對應到專屬的白話拆解／常錯陷阱），就不要硬放按鈕，避免點下去跳出對不上的內容或重複講義原話 */
      function aBtns(bf) {
        var target = bf.sub || bf.kb;
        var skipAllBtns = !bf.exact ||
          box.classList.contains("idea") ||
          box.classList.contains("warn") ||
          box.classList.contains("ext") ||
          box.hasAttribute("data-no-btn") ||
          (coT && /^\s*(本章大意|本章重點|名詞說明)/.test(coT.textContent || "")) ||
          !!(target && target.noBtn);
        return [!skipAllBtns && !box.hasAttribute("data-no-explain") && !!(target && target.explain && !target.noExplain),
                !skipAllBtns && !box.hasAttribute("data-no-trap") && !!(target && target.trap && !target.noTrap)];
      }
      var ab = aBtns(bf), showExplain = ab[0], showTrap = ab[1];
      /* 分段排公式：這段公式還沒排，上面比對用的是公式原碼；排好後用排好的文字再比一次，結果不同就照新的改（和整頁一次排時相同） */
      if (!lmDone(box)) {
        var phA = pracHint;
        box.__hcRetag = function () {
          var t2 = retagText(box); if (t2 === text) return;
          text = t2; pracHint = phA; var bf2 = matchBlockFocus(anchorId, sec, rawTitle, text); pracHint = null;
          box.setAttribute("data-tool", (bf2.sub && bf2.sub.tool) || bf2.kb.tool);
          box.setAttribute("data-prac", (bf2.sub && bf2.sub.prac) || bf2.kb.prac);
          var ab2 = aBtns(bf2);
          if (ab2[0] === showExplain && ab2[1] === showTrap) return;
          showExplain = ab2[0]; showTrap = ab2[1];
          var old = titleEl && titleEl.querySelector(".hc-inline-bar"); if (old) old.remove();
          if (titleEl && (showExplain || showTrap)) addABar();
        };
      }

      function addABar() {
        titleEl.style.display = "flex";
        titleEl.style.alignItems = "center";
        titleEl.style.justifyContent = "space-between";
        titleEl.style.flexWrap = "wrap";
        titleEl.style.gap = "6px";
        var bar = document.createElement("span");
        bar.className = "hc-inline-bar";
        bar.innerHTML =
          (showExplain ? '<button type="button" class="hc-chip-btn" data-act="explain">白話拆解</button>' : '') +
          (showTrap ? '<button type="button" class="hc-chip-btn hc-chip-trap" data-act="trap">常錯陷阱</button>' : '');
        titleEl.appendChild(bar);
        wireBlockButtons(bar, box, rawTitle);
      }
      if (titleEl && !titleEl.querySelector(".hc-inline-bar") && (showExplain || showTrap)) addABar();
    });

    /* (B) 範例 .ex */
    wrap.querySelectorAll(".ex").forEach(function (box, idx) {
      var sec = findNearestSec(box);
      var anchorId = box.id || ("ex-" + (idx + 1));
      pracHint = (box.getAttribute("data-anchor") === anchorId || box.id === anchorId) ? { id: anchorId, el: box } : null;
      var text = extractBlockContext(box);
      var headEl = box.querySelector(".ex-head");
      /* 「範例 4」和來源中間補空格（難度方格是空的 span，textContent 會把兩段黏在一起） */
      var labelTxt = headEl ? Array.prototype.map.call(headEl.querySelectorAll(".ex-no, .ex-src"), labelOf)
        .join(" ").replace(/\s+/g, " ").trim() || labelOf(headEl) : anchorId;
      var bf = matchBlockFocus(anchorId, sec, labelTxt, text);
      var kb = bf.kb, bsub = bf.sub;
      box.setAttribute("data-anchor", anchorId);
      box.setAttribute("data-sec", sec);
      box.setAttribute("data-kp", DEFAULT_KP);
      box.setAttribute("data-tool", (bsub && bsub.tool) || kb.tool);
      box.setAttribute("data-prac", (bsub && bsub.prac) || kb.prac);
      if (hlSet[anchorId]) box.classList.add("hc-marked-block");
      if (!lmDone(box)) {   /* 分段排公式：排好後用排好的文字再比一次（同觀念框） */
        var phB = pracHint;
        box.__hcRetag = function () {
          var t2 = retagText(box); if (t2 === text) return;
          text = t2; pracHint = phB; var bf2 = matchBlockFocus(anchorId, sec, labelTxt, text); pracHint = null;
          box.setAttribute("data-tool", (bf2.sub && bf2.sub.tool) || bf2.kb.tool);
          box.setAttribute("data-prac", (bf2.sub && bf2.sub.prac) || bf2.kb.prac);
        };
      }

      if (!box.querySelector(".hc-block-bar")) {
        var bbar = document.createElement("div");
        bbar.className = "hc-block-bar";
        bbar.innerHTML =
          '<button type="button" class="hc-chip-btn" data-act="step">哪步看不懂</button>' +
          '<button type="button" class="hc-chip-btn hc-chip-trap" data-act="trap">這型常錯哪裡</button>' +
          '<button type="button" class="hc-chip-btn hc-chip-wb" data-act="wb">收進錯題本</button>';
        placeBar(box, bbar);
        wireBlockButtons(bbar, box, labelTxt);
        addDoButton(box, labelTxt);
      }
    });

    /* (C) 類題 .sim */
    wrap.querySelectorAll(".sim").forEach(function (box, idx) {
      var sec = findNearestSec(box);
      var anchorId = box.id || ("sim-" + (idx + 1));
      pracHint = (box.getAttribute("data-anchor") === anchorId || box.id === anchorId) ? { id: anchorId, el: box } : null;
      var text = extractBlockContext(box);
      var tagEl = box.querySelector(".sim-tag");
      var labelTxt = tagEl ? labelOf(tagEl) : anchorId;
      var bf = matchBlockFocus(anchorId, sec, labelTxt, text);
      var kb = bf.kb, bsub = bf.sub;
      box.setAttribute("data-anchor", anchorId);
      box.setAttribute("data-sec", sec);
      box.setAttribute("data-kp", DEFAULT_KP);
      box.setAttribute("data-tool", (bsub && bsub.tool) || kb.tool);
      box.setAttribute("data-prac", (bsub && bsub.prac) || kb.prac);
      if (hlSet[anchorId]) box.classList.add("hc-marked-block");
      if (!lmDone(box)) {   /* 分段排公式：排好後用排好的文字再比一次（同觀念框） */
        var phB = pracHint;
        box.__hcRetag = function () {
          var t2 = retagText(box); if (t2 === text) return;
          text = t2; pracHint = phB; var bf2 = matchBlockFocus(anchorId, sec, labelTxt, text); pracHint = null;
          box.setAttribute("data-tool", (bf2.sub && bf2.sub.tool) || bf2.kb.tool);
          box.setAttribute("data-prac", (bf2.sub && bf2.sub.prac) || bf2.kb.prac);
        };
      }

      if (!box.querySelector(".hc-block-bar")) {
        var bbar = document.createElement("div");
        bbar.className = "hc-block-bar";
        bbar.innerHTML =
          '<button type="button" class="hc-chip-btn" data-act="step">問牛夫子</button>' +
          '<button type="button" class="hc-chip-btn hc-chip-wb" data-act="wb">收進錯題本</button>';
        placeBar(box, bbar);
        wireBlockButtons(bbar, box, labelTxt);
        addDoButton(box, labelTxt);
      }
    });

    /* (D) 段考進階／滿分／大考題 .q、詳解本 .sol、分級練習本 .fx
       （練習本的 .fx 是 div；講義裡 <table class="fx"> 是總覽表、公式表，不是題目，跳過） */
    wrap.querySelectorAll(".q, .sol, .fx:not(table)").forEach(function (box, idx) {
      if (box.hasAttribute("data-no-chat")) return;
      var sec = findNearestSec(box);
      var numEl = box.querySelector(".qno, .q-num, .q-no, .no, .sol-h, .sol-num, .sol-head");
      /* rawNum 只拿來算沒有 id 的題目的 anchorId（舊算法不能動，動了已存的筆跡和反白會對不上）；
         畫面與錯題本用 numLabel：整個標題走 labelOf，公式不會再從第一個公式處被砍斷（R-1111-13） */
      var rawNum = numEl ? (numEl.childNodes[0] ? numEl.childNodes[0].textContent : numEl.textContent).trim().replace(/\s+/g, " ") : ("題目 " + (idx + 1));
      var numLabel = (numEl && labelOf(numEl).replace(/[｜|]\s*$/, "").trim()) || rawNum;
      /* 練習本檢測題組的題目由練習本先給 data-anchor（題組＋第幾題，換組不變）＋data-hc-seed；
         重跑（換一組類題後 refresh）時已標過的題沿用原本的 anchor，不會因為序號位移而讀到別題的筆跡（R-1111-01 3B） */
      var anchorId = box.getAttribute("data-anchor") || box.id || ("item-" + rawNum.replace(/[^A-Za-z0-9_-]/g, "") + "-" + (idx + 1));
      pracHint = (box.getAttribute("data-anchor") === anchorId || box.id === anchorId) ? { id: anchorId, el: box } : null;
      var text = extractBlockContext(box);
      var bf = matchBlockFocus(anchorId, sec, numLabel, text);
      var kb = bf.kb, bsub = bf.sub;
      var effTool = (bsub && bsub.tool) || kb.tool, effPrac = pracOfAnchor(anchorId) || (bsub && bsub.prac) || kb.prac;   /* 練習本題目「練這型」連回自己的題型（12-02） */
      box.setAttribute("data-anchor", anchorId);
      box.setAttribute("data-sec", sec);
      box.setAttribute("data-kp", DEFAULT_KP);
      box.setAttribute("data-tool", effTool);
      box.setAttribute("data-prac", effPrac);
      if (hlSet[anchorId]) box.classList.add("hc-marked-block");
      if (!lmDone(box)) {   /* 分段排公式：排好後用排好的文字再比一次；「問這步」用到的 text、effTool、effPrac 一起更新 */
        var phD = pracHint;
        box.__hcRetag = function () {
          var t2 = retagText(box); if (t2 === text) return;
          text = t2; pracHint = phD; var bf2 = matchBlockFocus(anchorId, sec, numLabel, text); pracHint = null;
          effTool = (bf2.sub && bf2.sub.tool) || bf2.kb.tool; effPrac = pracOfAnchor(anchorId) || (bf2.sub && bf2.sub.prac) || bf2.kb.prac;
          box.setAttribute("data-tool", effTool);
          box.setAttribute("data-prac", effPrac);
        };
      }

      /* 詳解本的每一步 .stepbox .st 加上輕量「問這步」按鈕 */
      box.querySelectorAll(".stepbox .st").forEach(function (stEl, sIdx) {
        var cEl = stEl.querySelector(".c");
        if (!cEl || cEl.querySelector(".hc-st-btn")) return;
        var stBtn = document.createElement("button");
        stBtn.type = "button";
        stBtn.className = "hc-chip-btn hc-st-btn";
        stBtn.textContent = "問這步";
        cEl.appendChild(stBtn);
        stBtn.addEventListener("click", function (ev) {
          ev.stopPropagation();
          /* 取這一步的文字時把按鈕本身拿掉（不再靠比對按鈕字樣） */
          var cClone = cEl.cloneNode(true);
          cClone.querySelectorAll(".hc-st-btn").forEach(function (n) { n.remove(); });
          var stTxt = labelOf(cClone);
          var nEl = stEl.querySelector(".n");
          var stNo = (nEl && nEl.textContent.trim()) || (sIdx + 1);
          var secMeta = secMetaOf(sec);
          /* anchorId 用題目本身、第幾步放 stepIdx（Worker 快取鍵＝<anchorId>-st<n>）；畫面顯示圓圈編號 stNo，且用 sliceTex 避免把 $…$ 切半（T-261115-01） */
          openDrawer({
            anchorId: anchorId,
            sec: sec,
            secTitle: secMeta.title + "｜" + numLabel + " 第 " + stNo + " 步",
            kp: DEFAULT_KP,
            tool: effTool,
            prac: effPrac,
            sel: "第 " + stNo + " 步：" + sliceTex(stTxt, 220),
            ctx: text
          }, "詳解的第 " + stNo + " 步「" + sliceTex(stTxt, 75) + "」為什麼可以這樣推？中間用了什麼公式或省略了什麼？",
          { src: "step", askType: "step", stepIdx: sIdx + 1 });
        });
      });

      if (!box.querySelector(".hc-block-bar")) {
        var isSolPage = box.classList.contains("sol");
        var bbar = document.createElement("div");
        bbar.className = "hc-block-bar";
        bbar.innerHTML = isSolPage
          ? '<button type="button" class="hc-chip-btn" data-act="step">哪步跳太快</button>' +
            '<button type="button" class="hc-chip-btn hc-chip-trap" data-act="trap">這題易錯點</button>' +
            '<button type="button" class="hc-chip-btn hc-chip-work" data-act="work">蓋住詳解重算</button>' +
            '<button type="button" class="hc-chip-btn hc-chip-wb" data-act="wb">收進錯題本</button>'
          : box.classList.contains("q")
          ? '<button type="button" class="hc-chip-btn" data-act="step">問牛夫子</button>' +
            '<button type="button" class="hc-chip-btn hc-chip-wb" data-act="wb">收進錯題本</button>'
          : '<button type="button" class="hc-chip-btn" data-act="step">破題提示</button>' +
            '<button type="button" class="hc-chip-btn hc-chip-wb" data-act="wb">收進錯題本</button>';
        placeBar(box, bbar);
        wireBlockButtons(bbar, box, numLabel);
        /* 練習本 .fx 卡片：原本右上「手寫算式批改」改成底下的「作答」，和其他題同一個入口（T-261111-08） */
        if (box.classList.contains("q") || box.classList.contains("fx")) addDoButton(box, numLabel);
      }
    });

    pracHint = null;
    /* (E) 練習本 L1、L2 產生器卡片 .gcard：按「新題」會換數字（T-261111-08）
       作答區的答案讀卡片的 .ga、題目讀 .gq；換新題時作答區清空，存檔鍵帶種子，換題不會讀到上一題寫的 */
    wrap.querySelectorAll(".gcard").forEach(function (card) {
      if (card.hasAttribute("data-no-chat") || card.querySelector(":scope > .hc-do-row")) return;
      var sec = findNearestSec(card);
      var lab = ((card.querySelector(".gt > span") || {}).textContent || card.id || "卡片題").trim();
      var kb = kbOfPrac(card.getAttribute("data-key"), labelOf(card.querySelector(".gq"))) || matchKb(card.id || "", sec, labelOf(card.querySelector(".gq")), "");   /* 先照題型（12-02） */
      card.setAttribute("data-anchor", card.id || ("gcard-" + lab));
      card.setAttribute("data-sec", sec);
      card.setAttribute("data-kp", DEFAULT_KP);
      card.setAttribute("data-tool", kb.tool);
      card.setAttribute("data-prac", card.getAttribute("data-key") || kb.prac);
      addDoButton(card, lab);
      var nb = card.querySelector(".new");
      /* 練習本自己的 onclick 先跑（先換好題目），這裡再清作答區 */
      if (nb) nb.addEventListener("click", function () {
        /* 專注作答開著時白板被搬到全螢幕，不在卡片裡，所以記在 card._hcPad（R-1111-04） */
        var pad = card._hcPad || card.querySelector(":scope > .hc-workpad");
        if (pad && pad._hcReset) pad._hcReset(metaOf(card, lab));
      });
    });
    pracHint = null;
    if (PG) faqChips();   /* R-1125-01 6-B：練習本換題組、動態題目重畫按鈕列後，同學常問膠囊要再掛一次 */
  }

  /* 按鈕列放在區塊右上角（第一個子元素）；表格維持接在尾端 */
  function placeBar(box, bar) {
    if (box.tagName === "TABLE" || !box.firstChild) {
      bar.classList.add("at-end");
      box.appendChild(bar);
    } else {
      box.insertBefore(bar, box.firstChild);
    }
  }

  function wireBlockButtons(bar, box, labelTxt) {
    box.setAttribute("data-hc-label", labelTxt || "");   /* 事先產生的說明（pregen）匯出時用 */
    bar.querySelectorAll("button[data-act]").forEach(function (btn) {
      btn.addEventListener("click", function (ev) {
        ev.stopPropagation();
        var act = btn.getAttribute("data-act");
        lmEnsure(box);   /* 點得到按鈕通常那段已經排好；保險：沒排好的話先排，指紋才對得上 */
        var anchorId = box.getAttribute("data-anchor") || box.id || "sec";
        var sec = box.getAttribute("data-sec") || "s1";
        var tool = box.getAttribute("data-tool") || "";
        var prac = box.getAttribute("data-prac") || "";
        var ctxText = extractBlockContext(box);
        var secMeta = secMetaOf(sec);

        if (act === "work") {
          toggleWorkpad(box, {
            anchorId: anchorId,
            sec: sec,
            secTitle: secMeta.title + "・" + labelTxt,
            tool: tool,
            prac: prac,
            qText: ctxText
          });
          return;
        }
        if (act === "wb") {
          /* 錯題本會排 $TeX$：存 labelOf 的字，不存 textContent（KaTeX 的 MathML、原碼、畫面字三份黏在一起，R-1111-13）。
             ctxText 照舊給教練當上下文（事先產生說明的雜湊用它算，不能改） */
          var pp = wbPayload(box);   /* 題卡：題幹、答案、詳解、題圖、詳解圖各放各的（練習本 T-261128-wbprac、講義 T-261129-wbq） */
          var kx = { secTitle: secMeta.title, kp: kpFor(tool, sec), key: (pp && pp.key) || (TOOL_MAP[tool] && TOOL_MAP[tool].n) || secMeta.title };
          var saved = pp ? saveBox(pp, kx)
            : saveToWrongbook(Object.assign({ src: CH_TITLE + "・" + labelTxt, q: cutTex(hText(box), 600), ans: "（見講義詳解）" }, kx));
          flashBtn(btn, wbSavedLabel(saved, "已收進錯題本"), 2500);
          return;
        }
        var msg = act === "trap"
          ? "這一段／這道題在段考最常犯的陷阱跟易錯點是什麼？"
          : act === "step"
          ? "請幫我拆解這題的破題點，以及詳解裡最容易卡住的那一步為什麼這樣推？"
          : "請用直覺的方式講解這段觀念與公式。";
        /* 段落按鈕：第 1 輪一律本地回答（src=btn），底下的救援區可以請牛夫子換個講法 */
        openDrawer({
          anchorId: anchorId,
          sec: sec,
          secTitle: secMeta.title + "｜" + labelTxt,
          kp: DEFAULT_KP,
          tool: tool,
          prac: prac,
          sel: labelTxt,
          selIsLabel: true,   /* sel 是範例／觀念框的標題，不是學生框選：配 KB 時先看題號（11-04 外心範例配錯條） */
          ctx: ctxText
        }, msg, { src: "btn", askType: act === "trap" ? "trap" : act === "step" ? "step" : "def" });
      });
    });
  }

  /* ── 6. 作答區：內嵌手寫白板＋專注作答＋對答案＋審閱算式 (.hc-workpad) ──
     2026-11-03 第四輪（老師：平板可以直接寫、寫完對答案、需要時審閱算式）
     ・同一塊白板兩種用法：題目下方直接寫（平板預設展開），或按「專注作答」把白板搬到全螢幕（題目固定在上、計算區在下），關掉再搬回來，筆跡同一份。
     ・筆跡與打字自動存在這台裝置（localStorage 鍵 hcpad:<章>:<題目 id>），「清除」才刪。
     ・「對答案」：類題、進階題用講義裡的答案框；範例從詳解本取最後答案（HandoutPro.solution）。
     ・「審閱算式」：登入且有 WBAI 時走雲端 /check-work（T-261103-09 B 段接），否則離線示範並明講只是示範。 */
  function padKey(anchorId) { return "hcpad:" + CH_ID + ":" + anchorId; }
  function readPad(anchorId) { try { return JSON.parse(localStorage.getItem(padKey(anchorId)) || "null"); } catch (e) { return null; } }
  function writePad(anchorId, data) {
    try {
      if (!data) localStorage.removeItem(padKey(anchorId));
      else localStorage.setItem(padKey(anchorId), JSON.stringify(data));
    } catch (e) { /* 空間不夠或私密模式：不存，照常可寫 */ }
  }

  function answerOf(box) {
    /* 練習本（T-261111-03）：檢測題答案在同一題 li.qi 的 .fa（要先評信心）；卡片題在 .fx 的 .fxa */
    var li = box.closest && box.closest("li.qi");
    if (li) {
      var fa = li.querySelector(":scope > .fa");
      if (fa) {
        if (li.querySelector(":scope > .conf") && !li.getAttribute("data-conf")) return Promise.resolve({ needConf: true });
        /* 檢測題組要整組評完信心、計時卷要按「交卷・看答案」才看得到答案，作答區也一樣（R-1111-01 3A） */
        var fs = li.closest(".fixset");
        if (fs && !fs.classList.contains("show")) {
          if (fs.hasAttribute("data-timer")) return Promise.resolve({ needConf: true, msg: "這是計時檢測：整組寫完、按上面的「交卷・看答案」後才能對答案。" });
          var un = Array.prototype.filter.call(fs.querySelectorAll("li.qi"), function (x) { return x.querySelector(":scope > .conf") && !x.getAttribute("data-conf"); }).length;
          if (un) return Promise.resolve({ needConf: true, msg: "這一組還有 " + un + " 題沒評信心。整組都按過「有把握／不確定／猜的」，再對答案。" });
        }
        return Promise.resolve(fa.innerHTML.replace(/^\s*（答：\s*/, "").replace(/）\s*$/, ""));
      }
    }
    /* 產生器卡片（T-261111-08）：.ga 是「答案：…」，按「新題」後練習本會換成新題的答案，每次對答案都現讀 */
    var gcard = box.closest && box.closest(".gcard");
    var ga = gcard && gcard.querySelector(":scope > .ga");
    if (ga && ga.innerHTML.replace(/<[^>]+>/g, "").trim()) return Promise.resolve(ga.innerHTML.replace(/^\s*答案：\s*/, ""));
    var fxBox = box.closest && box.closest(".fx");
    var fxa = fxBox && fxBox.querySelector(":scope > .fxa");
    if (fxa && fxa.innerHTML.replace(/<[^>]+>/g, "").trim()) return Promise.resolve(fxa.innerHTML);
    var ab = box.querySelector(".ans-box");
    if (ab && ab.innerHTML.replace(/<[^>]+>/g, "").trim()) return Promise.resolve(ab.innerHTML);
    if (box.classList.contains("ex") && window.HandoutPro && box.id) {
      return HandoutPro.solution(box.id).then(function (s) { return s && s.final ? s.final : ""; });
    }
    return Promise.resolve("");
  }

  function toggleWorkpad(box, meta, opts) {
    opts = opts || {};
    var pad = box.querySelector(".hc-workpad");
    if (pad) {
      if (opts.open) pad.classList.add("open"); else pad.classList.toggle("open");
      if (pad.classList.contains("open") && pad._hcResize) pad._hcResize();
      return pad;
    }
    pad = document.createElement("div");
    pad.className = "hc-workpad open";
    pad.innerHTML =
      '<div class="hc-wp-head">' +
        '<span class="hc-wp-title"><span class="hc-tag t-concept">作答</span><span class="hc-wp-sub">' + esc(meta.secTitle) + '</span></span>' +
        '<div class="hc-wp-tools">' +
          '<button type="button" class="wp-color active" data-c="#1d2430" title="黑筆"><span class="hc-sw" style="background:#1d2430"></span>黑</button>' +
          '<button type="button" class="wp-color" data-c="#1e5696" title="藍筆"><span class="hc-sw" style="background:#1e5696"></span>藍</button>' +
          '<button type="button" class="wp-color" data-c="#c92a2a" title="紅筆"><span class="hc-sw" style="background:#c92a2a"></span>紅</button>' +
          '<button type="button" class="wp-color wp-eraser" data-c="erase" title="橡皮擦：在寫錯的地方塗過去就擦掉（筆尾有橡皮擦的觸控筆可直接用筆尾擦）">' + ICONS.eraser + '橡皮擦</button>' +
          '<span class="hc-wp-gap" aria-hidden="true"></span>' +
          '<button type="button" class="wp-undo">' + ICONS.undo + '復原</button>' +
          '<button type="button" class="wp-clear">' + ICONS.trash + '清除</button>' +
          '<button type="button" class="wp-tall">' + ICONS.taller + '加長</button>' +
          '<label>' + ICONS.camera + '拍紙上算式<input type="file" class="wp-file" accept="image/*" style="display:none"></label>' +
          '<span class="hc-wp-gap hc-wp-gap-f" aria-hidden="true"></span>' +
          '<button type="button" class="wp-focus">專注作答</button>' +
        '</div>' +
      '</div>' +
      '<div class="hc-wp-canvas-wrap">' +
        '<div class="hc-wp-watermark">用觸控筆或手指直接寫列式與計算，寫在這裡會自動存在這台裝置</div>' +
        '<canvas class="hc-wp-canvas" width="760" height="260"></canvas>' +
      '</div>' +
      '<div class="hc-wp-input-row">' +
        '<input type="text" class="wp-note" placeholder="也可以打字寫最後答案或關鍵列式，例如：(x, y) = (2/3, 1/3)">' +
        '<button type="button" class="hc-wp-check">對答案</button>' +
        '<button type="button" class="hc-wp-submit">' + SUBMIT_HTML + '</button>' +
      '</div>' +
      '<div class="hc-wp-ans" hidden></div>' +
      '<div class="hc-wp-result"></div>';
    renderKatex(pad.querySelector(".hc-wp-sub"));   /* 標題可能帶 $TeX$（T-261110-01） */
    /* 放在「作答」按鈕正下方；沒有作答按鈕（詳解本、練習本）就放在區塊最後 */
    var doRow = box.querySelector(":scope > .hc-do-row");
    if (doRow) box.insertBefore(pad, doRow.nextSibling); else box.appendChild(pad);
    box._hcPad = pad;

    var canvas = pad.querySelector(".hc-wp-canvas");
    var wm = pad.querySelector(".hc-wp-watermark");
    var ctx = canvas.getContext("2d");
    var strokes = [];
    var curStroke = null;
    var penColor = "#1d2430";
    var uploadedFile = null;
    var uploadedImg = null;   /* 拍紙上算式的照片：存起來，redraw 時重畫，免得一擦就不見（R-1111-04） */
    var noteInp = pad.querySelector(".wp-note");
    var baseH = 260;

    /* 讀回這題之前寫的（x 存成畫布寬度的比例，換寬度也對得上）。
       卡片題、檢測題組一個位置只存一筆，種子記在內容裡：種子不同＝已經換過題，不讀回（R-1111-04） */
    var saved = readPad(meta.anchorId);
    if (saved && meta.seed && saved.seed !== meta.seed) saved = null;
    if (saved && saved.s) {
      strokes = saved.s.map(function (st) { return { c: st.c, pen: false, nx: true, pts: st.p.map(function (q) { return { x: q[0], y: q[1] }; }) }; });
      if (saved.h) baseH = Math.max(baseH, saved.h);
      if (saved.n) noteInp.value = saved.n;
    }
    function persist() {
      var w = canvas.width || 1;
      if (!strokes.length && !noteInp.value) { writePad(meta.anchorId, null); return; }
      if (window.WBLearn && !(WBLearn.padOf(CH_ID, meta.anchorId) || {}).w) WBLearn.padMark(CH_ID, meta.anchorId, { w: 1 });
      writePad(meta.anchorId, {
        seed: meta.seed || undefined,
        h: canvas.height, n: noteInp.value || "",
        s: strokes.map(function (st) {
          return { c: st.c, p: st.pts.map(function (q) { return [Math.round(q.x / w * 1000) / 1000, Math.round(q.y)]; }) };
        })
      });
    }

    function resizeCanvas(addH, setH) {
      var rect = canvas.getBoundingClientRect();
      var oldW = canvas.width;
      var w = Math.max(300, Math.round(rect.width || 720));
      var h = setH ? setH : (addH ? canvas.height + addH : baseH);
      strokes.forEach(function (st) {
        if (st.nx) { st.pts.forEach(function (q) { q.x = q.x * w; }); st.nx = false; }
        else if (oldW && oldW !== w) { st.pts.forEach(function (q) { q.x = q.x * w / oldW; }); }
      });
      /* 復原用的「擦之前」也一起換寬度 */
      if (oldW && oldW !== w) acts.forEach(function (a) {
        if (a !== "d") a.forEach(function (st) { st.pts.forEach(function (q) { q.x = q.x * w / oldW; }); });
      });
      canvas.width = w;
      canvas.height = h;
      canvas.style.height = h + "px";
      redraw();
    }
    pad._hcResize = function () { setTimeout(function () { resizeCanvas(0, canvas.height > 0 ? canvas.height : baseH); }, 20); };
    function redraw() {
      ctx.fillStyle = "#fffdfa";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      /* 淡淡的橫線，像講義的計算欄 */
      ctx.strokeStyle = "#efe6de";
      ctx.lineWidth = 1;
      for (var y = 40; y < canvas.height; y += 40) {
        ctx.beginPath(); ctx.moveTo(0, y + .5); ctx.lineTo(canvas.width, y + .5); ctx.stroke();
      }
      if (uploadedImg) {
        var sc = Math.min(canvas.width / uploadedImg.width, canvas.height / uploadedImg.height);
        var dw = uploadedImg.width * sc, dh = uploadedImg.height * sc;
        ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(uploadedImg, (canvas.width - dw) / 2, (canvas.height - dh) / 2, dw, dh);
      }
      strokes.forEach(function (st) {
        if (!st.pts.length) return;
        ctx.strokeStyle = st.c;
        ctx.lineWidth = 2.4;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        ctx.moveTo(st.pts[0].x, st.pts[0].y);
        if (st.pts.length === 1) ctx.lineTo(st.pts[0].x + 0.1, st.pts[0].y);   /* 小數點、內積的點也畫得出來 */
        for (var i = 1; i < st.pts.length; i++) ctx.lineTo(st.pts[i].x, st.pts[i].y);
        ctx.stroke();
      });
      if (erasing && erasing.last) {
        ctx.strokeStyle = "#8a7378"; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(erasing.last.x, erasing.last.y, ERASE_R, 0, Math.PI * 2); ctx.stroke();
      }
      wm.style.display = (strokes.length || uploadedFile) ? "none" : "block";
    }
    setTimeout(function () { resizeCanvas(0); }, 20);

    function ptOf(e) {
      var r = canvas.getBoundingClientRect();
      var scaleX = canvas.width / (r.width || 1);
      var scaleY = canvas.height / (r.height || 1);
      return { x: (e.clientX - r.left) * scaleX, y: (e.clientY - r.top) * scaleY };
    }
    /* 橡皮擦（T-261111-08）：塗過的地方把筆畫切斷拿掉（局部擦）；「清除」照舊整題清空。
       觸控筆按筆尾（或筆身的橡皮擦鍵）擦，PointerEvent 的 button 5／buttons 32，不必先按工具列。
       復原：畫一筆就退一筆；擦一次就把那次擦掉的整個還原（acts 記「d」或擦之前的筆畫） */
    var acts = [];
    var erasing = null;
    var eraseMode = false;
    var ERASE_R = 13;
    function snapStrokes() {
      return strokes.map(function (st) { return { c: st.c, pen: st.pen, pts: st.pts.map(function (q) { return { x: q.x, y: q.y }; }) }; });
    }
    function distSeg(q, a, b) {
      var dx = b.x - a.x, dy = b.y - a.y, L = dx * dx + dy * dy;
      var t = L ? Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / L)) : 0;
      var x = a.x + t * dx - q.x, y = a.y + t * dy - q.y;
      return Math.sqrt(x * x + y * y);
    }
    function eraseAt(p) {
      var a = erasing.last || p;
      erasing.last = p;
      var out = [], hit = false;
      strokes.forEach(function (st) {
        var seg = [], cut = false;
        st.pts.forEach(function (q) {
          if (distSeg(q, a, p) <= ERASE_R) {
            cut = true;
            if (seg.length > 1) out.push({ c: st.c, pen: st.pen, pts: seg });
            seg = [];
          } else seg.push(q);
        });
        if (!cut) { out.push(st); return; }
        hit = true;
        if (seg.length > 1) out.push({ c: st.c, pen: st.pen, pts: seg });
      });
      if (hit) { strokes = out; erasing.hit = true; }
      redraw();
    }
    function endErase() {
      if (!erasing) return;
      if (erasing.hit) { acts.push(erasing.before); persist(); }
      erasing = null;
      redraw();
    }
    canvas.addEventListener("contextmenu", function (e) { e.preventDefault(); });   /* S Pen 側鍵、長按不跳選單 */
    canvas.addEventListener("pointerdown", function (e) {
      /* 若支援觸控筆，手掌誤觸（width > 28）自動忽略；橡皮擦模式不擋，用筆寫完改用手指擦也擦得動（R-1111-04） */
      if (!eraseMode && e.pointerType === "touch" && e.width > 28 && strokes.some(function (s) { return s.pen; })) return;
      e.preventDefault();
      try { canvas.setPointerCapture(e.pointerId); } catch (er) { /* 少數瀏覽器抓不到指標：照樣能寫 */ }
      /* 筆尾（button 5／buttons 32），或 S Pen 這類筆身側鍵（button 2／buttons 2）按著寫＝擦 */
      var penTail = e.pointerType === "pen" && (e.button === 5 || e.button === 2 || (e.buttons & 34) !== 0);
      if (eraseMode || penTail) {
        erasing = { before: snapStrokes(), hit: false, last: null };
        eraseAt(ptOf(e));
        return;
      }
      curStroke = { c: penColor, pen: e.pointerType === "pen", pts: [ptOf(e)] };
      strokes.push(curStroke);
      acts.push("d");
      redraw();
    });
    canvas.addEventListener("pointermove", function (e) {
      if (erasing) { e.preventDefault(); eraseAt(ptOf(e)); return; }
      if (!curStroke) return;
      e.preventDefault();
      /* 快速畫長線時兩點可能差 100px，每 6px 補一點，橡皮擦從中間塗過去才擦得斷（R-1111-04） */
      var np = ptOf(e), lp = curStroke.pts[curStroke.pts.length - 1];
      var dd = Math.sqrt((np.x - lp.x) * (np.x - lp.x) + (np.y - lp.y) * (np.y - lp.y));
      for (var k = 1, nk = Math.min(60, Math.floor(dd / 6)); k < nk; k++) curStroke.pts.push({ x: lp.x + (np.x - lp.x) * k / nk, y: lp.y + (np.y - lp.y) * k / nk });
      curStroke.pts.push(np);
      redraw();
    });
    canvas.addEventListener("pointerup", function () {
      if (erasing) { endErase(); return; }
      if (curStroke) { curStroke = null; persist(); }
    });
    canvas.addEventListener("pointercancel", function () {
      if (erasing) { endErase(); return; }
      curStroke = null; persist();
    });
    noteInp.addEventListener("input", persist);

    pad.querySelectorAll(".wp-color").forEach(function (b) {
      b.addEventListener("click", function () {
        pad.querySelectorAll(".wp-color").forEach(function (x) { x.classList.remove("active"); });
        b.classList.add("active");
        var c = b.getAttribute("data-c");
        eraseMode = c === "erase";
        if (!eraseMode) penColor = c;
        canvas.classList.toggle("hc-erasing", eraseMode);
      });
    });
    pad.querySelector(".wp-undo").addEventListener("click", function () {
      var a = acts.pop();
      if (a && a !== "d") strokes = a; else strokes.pop();
      redraw(); persist();
    });
    function resetAnswerArea() {
      ansBox.hidden = true; ansBox.innerHTML = "";
      resBox.className = "hc-wp-result"; resBox.innerHTML = "";
      submitBtn.classList.remove("hc-suggest");
    }
    pad.querySelector(".wp-clear").addEventListener("click", function () {
      if ((strokes.length || noteInp.value) && !window.confirm("清除這一題寫的內容？")) return;
      strokes = []; acts = []; uploadedFile = null; uploadedImg = null; noteInp.value = ""; redraw(); writePad(meta.anchorId, null);
      resetAnswerArea();
    });
    /* 產生器卡片按「新題」：上一題寫的清掉（存檔也刪），題目與存檔鍵換成新題的（T-261111-08） */
    pad._hcReset = function (m) {
      writePad(meta.anchorId, null);
      meta.anchorId = m.anchorId;
      meta.seed = m.seed;
      meta.qText = m.qText;
      meta.wbQ = m.wbQ;
      strokes = []; acts = []; curStroke = null; erasing = null; uploadedFile = null; uploadedImg = null; noteInp.value = "";
      resetAnswerArea();
      redraw();
    };
    pad.querySelector(".wp-tall").addEventListener("click", function () { resizeCanvas(160); persist(); });

    var fileInp = pad.querySelector(".wp-file");
    fileInp.addEventListener("change", function () {
      var f = fileInp.files && fileInp.files[0];
      if (!f) return;
      uploadedFile = f;
      var img = new Image();
      var u = URL.createObjectURL(f);
      img.onload = function () {
        URL.revokeObjectURL(u);
        uploadedImg = img;
        redraw();
      };
      img.src = u;
    });

    /* 對答案 */
    var ansBox = pad.querySelector(".hc-wp-ans");
    pad.querySelector(".hc-wp-check").addEventListener("click", function () {
      ansBox.hidden = false;
      ansBox.innerHTML = '<span class="hc-tag t-tip">答案</span> 讀取中…';
      answerOf(box).then(function (html) {
        if (html && html.needConf) {
          ansBox.innerHTML = '<span class="hc-tag t-tip">答案</span> ' + esc(html.msg || "先按題目下面的「有把握／不確定／猜的」，再對答案。");
          return;
        }
        if (!html) {
          ansBox.innerHTML = '<span class="hc-tag t-tip">答案</span> 這題沒有單獨的最後答案，請看<a href="solutions.html' + (box.id ? '#s-' + esc(box.id) : '') + '">詳解本</a>。';
          return;
        }
        ansBox.innerHTML =
          '<div class="hc-wp-ans-a"><span class="hc-tag t-tip">答案</span><span class="hc-wp-ans-v">' + html + '</span></div>' +
          '<div class="hc-wp-ans-q">和你寫的最後答案一樣嗎？' +
            '<button type="button" class="hc-wp-yes">一樣</button>' +
            '<button type="button" class="hc-wp-no">不一樣</button>' +
          '</div>';
        if (window.HandoutPro) HandoutPro.typeset(ansBox); else renderKatex(ansBox);
        ansBox.querySelector(".hc-wp-yes").onclick = function () {
          if (window.WBLearn) WBLearn.padMark(CH_ID, meta.anchorId, { ok: true });
          markUnsolved({ anchorId: meta.anchorId }, "", false);   /* 練習做對＝這段不算還沒懂（還沒懂流程 §五） */
          submitBtn.classList.remove("hc-suggest");
          /* 答對不催審閱（省 AI 次數），學生想確認過程再自己按（T-261111-08 ③） */
          ansBox.querySelector(".hc-wp-ans-q").innerHTML = '答案正確，想確認過程再按「審閱算式」。';
        };
        ansBox.querySelector(".hc-wp-no").onclick = function () {
          if (window.WBLearn) WBLearn.padMark(CH_ID, meta.anchorId, { ok: false });
          /* 答錯才建議審閱；「審閱算式」按鈕亮起來，但還是學生自己按 */
          submitBtn.classList.add("hc-suggest");
          var other = box.closest(".gcard")
            ? (box.querySelector(".steps") && box.querySelector(".steps").style.display !== "none" ? '，或按卡片上的「步驟」對照' : '')
            : box.closest(".fx")
            ? '，或按「詳解」對照'
            : '，或打開<a href="solutions.html' + (box.id ? '#s-' + esc(box.id) : '') + '">詳解本</a>對照';
          ansBox.querySelector(".hc-wp-ans-q").innerHTML = '答案不一樣。建議按「審閱算式」，看是哪一步出問題' + other + '。';
        };
      }).catch(function () {
        ansBox.innerHTML = '<span class="hc-tag t-tip">答案</span> 這個環境讀不到詳解本，請直接打開<a href="solutions.html">詳解本</a>。';
      });
    });

    /* 專注作答：白板搬到全螢幕，題目固定在上方 */
    pad.querySelector(".wp-focus").addEventListener("click", function () { openFocus(box, pad, meta, resizeCanvas); });

    var submitBtn = pad.querySelector(".hc-wp-submit");
    var resBox = pad.querySelector(".hc-wp-result");

    function renderDiagResult(diag) {
      /* 12-07：雲端回的講評、追問、每一行都先整理一次（組合箭頭換 TeX、沒加 $ 的算式補 $），畫面和收進錯題本的字一致 */
      diag = Object.assign({}, diag, {
        summary: diag.summary && autoTex(diag.summary),
        nextQuestion: diag.nextQuestion && autoTex(diag.nextQuestion),
        slipStep: diag.slipStep && autoTex(diag.slipStep),
        missingHint: diag.missingHint && autoTex(diag.missingHint),
        steps: (diag.steps || []).map(function (st) { return st ? Object.assign({}, st, { expr: autoTex(st.expr), comment: st.comment && autoTex(st.comment) }) : st; })
      });
      /* 12-02 R-1202-02：expr 空白的行不畫勾；一行都沒有就不算過關（白板只有一筆塗鴉時，舊 Worker 會回一行 ok） */
      var okSteps = (diag.steps || []).filter(function (st) { return st && String(st.expr || "").replace(/\$/g, "").trim(); });
      /* 12-08 T-261208-pdA-tail3：「說出步驟」（只打字、/check-work mode=steps）本來就沒有逐行，不套這條，否則雲端判通過也會被改成沒過 */
      if (!diag.offline && !diag.stepsMode && !okSteps.length) diag = Object.assign({}, diag, { pass: false, summary: diag.summary || "沒有看到可以批改的算式，請把算式寫清楚再按一次。" });
      resBox.className = "hc-wp-result on " + (diag.pass ? "pass" : "err");
      var stepsHtml = okSteps.map(function (st) {
        var bad = st.status === "err";
        return '<div class="hc-wp-step ' + (bad ? "bad" : "ok") + '">' +
          '<span class="hc-st-mark">' + (bad ? ICONS.cross : ICONS.check) + ' 第 ' + st.line + ' 步' + (bad ? "有誤" : "正確") + '</span>' +
          '<span>' + esc(autoTex(st.expr)) + (st.comment ? '<span class="hc-wp-cmt">｜' + esc(autoTex(st.comment)) + '</span>' : '') + '</span>' +
        '</div>';
      }).join("");
      resBox.innerHTML =
        (diag.offline ? '<div class="hc-wp-offline"><b>離線版只是示範，不會真的批改。</b>下面是固定的範例畫面，不代表你的算式對或錯；登入錯題本後才會真的看你的算式。</div>' : '') +
        '<div class="hc-wp-sum"><span class="hc-tag ' + (diag.pass ? "t-ok" : "t-warn") + '">' + (diag.pass ? "列式正確" : diag.stepsMode ? "步驟診斷" : "逐行診斷") + '</span> ' +   /* 12-08 老師裁定：說出步驟沒有逐行，沒過時寫「步驟診斷」（T-261208-pdA-tail3） */
          (diag.pass ? "<b>關鍵列式正確。</b>" : "") + esc(autoTex(diag.summary)) + '</div>' +
        stepsHtml +
        (diag.nextQuestion ? '<div class="hc-wp-next"><b>牛夫子追問：</b>' + esc(autoTex(diag.nextQuestion)) + '</div>' : '') +
        /* 12-08 T-261208-pdA-tail3：「說出步驟」沒過時雲端回的 missingHint，照錯題本 wb-checkwork.js（燈泡＋「提示：」）顯示 */
        (diag.missingHint && !diag.pass ? '<div class="hc-wp-next hc-wp-hint">' + ICONS.bulb + ' <b>提示：</b>' + esc(autoTex(diag.missingHint)) + '</div>' : '') +
        '<div class="hc-wp-actions">' +
          '<button type="button" class="hc-chip-btn hc-chip-wb wp-save-wb">把這題與診斷收進錯題本</button>' +
          '<button type="button" class="hc-chip-btn wp-demo-toggle">' + (diag.pass ? "看示範：第 2 行正負號／係數寫錯的畫面" : "看示範：關鍵列式正確的畫面") + '</button>' +
        '</div>';
      renderKatex(resBox);
      /* 練習本題卡：診斷出來的這一刻就抓下畫面上那一題（產生器卡之後按「新題」換數字也不影響；T-261128-wbprac） */
      var snap = wbPayload(box);

      resBox.querySelector(".wp-save-wb").onclick = function () {
        var saved = saveToWrongbook(Object.assign({
          src: CH_TITLE + "・" + meta.secTitle,
          secTitle: meta.secTitle,
          q: cutTex(meta.wbQ || meta.qText, 600),
          ans: "（見講義解析）",
          sol: meta.wbQ || meta.qText,
          mine: noteInp.value || (diag.steps || []).map(function (s) { return s.expr; }).join(" → "),
          kp: kpFor(meta.tool, meta.sec),
          err: diag.errCode || (diag.pass ? "concept" : "step"),
          note: diag.summary,
          slip: diag.slipCode ? { t: diag.slipCode, step: diag.slipStep || diag.summary, sub: diag.sub || "sign", step_i: diag.firstErrorLine || 2, step_n: 3, pos: "mid" } : undefined
        }, snap || {}));
        fillFromSibling(saved, snap);
        flashBtn(this, wbSavedLabel(saved, "已存入錯題本"), 0);
      };
      resBox.querySelector(".wp-demo-toggle").onclick = function () {
        renderDiagResult(buildOfflineWorkDiag(meta, noteInp.value, !diag.pass));
      };
    }

    submitBtn.addEventListener("click", function () {
      var note = (noteInp.value || "").trim();
      if (!strokes.length && !uploadedFile && !note) {
        resBox.className = "hc-wp-result on err";
        resBox.textContent = "請先在白板上寫下算式、上傳算式照片，或在下方輸入框寫出你的破題步驟。";
        return;
      }
      if (!uploadedFile && !note && strokes.length < 3) {   /* 只有一兩筆：看不出算式，不送雲端、不扣次數（12-02） */
        resBox.className = "hc-wp-result on err";
        resBox.textContent = "白板上只有一兩筆，看不出算式。把算式寫完整再按「審閱算式」。";
        return;
      }
      submitBtn.disabled = true;
      submitBtn.textContent = "批改中…";

      /* 記錄一次學生在該段落主動練習／批改 */
      addExplainLog({
        sec: meta.sec,
        secTitle: meta.secTitle,
        anchorId: meta.anchorId,
        kp: DEFAULT_KP,
        tool: meta.tool,
        prac: meta.prac,
        askType: "step",
        text: "手寫算式批改：" + (note || meta.secTitle)
      });

      /* 若環境載入 WBAI 且已登入，優先走雲端 /check-work；未登入則自動使用平面向量智慧本地批改 */
      if (cloudUser()) {   /* 11-03 B 段修：原本判斷 WBCloud.currentUser()，wb-cloud.js 沒有這個函式（是 user()），登入了也永遠走本地 */
        var p = uploadedFile
          ? Promise.resolve(uploadedFile)
          : new Promise(function (res) { canvas.toBlob(res, "image/jpeg", 0.85); });
        p.then(function (blob) {
          if (!strokes.length && !uploadedFile && note) {
            return WBAI.checkSteps({ q: meta.qText, kp: DEFAULT_KP }, note).then(function (r) { return Object.assign({}, r, { stepsMode: true }); });
          }
          /* 把這題的答案一起帶上（同錯題本 wb-checkwork.js），AI 比較不會把 −11/2 看成 −1/2；
             檢測題還沒評信心就不帶（T-261111-03） */
          return answerOf(box).catch(function () { return ""; }).then(function (a) {
            var ans = "";
            if (a && typeof a === "string") { var t = document.createElement("div"); t.innerHTML = a; ans = labelOf(t).replace(/\s+/g, " ").trim(); }
            return WBAI.checkWork(blob, ans ? { q: meta.qText, ans: ans, studentNote: note } : { q: meta.qText, studentNote: note });
          });
        }).then(function (r) {
          submitBtn.disabled = false;
          submitBtn.innerHTML = SUBMIT_HTML;
          renderDiagResult(r);
        }).catch(function () {
          submitBtn.disabled = false;
          submitBtn.innerHTML = SUBMIT_HTML;
          renderDiagResult(buildOfflineWorkDiag(meta, note));
        });
        return;
      }

      setTimeout(function () {
        submitBtn.disabled = false;
        submitBtn.innerHTML = SUBMIT_HTML;
        renderDiagResult(buildOfflineWorkDiag(meta, note));
      }, 380);
    });
    return pad;
  }

  /* 專注作答：題目在上（可捲動）、計算區在下（全寬、可加長）；關閉時把白板搬回原位 */
  function openFocus(box, pad, meta, resizeCanvas) {
    if (document.querySelector(".hc-focus")) return;
    var home = document.createComment("hc-workpad-home");
    pad.parentNode.insertBefore(home, pad);
    var prevH = pad.querySelector(".hc-wp-canvas").height;
    var ov = document.createElement("div");
    ov.className = "hc-focus";
    ov.setAttribute("role", "dialog");
    ov.setAttribute("aria-label", "專注作答");
    ov.innerHTML =
      '<div class="hc-fx-head"><span class="hc-fx-title"><span class="hc-tag t-concept">專注作答</span>' + esc(meta.secTitle) + '</span>' +
      '<button type="button" class="hc-fx-close">' + ICONS.close + '回到講義</button></div>' +
      '<div class="hc-fx-q"></div>' +
      '<div class="hc-fx-pad"></div>';
    renderKatex(ov.querySelector(".hc-fx-title"));
    var q = mpUndo(box.cloneNode(true));
    q.removeAttribute("id");
    q.querySelectorAll("[id]").forEach(function (n) { n.removeAttribute("id"); });
    /* 複製出來的按鈕沒有事件，按了沒反應，一律拿掉；卡片題的提示、答案、步驟、對照題也不放（R-1111-04） */
    q.querySelectorAll(".hc-block-bar, .hc-inline-bar, .hc-workpad, .hc-do-row, .ans-btn, .ans-box, .solink, .pro-hint-row, .pro-hint, .ex-key[hidden], " +
      ".gbtn, .gh, .ga, .gs, .gc, .fxa, .fxs, .simbox, .simbtn, button").forEach(function (n) { n.remove(); });
    q.classList.add("hc-fx-qbox");
    ov.querySelector(".hc-fx-q").appendChild(q);
    ov.querySelector(".hc-fx-pad").appendChild(pad);
    pad.classList.add("open", "in-focus");
    document.body.appendChild(ov);
    document.documentElement.classList.add("hc-focus-on");
    var h = Math.max(320, Math.round(window.innerHeight * 0.42));
    setTimeout(function () { resizeCanvas(0, Math.max(h, prevH)); }, 30);
    function close() {
      pad.classList.remove("in-focus");
      home.parentNode.insertBefore(pad, home);
      home.remove();
      ov.remove();
      document.documentElement.classList.remove("hc-focus-on");
      document.removeEventListener("keydown", onKey);
      setTimeout(function () { resizeCanvas(0, pad.querySelector(".hc-wp-canvas").height); }, 30);
    }
    function onKey(e) { if (e.key === "Escape") close(); }
    ov.querySelector(".hc-fx-close").addEventListener("click", close);
    document.addEventListener("keydown", onKey);
  }

  /* 範例、類題、進階題底下的「作答」按鈕（主講義用；詳解本、練習本維持原本的按鈕） */
  function metaOf(box, labelTxt) {
    var sec = box.getAttribute("data-sec") || "s1";
    var secMeta = secMetaOf(sec);
    var anchorId = box.getAttribute("data-anchor") || box.id || "sec";
    var qText;
    var seed = box.getAttribute("data-hc-seed") || "";
    if (box.classList.contains("gcard")) {
      /* 產生器卡片：存檔鍵固定一張卡一筆，種子記在內容裡（換題就不讀回，也不會留下孤兒鍵；R-1111-04）；
         題目只取 .gq（卡片裡藏著的答案、步驟不送） */
      seed = ((box.querySelector(".gt .seed") || {}).textContent || "").replace(/[^0-9]/g, "");
      qText = (labelTxt ? labelTxt + "：" : "") + labelOf(box.querySelector(".gq"));
    } else if (box.classList.contains("fx") && box.querySelector(":scope > .fxq")) {
      /* 練習本固定卡：只送題目 .fxq，不要把藏著的答案 .fxa、詳解 .fxs、類題一起送（R-1111-04） */
      qText = (labelTxt ? labelTxt + "：" : "") + labelOf(box.querySelector(":scope > .fxq"));
    } else {
      qText = extractBlockContext(box);
    }
    return {
      anchorId: anchorId,
      seed: seed,
      sec: sec,
      secTitle: secMeta.title + "・" + labelTxt,
      tool: box.getAttribute("data-tool") || "",
      prac: box.getAttribute("data-prac") || "",
      qText: qText,
      /* 收進錯題本用的題目字：$TeX$，不是 textContent 黏成的三份（R-1111-13） */
      wbQ: (box.classList.contains("gcard") || box.querySelector(":scope > .fxq")) ? qText : labelOf(box)
    };
  }
  function addDoButton(box, labelTxt) {
    if (box.querySelector(":scope > .hc-do-row")) return;
    var row = document.createElement("div");
    row.className = "hc-do-row";
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "hc-do-btn";
    btn.textContent = "作答";
    row.appendChild(btn);
    box.appendChild(row);
    box._hcLabel = labelTxt;
    btn.addEventListener("click", function () {
      var p = toggleWorkpad(box, metaOf(box, labelTxt));
      btn.classList.toggle("on", !!(p && p.classList.contains("open")));
      btn.textContent = p && p.classList.contains("open") ? "收起作答區" : "作答";
    });
  }
  /* 收起 root 裡所有打開的作答區（寫過的字留著，按「作答」再打開還在）。
     練習本按「顯示答案」時呼叫，答案和 ○／× 就直接接在題目下面（T-261111-03） */
  function closePadsIn(root) {
    if (!root) return;
    root.setAttribute("data-hc-pads-closed", "1");
    root.querySelectorAll(".hc-workpad.open").forEach(function (p) {
      p.classList.remove("open");
      var b = p.parentNode && p.parentNode.querySelector(":scope > .hc-do-row .hc-do-btn");
      if (b) { b.classList.remove("on"); b.textContent = "作答"; }
    });
  }
  /* 練習本換一組類題、回到原始題組、今日複習重畫後，題目是新的 DOM：重新加按鈕與作答鈕，平板照樣自動展開（R-1111-01 3B）。
     root 是重畫的那一塊；已經標過的題會跳過 */
  function refreshPads(root) {
    if (!inited) return;   /* 本檔還沒初始化：init 的 tagAndInjectDOM 會一起處理 */
    tagAndInjectDOM();
    if (padIO) (root || document).querySelectorAll(".hc-do-row").forEach(function (r) {
      if (!r.parentNode._hcPad) padIO.observe(r.parentNode);
    });
  }
  window.HandoutChatPads = { close: closePadsIn, refresh: refreshPads };
  /* 平板（觸控＋寬度 ≥ 768）：作答區預設展開；捲到附近才建，避免一次建上百個畫布 */
  var padIO = null, inited = false;
  function autoPadsForTablet() {
    var coarse = window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
    /* 寬度用 matchMedia 判斷、不讀 window.innerWidth：讀 innerWidth 會逼整頁當場先排版一次，平面向量主講義（49 萬個元素）載入時因此卡 4 秒（12-07 T-261207-pdA-jank）。
     * (min-width: 768px) 和 innerWidth ≥ 768 是同一個寬度（都含捲軸） */
    if (!coarse || !(window.matchMedia && window.matchMedia("(min-width: 768px)").matches) || !("IntersectionObserver" in window)) return;
    var io = padIO = new IntersectionObserver(function (ents) {
      ents.forEach(function (en) {
        if (!en.isIntersecting) return;
        var box = en.target;
        io.unobserve(box);
        if (!box.isConnected || box._hcPad) return;
        if (box.closest("[data-hc-pads-closed]")) return;   /* 這一組已按過「顯示答案」，不再自動打開 */
        var p = toggleWorkpad(box, metaOf(box, box._hcLabel || box.id), { open: true });
        var b = box.querySelector(":scope > .hc-do-row .hc-do-btn");
        if (b && p) { b.classList.add("on"); b.textContent = "收起作答區"; }
      });
    }, { rootMargin: "300px 0px" });
    document.querySelectorAll(".hc-do-row").forEach(function (r) { io.observe(r.parentNode); });
  }
  /* 平板轉向、視窗變寬窄：打開中的白板照新寬度重算，字不會被壓扁（R-1111-04）。只看寬度變了沒，手機網址列收放不算 */
  (function () {
    var lastW = window.innerWidth, tmr = null;
    window.addEventListener("resize", function () {
      if (window.innerWidth === lastW) return;
      lastW = window.innerWidth;
      clearTimeout(tmr);
      tmr = setTimeout(function () {
        document.querySelectorAll(".hc-workpad.open").forEach(function (p) {
          var cv = p.querySelector(".hc-wp-canvas");
          if (p._hcResize && cv && cv.getBoundingClientRect().width > 0) p._hcResize();
        });
      }, 150);
    });
  })();
  /* 舊版（11-11 早上）卡片題存檔鍵帶種子「hcpad:<章>:c-L1.xxx:12345」，一題一筆會越積越多；改成一張卡一筆後清掉舊的 */
  function cleanOldPadKeys() {
    try {
      var del = [];
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (/^hcpad:[^:]+:c-L[12]\.[^:]+:\d+$/.test(k || "")) del.push(k);
      }
      del.forEach(function (k) { localStorage.removeItem(k); });
    } catch (e) {}
  }

  function buildOfflineWorkDiag(meta, note, forcePass) {
    var kb = matchKb(meta.anchorId, meta.sec, meta.qText, note);
    var hasErrHint = forcePass === undefined ? /錯|負號|配反|忘記|\?/.test(note || "") : !forcePass;
    if (OFFLINE_DIAG) { try { var od = OFFLINE_DIAG(meta, note, forcePass, kb); if (od) return Object.assign({ offline: true }, od); } catch (e) {} }
    if (CFG_ON) return genericOfflineDiag(kb, note, hasErrHint, forcePass);
    if (!hasErrHint && (forcePass === true || (note && note.length >= 6))) {
      return {
        pass: true,
        offline: true,
        passKind: "setup",
        summary: "破題方向與關鍵列式正確，已經用到「" + (TOOL_MAP[kb.tool] ? TOOL_MAP[kb.tool].n : CH_TOPIC) + "」的關鍵關係；最後的分數不必算完。",
        steps: [
          { line: 1, expr: note || "將題目條件轉為同一起點的向量關係式", status: "ok", comment: "起點一致，定理選用正確" },
          { line: 2, expr: "根據係數關係／內積展開列出方程式", status: "ok", comment: "正負號與權重方向正確" }
        ],
        firstErrorLine: 0,
        errCode: "",
        slipCode: "",
        nextQuestion: ""
      };
    }
    return {
      pass: false,
      offline: true,
      passKind: "error",
      summary: "第 1 步的方向正確；第 2 步在套用「" + (TOOL_MAP[kb.tool] ? TOOL_MAP[kb.tool].n : CH_FORMULA) + "」時，係數或正負號出了錯：",
      steps: [
        { line: 1, expr: "由題意設同一起點的向量表示式", status: "ok", comment: "破題方向正確，有先統一向量起點" },
        {
          line: 2,
          expr: /dot|內積|射影|長度/.test(kb.tool)
            ? "展開 $|\\vec a+\\vec b|^2$ 或代入內積夾角時漏掉中間項係數／始點補角負號"
            : "套用分點公式或共線係數和 $=1$ 時，比例權重未交叉配置（或未先換成共線終點向量）",
          status: "err",
          comment: "這裡會導致後面的未知數算出相反數或差兩倍"
        }
      ],
      firstErrorLine: 2,
      errCode: "step",
      slipCode: "sign",
      sub: "vec_coef",
      slipStep: "第 2 步向量係數配對或內積正負號失誤",
      nextQuestion: kb.checkQ
    };
  }

  function genericOfflineDiag(kb, note, hasErrHint, forcePass) {
    var tn = TOOL_MAP[kb.tool] ? TOOL_MAP[kb.tool].n : CH_TOPIC;
    if (!hasErrHint && (forcePass === true || (note && note.length >= 6))) {
      return { pass: true, offline: true, passKind: "setup",
        summary: "破題方向與關鍵列式正確，已經用到「" + tn + "」的關鍵關係；最後的數字不必算完。",
        steps: [
          { line: 1, expr: note || "把題目條件寫成算式或關係式", status: "ok", comment: "條件抓對，工具選用正確" },
          { line: 2, expr: "依關係列出方程式", status: "ok", comment: "列式方向正確" }
        ], firstErrorLine: 0, errCode: "", slipCode: "", nextQuestion: "" };
    }
    return { pass: false, offline: true, passKind: "error",
      summary: "第 1 步的方向正確；第 2 步在套用「" + (TOOL_MAP[kb.tool] ? TOOL_MAP[kb.tool].n : CH_FORMULA) + "」時可能出了錯：",
      steps: [
        { line: 1, expr: "把題目條件寫成算式或關係式", status: "ok", comment: "破題方向正確" },
        { line: 2, expr: "代入公式或性質時的對應關係、正負號", status: "err", comment: "這裡錯會讓後面的答案整個偏掉；回頭對一次是哪個量對到哪個量" }
      ], firstErrorLine: 2, errCode: "step", slipCode: "sign", slipStep: "第 2 步對應關係或正負號失誤", nextQuestion: kb.checkQ };
  }

  /* ── 7. 頂部弱點雷達橫幅與重點清單 ── */
  var topbarEl = null;
  function injectTopbar() {
    var wrap = document.querySelector("main.wrap") || document.querySelector(".wrap");
    if (!wrap || document.querySelector(".hc-topbar")) return;
    var hero = wrap.querySelector(".hd-hero, header.hero, header.hd");
    topbarEl = document.createElement("div");
    topbarEl.className = "hc-topbar";
    if (hero && hero.nextSibling) wrap.insertBefore(topbarEl, hero.nextSibling);
    else wrap.insertBefore(topbarEl, wrap.firstChild);
    renderTopbar();
  }

  function renderTopbar() {
    if (!topbarEl) return;
    var logs = readExplainLogs().filter(function (x) { return x.ch === CH_ID; });
    var hls = readHighlights().filter(function (x) { return x.ch === CH_ID; });

    /* 依工具節點統計發問次數 */
    var byTool = {}, typeCount = { def: 0, why: 0, step: 0, trap: 0 };
    logs.forEach(function (x) {
      var tid = x.tool || (TOOLS[0] || {}).id || "";
      if (!byTool[tid]) byTool[tid] = { count: 0, lastText: x.text || "", secTitle: x.secTitle || "" };
      byTool[tid].count++;
      var at = x.askType || "why";
      typeCount[at] = (typeCount[at] || 0) + 1;
    });
    var hotTools = Object.keys(byTool).sort(function (a, b) { return byTool[b].count - byTool[a].count; });
    var warnCount = hotTools.filter(function (tid) { return byTool[tid].count >= 2; }).length;

    var wasOpen = topbarEl.querySelector(".hc-radar-panel.open") != null;
    var notesOpen = topbarEl.querySelector(".hc-notes-panel.open") != null;
    var nc = NOTES.count();

    var cardsHtml = "";
    if (!logs.length && !hls.length) {
      cardsHtml =
        '<div class="hc-radar-card empty">' +
          '<h4><span class="hc-h4-main">還沒有提問或重點紀錄</span></h4>' +
          '<div>讀講義時<b>反白看不懂的公式</b>，或點觀念框、範例題目上方的<b>「白話拆解」「哪步看不懂」</b>，系統會記下你卡住的考點，排進複習計畫。</div>' +
        '</div>';
    } else {
      hotTools.slice(0, 4).forEach(function (tid) {
        var info = byTool[tid];
        var tmeta = TOOL_MAP[tid] || TOOLS[0];
        var isHot = info.count >= 2;
        cardsHtml +=
          '<div class="hc-radar-card ' + (isHot ? "hot" : "") + '">' +
            '<h4><span class="hc-h4-main"><span class="hc-tag ' + (isHot ? "t-warn" : "t-concept") + '">' + (isHot ? "卡點" : "曾提問") + '</span>' + esc(tmeta.n) + '</span><span class="hc-h4-cnt">問過 ' + info.count + ' 次</span></h4>' +
            '<div class="hc-radar-last">最近發問：' + esc(sliceTex(info.lastText, 48)) + '</div>' +
            (isHot ? '<div class="hc-radar-note">已排入「量身訂做學習計畫」，工具地圖與練習本會優先出現這一型。</div>' : '') +
            '<div class="hc-radar-links">' +
              '<a href="practice.html#c-' + encodeURIComponent(tmeta.prac) + '">練這型：' + esc(tmeta.pracName) + '</a>' +
              '<a href="' + mapLinkOf(tmeta) + '">工具地圖</a>' +
              frameLinkHtml("") +
            '</div>' +
          '</div>';
      });
      if (hls.length) {
        cardsHtml +=
          '<div class="hc-radar-card mark">' +
            '<h4><span class="hc-h4-main"><span class="hc-tag t-tip">重點</span>我畫的重點</span><span class="hc-h4-cnt">' + hls.length + ' 處</span></h4>' +
            '<div class="hc-radar-links">' +
              hls.slice(0, 4).map(function (h) {
                return '<button type="button" class="hc-jump-hl" data-anchor="' + esc(h.anchorId) + '">' + esc((h.secTitle || h.text || h.anchorId).slice(0, 18)) + '</button>';
              }).join("") +
            '</div>' +
          '</div>';
      }
    }

    topbarEl.innerHTML =
      '<div class="hc-topbar-row">' +
        '<div class="hc-topbar-title">' +
          '<span class="hc-tag hc-badge-live">可對話講義</span>' +
          '<span>反白看不懂的文字或公式，按「解釋一下」就能問；也可以畫螢光筆、貼便利貼。</span>' +
        '</div>' +
        '<div class="hc-topbar-actions">' +
          '<button type="button" class="hc-top-btn" id="hc-btn-notes" aria-controls="hc-notes-panel">' +
            '我的筆記<span class="hc-cnt">' + nc.all + '</span>' +
          '</button>' +
          '<button type="button" class="hc-top-btn ' + (warnCount ? "has-warn" : "") + '" id="hc-btn-radar" aria-controls="hc-radar-panel">' +
            '本章提問紀錄<span class="hc-cnt">' + logs.length + ' 問' + (warnCount ? '・' + warnCount + ' 個卡點' : '') + '</span>' +
          '</button>' +
          '<a class="hc-top-btn" href="practice.html">分級練習本</a>' +
          frameLinkHtml("hc-top-btn") +
          '<a class="hc-top-btn" href="' + WB_HREF + '">錯題本</a>' +
        '</div>' +
      '</div>' +
      '<div class="hc-radar-panel ' + (wasOpen ? "open" : "") + '" id="hc-radar-panel">' +
        '<div class="hc-radar-sum">' +
          '<span><span class="hc-tag t-mute">提問類型</span> 觀念推導<b>' + (typeCount.why || 0) + '</b><span class="sep">｜</span>步驟拆解<b>' + (typeCount.step || 0) + '</b><span class="sep">｜</span>易錯陷阱<b>' + (typeCount.trap || 0) + '</b><span class="sep">｜</span>定義符號<b>' + (typeCount.def || 0) + '</b></span>' +
          (logs.length ? '<button type="button" class="hc-chip-btn" id="hc-clear-logs">清除本章提問紀錄</button>' : '') +
        '</div>' +
        '<div class="hc-radar-grid">' + cardsHtml + '</div>' +
      '</div>' +
      '<div class="hc-notes-panel ' + (notesOpen ? "open" : "") + '" id="hc-notes-panel">' + NOTES.panelHtml() + '</div>';
    renderKatex(topbarEl);

    var rBtn = topbarEl.querySelector("#hc-btn-radar");
    var rPanel = topbarEl.querySelector("#hc-radar-panel");
    var nBtn = topbarEl.querySelector("#hc-btn-notes");
    var nPanel = topbarEl.querySelector("#hc-notes-panel");
    if (rBtn && rPanel) {
      rBtn.onclick = function () { rPanel.classList.toggle("open"); if (nPanel) nPanel.classList.remove("open"); };
    }
    if (nBtn && nPanel) {
      nBtn.onclick = function () { nPanel.classList.toggle("open"); if (rPanel) rPanel.classList.remove("open"); };
      NOTES.bindPanel(nPanel);
    }
    var clrBtn = topbarEl.querySelector("#hc-clear-logs");
    if (clrBtn) {
      clrBtn.onclick = function () {
        var rest = readExplainLogs().filter(function (x) { return x.ch !== CH_ID; });
        try { localStorage.setItem(EXPLAIN_KEY, JSON.stringify(rest)); } catch (e) {}
        renderTopbar();
      };
    }
    topbarEl.querySelectorAll(".hc-jump-hl").forEach(function (b) {
      b.onclick = function () {
        var aid = b.getAttribute("data-anchor");
        var target = document.querySelector('[data-anchor="' + aid + '"]') || document.getElementById(aid);
        if (target) target.scrollIntoView({ behavior: "smooth", block: "center" });
      };
    });
  }

  /* ── 8. 反白選取浮動工具列 (#hc-pop) 與蘇格拉底抽屜 (#hc-drawer) ── */
  var popEl = null, drawerEl = null, backdropEl = null, fabEl = null;
  var activeCtx = null;
  var activeTurns = [];
  var activeCloudTurns = [];   /* 只記跟雲端的來回：第 1 次上雲端時是空的（Worker 才能快取），之後才帶對話歷史 */
  var activeFirst = null;      /* 開抽屜那一輪的問題與來源，「換個講法」沿用 */
  var activeRound = 0;

  function buildFloatingUI() {
    if (document.getElementById("hc-drawer")) return;

    popEl = document.createElement("div");
    popEl.id = "hc-pop";
    /* 11-04 改版（方案 §6-1）：左邊問牛夫子、右邊做筆記；雲端不進工具列 */
    popEl.innerHTML =
      '<button type="button" class="primary" data-q="explain">' + ICONS.bulb + '解釋一下</button>' +
      '<button type="button" data-q="trap">' + ICONS.alert + '常錯陷阱</button>' +
      '<span class="hc-pop-sep" aria-hidden="true"></span>' +
      '<button type="button" data-q="hl" class="hc-pop-note">' + ICONS.marker + '螢光筆</button>' +
      '<button type="button" data-q="nt" class="hc-pop-note">' + ICONS.note + '便利貼</button>';
    document.body.appendChild(popEl);

    backdropEl = document.createElement("div");
    backdropEl.id = "hc-backdrop";
    document.body.appendChild(backdropEl);

    drawerEl = document.createElement("aside");
    drawerEl.id = "hc-drawer";
    drawerEl.setAttribute("aria-label", "牛夫子講義教練");
    drawerEl.innerHTML =
      '<div class="hc-dr-head">' +
        '<div class="hc-dr-title">' + mascotImg("hc-dr-ava") + '<span>牛夫子講義教練</span><span class="hc-dr-meta" id="hc-dr-round">內建講解・不扣次數</span></div>' +
        '<button type="button" class="hc-dr-close" id="hc-dr-close" title="關閉" aria-label="關閉">' + ICONS.close + '</button>' +
      '</div>' +
      '<div class="hc-dr-ctx">' +
        '<div class="hc-dr-ctx-tags" id="hc-dr-tags"></div>' +
        '<div class="hc-dr-quote" id="hc-dr-quote"></div>' +
        '<details class="hc-dr-orig" id="hc-dr-orig" hidden><summary>看原題與圖</summary><div class="hc-dr-orig-body"></div></details>' +
      '</div>' +
      '<div class="hc-dr-body" id="hc-dr-body"></div>' +
      '<div class="hc-dr-foot">' +
        /* 第 2 層求助固定在抽屜底部（方案 §6-2）：不用滑到回答最下面才看到 */
        '<div class="hc-tier2" id="hc-tier2" hidden>' +
          '<button type="button" class="hc-tier2-btn" id="hc-tier2-btn">' + ICONS.cloud + '<span class="hc-tier2-txt">還是不懂，問雲端牛夫子</span></button>' +
          '<span class="hc-tier2-note" id="hc-tier2-note"></span>' +
        '</div>' +
        '<form class="hc-ask-form" id="hc-ask-form">' +
          '<input type="text" class="hc-ask-input" id="hc-ask-input" placeholder="寫出卡在哪，例如：為什麼 OA 配的係數是 n？">' +
          '<button type="submit" class="hc-ask-send">送出' + ICONS.send + '</button>' +
        '</form>' +
        '<div class="hc-ask-note" id="hc-ask-note"></div>' +
        /* 同學常問（待辦二-9）：自己打的問題不記名收進候選池，跟學生講清楚收什麼、拿去做什麼 */
        '<div class="hc-ask-priv">你打的問題會不記名收集，老師整理好答案後，會寫進講義的「同學常問」。</div>' +
        '<div class="hc-dr-links" id="hc-dr-links"></div>' +
      '</div>';
    document.body.appendChild(drawerEl);

    fabEl = document.createElement("button");
    fabEl.id = "hc-fab";
    fabEl.type = "button";
    fabEl.innerHTML = mascotImg("") + "<span>問牛夫子</span>";
    fabEl.title = "打開牛夫子可對話講義教練";
    document.body.appendChild(fabEl);

    /* 側欄開著時點到頁面上另一顆教練按鈕：直接換到那一顆，不先關側欄（R-1202-02 第 7 件） */
    backdropEl.onclick = function (ev) {
      var under = null;
      try {
        backdropEl.style.pointerEvents = "none";
        under = document.elementFromPoint(ev.clientX, ev.clientY);
      } catch (e) { under = null; }
      backdropEl.style.pointerEvents = "";
      var btn = under && under.closest && under.closest(".hc-chip-btn, .hc-st-btn");
      if (!btn || (drawerEl && drawerEl.contains(btn))) { closeDrawer(); return; }
      var act = btn.getAttribute("data-act") || (btn.classList.contains("hc-st-btn") ? "st" : "");
      if (!/^(step|trap|explain|st)$/.test(act)) closeDrawer();   /* 收進錯題本、蓋住詳解重算等不開側欄的鈕：照舊先關 */
      btn.click();
    };
    drawerEl.querySelector("#hc-dr-close").onclick = closeDrawer;
    fabEl.onclick = function () {
      if (drawerEl.classList.contains("open")) {
        closeDrawer();
      } else {
        openDrawer(activeCtx || Object.assign({ kp: DEFAULT_KP }, CH_GUIDE), "請幫我整理這一節的重要觀念和段考常見陷阱。", { src: "btn", askType: "def" });
      }
    };

    drawerEl.querySelector("#hc-tier2-btn").addEventListener("click", function () {
      if (!activeCtx || tier2Busy) return;
      var st = altState();
      if (st.login) { showLoginHint(drawerEl.querySelector("#hc-dr-body")); return; }
      if (st.off) return;
      var at = (activeFirst && activeFirst.how && activeFirst.how.askType) || "def";
      tier2Busy = true; refreshRescue();
      markUnsolved(activeCtx, at, true);
      sendTurn((activeFirst && activeFirst.msg) || "請換個講法再講一次", { src: "deep", askType: at });
    });

    drawerEl.querySelector("#hc-ask-form").addEventListener("submit", function (e) {
      e.preventDefault();
      var inp = drawerEl.querySelector("#hc-ask-input");
      var q = (inp.value || "").trim();
      if (!q) return;
      if (tooVague(q)) { vagueHint(q); return; }
      inp.value = "";
      sendTurn(q, { src: "free" });
    });

    /* 反白到公式時，selection.toString() 會把 KaTeX 的兩份文字（MathML＋畫面）黏在一起；
       改成整個公式換回 $原始 TeX$，只選到公式一部分時丟掉 MathML 那份（B 段：送雲端的反白要讀得懂） */
    function selTeX(range) {
      try {
        var box = document.createElement("div");
        box.appendChild(range.cloneContents());
        box.querySelectorAll(".katex").forEach(function (k) {
          var a = texAnn(k);
          if (a) k.replaceWith(document.createTextNode("$" + a.textContent.trim() + "$"));
        });
        box.querySelectorAll(".katex-mathml, .hc-chip-btn, .hc-block-bar, .hc-inline-bar").forEach(function (n) { n.remove(); });
        return (box.textContent || "").replace(/\s+/g, " ").trim();
      } catch (e) { return ""; }
    }

    /* 問句裡引用反白內容：最多約 60 字，不把 $…$ 切成一半（不然公式排不出來） */
    function shortSel(s) {
      return sliceTex(s, 60);
    }

    /* 節點在哪條公式裡（.katex 最外層；公式外回 null） */
    function katexOf(n) {
      var e = n && (n.nodeType === 1 ? n : n.parentElement);
      return e && e.closest ? e.closest(".katex") : null;
    }

    /* 反白選取文字監聽 */
    var pendingSel = null;
    function checkSelection() {
      var sel = window.getSelection ? window.getSelection() : null;
      if (!sel || sel.isCollapsed || !sel.rangeCount) {
        popEl.classList.remove("on");
        return;
      }
      /* 起點或終點落在公式（.katex）裡：擴到整條公式，畫面上的反白也一起擴，selTeX 才拿得到原始 TeX（老師 11-03：框三角不等式少了外層絕對值） */
      var range = sel.getRangeAt(0);
      var kS = katexOf(range.startContainer), kE = katexOf(range.endContainer);
      if (kS || kE) {
        range = range.cloneRange();
        if (kS) range.setStartBefore(kS);
        if (kE) range.setEndAfter(kE);
        try { sel.removeAllRanges(); sel.addRange(range); } catch (e) {}
      }
      var txt = sel.toString().replace(/\s+/g, " ").trim();
      if (txt.length < 2 || txt.length > 600) {
        popEl.classList.remove("on");
        return;
      }
      var container = range.commonAncestorContainer;
      var el = container.nodeType === 1 ? container : container.parentElement;
      if (!el || el.closest("#hc-drawer, #hc-pop, #hc-mark-pop, .hc-note-sheet, .hc-note-pin, .hc-topbar, .hc-workpad")) return;
      var wrap = document.querySelector("main.wrap") || document.querySelector(".wrap");
      if (wrap && !wrap.contains(el)) return;

      var anchorBox = el.closest("[data-anchor]") || el.closest("section") || el;
      var sec = anchorBox.getAttribute("data-sec") || findNearestSec(anchorBox);
      var secMeta = secMetaOf(sec);
      var selT = selTeX(range) || txt;
      var fcx = matchFocus(anchorBox.getAttribute("data-anchor") || "", sec, selT + " " + extractBlockContext(anchorBox), "", selT), kb = fcx.kb;
      var subT = fcx.sub && fcx.sub.tool ? fcx.sub : null;   /* 小條目帶自己的工具時優先（11-05：平行小條目掛在三角不等式條目下） */

      pendingSel = {
        anchorId: anchorBox.getAttribute("data-anchor") || sec,
        sec: sec,
        secTitle: secMeta.title,
        kp: DEFAULT_KP,
        tool: subT ? subT.tool : selKbHit(kb, selT) ? kb.tool : (anchorBox.getAttribute("data-tool") || kb.tool),   /* 框的字命中條目就用該條的工具（11-05：框三角不等式卻顯示整框的工具） */
        prac: subT ? (subT.prac || kb.prac) : selKbHit(kb, selT) ? kb.prac : (anchorBox.getAttribute("data-prac") || kb.prac),
        sel: selT,
        ctx: extractBlockContext(anchorBox),
        range: range.cloneRange()   /* 螢光筆、便利貼要原本的選取範圍 */
      };

      var rect = range.getBoundingClientRect();
      popEl.classList.remove("dock");
      popEl.style.top = popEl.style.left = "";
      popEl.classList.add("on");
      var pw = popEl.offsetWidth || 360, ph = popEl.offsetHeight || 44;
      if (COARSE) {
        /* 手機、平板：放在選取區下方，避開系統的「複製／全選」選單；太靠底就固定在螢幕底部（方案 §6-1） */
        var tb = rect.bottom + 14;
        if (tb + ph > window.innerHeight - 8) { popEl.classList.add("dock"); }
        else {
          popEl.style.top = tb + "px";
          popEl.style.left = Math.max(8, Math.min(window.innerWidth - pw - 8, rect.left + rect.width / 2 - pw / 2)) + "px";
        }
      } else {
        var top = rect.top - ph - 8;
        if (top < 54) top = Math.min(window.innerHeight - ph - 8, rect.bottom + 10);
        popEl.style.top = Math.max(8, top) + "px";
        popEl.style.left = Math.max(10, Math.min(window.innerWidth - pw - 10, rect.left + rect.width / 2 - pw / 2)) + "px";
      }
    }

    document.addEventListener("mouseup", function (e) {
      if (e.target && e.target.closest && e.target.closest("#hc-pop, #hc-mark-pop, .hc-note-sheet")) return;
      setTimeout(checkSelection, 30);
    });
    document.addEventListener("touchend", function (e) {
      if (e.target && e.target.closest && e.target.closest("#hc-pop, #hc-mark-pop, .hc-note-sheet")) return;
      setTimeout(checkSelection, 80);
    });
    /* 手機拖選取控制點不會觸發 touchend：選取停下來 350ms 再判斷 */
    if (COARSE) {
      var selT0 = 0;
      document.addEventListener("selectionchange", function () {
        clearTimeout(selT0);
        selT0 = setTimeout(checkSelection, 350);
      });
    }
    document.addEventListener("scroll", function () { if (popEl.classList.contains("on")) popEl.classList.remove("on"); }, { passive: true });

    popEl.querySelectorAll("button[data-q]").forEach(function (btn) {
      btn.addEventListener("mousedown", function (e) { e.preventDefault(); });
      btn.addEventListener("click", function () {
        if (!pendingSel) return;
        var qKind = btn.getAttribute("data-q");
        popEl.classList.remove("on");
        if (qKind === "hl" || qKind === "nt") {
          var r = pendingSel.range;
          try { window.getSelection().removeAllRanges(); } catch (e) {}
          if (qKind === "hl") NOTES.paint(r, pendingSel.sel);
          else NOTES.newNote(r, pendingSel.sel);
          return;
        }
        var msg = qKind === "trap"
          ? "這段「" + shortSel(pendingSel.sel) + "」在段考最常錯的陷阱是什麼？"
          : hasFormula(pendingSel.sel)
          ? "請解釋一下這段，為什麼可以這樣推：「" + shortSel(pendingSel.sel) + "」"
          : "請解釋一下：「" + shortSel(pendingSel.sel) + "」";
        var ctxSel = Object.assign({}, pendingSel); delete ctxSel.range;
        openDrawer(ctxSel, msg, { src: "sel", askType: qKind === "trap" ? "trap" : hasFormula(pendingSel.sel) ? "why" : "def" });
      });
    });
  }

  /* ── 雲端（T-261103-09 B 段；第三層問老師本人 T-261127-askl3）── */
  /* 依序載入錯題本的雲端檔；第一個（wrongbook-config.js）載不到＝不在錯題本網站，就停在本地模式、什麼都不做 */
  /* wb-store.js 要在 wb-cloud.js 前面：收進錯題本走 WB.add，登入時 wb-cloud 才會把新題推上雲端 */
  /* wb-src：網址帶 ?from=（首頁新上架 home_new、錯題本提醒 nudge_new、社群貼文…）在講義頁也記得到到訪；要在 wb-cloud 前面，登入時才帶得到來源（11-28 推廣部查到講義頁記不到） */
  var CLOUD_FILES = ["wrongbook-config.js", "firebase-config.js", "wb-store.js", "wb-learn.js", "wb-src.js", "wb-cloud.js", "wb-ai.js"];   /* wb-learn：講義紀錄上雲端（第一期 B 組） */
  function loadCloud() {
    t3Watch();   /* 第三層：登入後讀自己問過老師的（T-261127-askl3） */
    if (window.WBAI || !ASSET_BASE || location.protocol === "file:") return;
    var i = 0;
    (function next() {
      if (i >= CLOUD_FILES.length) return;
      var sc = document.createElement("script");
      sc.src = ASSET_BASE + CLOUD_FILES[i++] + (HV ? "?v=" + HV : "");
      sc.onload = function () { if (CLOUD_FILES[i - 1] === "wb-store.js") migrateOldWb(); next(); };
      sc.onerror = function () { sc.remove(); };
      document.head.appendChild(sc);
    })();
  }
  function cloudLoaded() { return !!(window.WBAI && WBAI.explain && WBAI.enabled && WBAI.enabled() && window.WBCloud && WBCloud.user); }
  function cloudUser() { return cloudLoaded() ? WBCloud.user() : null; }
  /* 雲端教練開了沒：錯題本 wrongbook-config.js 的 WB_EXPLAIN（Worker 部署 /explain 後改 true）；?cloud=mock 一律當開了 */
  function explainReady() { return cloudLoaded() && (window.WB_EXPLAIN === true || !!(WBAI.mock && WBAI.mock())); }
  function cloudReady() { return explainReady() && !!cloudUser(); }

  /* ── 額度（還沒懂流程 §四）：開抽屜且登入時問一次 WBAI.me()；雲端回答（沒命中快取）後自己減 1 ── */
  var quota = null, quotaAt = 0;   /* { day 今天剩, month 本月剩, ask 問老師剩, askLimit }；quotaAt＝上次問的時間（2 分鐘內不重問） */
  function fetchQuota() {
    if (!cloudUser() || !WBAI.me) return;
    WBAI.me({ ch: CH_ID }).then(function (r) {
      var e = (r && r.quota && r.quota.explain) || {}, a = (r && r.quota && r.quota.ask) || {};
      var month = Math.max(0, (e.limit || 0) - (e.used || 0));
      quota = {
        month: month,
        day: e.dailyLimit ? Math.max(0, e.dailyLimit - (e.dailyUsed || 0)) : month,
        ask: Math.max(0, (a.limit || 0) - (a.used || 0)), askLimit: a.limit || 0
      };
      /* 第三層：買了這一章 → 這章問老師本人 5 題（先用，不過期）；askDay＝全站今天收了幾題（滿了明天再送） */
      var ca = r && r.chapters && r.chapters[CH_ID] && r.chapters[CH_ID].ask;
      if (ca) { quota.askCh = Math.max(0, (ca.limit || 0) - (ca.used || 0)); quota.askChLimit = ca.limit || 0; }
      var ad = r && r.askDay;
      quota.dayFull = !!(ad && ad.cap && ad.used >= ad.cap); quota.dayCap = ad && ad.cap || 0;
      showRound(); refreshRescue();
    }).catch(function () {});
  }
  function quotaLeft() { return quota ? Math.min(quota.day, quota.month) : null; }
  /* 次數用完的說法（購買頁文字 J2 第 11 條，老師 11-19 定稿）：本月用完優先，否則是今天用完；short＝按鈕底下的小字 */
  function quotaOutMsg(short) {
    if (quota && quota.month === 0) return short ? "這個月能問雲端的次數用完了，下個月 1 日恢復" : "這個月能問雲端牛夫子的次數用完了，下個月 1 日恢復；講義上的說明和常見追問照樣可以用。";
    return short ? "今天能問雲端的次數用完了，明天再來" : "今天能問雲端牛夫子的次數用完了，明天再來；講義上的說明和常見追問照樣可以用。";
  }
  function spendOne(res) {
    if (!quota || !res || res.cached) return;
    quota.day = Math.max(0, quota.day - 1); quota.month = Math.max(0, quota.month - 1);
    if (res.quota && res.quota.limit) quota.month = Math.max(0, res.quota.limit - (res.quota.used || 0));
  }
  /* 會扣次數的按鈕底下那行小字；preset＝預設問題（快取鍵固定，同學問過的免扣） */
  /* 剩幾次的說法（產品部 11-19 線上實測回報）：本月用完時不能寫「今天還可問 0 次」 */
  function quotaLeftTxt() {
    var y = quotaLeft();
    if (y == null) return "";
    return quota.month === 0 ? "這個月的次數用完了" : "今天還可問 " + y + " 次";
  }
  function quotaNote(preset) {
    var t = quotaLeftTxt();
    return "用 1 次雲端額度" + (t ? "（" + t + "）" : "") + (preset ? "・同學問過的免扣" : "");
  }

  /* 範例、類題、進階題才有「看這題完整詳解」；詳解本自己不顯示 */
  function solHref(anchorId) {
    if (/solutions\.html/.test(location.pathname)) return "";
    var id = String(anchorId || ""), m;
    if (/^(ex|sim)\d+-n?\d+$/.test(id)) return "solutions.html#s-" + id;
    if ((m = id.match(/^q-([A-Za-z0-9-]+)$/))) return "solutions.html#s-" + m[1];
    return "";
  }

  /* 還沒懂（§五）：這一段最新那筆 explain 紀錄標 unsolved；標 true 時匿名送 kb_miss（同一段同一題型一頁只送一次） */
  var kbMissSent = {};
  function markUnsolved(ctxObj, askType, v) {
    if (!ctxObj) return;
    var list = readExplainLogs(), hit = false;
    for (var i = 0; i < list.length && i < 30; i++) {
      if (list[i].anchorId === ctxObj.anchorId && list[i].ch === CH_ID) { list[i].unsolved = !!v; list[i].u = Date.now(); hit = true; break; }
    }
    if (hit) { try { localStorage.setItem(EXPLAIN_KEY, JSON.stringify(list)); } catch (e) {} if (window.WBLearn) WBLearn.changed(); }
    if (v) {
      var k = ctxObj.anchorId + "|" + (askType || "");
      if (!kbMissSent[k] && window.WBAI && WBAI.stat) {
        kbMissSent[k] = 1;
        WBAI.stat({ kind: "kb_miss", ch: CH_ID, anchor: ctxObj.anchorId || "", askType: askType || "" }).catch(function () {});
      }
    }
  }
  /* 同學常問收集池（2026-11-25，待辦二-9）：學生自己打字問的問題，匿名送一筆（同一頁同一句只送一次）；
   * miss＝講義內建教練答不出來。只帶章、頁、段落、節、問句，不帶是誰。 */
  var faqSent = {};
  function faqAsk(ctxObj, q, miss) {
    if (!ctxObj || !ctxObj.anchorId || !window.WBAI || !WBAI.stat) return;
    var k = ctxObj.anchorId + "|" + fqClean(q);
    if (faqSent[k]) return;
    faqSent[k] = 1;
    WBAI.stat({ kind: "faq_ask", ch: CH_ID, page: PG_PAGE, anchor: ctxObj.anchorId, sec: ctxObj.sec || "", q: q, miss: !!miss }).catch(function () {});
  }
  /* 講義頁上的「同學常問」膠囊：這一段有老師審過、寫進講義的同學常問，就在這段的按鈕列加一顆；
   * 點了等於按這段的第一顆說明按鈕，抽屜裡「同學常問」的追問排在最前面。只顯示寫進講義的固定問答，不顯示學生原文。 */
  function faqCountFor(anchorId, box) {
    var n = 0, seen = {}, ctx = null, fpv = null;
    if (!PG || !PG.items || !anchorId) return 0;
    ["explain", "step", "trap"].forEach(function (act) {
      var it = PG.items[PG_PAGE + ":" + anchorId + ":" + act];
      if (!it || !it.fq) return;
      /* 和 pgOk 同一個判斷，只是一段的指紋／文字最多各算一次（分段排公式每批都會叫，T-261208-pdA-lazy2） */
      if (box) {
        if (it.fp) { if (fpv === null) fpv = pgFp(pgBox(anchorId)); if (it.fp !== fpv) return; }
        else { if (ctx === null) ctx = extractBlockContext(box); if (it.hv !== pgHash(ctx)) return; }
      }   /* 講義這段改過文字：舊的同學常問不算（Gemini R-1127-02 建議 2） */
      Object.keys(it.fq).forEach(function (q) { var fo = it.fq[q], qc = fqClean(q); if (fo && (fo.hot || fo.faq) && !seen[qc]) { seen[qc] = 1; n++; } });
    });
    return n;
  }
  /* scope：只看這幾段裡的錨點（分段排公式每排好一批就補掛那一批）；不給＝整頁。
   * 公式還沒排的段先跳過：那時文字是公式原碼，指紋對不上，等那段排好再掛 */
  function faqChips(scope) {
    var boxes = [];
    if (scope) scope.forEach(function (seg) { if (seg.matches && seg.matches("[data-anchor]")) boxes.push(seg); if (seg.querySelectorAll) boxes.push.apply(boxes, seg.querySelectorAll("[data-anchor]")); });
    else boxes = Array.prototype.slice.call(document.querySelectorAll("[data-anchor]"));
    boxes.forEach(function (box) {
      if (!lmDone(box)) return;
      var n = faqCountFor(box.getAttribute("data-anchor"), box);
      if (!n) return;
      var bar = Array.prototype.filter.call(box.querySelectorAll(".hc-inline-bar, .hc-block-bar"), function (b) { return b.closest("[data-anchor]") === box; })[0];
      if (bar && bar.querySelector(".hc-chip-faq")) return;
      var go = bar && bar.querySelector('[data-act]:not([data-act="wb"]):not([data-act="work"])');
      if (!go) {
        /* R-1125-01 6-B：沒有按鈕列的段落（不放按鈕的觀念框、練習本產生器卡片 .gcard）：補一列只放「同學常問」，點了照「白話拆解」開抽屜 */
        var nb = document.createElement("div");
        nb.className = "hc-block-bar hc-faq-only";
        nb.innerHTML = '<button type="button" class="hc-chip-btn hc-chip-faq" data-act="explain" title="看同學常問的問題" aria-label="同學常問（' + n + ' 題）"><span class="hc-fq-badge">同學常問</span></button>';
        placeBar(box, nb);
        wireBlockButtons(nb, box, box.getAttribute("data-hc-label") || labelOf(box.querySelector(".callout-title, .ex-head, .sim-tag, .gt, h3, h4, b") || box).slice(0, 40));
        return;
      }
      var b = document.createElement("button");
      b.type = "button";
      b.className = "hc-chip-btn hc-chip-faq";
      b.innerHTML = '<span class="hc-fq-badge">同學常問</span>';
      b.title = "看同學常問的問題";
      b.setAttribute("aria-label", "同學常問（" + n + " 題）");
      b.addEventListener("click", function () { go.click(); });
      bar.insertBefore(b, bar.firstChild);
    });
  }
  /* 送 Worker /explain；快取鍵要的欄位：hv、ch、anchorId、src、askType、stepIdx；第一次上雲端 turns 是空的 */
  function cloudExplain(ctxObj, msg, how) {
    var body = {
      hv: HV, ch: CH_ID, src: how.src, askType: how.askType || "",
      anchorId: ctxObj.anchorId, sec: ctxObj.sec, secTitle: ctxObj.secTitle, kp: DEFAULT_KP,
      sel: ctxObj.sel || "", ctx: ctxObj.ctx || "", msg: msg,
      /* 11-04：內建答案已經講過的內容；學生框選時要求只回答框到的部分（Worker 提示詞由產品部接） */
      kbShown: (activeFirst && activeFirst.kbShown) || "", focusSel: !!(ctxObj.sel && !ctxObj.selIsLabel),
      turns: activeCloudTurns.slice(),
      chSummary: CH_SUMMARY,
      nodes: TOOLS.map(function (t) { return { id: t.id, n: t.n }; }),
      practices: TOOLS.map(function (t) { return { id: t.prac, n: t.pracName }; }),
      level: CH_LEVEL, grade: CH_GRADE
    };
    if (how.src === "step") body.stepIdx = how.stepIdx;
    return WBAI.explain(body);
  }
  function showLoginHint(bodyEl) {
    var d = document.createElement("div");
    d.className = "hc-msg coach";
    d.innerHTML = '<div class="hc-msg-label"><span class="hc-tag">牛夫子</span></div>' +
      '<p><b>請牛夫子換個講法要先登入錯題本帳號。</b>登入後，雲端的牛夫子會換個方式再講一次（免費帳號每月 20 次、每天 6 次）。講義上的說明和按鈕不用登入也都能用。</p>' +
      '<p><a href="' + esc(loginHref()) + '">去登入錯題本</a>，登入後會自動回到這一頁。</p>';
    bodyEl.appendChild(d);
    bodyEl.scrollTop = bodyEl.scrollHeight;
  }

  /* how＝這一輪怎麼來的：{ src: btn|deep|step|fq|sel|free, askType, stepIdx }（見檔頭「省成本規則」） */
  function openDrawer(ctxObj, initialMsg, how) {
    buildFloatingUI();
    if (!hcCoachPv) { hcCoachPv = true; hcPv("coach"); }
    activeCtx = ctxObj;
    activeTurns = [];
    activeCloudTurns = [];
    activeRound = 0;
    tier2Busy = false; tier2Trap = false;
    showRound();
    if (cloudUser() && (!quota || Date.now() - quotaAt > 120000)) { quotaAt = Date.now(); fetchQuota(); }
    activeFirst = { msg: initialMsg || "", how: how || { src: "btn", askType: "def" }, kbShown: "" };
    activePg = "";
    refreshRescue();

    var tmeta = TOOL_MAP[ctxObj.tool] || TOOLS[0];
    var tagsEl = drawerEl.querySelector("#hc-dr-tags");
    tagsEl.innerHTML =
      '<span class="hc-tag-pill"><span class="hc-tag">位置</span><span>' + esc(ctxObj.secTitle || CH_TOPIC) + '</span></span>' +
      '<span class="hc-tag-pill"><span class="hc-tag">工具</span><span>' + esc(tmeta.n) + '</span></span>';
    renderKatex(tagsEl.firstChild);   /* 位置欄的標題可能帶 $TeX$ */

    var quoteEl = drawerEl.querySelector("#hc-dr-quote");
    quoteEl.textContent = sliceTex(ctxObj.sel || ctxObj.ctx || "", 240);
    renderKatex(quoteEl);
    fillOrig(ctxObj);

    var linksEl = drawerEl.querySelector("#hc-dr-links");
    linksEl.innerHTML =
      '<a class="go-prac" href="practice.html#c-' + encodeURIComponent(ctxObj.prac || tmeta.prac) + '">懂了，去練這型' + ICONS.arrow + '</a>' +
      '<a class="go-map" href="' + mapLinkOf(tmeta) + '">工具地圖</a>' +
      frameLinkHtml("") +
      '<button type="button" class="go-wb" id="hc-dr-savewb">收進錯題本</button>';

    linksEl.querySelector("#hc-dr-savewb").onclick = function () {
      var lastCoach = activeTurns.filter(function (t) { return t.role === "coach"; }).pop();
      var saved = saveCtx(ctxObj, { ans: "（觀念重點卡）", kp: kpFor(ctxObj.tool, ctxObj.sec), key: tmeta.n }, lastCoach ? lastCoach.text : "");
      flashBtn(this, wbSavedLabel(saved, "已收進錯題本"), 0);
    };

    drawerEl.querySelector("#hc-dr-body").innerHTML = "";
    drawerEl.classList.add("open");
    backdropEl.classList.add("on");

    if (initialMsg) sendTurn(initialMsg, activeFirst.how);
  }

  /* 抽屜標題（還沒懂流程 §四）：本地階段「內建講解・不扣次數」；問過雲端才顯示「雲端第 n／5 輪・今天還可問 y 次」，本月剩不到 5 次加註 */
  function showRound() {
    var el = drawerEl && drawerEl.querySelector("#hc-dr-round");
    if (!el) return;
    el.hidden = false;
    if (activeRound < 1) { el.textContent = "內建講解・不扣次數"; return; }
    var t = quotaLeftTxt();
    el.textContent = "雲端第 " + activeRound + "／5 輪" + (t ? "・" + t : "") +
      (quota && quota.month > 0 && quota.month < 5 ? "（本月剩 " + quota.month + " 次）" : "");
  }

  /* 手機開側欄時，側欄蓋住題目：最上面摺疊「看原題與圖」（12-02 R-1202-03 B）。
   * 從目前這題複製題目與圖（不含答案、詳解、按鈕），id／data-anchor 一律拿掉，原頁不動、說明指紋不受影響；只有題目卡才出現，CSS 只在窄螢幕顯示 */
  var ORIG_Q = ".ex, .sim, .q, .sol, div.fx, .gcard, li.qi, [data-hc-prac]";
  function origCloneOf(box) {
    if (!box || !box.closest) return null;
    var card = box.matches(ORIG_Q) ? box : box.closest(ORIG_Q);
    if (!card || card.closest("#hc-drawer")) return null;
    var head = card.querySelector(":scope > .ex-head, :scope > .sim-head"), body = card.querySelector(":scope > .ex-body");
    var c;
    if (body) {
      c = document.createElement("div");
      if (head) c.appendChild(mpUndo(head.cloneNode(true)));
      c.appendChild(mpUndo(body.cloneNode(true)));
    } else {
      c = mpUndo(card.cloneNode(true));
      var fq = c.querySelector(":scope > .fxq");
      if (fq) { var h2 = c.querySelector(":scope > .fxh"); c = document.createElement("div"); if (h2) c.appendChild(h2); c.appendChild(fq); }
    }
    c.querySelectorAll(".hc-block-bar, .hc-inline-bar, .hc-workpad, .hc-do-row, .hc-fz-btn, .ans-btn, .ans-box, .solink, .pro-hint-row, .pro-hint, .ex-key, " +
      ".fullsol, .stepbox, .sol-fig, .sim, .ex-use, .eff, .eff-inline, .fast-badge, .proof-slot, .gbtn, .gh, .ga, .gs, .gc, .fxa, .fxs, .simbox, .simbtn, button, input, textarea, script")
      .forEach(function (n) { n.remove(); });
    [c].concat(Array.prototype.slice.call(c.querySelectorAll("*"))).forEach(function (n) {
      ["id", "data-anchor", "data-hc-prac", "data-key", "data-gen", "tabindex"].forEach(function (a) { if (n.removeAttribute) n.removeAttribute(a); });
      if (n.classList) n.classList.remove("hc-fz", "hc-fz-small");
    });
    return (c.textContent || "").trim() || c.querySelector("svg, img") ? c : null;
  }
  function fillOrig(ctxObj) {
    var d = drawerEl && drawerEl.querySelector("#hc-dr-orig");
    if (!d) return;
    var bodyEl = d.querySelector(".hc-dr-orig-body");
    bodyEl.innerHTML = "";
    d.open = false;
    var c = origCloneOf(pgBox(ctxObj && ctxObj.anchorId) || (ctxObj && ctxObj.anchorId && document.getElementById(ctxObj.anchorId)));
    d.hidden = !c;
    if (c) bodyEl.appendChild(c);
  }

  function closeDrawer() {
    if (drawerEl) drawerEl.classList.remove("open");
    if (backdropEl) backdropEl.classList.remove("on");
  }

  /* ── 救援區（還沒懂流程 §二）：每個回答底下都有，取代原本的「深入問牛夫子」 ── */
  function altState() {
    if (!cloudLoaded()) return { off: true, note: "到錯題本網站登入後可用" };
    if (!explainReady()) return { off: true, note: "雲端教練即將開放" };
    if (!cloudUser()) return { off: false, login: true, note: "登入錯題本帳號後可用" };
    if (activeRound >= 5) return { off: true, note: "這段今天問雲端 5 輪了，明天再問就重新算；先去練一題" };   /* 12-07 老師：補「明天可以再問」，說法同 Worker 429 */
    if (quotaLeft() === 0) return { off: true, note: quotaOutMsg(true) };
    return { off: false, note: quotaNote(true) };
  }
  function askNote() {
    return "存進錯題本、標成「要問老師」，可以一起印出來帶去課堂問";
  }
  /* 第 2 層（問雲端）移到抽屜底部固定列 #hc-tier2；回答底下留第 3 層（問老師本人）、收進錯題本和詳解 */
  var tier2Busy = false, tier2Trap = false;
  /* ── 第三層：問老師本人（老師 2026-11-27 裁定，T-261127-askl3）──
   * 三層：① 講義寫好的回答 ② 雲端牛夫子 AI 教練 ③ 老師本人。問過雲端（或雲端次數用完、雲端說這段不給 AI 說明）才開放第三層。
   * 學生要寫「我哪裡不懂」才能送；送出＝Worker /ask 扣「問老師」額度（同一題只扣一次）→ 寫 Firestore wb_asks/{uid}_{tid}（from: handout）。
   * 老師在站長頁「學生問我」回覆；學生回到講義，那一段下面會出現「老師回覆了」。誰能用、每人幾題等老師定（現在照 Worker 方案表的 ask 額度）。 */
  var T3_MIN = 6, t3Asks = null, t3Busy = false;
  function t3Tid(ctxObj) {
    var a = String((ctxObj && ctxObj.anchorId) || "").replace(/[^A-Za-z0-9-]/g, "-").slice(0, 36);
    return a && CH_ID ? ("h_" + CH_ID + "__" + PG_PAGE + "__" + a).slice(0, 64) : "";
  }
  function t3Mine(tid) { return (t3Asks || []).filter(function (a) { return a && a.tid === tid; })[0] || null; }
  function t3CloudDone() { return activeCloudTurns.length > 0 || quotaLeft() === 0; }
  function t3State() {
    var tid = t3Tid(activeCtx), mine = tid && t3Mine(tid);
    if (!tid) return { off: true, note: "這一段沒辦法送給老師（找不到是哪一段）" };
    if (mine) return { done: mine };
    if (!t3CloudDone()) return { off: true, wait: true, note: "先按最下面的「問雲端牛夫子」；問過雲端還是不懂，這裡就能寫下問題、送給老師本人。" };
    if (!cloudLoaded()) return { off: true, note: "要在錯題本網站上看講義，才能送給老師。" };
    if (!cloudUser()) return { login: true, note: "先登入，才能送給老師（老師要知道回給誰）。" };
    if (quota && quota.dayFull) return { off: true, note: "今天老師收的「問老師本人」已經滿了" + (quota.dayCap ? "（全站每天 " + quota.dayCap + " 題）" : "") + "，明天再來送；你的題數不會扣。可以先收進錯題本，或再問一次雲端牛夫子。" };
    if (quota && quota.askCh > 0) return { off: false, note: "會用 1 題這一章的「問老師本人」（這一章還剩 " + quota.askCh + "／" + quota.askChLimit + " 題，不過期）；同一段只能送一次。" };
    if (quota && quota.askChLimit && quota.ask <= 0) return { off: true, note: "這一章的 " + quota.askChLimit + " 題「問老師本人」用完了。可以先收進錯題本、帶去課堂問，或再問一次雲端牛夫子。" };
    if (quota && !quota.askLimit) return { off: true, plan: true, note: "你的方案還沒有「問老師本人」（買這一章的講義就有 5 題）。可以先收進錯題本、帶去課堂問，或看看方案頁。" };
    if (quota && quota.ask <= 0) return { off: true, note: "這期的「問老師本人」題數用完了。可以先收進錯題本、帶去課堂問。" };
    return { off: false, note: quota ? "會用 1 題「問老師本人」（剩 " + quota.ask + " 題）；同一段只能送一次。" : "同一段只能送一次。" };
  }
  function t3DoneHtml(a) {
    if (a.status === "answered") return '<div class="hc-t3-done ok">' + ICONS.check + '老師回覆了' + (a.repliedAt ? "（" + esc(t3Date(a.repliedAt)) + "）" : "") + '<div class="hc-t3-reply">' + formatExplainHtml(a.reply || "") + "</div></div>";
    return '<div class="hc-t3-done">' + ICONS.check + '已送給老師' + (a.createdAt ? "（" + esc(t3Date(a.createdAt)) + "）" : "") + '，等老師回覆。老師回了，這一段下面會出現回覆；有開每日提醒的會收到通知。</div>';
  }
  function t3Date(ms) { var d = new Date(ms); return (d.getMonth() + 1) + "/" + d.getDate() + " " + ("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2); }
  function t3ItemHtml() {
    return '<div class="hc-rescue-item hc-t3">' +
      '<button type="button" class="hc-deep-btn hc-t3-btn">' + ICONS.send + '還是不懂？問老師本人</button>' +
      '<span class="hc-deep-note hc-t3-note"></span>' +
      '<form class="hc-t3-form" hidden>' +
        '<label class="hc-t3-lab">我哪裡不懂（必填）</label>' +
        '<textarea class="hc-t3-text" rows="3" maxlength="1000" placeholder="例如：我知道要用分點公式，可是不懂為什麼 OA 前面配的是 n，不是 m"></textarea>' +
        '<div class="hc-t3-what">會一起送給老師：這一段講義、你和牛夫子的對話（講義寫好的回答＋雲端 AI 教練）、你寫的問題。</div>' +
        '<div class="hc-t3-row"><button type="submit" class="hc-t3-send">送給老師</button><button type="button" class="hc-t3-cancel">先不要</button><span class="hc-t3-msg"></span></div>' +
      "</form></div>";
  }
  function t3Refresh(root) {
    var st = t3State();
    (root || drawerEl || document).querySelectorAll(".hc-t3").forEach(function (box) {
      var b = box.querySelector(".hc-t3-btn"), n = box.querySelector(".hc-t3-note"), f = box.querySelector(".hc-t3-form");
      if (st.done) { box.innerHTML = t3DoneHtml(st.done); renderKatex(box); return; }
      if (!b) return;
      b.disabled = !!(st.off && !st.plan) || t3Busy; b.classList.toggle("wait", !!st.wait);
      if (n && !(f && !f.hidden)) n.innerHTML = esc(st.note) + (st.plan ? ' <a href="' + WB_HREF.replace(/wrongbook\.html.*$/, "") + 'pricing.html" target="_blank" rel="noopener">看方案</a>' : "");
    });
  }
  function t3Bind(bubble) {
    var box = bubble && bubble.querySelector(".hc-t3"); if (!box) return;
    box.addEventListener("click", function (ev) {
      var st = t3State(), f = box.querySelector(".hc-t3-form");
      if (ev.target.closest(".hc-t3-btn")) {
        if (st.login) { showLoginHint(bodyOf(box)); return; }
        if (st.off || st.done) return;
        f.hidden = false; box.querySelector(".hc-t3-btn").hidden = true; box.querySelector(".hc-t3-note").textContent = st.note;
        var ta = f.querySelector(".hc-t3-text"); try { ta.focus(); } catch (e) {}
      } else if (ev.target.closest(".hc-t3-cancel")) {
        f.hidden = true; box.querySelector(".hc-t3-btn").hidden = false; t3Refresh(box.parentNode);
      }
    });
    box.addEventListener("input", function (ev) { if (ev.target.closest(".hc-t3-text")) { var m = box.querySelector(".hc-t3-msg"); if (m) m.textContent = ""; } });
    box.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var ta = box.querySelector(".hc-t3-text"), msg = box.querySelector(".hc-t3-msg"), text = String(ta.value || "").trim();
      if (text.length < T3_MIN) { msg.textContent = "請多寫一點你卡在哪（至少 " + T3_MIN + " 個字），老師才知道要從哪裡講。"; ta.focus(); return; }
      var st = t3State(); if (st.off || st.done || st.login) { msg.textContent = st.note || ""; return; }
      t3Send(text, box, msg);
    });
  }
  function bodyOf(el) { return (drawerEl && drawerEl.querySelector(".hc-body")) || el.parentNode; }
  function t3Send(text, box, msg) {
    var ctxObj = activeCtx, tid = t3Tid(ctxObj), C = window.WBCloud;
    if (!C || !C.askCreate || !WBAI.ask) { msg.textContent = "這個網站版本不能送給老師。"; return; }
    var turns = activeTurns.slice(-20).map(function (x) {
      return x.role === "student" ? { role: "student", text: String(x.text || "").slice(0, 2000) }
        : { role: "coach", mode: x.src === "cloud" ? "cloud" : "kb", diagnosis: "", hint: "", full: String(x.text || "").slice(0, 3000) };
    });
    var d = { tid: tid, from: "handout", ch: CH_ID, page: PG_PAGE, anchor: String(ctxObj.anchorId || "").slice(0, 80),
      src: plainTex(CH_TITLE + "・" + (ctxObj.secTitle || "")).slice(0, 200), q: String(ctxObj.sel || ctxObj.ctx || "").slice(0, 6000),
      fig: "", ans: "（見講義）", sol: "", kp: DEFAULT_KP || "", kpName: plainTex(CH_TITLE + (ctxObj.secTitle ? "・" + ctxObj.secTitle : "")).slice(0, 80),
      grade: +CH_GRADE || 0, level: CH_LEVEL || "hs", note: text.slice(0, 1000), turns: turns };
    t3Busy = true; msg.textContent = "送給老師中…"; box.querySelector(".hc-t3-send").disabled = true;
    WBAI.ask(tid).then(function (r) {
      if (quota && r && r.quota && !r.already) {
        var left = Math.max(0, (r.quota.limit || 0) - (r.quota.used || 0));
        if (r.quota.ch) { quota.askCh = left; quota.askChLimit = r.quota.limit || quota.askChLimit; } else quota.ask = left;
      }
      return C.askCreate(d);
    }).then(function (id) {
      t3Busy = false;
      (t3Asks = t3Asks || []).push(Object.assign({}, d, { id: id, status: "open", createdAt: Date.now() }));
      t3Refresh(); t3Inline();
    }).catch(function (e) {
      t3Busy = false; box.querySelector(".hc-t3-send").disabled = false;
      if (quota && e && e.quota && e.quota.dayFull) { quota.dayFull = true; quota.dayCap = e.quota.dayCap || quota.dayCap; }
      else if (quota && e && e.quota && e.quota.chLimit) { quota.askCh = 0; quota.askChLimit = e.quota.chLimit; }
      msg.textContent = "沒送出：" + ((C.friendly && !e.status) ? C.friendly(e) : (e && e.message) || e);
    });
  }
  /* 講義上每一段自己問過老師的：那一段下面放狀態（等回覆／老師回覆了）。登入後讀一次 wb_asks（只讀自己的） */
  function t3Load() {
    var C = window.WBCloud; if (!C || !C.myAsks || !cloudUser()) return;
    C.myAsks().then(function (list) {
      t3Asks = (list || []).filter(function (a) { return a && a.from === "handout" && a.ch === CH_ID; });
      t3Inline(); t3Refresh();
    }).catch(function () {});
  }
  function t3Inline() {
    (t3Asks || []).forEach(function (a) {
      if (a.page !== PG_PAGE || !a.anchor) return;
      var el = document.getElementById(a.anchor); if (!el) return;
      var box = document.querySelector('.hc-tans[data-tid="' + a.tid + '"]');
      if (!box) { box = document.createElement("div"); box.className = "hc-tans"; box.setAttribute("data-tid", a.tid); el.insertAdjacentElement("afterend", box); }
      var html = '<div class="hc-tans-h">' + (a.status === "answered" ? "老師回覆了你在這一段問的問題" : "你問了老師這一段，等老師回覆中") + "</div>" +
        '<div class="hc-tans-q">你問：' + esc(a.note || "") + "</div>" +
        (a.status === "answered" ? '<div class="hc-tans-r">' + formatExplainHtml(a.reply || "") + "</div>" : "");
      if (box.getAttribute("data-st") !== a.status + ":" + (a.reply || "").length) { box.innerHTML = html; box.setAttribute("data-st", a.status + ":" + (a.reply || "").length); box.classList.toggle("ok", a.status === "answered"); renderKatex(box); }
    });
  }
  function t3Watch() {
    var n = 0, iv = setInterval(function () {
      var C = window.WBCloud;
      if (C && C.onAuth && C.ready) { clearInterval(iv); C.ready.then(function () { C.onAuth(function (u) { if (u) t3Load(); else { t3Asks = null; } }); }); }
      else if (++n > 60) clearInterval(iv);
    }, 500);
  }
  function rescueHtml(sol) {
    return '<div class="hc-rescue">' +
        '<div class="hc-rescue-lead">還沒懂也沒關係，牛夫子有三層：<b>① 講義寫好的回答</b>（上面這種）→ <b>② 雲端牛夫子 AI 教練</b>（按最下面「問雲端牛夫子」，針對你的問題再講）→ <b>③ 老師本人</b>（問過雲端還是不懂，寫下你卡在哪，送給老師親自回覆）。</div>' +
        t3ItemHtml() +
        '<div class="hc-rescue-item"><button type="button" class="hc-deep-btn hc-askt-btn">收進錯題本，自己複習或帶去課堂問</button>' +
          '<span class="hc-deep-note hc-askt-note">' + esc(askNote()) + '</span></div>' +
        (sol ? '<div class="hc-rescue-item"><a class="hc-deep-btn hc-sol-link" href="' + esc(sol) + '">看這題完整詳解</a><span class="hc-deep-note">不扣次數</span></div>' : '') +
      '</div>';
  }
  /* 額度晚一點才回來、或用掉一次之後：把抽屜裡每一排救援區的狀態重畫 */
  function refreshRescue() {
    if (!drawerEl) return;
    var st = altState();
    drawerEl.querySelectorAll(".hc-rescue").forEach(function (r) {
      var b = r.querySelector(".hc-alt-btn"), n = r.querySelector(".hc-alt-note"), an = r.querySelector(".hc-askt-note");
      if (b && !b.classList.contains("used")) b.disabled = !!st.off;
      if (n && !(b && b.classList.contains("used"))) n.textContent = st.note;
      if (an && !r.classList.contains("saved")) an.textContent = askNote();
    });
    t3Refresh();
    var fn = drawerEl.querySelector("#hc-ask-note");
    if (fn) fn.textContent = cloudReady() ? "自己打字的問題" + quotaNote(false).replace(/^用/, "會用") : "";
    /* 第 2 層固定列：次數直接寫在按鈕上；常錯陷阱只拿到整節的、或框的是算式時換問法 */
    var t2 = drawerEl.querySelector("#hc-tier2");
    if (t2) {
      var y = quotaLeft(), b2 = t2.querySelector("#hc-tier2-btn");
      t2.hidden = !activeCtx;
      t2.querySelector(".hc-tier2-txt").textContent = (tier2Trap ? "想問這一步哪裡容易算錯？問雲端牛夫子" : "還是不懂，問雲端牛夫子") +
        (y != null && !st.off ? "（今天還剩 " + y + " 次）" : "");
      b2.disabled = !!st.off || tier2Busy;
      t2.querySelector("#hc-tier2-note").textContent = st.off || st.login ? st.note : (y == null ? quotaNote(true) : "同學問過的免扣");
    }
  }
  function openRescue(bubble) {
    var t2 = drawerEl && drawerEl.querySelector("#hc-tier2");
    if (t2) { t2.classList.remove("pulse"); void t2.offsetWidth; t2.classList.add("pulse"); }
    var r = bubble && bubble.querySelector(".hc-rescue");
    if (!r) return;
    r.classList.add("open");
    var body = drawerEl.querySelector("#hc-dr-body");
    if (body && r.scrollIntoView) setTimeout(function () { r.scrollIntoView({ block: "nearest" }); }, 30);
  }

  /* 自己打字：只有符號，或 3 個字以下的泛問（不懂、為什麼、？？），前端先擋，不送雲端 */
  function tooVague(q) {
    var core = String(q || "").replace(/[\s\p{P}\p{S}]/gu, "");
    return core.length <= 3;
  }

  /* 成長型講義（2026-11-15）：學生常問問題轉成免額度「同學常問」追問膠囊，排在最前並標示醒目徽章 */
  function pgHotMapFor(ctxObj) {
    var map = {};
    if (!PG || !PG.items) return map;
    var keys = activePg ? [activePg] : [];
    if (ctxObj && ctxObj.anchorId) {
      ["explain", "step", "trap"].forEach(function (act) {
        var k = PG_PAGE + ":" + ctxObj.anchorId + ":" + act;
        if (keys.indexOf(k) < 0) keys.push(k);
      });
    }
    keys.forEach(function (k) {
      var it = PG.items[k];
      if (!it) return;
      if (k !== activePg && !pgOk(it, ctxObj && ctxObj.anchorId, ctxObj && ctxObj.ctx)) return;   /* 講義這段改過文字：不用舊版的同學常問（Gemini R-1127-02 建議 2） */
      (it.hotFollowups || []).forEach(function (q) { if (q) map[fqClean(q)] = { q: fqClean(q), hot: true }; });
      if (it.fq) {
        Object.keys(it.fq).forEach(function (q) {
          var fo = it.fq[q];
          if (fo && (fo.hot || fo.faq)) map[fqClean(q)] = { q: fqClean(q), hot: true, count: fo.count || 0 };
        });
      }
    });
    return map;
  }

  /* 這顆追問講義裡沒有現成答案、要問雲端嗎（12-02 R-1202-02 #8：點下去才知道會扣次數或要登入） */
  function fqNeedsCloud(ctxObj, q) {
    if (!ctxObj) return false;
    try { if (pregenFor(ctxObj, { src: "fq" }, q)) return false; return !!buildLocalResponse(ctxObj, q, { src: "fq" }).honest; } catch (e) { return false; }
  }
  function renderFollowupBtns(rawList, ctxObj, skipQ) {
    var hotMap = pgHotMapFor(ctxObj);
    var seen = {}, items = [];
    if (skipQ) seen[fqClean(skipQ)] = 1;   /* 剛問過的那一句不再列一次 */
    Object.keys(hotMap).forEach(function (qc) {
      if (!qc || seen[qc]) return;
      seen[qc] = 1;
      items.push({ q: qc, hot: true });
    });
    (rawList || []).forEach(function (f) {
      var raw = fqText(f), qc = fqClean(raw);
      if (!qc) return;
      var hot = !!(typeof f === "object" && f && (f.hot || f.faq)) || /^\u{1F525}/u.test(raw) || !!hotMap[qc];
      if (seen[qc]) {
        if (hot) items.forEach(function (it) { if (it.q === qc) it.hot = true; });
        return;
      }
      seen[qc] = 1;
      items.push({ q: qc, hot: hot });
    });
    items.sort(function (a, b) { return (b.hot ? 1 : 0) - (a.hot ? 1 : 0); });
    var cloudOn = cloudReady(), cloudTag = cloudOn ? "用 1 次雲端" : explainReady() ? "登入後可問" : "";
    return items.map(function (it) {
      var nc = cloudTag && fqNeedsCloud(ctxObj, it.q);
      return '<button type="button" class="hc-followup-btn' + (it.hot ? ' hc-fq-hot' : '') + '" data-q="' + esc(it.q) + '">' +
        ICONS.arrow +
        (it.hot ? '<span class="hc-fq-badge">同學常問</span>' : '') +
        '<span>' + esc(it.q) + '</span>' +
        (nc ? '<span class="hc-fq-cloud">' + cloudTag + '</span>' : '') + '</button>';
    }).join("");
  }

  function vagueHint(q) {
    if (!activeCtx || !drawerEl) return;
    var bodyEl = drawerEl.querySelector("#hc-dr-body");
    var kb = matchKb(activeCtx.anchorId, activeCtx.sec, (activeCtx.sel || "") + " " + (activeCtx.ctx || ""), "", activeCtx.sel || "");
    var btnsHtml = renderFollowupBtns(kb.followups || [], activeCtx);
    var d = document.createElement("div");
    d.className = "hc-msg coach hc-vague";
    d.innerHTML = '<div class="hc-msg-label"><span class="hc-tag">牛夫子</span><span class="hc-src">還沒送出・不扣次數</span></div>' +
      '<p>「' + esc(String(q).slice(0, 20)) + '」太短了，牛夫子猜不到你卡在哪。多寫幾個字，說說是哪一步、哪個式子看不懂，例如「為什麼 OA 配的係數是 n？」。</p>' +
      (btnsHtml ? '<div class="hc-followups"><div class="hc-followups-label"><span class="hc-tag t-mute">或點常見追問</span></div>' + btnsHtml + '</div>' : '');
    bodyEl.appendChild(d);
    renderKatex(d);
    d.querySelectorAll(".hc-followup-btn").forEach(function (b) {
      b.addEventListener("click", function () { sendTurn((b.getAttribute("data-q") || "").trim(), { src: "fq" }); });
    });
    bodyEl.scrollTop = bodyEl.scrollHeight;
  }

  function lockNoteHtml() {
    var c = (window.WB_CHAPTERS || {})[CH_ID], price = c && !c.soon && c.price;
    var base = String(WB_HREF).replace(/wrongbook\.html.*$/, "");
    var free = FREE_PARTS.length ? "第 " + FREE_PARTS.join("、") + " 節" : "前面的小節";
    var gsat = window.WB_GSAT_MODE === true;  // 學測開關沒開時不出現「大考衝刺」字樣（比照 wb-ent.js）
    // 還沒開賣（soon）＝還在審：不寫會員方案、也不寫免費試看（老師 11-20「就寫最後審核中，敬請期待」）
    if (c && c.soon) return '<div class="hc-lock"><b>這一章最後審核中，敬請期待</b><p><a href="' + esc(loginHref()) + '">去登入</a></p></div>';
    return '<div class="hc-lock"><b>這一段的講義教練講解' + (price ? (gsat ? "要買這一章，或加入進階會員才看得到" : "要買這一章，或加入進階會員才看得到") : (gsat ? "目前只開放給進階會員" : "目前只開放給進階會員")) + "</b>" +
      "<p>" + esc(free) + "的講解可以免費試看。" + (price ? "這一章 NT$" + price + " 一次買斷（完整講義、詳解本、練習本、雲端講義教練整章 200 次）；" + (gsat ? "或加入進階會員，全部講義都能看。" : "或加入進階會員，全部講義都能看。") : (gsat ? "要看完整內容，請加入進階會員。" : "要看完整內容，請加入進階會員。")) +
      "已經買過或是這些方案的會員？按「去登入」，登入後會自動回到這一頁。</p><p>" +
      (price ? '<a href="' + esc(base + "handout-buy.html#" + CH_ID) + '">買這一章 NT$' + price + "</a>" : "") +
      '<a href="' + esc(base + "pricing.html") + '">看方案</a><a href="' + esc(loginHref()) + '">去登入</a></p></div>';
  }
  function showLockNote(studentMsg) {
    var bodyEl = drawerEl.querySelector("#hc-dr-body");
    if (studentMsg) { var sb = document.createElement("div"); sb.className = "hc-msg student"; sb.textContent = studentMsg; bodyEl.appendChild(sb); renderKatex(sb); }
    var d = document.createElement("div");
    d.className = "hc-msg coach hc-locked";
    d.innerHTML = '<div class="hc-msg-label"><span class="hc-tag">牛夫子</span><span class="hc-src">不扣次數</span></div>' + lockNoteHtml();
    bodyEl.appendChild(d);
    bodyEl.scrollTop = bodyEl.scrollHeight;
  }

  function sendTurn(studentMsg, how) {
    if (!activeCtx) return;
    how = how || { src: "free" };
    var bodyEl = drawerEl.querySelector("#hc-dr-body");

    /* 先準備本地回覆（雲端失敗時退回它）。
       雲端規則（還沒懂流程 §一）：段落按鈕、反白框選（btn／sel）第 1 輪一律本地；有內建答案的追問也先給本地；
       換個講法、問這步、沒答案的追問、自己打字，登入而且雲端教練開了才上雲端。5 輪上限只算雲端。 */
    var pgRes = pregenFor(activeCtx, how, studentMsg);   /* 老師審過的事先產生說明：有就直接用（秒開、不扣次、不上雲端） */
    if (!pgRes && LOCKED_PARTS.length && (secLocked(activeCtx.sec) || pracLocked(activeCtx.anchorId) || matchKb(activeCtx.anchorId, activeCtx.sec, (activeCtx.sel || "") + " " + (activeCtx.ctx || ""), studentMsg, activeCtx.sel || "").locked)) {
      showLockNote(studentMsg); return;   /* 試閱版問到鎖住的節：購買說明，不上雲端、不扣次 */
    }
    var localRes = pgRes || buildLocalResponse(activeCtx, studentMsg, how);
    var useCloud = !pgRes && cloudReady() && how.src !== "btn" && how.src !== "sel" && !(how.src === "fq" && !localRes.honest);   /* 打字問題：雲端可用時照舊走雲端（老師 11-12 在錯題本網站問到的好答案是雲端給的）；雲端不可用才用內建追問答案 */
    if (useCloud && quotaLeft() === 0) {
      useCloud = false;
      how = Object.assign({}, how, { cloudErr: quotaOutMsg(false) });
      localRes = buildLocalResponse(activeCtx, studentMsg, how);
    }
    if (useCloud && activeRound >= 5) {
      var limDiv = document.createElement("div");
      limDiv.className = "hc-msg coach";
      limDiv.innerHTML = "<b>牛夫子提醒：</b>這一段今天已經問雲端的牛夫子 5 輪了，明天再問就重新算。先按下方的<b>「懂了，去練這型」</b>自己算一題，算得出來才確定真的懂了。";
      bodyEl.appendChild(limDiv);
      bodyEl.scrollTop = bodyEl.scrollHeight;
      return;
    }
    if (useCloud) { activeRound++; showRound(); }

    var stuBubble = document.createElement("div");
    stuBubble.className = "hc-msg student";
    stuBubble.textContent = studentMsg;
    bodyEl.appendChild(stuBubble);
    renderKatex(stuBubble);
    activeTurns.push({ role: "student", text: studentMsg });
    if (how.src === "free") faqAsk(activeCtx, studentMsg, !!localRes.honest);

    var loadingBubble = document.createElement("div");
    loadingBubble.className = "hc-msg coach";
    loadingBubble.innerHTML = '<div class="hc-msg-label"><span class="hc-tag">牛夫子</span><span class="hc-loading">正在整理…</span></div>';
    bodyEl.appendChild(loadingBubble);
    bodyEl.scrollTop = bodyEl.scrollHeight;

    var p = useCloud
      ? cloudExplain(activeCtx, studentMsg, how).then(function (r) {
          r.source = "cloud";
          activeCloudTurns.push({ role: "student", text: studentMsg }, { role: "coach", text: r.explain });
          if (r.thread && +r.thread.r) activeRound = +r.thread.r;   /* 照 Worker 的輪數（12-02） */
          spendOne(r); showRound(); refreshRescue();
          return r;
        }).catch(function (e) {
          activeRound = Math.max(0, activeRound - 1);   /* 沒問到雲端，不算一輪 */
          var err = (e && e.message) || "雲端暫時連不上";
          /* 429 分三種（12-02 R-1202-02）：這一段的輪數滿了（Worker 帶 thread）→ 只把輪數設滿，次數不動；這個月／今天的次數用完才歸 0 */
          if (e && e.status === 429 && e.thread) activeRound = +e.thread.max || 5;
          else if (e && e.status === 429 && quota) { if (/這個月|本月|整期/.test(err)) quota.month = 0; else if (/今天|今日|每天|次數/.test(err)) quota.day = 0; }   /* Worker 回的字串分得出每天／每月（J2 第 11 條） */
          showRound(); refreshRescue();
          var r = Object.assign({}, localRes.honest ? buildLocalResponse(activeCtx, studentMsg, Object.assign({}, how, { cloudErr: err })) : localRes);
          if (!r.honest) r.cloudErr = err;
          return r;
        })
      : new Promise(function (res) { setTimeout(function () { res(localRes); }, 220); });

    p.then(function (res) {
      addExplainLog({
        sec: activeCtx.sec,
        secTitle: activeCtx.secTitle,
        anchorId: activeCtx.anchorId,
        kp: DEFAULT_KP,
        tool: res.toolId || activeCtx.tool,
        prac: res.practiceAnchor || activeCtx.prac,
        askType: res.askType || "why",
        text: studentMsg,
        unsolved: false
      });

      activeTurns.push({ role: "coach", text: res.explain, src: res.source === "cloud" ? "cloud" : "kb" });
      var askType = (activeFirst.how && activeFirst.how.askType) || res.askType || "def";
      tier2Busy = false;
      /* 第一個本地回答：記下講過什麼（上雲端時一起送，免得 AI 重講）；決定第 2 層的問法 */
      var firstKb = res.source === "kb" && !activeFirst.kbShown && !res.honest;
      if (firstKb) {
        activeFirst.kbShown = String(res.explain || "").slice(0, 800);
        tier2Trap = !!res.trapBroad || (askType === "trap" && hasFormula(activeCtx.sel));
      }
      var broadHtml = firstKb && res.level === "kb" && how.src === "sel"
        ? '<div class="hc-broad-note">這是本節完整的觀念整理。想只問「' + esc(broadQuote(activeCtx.sel)) + '」，可以按最下面的「問雲端牛夫子」。</div>'
        : "";
      refreshRescue();

      /* 本地題庫的選項只配本地的確認小問；雲端的確認小問是開放題，不配選項 */
      var opts = res.source === "kb" ? (res.checkOpts || []) : [];
      var checkOptsHtml = opts.length
        ? '<div class="hc-check-opts">' +
            opts.map(function (o, i) {
              return '<button type="button" class="hc-check-opt" data-idx="' + i + '">' + o.t + '</button>';
            }).join("") +
          '</div>' +
          '<div class="hc-check-fb"></div>'
        : '';

      var followups = ((res.quickFollowups && res.quickFollowups.length) || res.honest ? res.quickFollowups : localRes.quickFollowups) || [];
      var followBtnsHtml = renderFollowupBtns(followups, activeCtx, how.src === "fq" ? studentMsg : "");
      var followHtml = followBtnsHtml
        ? '<div class="hc-followups">' +
            '<div class="hc-followups-label"><span class="hc-tag t-mute">' + (res.honest ? "常見追問" : "繼續追問") + '</span></div>' +
            followBtnsHtml +
          '</div>'
        : '';

      var pgRepId = (res.pregen && !res.honest && !res.pgHidden && activePg && /^[A-Za-z0-9:#_.-]{1,160}$/.test(activePg) && window.WBAI && WBAI.exp && window.WBCloud) ? activePg : "";
      var srcTxt = res.hotFaq ? "講義內建教練・同學常問"
        : res.source === "kb" ? "講義內建教練・不扣次數"
        : res.cached ? "雲端 AI 教練・同學問過，不扣次數"
        : "雲端 AI 教練" + (quotaLeftTxt() ? "・" + quotaLeftTxt() : "");

      loadingBubble.innerHTML =
        '<div class="hc-msg-label">' +
          '<span class="hc-tag">牛夫子</span>' +
          '<span class="hc-src">' + esc(srcTxt) + '</span>' +
        '</div>' +
        broadHtml +
        (res.cloudErr ? '<div class="hc-cloud-note">' + esc(res.cloudErr) + '　先看講義內建的說明：</div>' : '') +
        (res.source === "cloud" && res.notice ? '<div class="hc-cloud-note hc-notice">' + esc(String(res.notice)) + '</div>' : '') +   /* J2 第 12 條：Worker 帶 notice（例如整本 200 次用完）就照原文顯示 */
        '<div class="hc-explain-text">' + formatExplainHtml(res.explain) + '</div>' +
        (res.source === "kb" ? figsHtml(res.figs) : "") +
        (res.checkQuestion
          ? '<div class="hc-check-box">' +
              '<div class="hc-check-title"><span class="hc-tag t-tip">確認一下</span></div>' +
              '<div>' + esc(res.checkQuestion) + '</div>' +
              checkOptsHtml +
            '</div>'
          : '') +
        (pgRepId ? '<div class="hc-pg-report"><button type="button" class="hc-pg-weird">這段說明怪怪的？回報給老師</button><span class="hc-pg-weird-fb"></span></div>' : '') +
        rescueHtml(solHref(activeCtx.anchorId)) +
        followHtml;

      renderKatex(loadingBubble);
      bindFigs(loadingBubble);

      /* 「這段怪怪的」回報（R-1202-02 第 6 件）：事先產生的說明才有；送 Worker /pregen/report，進站長審閱頁的回報欄。同一人同一段只算一次 */
      var weirdBtn = loadingBubble.querySelector(".hc-pg-weird");
      if (weirdBtn) weirdBtn.addEventListener("click", function () {
        var fb = loadingBubble.querySelector(".hc-pg-weird-fb");
        if (!cloudUser()) { fb.innerHTML = '　登入錯題本後才能回報。<a href="' + esc(loginHref()) + '">去登入</a>'; return; }
        weirdBtn.disabled = true;
        WBAI.exp("/pregen/report", { ch: CH_ID, id: pgRepId, why: "weird", v: pgVer(PG && PG.items && PG.items[pgRepId]) })
          .then(function () { fb.textContent = "　收到了，老師會看這一段。謝謝你！"; })
          .catch(function (e) { weirdBtn.disabled = false; fb.textContent = "　沒送出去（" + ((e && e.message) || "連線問題") + "），等一下再試。"; });
      });

      /* 救援區：換個講法（雲端）、收進錯題本・問老師 */
      var ctxNow = activeCtx;
      var altBtn = loadingBubble.querySelector(".hc-alt-btn");
      if (altBtn) altBtn.addEventListener("click", function () {
        var st = altState();
        if (st.login) { showLoginHint(bodyEl); return; }
        if (st.off) return;
        altBtn.disabled = true; altBtn.classList.add("used");
        markUnsolved(ctxNow, askType, true);
        sendTurn(activeFirst.msg || studentMsg, { src: "deep", askType: askType });
      });
      var askBtn = loadingBubble.querySelector(".hc-askt-btn");
      if (askBtn) askBtn.addEventListener("click", function () {
        markUnsolved(ctxNow, askType, true);
        var stuck = String(ctxNow.sel || ctxNow.secTitle || "").replace(/\s+/g, " ");
        var tmeta = TOOL_MAP[ctxNow.tool] || {};
        var saved = saveCtx(ctxNow, {
          ans: "（見講義）", kp: kpFor(ctxNow.tool, ctxNow.sec), key: tmeta.n || "",
          note: "我卡在：" + cutTex(stuck, 300) + (studentMsg && studentMsg !== activeFirst.msg ? "\n我問的是：" + cutTex(studentMsg, 200) : ""),
          askTodo: true
        }, res.explain || "");
        var row = askBtn.closest(".hc-rescue-item"), box = askBtn.closest(".hc-rescue");
        if (!saved) { row.querySelector(".hc-askt-note").textContent = "沒存成功，請再按一次或到錯題本手動新增"; return; }
        /* 事先產生的說明看完還要問老師：照老師 11-05 晚「學生按怪怪的或問老師的那份自動進老師待審」，送 why:"ask"（Worker 同人同份只算一次）。
         * 只進待審、不下架（自動下架的門檻老師沒定，T-261217-pd6）；沒登入或送不出去都不影響收錯題 */
        if (pgRepId && cloudUser()) try { WBAI.exp("/pregen/report", { ch: CH_ID, id: pgRepId, why: "ask" }).catch(function () {}); } catch (e) {}
        box.classList.add("saved");
        row.innerHTML = '<span class="hc-rescue-done">' + ICONS.check + '已收進錯題本，標成「要問老師」，可以帶去課堂問（#' + esc(saved.id.slice(-4)) + '）</span>' +
          '<span class="hc-deep-note"><a href="' + WB_HREF + '#list=asktodo" target="_blank" rel="noopener">到錯題本看要問老師的題、一起印</a>' +
          '</span>';
      });
      t3Bind(loadingBubble); t3Refresh(loadingBubble);
      /* 本地答不出來：直接展開救援區，記一筆還沒懂 */
      if (res.honest) { openRescue(loadingBubble); markUnsolved(ctxNow, askType, true); }

      /* 確認小題：答錯展開救援區、記還沒懂；答對改回已懂，回饋底下出現「去練這型」 */
      var fbEl = loadingBubble.querySelector(".hc-check-fb");
      loadingBubble.querySelectorAll(".hc-check-opt").forEach(function (b) {
        b.addEventListener("click", function () {
          var idx = parseInt(b.getAttribute("data-idx"), 10);
          var chosen = opts[idx];
          if (!chosen) return;
          loadingBubble.querySelectorAll(".hc-check-opt").forEach(function (x) { x.classList.remove("correct", "wrong"); });
          b.classList.add(chosen.ok ? "correct" : "wrong");
          if (fbEl) {
            fbEl.className = "hc-check-fb on";
            fbEl.style.color = chosen.ok ? "var(--hc-ok, #4f6b4a)" : "var(--hc-warn, #9c4a3a)";
            var prac = ctxNow.prac || res.practiceAnchor || "";
            fbEl.innerHTML = chosen.fb + (chosen.ok && prac ? '<div class="hc-check-next"><a class="go-prac" href="practice.html#c-' + encodeURIComponent(prac) + '">懂了，去練這型' + ICONS.arrow + '</a></div>' : '');
            renderKatex(fbEl);
          }
          if (chosen.ok) markUnsolved(ctxNow, askType, false);
          else { markUnsolved(ctxNow, askType, true); openRescue(loadingBubble); }
        });
      });

      /* 綁定一鍵追問按鈕 */
      loadingBubble.querySelectorAll(".hc-followup-btn").forEach(function (b) {
        b.addEventListener("click", function () {
          var q = (b.getAttribute("data-q") || b.textContent || "").trim();
          sendTurn(q, { src: "fq" });
        });
      });

      /* 捲到這則回答的開頭（11-05 老師：原本捲到最底，解釋本文被捲過去，只看到「確認一下」） */
      scrollToMsg(bodyEl, loadingBubble);
    });
  }

  /* 灰色提示裡引用學生框的字：有公式就整條交給 KaTeX 顯示（原本把 $ 拿掉再切 12 字，畫面出現 \big|\left| 原始碼，11-05） */
  function broadQuote(sel) {
    var s = String(sel || "").replace(/\$\$/g, "$").trim();
    if (s.indexOf("$") < 0) return s.length > 12 ? s.slice(0, 12) + "…" : s;
    return s.length <= 90 && (s.match(/\$/g) || []).length % 2 === 0 ? s : "框選的這段公式";
  }

  /* 框選命中條目、小條目或追問時，工具標籤跟著那一條（11-05：框三角不等式卻顯示整框預設的工具） */
  function selKbHit(kb, selT) {
    if (!selT || !kb || !kb.tool) return false;
    if (kb.match && kb.match.test(selT)) return true;
    return (kb.subs || []).some(function (u) { return u.match && u.match.test(selT); }) ||
      (kb.followups || []).some(function (f) { return f && typeof f === "object" && f.a && f.match && f.match.test(selT); });
  }

  function scrollToMsg(bodyEl, el) {
    var top = el.getBoundingClientRect().top - bodyEl.getBoundingClientRect().top + bodyEl.scrollTop - 8;
    bodyEl.scrollTop = Math.max(0, top);
  }

  /* 從講義上某個元素組出抽屜要的情境（框選工具列、螢光氣泡「解釋這段」共用） */
  function ctxFromEl(el, selT) {
    var anchorBox = el.closest("[data-anchor]") || el.closest("section") || el;
    lmEnsure(anchorBox);
    var sec = anchorBox.getAttribute("data-sec") || findNearestSec(anchorBox);
    var blockCtx = extractBlockContext(anchorBox);
    var fcx = matchFocus(anchorBox.getAttribute("data-anchor") || "", sec, selT + " " + blockCtx, "", selT), kb = fcx.kb;
    var subT = fcx.sub && fcx.sub.tool ? fcx.sub : null;
    return {
      anchorId: anchorBox.getAttribute("data-anchor") || sec, sec: sec, secTitle: secMetaOf(sec).title, kp: DEFAULT_KP,
      tool: subT ? subT.tool : selKbHit(kb, selT) ? kb.tool : (anchorBox.getAttribute("data-tool") || kb.tool),
      prac: subT ? (subT.prac || kb.prac) : selKbHit(kb, selT) ? kb.prac : (anchorBox.getAttribute("data-prac") || kb.prac),
      sel: selT, ctx: blockCtx
    };
  }

  /* ── 8b. 螢光筆＋便利貼＋我的筆記（11-04 T-261104-20，方案 §6-4～6-7） ──
   *   存在 localStorage「hc.notes.v1:<章>」= { v:1, hl:[螢光], nt:[便利貼], last:上次的顏色, cloze, printNotes }。
   *   位置怎麼記：把講義正文攤成一串字（每條公式算一段「$TeX$」，按鈕、抽屜、圖不算），
   *   記選到的原文 t、前後各 20 字 pre／suf、起點 s；講義改版後用原文＋前後文找回原處，找不到就在清單標「原文已修改」。
   *   第二階段雲端同步（產品部）：window.HandoutNotes.get()／set(d)／onChange(fn)。 */
  var NOTES = (function () {
    var KEY = "hc.notes.v1:" + CH_ID;
    var CNAME = { y: "重點", p: "卡住", g: "搞懂了" };
    var MAX_HL = 100, MAX_NT = 30, MAX_LEN = 500;
    var SKIP = "#hc-drawer, #hc-pop, #hc-mark-pop, .hc-topbar, .hc-block-bar, .hc-inline-bar, .hc-chip-btn, .hc-st-btn, " +
      ".hc-do-row, .hc-workpad, .hc-note-pin, .hc-note-sheet, .hc-toast, script, style, svg, noscript, textarea, input, select, button";
    var data = load(), lost = {}, listeners = [], filter = "all";

    function blank() { return { v: 1, hl: [], nt: [], last: "y", cloze: false, printNotes: false }; }
    function load() {
      try { var d = JSON.parse(localStorage.getItem(KEY) || "null"); if (d && d.v === 1 && d.hl && d.nt) return d; } catch (e) {}
      return blank();
    }
    function save() {
      data.t = Date.now();
      try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) {}
      listeners.forEach(function (f) { try { f(data); } catch (e) {} });
      renderTopbar();
    }
    function uid(p) { return p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
    function rootEl() { return document.querySelector("main.wrap") || document.querySelector(".wrap") || document.body; }

    /* 正文攤平：[{ n: 節點, s, e, k: 是不是公式 }]、str＝整串字
     * mathpunct.js 會把公式後面的標點搬進 .katex 裡（.mp-p）：公式那段照舊算「$TeX$」，搬進去的標點另算成接在後面的文字段
     * （節點就是 .mp-p 裡的字），整串字和沒有 mathpunct 時逐字相同、位移也對得回畫面上的字（12-06 T-261206-pdA-tail2）。
     * noMp＝舊算法（標點不算），只給 apply() 找回 12-06 這版上線後、修好前存的筆記用。 */
    function segs(noMp) {
      var list = [], pos = 0, parts = [];
      var w = document.createTreeWalker(rootEl(), NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
        acceptNode: function (n) {
          var p = n.parentElement;
          if (p && p.closest(".katex")) return NodeFilter.FILTER_REJECT;
          if (n.nodeType === 1) {
            if (n.classList.contains("katex")) return NodeFilter.FILTER_ACCEPT;
            return n.matches(SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_SKIP;
          }
          return NodeFilter.FILTER_ACCEPT;
        }
      });
      for (var n = w.nextNode(); n; n = w.nextNode()) {
        var txt;
        if (n.nodeType === 1) {
          var a = texAnn(n);
          txt = "$" + (a ? a.textContent.trim() : (n.querySelector(".katex-html") || n).textContent) + "$";
        } else txt = n.nodeValue;
        if (!txt) continue;
        list.push({ n: n, s: pos, e: pos + txt.length, k: n.nodeType === 1 });
        parts.push(txt); pos += txt.length;
        if (n.nodeType === 1 && !noMp) n.querySelectorAll(".mp-p").forEach(function (mp) {
          var tw = document.createTreeWalker(mp, NodeFilter.SHOW_TEXT), t;
          while ((t = tw.nextNode())) {
            if (!t.nodeValue) continue;
            list.push({ n: t, s: pos, e: pos + t.nodeValue.length, k: false });
            parts.push(t.nodeValue); pos += t.nodeValue.length;
          }
        });
      }
      return { list: list, str: parts.join("") };
    }
    function rangeOffsets(range, S) {
      var s = -1, e = -1;
      S.list.forEach(function (g) {
        if (!range.intersectsNode(g.n)) return;
        if (g.k) { if (s < 0) s = g.s; e = g.e; return; }
        var a = g.n === range.startContainer ? range.startOffset : 0;
        var b = g.n === range.endContainer ? range.endOffset : g.n.nodeValue.length;
        if (b <= a) return;
        if (s < 0) s = g.s + a;
        e = g.s + b;
      });
      return s >= 0 && e > s ? { s: s, e: e } : null;
    }
    function mkItem(S, o) {
      var t = S.str.slice(o.s, o.e);
      return { s: o.s, t: t, pre: S.str.slice(Math.max(0, o.s - 20), o.s), suf: S.str.slice(o.e, o.e + 20),
        x: sliceTex(t.replace(/\s+/g, " ").trim(), 300), at: Date.now() };
    }
    function locate(S, it) {
      var str = S.str, t = it.t;
      if (!t) return null;
      var best = null, bestSc = -99, i = str.indexOf(t);
      while (i >= 0) {
        var sc = 0;
        if (it.pre && str.slice(Math.max(0, i - it.pre.length), i) === it.pre) sc += 2;
        if (it.suf && str.substr(i + t.length, it.suf.length) === it.suf) sc += 2;
        sc -= Math.min(1.5, Math.abs(i - (it.s || 0)) / 20000);
        if (sc > bestSc) { bestSc = sc; best = i; }
        i = str.indexOf(t, i + 1);
      }
      return best == null ? null : { s: best, e: best + t.length };
    }
    /* 把 [s, e) 包進 mk() 做出來的元素：文字切開包、公式整條包、只有空白的不包（避免包進表格列之間） */
    function wrap(S, s, e, mk) {
      var made = [];
      S.list.forEach(function (g) {
        if (g.e <= s || g.s >= e) return;
        if (g.k) { var m = mk(); g.n.parentNode.insertBefore(m, g.n); m.appendChild(g.n); made.push(m); return; }
        var a = Math.max(s, g.s) - g.s, b = Math.min(e, g.e) - g.s, node = g.n;
        if (!/\S/.test(node.nodeValue.slice(a, b))) return;
        if (b < node.nodeValue.length) node.splitText(b);
        if (a > 0) node = node.splitText(a);
        var m2 = mk(); node.parentNode.insertBefore(m2, node); m2.appendChild(node); made.push(m2);
      });
      return made;
    }
    function unwrap(sel) {
      document.querySelectorAll(sel).forEach(function (m) {
        var p = m.parentNode;
        while (m.firstChild) p.insertBefore(m.firstChild, m);
        p.removeChild(m);
        p.normalize();
      });
    }
    function apply(it, kind) {
      var S = segs(), o = locate(S, it);
      /* 找不到再用舊算法（標點不算）找一次：12-06 上線到修好之間存的筆記，原文裡公式後的標點是少的 */
      if (!o && document.querySelector(".katex .mp-p")) { S = segs(true); o = locate(S, it); }
      if (!o) { lost[it.id] = 1; return false; }
      delete lost[it.id];
      var made = wrap(S, o.s, o.e, function () {
        var m = document.createElement("mark");
        if (kind === "hl") { m.className = "hc-hl c-" + (it.c || "y"); m.setAttribute("data-hl", it.id); }
        else { m.className = "hc-nt"; m.setAttribute("data-nt", it.id); }
        return m;
      });
      if (!made.length) { lost[it.id] = 1; return false; }
      if (kind === "nt") placePin(it, made[made.length - 1]);
      return true;
    }

    /* ── 便利貼角標：貼在段落尾端（手機只是一個小角標，不撐開版面） ── */
    function preview(body) { var s = String(body || "").replace(/\s+/g, " ").trim(); return s ? (s.length > 10 ? s.slice(0, 10) + "…" : s) : "（空白）"; }
    function blockOf(el) {
      return el.closest("p, li, td, th, h2, h3, h4, figcaption, .callout, .bx, .ex, .sim, .q, .fx, .sol, div") || el.parentElement;
    }
    function placePin(it, lastMark) {
      var old = document.querySelector('.hc-note-pin[data-nt="' + it.id + '"]');
      if (old) old.remove();
      var pin = document.createElement("span");
      pin.className = "hc-note-pin";
      pin.setAttribute("data-nt", it.id);
      pin.setAttribute("role", "button");
      pin.setAttribute("tabindex", "0");
      pin.setAttribute("aria-label", "打開便利貼");
      pin.innerHTML = ICONS.note + '<span class="hc-note-pv"></span><span class="hc-note-full"></span>';
      fillPin(pin, it);
      blockOf(lastMark).appendChild(pin);
    }
    function fillPin(pin, it) {
      pin.querySelector(".hc-note-pv").textContent = preview(it.body);
      var full = pin.querySelector(".hc-note-full");
      full.textContent = it.body || "";
      renderKatex(full);
    }

    /* ── 便利貼編輯卡：電腦在右下角，手機從底部滑出半屏（方案 §6-5） ── */
    var sheet = null, sheetIt = null, sheetNew = false, saveT = 0, delArm = false;
    function buildSheet() {
      if (sheet) return;
      sheet = document.createElement("div");
      sheet.className = "hc-note-sheet";
      sheet.setAttribute("role", "dialog");
      sheet.setAttribute("aria-label", "便利貼");
      sheet.innerHTML =
        '<div class="hc-ns-head"><span class="hc-tag t-tip">便利貼</span><span class="hc-ns-quote"></span>' +
          '<button type="button" class="hc-ns-x" aria-label="收起">' + ICONS.close + '</button></div>' +
        '<textarea class="hc-ns-ta" maxlength="' + MAX_LEN + '" placeholder="寫下要注意的、補充的，或自己的話。公式可以寫成 $x^2$"></textarea>' +
        '<div class="hc-ns-foot"><span class="hc-ns-cnt"></span>' +
          '<button type="button" class="hc-ns-del">' + ICONS.trash + '刪除</button>' +
          '<button type="button" class="hc-ns-done">完成</button></div>';
      document.body.appendChild(sheet);
      var ta = sheet.querySelector(".hc-ns-ta");
      ta.addEventListener("input", function () {
        if (!sheetIt) return;
        sheetIt.body = ta.value.slice(0, MAX_LEN);
        sheet.querySelector(".hc-ns-cnt").textContent = ta.value.length + "／" + MAX_LEN;
        var pin = document.querySelector('.hc-note-pin[data-nt="' + sheetIt.id + '"]');
        if (pin) pin.querySelector(".hc-note-pv").textContent = preview(sheetIt.body);
        clearTimeout(saveT);
        saveT = setTimeout(function () { sheetIt.u = Date.now(); save(); }, 800);   /* 停下來才存，不是每打一個字就存 */
      });
      sheet.querySelector(".hc-ns-x").onclick = closeSheet;
      sheet.querySelector(".hc-ns-done").onclick = closeSheet;
      sheet.querySelector(".hc-ns-del").onclick = function () {
        if (!sheetIt) return;
        if (!delArm && (sheetIt.body || "").trim()) { delArm = true; this.textContent = "再按一次確認刪除"; return; }
        removeNote(sheetIt.id);
        sheetIt = null; sheet.classList.remove("on");
      };
    }
    function openSheet(it, isNew) {
      buildSheet();
      hideMarkPop();
      sheetIt = it; sheetNew = !!isNew; delArm = false;
      var q = sheet.querySelector(".hc-ns-quote");
      q.textContent = "「" + sliceTex(it.x, 60) + "」";
      renderKatex(q);
      var ta = sheet.querySelector(".hc-ns-ta");
      ta.value = it.body || "";
      sheet.querySelector(".hc-ns-cnt").textContent = ta.value.length + "／" + MAX_LEN;
      var del = sheet.querySelector(".hc-ns-del"); del.innerHTML = ICONS.trash + "刪除";
      sheet.classList.add("on");
      document.querySelectorAll('mark.hc-nt[data-nt="' + it.id + '"]').forEach(function (m) { m.classList.add("on"); });
      setTimeout(function () { try { ta.focus({ preventScroll: true }); } catch (e) { ta.focus(); } }, 60);
    }
    function closeSheet() {
      if (!sheet || !sheetIt) { if (sheet) sheet.classList.remove("on"); return; }
      clearTimeout(saveT);
      var it = sheetIt;
      document.querySelectorAll("mark.hc-nt.on").forEach(function (m) { m.classList.remove("on"); });
      sheetIt = null; sheet.classList.remove("on");
      if (!(it.body || "").trim()) { removeNote(it.id); return; }   /* 什麼都沒寫就收起：不留空白便利貼 */
      var pin = document.querySelector('.hc-note-pin[data-nt="' + it.id + '"]');
      if (pin) fillPin(pin, it);
      it.u = Date.now(); save();
    }
    function removeNote(id) {
      data.nt = data.nt.filter(function (x) { return x.id !== id; });
      unwrap('mark.hc-nt[data-nt="' + id + '"]');
      var pin = document.querySelector('.hc-note-pin[data-nt="' + id + '"]');
      if (pin) pin.remove();
      delete lost[id];
      save();
    }
    function newNoteFromItem(base) {
      if (data.nt.length >= MAX_NT) { toast("這一章的便利貼已經 " + MAX_NT + " 張了，先刪掉一些再貼。"); return; }
      var it = { id: uid("n"), s: base.s, t: base.t, pre: base.pre, suf: base.suf, x: base.x, at: Date.now(), body: "" };
      data.nt.push(it);
      apply(it, "nt");
      openSheet(it, true);
    }

    /* ── 螢光筆 ── */
    function paint(range, selT) {
      if (!range) return;
      if (data.hl.length >= MAX_HL) { toast("這一章的螢光筆已經 " + MAX_HL + " 段了，先取消一些再畫。"); return; }
      var S = segs(), o = rangeOffsets(range, S);
      if (!o) { toast("這裡沒辦法畫螢光，換一段文字試試。"); return; }
      var it = mkItem(S, o);
      it.id = uid("h"); it.c = data.last || "y";
      data.hl.push(it);
      if (!apply(it, "hl")) { data.hl.pop(); toast("這裡沒辦法畫螢光，換一段文字試試。"); return; }
      save();
      var m = document.querySelector('mark.hc-hl[data-hl="' + it.id + '"]');
      showMarkPop(m, it, { fresh: true, long: it.t.replace(/\$[^$]*\$/g, "式").replace(/\s+/g, "").length > 150 });
    }
    function newNote(range, selT) {
      var S = segs(), o = range && rangeOffsets(range, S);
      if (!o) { toast("這裡沒辦法貼便利貼，換一段文字試試。"); return; }
      newNoteFromItem(mkItem(S, o));
    }
    function setColor(it, c) {
      it.c = c; data.last = c;
      document.querySelectorAll('mark.hc-hl[data-hl="' + it.id + '"]').forEach(function (m) { m.className = "hc-hl c-" + c; });
      save();
    }
    function removeHl(id) {
      data.hl = data.hl.filter(function (x) { return x.id !== id; });
      unwrap('mark.hc-hl[data-hl="' + id + '"]');
      delete lost[id];
      save();
    }

    /* 點已畫的螢光：換色｜取消螢光｜加便利貼｜解釋這段（不用重新反白） */
    var mpop = null, mpT = 0;
    function hideMarkPop() { if (mpop) mpop.classList.remove("on"); clearTimeout(mpT); }
    function showMarkPop(markEl, it, opt) {
      if (!markEl || !it) return;
      opt = opt || {};
      if (!mpop) {
        mpop = document.createElement("div");
        mpop.id = "hc-mark-pop";
        document.body.appendChild(mpop);
        mpop.addEventListener("mouseenter", function () { clearTimeout(mpT); });
      }
      mpop.innerHTML =
        '<div class="hc-mp-row">' +
          ["y", "p", "g"].map(function (c) {
            return '<button type="button" class="hc-mp-c c-' + c + (it.c === c ? " cur" : "") + '" data-c="' + c + '"><i></i>' + CNAME[c] + '</button>';
          }).join("") +
          '<span class="hc-pop-sep" aria-hidden="true"></span>' +
          '<button type="button" data-a="ask">' + ICONS.bulb + '解釋這段</button>' +
          '<button type="button" data-a="note">' + ICONS.note + '加便利貼</button>' +
          '<button type="button" data-a="del">' + ICONS.trash + '取消螢光</button>' +
        '</div>' +
        '<div class="hc-mp-tip"></div>';
      var tip = mpop.querySelector(".hc-mp-tip");
      function setTip() {
        tip.textContent = opt.long ? "整段塗滿很難抓重點。試著只框最關鍵的公式或條件，或改用便利貼寫這段在講什麼。"
          : it.c === "p" ? "哪裡卡住？按「解釋這段」看說明，或按「加便利貼」寫一句為什麼卡住。" : "";
        tip.hidden = !tip.textContent;
      }
      setTip();
      mpop.querySelectorAll("[data-c]").forEach(function (b) {
        b.onclick = function () {
          setColor(it, b.getAttribute("data-c"));
          opt.long = false;
          mpop.querySelectorAll("[data-c]").forEach(function (x) { x.classList.toggle("cur", x === b); });
          setTip(); clearTimeout(mpT);
        };
      });
      mpop.querySelector('[data-a="del"]').onclick = function () { hideMarkPop(); removeHl(it.id); };
      mpop.querySelector('[data-a="note"]').onclick = function () { hideMarkPop(); newNoteFromItem(it); };
      mpop.querySelector('[data-a="ask"]').onclick = function () {
        hideMarkPop();
        var ctx = ctxFromEl(markEl, it.x);
        var qx = sliceTex(it.x, 60);
        openDrawer(ctx, hasFormula(it.x) ? "請解釋一下這段，為什麼可以這樣推：「" + qx + "」" : "請解釋一下：「" + qx + "」",
          { src: "sel", askType: hasFormula(it.x) ? "why" : "def" });
      };
      mpop.classList.add("on");
      var r = markEl.getBoundingClientRect(), pw = mpop.offsetWidth, ph = mpop.offsetHeight;
      var top = r.bottom + 8;
      if (top + ph > window.innerHeight - 8) top = Math.max(8, r.top - ph - 8);
      mpop.style.top = top + "px";
      mpop.style.left = Math.max(8, Math.min(window.innerWidth - pw - 8, r.left + r.width / 2 - pw / 2)) + "px";
      clearTimeout(mpT);
      if (opt.fresh && !opt.long) mpT = setTimeout(hideMarkPop, 3000);   /* 剛畫完：色盤停 3 秒，想換色的人點，不想的人不用管 */
    }

    var toastEl = null, toastT = 0;
    function toast(msg) {
      if (!toastEl) { toastEl = document.createElement("div"); toastEl.className = "hc-toast"; toastEl.setAttribute("role", "status"); document.body.appendChild(toastEl); }
      toastEl.textContent = msg; toastEl.classList.add("on");
      clearTimeout(toastT); toastT = setTimeout(function () { toastEl.classList.remove("on"); }, 3200);
    }

    function find(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return null; }
    function bindDoc() {
      document.addEventListener("click", function (e) {
        var t = e.target;
        if (!t || !t.closest) return;
        if (t.closest("#hc-mark-pop, .hc-note-sheet, #hc-pop")) return;
        var pin = t.closest(".hc-note-pin");
        if (pin) { var n0 = find(data.nt, pin.getAttribute("data-nt")); if (n0) openSheet(n0); return; }
        var sel = window.getSelection && window.getSelection();
        if (sel && !sel.isCollapsed) return;   /* 正在框選，不搶工具列 */
        var hl = t.closest("mark.hc-hl");
        if (hl) {
          if (document.body.classList.contains("hc-cloze") && hl.classList.contains("c-y") && !hl.classList.contains("show")) {
            document.querySelectorAll('mark.hc-hl[data-hl="' + hl.getAttribute("data-hl") + '"]').forEach(function (m) { m.classList.add("show"); });
            return;   /* 自測模式：第一下先揭開 */
          }
          var h0 = find(data.hl, hl.getAttribute("data-hl"));
          if (h0) showMarkPop(hl, h0, {});
          return;
        }
        var nt = t.closest("mark.hc-nt");
        if (nt) { var n1 = find(data.nt, nt.getAttribute("data-nt")); if (n1) openSheet(n1); return; }
        hideMarkPop();
      });
      document.addEventListener("keydown", function (e) {
        if (e.key === "Enter" && e.target && e.target.classList && e.target.classList.contains("hc-note-pin")) {
          var n2 = find(data.nt, e.target.getAttribute("data-nt")); if (n2) openSheet(n2);
        }
        if (e.key === "Escape") { hideMarkPop(); if (sheet && sheet.classList.contains("on")) closeSheet(); }
      });
      window.addEventListener("scroll", function () { if (mpop && mpop.classList.contains("on")) hideMarkPop(); }, { passive: true });
    }

    function applyBodyFlags() {
      document.body.classList.toggle("hc-cloze", !!data.cloze);
      document.body.classList.toggle("hc-print-notes", !!data.printNotes);
    }
    /* 還原要用「全頁文字」找回位置：還有段的公式是原碼時（分段排公式還沒排完），可能找不到、或包進公式原碼中間讓那段排不出來。
     * 所以等整頁排完才還原（T-261208-pdA-lazy2）；等的期間再叫幾次也只還原一次 */
    var restoreWait = false;
    function restoreAll() {
      var L = lm();
      if (L && L.pending() > 0) {
        if (!restoreWait) { restoreWait = true; L.whenDone(function () { restoreWait = false; restoreAll(); }); }
        return;
      }
      unwrap("mark.hc-hl, mark.hc-nt");
      document.querySelectorAll(".hc-note-pin").forEach(function (p) { p.remove(); });
      lost = {};
      data.hl.forEach(function (it) { apply(it, "hl"); });
      data.nt.forEach(function (it) { apply(it, "nt"); });
      applyBodyFlags();
      renderTopbar();
    }
    function init() {
      bindDoc();
      applyBodyFlags();
      if (data.hl.length || data.nt.length) setTimeout(restoreAll, 300);   /* 等 handout-pro.js 排版、KaTeX 排好 */
    }

    /* ── 頁首「我的筆記」清單 ── */
    function count() {
      return { all: data.hl.length + data.nt.length, nt: data.nt.length, p: data.hl.filter(function (x) { return x.c === "p"; }).length };
    }
    function panelHtml() {
      var c = count();
      var items = data.hl.map(function (x) { return { k: "hl", it: x }; }).concat(data.nt.map(function (x) { return { k: "nt", it: x }; }))
        .filter(function (o) { return filter === "all" || (filter === "nt" ? o.k === "nt" : o.k === "hl" && o.it.c === "p"); })
        .sort(function (a, b) { return (a.it.s || 0) - (b.it.s || 0); });
      var tabs = [["all", "全部", c.all], ["nt", "便利貼", c.nt], ["p", "卡住", c.p]].map(function (t) {
        return '<button type="button" class="hc-nl-tab' + (filter === t[0] ? " cur" : "") + '" data-f="' + t[0] + '">' + t[1] + '<b>' + t[2] + '</b></button>';
      }).join("");
      var list = items.length ? items.map(function (o) {
        var it = o.it, isLost = !!lost[it.id];
        var tag = o.k === "nt" ? '<span class="hc-tag t-tip">便利貼</span>' : '<span class="hc-nl-dot c-' + it.c + '"></span><span class="hc-tag t-mute">' + CNAME[it.c] + '</span>';
        return '<button type="button" class="hc-nl-item' + (isLost ? " lost" : "") + '" data-k="' + o.k + '" data-id="' + esc(it.id) + '">' +
          '<span class="hc-nl-head">' + tag + (isLost ? '<span class="hc-nl-lost">原文已修改，找不到原處</span>' : '') + '</span>' +
          '<span class="hc-nl-quote">' + esc(sliceTex(it.x, 80)) + '</span>' +
          (o.k === "nt" && it.body ? '<span class="hc-nl-body">' + esc(it.body) + '</span>' : '') +
        '</button>';
      }).join("") : '<div class="hc-nl-empty">' + (c.all ? "這一類還沒有。" : "框選講義上的文字，按「螢光筆」或「便利貼」，就會出現在這裡。") + '</div>';
      return '<div class="hc-nl-bar">' + tabs + '</div>' +
        '<div class="hc-nl-opts">' +
          '<label><input type="checkbox" id="hc-nl-cloze"' + (data.cloze ? " checked" : "") + '> 遮住我畫的黃色重點（考前自測，點一下才看得到）</label>' +
          '<label><input type="checkbox" id="hc-nl-print"' + (data.printNotes ? " checked" : "") + '> 列印時連同我的筆記</label>' +
        '</div>' +
        '<div class="hc-nl-list">' + list + '</div>' +
        '<div class="hc-nl-store">筆記存在這台裝置的瀏覽器；換裝置、清除瀏覽資料會不見。</div>';
    }
    function bindPanel(panel) {
      panel.querySelectorAll(".hc-nl-tab").forEach(function (b) { b.onclick = function () { filter = b.getAttribute("data-f"); renderTopbar(); }; });
      var cz = panel.querySelector("#hc-nl-cloze");
      if (cz) cz.onchange = function () {
        data.cloze = cz.checked;
        document.querySelectorAll("mark.hc-hl.show").forEach(function (m) { m.classList.remove("show"); });
        applyBodyFlags(); save();
      };
      var pr = panel.querySelector("#hc-nl-print");
      if (pr) pr.onchange = function () { data.printNotes = pr.checked; applyBodyFlags(); save(); };
      panel.querySelectorAll(".hc-nl-item").forEach(function (b) {
        b.onclick = function () {
          var k = b.getAttribute("data-k"), id = b.getAttribute("data-id");
          var m = document.querySelector(k === "hl" ? 'mark.hc-hl[data-hl="' + id + '"]' : 'mark.hc-nt[data-nt="' + id + '"]');
          if (m) {
            m.scrollIntoView({ behavior: "smooth", block: "center" });
            m.classList.remove("flash"); void m.offsetWidth; m.classList.add("flash");
          } else if (k === "nt") { var n3 = find(data.nt, id); if (n3) openSheet(n3); }
          else if (b.getAttribute("data-arm")) removeHl(id);
          else { b.setAttribute("data-arm", "1"); toast("講義改過，找不到這段螢光的原處；要刪掉這條，再點一次。"); }
        };
      });
      panel.querySelectorAll(".hc-nl-quote, .hc-nl-body").forEach(function (q) { renderKatex(q); });
    }

    var api = {
      paint: paint, newNote: newNote, init: init, restore: restoreAll, count: count, panelHtml: panelHtml, bindPanel: bindPanel,
      lostCount: function () { return Object.keys(lost).length; }
    };
    window.HandoutNotes = {
      get: function () { return JSON.parse(JSON.stringify(data)); },
      set: function (d) { if (d && d.v === 1 && d.hl && d.nt) { data = d; try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) {} restoreAll(); } },
      onChange: function (fn) { if (typeof fn === "function") listeners.push(fn); },
      key: KEY
    };
    return api;
  })();

  /* ── 8.5 事先產生的說明（pregen，2026-11-05）：段落文字雜湊＋匯出 ──
   * 段落按鈕的說明事先寫好、老師審過，存在 assets/pregen/<章>.json；用段落文字的雜湊比對，講義改了文字就不用舊版。
   * 匯出：本機開 ?hcexport=1（要用 tools/admin/pregen-serve.js 開的伺服器），把每個段落的原文（含 LaTeX 原始碼）送回本機存檔。 */
  function pgHash(s) {   /* FNV-1a 32 位元 */
    var h = 0x811c9dc5; s = String(s || "");
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return ("0000000" + h.toString(16)).slice(-8);
  }
  /* ── 新指紋 fp（T-261130-fp，老師 11-30 題號設計定案）：和 hv 一樣是段落文字的雜湊，但先拿掉畫面題號與標籤再取前 900 字，
   * 重編題號、改「對應範例 N」「用到」、專區改成出處題名，題目沒改就還對得上。hv 不動（審稿流程拿它當這一版的身分）。
   * 線上說明有 fp 就只比 fp；沒有 fp 的照舊比 hv。送給教練的上下文（ctx）照舊含題號。 */
  var FP_YR = /^\s*\d{2,3}\s*(?:學?年(?:度)?)?\s*(?:學測|指考|會考|分科|基測|特招|研究)/;
  /* 公式後標點（mathpunct.js，12-06）把公式後面的「。」等搬進 .katex 裡的 .mp-p；下面把公式換回 LaTeX 時會連標點一起丟掉，
   * 指紋就全對不上（R-1206-01 產品部 A 查到）。只在複本上把標點放回公式後面、拆掉 .mp-tt，文字回到沒有 mathpunct 時的樣子，指紋值不變。 */
  /* ── 丙＋己（T-261208-pdA-lz，高中教材部 T-261208-hs09）：平面向量兩頁載入 katex-tex.js（KaTeX 只輸出 HTML、原文記在 .katex 的 data-tex）
   * 和 lzsvg.js（第一屏以外的圖寫成 <template data-lz>，前面放同尺寸的空 svg，滑到才填回）。沒載這兩支的頁（九上圓、其他章）行為不變。
   * texAnn(k)：讀公式原文，先讀 data-tex、讀不到再讀 MathML 的 annotation；回傳和 annotation 一樣有 textContent 的東西。 */
  function texAnn(k) {
    if (!k) return null;
    var kk = k.matches && k.matches(".katex[data-tex]") ? k : k.querySelector && k.querySelector(".katex[data-tex]");
    if (kk) return { textContent: kk.getAttribute("data-tex") };
    return k.querySelector ? k.querySelector('annotation[encoding="application/x-tex"]') : null;
  }
  /* lzAll(root)：root（原頁的元素或複製品）底下還沒掛的圖全部掛回。root 本身是空位 svg 時，掛它後面那個 template（原頁才有）。 */
  function lzAll(root) {
    if (!window.LZSVG || !root || !root.querySelector) return root;
    try {
      if (root.matches && root.matches("svg[data-lz]")) {
        for (var e = root.nextElementSibling; e; e = e.nextElementSibling) {
          var g = (e.tagName || "").toLowerCase();
          if (g === "template") { if (e.hasAttribute("data-lz")) window.LZSVG.mountAll(e); break; }
          if (g === "svg") break;
        }
      } else if (root.querySelector("template[data-lz]")) window.LZSVG.mountAll(root);
    } catch (e2) {}
    return root;
  }
  /* mmlFill(c)：段落文字（extractBlockContext）用。舊頁 .katex 裡有 .katex-mathml，textContent 會含 MathML 的字和 TeX 原文；
   * 段落文字拿去算 hv（審稿工具、沒 fp 的說明）、比對教練條目（chat-config 的 match 很多是比 TeX 原文）、送雲端當上下文。
   * 只輸出 HTML 的頁在複製品上把那段字補回來：katex.renderToString 只出 MathML，文字和原本 KaTeX 排出來的逐條相同（見交件），
   * 所以段落文字、hv、配到的條目都和改前一字不差。沒載 katex-tex.js 的頁沒有 data-tex，直接跳過。 */
  function mmlFill(c) {
    if (!c.querySelector || !c.querySelector(".katex[data-tex]") || !window.katex || !window.katex.renderToString) return c;
    c.querySelectorAll(".katex[data-tex]").forEach(function (k) {
      if (k.querySelector(".katex-mathml") || (k.parentNode && k.parentNode.closest && k.parentNode.closest(".katex"))) return;
      var tex = k.getAttribute("data-tex"), disp = !!(k.parentNode && k.parentNode.classList && k.parentNode.classList.contains("katex-display")), s;
      var memo = mmlMemo || (mmlMemo = {}), key = (disp ? "D" : "I") + tex;
      try { s = memo[key]; if (s == null) { var d = document.createElement("div"); d.innerHTML = window.katex.renderToString(tex, { output: "mathml", displayMode: disp, throwOnError: false }); s = memo[key] = d.textContent; } } catch (e) { s = ""; }
      var m = document.createElement("span"); m.className = "katex-mathml"; m.textContent = s;
      k.insertBefore(m, k.firstChild);
    });
    return c;
  }
  var mmlMemo = null;   /* 同一條公式只排一次 MathML（宣告在第一次用到之後也沒關係：上面 mmlMemo || 會補） */
  function mpUndo(c) {
    lzAll(c);   /* 己：複製品裡的圖先掛回（T-261208-pdA-lz） */
    c.querySelectorAll(".mp-p").forEach(function (p) {
      var k = p.closest(".katex"), t = c.ownerDocument.createTextNode(p.textContent);
      if (k && k.parentNode) k.parentNode.insertBefore(t, k.nextSibling); else if (p.parentNode) p.parentNode.insertBefore(t, p);
      p.remove();
    });
    c.querySelectorAll(".mp-tt").forEach(function (w) { while (w.firstChild) w.parentNode.insertBefore(w.firstChild, w); w.remove(); });
    return c;
  }
  function fpClone(el) {
    var c = mpUndo(el.cloneNode(true));
    c.querySelectorAll(".hc-inline-bar, .hc-block-bar, .hc-workpad, .pro-hint-row, .pro-ex-key-row, .ex-practice, .exf-row, .pro-hint, .eff-inline, button, .ex-no, .sim-tag, .qno, .fxh .no, .ex-use, .sol-h .back, .proof-slot").forEach(function (n) { n.remove(); });
    c.querySelectorAll(".sol-h").forEach(function (h) {   /* 「範例 3-6｜題名」→「題名」 */
      var t = h.firstChild; if (t && t.nodeType === 3) t.nodeValue = t.nodeValue.replace(/^[^｜|]*[｜|]/, "")
        .replace(/^\s*(?:類題\s*\d+-\d+|情境題\s*\d+\s*類題)\s*$/, "");   /* 12-02：類題標題只剩「類題 N」、沒有「｜」時，題號也不算進指紋 */
    });
    /* 公式一律換回原始 LaTeX：mathfit.js 會照螢幕寬度把長公式折行重排（原式留在 data-tex0），直接拿畫面文字算，手機寬就對不上
     * （11-30：平面向量手機上 31 則審過的說明因此不出現） */
    c.querySelectorAll(".katex-display, .katex").forEach(function (k) {
      if (!k.parentNode || (k.parentNode.closest && k.parentNode.closest(".katex"))) return;
      var host = k.closest("[data-tex0]"), an = texAnn(k);
      var tex = host ? host.getAttribute("data-tex0") : an ? an.textContent : k.textContent;
      k.parentNode.replaceChild(document.createTextNode("$" + tex + "$"), k);
    });
    /* 大考／會考專區的出處（題名、來源籤、詳解本標題） */
    c.querySelectorAll(".qsrc, .sol-h > span, .sol-h > b").forEach(function (n) { if (FP_YR.test(n.textContent)) n.remove(); });
    Array.prototype.slice.call(c.children).forEach(function (n) { if (n.tagName === "B" && FP_YR.test(n.textContent)) n.remove(); });
    return c;
  }
  /* 只拿掉類題標頭的「對應範例 N」（配對看內部代號）。內文引用別題的題號不拿掉：號碼換了、指到的題也可能換了（產品部 A 11-30）。
   * 純數字 3-2、x-1 一律不動。map＝{ 現在的題號: 舊題號 }，只有重編題號後核對用（pregen-fp.py renum），學生頁不帶。 */
  function fpNorm(s, map) {
    s = String(s || "").replace(/對應範例\s*\d+(?:-\d+)?\s*[｜|]?/g, "");
    if (map) s = s.replace(/((?:補充)?(?:範例|類題))\s*(\d+(?:-\d+)?)((?:\s*[～~、]\s*\d+(?:-\d+)?)*)/g, function (m, w, a, rest) {
      var one = function (n) { var k = w + " " + n; return map[k] ? map[k].replace(/^\D+/, "") : "?" + n; };   /* 對照表沒有的號 → 一定對不上 */
      return w + " " + one(a) + rest.replace(/\d+(?:-\d+)?/g, one);
    });
    return s.replace(/((?:範例|類題))\s*(?=[\d?])/g, "$1 ").replace(/\s+/g, " ").trim();
  }
  function pgFp(el, map) { return el ? pgHash(fpNorm(fpClone(el).textContent, map).slice(0, 900)) : ""; }
  function pgTfp(el, map) { return el ? pgHash(fpNorm(texOf(fpClone(el)), map)) : ""; }   /* 全文（含公式原碼）的指紋：審稿流程判斷「除了題號有沒有改」用 */
  function pgBox(id) {
    try { return id ? document.querySelector('[data-anchor="' + String(id).replace(/["\\]/g, "\\$&") + '"]') : null; } catch (e) { return null; }
  }
  /* 這則說明和現在這一段對得上嗎 */
  function pgOk(it, anchorId, ctx) {
    return !!it && (it.fp ? it.fp === pgFp(pgBox(anchorId)) : it.hv === pgHash(ctx || ""));
  }
  if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) window.HandoutFp = { hv: function (b) { return pgHash(extractBlockContext(b)); }, fp: pgFp, tfp: pgTfp,
    ok: function (it, b) { return pgOk(it, b.getAttribute("data-anchor"), extractBlockContext(b)); } };   /* 本機：tools/admin/pregen-fp.py 用 */
  function texOf(el) {
    var c = mpUndo(el.cloneNode(true));
    c.querySelectorAll(".hc-inline-bar, .hc-block-bar, .hc-workpad, .hc-st-btn, button, .pro-hint-row, .pro-ex-key-row, .ex-practice, .exf-row, .pro-hint, .eff-inline").forEach(function (n) { n.remove(); });
    c.querySelectorAll(".katex-display, .katex").forEach(function (k) {
      if (!k.parentNode) return;
      var a = texAnn(k);
      var disp = k.classList.contains("katex-display");
      k.parentNode.replaceChild(document.createTextNode(a ? (disp ? " $$" + a.textContent + "$$ " : "$" + a.textContent + "$") : k.textContent), k);
    });
    c.querySelectorAll("svg").forEach(function (s) { s.parentNode.replaceChild(document.createTextNode("［附圖］"), s); });
    return (c.textContent || "").replace(/\s+/g, " ").trim().slice(0, 5000);
  }
  /* 審過的說明：assets/pregen/<章>.json（tools/admin/pregen-publish.js 產生）。
   * items["<頁>:<段落>:<按鈕>"] = { hv, explain, checkQuestion, quickFollowups, fq: { 追問原文: { explain, checkQuestion } } }；no:true＝老師判「不要用」 */
  var PG = null, activePg = "";
  var PG_PAGE = (location.pathname.split("/").pop() || "index.html").replace(/\.html$/, "") || "index";
  function loadPregen() {
    if (!ASSET_BASE || typeof fetch !== "function") return;
    fetch(ASSET_BASE + "pregen/" + CH_ID + ".json?v=" + HV).then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { if (j && j.items) { PG = j; faqChips(); var L = lm(); if (L) L.onRender(function (segs) { faqChips(segs); }); } }).catch(function () {});
  }
  /* 兩人回報先藏（老師 12-17「好，滿兩人再藏」，T-261217-pd7）：gate Worker 送說明 JSON 時，被藏的那份換成 { hv, fp, hid: 1 }。
   * 學生按了只看到一句白話＋下一步（完整詳解、收進錯題本），不顯示購買卡、不自動改問雲端。清單抓不到＝JSON 裡沒有 hid＝照常顯示。
   * pgVer：說明的版本（fp｜hv｜explain 的雜湊），回報時一起送；和 worker/gate/gate.js 的 pgVer 一樣。 */
  function pgVer(it) { return it ? pgHash(String(it.fp || "") + "|" + String(it.hv || "") + "|" + String(it.explain || "")) : ""; }
  function pgHiddenRes(base, ctxObj, how) {
    var sol = solHref(ctxObj && ctxObj.anchorId);
    return Object.assign(base, { pgHidden: true, quickFollowups: [], checkQuestion: "", askType: (how && how.askType) || "def",
      explain: "這段說明老師正在重看，先看" + (sol ? "這題的完整詳解（按下面「看這題完整詳解」）" : "講義上的完整解說") + "。還是卡住的話，可以按「收進錯題本」，帶去課堂問老師。" });
  }
  function pregenFor(ctxObj, how, msg) {
    if (!PG || !ctxObj || !how) return null;
    var base = { figs: [], checkOpts: [], toolId: ctxObj.tool, practiceAnchor: ctxObj.prac, source: "kb", pregen: true };
    if (how.src === "btn") {
      var act = how.askType === "trap" ? "trap" : how.askType === "step" ? "step" : "explain";
      var key = PG_PAGE + ":" + ctxObj.anchorId + ":" + act, it = PG.items[key];
      if (!pgOk(it, ctxObj.anchorId, ctxObj.ctx)) return null;   /* 講義這段改過文字：不用舊版 */
      activePg = key;
      if (it.hid) return pgHiddenRes(base, ctxObj, how);   /* 兩位同學回報「怪怪的」或老師先藏（T-261217-pd7） */
      if (it.no) {
        return Object.assign(base, { explain: "這一段請先看講義上的詳解" + (solHref(ctxObj.anchorId) ? "（詳解本裡有這題的完整詳解）" : "") + "；看完還是卡住，可以按最下面的「問雲端牛夫子」；問過還是不懂，再寫下你卡在哪、送給老師本人。",
          checkQuestion: "", quickFollowups: [], askType: how.askType || "def", honest: true });
      }
      /* 圖（老師 11-05「算式說明儘可能要搭配圖」）：事先產生的說明帶 fig，格式同 KB（inline SVG／講義圖 id） */
      return Object.assign(base, { explain: it.explain, figs: figList(it.fig), checkQuestion: it.checkQuestion || "", quickFollowups: it.quickFollowups || [], askType: how.askType || "def" });
    }
    if (how.src === "fq") {
      var q = fqClean(msg), rawQ = String(msg || "").trim();
      var p = activePg && PG.items[activePg];
      if (p && !(p.fq && (p.fq[q] || p.fq[rawQ])) && ctxObj && ctxObj.anchorId && pgHotMapFor(ctxObj)[q]) p = null;   /* 同學常問可能寫在這段的另一顆按鈕底下：三顆都找 */
      if (!p && ctxObj && ctxObj.anchorId) {
        var cand = ["explain", "step", "trap"];
        for (var ci = 0; ci < cand.length; ci++) {
          var cp = PG.items[PG_PAGE + ":" + ctxObj.anchorId + ":" + cand[ci]];
          if (pgOk(cp, ctxObj.anchorId, ctxObj.ctx) && cp.fq && (cp.fq[q] || cp.fq[rawQ])) { p = cp; break; }   /* 講義這段改過文字：不用舊版 */
        }
      }
      var f = p && p.fq && (p.fq[q] || p.fq[rawQ]);
      if (!f && p && p.fam && PG.toolFq) f = (PG.toolFq[p.fam] || []).filter(function (t) { return fqClean(t.q) === q; })[0];   /* 追問「2＋1」：本題沒有，就找這一族的通用追問 */
      if (!f && p && p.hid) return pgHiddenRes(base, ctxObj, how);   /* 這份藏起來了：追問也不要改走雲端（T-261217-pd7） */
      if (!f) return null;
      return Object.assign(base, { explain: f.explain, figs: figList(f.fig), checkQuestion: f.checkQuestion || "", quickFollowups: [], askType: "why",
        hotFaq: !!(f.hot || f.faq || /^\u{1F525}/u.test(rawQ) || pgHotMapFor(ctxObj)[q]) });   /* R-1125-01 5-A：跟徽章同一個條件 */
    }
    return null;
  }
  function hcExport() {
    var L0 = lm(); if (L0 && L0.pending() > 0) L0.renderAll();   /* 匯出要整頁排好 */
    var out = [];
    document.querySelectorAll("[data-anchor]").forEach(function (box) {
      var acts = [];
      box.querySelectorAll(".hc-inline-bar [data-act], .hc-block-bar [data-act]").forEach(function (b) {
        if (b.closest("[data-anchor]") !== box) return;
        var a = b.getAttribute("data-act"); if (a !== "wb" && a !== "work" && acts.indexOf(a) < 0) acts.push(a);
      });
      if (!acts.length) return;
      var sec = box.getAttribute("data-sec") || "", text = extractBlockContext(box);
      out.push({ anchorId: box.getAttribute("data-anchor"), sec: sec, secTitle: secMetaOf(sec).title || "", label: box.getAttribute("data-hc-label") || "",
        kind: box.classList.contains("ex") ? "ex" : box.classList.contains("sim") ? "sim" : box.matches(".callout, .bx, .bx-niu") ? "concept" : "q",
        acts: acts, hv: pgHash(text), fp: pgFp(box), tfp: pgTfp(box), tex: texOf(box) });
    });
    var page = (location.pathname.split("/").pop() || "index.html").replace(/\.html$/, "");
    return fetch("/__pregen-save", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ch: CH_ID, page: page, hvVer: HV, blocks: out }) })
      .then(function (r) { return r.json(); }).then(function (j) { document.title = "匯出完成 " + out.length; window.HC_EXPORT_DONE = j; return j; });
  }

  function bindEffLinks() {
    /* 速解框打開後捲到「標題列露出來」的位置（12-17 T-261217-pd3）：原本本題那份用 block:"nearest"，框比畫面高時（手機）停在框的中段；
     * 瀏覽器跳到有 id 那份時把標題貼在最上緣，被黏在上方的 .topbar 蓋住。框的標題已經在畫面上方 60% 內就不動。 */
    var effSeq = 0;
    function effScroll(det) {
      if (!det || !det.getBoundingClientRect) return;
      var my = ++effSeq, moved = false, mark = function () { moved = true; };
      ["wheel", "touchstart", "keydown", "mousedown"].forEach(function (ev) { window.addEventListener(ev, mark, { once: true, passive: true }); });
      function fix() {
        if (moved || my !== effSeq || !det.open) return;
        var bar = document.querySelector(".topbar"), off = 8;
        if (bar && /sticky|fixed/.test(getComputedStyle(bar).position)) off += bar.offsetHeight;
        var top = det.getBoundingClientRect().top;
        if (top >= off && top <= window.innerHeight * 0.6) return;
        window.scrollTo(0, Math.max(0, window.pageYOffset + top - off));
      }
      /* 打開後公式分段排版、教練按鈕插入，版面會再長：排好前後各對一次（學生自己捲了就不動） */
      [0, 200, 500, 900, 1400, 2200].forEach(function (t) { setTimeout(fix, t); });
    }
    function isEffDet(el) { return !!(el && el.matches && el.matches("details.eff-det")); }
    function openEffTarget(hash, scroll) {
      if (!hash || hash.charAt(0) !== "#") return;
      var id = hash.slice(1);
      var el = document.getElementById(id);
      if (!el) return;
      if (el.tagName && el.tagName.toLowerCase() === "details") el.open = true;
      var det = el.closest && el.closest("details");
      if (det) det.open = true;
      if (scroll && isEffDet(el)) setTimeout(function () { effScroll(el); }, 60);   /* 等打開後版面排好 */
    }
    if (location.hash) openEffTarget(location.hash);
    window.addEventListener("hashchange", function () { openEffTarget(location.hash, true); });
    document.addEventListener("click", function (ev) {
      var a = ev.target && ev.target.closest ? ev.target.closest('a[href^="#"]') : null;
      if (!a) return;
      var href = a.getAttribute("href") || "";
      var m = /^#eff-(\d+)$/.exec(href);
      if (m) {
        var box = a.closest("[data-anchor], .q, .ex, .sim, .sol, .callout");
        var localDet = box && box.querySelector('details.eff-det[data-eff="' + m[1] + '"]');
        if (localDet) {
          ev.preventDefault();
          localDet.open = true;
          setTimeout(function () { effScroll(localDet); }, 60);   /* 本題那份（沒有 id）：就地打開，標題露出來 */
          return;
        }
      }
      var fromEff = a.closest && a.closest(".eff-inline");
      if (fromEff && href.length > 1) {
        var effNo = (a.closest("[data-eff]") || {}).getAttribute && a.closest("[data-eff]").getAttribute("data-eff");
        setTimeout(function () {
          openEffTarget(href, true);
          var tBox = document.getElementById(href.slice(1));
          if (tBox && effNo) {
            var d = tBox.querySelector('details.eff-det[data-eff="' + effNo + '"]') || tBox.querySelector("details.eff-det");
            if (d) d.open = true;
          }
        }, 30);
      } else if (m) {
        setTimeout(function () { openEffTarget(href, true); }, 30);
      }
    });
  }

  /* 匿名人次（2026-11-19 補；公告板 11-13 產品部）：講義頁 handout、講義教練 coach；同一台裝置每天每種只送一次、本機和自動化瀏覽器不送 */
  function hcPv(k) { try { if (OFFSITE || navigator.webdriver ||/^(localhost|127\.0\.0\.1|)$/.test(location.hostname)) return; var d = new Date(Date.now() + 8 * 36e5).toISOString().slice(0, 10), key = "wb.pv." + k; if (localStorage.getItem(key) === d) return; localStorage.setItem(key, d); fetch((window.WB_AI_URL || "https://api.niufutzu.com") + "/u", { method: "POST", headers: { "Content-Type": "text/plain" }, body: JSON.stringify({ k: k }), keepalive: true }).catch(function () {}); } catch (e) {} }
  var hcCoachPv = false;

  /* 外站（見 isWbHost）：頁首一行連到錯題本同一頁；網址只用章代號與頁名組（不帶這頁的查詢字串與錨點） */
  function offsiteHref() {
    var page = (location.pathname.split("/").pop() || "").replace(/[?#].*$/, "");
    if (!/^[\w-]{1,40}\.html$/.test(page)) page = "index.html";
    return /^[a-z0-9-]{1,40}$/i.test(CH_ID) ? "https://wrongbook.niufutzu.com/handouts/" + CH_ID + "/" + page : "https://wrongbook.niufutzu.com/";
  }
  function injectOffsiteNote() {
    if (document.querySelector(".hc-offsite")) return;
    var wrap = document.querySelector(".wrap") || document.body;
    var hero = wrap.querySelector(":scope > .hd-hero, :scope > header");
    var note = document.createElement("div");
    note.className = "hc-offsite";
    note.setAttribute("role", "note");
    note.innerHTML = '教練說明和收題，請到錯題本網站：<a href="' + esc(offsiteHref()) + '" rel="noopener">到錯題本開這一本</a>';
    if (hero && hero.nextSibling) wrap.insertBefore(note, hero.nextSibling); else wrap.insertBefore(note, wrap.firstChild);
  }
  function initOffsite() {
    injectOffsiteNote();
    initFigZoom();
    initTopNav();
    bindEffLinks();
    settleHash();
  }

  /* ── 「連哪條線？」（T-261217-pd6；元件 linetry.js 11-25 上線，設計稿 _協調/覆核/圖形操作原則_2026-11-25/連哪條線_設計稿.md）──
   * 有資料的章（LT_CHAPTERS）在講義主頁載 linetry.css／linetry.js／本章 linetry-data.js，資料裡每一題（鍵「章/題目 id」）
   * 在那題範例的正後方放一個收合的「自己試試：這題要連哪條線？」，打開才畫元件。不寫進講義正本，題目卡的字（段落指紋）不變。
   * linetry-data.js 由 tools/admin/linetry-pack.js --gate 打包：試閱版只有第 1 節的題（gate_build.py 切），第 2 節以後只在會員的完整版。 */
  var LT_CHAPTERS = { "g9a-ch02": 1 };
  function ltLoad(src) {
    return new Promise(function (ok, no) { var sc = document.createElement("script"); sc.src = src; sc.onload = ok; sc.onerror = no; document.head.appendChild(sc); });
  }
  function initLineTry() {
    if (!LT_CHAPTERS[CH_ID] || PG_PAGE !== "index" || window.__hcLt) return;
    window.__hcLt = 1;
    var v = HV ? "?v=" + HV : "", css = document.createElement("link");
    css.rel = "stylesheet"; css.href = ASSET_BASE + "linetry.css" + v; document.head.appendChild(css);
    ltLoad("linetry-data.js" + v).then(function () { return window.LineTry ? null : ltLoad(ASSET_BASE + "linetry.js" + v); })
      .then(placeLineTry).catch(function () {});   /* 沒有資料檔或載不到：講義照常，只是沒有這一格 */
  }
  function placeLineTry() {
    var D = window.LT_DATA || {};
    Object.keys(D).forEach(function (k) {
      var m = /^([a-z0-9-]+)\/([A-Za-z0-9_.-]{1,60})$/.exec(k);
      if (!m || m[1] !== CH_ID) return;
      var ex = document.getElementById(m[2]);
      if (!ex || !ex.parentNode || (ex.nextElementSibling && ex.nextElementSibling.classList.contains("hc-lt"))) return;
      var det = document.createElement("details");
      det.className = "hc-lt";
      if (ex.getAttribute("data-layer")) det.setAttribute("data-layer", ex.getAttribute("data-layer"));
      var sum = document.createElement("summary");
      sum.textContent = "自己試試：這題要連哪條線？";
      var box = document.createElement("div");
      box.setAttribute("data-linetry", k); box.setAttribute("data-lt-title", "0");
      det.appendChild(sum); det.appendChild(box);
      ex.parentNode.insertBefore(det, ex.nextSibling);
      det.addEventListener("toggle", function () { if (det.open && window.LineTry && !box.__lt) LineTry.init(det); });
    });
  }

  /* ── 9. 啟動初始化 ── */
  function init() {
    if (OFFSITE) { initOffsite(); return; }   /* 外站：不畫教練、收題、作答區，不載雲端檔與說明 JSON（12-17 T-261217-pd3） */
    migrateOldWb();
    loadCloud();
    fillBoot();
    loadPregen();
    injectTopbar();
    tagAndInjectDOM();
    initLineTry();
    var L = lm();
    if (L) L.onRender(function (segs) {   /* 分段排公式：每排好一批，對這批裡在公式排好前就掛上按鈕的段重新比對（見 tagAndInjectDOM） */
      segs.forEach(function (seg) {
        var list = seg.querySelectorAll ? Array.prototype.slice.call(seg.querySelectorAll("[data-anchor]")) : [];
        list.unshift(seg);
        list.forEach(function (b) { if (b.__hcRetag) { var f = b.__hcRetag; b.__hcRetag = null; try { f(); } catch (e) {} } });
      });
    });
    autoPadsForTablet();
    inited = true;
    cleanOldPadKeys();
    buildFloatingUI();
    NOTES.init();
    bindEffLinks();
    initFigZoom();
    initTopNav();
    hcPv("handout");
    var uRoot = document.getElementById("unit-root");
    if (uRoot && typeof MutationObserver !== "undefined") {
      var obs = new MutationObserver(function () {
        if (uRoot.querySelector(".q, .bx")) tagAndInjectDOM();
      });
      obs.observe(uRoot, { childList: true });
    }
    if (/[?&]hcexport=1/.test(location.search) && /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) setTimeout(hcExport, 2500);   /* 等 KaTeX 排好 */
    settleHash();
  }
  /* 從錯題本「練這型」連過來（#L3-2 這種題號，T-261128-wbprac）：瀏覽器一開頁就捲到錨點，之後公式排版、題卡產生、
   * 教練按鈕插進來，版面一直長，題目被擠出畫面。版面穩定後還看不到那題就再捲一次（只捲一次、學生自己捲過就不動）。 */
  function settleHash() {
    var id = ""; try { id = decodeURIComponent(location.hash.slice(1)); } catch (e) { return; }
    if (!id || !/^[\w.-]{1,60}$/.test(id)) return;
    var moved = false, mark = function () { moved = true; };
    ["wheel", "touchstart", "keydown", "mousedown"].forEach(function (ev) { window.addEventListener(ev, mark, { once: true, passive: true }); });
    setTimeout(function () {
      var el = document.getElementById(id); if (moved || !el) return;
      var r = el.getBoundingClientRect();
      if (r.top < 0 || r.top > window.innerHeight * 0.6) el.scrollIntoView({ block: "start" });
    }, 1200);
  }

  /* 錯題本頁只借這支來補上次沒補完的題（T-261130-two）：不掛按鈕、不開抽屜 */
  if (window.HC_FILL_ONLY) { fillDrain(); return; }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
