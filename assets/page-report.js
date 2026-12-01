/* 预测报告 · 灌入新数据后由 pipeline/step5_report.py 生成 assets/data-report.js
   本页渲染未来 12 天前向预测：全省概览 / 分城市表 / 下一城起升风险 / 口径与局限；支持打印存 PDF 与下载 Markdown */
(function (global) {
  const W = (global.WMEG = global.WMEG || {});
  W.pages = W.pages || {};
  const f1 = (v) => (v === null || v === undefined || !isFinite(v)) ? "—" : Number(v).toFixed(1);
  const f3 = (v) => (v === null || v === undefined || !isFinite(v)) ? "—" : Number(v).toFixed(3);
  const pct = (v) => (v === null || v === undefined || !isFinite(v)) ? "—" : (v > 0 ? "+" : "") + Number(v).toFixed(1) + "%";
  const md = (d) => String(d || "").slice(5);
  function spark(vals, w, h, color) {
    const mx = Math.max.apply(null, vals.concat([1e-9]));
    const n = vals.length;
    const pts = vals.map((v, i) => [(i / Math.max(1, n - 1)) * (w - 6) + 3, h - 4 - (v / mx) * (h - 10)]);
    const line = pts.map((p) => p[0].toFixed(1) + "," + p[1].toFixed(1)).join(" ");
    let im = 0; vals.forEach((v, i) => { if (v > vals[im]) im = i; });
    return "<svg viewBox='0 0 " + w + " " + h + "' style='width:" + w + "px;height:" + h + "px;display:block'>" +
      "<polyline points='" + line + "' fill='none' stroke='" + color + "' stroke-width='1.6' stroke-linejoin='round'/>" +
      "<circle cx='" + pts[im][0].toFixed(1) + "' cy='" + pts[im][1].toFixed(1) + "' r='2.2' fill='" + color + "'/></svg>";
  }
  function toMarkdown(R) {
    const L = [];
    L.push("# WMEG-Net 预测报告 · 数据截止 " + R.meta.data_end);
    L.push("");
    L.push("- 生成时间：" + R.meta.generated_at + "；预测原点：" + R.meta.origin_date + "；步长：" + R.meta.horizon + " 天");
    L.push("- 模型：" + R.meta.model_tag + "（γ=" + R.meta.gamma + "，seeds=" + R.meta.seeds + "，窗口=" + R.meta.window + " 天）");
    L.push("- 未来气象口径：" + R.meta.weather_mode + "；测试段内部精度 RMSE=" + f3(R.meta.kpi.rmse) + " / PCC=" + f3(R.meta.kpi.pcc) + "（供复核，非本次预测置信度）");
    L.push("");
    L.push("## 全省概览");
    L.push("");
    L.push("| 未来7天合计 | 未来12天合计 | 未来7天 vs 最近7天实测 |");
    L.push("|---|---|---|");
    L.push("| " + f1(R.province.sum7) + " | " + f1(R.province.sum12) + " | " + pct(R.province.wow_pct) + " |");
    L.push("");
    L.push("## 分城市 · 未来12天");
    L.push("");
    L.push("| 城市 | 最近7天实测 | 未来7天 | 未来12天 | 环比 | 峰值日 |");
    L.push("|---|---|---|---|---|---|");
    R.cities.forEach((c) => {
      let pk = c.daily[0]; c.daily.forEach((x) => { if (x.p > pk.p) pk = x; });
      L.push("| " + c.name + " | " + f1(c.last7_obs) + " | " + f1(c.sum7) + " | " + f1(c.sum12) + " | " + pct(c.growth_pct) + " | " + pk.d + " |");
    });
    L.push("");
    L.push("## 下一城起升风险 TOP3");
    L.push("");
    (R.next_city || []).forEach((x, i) => L.push((i + 1) + ". " + x.name + "（score=" + f3(x.score) + "）" + (x.note ? "：" + x.note : "")));
    L.push("");
    L.push("## 口径与局限");
    L.push("");
    (R.caveats || []).forEach((c) => L.push("- " + c));
    L.push("- 前向外推无真实标签可验，仅供趋势参考，不构成临床或行政决策依据。");
    return L.join("\n");
  }
  W.pages.report = function (main, rail, ctx) {
    const U = ctx.U;
    const pg = document.getElementById("page");
    if (pg) pg.classList.add("norail");
    const R = global.WMEG_REPORT;
    if (!R || !R.meta || !R.cities) {
      main.appendChild(U.el("div", "card pad",
        "<h3>预测报告尚未生成</h3><p style='font-size:12px;color:#5B6B7B;line-height:1.7'>灌入新数据后运行管线即自动生成本报告；也可单独执行：<br><code>python pipeline\\step5_report.py</code><br>生成 assets/data-report.js 后刷新本页。</p>"));
      return;
    }
    const M = R.meta;
    /* 工具条 */
    const tb = U.el("div", "card pad report-toolbar");
    tb.style.cssText = "display:flex;flex-direction:row;align-items:center;gap:10px;flex-wrap:wrap";
    tb.innerHTML = "<div style='flex:1;min-width:220px'><div style='font-weight:800;font-size:15px;color:#0B5A62'>预测报告 · 未来 " + M.horizon + " 天</div>" +
      "<div style='font-size:11px;color:#8496A6;margin-top:3px'>数据截止 " + M.data_end + " · 原点 " + M.origin_date + " · 生成 " + M.generated_at + " · " + M.model_tag + "（γ=" + M.gamma + "）</div></div>";
    const bPrint = U.el("button", "btn", "打印 / 存 PDF");
    bPrint.onclick = () => window.print();
    const bMd = U.el("button", "btn", "下载 Markdown");
    bMd.onclick = () => U.download("预测报告_" + M.data_end + ".md", toMarkdown(R), "text/markdown;charset=utf-8");
    tb.appendChild(bPrint); tb.appendChild(bMd);
    main.appendChild(tb);
    /* 全省概览 */
    const c0 = U.card(main, "全省概览 · 前向预测", "未来气象为气候态回填 · 迁徙先验为静态均值份额 · 无标签外推");
    const st = U.el("div");
    st.style.cssText = "display:flex;gap:10px;flex-wrap:wrap;margin-bottom:8px";
    [["未来 7 天合计", f1(R.province.sum7), "例"], ["未来 12 天合计", f1(R.province.sum12), "例"],
      ["未来7天 vs 最近7天实测", pct(R.province.wow_pct), ""]].forEach((s) => {
      const b = U.el("div");
      b.style.cssText = "flex:1;min-width:150px;background:#FFFCF7;border:1px solid var(--line);border-radius:10px;padding:8px 10px";
      b.innerHTML = "<div style='font-size:10.5px;color:#8496A6'>" + s[0] + "</div><div style='font-size:20px;font-weight:800;color:#7C2D12;font-variant-numeric:tabular-nums'>" + s[1] + "<span style='font-size:11px;color:#8496A6;font-weight:600'> " + s[2] + "</span></div>";
      st.appendChild(b);
    });
    c0.bd.appendChild(st);
    const pv = U.el("div");
    pv.style.cssText = "display:flex;align-items:center;gap:12px;flex-wrap:wrap";
    pv.innerHTML = "<div>" + spark(R.province.daily.map((x) => x.p), 260, 56, "#C2410C") + "</div>" +
      "<div style='font-size:10.5px;color:#8496A6;line-height:1.6'>" + md(R.province.daily[0].d) + " → " + md(R.province.daily[R.province.daily.length - 1].d) + "<br>圆点为预测峰值日</div>" +
      "<div style='flex:1;min-width:180px;font-size:10.5px;color:#8496A6;line-height:1.6'>测试段内部精度（供复核）：RMSE " + f3(M.kpi.rmse) + " · PCC " + f3(M.kpi.pcc) + " · MAE " + f3(M.kpi.mae) + "<br>窗口 " + M.window + " 天 · seeds " + M.seeds + " · 轮次 " + (M.round_id || "—") + "</div>";
    c0.bd.appendChild(pv);
    /* 分城市表 */
    const c1 = U.card(main, "分城市 · 未来 12 天", "按未来12天合计降序 · 环比＝未来7天 vs 最近7天实测");
    const t = U.el("table", "t");
    t.innerHTML = "<thead><tr><th style='text-align:left'>城市</th><th>最近7天实测</th><th>未来7天</th><th>未来12天</th><th>环比</th><th style='text-align:left'>12天趋势</th><th>峰值日</th></tr></thead>";
    const bd = U.el("tbody");
    R.cities.slice().sort((a, b) => b.sum12 - a.sum12).forEach((c) => {
      let pk = c.daily[0]; c.daily.forEach((x) => { if (x.p > pk.p) pk = x; });
      const tr = U.el("tr");
      const g = c.growth_pct;
      const gc = g > 20 ? "#B4232A" : g > 0 ? "#B45309" : "#0E7C86";
      tr.innerHTML = "<td style='font-weight:700'>" + c.name + "</td><td class='r'>" + f1(c.last7_obs) + "</td><td class='r'>" + f1(c.sum7) +
        "</td><td class='r' style='font-weight:800'>" + f1(c.sum12) + "</td><td class='r' style='color:" + gc + ";font-weight:700'>" + pct(g) +
        "</td><td>" + spark(c.daily.map((x) => x.p), 110, 26, "#C2410C") + "</td><td class='r'>" + md(pk.d) + "</td>";
      bd.appendChild(tr);
    });
    t.appendChild(bd); c1.bd.appendChild(t);
    /* 下一城 */
    const c2 = U.card(main, "下一城起升风险 TOP3", (R.next_city && R.next_city[0] && R.next_city[0].note) ? R.next_city[0].note : "排序分数仅供空间风险参考");
    (R.next_city || []).forEach((x, i) => {
      const row = U.el("div", "kv");
      row.style.cssText = "display:flex;justify-content:space-between;gap:8px;padding:5px 2px;border-bottom:1px solid #F3EBDF;font-size:12px";
      row.innerHTML = "<span style='font-weight:700'>" + (i + 1) + " · " + x.name + "</span><span style='font-weight:800;color:#B4232A;font-variant-numeric:tabular-nums'>" + f3(x.score) + "</span>";
      c2.bd.appendChild(row);
    });
    /* 口径与局限 */
    const c3 = U.card(main, "口径与局限", "报告自动随管线灌数刷新");
    const ul = U.el("ul");
    ul.style.cssText = "margin:0;padding-left:18px;font-size:11.5px;color:#5B6B7B;line-height:1.8";
    (R.caveats || []).concat(["前向外推无真实标签可验，仅供趋势参考，不构成临床或行政决策依据。"]).forEach((s) => {
      const li = U.el("li"); li.textContent = s; ul.appendChild(li);
    });
    c3.bd.appendChild(ul);
  };
})(window);