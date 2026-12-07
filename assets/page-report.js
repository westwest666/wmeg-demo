/* 预测报告 · 灌入新数据后由 pipeline/step5_report.py 生成 assets/data-report.js
   本页渲染未来 12 天前向预测：全省概览 / 分城市表 / 下一城起升风险 / 口径与局限；支持打印存 PDF 与下载 Markdown */
(function (global) {
  const W = (global.WMEG = global.WMEG || {});
  W.pages = W.pages || {};
  const f1 = (v) => (v === null || v === undefined || !isFinite(v)) ? "—" : Number(v).toFixed(1);
  const f3 = (v) => (v === null || v === undefined || !isFinite(v)) ? "—" : Number(v).toFixed(3);
  const pct = (v) => (v === null || v === undefined || !isFinite(v)) ? "—" : (v > 0 ? "+" : "") + Number(v).toFixed(1) + "%";
  const md = (d) => String(d || "").slice(5);
  function spark(vals, w, h, color, fluid) {
    const mx = Math.max.apply(null, vals.concat([1e-9]));
    const n = vals.length;
    const pts = vals.map((v, i) => [(i / Math.max(1, n - 1)) * (w - 6) + 3, h - 4 - (v / mx) * (h - 10)]);
    const line = pts.map((p) => p[0].toFixed(1) + "," + p[1].toFixed(1)).join(" ");
    let im = 0; vals.forEach((v, i) => { if (v > vals[im]) im = i; });
    // fluid：宽度跟随表格列（横向拉伸不变形），峰值改用竖线标记；否则保持定宽圆点
    if (fluid) {
      const px = pts[im][0].toFixed(1);
      return "<svg viewBox='0 0 " + w + " " + h + "' preserveAspectRatio='none' style='width:100%;height:" + h +
        "px;display:block'>" +
        "<polyline points='" + line + "' fill='none' stroke='" + color + "' stroke-width='1.6' stroke-linejoin='round' " +
        "vector-effect='non-scaling-stroke'/>" +
        "<line x1='" + px + "' x2='" + px + "' y1='2' y2='" + (h - 2) + "' stroke='" + color +
        "' stroke-width='1' opacity='.45' vector-effect='non-scaling-stroke'/></svg>";
    }
    return "<svg viewBox='0 0 " + w + " " + h + "' style='width:" + w + "px;height:" + h + "px;display:block'>" +
      "<polyline points='" + line + "' fill='none' stroke='" + color + "' stroke-width='1.6' stroke-linejoin='round'/>" +
      "<circle cx='" + pts[im][0].toFixed(1) + "' cy='" + pts[im][1].toFixed(1) + "' r='2.2' fill='" + color + "'/></svg>";
  }
  function toMarkdown(R) {
    const L = [];
    L.push("# WMEG-Net 预测报告 · 数据截止 " + R.meta.data_end);
    L.push("");
    L.push("- 生成时间：" + R.meta.generated_at + "；预测原点（数据截止）：" + R.meta.data_end +
      "；起升打分原点：" + R.meta.origin_date + "；步长：" + R.meta.horizon + " 天");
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
    /* 工具条（并入统一卡片解剖：标题 + 副标题一行 + 右侧操作） */
    const cT = U.card(main, "预测报告 · 未来 " + M.horizon + " 天",
      "预测原点 " + M.data_end + "（数据截止）· 起升打分原点 " + M.origin_date + " · 生成 " + M.generated_at + " · " + M.model_tag + "（γ=" + M.gamma + "）");
    const bPrint = U.el("button", "btn sm", "打印 / 存 PDF");
    bPrint.onclick = () => window.print();
    const bMd = U.el("button", "btn sm", "下载 Markdown");
    bMd.onclick = () => U.download("预测报告_" + M.data_end + ".md", toMarkdown(R), "text/markdown;charset=utf-8");
    cT.tools.appendChild(bPrint); cT.tools.appendChild(bMd);
    /* 数据时效：数据截止距今超过 30 天给出提示（避免把历史预测当成当前预测） */
    (function () {
      const d0 = new Date(M.data_end + "T00:00:00");
      if (isNaN(d0.getTime())) return;
      const days = Math.round((Date.now() - d0.getTime()) / 86400000);
      if (!isFinite(days) || days < 0) return;
      const warn = days > 30;
      const n = U.el("div", "tiny");
      n.style.cssText = "margin:-2px 0 10px;padding:6px 10px;border-radius:6px;font-size:11.5px;line-height:1.6;" +
        (warn ? "background:#FDF3E7;color:#8A4B08;border:1px solid #F0D9BC"
              : "background:#F2F7F8;color:#5B6B7B;border:1px solid #E1ECEE");
      n.textContent = "数据截止 " + M.data_end + "，距今 " + days + " 天" +
        (warn ? "；已超过 30 天，本页前向预测与回验结果仅供历史参考。" : "。");
      main.appendChild(n);
    })();
    /* 全省概览 */
    const c0 = U.card(main, "全省概览 · 前向预测", "未来气象为气候态回填，迁徙先验为静态均值份额，无标签外推");
    const st = U.el("div", "kpis");
    [["未来 7 天合计", f1(R.province.sum7), "例"], ["未来 12 天合计", f1(R.province.sum12), "例"],
      ["未来7天 vs 最近7天实测", pct(R.province.wow_pct), ""]].forEach((s) => {
      const b = U.el("div", "kpi");
      b.innerHTML = "<span class='t'>" + s[0] + "</span><div class='v num'>" + s[1] + (s[2] ? "<span class='u'>" + s[2] + "</span>" : "") + "</div>";
      st.appendChild(b);
    });
    c0.bd.appendChild(st);
    const pv = U.el("div");
    pv.style.cssText = "display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-top:4px";
    pv.innerHTML = "<div>" + spark(R.province.daily.map((x) => x.p), 260, 56, "#C2410C") + "</div>" +
      "<div style='font-size:10.5px;color:#9A9288;line-height:1.6'>" + md(R.province.daily[0].d) + " → " + md(R.province.daily[R.province.daily.length - 1].d) + "<br>圆点为预测峰值日</div>";
    c0.bd.appendChild(pv);
    const pfold = U.el("details", "fold");
    pfold.innerHTML = "<summary>内部精度与配置（供复核）</summary><div class='fold-body'><div class='tiny'>测试段内部精度：RMSE " + f3(M.kpi.rmse) + " · PCC " + f3(M.kpi.pcc) + " · MAE " + f3(M.kpi.mae) + "<br>窗口 " + M.window + " 天 · seeds " + M.seeds + " · 轮次 " + (M.round_id || "—") + "</div></div>";
    c0.bd.appendChild(pfold);
    /* 分城市表 */
    const c1 = U.card(main, "分城市 · 未来 12 天", "按 12 天合计降序；环比＝未来 7 天 vs 最近 7 天实测");
    const t = U.el("table", "t compact rpt");
    t.innerHTML = "<colgroup><col style='width:16%'><col style='width:13%'><col style='width:13%'><col style='width:14%'><col style='width:14%'><col style='width:18%'><col style='width:12%'></colgroup>" +
      "<thead><tr><th style='text-align:left'>城市</th><th>近7天</th><th>7天</th><th>12天</th><th>环比</th><th style='text-align:left'>趋势</th><th>峰值日</th></tr></thead>";
    const bd = U.el("tbody");
    R.cities.slice().sort((a, b) => b.sum12 - a.sum12).forEach((c) => {
      let pk = c.daily[0]; c.daily.forEach((x) => { if (x.p > pk.p) pk = x; });
      const tr = U.el("tr");
      const g = c.growth_pct;
      const gc = g > 20 ? "#B4232A" : g > 0 ? "#B45309" : "#0E7C86";
      const vLast = f1(c.last7_obs), v7 = f1(c.sum7), v12 = f1(c.sum12), vg = pct(g), vpk = md(pk.d);
      tr.innerHTML = "<td style='font-weight:700'>" + c.name + "</td><td class='r' title='" + vLast + "'>" + vLast + "</td><td class='r' title='" + v7 + "'>" + v7 +
        "</td><td class='r' style='font-weight:800' title='" + v12 + "'>" + v12 + "</td><td class='r' style='color:" + gc + ";font-weight:700' title='" + vg + "'>" + vg +
        "</td><td>" + spark(c.daily.map((x) => x.p), 120, 26, "#C2410C", true) + "</td><td class='r'>" + vpk + "</td>";
      bd.appendChild(tr);
    });
    t.appendChild(bd); c1.bd.appendChild(t);
    /* 下一城 */
    const c2 = U.card(main, "下一城起升风险 TOP3", (R.next_city && R.next_city[0] && R.next_city[0].note) ? R.next_city[0].note : "排序分数仅供空间风险参考");
    (R.next_city || []).forEach((x, i) => {
      const row = U.el("div", "kv");
      row.style.cssText = "display:flex;justify-content:space-between;gap:8px;padding:6px 2px;border-bottom:1px solid #F3EBDF;font-size:12px";
      row.innerHTML = "<span style='font-weight:700'>" + (i + 1) + " · " + x.name + "</span><span style='font-weight:800;color:#B4232A;font-variant-numeric:tabular-nums'>" + f3(x.score) + "</span>";
      c2.bd.appendChild(row);
    });
    /* 滚动预测 · vintage 回验（P0 冻结 ensemble＋仅滚输入） */
    const V = global.WMEG_VINTAGES;
    if (V && V.vintages && V.vintages.length) {
      const VM = V.meta || {};
      const cV = U.card(main, "滚动预测 · vintage 回验", "P0 冻结集合＋仅滚输入 · 存档追加不覆盖 · 未回验不显示精度数字");
      const mh = U.el("div");
      mh.style.cssText = "font-size:10.5px;color:#9A9288;line-height:1.7;margin-bottom:8px";
      mh.innerHTML = "模型代际 " + (VM.model_gen || "—") + " · checkpoint " + String(VM.checkpoint_hash || "—").slice(0, 8) +
        " · lookback " + (VM.lookback || "—") + " 天 · horizon " + (VM.horizon || 12) + " 天 · seeds " + (VM.seeds || "—") +
        " · 生成 " + (VM.generated_at || "—");
      cV.bd.appendChild(mh);
      const h13 = (v) => {
        if (!v || !v.verify || !v.verify.per_h) return null;
        const a = v.verify.per_h.filter((x) => x.h <= 3);
        return a.length ? a.reduce((s, x) => s + x.rmse, 0) / a.length : null;
      };
      /* 选择器＋选中 vintage 回验表 */
      const selWrap = U.el("div");
      selWrap.style.cssText = "display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px";
      const sel = U.el("select", "inp");
      sel.style.cssText = "font-size:12px;padding:4px 8px";
      V.vintages.forEach((v, i) => {
        const o = U.el("option");
        o.value = String(i);
        o.textContent = "原点 " + v.origin + " · " + (v.status === "verified" ? "已回验" : "待回验");
        sel.appendChild(o);
      });
      let defIdx = 0;
      V.vintages.forEach((v, i) => { if (v.status === "verified") defIdx = i; });
      sel.value = String(defIdx);
      const selTable = U.el("div");
      const renderSel = () => {
        const v = V.vintages[Number(sel.value)] || V.vintages[0];
        selTable.innerHTML = "";
        if (v.status !== "verified" || !v.verify) {
          const p = U.el("div");
          p.style.cssText = "font-size:11.5px;color:#9A9288;padding:6px 2px;line-height:1.7";
          p.textContent = "该 vintage（原点 " + v.origin + "）尚未回验：真实观测未到位，不显示精度数字。预测曲线见上方前向报告口径。";
          selTable.appendChild(p);
          return;
        }
        const tv = U.el("table", "t");
        tv.innerHTML = "<thead><tr><th>步长 h</th><th>n</th><th>MAE</th><th>RMSE</th></tr></thead>";
        const tb2 = U.el("tbody");
        v.verify.per_h.forEach((x) => {
          const tr = U.el("tr");
          tr.innerHTML = "<td class='r'>" + x.h + "</td><td class='r'>" + x.n + "</td><td class='r'>" + f3(x.mae) + "</td><td class='r'>" + f3(x.rmse) + "</td>";
          tb2.appendChild(tr);
        });
        const pr = U.el("tr");
        pr.innerHTML = "<td style='font-weight:800'>pooled</td><td class='r'>" + v.verify.pooled.n + "</td><td class='r' style='font-weight:800'>" + f3(v.verify.pooled.mae) + "</td><td class='r' style='font-weight:800'>" + f3(v.verify.pooled.rmse) + "</td>";
        tb2.appendChild(pr);
        tv.appendChild(tb2);
        selTable.appendChild(tv);
        const note = U.el("div");
        note.style.cssText = "font-size:10.5px;color:#9A9288;margin-top:4px";
        note.textContent = "已验观测日 " + v.verify.n_obs_days + " · H1-3 RMSE " + f3(h13(v)) + " · PCC " + f3(v.verify.pooled.pcc);
        selTable.appendChild(note);
      };
      sel.onchange = renderSel;
      selWrap.appendChild(U.el("span", "", "选择 vintage："));
      selWrap.appendChild(sel);
      cV.bd.appendChild(selWrap);
      cV.bd.appendChild(selTable);
      renderSel();
      /* 衰减曲线（全部已验 vintage 聚合） */
      if (V.decay && V.decay.h && V.decay.h.length) {
        const dc = U.el("div");
        dc.style.cssText = "margin:10px 0 4px";
        const w = 320, h = 120, padL = 34, padB = 18, padT = 8, padR = 8;
        const mx = Math.max.apply(null, V.decay.rmse.concat(V.decay.mae, [1e-9]));
        const X = (i) => padL + (i / Math.max(1, V.decay.h.length - 1)) * (w - padL - padR);
        const Y = (v) => padT + (1 - v / mx) * (h - padT - padB);
        const poly = (arr) => arr.map((v, i) => X(i).toFixed(1) + "," + Y(v).toFixed(1)).join(" ");
        let svg = "<svg viewBox='0 0 " + w + " " + h + "' style='width:" + w + "px;height:" + h + "px;display:block'>";
        [0, 0.5, 1].forEach((t) => {
          const y = Y(mx * t);
          svg += "<line x1='" + padL + "' y1='" + y.toFixed(1) + "' x2='" + (w - padR) + "' y2='" + y.toFixed(1) + "' stroke='#EFE6D8' stroke-width='1'/>";
          svg += "<text x='" + (padL - 4) + "' y='" + (y + 3).toFixed(1) + "' text-anchor='end' font-size='9' fill='#9A9288'>" + (mx * t).toFixed(0) + "</text>";
        });
        V.decay.h.forEach((hh, i) => {
          if (hh === 1 || hh === 4 || hh === 8 || hh === 12) svg += "<text x='" + X(i).toFixed(1) + "' y='" + (h - 5) + "' text-anchor='middle' font-size='9' fill='#9A9288'>" + hh + "</text>";
        });
        svg += "<polyline points='" + poly(V.decay.rmse) + "' fill='none' stroke='#B4232A' stroke-width='1.8'/>";
        svg += "<polyline points='" + poly(V.decay.mae) + "' fill='none' stroke='#0E7C86' stroke-width='1.4' stroke-dasharray='3 2'/>";
        svg += "</svg>";
        dc.innerHTML = svg + "<div style='font-size:10px;color:#9A9288;margin-top:2px'><span style='color:#B4232A'>─</span> RMSE　<span style='color:#0E7C86'>┄</span> MAE　横轴＝步长 h（天）· 全部已验 vintage 聚合</div>";
        cV.bd.appendChild(dc);
      }
      /* 全部 vintage 清单 */
      const tl = U.el("table", "t");
      tl.innerHTML = "<thead><tr><th style='text-align:left'>原点</th><th style='text-align:left'>发布</th><th>状态</th><th>pooled RMSE</th><th>H1-3 RMSE</th><th>已验日</th></tr></thead>";
      const bl = U.el("tbody");
      V.vintages.forEach((v) => {
        const tr = U.el("tr");
        const okv = v.status === "verified" && v.verify;
        tr.innerHTML = "<td style='font-weight:700'>" + v.origin + "</td><td>" + md(v.issued_at) + "</td><td>" + (okv ? "已回验" : "待回验") +
          "</td><td class='r'>" + (okv ? f3(v.verify.pooled.rmse) : "—") + "</td><td class='r'>" + (okv ? f3(h13(v)) : "—") + "</td><td class='r'>" + (okv ? v.verify.n_obs_days : "—") + "</td>";
        bl.appendChild(tr);
      });
      tl.appendChild(bl);
      cV.bd.appendChild(tl);
      const cv = U.el("div");
      cv.style.cssText = "font-size:10.5px;color:#9A9288;line-height:1.7;margin-top:6px";
      cv.textContent = "滚动是使用与回验方式，不是精度增益手段；已验原点样本量小、置信区间宽，不做阳性宣称；历史锚不追溯改写。";
      cV.bd.appendChild(cv);
    }
    /* 口径与局限（折叠披露） */
    const c3 = U.card(main, "口径与局限", "报告随管线灌数自动刷新");
    const c3fold = U.el("details", "fold");
    const ul = U.el("ul");
    ul.style.cssText = "margin:0;padding-left:18px;font-size:11.5px;color:#5B6B7B;line-height:1.8";
    (R.caveats || []).concat(["前向外推无真实标签可验，仅供趋势参考，不构成临床或行政决策依据。"]).forEach((s) => {
      const li = U.el("li"); li.textContent = s; ul.appendChild(li);
    });
    c3fold.innerHTML = "<summary>展开全部口径与局限</summary>";
    c3fold.appendChild(ul);
    c3.bd.appendChild(c3fold);
  };
})(window);