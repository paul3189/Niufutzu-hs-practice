/* 公式後的標點不落行首（MathPunct；T-261205-hs1，2026-12-05 高中教材部；待辦二-34）
 *
 * 問題：行內公式剛好排到行尾時，緊接的「。」「、」「，」「）。」會掉到下一行開頭。
 *   標點是公式後面的純文字、不在任何標籤裡，CSS 選不到，只能在公式畫完之後用程式處理。
 *
 * 做法：把「公式最後一段」和「緊接的收尾標點」放進同一個不換行的小框。
 *   KaTeX 把一條行內公式切成好幾段（.base），段與段之間可以換行。本檔只動最後一段：
 *     <span class="mp-tail" style="white-space:nowrap">［最後一段 .base］<span class="mp-p">。</span></span>
 *   前面各段照舊可以換行，長公式在手機上不會被撐出版心；只有「最後一小段＋標點」黏在一起。
 *
 * 為什麼不是在公式外面包一層不換行（12-05 用 Edge 實測過，都擋不住）：
 *   ・外層 nowrap、裡面公式恢復 normal：標點仍會掉（瀏覽器看的是公式最後一段所在那層）；
 *   ・再把最後一段包 nowrap：大多擋住，但行尾放不下時 Edge 仍在 nowrap 裡斷開（$a$；$b$、冒號後接展示型公式）；
 *   ・補 <wbr>、整塊 inline-block：只修到一部分，inline-block 還會讓中長公式不能拆。
 *   標點和最後一段在同一個 nowrap 小框裡，才是一般「字和字之間不換行」，各寬度都擋得住。
 *
 * 標點外觀和原本一樣：.katex 會用 font 簡寫把字體、粗細、斜體、字級換成數學字，
 *   所以 .mp-p 把字體、粗細、斜體設回公式外面那一層的值；字級用「外面字級 ÷ 公式字級」的 em 比例
 *   （不寫死 px，列印或換字級時一樣對）；頁面若把公式另外上色，顏色也設回外面的字色；字距本來就從外面繼承。
 * 不改字：只是把既有的標點文字節點搬進來，沒有新增或刪除任何字元；文字順序仍是「公式、標點」，
 *   選取複製的文字不變。
 * 可重跑：搬過的標點已不在公式後面，再跑一次什麼都不做；同一段跑兩次結果相同。
 * 已知代價：標點搬進 KaTeX 的 .katex-html（aria-hidden），讀屏軟體會唸公式（MathML）但略過這個標點。
 *
 * 用法：
 *   MathPunct.fix(root)   處理 root 底下所有行內公式；回傳這次處理的處數。
 *   載入本檔後會自動：① 包一層 window.renderMathInElement（先照原本畫，再對同一個元素跑 fix）；
 *                     ② DOMContentLoaded／load／字型就緒時對整頁跑一次；
 *                     ③ 監看之後才插進頁面的公式（摺疊展開、教練回答、列印預覽）再跑。
 *   載入順序：放在 auto-render.min.js 之後（defer 也可以）。拿掉本檔，一切回到原狀，不會壞。
 * 第一段（12-05）只寫好本檔，沒有任何正式頁面載入它；掛進共用流程是第二段，等協調通知。
 * 12-08（T-261208-hs06）只改速度、不改結果：一次 fix 先讀後寫（planOne／applyOne、標題也是），
 *   renderMathInElement 畫完的那一塊不再被監看器重掃；全站 133 組＋分段排公式 16 組逐條比對 0 不同。 */
