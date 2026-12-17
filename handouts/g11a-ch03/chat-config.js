/* g11a-ch03 平面向量：講義教練的本章設定與內建講解（2026-11-19 從 assets/handout-chat.js 拆出；老師 11-19「擋，請高中拆檔」）
 * 必須在 handout-chat.js 之前載入。欄位說明見 assets/handout-chat_章設定說明.md。學生看得到的文字不寫課綱碼、不用 emoji。
 * 付費擋法：每條 kb 用「斜線星號 @gate part=N 星號斜線」「斜線星號 @gate end 星號斜線」兩行包起來（一行一個標記）。產品部 tools/gate_build.py
 *   切試閱版時把 part>1 的整塊（連標記）拿掉；沒有標記的部分一律保留。part＝講義第幾節。
 * kbParts＝完整版有條目的節。試閱版少了哪幾節，引擎就把那幾節當鎖住：問到那幾節顯示購買說明，不拿別節的條目頂替。
 * no＝原本第幾條（chat-figs.js 的 HC_KB_FIGS 用它對圖，拿掉前面的條目也不會錯位）。 */
(function () {
  "use strict";
  var TOOLS = [
    { id: "vector/vbasic/向量的表示與加減", n: "向量的表示與加減", branch: "vbasic", prac: "L1.vecOps", pracName: "L1 向量坐標運算與首尾相接" },
    { id: "vector/vbasic/單位向量與方向", n: "單位向量與方向", branch: "vbasic", prac: "L1.triIneqRange", pracName: "L1 向量長度與三角不等式" },
    /* 三角不等式在工具地圖「數與式 → 不等式的估計工具」，內容含向量版（11-05） */
    { id: "equation/estimate/三角不等式（絕對值／向量）", n: "三角不等式（向量長度的範圍）", branch: "estimate", mapHref: "branch.html#d=equation&t=estimate&x=" + encodeURIComponent("三角不等式（絕對值／向量）"), prac: "L1.triIneqRange", pracName: "L1 向量長度與三角不等式" },
    { id: "vector/vbasic/共線判定", n: "共線判定（平行條件）", branch: "vbasic", prac: "L1.parallelCond", pracName: "L1 向量平行與三點共線" },
    { id: "vector/vbasic/分點與係數和定理", n: "分點公式與三點共線係數和定理", branch: "vbasic", prac: "L1.divPoint", pracName: "L1 內分點、外分點與共線係數和" },
    { id: "vector/vbasic/重心的向量式", n: "重心的向量式與面積比", branch: "vbasic", prac: "L1.centroid", pracName: "L1 重心性質與面積比" },
    { id: "vector/vbasic/線性組合與唯一分解", n: "線性組合、斜角坐標與區域面積", branch: "vbasic", prac: "L1.coefRegion", pracName: "L1 線性組合與終點區域面積" },
    { id: "vector/dot/內積的兩種算法", n: "內積的兩種算法（定義與分量）", branch: "dot", prac: "L1.dotCoord", pracName: "L1 內積計算與夾角餘弦" },
    { id: "vector/dot/垂直判定", n: "向量垂直判定（內積為 0）", branch: "dot", prac: "L1.perpCond", pracName: "L1 向量垂直與直線法向量" },
    { id: "vector/dot/夾角的正負判斷", n: "夾角餘弦與正負判斷", branch: "dot", prac: "L1.angleFromDot", pracName: "L1 由內積求夾角與三角形內積" },
    { id: "vector/dot/正射影", n: "正射影向量與正射影長", branch: "dot", prac: "L1.projVec", pracName: "L1 正射影向量與平行垂直分解" },
    { id: "vector/dot/長度與內積的互換", n: "長度平方展開與內積互換", branch: "dot", prac: "L1.minLen", pracName: "L1 長度平方展開與 |ta+b| 極值" },
    { id: "vector/dot/柯西不等式（向量形式）", n: "柯西不等式（向量形式與極值）", branch: "dot", prac: "L1.cauchyCircle", pracName: "L1 柯西不等式求最大最小值" },
    { id: "vector/cross/行列式的幾何意義", n: "二階行列式與三角形面積、外心垂心", branch: "cross", prac: "L1.areaDet", pracName: "L1 二階行列式與三角形面積" }
  ];
  var SEC_META = {  /* 鍵＝講義 h2／h3 的 id；part＝第幾節（鎖頭用） */
    "s1":   { part: 1, title: "第 1 節 向量的基本運算與坐標表示", tool: "vector/vbasic/向量的表示與加減", prac: "L1.vecOps" },
    "s1-1": { part: 1, title: "1-1 向量的定義、表示法與相等向量", tool: "vector/vbasic/向量的表示與加減", prac: "L1.vecOps" },
    "s1-3": { part: 1, title: "1-2 向量的加法與減法", tool: "vector/vbasic/向量的表示與加減", prac: "L1.chain" },
    "s1-4": { part: 1, title: "1-3 係數積、向量的平行與三角不等式", tool: "vector/vbasic/單位向量與方向", prac: "L1.triIneqRange" },
    "s2-1": { part: 1, title: "1-4 向量的坐標表示、長度與基本運算", tool: "vector/vbasic/向量的表示與加減", prac: "L1.vecOps" },
    "s2-3": { part: 1, title: "1-5 兩向量平行的坐標判定", tool: "vector/vbasic/共線判定", prac: "L1.parallelCond" },
    "s2":   { part: 2, title: "第 2 節 向量的線性組合、分點共線與面積比", tool: "vector/vbasic/線性組合與唯一分解", prac: "L1.linComb" },
    "s2-4": { part: 2, title: "2-1 向量的線性組合與唯一分解定理", tool: "vector/vbasic/線性組合與唯一分解", prac: "L1.linComb" },
    "s1-5": { part: 2, title: "2-2 位置向量、分點公式與分點坐標", tool: "vector/vbasic/分點與係數和定理", prac: "L1.divPoint" },
    "s2-5": { part: 2, title: "2-3 三點共線定理與兩線交點問題", tool: "vector/vbasic/分點與係數和定理", prac: "L1.segCoef" },
    "s1-6": { part: 2, title: "2-4 三角形的重心與內心（角平分線）", tool: "vector/vbasic/重心的向量式", prac: "L1.centroid" },
    "s2-6": { part: 2, title: "2-5 由線性組合係數判斷點的位置與面積比", tool: "vector/vbasic/重心的向量式", prac: "L1.weightArea" },
    "s2-reg": { part: 2, title: "2-6 線性組合表示的區域", tool: "vector/vbasic/線性組合與唯一分解", prac: "L1.coefRegion" },
    "s3":   { part: 3, title: "第 3 節 內積與向量的應用", tool: "vector/dot/內積的兩種算法", prac: "L1.dotCoord" },
    "s3-1": { part: 3, title: "3-1 為什麼需要內積", tool: "vector/dot/內積的兩種算法", prac: "L1.dotCoord" },
    "s3-2": { part: 3, title: "3-2 內積的定義與坐標公式", tool: "vector/dot/內積的兩種算法", prac: "L1.dotCoord" },
    "s3-4": { part: 3, title: "3-3 長度與夾角：展開 |a±b|²", tool: "vector/dot/長度與內積的互換", prac: "L1.minLen" },
    "s3-3": { part: 3, title: "3-4 幾何意義：正射影與正射影長", tool: "vector/dot/正射影", prac: "L1.projVec" },
    "s2-7": { part: 3, title: "3-5 用向量觀點重看直線（一）：方向向量與參數式、法向量與點法式", tool: "vector/vbasic/共線判定", prac: "L1.lineParamEq" },
    "s3-line": { part: 3, title: "3-6 用向量觀點重看直線（二）：點到直線的距離、投影點、對稱點與兩直線夾角", tool: "vector/dot/正射影", prac: "L1.projVec" },
    "s3-5": { part: 3, title: "3-7 柯西不等式與向量的極值問題", tool: "vector/dot/柯西不等式（向量形式）", prac: "L1.cauchyCircle" },
    "s3-6": { part: 3, title: "3-8 二階行列式：有向面積與運算性質", tool: "vector/cross/行列式的幾何意義", prac: "L1.areaDet" },
    "s3-7": { part: 3, title: "3-9 面積公式與克拉瑪公式", tool: "vector/cross/行列式的幾何意義", prac: "L1.areaDet" }
  };
  /* 比較係數（1-3、ex1-6、ex1-7 兩組）：第 2 條「共線」和第 13 條「三角不等式」共用。試閱版第 2 條切掉時由第 13 條找到（11-19） */
  var SUB_COEF_CMP = { match: /兩支不平行的向量|係數可以比|p\\,\\vec a\+q\\,\\vec b=\\vec 0/,
    anchors: ["f-coef-cmp"],
    ids: ["ex1-6", "ex1-7", "ex2-7"],
    noExplain: true,
    tool: "vector/vbasic/線性組合與唯一分解", prac: "L1.linComb",
    explain: "① **直覺（兩個不同方向不能互相抵消）**：\n設 $\\vec a,\\vec b$ 是**兩支不平行的非零向量**（例如一支往東、一支往北）。如果「沿 $\\vec a$ 走 $p$ 倍，再沿 $\\vec b$ 走 $q$ 倍」最後回到原點（$p\\vec a+q\\vec b=\\vec 0$），因為往北走的距離不可能靠往東走來抵消，唯一的可能就是**兩步都沒走**：$p=0$ 且 $q=0$。\n② **為什麼（反證法）**：\n如果 $p\\neq 0$，把 $p\\vec a+q\\vec b=\\vec 0$ 移項除以 $p$，會得到 $\\vec a=-\\dfrac{q}{p}\\vec b$。這表示 $\\vec a$ 是 $\\vec b$ 的倍數（兩支平行）或 $\\vec a=\\vec 0$，都跟「$\\vec a,\\vec b$ 是兩支不平行的非零向量」矛盾！所以 $p$ 只能是 $0$，接著 $q\\vec b=\\vec 0$ 也迫使 $q=0$。\n③ **怎麼用（兩邊對齊同一組不平行向量，直接比係數）**：\n只要把等號兩邊都整理成同一組不平行向量 $\\vec a,\\vec b$ 的組合：\n$$x\\vec a+y\\vec b=x'\\vec a+y'\\vec b \\implies (x-x')\\vec a+(y-y')\\vec b=\\vec 0 \\implies x=x',\\ y=y'$$\n例如 $(x-2)\\vec a+(y+1)\\vec b=\\vec 0$，因為 $\\vec a,\\vec b$ 不平行，直接得 $x=2$、$y=-1$。在 $\\triangle ABC$ 中，$\\overrightarrow{AB}$ 與 $\\overrightarrow{AC}$ 就是最常用的一組不平行非零向量。",
    trap: "**比較係數前必檢查的三個陷阱**：\n1. **兩支向量必須「不平行且非零」**：如果 $\\vec a\\parallel\\vec b$，係數就不能直接比！例如 $\\vec b=2\\vec a$ 時，$2\\vec a-\\vec b=\\vec 0$，係數是 $2$ 和 $-1$，並不是 $0$。\n2. **等號兩邊必須先換成「同一組」向量**：例如一邊是 $\\overrightarrow{AB},\\overrightarrow{AC}$，另一邊卻有 $\\overrightarrow{BC}$，不能直接比；要先用 $\\overrightarrow{BC}=\\overrightarrow{AC}-\\overrightarrow{AB}$ 換成只有 $\\overrightarrow{AB},\\overrightarrow{AC}$ 再比。\n3. **移項對齊時注意正負號**：若題目給 $(2x-1)\\vec a = (3-y)\\vec b$，移項是 $(2x-1)\\vec a + (y-3)\\vec b = \\vec 0$，兩邊係數都是 $0$，得 $x=\\frac12$、$y=3$。",
    checkQ: "設 $\\vec a,\\vec b$ 為兩支不平行的非零向量。若 $(2x-4)\\vec a + 3\\vec b = 2\\vec a + (y+1)\\vec b$，則 $(x,y)$ 為何？",
    checkOpts: [
      { t: "$(3, 2)$", ok: true, fb: "對。因為 $\\vec a,\\vec b$ 不平行且非零，兩邊對應係數相等：$2x-4=2\\Rightarrow x=3$，$3=y+1\\Rightarrow y=2$。" },
      { t: "$(2, -1)$", ok: false, fb: "等號右邊不是 $\\vec 0$，而是 $2\\vec a+(y+1)\\vec b$，所以要解 $2x-4=2$ 與 $3=y+1$，得 $(x,y)=(3,2)$。" },
      { t: "條件不足，無法決定", ok: false, fb: "題目已明講 $\\vec a,\\vec b$ 是兩支不平行的非零向量，拆法唯一，可以直接比較係數。" }
    ]
  };
  /* 平行的坐標判定（1-5、ex1-13 那組）：第 10 條「行列式」和第 13 條「三角不等式」共用。試閱版第 10 條切掉時由第 13 條找到（11-19） */
  var SUB_PAR_COORD = { anchors: ["f-par"], ids: ["ex1-13"],
    tool: "vector/vbasic/共線判定", prac: "L1.parallelCond",
    match: /a_1b_2-a_2b_1\s*=\s*0|平行的坐標|分量成比例|交叉相乘/,
    explain: "兩個非零向量平行，就是**一個是另一個的倍數**：$(a_1,a_2)=t(b_1,b_2)$，也就是**分量成比例** $\\dfrac{a_1}{b_1}=\\dfrac{a_2}{b_2}$（兩個比都等於 $t$）。\n例：$(2,6)$ 和 $(1,3)$：$\\dfrac21=\\dfrac63=2$，平行（$(2,6)=2(1,3)$）。\n**有分量是 $0$ 時直接看**：$(0,5)$ 是鉛直的，和它平行的向量 $x$ 分量也一定是 $0$，不用列比例式。\n另一種寫法：比例式交叉相乘就是 $a_1b_2-a_2b_1=0$，3-8 會學到這是二階行列式。",
    why: "若 $(a_1,a_2)=t(b_1,b_2)$，則 $a_1=tb_1$、$a_2=tb_2$，所以 $a_1b_2-a_2b_1=tb_1b_2-tb_2b_1=0$。反過來也成立（證明在附錄）。",
    trap: "**常見錯誤**：\n1. **分量是 $0$ 還硬寫比例式**：$b_1=0$ 時 $\\frac{a_1}{b_1}$ 沒有意義；這時直接看，平行的另一支 $a_1$ 也要是 $0$。\n2. **漏掉反向**：平行包含同向和反向，解出來的值要全部留下。",
    checkQ: "$\\vec a=(k,2)$ 和 $\\vec b=(8,k)$ 平行，$k=$？",
    checkOpts: [{"t":"$\\pm4$","ok":true,"fb":"對。分量成比例 $\\dfrac k8=\\dfrac2k$，$k^2=16$（$k=0$ 時 $(0,2)$ 和 $(8,0)$ 不平行）。"},{"t":"$4$","ok":false,"fb":"$k=-4$ 也可以：$(-4,2)$ 和 $(8,-4)$，$(8,-4)=-2(-4,2)$，反向也是平行。"},{"t":"$\\frac14$","ok":false,"fb":"分量要對應：$x$ 比 $x$、$y$ 比 $y$，$\\dfrac k8=\\dfrac2k$。"}] };
  window.HC_CHAPTER = {
    id: "g11a-ch03",
    title: "高二上 第三章 平面向量",
    defaultKp: "G-05",
    grade: 11, level: "hs", topic: "平面向量", formula: "向量公式",
    mapDomain: "vector",
    frame: { href: "frame.html#05", label: "向量架構卡" },
    diag: "vector",   /* 沒登入時「審閱算式」用引擎內建的向量版本地批改 */
    summary: [
    "高二上第三章「平面向量」，三節：",
    "第 1 節 向量的基本運算與坐標表示：有向線段、向量相等（大小方向都相同）、零向量；加法首尾相接與平行四邊形法、減法「共始點相減＝從減數終點指向被減數終點」；係數積與平行（兩非零向量 a∥b ⇔ 存在唯一非零實數 t 使 a=tb）；三角不等式 ||a|−|b|| ≤ |a+b| ≤ |a|+|b|；向量的坐標表示 AB=B−A、長度與分量運算、兩向量平行的坐標判定（a1b2−a2b1=0，含零向量）。",
    "用語：範例＝本書例題、類題＝範例後的練習；講解以上面這些工具為主，不用課本沒教的定理名稱當主要解法。"
    ],
    tools: TOOLS,
    secMeta: SEC_META,
    /* 導覽有兩份：完整版用後面那份（同名鍵後面的蓋掉前面的，停在分點公式）；試閱版切掉後面那份，只剩這份停在第 1 節 */
    guide: {
    anchorId: "s1-1", sec: "s1-1", secTitle: "平面向量觀念導覽",
    tool: "vector/vbasic/向量的表示與加減", prac: "L1.vecOps",
    sel: "高二上 第三章 平面向量（向量的加減、坐標、平行）",
    ctx: "平面向量第 1 節重點"
    },
    kbParts: [1, 2, 3],
    pracPart: { "L0": 1, "L1.vecOps": 1, "L1.chain": 1, "L1.triIneqRange": 1, "L1.parallelCond": 1, "L1.hexagonLC": 1, "L1.figGridVec": 1, "L1.figHexArrow": 1, "L1.divPoint": 2, "L1.centroid": 2, "L1.collinear": 2, "L1.linComb": 2, "L1.segCoef": 2, "L1.coefRegion": 2, "L1.weightArea": 2, "L1.lineParamEq": 3, "L1.lineParamPt": 3, "L1.dotCoord": 3, "L1.dotLenAngle": 3, "L1.perpCond": 3, "L1.projVec": 3, "L1.angleFromDot": 3, "L1.areaDet": 3, "L1.paraArea": 3, "L1.triDot": 3, "L1.cauchyCircle": 3, "L1.minLen": 3, "L1.detCalc": 3, "L1.orthDecomp": 3, "L1.cauchyLinear": 3, "L1.figGridDot": 3, "L2.paraIntersect": 2, "L2.coefArea": 2, "L2.lineThroughPoint": 2, "L2.regionArea": 2, "L2.cevianIntersect": 2, "L2.midVecBC": 2, "L2.cosFromLen": 3, "L2.projLen": 3, "L2.cauchyEllipse": 3, "L2.detScale": 3, "L2.circleDot": 3, "L2.dotParabola": 3, "L2.orthocenter": 3, "L2.sumRange": 1, "L2.tripleT": 3, "L2.detRowOp": 3, "L2.cevianLen": 3, "L2.perpToAngle": 3, "L2.circumDot": 3, "L2.bisector": 2, "L2.walk": 1, "L2.paramSegment": 3, "L2.paramTwoLines": 3, "L2.figSkewGrid": 2, "L2.figCevian": 2, "L2.figRectDot": 3, "L3.threeDivPts": 2, "L3.isoRightVertex": 3, "L3.cauchyProduct": 3, "L3.lineAngle": 3, "L3.paraFourth": 3, "L3.tripleTInt": 3, "L3.detScaleArea": 3, "L3.hypotenusePts": 3, "L3.areaToVertex": 3, "L3.dotPropsMC": 3, "L3.lenFromAngle": 3, "L3.perpPoint": 3, "L3.forceBalance": 3, "L3.projOnLine": 3, "L3.paraPoint": 1, "L3.equalAngle": 3, "L3.extendToBC": 2, "L3.perpRatio": 3, "L3.figGridLC": 2, "L3.figHexDot": 3, "L3.figDotSign": 3 },   /* 練習本題型屬於講義第幾節（12-02 補 L2、L3；L4 以後是固定題、沒有題型代號；練習本沒有分節，試閱版靠這個判斷鎖不鎖；L0＝先備，算第 1 節） */
    kb: [
    {
      no: 13, part: 1,   /* 原本第 13 條；part＝講義第幾節（gate 試閱版只留第 1 節） */
      /* 三角不等式（2026-11-03 產品部拆出）：原本和正六邊形綁同一條，反白三角不等式卻回正六邊形 */
      match: /三角不等式|\|\\vec a\+\\vec b\|(?!\^)|\\left\|\\vec a\+\\vec b\\right\|(?!\^)|s1-4/,   /* 11-05：後面接 ^2 的是長度平方展開，不是三角不等式 */
      anchors: ["f-tri-ineq"],
      ids: ["ex1-9", "ex1-10"],
      tool: "equation/estimate/三角不等式（絕對值／向量）",   /* 11-05：原掛「單位向量與方向」，框三角不等式時工具標籤配錯 */
      prac: "L1.triIneqRange",
      subs: [
        SUB_COEF_CMP, SUB_PAR_COORD,   /* 第 1 節的兩個共用小條目（試閱版用；完整版先在第 2、10 條找到） */
        { anchors: ["f-tri"], ids: ["ex1-6", "ex1-8"],
          match: /\\parallel|=\s*t\s*\\vec b|係數積|平行向量/,   /* 11-05：框 1-3 的平行充要條件，原本只回三角不等式 */
          tool: "vector/vbasic/共線判定", prac: "L1.parallelCond",
          explain: "**先看小例子**：$\\vec a$ 是往右、長 $2$ 的箭頭。$2\\vec a$ 方向不變、長度變 $4$；$\\frac12\\vec a$ 方向不變、長度變 $1$；$-\\vec a$ 長度不變、方向相反（往左、長 $2$）。這幾支全都在同一條直線的方向上，所以都和 $\\vec a$ **平行**。\n① **係數積 $r\\vec a$ 的大小與方向**：\n- 長度放大 $|r|$ 倍：$|r\\vec a|=|r||\\vec a|$。\n- 方向看 $r$ 的正負：$r>0$ 與 $\\vec a$ **同向**；$r<0$ 與 $\\vec a$ **反向**；$r=0$ 變成**零向量 $\\vec 0$**。\n② **同向單位向量（把向量除以自己的長度）**：\n若 $\\vec a\\neq\\vec 0$，把 $\\vec a$ 縮小成原來的 $\\dfrac{1}{|\\vec a|}$ 倍，長度就剛好變成 $1$：\n$$\\text{與 }\\vec a\\text{ 同向的單位向量} = \\frac{\\vec a}{|\\vec a|}$$\n③ **兩非零向量平行 $\\iff$ 存在唯一非零實數 $t$ 使得 $\\vec a=t\\vec b$**：\n同向（$t>0$）與反向（$t<0$）都算平行！若又有共同起點 $\\overrightarrow{AB}=t\\overrightarrow{AC}$，則 $A,B,C$ **三點共線**。",
          trap: "**常見錯誤**：\n1. **以為平行一定同向**：$\\vec a=-3\\vec b$ 也平行，只是反向。\n2. **忘了排除零向量**：零向量規定與任何向量平行；但寫「$\\vec a\\parallel\\vec b\\iff\\vec a=t\\vec b$」時，必須先確定兩支都是非零向量。\n3. **平行和共線混用**：向量平行不管位置（箭頭可以平移）；$A,B,C$ 三點共線除了 $\\overrightarrow{AB}\\parallel\\overrightarrow{AC}$，還要有共同點 $A$。",
          checkQ: "設 $\\vec a$ 為長度 $5$ 的非零向量，下列敘述何者正確？",
          checkOpts: [
            { t: "$-2\\vec a$ 與 $\\vec a$ 平行且反向，長度為 $10$；$\\dfrac{\\vec a}{5}$ 為與 $\\vec a$ 同向的單位向量", ok: true, fb: "對。$|-2\\vec a|=|-2|\\times 5=10$，負號代表反向；$\\dfrac{\\vec a}{|\\vec a|}=\\dfrac{\\vec a}{5}$ 長度為 $1$。" },
            { t: "$-2\\vec a$ 的長度為 $-10$", ok: false, fb: "向量的長度一定要加絕對值：$|r\\vec a|=|r||\\vec a|=2\\times 5=10$，長度不會是負數。" },
            { t: "$-2\\vec a$ 與 $\\vec a$ 方向相反，所以不平行", ok: false, fb: "向量的平行包含「同向」與「反向」兩種情形，只要在同一個直線方向上都算平行。" }
          ]
        },
        /* 11-28 T-261128-hs2：卡片三條拆出的「係數積的運算性質與平行的判定」卡獨立一小條（稿：產品部 B 11-27） */
        { anchors: ["f-tri-prop"],
          match: /係數積的運算性質|對係數加法的分配律|對向量加法的分配律|平行的充要條件/,
          tool: "vector/vbasic/共線判定", prac: "L1.parallelCond",
          explain: "**先看小例子**：$2(3\\vec a)$ 是先拉成 $3$ 倍再拉成 $2$ 倍，等於一次拉成 $6$ 倍，就是 $6\\vec a$；$2\\vec a+3\\vec a$ 是同方向先走 $2$ 倍再走 $3$ 倍，共 $5\\vec a$。\n① **三條運算律：係數積可以像代數一樣展開、合併**（$\\vec a,\\vec b$ 是任意向量，$r,s$ 是實數）：\n- 結合律 $r(s\\vec a)=(rs)\\vec a$：連續伸縮，倍數相乘。\n- 對係數加法的分配律 $(r+s)\\vec a=r\\vec a+s\\vec a$：同一支向量的倍數可以合併，例如 $3\\vec a-5\\vec a=-2\\vec a$。\n- 對向量加法的分配律 $r(\\vec a+\\vec b)=r\\vec a+r\\vec b$：以 $r=2$ 來看，$\\vec a$、$\\vec b$ 頭接尾排成三角形，第三邊就是 $\\vec a+\\vec b$；兩邊都拉成 $2$ 倍，得到一個放大成 $2$ 倍的相似三角形，第三邊也跟著變 $2$ 倍。\n② **平行的判定**：兩支**非零**向量 $\\vec a\\parallel\\vec b\\iff$ 有唯一的非零實數 $t$ 使 $\\vec a=t\\vec b$；$t>0$ 同向、$t<0$ 反向。$t$ 只有一個：長度比決定 $|t|=\\dfrac{|\\vec a|}{|\\vec b|}$，同向或反向決定正負。\n③ **三點共線**：相異三點 $A,B,C$ 若 $\\overrightarrow{AB}=t\\overrightarrow{AC}$（$t\\neq0$），兩支向量平行，而且都從 $A$ 出發，就落在同一條直線上，所以 $A,B,C$ 三點共線。",
          trap: "**常見錯誤**：\n1. **忘了排除零向量**：「$\\vec a\\parallel\\vec b\\iff\\vec a=t\\vec b$」只談兩支非零向量；$\\vec b=\\vec 0$、$\\vec a\\neq\\vec 0$ 時找不到 $t$，但依本書定義，零向量和任何向量都平行。\n2. **平行和共線混用**：向量平行不管位置（箭頭可以平移）；要推 $A,B,C$ 三點共線，除了 $\\overrightarrow{AB}\\parallel\\overrightarrow{AC}$，還要有共同點 $A$。\n3. **分配律只乘到一項**：$3(\\vec a-2\\vec b)=3\\vec a-6\\vec b$，不是 $3\\vec a-2\\vec b$。",
          checkQ: "化簡 $2(\\vec a-3\\vec b)-3(\\vec a-2\\vec b)$ 的結果是？",
          checkOpts: [
            { t: "$-\\vec a$", ok: true, fb: "對。展開得 $2\\vec a-6\\vec b-3\\vec a+6\\vec b$；$\\vec a$ 的係數 $2-3=-1$，$\\vec b$ 的係數 $-6+6=0$。" },
            { t: "$-\\vec a-12\\vec b$", ok: false, fb: "$-3(\\vec a-2\\vec b)$ 的第二項是 $-3\\times(-2\\vec b)=+6\\vec b$，負負得正。" },
            { t: "$-\\vec a+3\\vec b$", ok: false, fb: "分配律要乘到括號裡每一項：$2(\\vec a-3\\vec b)=2\\vec a-6\\vec b$，不是 $2\\vec a-3\\vec b$。" }
          ] }
      ],
      fig: [{"svg":"<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 325 265\" width=\"325\" height=\"265\" role=\"img\" aria-label=\"走 2 公尺再走 3 公尺\"><defs><pattern id='rcHkbl13' width='7' height='7' patternUnits='userSpaceOnUse' patternTransform='rotate(45)'><rect width='7' height='7' fill='#fde6d8'/><line x1='0' y1='0' x2='0' y2='7' stroke='#eba585' stroke-width='1.3'/></pattern></defs><line stroke-width='1.9' stroke='#1c5fb8' x1=\"63.6\" y1=\"42.8\" x2=\"107.6\" y2=\"42.8\" stroke-linecap=\"round\"/><polygon fill='#1c5fb8' points=\"115.6,42.8 107.6,46.4 107.6,39.2\"/><line stroke-width='1.9' stroke='#1c5fb8' x1=\"115.6\" y1=\"42.8\" x2=\"185.6\" y2=\"42.8\" stroke-linecap=\"round\"/><polygon fill='#1c5fb8' points=\"193.6,42.8 185.6,46.4 185.6,39.2\"/><text fill='#1c5fb8' x=\"89.6\" y=\"34.8\" text-anchor=\"middle\" style=\"font-family:system-ui,'Noto Sans TC',sans-serif;font-size:12.0px\">2</text><text fill='#1c5fb8' x=\"154.6\" y=\"34.8\" text-anchor=\"middle\" style=\"font-family:system-ui,'Noto Sans TC',sans-serif;font-size:12.0px\">3</text><circle fill='#3a2a2e' cx=\"63.6\" cy=\"42.8\" r=\"3.6\"/><text fill='#d9480f' x=\"295.0\" y=\"46.8\" text-anchor=\"end\" style=\"font-family:system-ui,'Noto Sans TC',sans-serif;font-size:12.0px;font-weight:700\">同向：5 公尺</text><line stroke-width='1.9' stroke='#1c5fb8' x1=\"63.6\" y1=\"100.0\" x2=\"107.6\" y2=\"100.0\" stroke-linecap=\"round\"/><polygon fill='#1c5fb8' points=\"115.6,100.0 107.6,103.6 107.6,96.4\"/><line stroke-width='1.9' stroke='#1c5fb8' x1=\"115.6\" y1=\"100.0\" x2=\"115.6\" y2=\"111.7\" style=\"opacity:1\" stroke-linecap=\"round\"/><line stroke-width='1.9' stroke='#1c5fb8' x1=\"115.6\" y1=\"111.7\" x2=\"45.6\" y2=\"111.7\" stroke-linecap=\"round\"/><polygon fill='#1c5fb8' points=\"37.6,111.7 45.6,108.1 45.6,115.3\"/><line stroke-width='3.2' stroke='#d9480f' x1=\"63.6\" y1=\"100.0\" x2=\"37.6\" y2=\"111.7\" style=\"opacity:1\" stroke-dasharray=\"4 3\" stroke-linecap=\"round\"/><text fill='#1c5fb8' x=\"89.6\" y=\"92.0\" text-anchor=\"middle\" style=\"font-family:system-ui,'Noto Sans TC',sans-serif;font-size:12.0px\">2</text><text fill='#1c5fb8' x=\"76.6\" y=\"127.7\" text-anchor=\"middle\" style=\"font-family:system-ui,'Noto Sans TC',sans-serif;font-size:12.0px\">3（折回）</text><circle fill='#3a2a2e' cx=\"63.6\" cy=\"100.0\" r=\"3.6\"/><text fill='#d9480f' x=\"295.0\" y=\"104.0\" text-anchor=\"end\" style=\"font-family:system-ui,'Noto Sans TC',sans-serif;font-size:12.0px;font-weight:700\">折回：1 公尺</text><line stroke-width='1.9' stroke='#1c5fb8' x1=\"63.6\" y1=\"230.0\" x2=\"107.6\" y2=\"230.0\" stroke-linecap=\"round\"/><polygon fill='#1c5fb8' points=\"115.6,230.0 107.6,233.6 107.6,226.4\"/><line stroke-width='1.9' stroke='#1c5fb8' x1=\"115.6\" y1=\"230.0\" x2=\"115.6\" y2=\"160.0\" stroke-linecap=\"round\"/><polygon fill='#1c5fb8' points=\"115.6,152.0 119.2,160.0 112.0,160.0\"/><line stroke-width='3.2' stroke='#d9480f' x1=\"63.6\" y1=\"230.0\" x2=\"115.6\" y2=\"152.0\" style=\"opacity:1\" stroke-dasharray=\"5 3\" stroke-linecap=\"round\"/><polyline stroke-width='1' stroke='#8c7c80' fill='none' points=\"108.6,230.0 108.6,223.0 115.6,223.0\"/><text fill='#1c5fb8' x=\"89.6\" y=\"246.0\" text-anchor=\"middle\" style=\"font-family:system-ui,'Noto Sans TC',sans-serif;font-size:12.0px\">2</text><text fill='#1c5fb8' x=\"125.6\" y=\"191.0\" text-anchor=\"middle\" style=\"font-family:system-ui,'Noto Sans TC',sans-serif;font-size:12.0px\">3</text><text fill='#d9480f' x=\"81.8\" y=\"180.6\" text-anchor=\"end\" style=\"font-family:system-ui,'Noto Sans TC',sans-serif;font-size:12.0px;font-weight:700\">√13</text><circle fill='#3a2a2e' cx=\"63.6\" cy=\"230.0\" r=\"3.6\"/><text fill='#d9480f' x=\"295.0\" y=\"234.0\" text-anchor=\"end\" style=\"font-family:system-ui,'Noto Sans TC',sans-serif;font-size:12.0px;font-weight:700\">轉 90°：√13 ≈ 3.6 公尺</text><text fill='#3a2a2e' x=\"63.6\" y=\"32.8\" text-anchor=\"middle\" style=\"font-family:system-ui,'Noto Sans TC',sans-serif;font-size:11.0px\">起點</text></svg>","cap":"先走 2、再走 3：同向 5、折回 1、轉 90° 是 √13；不管怎麼轉，離起點都在 1 到 5 之間（虛線是離起點的距離）"}],
      explain: "**先看小例子（走路）**：先走 $2$ 公尺，再走 $3$ 公尺，離起點多遠？同方向走是 $5$；走過去又折回來是 $1$；轉 $90^\\circ$ 再走是 $\\sqrt{2^2+3^2}=\\sqrt{13}\\approx3.6$。不管怎麼轉，都在 $1$ 到 $5$ 之間，這就是三角不等式。\n設 $\\vec a$、$\\vec b$ 是平面上任意兩個向量，$|\\vec a|$ 表示 $\\vec a$ 的長度。\n① **幾何意思（三角形兩邊和大於第三邊）**：\n把 $\\vec a$、$\\vec b$ 首尾相接，$\\vec a+\\vec b$ 就是從 $\\vec a$ 的起點連到 $\\vec b$ 的終點。三支向量圍成三角形，三邊長是 $|\\vec a|$、$|\\vec b|$、$|\\vec a+\\vec b|$，所以\n$$\\big||\\vec a|-|\\vec b|\\big|\\le|\\vec a+\\vec b|\\le|\\vec a|+|\\vec b|$$\n右邊是「兩邊和大於第三邊」，左邊是「兩邊差小於第三邊」；三角形壓扁時才會取等號。\n② **兩個等號什麼時候成立**：\n- 右邊 $|\\vec a+\\vec b|=|\\vec a|+|\\vec b|$：$\\vec a$、$\\vec b$ **同向**（首尾相接排成一直線，往同一邊走）。\n- 左邊 $|\\vec a+\\vec b|=\\big||\\vec a|-|\\vec b|\\big|$：$\\vec a$、$\\vec b$ **反向**（走過去又折回來）。\n- 有一個是零向量 $\\vec 0$ 時，兩個等號同時成立。\n③ **怎麼用來求 $|\\vec a+\\vec b|$ 的範圍**：\n只知道兩個長度、不知道夾角時，最大值是長度相加（同向），最小值是長度相減再取絕對值（反向）。係數積也一樣：$2\\vec a$ 的長度是 $2|\\vec a|$，先算出各自的長度再套用。",
      trap: "**三角不等式的常見錯誤**：\n1. 等號條件記反：右邊（長度相加）的等號在兩向量**同向**時成立，左邊（長度相減）的等號在**反向**時成立；有一個是零向量時兩個等號都成立。\n2. 左邊忘了外層的絕對值：$|\\vec a|-|\\vec b|$ 可能是負的，要寫成 $\\big||\\vec a|-|\\vec b|\\big|$，最小值才不會算成負數。\n3. $|\\vec a-\\vec b|$ 的範圍和 $|\\vec a+\\vec b|$ 一樣，都是 $\\big||\\vec a|-|\\vec b|\\big|$ 到 $|\\vec a|+|\\vec b|$，只是等號的同向、反向對調。",
      checkQ: "已知 $|\\vec a|=3$、$|\\vec b|=5$，$\\vec a$ 與 $\\vec b$ 的夾角不知道，則 $|\\vec a+\\vec b|$ 的範圍是什麼？",
      checkOpts: [
        { t: "$2\\le|\\vec a+\\vec b|\\le 8$", ok: true, fb: "對。同向時最長 $3+5=8$，反向時最短 $|3-5|=2$，其他夾角落在中間。" },
        { t: "$-2\\le|\\vec a+\\vec b|\\le 8$", ok: false, fb: "長度不會是負的。左邊要取絕對值：$\\big|3-5\\big|=2$，所以範圍是 $2\\le|\\vec a+\\vec b|\\le 8$。" },
        { t: "$0\\le|\\vec a+\\vec b|\\le 8$", ok: false, fb: "只有兩個向量一樣長時，反向相加才會是 $0$。這裡長度 $3$ 和 $5$ 不同，反向時還剩 $|3-5|=2$。" }
      ],
      followups: [
        { q: "如果改成 |2a−3b|，|a|=5、|b|=3，範圍怎麼求？", a: "設 $\\vec a$、$\\vec b$ 為兩向量。把 $2\\vec a-3\\vec b$ 看成 $2\\vec a$ 加上 $-3\\vec b$，先算兩支的長度：$|2\\vec a|=10$、$|-3\\vec b|=9$。\n套三角不等式：\n$$|10-9|\\le|2\\vec a-3\\vec b|\\le10+9\\implies1\\le|2\\vec a-3\\vec b|\\le19$$\n**最大 $19$**：$2\\vec a$ 和 $-3\\vec b$ 同向，也就是 $\\vec a$、$\\vec b$ **反向**。\n**最小 $1$**：$2\\vec a$ 和 $-3\\vec b$ 反向，也就是 $\\vec a$、$\\vec b$ **同向**。\n驗算：設 $\\vec e$ 為單位向量，同向時 $\\vec a=5\\vec e$、$\\vec b=3\\vec e$，$2\\vec a-3\\vec b=\\vec e$，長度 $1$；反向時 $\\vec b=-3\\vec e$，$2\\vec a-3\\vec b=19\\vec e$，長度 $19$。" },
        { q: "為什麼 |a−b| 的範圍跟 |a+b| 一樣，等號條件卻對調？", a: "設 $\\vec a$、$\\vec b$ 為兩向量。$\\vec a-\\vec b=\\vec a+(-\\vec b)$，而 $|-\\vec b|=|\\vec b|$，長度沒變，所以範圍一樣是 $\\big||\\vec a|-|\\vec b|\\big|$ 到 $|\\vec a|+|\\vec b|$。\n但等號條件是對 $\\vec a$ 和 $-\\vec b$ 說的：\n- $|\\vec a-\\vec b|$ 最大：$\\vec a$ 和 $-\\vec b$ 同向，也就是 $\\vec a$、$\\vec b$ **反向**。\n- $|\\vec a-\\vec b|$ 最小：$\\vec a$ 和 $-\\vec b$ 反向，也就是 $\\vec a$、$\\vec b$ **同向**。\n畫圖看：把 $\\vec a$、$\\vec b$ 畫成同一始點，$\\vec a-\\vec b$ 是兩個終點的連線；同向時兩個終點最近，反向時最遠。\n例：$|\\vec a|=3$、$|\\vec b|=5$，同向時 $|\\vec a-\\vec b|=2$，反向時 $8$。" }
      ]
    },
    {
      no: 14, part: 1,   /* 原本第 14 條；part＝講義第幾節（gate 試閱版只留第 1 節） */
      match: /正六邊形|拆解|首尾相接|s1-1|s1-3/,
      ids: ["ex1-2", "ex1-3", "ex1-4"],
      tool: "vector/vbasic/向量的表示與加減",
      prac: "L1.hexagonLC",
      fig: [{"svg":"<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 380 320\" width=\"380\" height=\"320\" role=\"img\" aria-label=\"正六邊形的拆法\"><defs><pattern id='rcHkbl14' width='7' height='7' patternUnits='userSpaceOnUse' patternTransform='rotate(45)'><rect width='7' height='7' fill='#fde6d8'/><line x1='0' y1='0' x2='0' y2='7' stroke='#eba585' stroke-width='1.3'/></pattern></defs><polygon stroke-width='1.6' stroke='#3a2a2e' fill='#efefef' points=\"70.0,160.0 130.0,263.9 250.0,263.9 310.0,160.0 250.0,56.1 130.0,56.1\" style=\"stroke-linejoin:round\"/><line stroke-width='1' stroke='#8c7c80' x1=\"190.0\" y1=\"160.0\" x2=\"130.0\" y2=\"263.9\" style=\"opacity:1\" stroke-dasharray=\"3 3\" stroke-linecap=\"round\"/><line stroke-width='1' stroke='#8c7c80' x1=\"190.0\" y1=\"160.0\" x2=\"250.0\" y2=\"263.9\" style=\"opacity:1\" stroke-dasharray=\"3 3\" stroke-linecap=\"round\"/><line stroke-width='1' stroke='#8c7c80' x1=\"190.0\" y1=\"160.0\" x2=\"250.0\" y2=\"56.1\" style=\"opacity:1\" stroke-dasharray=\"3 3\" stroke-linecap=\"round\"/><line stroke-width='1' stroke='#8c7c80' x1=\"190.0\" y1=\"160.0\" x2=\"130.0\" y2=\"56.1\" style=\"opacity:1\" stroke-dasharray=\"3 3\" stroke-linecap=\"round\"/><line stroke-width='1.9' stroke='#1c5fb8' x1=\"70.0\" y1=\"160.0\" x2=\"126.0\" y2=\"257.0\" stroke-linecap=\"round\"/><polygon fill='#1c5fb8' points=\"130.0,263.9 122.9,258.8 129.1,255.2\"/><line stroke-width='1.9' stroke='#1c5fb8' x1=\"70.0\" y1=\"160.0\" x2=\"126.0\" y2=\"63.0\" stroke-linecap=\"round\"/><polygon fill='#1c5fb8' points=\"130.0,56.1 129.1,64.8 122.9,61.2\"/><line stroke-width='3.2' stroke='#d9480f' x1=\"70.0\" y1=\"160.0\" x2=\"182.0\" y2=\"160.0\" stroke-linecap=\"round\"/><polygon fill='#d9480f' points=\"190.0,160.0 182.0,163.6 182.0,156.4\"/><line stroke-width='3.2' stroke='#d9480f' x1=\"190.0\" y1=\"160.0\" x2=\"302.0\" y2=\"160.0\" stroke-dasharray=\"5 3\" stroke-linecap=\"round\"/><polygon fill='#d9480f' points=\"310.0,160.0 302.0,163.6 302.0,156.4\"/><text fill='#2b2023' x=\"56.2\" y=\"165.8\" text-anchor=\"middle\" style=\"font-family:system-ui,'Noto Sans TC',sans-serif;font-size:15.0px;font-weight:700\">A</text><text fill='#2b2023' x=\"123.1\" y=\"282.3\" text-anchor=\"middle\" style=\"font-family:system-ui,'Noto Sans TC',sans-serif;font-size:15.0px;font-weight:700\">B</text><text fill='#2b2023' x=\"256.9\" y=\"282.3\" text-anchor=\"middle\" style=\"font-family:system-ui,'Noto Sans TC',sans-serif;font-size:15.0px;font-weight:700\">C</text><text fill='#2b2023' x=\"323.8\" y=\"165.8\" text-anchor=\"middle\" style=\"font-family:system-ui,'Noto Sans TC',sans-serif;font-size:15.0px;font-weight:700\">D</text><text fill='#2b2023' x=\"256.9\" y=\"49.2\" text-anchor=\"middle\" style=\"font-family:system-ui,'Noto Sans TC',sans-serif;font-size:15.0px;font-weight:700\">E</text><text fill='#2b2023' x=\"123.1\" y=\"49.2\" text-anchor=\"middle\" style=\"font-family:system-ui,'Noto Sans TC',sans-serif;font-size:15.0px;font-weight:700\">F</text><circle fill='#3a2a2e' cx=\"190.0\" cy=\"160.0\" r=\"3.4\"/><text fill='#3a2a2e' x=\"190.0\" y=\"149.6\" text-anchor=\"middle\" style=\"font-family:system-ui,'Noto Sans TC',sans-serif;font-size:15.0px;font-weight:700\">O</text><text fill='#1c5fb8' x=\"86.2\" y=\"218.9\" text-anchor=\"middle\" style=\"font-family:system-ui,'Noto Sans TC',sans-serif;font-size:16.1px;font-weight:700\">a</text><text fill='#1c5fb8' x=\"86.2\" y=\"108.0\" text-anchor=\"middle\" style=\"font-family:system-ui,'Noto Sans TC',sans-serif;font-size:16.1px;font-weight:700\">b</text><text fill='#d9480f' x=\"130.0\" y=\"178.4\" text-anchor=\"middle\" style=\"font-family:system-ui,'Noto Sans TC',sans-serif;font-size:13.8px\">a+b</text><text fill='#d9480f' x=\"250.0\" y=\"178.4\" text-anchor=\"middle\" style=\"font-family:system-ui,'Noto Sans TC',sans-serif;font-size:13.8px\">a+b</text></svg>","cap":"正六邊形切成 6 個正三角形：AO＝a+b，再走一次到 D，所以 AD＝2a+2b"}],
      subs: [
        { match: /零向量|\$\\vec ?0\$|方向任意|方向規定為任意/,
          explain: "**零向量**是始點和終點重合的向量，例如 $\\overrightarrow{AA}$，記作 $\\vec 0$。\n長度是 $0$；因為沒有箭頭可看，方向**規定為任意方向**。\n所以零向量和任何向量都算平行；但垂直要看夾角，零向量和其他向量沒有確定的夾角，**不算和任何向量垂直**（依本書定義）：它和誰內積都是 $0$，所以要由內積為 $0$ 說垂直，先確定兩個都不是 $\\vec 0$。",
          trap: "**常見錯誤**：\n1. **把 $\\vec 0$ 寫成數字 $0$**：向量加減的結果是零向量，要寫 $\\vec 0$，例如 $\\vec a+(-\\vec a)=\\vec 0$。\n2. **說「零向量沒有方向」**：依本書定義，零向量的方向**任意**，所以它和每個向量都平行。",
          checkQ: "下列哪一個是零向量？",
          checkOpts: [{"t":"$\\left|\\overrightarrow{AB}\\right|-\\left|\\overrightarrow{BA}\\right|$","ok":false,"fb":"這是兩個長度相減，結果是數字 $0$，不是向量。"},{"t":"$\\overrightarrow{AB}+\\overrightarrow{BA}$","ok":true,"fb":"對。從 $A$ 走到 $B$ 再走回 $A$，總位移是 $\\overrightarrow{AA}=\\vec 0$。"},{"t":"$\\overrightarrow{AB}-\\overrightarrow{BA}$","ok":false,"fb":"$\\overrightarrow{AB}-\\overrightarrow{BA}=\\overrightarrow{AB}+\\overrightarrow{AB}=2\\overrightarrow{AB}$，不是零向量。"}] },
        { match: /單位向量/,
          explain: "**單位向量**就是長度剛好 $1$ 的向量。\n若 $\\vec a\\neq\\vec 0$，要找和 $\\vec a$ 同方向的單位向量，就把 $\\vec a$ 除以自己的長度：$\\dfrac{\\vec a}{\\left|\\vec a\\right|}$（向量除以自己長度）。\n例：若 $|\\vec a|=5$，則 $\\dfrac{\\vec a}{5}$ 長度是 $1$、和 $\\vec a$ 同向；$-\\dfrac{\\vec a}{5}$ 長度也是 $1$、但和 $\\vec a$ 反向。",
          trap: "**常見錯誤**：\n1. **忘了分子是向量、分母是長度**：單位向量本身還是向量，不是數字 $1$。\n2. **題目問「平行的單位向量」漏掉反方向**：平行包含同向和反向，答案有正負兩個 $\\pm\\dfrac{\\vec a}{|\\vec a|}$。",
          checkQ: "已知非零向量 $\\vec a$ 的長度 $|\\vec a|=4$，則與 $\\vec a$ **平行**的單位向量為何？",
          checkOpts: [{"t":"$\\pm\\dfrac{\\vec a}{4}$","ok":true,"fb":"對。除以自身長度 $4$ 後長度變為 $1$，平行包含同向 $+\\frac{\\vec a}{4}$ 與反向 $-\\frac{\\vec a}{4}$。"},{"t":"$\\dfrac{\\vec a}{4}$","ok":false,"fb":"這只有同向的單位向量；題目問「平行」，反向的 $-\\frac{\\vec a}{4}$ 也是。"},{"t":"$\\dfrac{1}{4}$","ok":false,"fb":"$\\frac{1}{4}$ 是純量（數字），單位向量必須是向量 $\\pm\\frac{\\vec a}{4}$。"}] },
        { anchors: ["callout-s1-1-3b"], ids: ["ex1-1"],
          noExplain: true,
          match: /相等向量與反向量|相等向量|大小.{0,6}相等且方向相同|與始點所在的位置無關|自由平移/,
          explain: "① **相等向量（只看大小與方向，不看起點位置）**：\n兩個向量只要**長度相等、方向相同**，不管畫在平面的哪裡，都算同一個向量，記作 $\\vec a=\\vec b$。\n像平行四邊形 $ABCD$ 的對邊，從 $A$ 走到 $B$ 跟從 $D$ 走到 $C$，方向與長度完全一樣，所以 $\\overrightarrow{AB}=\\overrightarrow{DC}$。\n② **反向量（長度相等、方向相反）**：\n與 $\\vec a$ 長度一樣、箭頭指向反方向的向量，記作 $-\\vec a$。\n把有向線段的起點跟終點對調，就是反向量：$$-\\overrightarrow{AB}=\\overrightarrow{BA}$$",
          trap: "**常見錯誤**：\n1. **只看長度相等就寫相等**：平行四邊形兩條對角線就算一樣長（矩形），方向不同也不是相等向量！\n2. **平行四邊形對邊寫反方向**：平行四邊形 $ABCD$（頂點逆時針排列）中，$\\overrightarrow{AB}=\\overrightarrow{DC}$，不是 $\\overrightarrow{CD}$（$\\overrightarrow{CD}=-\\overrightarrow{AB}$）。",
          checkQ: "在平行四邊形 $ABCD$ 中，下列哪一個向量關係正確？",
          checkOpts: [{"t":"$\\overrightarrow{AD}=\\overrightarrow{BC}$ 且 $-\\overrightarrow{AB}=\\overrightarrow{BA}$","ok":true,"fb":"對。對邊 $\\overrightarrow{AD}$ 與 $\\overrightarrow{BC}$ 同向等長；起終點對調就是反向量。"},{"t":"$\\overrightarrow{AB}=\\overrightarrow{CD}$","ok":false,"fb":"繞著頂點 $A\\to B\\to C\\to D$ 看，$\\overrightarrow{AB}$ 與 $\\overrightarrow{CD}$ 方向相反，應該是 $\\overrightarrow{AB}=\\overrightarrow{DC}$。"},{"t":"若 $|\\overrightarrow{AC}|=|\\overrightarrow{BD}|$，則 $\\overrightarrow{AC}=\\overrightarrow{BD}$","ok":false,"fb":"長度相等只保證兩條對角線一樣長，但兩支方向不同，不是相等向量。"}] },
        { match: /反向量|相反向量|分量的符號都會相反/,
          explain: "**反向量**：長度一樣、方向相反，記作 $-\\vec a$。\n最常用的一條：$-\\overrightarrow{AB}=\\overrightarrow{BA}$，把箭頭倒過來就好。\n用坐標看，兩個分量都變號：$\\vec a=(3,5)$，$-\\vec a=(-3,-5)$。斜率倒是不變（$\\frac{-5}{-3}=\\frac53$），因為還在同一條直線方向上，只是箭頭反過來。",
          trap: "**常見錯誤**：\n1. **減法寫錯方向**：$\\overrightarrow{OA}-\\overrightarrow{OB}=\\overrightarrow{BA}$，指向被減數的終點 $A$。\n2. **以為反向量的斜率也變號**：兩個分量同時變號，斜率不變；會變的是內積、分點這些用到方向的計算。",
          checkQ: "$\\overrightarrow{AB}=(2,-1)$，則 $\\overrightarrow{BA}=$？",
          checkOpts: [{"t":"$(2,1)$","ok":false,"fb":"只改了一個分量；反向量兩個分量都要變號。"},{"t":"$(-2,1)$","ok":true,"fb":"對。反過來走，兩個分量都變號。"},{"t":"$(1,-2)$","ok":false,"fb":"分量的位置不會交換，只是變號。"}] },
        { anchors: ["callout-s2-1-11"], ids: ["ex1-12"],
          match: /終點.{0,6}減.{0,6}始點|終點坐標減始點坐標|始點減終點|b_1-a_1|兩點決定的向量坐標/,
          explain: "從 $A$ 走到 $B$ 的向量，坐標是**終點減始點**：$\\overrightarrow{AB}=(b_1-a_1,\\ b_2-a_2)$。\n例：$A(1,2)$、$B(4,7)$，$\\overrightarrow{AB}=(4-1,\\ 7-2)=(3,5)$，意思是往右 $3$、往上 $5$。\n記法：「走到哪」減「從哪出發」。",
          why: "把 $A$、$B$ 都用原點 $O$ 出發的向量表示：$\\overrightarrow{OA}+\\overrightarrow{AB}=\\overrightarrow{OB}$（先走到 $A$，再從 $A$ 走到 $B$）。\n移項得 $\\overrightarrow{AB}=\\overrightarrow{OB}-\\overrightarrow{OA}=(b_1,b_2)-(a_1,a_2)$。",
          trap: "**常見錯誤**：\n1. **寫成始點減終點**：得到的是 $\\overrightarrow{BA}$，兩個分量都差一個負號（斜率不變），後面算分點、內積就跟著錯。\n2. **長度看不出錯**：$\\left|\\overrightarrow{AB}\\right|=\\left|\\overrightarrow{BA}\\right|$，只算長度的題目不會出事，算內積才會。",
          checkQ: "$P(-1,3)$、$Q(2,-1)$，$\\overrightarrow{QP}=$？",
          checkOpts: [{"t":"$(3,-4)$","ok":false,"fb":"這是 $\\overrightarrow{PQ}$。$\\overrightarrow{QP}$ 從 $Q$ 出發，要用 $P$ 減 $Q$。"},{"t":"$(1,2)$","ok":false,"fb":"這是兩點坐標相加；向量要相減。"},{"t":"$(-3,4)$","ok":true,"fb":"對。$\\overrightarrow{QP}$ 的終點是 $P$：$(-1-2,\\ 3-(-1))=(-3,4)$。"}] },
        { anchors: ["callout-s1-3-5"], ids: ["ex1-5"],
          noExplain: true,
          match: /共始點相減|\\overrightarrow\{OA\}-\\overrightarrow\{OB\}|更換起點|拆成共始點|向量加減的兩條常用拆法/,
          explain: "**看到一堆不同起點的向量式，靠這兩招瞬間統一**：\n1. **首尾相接（加法消中間點）**：\n   $$\\overrightarrow{AB}+\\overrightarrow{BC}+\\overrightarrow{CD}=\\overrightarrow{AD}$$\n   前一支的終點接後一支的起點，中間經過誰全都可以消掉，只看最開頭的起點跟最末尾的終點。\n2. **拆成共始點（減法換起點，終點減始點）**：\n   任選一個基準點 $O$（常選題目給的頂點 $A$ 或原點 $O$），把任何向量 $\\overrightarrow{AB}$ 拆成從 $O$ 出發：\n   $$\\overrightarrow{AB} = \\overrightarrow{OB} - \\overrightarrow{OA} \\quad \\text{（後減前：終點減始點）}$$",
          trap: "**常見錯誤**：\n1. **共始點相減方向寫反**：$\\overrightarrow{OA}-\\overrightarrow{OB}$ 是 $\\overrightarrow{BA}$（指向被減數的終點 $A$），不是 $\\overrightarrow{AB}$！\n2. **沒首尾相接就直接消字母**：$\\overrightarrow{AB}+\\overrightarrow{CB}$ 中間都是 $B$，但兩個箭頭都撞進 $B$（不是一進一出），不能消掉！要先把 $+\\overrightarrow{CB}$ 改成 $-\\overrightarrow{BC}$。",
          checkQ: "對平面上任意點 $P,A,B,C$，化簡 $(\\overrightarrow{AB}-\\overrightarrow{CB})+(\\overrightarrow{PC}-\\overrightarrow{PA})$ 的結果為何？",
          checkOpts: [{"t":"$\\overrightarrow{BC}$","ok":false,"fb":"第一括號 $\\overrightarrow{AB}-\\overrightarrow{CB}=\\overrightarrow{AB}+\\overrightarrow{BC}=\\overrightarrow{AC}$；第二括號 $\\overrightarrow{PC}-\\overrightarrow{PA}=\\overrightarrow{AC}$，相加是 $2\\overrightarrow{AC}$。"},{"t":"$2\\overrightarrow{AC}$","ok":true,"fb":"對。$\\overrightarrow{AB}-\\overrightarrow{CB}=\\overrightarrow{AB}+\\overrightarrow{BC}=\\overrightarrow{AC}$，且共始點相減 $\\overrightarrow{PC}-\\overrightarrow{PA}=\\overrightarrow{AC}$，故合為 $2\\overrightarrow{AC}$。"},{"t":"$\\vec 0$","ok":false,"fb":"注意 $\\overrightarrow{PC}-\\overrightarrow{PA}=\\overrightarrow{AC}$（終點 $C$ 減終點 $A$ 指向 $C$），不是 $\\overrightarrow{CA}$。"}] },
        { anchors: ["callout-s1-1-2"],
          match: /純量與向量的區別|只有大小、沒有方向的量稱為純量/,
          explain: "**純量跟向量差在哪裡？就差在「有沒有方向」**：\n- **純量（只有一個數字大小）**：像長度 $5$ 公尺、面積 $12$、溫度 $25^\\circ\\text{C}$、時間 $3$ 秒、速率（每秒走幾公尺）。兩個純量相加就是國中算術：$2+3=5$。\n- **向量（同時有大小和方向）**：像位移（往東走 $3$ 公尺）、速度、力。往東走 $2$ 公尺再往北走 $3$ 公尺，離起點不是 $5$ 公尺，而是斜對角的 $\\sqrt{2^2+3^2}=\\sqrt{13}$ 公尺！\n所以在向量這章，**絕對不能把向量當成純量直接做乘除或比大小**（例如 $\\vec a>\\vec b$ 是沒有意義的，只有長度 $|\\vec a|>|\\vec b|$ 才能比大小）。",
          trap: "**常見錯誤**：\n1. **把向量等式寫成數字 $0$**：$\\overrightarrow{AB}+\\overrightarrow{BA}=\\vec 0$（右邊是零向量，頭上一定要有箭頭），不能寫成 $=0$。\n2. **拿兩個向量直接比大小**：向量有方向，不能寫 $\\vec a > \\vec b$；要比大小一定要加絕對值比長度 $|\\vec a| > |\\vec b|$。",
          checkQ: "下列哪一個量屬於「向量」（同時具有大小與方向）？",
          checkOpts: [
            { t: "從教室往正北方走 $15$ 公尺的「位移」", ok: true, fb: "對。位移同時包含「往正北方（方向）」與「$15$ 公尺（大小）」，是向量。" },
            { t: "操場跑道一圈的「路程（總長度）」$400$ 公尺", ok: false, fb: "路程（長度）只有大小、沒有特定方向，屬於純量。" }
          ] },
        { anchors: ["callout-s1-1-3"],
          noExplain: true,
          match: /有向線段與長度|從點\s*\$?A\$?\s*指向點\s*\$?B\$?\s*的有向線段/,
          explain: "**把抽象的向量畫在紙上，就是一支「有向線段（帶箭頭的線段）」**：\n1. **始點與終點**：從 $A$ 走到 $B$ 記作 $\\overrightarrow{AB}$，$A$ 是**始點（起點）**、$B$ 是**終點（箭頭指的那端）**。\n2. **向量的長度 $|\\overrightarrow{AB}|$**：就是線段 $\\overline{AB}$ 的長度。長度剛好為 $1$ 的向量叫做**單位向量**。\n3. **零向量 $\\vec 0$**：站在原地沒走（始點與終點重合，如 $\\overrightarrow{AA}$），長度 $|\\vec 0|=0$，方向規定為**任意方向**。",
          trap: "**常見錯誤**：\n1. **$\\overrightarrow{AB}$ 與 $\\overrightarrow{BA}$ 長度一樣，但不是同一個向量**：兩支方向相反（$\\overrightarrow{BA}=-\\overrightarrow{AB}$）；只有加上絕對值比長度時，$|\\overrightarrow{AB}|=|\\overrightarrow{BA}|$ 才相等。\n2. **以為零向量沒有方向**：零向量的方向規定為「任意方向」，所以零向量與任意向量都平行。",
          checkQ: "設平面上 $A,B$ 兩點距離 $\\overline{AB}=5$，下列敘述何者正確？",
          checkOpts: [
            { t: "$|\\overrightarrow{AB}|=|\\overrightarrow{BA}|=5$，且 $\\overrightarrow{AB}+\\overrightarrow{BA}=\\vec 0$", ok: true, fb: "對。兩支反向量長度都是 $\\overline{AB}=5$，從 $A$ 走到 $B$ 再走回 $A$ 為零向量 $\\overrightarrow{AA}=\\vec 0$。" },
            { t: "$\\overrightarrow{AB}=\\overrightarrow{BA}$", ok: false, fb: "$\\overrightarrow{AB}$ 與 $\\overrightarrow{BA}$ 方向相反，是反向量（$\\overrightarrow{AB}=-\\overrightarrow{BA}$），不是相等向量。" }
          ] },
        { anchors: ["callout-s1-3-4"],
          match: /向量的加法與減法定義|三角形法與平行四邊形法/,
          explain: "① **向量的加法（兩種畫法，結果是同一支）**：\n- **三角形法（頭接尾，適合連加）**：先走 $\\overrightarrow{AB}$，再從 $B$ 接著走 $\\overrightarrow{BC}$，總位移就是直接從起點 $A$ 指到終點 $C$ 的 $\\overrightarrow{AC}$。\n- **平行四邊形法（共始點，適合看合力）**：兩支都從 $A$ 出發（$\\overrightarrow{AB}$ 與 $\\overrightarrow{AD}$），以它們為鄰邊畫平行四邊形 $ABCD$，因為對邊 $\\overrightarrow{BC}=\\overrightarrow{AD}$，所以從 $A$ 出發的對角線 $\\overrightarrow{AC}$ 就是 $\\overrightarrow{AB}+\\overrightarrow{AD}$！\n② **向量的減法（加上反向量＝共始點時「終點減始點」）**：\n$$\\overrightarrow{OA}-\\overrightarrow{OB} = \\overrightarrow{OA}+(-\\overrightarrow{OB}) = \\overrightarrow{OA}+\\overrightarrow{BO} = \\overrightarrow{BO}+\\overrightarrow{OA} = \\overrightarrow{BA}$$\n把兩支移到同一個起點 $O$，相減就是**連接兩個終點，箭頭指向「被減數（前面那支）」的終點 $A$**！",
          trap: "**平行四邊形兩條對角線誰是加、誰是減？**\n在平行四邊形 $ABCD$ 中，從 $A$ 出發的兩鄰邊是 $\\overrightarrow{AB}$、$\\overrightarrow{AD}$：\n- **過起點 $A$ 的對角線**是相加：$\\overrightarrow{AC}=\\overrightarrow{AB}+\\overrightarrow{AD}$；\n- **不過 $A$ 的另一條對角線**是相減：$\\overrightarrow{DB}=\\overrightarrow{AB}-\\overrightarrow{AD}$（指向被減數的終點 $B$）、$\\overrightarrow{BD}=\\overrightarrow{AD}-\\overrightarrow{AB}$（指向 $D$）。",
          checkQ: "在平行四邊形 $ABCD$ 中，設 $\\overrightarrow{AB}=\\vec a$、$\\overrightarrow{AD}=\\vec b$，則兩條對角線向量 $\\overrightarrow{AC}$ 與 $\\overrightarrow{DB}$ 分別為何？",
          checkOpts: [
            { t: "$\\overrightarrow{AC}=\\vec a+\\vec b$，$\\overrightarrow{DB}=\\vec a-\\vec b$", ok: true, fb: "對。過共同起點 $A$ 的對角線 $\\overrightarrow{AC}=\\vec a+\\vec b$；共始點相減 $\\overrightarrow{DB}=\\overrightarrow{AB}-\\overrightarrow{AD}=\\vec a-\\vec b$（指向被減數終點 $B$）。" },
            { t: "$\\overrightarrow{AC}=\\vec a+\\vec b$，$\\overrightarrow{DB}=\\vec b-\\vec a$", ok: false, fb: "$\\vec b-\\vec a=\\overrightarrow{AD}-\\overrightarrow{AB}=\\overrightarrow{BD}$（指向 $D$）；題目問的是 $\\overrightarrow{DB}$（指向 $B$），應為 $\\vec a-\\vec b$。" }
          ] },
        { anchors: ["callout-s2-1-10"], ids: ["ex1-11", "ctx2-1"],
          match: /向量的坐標表示、長度與基本運算|往右走幾格、往上走幾格/,
          explain: "**把向量的起點移到原點 $O(0,0)$，終點落在哪，那個點的坐標就是向量的坐標！**\n設 $\\vec a=(a_1,a_2)$、$\\vec b=(b_1,b_2)$：\n1. **幾何意思**：$a_1$ 是水平位移（正往右、負往左），$a_2$ 是鉛直位移（正往上、負往下）。\n2. **長度 $|\\vec a|$**：由畢氏定理得 $|\\vec a|=\\sqrt{a_1^2+a_2^2}$。\n3. **加減與係數積（x 分量跟 x 分量算、y 分量跟 y 分量算）**：\n   $$\\vec a\\pm\\vec b=(a_1\\pm b_1,\\ a_2\\pm b_2), \\qquad r\\vec a=(ra_1,\\ ra_2)$$\n有了坐標之後，第 1 節要畫圖才能看的向量加減與平行，全部變成國中就會的代數加減！",
          trap: "**常見錯誤**：\n1. **算長度時負號平方寫成負的**：$|(-3,4)|=\\sqrt{(-3)^2+4^2}=\\sqrt{9+16}=5$，平方項永遠 $\\ge 0$，不要寫成 $\\sqrt{-9+16}$。\n2. **把點坐標跟向量坐標搞混**：若題目給 $A(1,2),B(4,6)$，$\\overrightarrow{AB}$ 的坐標要先用「終點減始點」算 $(4-1,6-2)=(3,4)$，不是直接拿 $A$ 或 $B$ 當 $\\overrightarrow{AB}$。",
          checkQ: "設 $\\vec a=(2, -1)$、$\\vec b=(-1, 3)$，則 $|2\\vec a + \\vec b|$ 的值為何？",
          checkOpts: [
            { t: "$\\sqrt{10}$", ok: true, fb: "對。先算坐標：$2\\vec a+\\vec b=(4,-2)+(-1,3)=(3,1)$，再算長度 $\\sqrt{3^2+1^2}=\\sqrt{10}$。" },
            { t: "$2\\sqrt{5}+\\sqrt{10}$", ok: false, fb: "要先算出合向量 $2\\vec a+\\vec b=(3,1)$ 再取長度，不能把兩支向量的長度直接相加！" }
          ] },
        /* 11-28 T-261128-hs2：卡片三條拆出的「向量加法的運算性質」卡獨立一小條（稿：產品部 B 11-27） */
        { anchors: ["callout-s1-3-4b"],
          match: /向量加法的運算性質|加法單位元素|加法反元素/,
          explain: "**先看小例子**：$\\vec a$ 往右 $2$、$\\vec b$ 往上 $1$。先走 $\\vec a$ 再走 $\\vec b$，和先走 $\\vec b$ 再走 $\\vec a$，最後停在同一點，這就是交換律。\n① **交換律 $\\vec a+\\vec b=\\vec b+\\vec a$**：平行四邊形 $ABCD$ 中 $\\overrightarrow{AB}=\\overrightarrow{DC}=\\vec a$、$\\overrightarrow{AD}=\\overrightarrow{BC}=\\vec b$。走 $A\\to B\\to C$ 是 $\\vec a+\\vec b$，走 $A\\to D\\to C$ 是 $\\vec b+\\vec a$，兩條路都從 $A$ 到 $C$，所以相等。\n② **結合律 $(\\vec a+\\vec b)+\\vec c=\\vec a+(\\vec b+\\vec c)$**：設 $\\vec a=\\overrightarrow{AB}$、$\\vec b=\\overrightarrow{BC}$、$\\vec c=\\overrightarrow{CD}$，三段頭接尾。先合併前兩段是 $\\overrightarrow{AC}+\\overrightarrow{CD}$，先合併後兩段是 $\\overrightarrow{AB}+\\overrightarrow{BD}$，結果都是 $\\overrightarrow{AD}$，只看起點和終點。所以連加時括號可以拿掉；再配合交換律，順序也可以隨意調。\n③ **零向量 $\\vec 0$（加法單位元素）**：原地不動，加在前面或後面位置都不變：$\\vec a+\\vec 0=\\vec 0+\\vec a=\\vec a$。\n④ **相反向量 $-\\vec a$（加法反元素）**：長度和 $\\vec a$ 一樣、方向相反，走過去再走回來：$\\overrightarrow{AB}+\\overrightarrow{BA}=\\overrightarrow{AA}=\\vec 0$，所以 $\\vec a+(-\\vec a)=\\vec 0$。",
          trap: "**常見錯誤**：\n1. **把向量相加當成長度相加**：$|\\vec a+\\vec b|$ 一般不等於 $|\\vec a|+|\\vec b|$。例：$\\vec a$ 往右 $3$、$\\vec b$ 往上 $4$，$\\vec a+\\vec b$ 長 $5$，不是 $7$。交換律、結合律講的是向量本身，不是長度。\n2. **把 $\\vec a+(-\\vec a)$ 寫成數字 $0$**：結果是零向量 $\\vec 0$（要有箭頭），不是實數 $0$。\n3. **以為減法也能交換**：$\\vec a-\\vec b$ 和 $\\vec b-\\vec a$ 方向相反，例如 $\\overrightarrow{OA}-\\overrightarrow{OB}=\\overrightarrow{BA}$，$\\overrightarrow{OB}-\\overrightarrow{OA}=\\overrightarrow{AB}$。",
          checkQ: "化簡 $\\overrightarrow{AB}+\\overrightarrow{CD}+\\overrightarrow{BC}$ 的結果是？",
          checkOpts: [
            { t: "$\\overrightarrow{AD}$", ok: true, fb: "對。用交換律換順序成 $\\overrightarrow{AB}+\\overrightarrow{BC}+\\overrightarrow{CD}$，頭接尾，中間的 $B$、$C$ 消掉，得 $\\overrightarrow{AD}$。" },
            { t: "$\\overrightarrow{AC}$", ok: false, fb: "只合併了 $\\overrightarrow{AB}+\\overrightarrow{BC}=\\overrightarrow{AC}$，還要再加 $\\overrightarrow{CD}$，得 $\\overrightarrow{AD}$。" },
            { t: "$\\vec 0$", ok: false, fb: "四個點沒有繞回起點；頭接尾排好後是從 $A$ 走到 $D$。" }
          ] },
        /* 11-28 T-261128-hs2：卡片三條拆出的「向量的坐標表示」卡獨立一小條 */
        { anchors: ["callout-s2-1-10a"],
          match: /位置向量與坐標表示/,
          explain: "**先看小例子**：從點 $(1,2)$ 指向點 $(4,4)$ 的向量，往右走 $4-1=3$、往上走 $4-2=2$。把始點平移到原點 $O$，終點就落在 $(3,2)$，所以這個向量記成 $(3,2)$。\n① **向量的坐標＝始點放在原點時，終點的坐標**：把 $\\vec a$ 平移，使始點在原點 $O(0,0)$，終點落在點 $P(a_1,a_2)$，就記 $\\vec a=(a_1,a_2)$。\n② **兩個分量**：$a_1$ 叫 $x$ 分量，是水平走多少（正往右、負往左）；$a_2$ 叫 $y$ 分量，是鉛直走多少（正往上、負往下）。\n③ **向量坐標只記「怎麼走」，不記「從哪裡出發」**：從 $(0,0)$ 到 $(3,2)$、從 $(1,2)$ 到 $(4,4)$、從 $(-2,5)$ 到 $(1,7)$，三支箭頭畫在不同位置，但都是往右 $3$、往上 $2$，坐標都是 $(3,2)$，是同一個向量。",
          trap: "**常見錯誤**：\n1. **把終點的坐標直接當成向量的坐標**：從 $A(1,2)$ 指向 $B(4,4)$ 的向量不是 $(4,4)$；始點不在原點，要先把始點搬到原點，得 $(4-1,\\ 4-2)=(3,2)$。只有始點本來就在原點時，終點坐標才直接是向量坐標，例如從 $O$ 指向 $B$ 的向量是 $(4,4)$。\n2. **減反了**：寫成 $(1-4,\\ 2-4)=(-3,-2)$ 就變成從 $B$ 指向 $A$，方向相反。",
          checkQ: "從點 $(2,-1)$ 指向點 $(-1,3)$ 的向量，坐標是？",
          checkOpts: [
            { t: "$(-3,4)$", ok: true, fb: "對。往右走 $-1-2=-3$（往左 $3$）、往上走 $3-(-1)=4$；把始點搬到原點，終點落在 $(-3,4)$。" },
            { t: "$(3,-4)$", ok: false, fb: "減反了，這是從 $(-1,3)$ 指向 $(2,-1)$ 的向量，方向相反。" },
            { t: "$(-1,3)$", ok: false, fb: "這是終點的坐標。始點 $(2,-1)$ 不在原點，要先把始點搬到原點：$(-1-2,\\ 3-(-1))=(-3,4)$。" }
          ] }
      ],
      explain: "**先看小例子（走路）**：從家 $A$ 走到學校 $B$ 是 $(2,1)$，再從學校走到超商 $C$ 是 $(1,3)$，從家直接看超商就是 $(3,4)$，中間經過哪裡不重要。減法：$\\overrightarrow{OA}=(1,1)$、$\\overrightarrow{OB}=(4,3)$，$\\overrightarrow{OB}-\\overrightarrow{OA}=(3,2)$，正是從 $A$ 走到 $B$。\n① **向量加減的兩個要點**：\n- **加法（首尾相接，中間的點消掉）**：$\\overrightarrow{AB}+\\overrightarrow{BC}+\\overrightarrow{CD}=\\overrightarrow{AD}$。\n- **減法（共始點時，終點減始點）**：$\\overrightarrow{OB}-\\overrightarrow{OA}=\\overrightarrow{AB}$，箭頭指向被減數的終點 $B$。\n② **正六邊形 $ABCDEF$ 的拆法**：\n設中心為 $O$，正六邊形可以切成 6 個全等的正三角形。取 $\\vec a=\\overrightarrow{AB}$、$\\vec b=\\overrightarrow{AF}$：\n- 中心：$\\overrightarrow{AO}=\\vec a+\\vec b$，所以 $\\overrightarrow{AD}=2\\vec a+2\\vec b$。\n- 旁邊的邊：$\\overrightarrow{BC}=\\overrightarrow{AO}=\\vec a+\\vec b$，所以 $\\overrightarrow{AC}=\\overrightarrow{AB}+\\overrightarrow{BC}=2\\vec a+\\vec b$；其他頂點用同樣方法寫出。",
      trap: "**向量加減的常見錯誤**：\n1. $\\overrightarrow{OA}-\\overrightarrow{OB}$ 是 $\\overrightarrow{BA}$（從 $B$ 指向 $A$），不是 $\\overrightarrow{AB}$。\n2. 首尾相接才能把中間的點消掉：$\\overrightarrow{AB}+\\overrightarrow{CB}$ 不是 $\\overrightarrow{AC}$，要先把 $\\overrightarrow{CB}$ 改寫成 $-\\overrightarrow{BC}$。",
      checkQ: "在正六邊形 $ABCDEF$ 中，設 $\\overrightarrow{AB}=\\vec a$、$\\overrightarrow{AF}=\\vec b$，則對角線向量 $\\overrightarrow{FC}$ 用 $\\vec a,\\vec b$ 表示為何？",
      checkOpts: [
        { t: "$2\\vec a$", ok: true, fb: "對。$\\overline{FC}$ 穿過中心 $O$，$\\overrightarrow{FO}$、$\\overrightarrow{OC}$ 都和 $\\overrightarrow{AB}$ 平行同向、一樣長，所以 $\\overrightarrow{FC}=\\vec a+\\vec a=2\\vec a$。也可以用 $\\overrightarrow{FC}=\\overrightarrow{AC}-\\overrightarrow{AF}=(2\\vec a+\\vec b)-\\vec b$ 驗算。" },
        { t: "$\\vec a + \\vec b$", ok: false, fb: "$\\vec a+\\vec b$ 是 $\\overrightarrow{AO}$，從 $A$ 走到中心而已。$\\overrightarrow{FC}$ 雖然也穿過中心，但方向和 $\\overrightarrow{AB}$ 一樣，長度是邊長的 $2$ 倍，答案是 $2\\vec a$。" }
      ],
      followups: [
        { q: "那正六邊形的 AC 向量跟 AE 向量分別怎麼表示？", a: "正六邊形 $ABCDEF$ 中心為 $O$，設 $\\vec a=\\overrightarrow{AB}$、$\\vec b=\\overrightarrow{AF}$，已知 $\\overrightarrow{AO}=\\vec a+\\vec b$。\n**$\\overrightarrow{AC}$**：$\\overrightarrow{BC}$ 和 $\\overrightarrow{AO}$ 平行且等長，$\\overrightarrow{BC}=\\vec a+\\vec b$，所以 $\\overrightarrow{AC}=\\overrightarrow{AB}+\\overrightarrow{BC}=2\\vec a+\\vec b$。\n**$\\overrightarrow{AE}$**：同理 $\\overrightarrow{FE}=\\overrightarrow{AO}=\\vec a+\\vec b$，所以 $\\overrightarrow{AE}=\\overrightarrow{AF}+\\overrightarrow{FE}=\\vec a+2\\vec b$。\n兩式剛好把 $\\vec a$、$\\vec b$ 的角色對調，因為 $C$ 和 $E$ 對直線 $AD$ 左右對稱。\n驗算：$\\overline{CE}$ 的中點 $M$ 滿足 $\\overrightarrow{AM}=\\frac{1}{2}(\\overrightarrow{AC}+\\overrightarrow{AE})=\\frac{3}{2}(\\vec a+\\vec b)=\\frac{3}{4}\\overrightarrow{AD}$，$M$ 落在對角線 $\\overline{AD}$ 上，符合左右對稱。" },
        { q: "在方格紙或斜格紙上怎麼直接數格子做向量加減？", a: "**方格紙**：向量寫成（往右走幾格, 往上走幾格），往左、往下記負數。例：$\\overrightarrow{AB}=(3,1)$、$\\overrightarrow{BC}=(-1,2)$，首尾相接相加 $\\overrightarrow{AC}=(2,3)$。\n減法：$\\overrightarrow{OB}-\\overrightarrow{OA}=\\overrightarrow{AB}$，就是從 $A$ 數到 $B$。\n**斜格紙**：兩個格線方向就是兩支不平行的向量 $\\vec u$、$\\vec v$（不一定垂直），向量寫成「沿 $\\vec u$ 走幾格、沿 $\\vec v$ 走幾格」，加減一樣各自相加減。\n例：正六邊形放在正三角形網格上，取 $\\vec a=\\overrightarrow{AB}$、$\\vec b=\\overrightarrow{AF}$ 當兩個格線方向，從 $A$ 到 $C$ 是沿 $\\vec a$ 走 $2$ 格、沿 $\\vec b$ 走 $1$ 格，$\\overrightarrow{AC}=2\\vec a+\\vec b$。\n注意：只能沿著格線方向走；斜格的「一格」長度和角度要看 $\\vec u$、$\\vec v$，不能當成直角坐標來算長度。" }
      ]
    },
    ]
  };
})();
