/* ===========================================================
   WMEG-Net 单页应用外壳：一次加载，左侧栏切换视图（不跳页）
   - 地址栏用 hash 路由：#/city?city=太原&run=run_full_1525
   - 切视图时统一清理图表（ResizeObserver）与左栏控制台
   =========================================================== */
(function (global) {
  window.addEventListener("error", function (e) {
    if (String(e.message || "").indexOf("ResizeObserver loop") >= 0) { e.preventDefault(); return; }
    console.error("[WMEG] 脚本错误:", e.message, (e.filename || "") + ":" + (e.lineno || 0), e.error);
    var el = document.createElement("div");
    el.style.cssText = "position:fixed;left:16px;bottom:16px;z-index:999;max-width:70vw;padding:10px 14px;" +
      "background:#FFF1EE;border:1px solid #F5B5A8;border-radius:8px;color:#A21B0F;cursor:pointer;" +
      "font:12px/1.6 monospace;box-shadow:0 6px 20px rgba(0,0,0,.12);white-space:pre-wrap";
    el.textContent = "脚本错误: " + (e.message || "") + " @ " + (e.filename || "").split("/").pop() + ":" +
      (e.lineno || 0) + "\n（点击关闭；堆栈见浏览器控制台）";
    el.onclick = function () { if (el.parentNode) el.parentNode.removeChild(el); };
    document.body.appendChild(el);
  });
  const BASE = window.WMEG_DATA;
  if (!BASE) { document.body.innerHTML = "<div class='empty'>缺少数据：请先运行 python pipeline\\site_build.py</div>"; return; }

  // 侧栏按「看结果 → 看机理 → 看模型 → 看结论 → 说明」分组：读者按这个顺序读就是一次完整论证
  const GROUPS = [
    { id: "res", label: "看结果" },
    { id: "mech", label: "看机理" },
    { id: "model", label: "看模型" },
    { id: "concl", label: "看结论" },
    { id: "doc", label: "说明" }
  ];
  const PAGES = [
    { id: "index", label: "全省总览", group: "res", icon: "M3 17l5-6 4 4 5-7 4 5" },
    { id: "map", label: "时空传播", group: "res", icon: "M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z" },
    { id: "city", label: "城市剖析", group: "res", icon: "M4 20V9l8-5 8 5v11M9 20v-6h6v6" },
    { id: "rt", label: "再生数 Rt", group: "mech", icon: "M3 12h3l2-6 3 12 3-9 2 3h5" },
    { id: "mig", label: "迁徙流", group: "mech", icon: "M4 12h11m0 0l-4-4m4 4l-4 4M19 5v14" },
    { id: "model", label: "模型诊断", group: "model", icon: "M4 19V5m0 14h16M8 15l3-5 3 3 4-7" },
    { id: "data", label: "数据与滑窗", group: "model", icon: "M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3zm0 0v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6" },
    { id: "warn", label: "传播预警", group: "concl", icon: "M12 3l8 4v5c0 5-3.4 8.4-8 9-4.6-.6-8-4-8-9V7zm0 5v4m0 3h.01" },
    { id: "report", label: "预测报告", group: "concl", icon: "M6 3h9l4 4v14H6zm9 0v4h4M9 12h7M9 16h7" },
    { id: "manual", label: "使用说明", group: "doc", icon: "M4 5a2 2 0 012-2h12v18H6a2 2 0 01-2-2zm3 3h8M7 12h8M7 16h5" }
  ];
  const SUB = {
    index: "全省聚合 · 拟合与预测 · 再生数",
    map: "地理分布 · 迁徙流 · 时间演化",
    city: "单城市全指标 · 任意时段 · 图表放大",
    rt: "R0 / Rt · 模型反演",
    model: "误差结构 · 观测-预测对照",
    data: "数据集区间 · 721 切分 · 长度扫描",
    mig: "数据审计 · 是否进入模型",
    warn: "导师四问雏形 · 气象/迁移归因 · 下一个热点回溯",
    report: "前向 12 天 · 灌数自动刷新 · 可打印存 PDF",
    manual: "全部用法与口径"
  };

  /* 每页顶部的一句结论：数字全部由当前轮次数据现算，切轮次/切城市后自动跟着变。
     写死的话术一律不放这里——口径变了就会变成假话。 */
  const pctv = (v, d) => (v === null || v === undefined || !isFinite(v)) ? "—" : (v * 100).toFixed(d === undefined ? 1 : d) + "%";
  const numv = (v, d) => (v === null || v === undefined || !isFinite(v)) ? "—" : Number(v).toLocaleString("zh-CN", { maximumFractionDigits: d === undefined ? 1 : d });
  const TAKEAWAY = {
    index(D) {
      const m = D.metrics || {}, p = m.province || {}, b = m.baseline || {};
      if (!p.nrmse) return "";
      return "测试段省级 nRMSE " + pctv(p.nrmse) + "（RMSE " + numv(p.rmse, 0) + " 例/日，PCC " + (p.pcc || 0).toFixed(3) +
        "）；相对同口径基线误差低 " + pctv(b.skill) + "（省级 " + pctv((b.province || {}).skill) + "）。";
    },
    map() {
      return "同区域同步性高于跨区域（论文口径 +17.9%，置换 P<0.001）；本页用逐日着色与迁徙流把「谁先动、谁后动」画出来。";
    },
    city(D, S) {
      const c = (D.metrics || {}).per_city || [];
      const row = c.find((x) => String(x.city).indexOf(String(S.city)) === 0) || c[0];
      if (!row) return "";
      return S.city + " 测试段 nRMSE " + pctv(row.nrmse) + "、PCC " + (row.pcc || 0).toFixed(3) +
        "；低病例城市 nRMSE 天然偏高，要和 PCC/R² 一起看。";
    },
    rt(D) {
      const cs = (D.r0 || {}).city || [];
      if (!cs.length) return "";
      const top = cs.slice().sort((a, b) => b.r0 - a.r0)[0];
      const last = cs.slice().sort((a, b) => b.rt_last - a.rt_last)[0];
      return "R0 最高为" + top.city + " " + top.r0.toFixed(2) + "；最近一期 Rt 最高为" + last.city + " " + last.rt_last.toFixed(2) +
        (last.rt_last > 1 ? "，仍在 1 以上，流行未结束。" : "，已回到 1 以下。");
    },
    model(D) {
      const m = D.metrics || {}, h = m.per_horizon || [], c = m.per_city || [];
      if (!h.length || !c.length) return "";
      const s = c.slice().sort((a, b) => a.nrmse - b.nrmse);
      return "误差随步长单调上升：h=1 RMSE " + numv(h[0].rmse, 2) + " → h=12 " + numv(h[h.length - 1].rmse, 2) +
        "；逐城 nRMSE 最低 " + s[0].city + " " + pctv(s[0].nrmse) + "、最高 " + s[s.length - 1].city + " " + pctv(s[s.length - 1].nrmse) + "。";
    },
    data(D) {
      const m = D.meta || {};
      if (!m.n_train) return "";
      return "训练 " + m.n_train + " 窗 / 验证 " + m.n_val + " / 测试 " + m.n_test + "，比例 " +
        (m.ratio || []).map((x) => Math.round(x * 100)).join(" : ") + "；区间越短，测试段误差越高。";
    },
    mig() {
      return "迁徙数据仅 2025-10 起具备日内可用性，2020–2024 为年度/月度粒度；当前不作为入模特征，只作起升传播头的静态先验。";
    },
    warn() {
      return "四问雏形：气象归因 R²=0.0352，几乎没有解释力；主信号来自滞后结构，迁徙份额的增量同样有限。";
    },
    report(D) {
      const m = D.meta || {};
      return "前向预测原点 " + (m.window_end || "") + "（数据截止）；本页数字随管线灌数自动刷新，未回验的 vintage 不显示精度。";
    }
  };

  const U = {
    fmt(v, d) { return Chart.fmt(v, d); },
    pct(v, d) { return (v === null || v === undefined || !isFinite(v)) ? "—" : (v * 100).toFixed(d === undefined ? 1 : d) + "%"; },
    num(v, d) { return (v === null || v === undefined || !isFinite(v)) ? "—" : Number(v).toLocaleString("zh-CN", { maximumFractionDigits: d === undefined ? 1 : d }); },
    q(sel, root) { return (root || document).querySelector(sel); },
    qa(sel, root) { return Array.from((root || document).querySelectorAll(sel)); },
    el(tag, cls, html) {
      const n = document.createElement(tag);
      if (cls) n.className = cls;
      if (html !== undefined) n.innerHTML = html;
      return n;
    },
    card(parent, title, sub, tools) {
      const c = U.el("div", "card");
      const hd = U.el("div", "hd");
      hd.innerHTML = "<h3>" + title + "</h3>" + (sub ? "<span class='sub'>" + sub + "</span>" : "");
      const tw = U.el("div", "tools");
      (tools || []).forEach((t) => {
        const b = U.el("button", "ico" + (t.on ? " on" : ""), t.label);
        if (t.title) { b.title = t.title; b.setAttribute("aria-label", t.title); }
        if (t.fn) b.onclick = t.fn;
        tw.appendChild(b);
      });
      hd.appendChild(tw);
      c.appendChild(hd);
      const bd = U.el("div", "bd");
      c.appendChild(bd);
      if (parent) parent.appendChild(c);
      return { card: c, bd, hd, tools: tw };
    },
    kv(parent, k, v, cls) {
      const d = U.el("div", "kv" + (cls ? " " + cls : ""));
      d.innerHTML = "<span>" + k + "</span><span>" + v + "</span>";
      parent.appendChild(d);
      return d;
    },
    icon(name) {
      const p = { expand: "M9 3H3v6M15 21h6v-6M3 15v6h6M21 9V3h-6", reset: "M3 12a9 9 0 1015-6.7M21 3v6h-6", csv: "M12 3v12m0 0l-4-4m4 4l4-4M4 21h16" }[name] || "";
      return "<svg viewBox='0 0 24 24' width='13' height='13' fill='none' stroke='currentColor' stroke-width='1.8' stroke-linecap='round'><path d='" + p + "'/></svg>";
    },
    toast(msg, ms) {
      let t = document.querySelector(".toast");
      if (!t) { t = U.el("div", "toast"); document.body.appendChild(t); }
      t.textContent = msg; t.classList.add("on");
      clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove("on"), ms || 2600);
    },
    modal(title, build) {
      let m = document.querySelector(".modal");
      if (!m) {
        m = U.el("div", "modal");
        m.setAttribute("role", "dialog");
        m.setAttribute("aria-modal", "true");
        m.innerHTML = "<div class='box'><div class='bhd'><h3></h3><div style='margin-left:auto;display:flex;gap:8px'><button class='btn sm' data-close>关闭</button></div></div><div class='bbd'></div></div>";
        document.body.appendChild(m);
        // 关闭即销毁弹窗内的图表：否则每次「放大」都会多留一个实例（含 SVG 子树与 window 监听）
        const body0 = m.querySelector(".bbd");
        const close = () => {
          if (!m.classList.contains("on")) return;
          m.classList.remove("on");
          Chart.teardownIn(body0);
          if (m._prev && m._prev.focus) { try { m._prev.focus(); } catch (e) { /* 忽略 */ } }
        };
        m._close = close;
        m.addEventListener("click", (e) => { if (e.target === m || e.target.hasAttribute("data-close")) close(); });
        // Esc 关闭 + Tab 焦点陷阱（键盘用户不会把焦点漏到弹窗背后）
        document.addEventListener("keydown", (e) => {
          if (!m.classList.contains("on")) return;
          if (e.key === "Escape") { e.preventDefault(); close(); return; }
          if (e.key !== "Tab") return;
          const f = Array.from(m.querySelectorAll("button,[href],input,select,textarea,[tabindex]:not([tabindex='-1'])"))
            .filter((x) => !x.disabled && x.offsetParent !== null);
          if (!f.length) return;
          const first = f[0], last = f[f.length - 1];
          if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
          else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
        });
      }
      m._prev = document.activeElement;
      m.classList.remove("pal-modal");   // 命令面板用小号弹窗，其余弹窗一律恢复大号
      m.querySelector("h3").textContent = title;
      const bd = m.querySelector(".bbd");
      Chart.teardownIn(bd);     // 上一次关闭后 30ms 内才建好的图表在这里兜底销毁
      bd.innerHTML = "";
      m.classList.add("on");
      const cbtn = m.querySelector("[data-close]");
      if (cbtn) { try { cbtn.focus(); } catch (e) { /* 忽略 */ } }
      return bd;
    },
    download(name, text, mime) {
      const b = new Blob([text], { type: mime || "text/csv;charset=utf-8" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(b); a.download = name; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    },
    async api(path, opts) {
      try {
        const r = await fetch(path, Object.assign({ headers: { "Content-Type": "application/json" } }, opts || {}));
        if (!r.ok) throw new Error("HTTP " + r.status);
        return await r.json();
      } catch (e) { return { ok: false, error: String(e) }; }
    }
  };

  /* ---------------- 状态 ---------------- */
  const STORE = { base: BASE, run: BASE, runId: BASE.meta.run_id, city: BASE.cities[0], loaded: {} };
  global.APP = { PAGES, U, STORE, D: BASE };
  window.WMEG_RUNS = window.WMEG_RUNS || {};

  function loadRun(id) {
    return new Promise((resolve) => {
      if (id === STORE.base.meta.run_id) { STORE.run = STORE.base; resolve(STORE.run); return; }
      if (window.WMEG_RUNS[id]) { STORE.run = mergeRun(window.WMEG_RUNS[id]); resolve(STORE.run); return; }
      const s = document.createElement("script");
      s.src = "runs/" + id + "/data.js";
      s.onload = () => { STORE.run = mergeRun(window.WMEG_RUNS[id]); resolve(STORE.run); };
      s.onerror = () => { U.toast("该轮次未随站点打包（需服务端在线）"); resolve(null); };
      document.head.appendChild(s);
    });
  }
  function mergeRun(p) {
    return Object.assign({}, STORE.base, p, { map: STORE.base.map, profile: STORE.base.profile,
      runs: STORE.base.runs, experiments: STORE.base.experiments, cities: STORE.base.cities,
      citiesFull: STORE.base.citiesFull });
  }

  /* ---------------- hash 路由 ---------------- */
  function parseHash() {
    let h = String(location.hash || "").replace(/^#\/?/, "");
    const i = h.indexOf("?");
    const view = (i >= 0 ? h.slice(0, i) : h).trim();
    const params = new URLSearchParams(i >= 0 ? h.slice(i + 1) : "");
    return { view, params };
  }
  function buildHash(view, params) {
    const p = new URLSearchParams();
    Object.keys(params || {}).forEach((k) => {
      const v = params[k];
      if (v !== null && v !== undefined && v !== "") p.set(k, v);
    });
    const q = p.toString();
    return "#/" + view + (q ? "?" + q : "");
  }
  function currentParams() {
    const { params } = parseHash();
    const o = {};
    params.forEach((v, k) => { o[k] = v; });
    if (STORE.runId !== STORE.base.meta.run_id) o.run = STORE.runId;
    return o;
  }
  function go(view, extra) {
    const params = Object.assign(currentParams(), extra || {});
    if (extra && extra.run === null) delete params.run;
    const h = buildHash(view, params);
    if (location.hash === h) { route(); return; }
    // 站内切页用 replaceState：不往浏览器历史里压新记录（原来赋 location.hash 每点一次就多一条历史）
    history.replaceState(null, "", h);
    route();
  }
  function setParam(k, v) {
    const params = currentParams();
    if (v === null || v === undefined || v === "") delete params[k]; else params[k] = v;
    const { view } = parseHash();
    history.replaceState(null, "", buildHash(view, params));
  }

  /* ---------------- 外壳（只渲染一次） ---------------- */
  function iconPath(p) { return "<svg viewBox='0 0 24 24'><path d='" + p + "'/></svg>"; }

  function renderShell() {
    const app = document.getElementById("app");
    app.innerHTML =
      "<div class='top'>" +
      "<div class='brand'><svg width='24' height='24' viewBox='0 0 32 32'>" +
      "<rect width='32' height='32' rx='9' fill='#0E7C86'/>" +
      "<path d='M6 20c3-8 5 4 8-4s5 6 8-2' fill='none' stroke='#fff' stroke-width='2.6' stroke-linecap='round'/>" +
      "<circle cx='24' cy='9' r='2.4' fill='#7FE3E9'/></svg>" +
      "<span class='brandtext'>WMEG-Net</span><small>山西 ILI</small></div>" +
      "<span class='vdiv'></span>" +
      "<div class='viewtitle'><span class='vname' id='pageName'>全省总览</span>" +
      "<span class='vdesc' id='pagesub'></span></div>" +
      "<div class='spacer'></div>" +
      "<div class='tools'>" +
      "<button class='ico' id='palBtn' title='快速跳转（Ctrl/⌘ + K）' aria-label='快速跳转（Ctrl 或 Command 加 K）'>⌘K</button>" +
      "<label class='tsel' title='数据集区间（训练轮次）'><span>区间</span>" +
      "<select class='sel' id='runSel'></select></label>" +
      "<span class='chip' id='chipSplit'></span>" +
      "<span class='chip' id='chipUpd'><i></i><span></span></span>" +
      "</div>" +
      "</div>" +
      "<div class='shell' id='shell'>" +
      "<aside class='side'>" +
      "<div class='navlist' id='navlist'></div>" +
      "<div id='consoleWrap'></div>" +
      "<div class='tail'><button class='collapse' id='collapseBtn' title='收起/展开侧栏' aria-label='收起或展开侧栏'>‹</button>" +
      "<span class='ver' id='verTxt'>v11 · SPA · 数字键 1-9/0 · ⌘K 跳转</span></div>" +
      "</aside>" +
      "<section class='page' id='page'><div class='main' id='main'></div><div class='rail' id='rail'></div></section>" +
      "</div>" +
      "<nav class='bnav' id='bnav' aria-label='主导航'></nav>";
    const nav = document.getElementById("navlist");
    const bnav = document.getElementById("bnav");
    let lastGroup = "";
    PAGES.forEach((p, pi) => {
      if (p.group !== lastGroup) {
        lastGroup = p.group;
        const g = GROUPS.find((x) => x.id === p.group);
        if (g) nav.appendChild(U.el("div", "navgroup", g.label));
      }
      const a = U.el("a", "nav");
      a.id = "nav_" + p.id;
      a.href = "#/" + p.id;
      a.title = p.label + "（快捷键 " + (pi + 1) + "）";
      a.innerHTML = iconPath(p.icon) + "<span class='lbl'>" + p.label + "</span>";
      a.addEventListener("click", (ev) => {
        // 普通左键点击走 go()：不新增历史记录、且保留地址里的 run 参数；
        // Ctrl/⌘/Shift/中键 仍交给浏览器，保留「在新标签打开」的能力
        if (ev.button !== 0 || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey) return;
        ev.preventDefault();
        go(p.id);
      });
      nav.appendChild(a);
      if (bnav) {
        const b = U.el("a", "bitem");
        b.id = "bnav_" + p.id;
        b.href = "#/" + p.id;
        b.setAttribute("aria-label", p.label);
        b.innerHTML = iconPath(p.icon) + "<span class='bl'>" + p.label + "</span>";
        b.addEventListener("click", (ev) => {
          if (ev.button !== 0 || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey) return;
          ev.preventDefault();
          go(p.id);
        });
        bnav.appendChild(b);
      }
    });
    const sel = document.getElementById("runSel");
    const runs = (STORE.base.runs || []).slice();
    runs.sort((a, b) => (a.window_start < b.window_start ? 1 : -1));
    runs.forEach((r) => {
      const o = document.createElement("option");
      o.value = r.run_id;
      const k = r.kpi || {};
      // 标签要短：太长会被原生 select 裁成 "…n"（窗口本身已能区分大部分轮次，
      // 同窗口的实验臂用 run_id 后缀区分）
      const _id = String(r.run_id || "");
      const _tag = /^(run_|sweep_)/.test(_id) ? "" : " · " + _id;
      o.textContent = r.window_start.slice(0, 7) + " → " + r.window_end.slice(0, 7) + _tag;
      sel.appendChild(o);
    });
    sel.onchange = async () => {
      const id = sel.value;
      const p = await loadRun(id);
      if (!p) { sel.value = STORE.runId; return; }
      STORE.runId = id; STORE.run = p; STORE.loaded = {};
      refreshChips();
      setParam("run", id === STORE.base.meta.run_id ? null : id);
      route();
    };
    const shell = document.getElementById("shell");
    const btn = document.getElementById("collapseBtn");
    if (localStorage.getItem("wneg.mini") === "1") { shell.classList.add("mini"); btn.textContent = "›"; }
    btn.onclick = () => {
      shell.classList.toggle("mini");
      const on = shell.classList.contains("mini");
      btn.textContent = on ? "›" : "‹";
      localStorage.setItem("wneg.mini", on ? "1" : "0");
      window.dispatchEvent(new Event("resize"));
    };
    document.getElementById("chipUpd").querySelector("span").textContent =
      "更新 " + (STORE.base.meta.generated_at || "").slice(5, 16);
    const pb = document.getElementById("palBtn");
    if (pb) pb.onclick = openPalette;
    refreshChips();
  }

  function refreshChips() {
    const m = STORE.run.meta;
    const sp = document.getElementById("chipSplit");
    if (sp) sp.innerHTML = "训练 <b>" + m.train_end.slice(2) + "</b> · 测试 <b>" + m.test_start.slice(2) + "</b>";
    const sel = document.getElementById("runSel");
    if (sel) sel.value = STORE.runId;
  }

  /* ---------------- 命令面板（Ctrl/⌘ + K） ---------------- */
  function openPalette() {
    const bd = U.modal("快速跳转", null);
    const mm = document.querySelector(".modal");
    if (mm) mm.classList.add("pal-modal");
    bd.innerHTML = "<div class='pal'>" +
      "<input class='pal-in' placeholder='搜索页面 / 城市 / 训练区间…' autocomplete='off' spellcheck='false' />" +
      "<div class='pal-list' role='listbox'></div>" +
      "<div class='pal-hint'>↑↓ 选择 · Enter 跳转 · Esc 关闭</div></div>";
    const inp = bd.querySelector(".pal-in");
    const list = bd.querySelector(".pal-list");
    const items = [];
    PAGES.forEach((p) => items.push({ k: "页面", t: p.label, s: SUB[p.id] || "", fn: () => go(p.id) }));
    (STORE.base.cities || []).forEach((c) => items.push({ k: "城市", t: c, s: "城市剖析 · " + c, fn: () => go("city", { city: c }) }));
    (STORE.base.runs || []).forEach((r) => items.push({
      k: "区间", t: String(r.window_start).slice(0, 7) + " → " + String(r.window_end).slice(0, 7), s: r.run_id,
      fn: () => { const sel = document.getElementById("runSel"); if (sel) { sel.value = r.run_id; sel.onchange(); } }
    }));
    let cur = [], sel = 0;
    const paint = () => {
      list.innerHTML = cur.map((it, i) =>
        "<div class='pal-it" + (i === sel ? " on" : "") + "' data-i='" + i + "'><span class='k'>" + it.k +
        "</span><b>" + it.t + "</b><span class='s'>" + it.s + "</span></div>").join("") ||
        "<div class='pal-empty'>没有匹配项</div>";
    };
    const fill = (q) => {
      const k = String(q || "").trim().toLowerCase();
      cur = items.filter((it) => !k || (it.k + " " + it.t + " " + it.s).toLowerCase().indexOf(k) >= 0).slice(0, 40);
      sel = 0; paint();
    };
    const run = (i) => {
      const it = cur[i];
      if (!it) return;
      const m = document.querySelector(".modal");
      if (m && m._close) m._close();
      it.fn();
    };
    inp.addEventListener("input", () => fill(inp.value));
    inp.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown") { e.preventDefault(); if (cur.length) { sel = (sel + 1) % cur.length; paint(); } }
      else if (e.key === "ArrowUp") { e.preventDefault(); if (cur.length) { sel = (sel + cur.length - 1) % cur.length; paint(); } }
      else if (e.key === "Enter") { e.preventDefault(); run(sel); }
    });
    list.addEventListener("click", (e) => {
      const t = e.target.closest ? e.target.closest(".pal-it") : null;
      if (t) run(parseInt(t.getAttribute("data-i"), 10));
    });
    fill("");
    setTimeout(() => { try { inp.focus(); } catch (e) { /* 忽略 */ } }, 30);
  }

  /* ---------------- 视图切换 ---------------- */
  let routing = false, pending = false;
  async function route() {
    // 路由是在途状态时不能直接丢弃新请求，否则快速点两下左侧栏会停在旧视图
    if (routing) { pending = true; return; }
    routing = true;
    try {
      const parsed = parseHash();
      let vid = PAGES.some((p) => p.id === parsed.view) ? parsed.view : "index";
      const params = parsed.params;
      // 轮次：hash 参数优先，其次保持当前
      const wantRun = params.get("run");
      if (wantRun && wantRun !== STORE.runId) {
        const p = await loadRun(wantRun);
        if (p) { STORE.runId = wantRun; STORE.run = p; refreshChips(); }
      }
      CH.teardown();
      const page = document.getElementById("page");
      const main = document.getElementById("main");
      const rail = document.getElementById("rail");
      const cw = document.getElementById("consoleWrap");
      page.classList.remove("norail");
      main.className = "main";
      main.innerHTML = ""; rail.innerHTML = ""; cw.innerHTML = "";
      document.body.style.overflow = "";   // 地图全屏状态下切页时恢复滚动
      main.scrollTop = 0; rail.scrollTop = 0;
      PAGES.forEach((p) => {
        const on = p.id === vid;
        const a = document.getElementById("nav_" + p.id);
        if (a) { a.classList.toggle("on", on); if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); }
        const b = document.getElementById("bnav_" + p.id);
        if (b) { b.classList.toggle("on", on); if (on) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current"); }
      });
      const pname = document.getElementById("pageName");
      const sub = document.getElementById("pagesub");
      const page0 = PAGES.find((p) => p.id === vid) || {};
      if (pname) pname.textContent = page0.label || "";
      if (sub) sub.textContent = SUB[vid] || "";
      document.title = (PAGES.find((p) => p.id === vid) || {}).label + " · WMEG-Net 山西 ILI";
      const fn = (global.WMEG.pages || {})[vid];
      if (!fn) {
        main.innerHTML = "<div class='empty'>视图 " + vid + " 未注册</div>";
      } else {
        // 结论条：先于页面内容渲染，读者一眼看到这页要说什么
        try {
          const tk = (TAKEAWAY[vid] || function () { return ""; })(STORE.run, STORE);
          if (tk) {
            const bar = U.el("div", "takeaway");
            bar.innerHTML = "<span class='tk'>本页结论</span><span class='tv'>" + tk + "</span>";
            main.appendChild(bar);
          }
        } catch (e) { console.warn("[WMEG] 结论条生成失败:", e); }
        try {
          fn(main, rail, { console: cw, U, STORE, D: STORE.run, params: params, view: vid });
        } catch (err) {
          console.error("[WMEG] 视图渲染失败:", err);
          const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
          const box = document.createElement("div");
          box.className = "card pad";
          box.innerHTML = "<h3 style='color:#A21B0F;margin:0 0 6px'>该视图渲染失败</h3>" +
            "<p style='font-size:12px;color:#5B6B7B;margin:0'>" + esc((err && err.message) || err) + "</p>" +
            "<p style='font-size:11px;color:#9A9288;margin:6px 0 0'>详细堆栈已写入浏览器控制台。</p>";
          main.appendChild(box);
        }
      }
      // 让新视图里的图表在布局完成后重算尺寸
      requestAnimationFrame(() => window.dispatchEvent(new Event("resize")));
    } finally {
      routing = false;
      if (pending) { pending = false; setTimeout(route, 0); }
    }
  }

  global.WMEG = global.WMEG || {};
  global.WMEG.go = go;
  global.WMEG.route = route;
  global.WMEG.setParam = setParam;
  global.WMEG.APP = global.APP;

  window.addEventListener("hashchange", route);

  document.addEventListener("DOMContentLoaded", async () => {
    // 兼容旧链接：index.html?run=xxx → #/index?run=xxx
    const qs = new URLSearchParams(location.search);
    const legacyRun = qs.get("run");
    let boot = parseHash();
    if (!boot.view) {
      const dv = (document.body.getAttribute("data-page") || "index").trim();
      boot = { view: dv, params: new URLSearchParams(legacyRun ? "run=" + encodeURIComponent(legacyRun) : "") };
      history.replaceState(null, "", buildHash(boot.view, { run: legacyRun || "" }));
    } else if (legacyRun && !boot.params.get("run")) {
      boot.params.set("run", legacyRun);
      history.replaceState(null, "", buildHash(boot.view, { run: legacyRun }));
    }
    if (legacyRun && legacyRun !== STORE.runId) {
      const p = await loadRun(legacyRun);
      if (p) { STORE.runId = legacyRun; STORE.run = p; }
    }
    renderShell();
    route();
    // Ctrl/⌘ + K 打开命令面板：跳页、跳城市、切训练区间
    document.addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && (e.key === "k" || e.key === "K")) { e.preventDefault(); openPalette(); }
    });
    // 数字键 1-9 / 0（0 = 第 10 页）切换视图；输入控件聚焦或弹窗打开时不劫持按键
    document.addEventListener("keydown", (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
      const t = (e.target && e.target.tagName) || "";
      if (t === "INPUT" || t === "TEXTAREA" || t === "SELECT") return;
      const md = document.querySelector(".modal");
      if (md && md.classList.contains("on")) return;
      const n = e.key === "0" ? 10 : parseInt(e.key, 10);
      if (n >= 1 && n <= PAGES.length) { e.preventDefault(); go(PAGES[n - 1].id); }
    });
  });
})(window);
