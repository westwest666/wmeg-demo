/* 模型诊断页 */
(function () {
  const U = new Proxy({}, { get: (_, k) => window.APP.U[k] });
  window.WMEG.register("model", function (main, rail, ctx) {
    const D = ctx.D, mt = D.metrics || {};

    const c1 = U.card(main, "城市 × 预测步长 相对误差", "测试段 RMSE ÷ 该城测试段均值", []);
    const b1 = U.el("div"); b1.style.height = Math.max(220, D.cities.length * 22 + 30) + "px";
    c1.bd.appendChild(b1);
    setTimeout(() => {
      const rel = mt.city_horizon_rel || {};
      const rows = D.cities.slice().sort();
      const vals = rows.map((c) => {
        const v = rel[c + "市"] || rel[c] || [];
        return v.concat(new Array(12 - v.length).fill(null)).slice(0, 12);
      });
      new CH.Heatmap(b1, { rows, cols: Array.from({ length: 12 }, (_, i) => "H" + (i + 1)),
        values: vals, fmt: (v) => (v === null ? "—" : (v * 100).toFixed(0) + "%"),
        height: Math.max(220, rows.length * 22 + 30), labelW: 44, labelH: 16, title: "相对 RMSE" });
    }, 30);

    /* ---------- 三头对照（池化 / 省级 分组一张表） ---------- */
    const hd = (mt.heads || {});
    if (hd.city && hd.province) {
      const c0 = U.card(main, "输出头与基线对照", "测试段 · 同口径");
      const hc = hd.city || {}, hp = hd.province || {};
      const headRows = [["fused", "WMEG-Net"], ["mech", "机理分支"], ["base", "持续性基线"]];
      let html = "<table class='t compact'><thead><tr><th rowspan='2'>头</th>" +
        "<th colspan='3'>池化（11 城 × 日）</th><th colspan='3'>省级（逐日求和）</th></tr>" +
        "<tr><th>nRMSE</th><th>PCC</th><th>R²</th><th>nRMSE</th><th>PCC</th><th>R²</th></tr></thead><tbody>";
      headRows.forEach(([k, lab]) => {
        const a = hc[k] || {}, b = hp[k] || {};
        html += "<tr><td><b>" + lab + "</b></td>" +
          "<td>" + U.fmt(a.nrmse, 3) + "</td><td>" + U.fmt(a.pcc, 3) + "</td><td>" + U.fmt(a.r2, 3) + "</td>" +
          "<td>" + U.fmt(b.nrmse, 3) + "</td><td>" + U.fmt(b.pcc, 3) + "</td><td>" + U.fmt(b.r2, 3) + "</td></tr>";
      });
      html += "</tbody></table>";
      c0.bd.innerHTML = html;
      const c0fold = U.el("details", "fold");
      c0fold.innerHTML = "<summary>机理分支说明</summary><div class='fold-body'><div class='tiny'>" +
        "机理分支（SIRS 结构）以 λ_aux≈9% 的权重参与训练，给编码器提供传播结构约束（β、接触矩阵、Rt 形状），" +
        "但其输出量级比实测小一个数量级且不进入最终预测；图表里默认不叠加它，需要时可在城市页/总览页打开（走右轴）。</div></div>";
      c0.bd.appendChild(c0fold);
    }

    const c2 = U.card(main, "观测 vs 预测（测试段逐城逐日）", "", []);
    const g = U.el("div"); g.style.cssText = "display:grid;grid-template-columns:1.25fr 1fr;gap:10px";
    c2.bd.appendChild(g);
    const s1 = U.el("div"); s1.style.height = "230px";
    const s2 = U.el("div"); s2.style.height = "230px";
    g.appendChild(s1); g.appendChild(s2);
    setTimeout(() => {
      const xs = [], ys = [];
      for (let i = 0; i < D.dates.length; i++) {
        if (D.split[i] !== 2) continue;
        for (let c = 0; c < D.cities.length; c++) {
          const a = D.series.y[i] && D.series.y[i][c], b = D.series.f[i] && D.series.f[i][c];
          if (a === null || b === null || !isFinite(a) || !isFinite(b)) continue;
          xs.push(a); ys.push(b);
        }
      }
      new CH.Scatter(s1, { x: xs, y: ys, xLabel: "实测", yLabel: "预测", color: "#0E7C86", r: 1.7, opacity: .35 });
      const q = (mt.quarter || []);
      new CH.Bars(s2, { data: q.map((z) => ({ k: z.q.replace(/^20/, ""), v: z.nrmse })), labelW: 42,
        fmt: (v) => U.pct(v, 0), color: "#2F7FC1", height: 230 });
    }, 40);
    c2.bd.appendChild(U.el("div", "tiny", "左：测试段全部城市-日散点，虚线为 y=x；右：分季度 nRMSE。"));

    const c3 = U.card(main, "逐城指标（测试段）", "按 nRMSE 升序", []);
    const tb = U.el("div");
    tb.style.maxHeight = "320px";
    tb.className = "scroll";
    let html = "<table class='t'><thead><tr><th>城市</th><th>n</th><th>RMSE</th><th>MAE</th><th>nRMSE</th><th>PCC</th><th>R²</th><th>sMAPE</th></tr></thead><tbody>";
    (mt.per_city || []).forEach((z) => {
      html += "<tr><td><b>" + z.city.replace("市", "") + "</b></td><td>" + z.n + "</td><td>" + U.fmt(z.rmse, 2) +
        "</td><td>" + U.fmt(z.mae, 2) + "</td><td>" + U.pct(z.nrmse, 1) + "</td><td>" + U.fmt(z.pcc, 3) +
        "</td><td>" + U.fmt(z.r2, 3) + "</td><td>" + U.pct(z.smape, 1) + "</td></tr>";
    });
    html += "</tbody></table>";
    tb.innerHTML = html;
    c3.bd.appendChild(tb);

    /* 右栏 */
    const r1 = U.card(rail, "分段指标", "池化全部城市-日 · 训练即拟合、测试即样本外");
    const t1 = U.el("div");
    let h1 = "<table class='t'><thead><tr><th>分段</th><th>n</th><th>RMSE</th><th>nRMSE</th><th>PCC</th><th>R²</th></tr></thead><tbody>";
    ["train", "val", "test"].forEach((k) => {
      const s = (mt.splits || {})[k];
      if (!s) return;
      h1 += "<tr><td>" + ({ train: "训练", val: "验证", test: "测试" }[k]) + "</td><td>" + s.n +
        "</td><td>" + U.fmt(s.rmse, 2) + "</td><td>" + U.pct(s.nrmse, 1) + "</td><td>" + U.fmt(s.pcc, 3) +
        "</td><td>" + U.fmt(s.r2, 3) + "</td></tr>";
    });
    const bs = (mt.baseline || {});
    if (bs.nrmse !== undefined && bs.nrmse !== null) {
      h1 += "<tr style='background:#F7FAFC'><td>持续基线</td><td>" + (bs.n || "—") + "</td><td>" +
        U.fmt(bs.rmse, 2) + "</td><td>" + U.pct(bs.nrmse, 1) + "</td><td>" + U.fmt(bs.pcc, 3) +
        "</td><td>" + U.fmt(bs.r2, 3) + "</td></tr>";
    }
    h1 += "</tbody></table>";
    t1.innerHTML = h1;
    if (bs.skill !== undefined && bs.skill !== null) {
      const ndfold = U.el("details", "fold");
      ndfold.innerHTML = "<summary>基线口径</summary><div class='fold-body'><div class='tiny'>同口径持续性基线 = h=1..12 的 y(t−h) 等权平均，与模型逐日曲线的聚合方式一致。" +
        "相对基线误差下降：全市 <b>" + U.pct(bs.skill, 1) + "</b> · 省级 <b>" + U.pct((bs.province || {}).skill, 1) + "</b></div></div>";
      t1.appendChild(ndfold);
    }
    r1.bd.appendChild(t1);

    const r2 = U.card(rail, "训练配置", "");
    const m = D.meta;
    r2.bd.appendChild(U.el("div", "", [
      ["区间", m.window_start + " → " + m.window_end],
      ["7:2:1 切分", "训练 " + (m.n_train || "—") + " d / 验证 " + (m.n_val || "—") + " d / 测试 " + (m.n_test || "—") + " d"],
      ["边界", m.train_end + " | " + m.test_start],
      ["种子", "seed " + m.seeds + (String(m.seeds).indexOf(",") < 0 ? "（单种子）" : "（集成）")], ["最大轮数", m.epochs],
      ["图结构", m.graph_mask + (m.graph_data && m.graph_data !== "radiation" ? " / " + m.graph_data : "")],
      ["迁徙图", m.mig_graph], ["人口年份", m.pop_year],
      ["训练耗时", m.duration_sec ? (m.duration_sec / 60).toFixed(1) + " 分钟" : "—"],
      ["参数量", "15,385"],
    ].map((kv) => "<div class='kv'><span>" + kv[0] + "</span><span>" + kv[1] + "</span></div>").join("")));



    const r3 = U.card(rail, "峰值与校准", "");
    const pk = mt.peak || {};
    r3.bd.appendChild(U.el("div", "", [
      ["峰值命中率（±7d）", U.pct(pk.peak_hit_rate, 1)],
      ["峰值幅度比", U.fmt(pk.peak_ratio_mean, 3)],
    ].map((kv) => "<div class='kv'><span>" + kv[0] + "</span><span>" + kv[1] + "</span></div>").join("")));
  });
})();