(function () {
  "use strict";
  if (window.MathPunct) return;

  /* 收尾標點：句讀、右括號、右引號、百分號（全形、半形都算），可以好幾個連在一起，如「）。」 */
  var CLOSE = "。、，；：！？）」』〕】〉》．…％,.;:!?)]}%";
  var LEAD = new RegExp("^[" + CLOSE.replace(/[\]\\^-]/g, "\\$&") + "]+");
  var TAIL = "mp-tail", PUNCT = "mp-p", TT = "mp-tt";
  var INLINE = /^(inline|contents)$/;

  function cs(el) {
    try { return (el.ownerDocument.defaultView || window).getComputedStyle(el); } catch (e) { return null; }
  }

  /* 公式後面「緊接」的文字節點：auto-render 會把公式包在一個 <span> 裡，公式又可能在 <b> 等行內小元素的最後，
     所以沒有下一個兄弟時往外找（最多 3 層，只找行內元素，不跨連結、按鈕） */
  function nextText(katex) {
    var node = katex;
    for (var hop = 0; hop < 4; hop++) {
      var nx = node.nextSibling;
      while (nx && nx.nodeType === 3 && nx.nodeValue === "") nx = nx.nextSibling;
      if (nx) return nx.nodeType === 3 ? nx : null;
      var p = node.parentNode;
      if (!p || p.nodeType !== 1 || p === katex.ownerDocument.body) return null;
      var st = cs(p);
      if (!st || !INLINE.test(st.display)) return null;
      if (/^(A|LABEL|BUTTON)$/.test(p.tagName)) return null;
      node = p;
    }
    return null;
  }

  /* 先讀後寫（T-261208-hs06，2026-12-08）：原本每黏好一條就改 DOM，下一條讀計算樣式時瀏覽器就得把整頁樣式重算一次
     （平面向量主講義 49 萬個元素，4 倍降速下讀樣式占 mathpunct 一半時間）。現在一次 fix 分兩輪：
     planOne 只讀（判斷要不要黏、記下外層字體、粗細、斜體、顏色、字級的值），applyOne 只寫（照記下的值黏）。
     判斷條件、寫進去的樣式和原本 glueOne 一字不差；寫的動作只碰「這一條公式自己的 .katex-html」和它後面那個文字節點，
     不會改到別條公式要讀的東西，所以先全部讀完再全部寫，結果和讀一條寫一條相同。 */
  function planOne(katex) {
    if (katex.closest && katex.closest(".katex-display")) return null;
    var html = katex.querySelector(".katex-html");
    if (!html || html.querySelector("." + PUNCT)) return null;
    var text = nextText(katex);
    if (!text) return null;
    var m = LEAD.exec(text.nodeValue);
    if (!m) return null;
    var host = text.parentNode, hs = cs(host), ks = cs(katex);
    if (!hs || !ks) return null;
    if (/^(nowrap|pre)$/.test(hs.whiteSpace)) return null;          /* 外層本來就不換行：不用處理 */

    var last = null;
    for (var c = html.lastElementChild; c; c = c.previousElementSibling) {
      if (c.classList.contains("base")) { last = c; break; }
      if (c.classList.contains(TAIL)) { last = c.querySelector(".base"); break; }
    }
    if (!last) return null;
    return { katex: katex, html: html, text: text, len: m[0].length, last: last,
             ff: hs.fontFamily, fw: hs.fontWeight, fst: hs.fontStyle, hc: hs.color, kc: ks.color, hfs: hs.fontSize, kfs: ks.fontSize };
  }

  function applyOne(g) {
    var katex = g.katex, html = g.html, text = g.text, last = g.last;
    var doc = katex.ownerDocument;
    var tail = last.parentNode;
    if (!(tail.classList && tail.classList.contains(TAIL))) {
      tail = doc.createElement("span");
      tail.className = TAIL;
      tail.style.whiteSpace = "nowrap";
      html.insertBefore(tail, last);
      tail.appendChild(last);
    }
    if (g.len < text.nodeValue.length) text.splitText(g.len);
    var p = doc.createElement("span");
    p.className = PUNCT;
    p.style.fontFamily = g.ff;
    p.style.fontWeight = g.fw;
    p.style.fontStyle = g.fst;
    if (g.hc !== g.kc) p.style.color = g.hc;   /* 有些區塊把公式另外上色（如提示框、灰字說明），標點要跟外面的字同色 */
    var r = parseFloat(g.hfs) / parseFloat(g.kfs);
    if (r > 0 && isFinite(r)) p.style.fontSize = (Math.round(r * 10000) / 10000) + "em";
    p.appendChild(text);
    tail.appendChild(p);
    return 1;
  }

  /* 卡片標題（.callout .co-title 等）是 display:flex：標題裡每個公式都成了獨立的排版項目，
     公式和後面的「：」各自換行（12-05 平面向量「垂直向量與旋轉 90°：…」）。
     只對「含公式的 flex 標題」把標題開頭那段「文字＋公式」包進一個 <span class="mp-tt">（不設任何樣式），
     標題文字就和純文字標題一樣只有一個項目，裡面照一般文字排。
     標題後面另外加的東西（講義教練的小鈕、標籤等有 class 的元素）不包，照舊是自己的項目；沒有公式的標題完全不動。 */
  var TITLE_SEL = ".callout .co-title, .card > h3:first-child, .card > b:first-child";
  var TEXTISH = /^(SPAN|B|I|EM|STRONG|SUB|SUP|SMALL|CODE|U)$/;
  function textish(n) {
    if (n.nodeType === 3) return true;
    if (n.nodeType !== 1 || !TEXTISH.test(n.tagName)) return false;
    return n.className === "" || n.classList.contains("katex");   /* auto-render 包公式的 <span> 沒有 class */
  }
  function wrapTitles(root) {
    var list = [].slice.call(root.querySelectorAll(TITLE_SEL));
    if (root.matches && root.matches(TITLE_SEL)) list.unshift(root);
    var n = 0, todo = [];
    list.forEach(function (t) {
      var first = t.firstChild;
      if (!first || (first.nodeType === 1 && first.classList.contains(TT))) return;
      var run = [], hasMath = false;
      for (var c = first; c && textish(c); c = c.nextSibling) {
        run.push(c);
        if (c.nodeType === 1 && (c.classList.contains("katex") || c.querySelector(".katex"))) hasMath = true;
      }
      if (!hasMath) return;
      var st = cs(t);
      if (!st || !/flex/.test(st.display)) return;
      todo.push([t, first, run]);
    });
    /* 先讀後寫（T-261208-hs06）：上面只讀，這裡才包；包標題不會改到別的標題的 display */
    todo.forEach(function (x) {
      var t = x[0], first = x[1], run = x[2];
      var w = t.ownerDocument.createElement("span");
      w.className = TT;
      t.insertBefore(w, first);
      run.forEach(function (y) { w.appendChild(y); });
      n++;
    });
    return n;
  }

  function fix(root) {
    root = root || document.body;
    if (!root || !root.querySelectorAll) return 0;
    try { wrapTitles(root); } catch (e) {}
    var list = [].slice.call(root.querySelectorAll(".katex"));
    if (root.classList && root.classList.contains("katex")) list.unshift(root);
    var n = 0, plan = [], i;
    for (i = 0; i < list.length; i++) {
      try { var g = planOne(list[i]); if (g) plan.push(g); } catch (e) { /* 單一處失敗不影響其他 */ }
    }
    for (i = 0; i < plan.length; i++) {
      try { n += applyOne(plan[i]); } catch (e) {}
    }
    return n;
  }

  /* ① 包一層 renderMathInElement（auto-render 是 defer 載入，可能比本檔晚定義，用 setter 接） */
  function wrapRender(fn) {
    if (!fn || fn.__mpWrapped) return fn;
    var w = function (el) {
      var r = fn.apply(this, arguments);
      try { skipInside(el); } catch (e) {}
      try { fix(el); } catch (e) {}
      return r;
    };
    w.__mpWrapped = true;
    return w;
  }
  (function hook() {
    var cur = wrapRender(window.renderMathInElement);
    try {
      Object.defineProperty(window, "renderMathInElement", {
        configurable: true, enumerable: true,
        get: function () { return cur; },
        set: function (v) { cur = wrapRender(v); }
      });
    } catch (e) { if (cur) window.renderMathInElement = cur; }
  })();

  /* ② 整頁跑一次 */
  function all() { try { fix(document.body); } catch (e) {} }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", all);
  else all();
  window.addEventListener("load", all);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(all);

  /* ③ 之後才插進頁面的公式（直接用 katex.render 畫的、或整段 innerHTML 換掉的） */
  /* renderMathInElement(el) 畫完會馬上 fix(el)，畫的時候監看器也收到「el 裡面新增了公式」，原本 50 毫秒後又對每條公式的上一層 fix 一次
     （分段排公式時一頁上萬次，一處都黏不到，4 倍降速下約 4.5 秒）。現在畫完先把監看器手上的紀錄取出來，
     el 裡面的丟掉（緊接著的 fix(el) 已涵蓋），el 外面的照舊排進待處理（T-261208-hs06） */
  var skipInside = function () {};
  if (window.MutationObserver) {
    var pend = [], timer = 0;
    var flush = function () {
      timer = 0;
      var roots = pend; pend = [];
      roots.forEach(function (r) {
        if (!r.isConnected) return;
        fix(r.parentNode && r.parentNode.nodeType === 1 ? r.parentNode : r);
      });
    };
    var take = function (recs, inside) {
      for (var i = 0; i < recs.length; i++) {
        var add = recs[i].addedNodes;
        for (var j = 0; j < add.length; j++) {
          var a = add[j];
          if (a.nodeType !== 1 || a.classList.contains(TAIL) || a.classList.contains(PUNCT)) continue;
          if (inside && inside.contains(a)) continue;
          if (a.classList.contains("katex") || (a.querySelector && a.querySelector(".katex"))) pend.push(a);
        }
      }
      if (pend.length && !timer) timer = setTimeout(flush, 50);
    };
    var mo = new MutationObserver(function (recs) { take(recs, null); });
    skipInside = function (el) { if (el && el.nodeType === 1) take(mo.takeRecords(), el); };
    var start = function () { if (document.body) mo.observe(document.body, { childList: true, subtree: true }); };
    if (document.body) start(); else document.addEventListener("DOMContentLoaded", start);
  }

  window.MathPunct = { fix: fix, CLOSE: CLOSE, version: "20261208a" };
})();
