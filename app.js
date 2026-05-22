/* =====================================================================
   CIB Cockpit · Dashboard RMs Corporate FX
   ---------------------------------------------------------------------
   Logica applicativa front-end. Pensata come single-file ben structured
   con sections chiaramente separate (fmt, core, tab1, tab2, tab3, init).

   All le funzioni "di backend" (calculation metriche, classificazioni,
   anomaly detection, peer benchmarking) are raccolte sotto core.* for
   esplicito mandato del documento di specifiche.
   ===================================================================== */

(function () {
  "use strict";

  // ===================================================================
  // Costanti tema chart (palette Intesa)
  // ===================================================================
  const PALETTE = {
    primary: "#006D3F",
    primaryDark: "#00432A",
    primaryLight: "#3F955E",
    accent: "#C4A572",
    gold: "#A88955",
    info: "#2563EB",
    danger: "#DC2626",
    warning: "#F59E0B",
    success: "#16A34A",
    ink: "#1A2030",
    inkLight: "#6B7385",
    grid: "#E5E8ED",
    bg: "#FFFFFF",
  };

  const CHART_BASE = {
    textStyle: { fontFamily: "Inter, system-ui, sans-serif", color: PALETTE.ink },
    color: [
      PALETTE.primary, PALETTE.accent, PALETTE.info, PALETTE.warning,
      PALETTE.danger, PALETTE.primaryLight, PALETTE.gold, "#7C3AED",
      "#0EA5E9", "#22D3EE",
    ],
  };

  // Helper top-level (accessibile a all i moduli interni)
  function escapeHtml(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // ===================================================================
  // fmt · Formatting helpers
  // ===================================================================
  const fmt = {
    nf0: new Intl.NumberFormat("it-IT", { maximumFractionDigits: 0 }),
    nf1: new Intl.NumberFormat("it-IT", { maximumFractionDigits: 1 }),
    nf2: new Intl.NumberFormat("it-IT", { maximumFractionDigits: 2 }),

    eur(v, decimals = 0) {
      if (v === null || v === undefined || isNaN(v)) return "—";
      return new Intl.NumberFormat("it-IT", {
        style: "currency", currency: "EUR",
        maximumFractionDigits: decimals, minimumFractionDigits: decimals,
      }).format(v);
    },
    eurC(v) {
      // Compact "1,2M €" / "350K €"
      if (v === null || v === undefined || isNaN(v)) return "—";
      const a = Math.abs(v); const s = v < 0 ? "-" : "";
      if (a >= 1e9) return `${s}${fmt.nf1.format(a / 1e9)}B €`;
      if (a >= 1e6) return `${s}${fmt.nf1.format(a / 1e6)}M €`;
      if (a >= 1e3) return `${s}${fmt.nf0.format(a / 1e3)}K €`;
      return `${s}${fmt.nf0.format(a)} €`;
    },
    pct(v, decimals = 1) {
      if (v === null || v === undefined || isNaN(v)) return "—";
      return `${fmt.nf1.format(v)}%`.replace(",0%", "%");
    },
    num(v, decimals = 0) {
      if (v === null || v === undefined || isNaN(v)) return "—";
      const f = decimals === 0 ? fmt.nf0 : (decimals === 1 ? fmt.nf1 : fmt.nf2);
      return f.format(v);
    },
    date(d) {
      if (!d) return "—";
      const dt = d instanceof Date ? d : new Date(d);
      if (isNaN(dt)) return "—";
      return dt.toLocaleDateString("it-IT");
    },
    initials(name) {
      if (!name) return "—";
      return name.split(/\s+/).slice(0, 2).map(s => s[0] || "").join("").toUpperCase();
    },
  };

  // ===================================================================
  // core · Backend functions
  // ===================================================================
  const core = {
    /** Restituisce array clients già pronto (window.CIB_DATA.clients). */
    loadClientData() {
      if (!window.CIB_DATA || !Array.isArray(window.CIB_DATA.clients)) {
        return { clients: [], rms: [], industries: [], clusters: [], triggerLegend: {} };
      }
      return {
        clients: window.CIB_DATA.clients,
        rms: window.CIB_DATA.rm_list || [],
        industries: window.CIB_DATA.industries || [],
        clusters: window.CIB_DATA.clusters || [],
        triggerLegend: window.CIB_DATA.trigger_legend || {},
      };
    },

    /** Filter clients for name RM (case-insensitive, match esatto). */
    analyzePortfolioByManager(rmName) {
      const { clients } = core.loadClientData();
      const lc = (rmName || "").trim().toLowerCase();
      return clients.filter(c => (c.rm || "").toLowerCase() === lc);
    },

    /**
     * Calcola all le KPI main del portfolio di un RM.
     * All le metriche are "naïve safe": values NaN/null escludono il record.
     */
    calculatePortfolioKPIs(clients) {
      const n = clients.length;
      const pon = clients.map(c => c.turnover || 0);
      const ricFX = clients.map(c => c.ricavi_fx || 0);
      const volFX = clients.map(c => c.vol_fx || 0);
      const cb = clients.map(c => c.cross_border || 0);
      const cov = clients.map(c => c.copertura_crossborder).filter(v => v != null);
      const margin = clients.map(c => c.margine_linea || 0);

      const sum = a => a.reduce((s, v) => s + (v || 0), 0);
      const mean = a => (a.length ? sum(a) / a.length : 0);
      const median = a => {
        const s = a.slice().sort((x, y) => x - y);
        if (!s.length) return 0;
        const m = Math.floor(s.length / 2);
        return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
      };

      const ponSorted = pon.slice().sort((a, b) => b - a);
      const ponTotal = sum(pon);
      const top5pon = sum(ponSorted.slice(0, 5));
      const top10pon = sum(ponSorted.slice(0, 10));

      // Concentration on FX Revenues (= value portfolio, mondo CIB FX)
      const ricSorted = ricFX.slice().sort((a, b) => b - a);
      const ricTotal = sum(ricFX);
      const top5rev = sum(ricSorted.slice(0, 5));
      const top10rev = sum(ricSorted.slice(0, 10));

      const attiviFX = clients.filter(c => c.attivo_fx).length;
      const sottoFX = n - attiviFX;
      const ricavoMedioAttivi = attiviFX ? sum(ricFX) / attiviFX : 0;

      // RORAC average (only clients con rorac calculated)
      const roracs = clients.map(c => c.rorac_stimato).filter(v => v != null);
      const roracMedio = mean(roracs);
      const roracBasso = roracs.filter(v => v < 10).length; // soglia 10%

      const potAlto = clients.filter(c => c.potential === "High").length;
      const potMedio = clients.filter(c => c.potential === "Average").length;

      // Delta YoY FX revenues
      const deltaFX = sum(clients.map(c => c.delta_fx_pon || 0));
      const ricPrec = sum(ricFX) - deltaFX;
      const deltaPct = ricPrec > 0 ? (deltaFX / ricPrec) * 100 : 0;

      return {
        n, ponTotal,
        ponMedio: n ? ponTotal / n : 0,
        ponMediano: median(pon),
        ponSorted,
        top5pct: ponTotal > 0 ? (top5pon / ponTotal) * 100 : 0,
        top10pct: ponTotal > 0 ? (top10pon / ponTotal) * 100 : 0,
        top5pctRev: ricTotal > 0 ? (top5rev / ricTotal) * 100 : 0,
        top10pctRev: ricTotal > 0 ? (top10rev / ricTotal) * 100 : 0,
        attiviFX, sottoFX,
        attiviFXPct: n ? (attiviFX / n) * 100 : 0,
        ricavoTotFX: sum(ricFX),
        ricavoMedioAttivi,
        roracMedio, roracBasso,
        potAlto, potMedio,
        cbTotal: sum(cb),
        cbAttivi: clients.filter(c => (c.cross_border || 0) > 0).length,
        covMedia: cov.length ? mean(cov) : 0,
        margineLibero: sum(margin),
        triggerTot: sum(clients.map(c => c.trg_totali || 0)),
        deltaFX, deltaPct,
        volFXTotal: sum(volFX),
      };
    },

    /** Top N clients for metrica numerica. */
    topByMetric(clients, metric, n = 10) {
      return clients
        .filter(c => (c[metric] || 0) > 0)
        .sort((a, b) => (b[metric] || 0) - (a[metric] || 0))
        .slice(0, n);
    },

    /** Distribuzione conteggio for key generica. */
    distByKey(clients, key, topN = 8) {
      const map = new Map();
      clients.forEach(c => {
        const v = c[key] || "Altro";
        map.set(v, (map.get(v) || 0) + 1);
      });
      const arr = Array.from(map.entries()).map(([name, value]) => ({ name, value }));
      arr.sort((a, b) => b.value - a.value);
      if (arr.length <= topN) return arr;
      const head = arr.slice(0, topN);
      const tail = arr.slice(topN).reduce((s, x) => s + x.value, 0);
      head.push({ name: "Altro", value: tail });
      return head;
    },

    /** Curva di concentration cumulata (Pareto).
     *  Di default opera on FX Revenues = value portfolio CIB FX (la metrica
     *  che il RM wants far grow). Passando field="turnover" si calcola
     *  instead la concentration dimensionale (PON client). */
    paretoCurve(clients, field = "ricavi_fx") {
      const sorted = clients
        .map(c => ({ id: c.id_cliente || "?", val: c[field] || 0 }))
        .sort((a, b) => b.val - a.val)
        .filter(c => c.val > 0);
      const tot = sorted.reduce((s, x) => s + x.val, 0);
      let acc = 0;
      return sorted.map((c, i) => {
        acc += c.val;
        return {
          x: i + 1,
          id: c.id,
          val: c.val,
          // mantengo also 'pon' for backward-compat (some callsite leggono p.pon)
          pon: c.val,
          cum: tot > 0 ? (acc / tot) * 100 : 0,
        };
      });
    },

    /** Heatmap potential × penetration FX. */
    heatmapPotPen(clients) {
      const PEN = ["0 prod", "1 prod", "2 prod", "3+ prod"];
      const POT = ["Trascurabile", "Low", "Average", "High"];
      const map = {};
      PEN.forEach(p => { POT.forEach(o => { map[`${p}|${o}`] = 0; }); });
      clients.forEach(c => {
        const np = c.num_prodotti_fx || 0;
        const pen = np >= 3 ? "3+ prod" : np === 0 ? "0 prod" : `${np} prod`;
        const pot = c.potential || "Trascurabile";
        map[`${pen}|${pot}`] = (map[`${pen}|${pot}`] || 0) + 1;
      });
      const data = [];
      PEN.forEach((p, i) => POT.forEach((o, j) => {
        data.push([j, i, map[`${p}|${o}`] || 0]);
      }));
      return { x: POT, y: PEN, data };
    },

    /* =================================================================
       Cash flow analysis ("backend")
       ================================================================= */

    /**
     * Riconosce il "tipo" semantico di una counterparty/description.
     * Heuristics on keyword italiane e logistica/finanziario.
     */
    classifyCounterparty(name, desc) {
      const s = `${name} ${desc}`.toLowerCase();
      if (/factor|factorit|anticipo fatt/.test(s)) return "Factoring";
      if (/pool|cash pooling|netting|capogruppo|treasury/.test(s)) return "Cash Pooling / Treasury";
      if (/f24|agenzia inflows|iva|erario|tribut|imposte/.test(s)) return "Taxes / F24";
      if (/leasing|canone leasing/.test(s)) return "Leasing";
      if (/comm.*banc|commissioni|spese cc/.test(s)) return "Commissioni Bancarie";
      if (/terminal|porto|portuali|dogan/.test(s)) return "Terminal Portuali";
      if (/dhl|maersk|trasport|spediz|cargo|logistic|freight/.test(s)) return "Trasporti / Logistica";
      if (/enel|gas|energia|tim|wind|tlc|servizi/.test(s)) return "Servizi / Utilities";
      if (/stipend|paga|salari|dipenden/.test(s)) return "Personale";
      if (/wire|swift|estero|cross|fattura export|invoice|zahlung|rechnung|cross-border/.test(s)) return "Estero / Cross-Border";
      if (/spot|fwd|forward|FX|fx|currency/.test(s)) return "FX / FX";
      if (/client|inflow|bonifico fattura|balance fatt/.test(s)) return "Clients Commerciali";
      return "Altro";
    },

    /**
     * analyzeBankStatement → riceve `rows` normalizzate ({date, counterparty, description, amount})
     * e restituisce un grosso oggetto con all le KPI e all le sections A/B/C/D/E.
     */
    analyzeBankStatement(rows) {
      // sort & filter
      const r = rows
        .filter(x => x && x.date && !isNaN(x.amount))
        .map(x => ({
          date: new Date(x.date),
          cp: (x.counterparty || "—").trim(),
          desc: (x.description || "").trim(),
          amount: +x.amount,
          category: core.classifyCounterparty(x.counterparty || "", x.description || ""),
          isInflow: +x.amount > 0,
        }))
        .filter(x => !isNaN(x.date))
        .sort((a, b) => a.date - b.date);
      if (!r.length) return null;

      const startDate = r[0].date;
      const endDate = r[r.length - 1].date;
      const days = Math.max(1, Math.round((endDate - startDate) / 86_400_000) + 1);

      const inflows = r.filter(x => x.isInflow);
      const outflows = r.filter(x => !x.isInflow);
      const totIn = inflows.reduce((s, x) => s + x.amount, 0);
      const totOut = outflows.reduce((s, x) => s + x.amount, 0);

      const avgTicketIn = inflows.length ? totIn / inflows.length : 0;
      const avgTicketOut = outflows.length ? Math.abs(totOut) / outflows.length : 0;

      // Balance giornaliero (cumulato)
      // Ipotesi: balance iniziale = differenza tra primo balance reale (if passato) e prima movimentazione.
      // Qui partiamo da 0 cumulato e calcoliamo la curva relativa al balance iniziale estimated (300K).
      const initialBalance = r[0].balance != null
        ? r[0].balance - r[0].amount
        : 320_000;
      // Daily series
      const daily = {};
      r.forEach(x => {
        const k = x.date.toISOString().slice(0, 10);
        daily[k] = daily[k] || { date: k, in: 0, out: 0, n: 0 };
        daily[k].n += 1;
        if (x.isInflow) daily[k].in += x.amount; else daily[k].out += x.amount;
      });
      // Riempi gap days e crea cumulato
      const seriesDaily = [];
      let balance = initialBalance;
      for (let d = new Date(startDate); d <= endDate; d = new Date(d.getTime() + 86_400_000)) {
        const k = d.toISOString().slice(0, 10);
        const row = daily[k] || { date: k, in: 0, out: 0, n: 0 };
        balance += row.in + row.out;
        seriesDaily.push({ date: k, balance: Math.round(balance), in: row.in, out: row.out, n: row.n });
      }

      const balances = seriesDaily.map(x => x.balance);
      const meanB = balances.reduce((s, v) => s + v, 0) / balances.length;
      const varB = balances.reduce((s, v) => s + (v - meanB) ** 2, 0) / balances.length;
      const stdB = Math.sqrt(varB);
      const cv = meanB ? (stdB / Math.abs(meanB)) * 100 : 0;
      const ggNeg = seriesDaily.filter(x => x.balance < 0).length;
      const peakThreshold = meanB + 1.5 * stdB;
      const peakDays = seriesDaily.filter(x => x.balance > peakThreshold).length;

      // Aggregati mensili
      const byMonth = new Map();
      r.forEach(x => {
        const k = `${x.date.getFullYear()}-${String(x.date.getMonth() + 1).padStart(2, "0")}`;
        const m = byMonth.get(k) || { month: k, in: 0, out: 0 };
        if (x.isInflow) m.in += x.amount; else m.out += x.amount;
        byMonth.set(k, m);
      });
      const monthly = Array.from(byMonth.values()).sort((a, b) => a.month.localeCompare(b.month));

      // Aggregati for counterparty
      const byCp = new Map();
      r.forEach(x => {
        const cur = byCp.get(x.cp) || { cp: x.cp, in: 0, out: 0, n: 0, dates: [], descs: new Set(), category: x.category, amts: [] };
        if (x.isInflow) cur.in += x.amount; else cur.out += x.amount;
        cur.n += 1;
        cur.dates.push(x.date);
        cur.descs.add(x.desc);
        cur.amts.push(x.amount);
        byCp.set(x.cp, cur);
      });
      const cps = Array.from(byCp.values()).map(c => {
        c.dates.sort((a, b) => a - b);
        const intervals = c.dates.slice(1).map((d, i) => (d - c.dates[i]) / 86_400_000);
        const meanInt = intervals.length ? intervals.reduce((s, v) => s + v, 0) / intervals.length : null;
        let freq = "—";
        if (c.n >= 12 && meanInt != null && meanInt <= 9) freq = "Weekly";
        else if (c.n >= 8 && meanInt != null && meanInt <= 18) freq = "Quindicinale";
        else if (c.n >= 4 && meanInt != null && meanInt <= 40) freq = "Monthly";
        else if (c.n >= 2 && meanInt != null && meanInt <= 95) freq = "Bimestrale/trim.";
        else if (c.n >= 1) freq = "Occasionale";
        c.freq = freq;
        c.tot = c.in + c.out;
        c.absTot = Math.abs(c.tot);
        c.minA = Math.min(...c.amts.map(Math.abs));
        c.maxA = Math.max(...c.amts.map(Math.abs));
        c.recurring = c.n >= 4 && (freq === "Weekly" || freq === "Quindicinale" || freq === "Monthly");
        return c;
      });

      const topInCp = cps
        .filter(c => c.in > 0)
        .sort((a, b) => b.in - a.in);
      const topOutCp = cps
        .filter(c => c.out < 0)
        .sort((a, b) => a.out - b.out);

      // Concentration top5 (on volume total movimentato)
      const totMovAbs = r.reduce((s, x) => s + Math.abs(x.amount), 0);
      const top5Cp = cps.slice().sort((a, b) => (Math.abs(b.in) + Math.abs(b.out)) - (Math.abs(a.in) + Math.abs(a.out)));
      const top5Tot = top5Cp.slice(0, 5).reduce((s, x) => s + Math.abs(x.in) + Math.abs(x.out), 0);
      const concTop5 = totMovAbs > 0 ? (top5Tot / totMovAbs) * 100 : 0;

      // % flussi ricorrenti
      const recIn = inflows.filter(x => {
        const c = byCp.get(x.cp);
        return c && c.recurring;
      }).reduce((s, x) => s + x.amount, 0);
      const recOut = outflows.filter(x => {
        const c = byCp.get(x.cp);
        return c && c.recurring;
      }).reduce((s, x) => s + Math.abs(x.amount), 0);
      const pctRecIn = totIn ? (recIn / totIn) * 100 : 0;
      const pctRecOut = Math.abs(totOut) ? (recOut / Math.abs(totOut)) * 100 : 0;

      // -------- ANOMALIE (Section D) ----------
      const anomalies = core.detectCashFlowAnomalies(r, seriesDaily, cps, {
        meanB, totIn, totOut, pctRecIn, pctRecOut, concTop5, ggNeg, peakDays,
      });

      // -------- OPPORTUNITÀ COMMERCIALI (Section E) ----------
      const opportunities = core.generateCommercialOpportunities(r, cps, {
        meanB, totIn, totOut, pctRecIn, pctRecOut, concTop5, peakDays, ggNeg,
        crossBorder: r.filter(x => x.category === "Estero / Cross-Border").length,
      });

      return {
        rows: r, startDate, endDate, days,
        totIn, totOut, saldoNetto: totIn + totOut,
        n: r.length, avgTicketIn, avgTicketOut,
        seriesDaily, monthly,
        cps, topInCp, topOutCp,
        meanB, stdB, cv, ggNeg, peakDays, concTop5, pctRecIn, pctRecOut,
        anomalies, opportunities,
        initialBalance,
      };
    },

    /** Rule-based detection di anomalies tipiche on un statement conto Corporate. */
    detectCashFlowAnomalies(rows, seriesDaily, cps, agg) {
      const out = [];
      const factCp = cps.filter(c => c.category === "Factoring");
      if (factCp.length) {
        const totFact = factCp.reduce((s, c) => s + c.in, 0);
        const pct = agg.totIn ? (totFact / agg.totIn) * 100 : 0;
        if (pct > 12) {
          out.push({
            evidence: "Uso massivo di factoring",
            description: `Anticipo fatture for ${fmt.eurC(totFact)} (${fmt.pct(pct)} degli inflows) tramite ${factCp.map(c => c.cp).join(", ")}.`,
            impact: "Costo finanziario implicito high; risk concentration on singolo factor.",
            severita: pct > 25 ? "High" : "Average",
            action: "Revisione pricing factoring, valutare alternative di group o cessione pro-soluto.",
          });
        }
      }
      const poolCp = cps.filter(c => c.category === "Cash Pooling / Treasury");
      if (poolCp.length) {
        out.push({
          evidence: "Cash pooling / netting frequente",
          description: `Transactions ricorrenti verso ${poolCp[0].cp} for ${fmt.eurC(Math.abs(poolCp[0].out))}.`,
          impact: "Liquidity del client not remunerata a livello entity; opportunity di treasury centralizzata.",
          severita: "Average",
          action: "Proporre cash management centralizzato con sweep automatico e remunerazione del pool.",
        });
      }
      if (agg.ggNeg > 0) {
        out.push({
          evidence: "Balance negativo in some days",
          description: `Il balance è been sotto zero in ${agg.ggNeg} days del period.`,
          impact: "Risk sconfinamento e interessi passivi on scoperto.",
          severita: agg.ggNeg > 10 ? "High" : "Average",
          action: "Proporre linea elastic cash o reverse factoring for smoothing.",
        });
      }
      // Balance costantemente vicino a zero (CV low e balance average < ticket average)
      if (Math.abs(agg.meanB) < (rows.reduce((s, x) => s + Math.abs(x.amount), 0) / rows.length)) {
        out.push({
          evidence: "Balance costantemente vicino a zero",
          description: `Balance average ${fmt.eurC(agg.meanB)} contro ticket average ${fmt.eurC(rows.reduce((s, x) => s + Math.abs(x.amount), 0) / rows.length)}.`,
          impact: "Client con disciplina di treasury stretta: low liquidità giacente, costi on scoperto possibili.",
          severita: "Average",
          action: "Cash management dinamico + previsionale flussi 30/60 days.",
        });
      }
      // Commissioni bancarie ricorrenti
      const commCp = cps.filter(c => c.category === "Commissioni Bancarie");
      if (commCp.length) {
        const totComm = commCp.reduce((s, c) => s + Math.abs(c.out), 0);
        if (totComm > 5000) {
          out.push({
            evidence: "Commissioni bancarie ripetute",
            description: `Addebiti commissionali for ${fmt.eurC(totComm)} nel period (${commCp[0].n} transactions on ${commCp[0].cp}).`,
            impact: "Costo operativo elevato on micro-commissioni.",
            severita: "Low",
            action: "Proporre pacchetto flat bonifici / fee package GTB.",
          });
        }
      }
      // Concentration temporale fine month
      const endMonthMov = rows.filter(x => x.date.getDate() >= 25).length;
      if (endMonthMov / rows.length > 0.35) {
        out.push({
          evidence: "Concentration flussi a fine month",
          description: `${fmt.pct((endMonthMov / rows.length) * 100)} of transactions negli ultimi 5 days del month.`,
          impact: "Peaks di exposure operativa; window di risk di liquidità ristretta.",
          severita: "Average",
          action: "Distribuire flussi on 'payment runs' settimanali e usare execution advisory FX.",
        });
      }
      // Dipendenza few pagatori
      if (agg.concTop5 > 60) {
        out.push({
          evidence: "Dipendenza da few pagatori",
          description: `Top 5 counterparties pesano ${fmt.pct(agg.concTop5)} of flussi total.`,
          impact: "Risk concentration client high: cash flow vulnerabile.",
          severita: "High",
          action: "Proporre coverages credit insurance e diversification channel inflows.",
        });
      }
      // Transactions estero rilevanti
      const cb = rows.filter(x => x.category === "Estero / Cross-Border");
      if (cb.length) {
        const totCb = cb.reduce((s, x) => s + Math.abs(x.amount), 0);
        out.push({
          evidence: "Transactions estero rilevanti",
          description: `${cb.length} transactions cross-border for ${fmt.eurC(totCb)} (multi-currency).`,
          impact: "Exposure FX not structured; potential impact a P&L.",
          severita: "High",
          action: "Strategy hedging FX Forward/Swap rolling 3-6 months on flussi ricorrenti.",
        });
      }
      // Peaks di liquidità not remunerata
      if (agg.peakDays > 5) {
        out.push({
          evidence: "Peaks di liquidità not remunerata",
          description: `${agg.peakDays} giornate sopra +1.5σ del balance average.`,
          impact: "Liquidity giacente improduttiva on c/c ordinario.",
          severita: "Average",
          action: "Sweep automatico verso time deposit short term o money market funds.",
        });
      }
      return out;
    },

    /** Generate la lista opportunity commerciali (Section E) a partire dalle anomalies e dai pattern. */
    generateCommercialOpportunities(rows, cps, agg) {
      const out = [];
      const cb = rows.filter(x => x.category === "Estero / Cross-Border");
      if (cb.length) {
        out.push({
          area: "FX Risk Management",
          opportunita: "Coperture rolling on flussi USD/EUR ricorrenti",
          razionale: `${cb.length} transactions cross-border identificati, value tot ${fmt.eurC(cb.reduce((s, x) => s + Math.abs(x.amount), 0))}.`,
          product: "FX Forward 3-6M + execution advisory",
          priorita: "High", impattoRorac: "+1.5 – +2.5 p.p.",
        });
        out.push({
          area: "Trade & International",
          opportunita: "Payments cross-border e servizi estero",
          razionale: "Operatività in più currencies con uso di channel Voice not optimised.",
          product: "Pacchetto payments cross-border + Inbiz International",
          priorita: "Average", impattoRorac: "+0.4 – +0.8 p.p.",
        });
      }
      if (cps.some(c => c.category === "Factoring" && c.in > 50000)) {
        out.push({
          area: "Factoring evoluto",
          opportunita: "Revisione pricing factoring e alternative di group",
          razionale: "Anticipo fatture costituisce quota significativa degli inflows.",
          product: "Factoring Pro-Soluto Mediocredito + Reverse",
          priorita: "High", impattoRorac: "+0.8 – +1.2 p.p.",
        });
      }
      const commTot = cps.filter(c => c.category === "Commissioni Bancarie").reduce((s, c) => s + Math.abs(c.out), 0);
      if (commTot > 5000) {
        out.push({
          area: "Riduzione costi transazionali",
          opportunita: "Pacchetto flat bonifici e micro-commissioni",
          razionale: `Commissioni operative ${fmt.eurC(commTot)} nel period.`,
          product: "Bundle commissioni GTB CIB",
          priorita: "Low", impattoRorac: "+0.1 – +0.2 p.p.",
        });
      }
      if (cps.some(c => c.category === "Cash Pooling / Treasury")) {
        out.push({
          area: "Cash Management & Treasury",
          opportunita: "Optimisation cash pooling e netting di group",
          razionale: "Cash pooling già active, but senza remunerazione e reporting centralizzato.",
          product: "Cash Pooling evoluto + Reporting integrato",
          priorita: "Average", impattoRorac: "+0.5 – +1.0 p.p.",
        });
      }
      if (agg.peakDays > 5) {
        out.push({
          area: "Liquidity Management",
          opportunita: "Remunerare i peaks di liquidità",
          razionale: `${agg.peakDays} giornate con liquidità eccedente not remunerata.`,
          product: "Time deposit short term / MM fund",
          priorita: "Average", impattoRorac: "+0.3 – +0.6 p.p.",
        });
      }
      if (agg.ggNeg > 0) {
        out.push({
          area: "Cash Management",
          opportunita: "Linea elastic cash anti-sconfino",
          razionale: `${agg.ggNeg} days con balance negativo nel period.`,
          product: "Hot money / commercial paper line",
          priorita: "High", impattoRorac: "+0.4 – +0.7 p.p.",
        });
      }
      if (rows.filter(x => x.category === "Personale").length) {
        out.push({
          area: "Digital Banking",
          opportunita: "Automazione riconciliazioni e payments massivi",
          razionale: "Stipendi e payments ricorrenti presenti.",
          product: "Inbiz Massivo + integrazione contabile",
          priorita: "Low", impattoRorac: "+0.1 – +0.3 p.p.",
        });
      }
      return out;
    },

    /* =================================================================
       Peer benchmarking · Tab 3
       ================================================================= */

    /**
     * Compare il client con altri clients dello stesso sector
     * e band di Turnover. Calcola gap on FX revenues, numero products,
     * RORAC e coverage.
     */
    benchmarkClientVsPeers(client, allClients) {
      const sameInd = allClients.filter(c =>
        c.id_cliente !== client.id_cliente &&
        c.industry === client.industry &&
        c.fascia_pon === client.fascia_pon
      );
      const peers = sameInd.length >= 10
        ? sameInd
        : allClients.filter(c =>
            c.id_cliente !== client.id_cliente &&
            c.industry === client.industry
          );

      // Stats robuste: for every KPI, applico IQR-filter (1.5×) for reduce
      // l'effetto di few peer estremi on average e median.
      // robust(arr) → { mean, med, outlierCount, nUsed, nTotal }
      const robust = (arr) => {
        const clean = core.iqrFilter(arr).clean;
        const src = clean.length ? clean : arr;
        const mean = src.length ? src.reduce((s, v) => s + v, 0) / src.length : 0;
        const sorted = src.slice().sort((a, b) => a - b);
        let med = 0;
        if (sorted.length) {
          const i = Math.floor(sorted.length / 2);
          med = sorted.length % 2 ? sorted[i] : (sorted[i - 1] + sorted[i]) / 2;
        }
        return { mean, med, outlierCount: arr.length - clean.length, nUsed: src.length, nTotal: arr.length };
      };

      const peerRic   = peers.map(c => c.ricavi_fx || 0);
      const peerProd  = peers.map(c => c.num_prodotti_fx || 0);
      const peerRorac = peers.map(c => c.rorac_stimato).filter(v => v != null && v > 0);
      const peerCov   = peers.map(c => c.copertura_crossborder).filter(v => v != null && v > 0);
      const peerVol   = peers.map(c => c.vol_fx || 0);
      const peerCB    = peers.map(c => c.cross_border || 0);

      const cur = {
        revenues: client.ricavi_fx || 0,
        products: client.num_prodotti_fx || 0,
        rorac: client.rorac_stimato || 0,
        cov: client.copertura_crossborder || 0,
        vol: client.vol_fx || 0,
        cb: client.cross_border || 0,
      };
      const peerStat = {
        revenues: robust(peerRic),
        products: robust(peerProd),
        rorac: robust(peerRorac),
        cov: robust(peerCov),
        vol: robust(peerVol),
        cb: robust(peerCB),
      };

      const gapRicavi = peerStat.revenues.med - cur.revenues; // if positivo = underpenetrated
      const gapProd   = peerStat.products.med - cur.products;
      const gapRorac  = peerStat.rorac.med - cur.rorac;
      const oppStimata = Math.max(0, gapRicavi); // EUR aggiuntivi if allineato a median

      const totalOutliersRemoved =
        peerStat.revenues.outlierCount + peerStat.products.outlierCount +
        peerStat.rorac.outlierCount + peerStat.cov.outlierCount +
        peerStat.vol.outlierCount + peerStat.cb.outlierCount;

      return {
        peers, n: peers.length, peerStat, cur,
        gapRicavi, gapProd, gapRorac, oppStimata,
        totalOutliersRemoved,
      };
    },

    /** Generate la lista insights on misura for il client. */
    generateRORACImprovementSuggestions(client, bench, cashFlow) {
      const out = [];
      const isAttivo = !!client.attivo_fx;
      const numProd = client.num_prodotti_fx || 0;
      const cb = client.cross_border || 0;
      const cov = client.copertura_crossborder || 0;
      const hasFwd = !!client.ha_fwd;
      const hasFxs = !!client.ha_fxs;
      const trgs = client.trigger_attivi || [];
      const revenues = client.ricavi_fx || 0;

      // 1. Underpenetrated on FX Forward
      if (cb > 0 && !hasFwd) {
        out.push({
          title: "Client underpenetrated on FX Forward",
          product: "FX Forward",
          razionale: `Flussi cross-border ${fmt.eurC(cb)} but coverage forward not active.`,
          evidence: `Trigger GAP-07 (Not Coperto con CrossBorder) active. Coverage attuale ${fmt.pct(cov)}.`,
          peer: `I peer del sector ${client.industry || "—"} con Turnover simile have in average ${fmt.num(bench.peerStat.products.mean, 1)} products FX active (qui ${numProd}).`,
          impattoRorac: "+1.0 – +1.8 p.p.",
          effort: "Average",
          priorita: "High",
          prossimaAzione: "Proporre strategy di coverage rolling 3/6 months on flussi USD/EUR ricorrenti.",
        });
      }
      // 2. High op. spot con low margin
      if (isAttivo && (client.num_spot || 0) > 20 && revenues < bench.peerStat.revenues.med * 0.7) {
        out.push({
          title: "Operatività spot high but margin compresso",
          product: "Pricing review + Execution Advisory",
          razionale: `${client.num_spot} contratti spot generate only ${fmt.eurC(revenues)} (spread average low).`,
          evidence: "Tante operations voice senza pricing tiering.",
          peer: `Median FX revenues peer: ${fmt.eurC(bench.peerStat.revenues.med)}.`,
          impattoRorac: "+0.6 – +1.0 p.p.",
          effort: "Low",
          priorita: "High",
          prossimaAzione: "Tavolo pricing trimestrale con Trader/Sales + bundle execution advisory.",
        });
      }
      // 3. Client new con potential (TRD-06 / TRD-07)
      if (trgs.includes("TRD-07") || trgs.includes("GAP-01")) {
        out.push({
          title: "Client potential but inactive / latente",
          product: "FX Spot + Forward starter pack",
          razionale: "Trigger 'Inactive con potential' o 'Potential senza operatività' active.",
          evidence: `${client.trg_totali || 0} trigger commerciali total active sul client.`,
          peer: `Peer simili attivano in average ${fmt.num(bench.peerStat.products.mean, 1)} products FX.`,
          impattoRorac: "+0.8 – +1.2 p.p.",
          effort: "Average",
          priorita: "High",
          prossimaAzione: "Meeting di kick-off FX con CFO/Treasury + execution on prima coverage pilota.",
        });
      }
      // 4. Coverage via competitor
      if (trgs.includes("GAP-04")) {
        out.push({
          title: "Client coperto da banks concorrenti",
          product: "Bundle FX + Trade Finance + reporting",
          razionale: "Datapoint 'Forex derivatives usage = YES' con banks terze.",
          evidence: "DATAPOINT.Forex - Banks evidenzia presenza competitor.",
          peer: `Peer interni have share-of-wallet larger con la bank.`,
          impattoRorac: "+1.2 – +2.0 p.p.",
          effort: "High",
          priorita: "High",
          prossimaAzione: "Costruire offerta competitiva integrata e proposal di lead bank FX.",
        });
      }
      // 5. Upgrade verso FX Swap
      if (hasFwd && !hasFxs) {
        out.push({
          title: "Upgrade da FX Forward a FX Swap",
          product: "FX Swap",
          razionale: "Operatività on FWD consolidata; FXS migliora gestione roll-over.",
          evidence: "Trigger UPS-02 (FWD -> FXS) potenzialmente applicabile.",
          peer: `Peer con più di 2 products FX have RORAC average superiore di ~${fmt.pct(Math.max(0, bench.peerStat.rorac.med - (client.rorac_stimato || 0)))}.`,
          impattoRorac: "+0.5 – +0.8 p.p.",
          effort: "Low",
          priorita: "Average",
          prossimaAzione: "Workshop tecnico FX Swap con desk Treasury.",
        });
      }
      // 6. Ampliamento currencies
      if (numProd > 0 && (client.divise_spot || "").split(",").length < 2 && cb > 0) {
        out.push({
          title: "Ampliamento currencies FX",
          product: "Multi-currency FX coverage",
          razionale: "Operatività attualmente concentrated on few currencies nonostante flussi multi-country.",
          evidence: `Conti correnti in currency: ${client.cc_valute || "—"}`,
          peer: "Peer benchmark mostra 3-5 currencies active in average.",
          impattoRorac: "+0.3 – +0.6 p.p.",
          effort: "Low",
          priorita: "Average",
          prossimaAzione: "Mapping flussi for currency e proposal hedging multi-currency.",
        });
      }
      // 7. Da statement conto (if loaded)
      if (cashFlow && cashFlow.rows && cashFlow.rows.some(x => x.category === "Estero / Cross-Border")) {
        out.push({
          title: "Evidence from the statement conto: flussi esteri ricorrenti",
          product: "FX Forward rolling + cash management internazionale",
          razionale: `Identificati ${cashFlow.rows.filter(x => x.category === "Estero / Cross-Border").length} transactions cross-border in the statement conto.`,
          evidence: "Vedi Tab 2 · Section D (Anomalies) e Section E (Opportunità).",
          peer: "Coerente con pattern peer del sector.",
          impattoRorac: "+0.8 – +1.5 p.p.",
          effort: "Average",
          priorita: "High",
          prossimaAzione: "Cross-referenziare evidence EC con pricing FX e propose piano hedging structured.",
        });
      }
      // 8. Peaks liquidità (Tab 2)
      if (cashFlow && cashFlow.peakDays > 5) {
        out.push({
          title: "Peaks di liquidità not remunerata",
          product: "Time deposit + sweep automatico",
          razionale: `Identificati ${cashFlow.peakDays} days con liquidità eccedente in the statement conto.`,
          evidence: "Section D Tab 2.",
          peer: "Best practice sectoral: remunerazione automatica peaks >1.5σ.",
          impattoRorac: "+0.2 – +0.4 p.p.",
          effort: "Low",
          priorita: "Low",
          prossimaAzione: "Configurare sweep verso products money market short term.",
        });
      }

      // Ordina for priority
      const prioRank = { "High": 0, "Average": 1, "Low": 2 };
      return out.sort((a, b) => prioRank[a.priorita] - prioRank[b.priorita]);
    },

    /** Generate strategy iniziale (3-5 step) prima della chat. */
    generateInitialStrategy(client, suggestions, bench) {
      const top = suggestions.slice(0, 4);
      const steps = top.map((s, i) => `${s.title} — ${s.prossimaAzione}`);
      if (!steps.length) {
        steps.push("Approfondimento qualitativo con il client for costruire pipeline FX.");
      }
      // Insight di posizionamento
      const ind = client.industry || "—";
      const title = `Piano commerciale ${client.id_cliente?.slice(0, 8) || "Client"} · sector ${ind}`;
      return { title, steps };
    },

    /**
     * updateStrategyFromChat → riceve la strategy iniziale + la
     * question of the utente e restituisce la new strategy.
     */
    updateStrategyFromChat(initialStrategy, message, client, suggestions, bench, cashFlow) {
      const q = (message || "").toLowerCase();
      const newSteps = initialStrategy.steps.slice();
      let note = "Strategy ricalibrata in base alla richiesta.";
      let title = initialStrategy.title;

      if (/quick win|prioritar|veloce|subito/.test(q)) {
        // Only low-effort, priority high
        const qw = suggestions.filter(s => s.effort === "Low" || s.priorita === "High").slice(0, 3);
        return {
          title: `Quick win · ${client.id_cliente?.slice(0, 8) || "Client"}`,
          steps: qw.length
            ? qw.map(s => `${s.title} — ${s.prossimaAzione}`)
            : ["Pricing review FX on volumes spot esistenti.", "Bundle commissioni GTB.", "Setup execution advisory."],
          note: "Filter: only actions quick-win, effort low, ROI rapido.",
        };
      }
      if (/conservativ|sicuro|prudent|low risk/.test(q)) {
        const cons = suggestions.filter(s => /forward|hedging|cash management|reporting|advisory/i.test(s.product)).slice(0, 4);
        return {
          title: `Strategy conservative · ${client.id_cliente?.slice(0, 8) || "Client"}`,
          steps: cons.length
            ? cons.map(s => `${s.title} — ${s.prossimaAzione}`)
            : ["Coperture FX Forward on flussi noti.", "Cash management.", "Reporting integrato."],
          note: "Filter: products hedging, no strutturati/leveraged.",
        };
      }
      if (/aggressiv|spinta|cross-?sell/.test(q)) {
        const agg = suggestions.slice(0, 6);
        return {
          title: `Strategy aggressive · ${client.id_cliente?.slice(0, 8) || "Client"}`,
          steps: agg.length
            ? agg.map(s => `${s.title} — ${s.prossimaAzione}`)
            : initialStrategy.steps,
          note: "Strategy full cross-sell: all i insights active.",
        };
      }
      if (/rorac/.test(q)) {
        const r = suggestions.filter(s => /\+1\.|\+2/.test(s.impattoRorac)).slice(0, 4);
        return {
          title: `Focus on RORAC · ${client.id_cliente?.slice(0, 8) || "Client"}`,
          steps: r.length ? r.map(s => `${s.title} — ${s.prossimaAzione} (impact ${s.impattoRorac})`) : initialStrategy.steps,
          note: "Filter: massimo impact on RORAC estimated.",
        };
      }
      // default fallback: aggiunge un check post-chat
      newSteps.push(`Approfondimento puntuale richiesto: "${message}"`);
      return { title: initialStrategy.title, steps: newSteps, note };
    },

    // =================================================================
    // ============== TAB 4 · PORTFOLIO ANALYTICS CROSS-RM ==============
    // =================================================================

    /**
     * Calcola statistiche aggregate for ciascun RM del database.
     * Restituisce una lista di oggetti, uno for RM, ognuno con KPI.
     * Outcome cached perché il calculation è pesante (5000+ clients).
     */
    _rmStatsCache: null,
    computeAllRmStats() {
      if (core._rmStatsCache) return core._rmStatsCache;
      const data = core.loadClientData();
      const byRm = new Map();
      for (const c of data.clients) {
        const rm = c.rm || "—";
        if (!byRm.has(rm)) byRm.set(rm, []);
        byRm.get(rm).push(c);
      }
      const stats = [];
      for (const [rm, clients] of byRm.entries()) {
        if (clients.length === 0) continue;
        const k = core.calculatePortfolioKPIs(clients);
        const ricavoCli = clients.length > 0 ? k.ricavoTotFX / clients.length : 0;
        const ricavoSuPon = k.ponTotal > 0 ? k.ricavoTotFX / k.ponTotal : 0;
        stats.push({
          rm,
          n: clients.length,
          ponTot: k.ponTotal,
          ponMed: k.ponMedio,
          ricavoTotFX: k.ricavoTotFX,
          ricavoCli,
          ricavoSuPon,
          attivipct: k.attiviFXPct,
          nAttivi: k.attiviFX,
          nSotto: k.sottoFX,
          sottopct: clients.length > 0 ? (k.sottoFX / clients.length) * 100 : 0,
          roracMed: k.roracMedio,
          c5: k.top5pct,
          c10: k.top10pct,
          nPotAlto: k.potAlto,
          nPotMed: k.potMedio,
        });
      }
      core._rmStatsCache = stats;
      return stats;
    },

    /**
     * Rimozione outlier con metodo IQR (Tukey fences).
     * Restituisce { clean, outlierCount, lo, hi } dove `clean` è l'array
     * filtrato e `outlierCount` è il numero di values esclusi.
     * Usa fence k=1.5 (standard); con n < 8 not filter (campione insufficiente).
     */
    iqrFilter(values, k = 1.5) {
      const arr = values.filter(v => v != null && isFinite(v));
      if (arr.length < 8) return { clean: arr.slice(), outlierCount: 0, lo: -Infinity, hi: Infinity };
      const sorted = arr.slice().sort((a, b) => a - b);
      const quantile = (p) => {
        const i = (sorted.length - 1) * p;
        const lo = Math.floor(i), hi = Math.ceil(i);
        return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo);
      };
      const q1 = quantile(0.25);
      const q3 = quantile(0.75);
      const iqr = q3 - q1;
      const lo = q1 - k * iqr;
      const hi = q3 + k * iqr;
      const clean = sorted.filter(v => v >= lo && v <= hi);
      return { clean, outlierCount: arr.length - clean.length, lo, hi, q1, q3 };
    },

    /**
     * Benchmark del RM selezionato rispetto a all gli altri RM.
     * Average / top quartile / best are calculated DOPO rimozione outlier (IQR 1.5×)
     * for evitare che few RM estremi distorcano la rappresentazione.
     * Il "best (robusto)" è il massimo dopo aver tagliato i top outlier.
     */
    benchmarkRm(rmSelected) {
      const all = core.computeAllRmStats();
      const self = all.find(x => x.rm === rmSelected);
      if (!self) return null;
      const others = all.filter(x => x.rm !== rmSelected);

      const kpiKeys = [
        { key: "ricavoTotFX",  label: "FX Revenues total",   fmt: "eur",      higherBetter: true  },
        { key: "ricavoCli",    label: "FX Revenues / client",fmt: "eur",      higherBetter: true  },
        { key: "ricavoSuPon",  label: "FX Revenues / Turnover", fmt: "permille", higherBetter: true  },
        { key: "attivipct",    label: "% Penetration FX",  fmt: "pct",      higherBetter: true  },
        { key: "roracMed",     label: "RORAC average",        fmt: "pct",      higherBetter: true  },
        { key: "sottopct",     label: "% Underpenetrated",   fmt: "pct",      higherBetter: false },
        { key: "ponTot",       label: "Turnover aggregato", fmt: "eur",      higherBetter: true  },
        { key: "n",            label: "Numero clients",     fmt: "num",      higherBetter: true  },
      ];

      const rows = kpiKeys.map(({ key, label, fmt, higherBetter }) => {
        const rawVals = others.map(x => x[key]).filter(v => v != null && isFinite(v));
        const { clean, outlierCount, q1, q3 } = core.iqrFilter(rawVals);
        const cleanSorted = clean.slice().sort((a, b) => a - b);
        const mean = clean.length > 0 ? clean.reduce((s, v) => s + v, 0) / clean.length : 0;
        const q75 = q3 != null ? q3 : (cleanSorted.length > 0 ? cleanSorted[Math.floor(cleanSorted.length * 0.75)] : 0);
        // "Best" robusto: massimo (o minimo) DOPO rimozione outlier estremi
        const best = higherBetter
          ? (cleanSorted[cleanSorted.length - 1] || 0)
          : (cleanSorted[0] || 0);
        const selfVal = self[key] || 0;
        const gap = selfVal - mean;
        // Flag if il value del RM è esso stesso un outlier (positivo o negativo)
        const selfIsOutlier = cleanSorted.length > 0 && (selfVal < cleanSorted[0] || selfVal > cleanSorted[cleanSorted.length - 1]);
        return {
          key, label, fmt, higherBetter,
          selfVal, mean, q75, best, gap,
          outlierCount, nUsed: clean.length, nTotal: rawVals.length,
          selfIsOutlier,
        };
      });

      // Ranking del RM on ciascun KPI (qui considero TUTTI gli RM, not filtrati)
      const rankings = {};
      kpiKeys.forEach(({ key, higherBetter }) => {
        const sorted = [...all].sort((a, b) =>
          higherBetter ? (b[key] || 0) - (a[key] || 0) : (a[key] || 0) - (b[key] || 0)
        );
        rankings[key] = {
          pos: sorted.findIndex(x => x.rm === rmSelected) + 1,
          total: all.length,
        };
      });

      // ----- OPPORTUNITÀ PORTAFOGLIO -----
      // Calculation 3 scenari di "uplift" on FX Revenues, basati on FX Revenues/client:
      //   - scenario MEDIANA      = if allinei FX Revenues/client alla median RM
      //   - scenario TOP QUARTILE = if raggiungi il 75° percentile (target aspirazionale)
      //   - scenario BEST         = if raggiungi il best performer (massimo teorico)
      // Every scenario: opportunity = max(0, target − FX Revenues/client RM) × N clients RM.
      // Le statistiche are calculated dopo rimozione outlier (IQR 1.5×).
      //
      // Il KPI main mostrato in dashboard è il TOP QUARTILE (più indicativo for
      // un piano commerciale ambizioso but realistico).
      const ricCliBench = (() => {
        const raw = all.map(x => x.ricavoCli).filter(v => v != null && isFinite(v));
        const { clean } = core.iqrFilter(raw);
        const arr = (clean.length ? clean : raw).slice().sort((a, b) => a - b);
        if (!arr.length) return { median: 0, q75: 0, best: 0, nUsed: 0 };
        const median = arr[Math.floor(arr.length / 2)];
        const q75    = arr[Math.floor(arr.length * 0.75)];
        const best   = arr[arr.length - 1];
        return { median, q75, best, nUsed: arr.length };
      })();
      const uplift = (target) => Math.max(0, target - self.ricavoCli) * self.n;
      const oppMediana    = uplift(ricCliBench.median);
      const oppTopQuart   = uplift(ricCliBench.q75);
      const oppBest       = uplift(ricCliBench.best);

      // Quanti outlier overall are been rimossi (for messaggistica UI)
      const totalOutliersRemoved = rows.reduce((s, r) => s + r.outlierCount, 0);

      return {
        self, others, rows, rankings,
        // KPI main = scenario top quartile (richiesta RM)
        oppPortafoglio: oppTopQuart,
        // All gli scenari + i 3 target di riferimento
        oppMediana, oppTopQuart, oppBest,
        targetRicCli: ricCliBench,
        // legacy field
        medianRicCli: ricCliBench.median,
        totalRm: all.length,
        totalOutliersRemoved,
      };
    },

    /**
     * Cluster commerciale of clients del RM.
     * Restituisce for every client il cluster di appartenenza + lista for cluster.
     *
     * Il classifier è robusto ai data null: usa sia campi numerici che
     * trigger commerciali (trigger_attivi[]) come segnali alternativi.
     */
    classifyClientsForPortfolio(clients) {
      // "Top 5 da defend" = i 5 clients che generate più FX Revenues
      // (are il value vero del portfolio del RM, not la size turnover).
      const ricSorted = clients.slice().sort((a, b) => (b.ricavi_fx || 0) - (a.ricavi_fx || 0));
      const top5Ids = new Set(ricSorted.filter(c => (c.ricavi_fx || 0) > 0).slice(0, 5).map(c => c.id_cliente));

      // Soglie dimensionali (Turnover) usate only for il cluster "Dormienti"
      // (Turnover significativo but FX Revenues ≈ 0).
      const ponVals = clients.map(c => c.turnover || 0).filter(v => v > 0).sort((a, b) => a - b);
      const medianPon = ponVals.length > 0 ? ponVals[Math.floor(ponVals.length / 2)] : 0;

      const clusters = {
        "Priority FX": { color: "#006D3F", icon: "★", clients: [], action: "Schedulare meeting con il CFO entro 5 days e propose la prima coverage forward." },
        "Repricing":     { color: "#C4A572", icon: "$", clients: [], action: "Pricing review trimestrale: confrontare spread vs benchmark e propose uplift selettivo." },
        "Cross-selling": { color: "#3B82F6", icon: "↗", clients: [], action: "Estendere il set di products FX active (forward, swap, multi-currency)." },
        "Defend":     { color: "#7C3AED", icon: "■", clients: [], action: "Review commerciale trimestrale + pricing dedicato + stewardship relazione senior." },
        "Dormienti":     { color: "#F59E0B", icon: "z", clients: [], action: "Contatto diretto: verificare if opera FX con altre banks; propose execution test." },
        "Low priority":{ color: "#94A3B8", icon: "·", clients: [], action: "Maintain coverage di base; no spinta commerciale dedicata nel breve." },
      };

      const hasTrigger = (c, codes) => {
        const trg = c.trigger_attivi || [];
        return codes.some(code => trg.includes(code));
      };

      const assignments = new Map();
      clients.forEach(c => {
        const pon = c.turnover || 0;
        const ric = c.ricavi_fx || 0;
        const cb = c.cross_border || 0;
        const vol = c.vol_fx || 0;
        const nProd = c.num_prodotti_fx || 0;
        const rorac = c.rorac_stimato;
        const pot = c.potential || "Trascurabile";
        const active = c.attivo_fx === true;
        const trg = c.trg_totali || 0;
        const id = c.id_cliente;

        // ---- 1. DIFENDERE: top 5 for FX Revenues (value portfolio) ----
        if (top5Ids.has(id) && ric > 0) {
          assignments.set(id, "Defend");
          return;
        }
        // ---- 2. REPRICING: active FX con margin low ----
        //  - rorac_stimato < 10 (esplicito), OPPURE
        //  - trigger TRD-02 (FX revenues in forte calo) o TRD-03 (in calo) o GAP-06 (sotto-coperto)
        //  - oppure active con vol > 100k e revenues low
        if (active && (
          (rorac != null && rorac < 10) ||
          hasTrigger(c, ["TRD-02", "TRD-03", "GAP-06"]) ||
          (vol > 100000 && ric < 10000)
        )) {
          assignments.set(id, "Repricing");
          return;
        }
        // ---- 3. CROSS-SELLING: active con set parziale ----
        //  - num_prodotti_fx 1-2 esplicito
        //  - oppure trigger UPS-01/UPS-02/UPS-04 (upsell potential)
        if (active && (
          (nProd >= 1 && nProd <= 2) ||
          hasTrigger(c, ["UPS-01", "UPS-02", "UPS-04"])
        )) {
          assignments.set(id, "Cross-selling");
          return;
        }
        // ---- 4. DORMIENTI: Turnover high but not active / revenues nulli ----
        //  - Turnover >= median AND (not active OR revenues ~0)
        //  - oppure trigger GAP-04 (coperto da competitor) o GAP-07 (not coperto con CB)
        if (
          (pon >= medianPon && (!active || ric < 1000)) ||
          (cb > 0 && !active) ||
          hasTrigger(c, ["GAP-04", "GAP-07", "TRD-07"])
        ) {
          assignments.set(id, "Dormienti");
          return;
        }
        // ---- 5. PRIORITARI FX: potential High/Average not still attivato ----
        if (
          (pot === "High" || pot === "Average") &&
          (trg >= 3 || cb > 0)
        ) {
          assignments.set(id, "Priority FX");
          return;
        }
        // ---- 6. fallback: low priority ----
        assignments.set(id, "Low priority");
      });

      clients.forEach(c => {
        const cl = assignments.get(c.id_cliente);
        if (clusters[cl]) clusters[cl].clients.push(c);
      });

      return { clusters, assignments };
    },

    /**
     * Score di priority di un client for la pipeline operativa.
     */
    clientPriorityScore(c, peerMedianRicFx) {
      const potBonus = { "High": 3, "Average": 2, "Low": 1, "Trascurabile": 0 }[c.potential || "Trascurabile"] || 0;
      const ric = c.ricavi_fx || 0;
      const gap = Math.max(0, (peerMedianRicFx || 0) - ric);
      const pon = Math.log10(Math.max(1, c.turnover || 1));
      return potBonus * 3 + (gap / 1000) + pon;
    },

    /**
     * Top clients priority del portfolio.
     */
    topPriorityClients(clients, limit = 12) {
      const ricSorted = clients.map(c => c.ricavi_fx || 0).sort((a, b) => a - b);
      const peerMedRic = ricSorted.length > 0 ? ricSorted[Math.floor(ricSorted.length / 2)] : 0;
      const { assignments } = core.classifyClientsForPortfolio(clients);
      return clients
        .map(c => ({
          ...c,
          _cluster: assignments.get(c.id_cliente) || "Low priority",
          _score: core.clientPriorityScore(c, peerMedRic),
        }))
        .filter(c => c._cluster !== "Low priority")
        .sort((a, b) => b._score - a._score)
        .slice(0, limit);
    },

    /**
     * Insights di portfolio (campagne, not actions puntuali).
     */
    generatePortfolioSuggestions(rmSelected, clients, bench) {
      const { clusters } = core.classifyClientsForPortfolio(clients);
      const suggs = [];
      const hasTrg = (c, codes) => {
        const trg = c.trigger_attivi || [];
        return codes.some(code => trg.includes(code));
      };

      // 1. Campagna FX Forward on clients con cross-border senza Forward active
      //    Il campo ha_fwd è spesso null: usiamo "not active FX" come proxy if nProd=0,
      //    altrimenti il flag esplicito ha_fwd===false.
      const targetFwd = clients.filter(c => {
        const cb = c.cross_border || 0;
        const pon = c.turnover || 0;
        if (cb <= 0 || pon <= 0) return false;
        // If has flag esplicito → uso quello
        if (c.ha_fwd === true) return false;
        if (c.ha_fwd === false) return true;
        // Altrimenti (null) → considero target if not active FX o only SPOT
        if (!c.attivo_fx) return true;
        if (hasTrg(c, ["UPS-01", "OPE-02", "GAP-03"])) return true; // SPOT -> FWD
        return false;
      });
      if (targetFwd.length >= 3) {
        const cbTot = targetFwd.reduce((s, c) => s + (c.cross_border || 0), 0);
        suggs.push({
          title: "Campagna FX Forward on clients export underpenetrated",
          cluster: "Priority FX + Dormienti",
          nClienti: targetFwd.length,
          clientiPrincipali: targetFwd.sort((a, b) => (b.cross_border || 0) - (a.cross_border || 0)).slice(0, 5).map(c => c.id_cliente),
          evidence: `${targetFwd.length} clients con cross-border (total ${fmt.eurC(cbTot)}) senza coverage FX Forward active.`,
          benchmark: bench && bench.rankings.attivipct ? `Posizione RM on penetration FX: #${bench.rankings.attivipct.pos}/${bench.rankings.attivipct.total}.` : "",
          product: "FX Forward / FX Swap (rolling)",
          impattoRicavi: `+${fmt.eurC(Math.max(targetFwd.length * 8000, cbTot * 0.0015))}`,
          impattoRorac: "+0.4 – +0.8 p.p.",
          priorita: "High",
          effort: "Average",
          action: "Estrarre lista, prioritizzare for cross-border decrescente, schedulare 5 meeting/week for 4 weeks.",
        });
      }

      // 2. Defend top 5 (for FX Revenues = value portfolio CIB FX)
      const top5 = clusters["Defend"].clients;
      const top5Ric = top5.reduce((s, c) => s + (c.ricavi_fx || 0), 0);
      const totRic = clients.reduce((s, c) => s + (c.ricavi_fx || 0), 0);
      const top5Pct = totRic > 0 ? (top5Ric / totRic) * 100 : 0;
      if (top5.length > 0 && top5Pct > 25) {
        suggs.push({
          title: "Stewardship structured on top 5 contributors del portfolio FX",
          cluster: "Defend",
          nClienti: top5.length,
          clientiPrincipali: top5.map(c => c.id_cliente),
          evidence: `I top 5 clients generate il <b>${fmt.pct(top5Pct)} of FX Revenues</b> del portfolio (€${fmt.eurC(top5Ric)}). Perderne uno costerebbe tra €${fmt.eurC(top5Ric / top5.length / 2)} e €${fmt.eurC(top5Ric / top5.length)} di FX revenues/anno.`,
          benchmark: bench ? `Concentration top5 RM on FX Revenues. Vedi section B for il comparison vs altri RM.` : "",
          product: "FX Advisory, pricing dedicato, coverages tailor-made",
          impattoRicavi: "Retention (no growth diretto, but evita perdite)",
          impattoRorac: "Protegge la base FX revenues attuale",
          priorita: "High",
          effort: "High",
          action: "Review commerciale trimestrale + stewardship senior/RM + ownership condivisa con manager on top 5 for FX Revenues.",
        });
      }

      // 3. Repricing selettivo
      const repClients = clusters["Repricing"].clients;
      if (repClients.length >= 2) {
        suggs.push({
          title: "Repricing selettivo on clients con volumes high e margin low",
          cluster: "Repricing",
          nClienti: repClients.length,
          clientiPrincipali: repClients.sort((a, b) => (b.vol_fx || 0) - (a.vol_fx || 0)).slice(0, 5).map(c => c.id_cliente),
          evidence: `${repClients.length} clients generate volumes FX significativi but con RORAC sotto la soglia 10%.`,
          benchmark: bench && bench.rankings.roracMed ? `Posizione RM on RORAC average: #${bench.rankings.roracMed.pos}/${bench.rankings.roracMed.total}.` : "",
          product: "Pricing review FX Spot/Forward",
          impattoRicavi: "+5-10% spread on clients target",
          impattoRorac: "+0.3 – +0.6 p.p.",
          priorita: "Average",
          effort: "Average",
          action: "Identificare clients con spread sotto benchmark interno e prepare proposal commerciale con motivazione (es. servizio FX dedicato).",
        });
      }

      // 4. Cross-selling
      const xsell = clusters["Cross-selling"].clients;
      if (xsell.length >= 3) {
        suggs.push({
          title: "Cross-selling products FX on clients con set parziale",
          cluster: "Cross-selling",
          nClienti: xsell.length,
          clientiPrincipali: xsell.sort((a, b) => (b.turnover || 0) - (a.turnover || 0)).slice(0, 5).map(c => c.id_cliente),
          evidence: `${xsell.length} clients active on 1-2 products FX, median peer 2.5. Room for upsell.`,
          benchmark: "Median products FX peer: ~2.5/4",
          product: "Forward / Swap / DCS",
          impattoRicavi: `+${fmt.eurC(xsell.length * 3000)}`,
          impattoRorac: "+0.2 – +0.4 p.p.",
          priorita: "Average",
          effort: "Low",
          action: "Pacchetto upsell dedicato: una proposal semplice for client, focus sul product più 'naturale' for il suo business.",
        });
      }

      // 5. Dormienti
      const dorm = clusters["Dormienti"].clients;
      if (dorm.length >= 3) {
        suggs.push({
          title: "Riattivazione clients dormienti FX",
          cluster: "Dormienti",
          nClienti: dorm.length,
          clientiPrincipali: dorm.sort((a, b) => (b.turnover || 0) - (a.turnover || 0)).slice(0, 5).map(c => c.id_cliente),
          evidence: `${dorm.length} clients con Turnover sopra median but FX revenues ~0. Spesso operano FX con altre banks.`,
          benchmark: bench && bench.rankings.sottopct ? `Posizione RM on % underpenetrated: #${bench.rankings.sottopct.pos}/${bench.rankings.sottopct.total}.` : "",
          product: "FX Spot + payments cross-border + inflows estero",
          impattoRicavi: `+${fmt.eurC(dorm.length * 5000)}`,
          impattoRorac: "+0.3 – +0.5 p.p.",
          priorita: "Average",
          effort: "Average",
          action: "Contatto diretto: 'Vediamo if i Vostri flussi esteri possono passare also da noi'. Test execution on 1 currency.",
        });
      }

      // 6. Reduce concentration (if top5 on FX Revenues > 50%)
      if (top5Pct > 50) {
        const midSize = clients
          .filter(c => !top5.find(t => t.id_cliente === c.id_cliente))
          .filter(c => (c.potential === "High" || c.potential === "Average"))
          .sort((a, b) => (b.turnover || 0) - (a.turnover || 0))
          .slice(0, 15);
        if (midSize.length >= 5) {
          suggs.push({
            title: "Riduzione concentration FX Revenues: develop il mid-tier",
            cluster: "Priority FX + Cross-selling",
            nClienti: midSize.length,
            clientiPrincipali: midSize.slice(0, 5).map(c => c.id_cliente),
            evidence: `L'<b>${fmt.pct(top5Pct)} of FX Revenues</b> è on top 5 contributors. Develop i ${midSize.length} clients mid-tier ad high potential rebalances il portfolio e reduces il risk di churn concentrated.`,
            benchmark: "Best practice: top5 < 40% for portfolios diversificati.",
            product: "Pacchetto base FX + GTB for mid-tier",
            impattoRicavi: `+${fmt.eurC(midSize.length * 4000)}`,
            impattoRorac: "+0.2 – +0.5 p.p.",
            priorita: "Average",
            effort: "High",
            action: "Creare pipeline structured on 10-15 mid-tier, almeno 3 contatti/month on 6 months.",
          });
        }
      }

      // Ordine: priority High prima, poi effort low prima
      const prioRank = { "High": 0, "Average": 1, "Low": 2 };
      const effRank  = { "Low": 0, "Average": 1, "High": 2 };
      suggs.sort((a, b) => (prioRank[a.priorita] - prioRank[b.priorita]) || (effRank[a.effort] - effRank[b.effort]));
      return suggs;
    },

    /**
     * Funnel commerciale del portfolio.
     */
    portfolioFunnel(clients) {
      const total = clients.length;
      const potential = clients.filter(c => (c.cross_border || 0) > 0 || (c.trg_totali || 0) >= 2).length;
      const priority = clients.filter(c => (c.trg_totali || 0) >= 4).length;
      const contattaSubito = clients.filter(c => (c.trg_totali || 0) >= 4 && (c.potential === "High" || c.potential === "Average")).length;
      const altoImpatto = clients.filter(c => (c.trg_totali || 0) >= 6 && (c.turnover || 0) > 5e6).length;
      return [
        { name: "All i clients", value: total },
        { name: "Con potential FX", value: potential },
        { name: "Priority (4+ trigger)", value: priority },
        { name: "Da contattare subito", value: contattaSubito },
        { name: "Ad high impact", value: altoImpatto },
      ];
    },

    /**
     * Strategy portfolio iniziale (pre-chat).
     */
    generatePortfolioStrategy(rmSelected, clients, suggs, bench) {
      const top = suggs.slice(0, 5);
      const steps = top.map(s => `${s.title} — ${s.action} [${s.nClienti} clients]`);
      const weakest = bench && bench.rows
        ? bench.rows
            .filter(r => r.higherBetter ? r.gap < 0 : r.gap > 0)
            .sort((a, b) => Math.abs(b.gap / (b.mean || 1)) - Math.abs(a.gap / (a.mean || 1)))
        : [];
      const weakLabel = weakest[0] ? weakest[0].label : null;
      return {
        title: `Piano commerciale portfolio · ${rmSelected}`,
        steps: steps.length ? steps : ["Discovery del portfolio: identificare i 5 clients più dimensionalmente rilevanti e qualificare bisogni FX."],
        note: weakLabel
          ? `Focus prioritario: ${weakLabel} (main gap vs average RM).`
          : "Strategy balanced on sviluppo + retention + repricing.",
      };
    },
  };

  // espongo `core` come "backend" for debugging consolle
  window.CIB_CORE = core;

  // ===================================================================
  // ========================================================
  // InfoModal · spiegazioni KPI/Chart/Tables/Sections
  // ========================================================
  // ===================================================================
  /**
   * Componente modale singleton.
   * Si active via attributo data-info-id on the elemento target. Il value
   * of the attributo has forma "<tipo>:<key>" (es. "kpi:totalPON",
   * "chart:chartConcentration", "table:tblClients", "section:stratPre").
   * Il modulo search la definizione corrispondente in window.INFO_DEF e
   * costruisce dinamicamente il body del modale.
   */
  const InfoModal = (function () {
    let backdrop, modal, titleEl, eyebrowEl, bodyEl;
    let isOpen = false;

    function init() {
      backdrop = document.getElementById("info-modal-backdrop");
      modal = document.getElementById("info-modal");
      titleEl = document.getElementById("info-modal-title");
      eyebrowEl = document.getElementById("info-modal-eyebrow");
      bodyEl = document.getElementById("info-modal-body");
      if (!backdrop) return;

      backdrop.addEventListener("click", (e) => {
        if (e.target === backdrop) close();
      });
      document.getElementById("info-modal-close").addEventListener("click", close);
      document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && isOpen) close();
      });

      // Delegate clicks on any [data-info-id]
      document.body.addEventListener("click", (e) => {
        const target = e.target.closest("[data-info-id]");
        if (!target) return;
        // Evita interferenze con bottoni interni a card (es. "→ Tab 3")
        if (e.target.closest("button,a,input,select,textarea")) return;
        // Evita doppio fire if è già un info-icon contenuto
        const id = target.getAttribute("data-info-id");
        if (id) {
          e.preventDefault();
          open(id);
        }
      });
    }

    /** Risolve una definizione a partire da una key composta "tipo:name". */
    function resolve(infoId) {
      if (!infoId || !window.INFO_DEF) return null;
      const [type, key] = String(infoId).split(":");
      const root = window.INFO_DEF[type];
      if (!root) return null;
      const def = root[key];
      if (typeof def === "function") return null; // suggestionDetail usa altro path
      return def ? { ...def, _type: type } : null;
    }

    function open(infoId, customDef) {
      const def = customDef || resolve(infoId);
      if (!def) {
        // Definizione missing: messaggio neutro
        renderMissing(infoId);
      } else {
        renderDef(def, infoId);
      }
      backdrop.classList.add("open");
      backdrop.setAttribute("aria-hidden", "false");
      isOpen = true;
    }

    function close() {
      if (!backdrop) return;
      backdrop.classList.remove("open");
      backdrop.setAttribute("aria-hidden", "true");
      isOpen = false;
    }

    function eyebrowForType(t) {
      return {
        kpi: "KPI",
        chart: "Chart",
        table: "Table",
        section: "Section",
        suggestion: "Insight",
        opportunity: "Opportunità",
      }[t] || "Explanation";
    }

    function renderDef(def, infoId) {
      eyebrowEl.textContent = eyebrowForType(def._type || (infoId || "").split(":")[0]);
      titleEl.textContent = def.title || "Explanation";
      const sections = [];

      if (def.description) {
        sections.push(`<div class="info-section"><h4>Description</h4><p>${nl2br(escapeHtml(def.description))}</p></div>`);
      }
      if (def.calculation) {
        sections.push(`<div class="info-section"><h4>Metodo di calculation</h4><p>${nl2br(escapeHtml(def.calculation))}</p></div>`);
      }
      if (def.formula) {
        sections.push(`<div class="info-section"><h4>Formula</h4><pre>${escapeHtml(def.formula)}</pre></div>`);
      }
      if (def.variables && def.variables.length) {
        const tags = def.variables.map(v => `<span class="info-tag">${escapeHtml(v)}</span>`).join("");
        sections.push(`<div class="info-section"><h4>Variables utilizzate</h4><div>${tags}</div></div>`);
      }
      if (def.assumptions) {
        sections.push(`<div class="info-section"><h4>Assumptions</h4><p>${nl2br(escapeHtml(def.assumptions))}</p></div>`);
      }
      if (def.managerialInterpretation) {
        sections.push(`<div class="info-section"><h4>Interpretation manageriale</h4><p>${nl2br(escapeHtml(def.managerialInterpretation))}</p></div>`);
      }
      if (def.suggestedActions && def.suggestedActions.length) {
        const items = def.suggestedActions.map(a => `<li>${nl2br(escapeHtml(a))}</li>`).join("");
        sections.push(`<div class="info-section"><h4>Actions suggerite</h4><ul>${items}</ul></div>`);
      }
      if (def.notes) {
        sections.push(`<div class="info-section"><h4>Note</h4><p>${nl2br(escapeHtml(def.notes))}</p></div>`);
      }
      bodyEl.innerHTML = sections.join("") ||
        `<div class="info-section"><p>Explanation not still disponibile for questo elemento.</p></div>`;
    }

    function renderMissing(infoId) {
      eyebrowEl.textContent = "Explanation";
      titleEl.textContent = "Definizione not disponibile";
      bodyEl.innerHTML = `<div class="info-section"><p>For l'elemento <code>${escapeHtml(infoId || "(unknown)")}</code> not è still been registrata una scheda esplicativa. Questo KPI è calculated utilizzando le colonne disponibili nel file. Some variables teoricamente utili not are presenti nel dataset.</p></div>`;
    }

    function escapeHtml(s) {
      return String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    }
    function nl2br(s) {
      return s.replace(/\n/g, "<br/>");
    }

    return { init, open, close, _resolve: resolve };
  })();
  window.InfoModal = InfoModal;

  // ===================================================================
  // ========================================================
  // Agent · motore chat conversazionale composito (anti-template)
  // ========================================================
  // ===================================================================
  /**
   * Sparring partner commerciale CIB. NON è un LLM but una macchina
   * di composizione di answers che evita strutture template-fisse.
   *
   * Architettura:
   *  - detectIntents(msg, history) -> [{ intent, weight, slots }]
   *      Più intent possono be riconosciuti contemporaneamente
   *      (es. "write me email aggressive for il CFO" = email + tone:aggressive + ruolo:CFO).
   *
   *  - compose(intents, ctx, msg, been, history) -> { html, stateDelta, didUpdateStrategy }
   *      Every answer è costruita assemblando:
   *      1) opener variato (pool random, niente ripetizioni a breve termine)
   *      2) body sostanziale (numeri dinamici dal contesto, not stringhe pre-compilate)
   *      3) recommendation operativa
   *      4) closing question (opzionale, ~50% of volte)
   *      Every componente attinge a un pool di variazioni così la stessa
   *      question riformulata produce answers sintatticamente diverse.
   *
   *  - Memoria conversazionale: lo been contiene tone, focusProducts,
   *    excludeComplex, outputRequests, topicsCovered (intent passati),
   *    lastOpeners (for evitare ripetere lo stesso opener).
   *
   * COLLEGAMENTO LLM FUTURO:
   *   La funzione compose() può be sostituita 1:1 con una call fetch
   *   a un endpoint /api/{client|portfolio}-strategy-chat passando msg,
   *   history e ctx. Il system prompt è in window.Agent.SYSTEM_PROMPTS.
   *   La part di update strategy post-chat (stateDelta) resta lato client.
   */
  const Agent = (function () {
    "use strict";

    const SYSTEM_PROMPTS = {
      client:
        "Are un agent commerciale CIB specializzato in products FX e GTB. Aiuti il Relationship Manager a migliorare il RORAC del client selezionato. Rispondi come uno sparring partner commerciale esperto. Usa only i data disponibili in the dashboard. Not inventare data missing. If un given not è disponibile, state it chiaramente. Proponi actions concrete, prioritarie, commercialmente realistiche. Every answer must poter aggiornare la strategy commerciale post-chat.",
      portfolio:
        "Are un agent commerciale CIB specializzato in gestione di portfolios Corporate, products FX e GTB. Aiuti il Relationship Manager a migliorare performance, penetration FX e RORAC del suo portfolio. Rispondi come uno sparring partner commerciale esperto. Usa only i data disponibili in the dashboard. Not inventare data missing. If un given not è disponibile, state it. Proponi actions concrete, prioritarie, realistiche. Every answer must poter aggiornare la strategy portfolio post-chat.",
    };

    // ========================================================
    // Pool di componenti linguistici
    // ========================================================
    const OPENERS = {
      neutral: [
        "Then,",
        "Vediamo.",
        "Ok, ragioniamoci.",
        "Guardando i numeri,",
        "Ti rispondo guardando i data.",
        "Ottima question.",
        "Vediamo cosa dicono i data.",
        "Mi piace la question.",
        "Answer breve:",
        "Provo a darti un punto di vista.",
        "Riassumo come la vedo.",
        "Punto di vista of data:",
      ],
      aggressive: [
        "Andiamo sul concreto.",
        "Senza giri di parole:",
        "Direttamente:",
        "If you want do il numero, ecco la rotta.",
        "Spingere si può, te lo dico subito.",
        "Vado dritto al punto.",
      ],
      conservative: [
        "Procediamo con calma.",
        "Vado conservative.",
        "Con cautela:",
        "Senza forzare la mano:",
        "Approccio difensivo:",
        "Tenendo low il risk:",
      ],
      quickwin: [
        "Ti elenco only cose veloci.",
        "Quick win:",
        "Cose che parts subito:",
        "Roba di 2 weeks:",
        "Actions rapide:",
      ],
      caution: [
        "Attenzione, qui c'è un caveat.",
        "Occhio a una cosa:",
        "Ti segnalo un risk:",
        "Mi fermo un momento:",
      ],
    };

    const CONNECTIVES = [
      "Therefore", "Detto questo", "For cui", "Da qui", "Insomma",
      "Outcome", "Morale", "In pratica", "La mossa è", "Operativamente",
    ];

    const CLOSINGS = {
      open_question: [
        "Vuoi che entriamo nel dettaglio?",
        "Posso espandere on una di queste?",
        "Ti torna come direzione?",
        "Procediamo on questa rotta?",
        "Preferisci un altro angolo?",
        "Ti preparo qualcosa di più operativo?",
        "Vuoi che lo trasformi in email/script?",
        "Te lo riformulo in modo più sintetico?",
        "Ti elenco i clients coinvolti uno for uno?",
      ],
      affirmative: [
        "Procedi.",
        "È la direzione giusta.",
        "On questo not avrei dubbi.",
        "Mossa solida.",
      ],
      empty: [""],
    };

    // ========================================================
    // Util
    // ========================================================
    const rnd = arr => arr[Math.floor(Math.random() * arr.length)];
    /** sceglie un elemento dal pool che NON sia been usato negli ultimi N (been.lastOpeners) */
    function pickFresh(pool, recent, n = 3) {
      const fresh = pool.filter(x => !recent.includes(x));
      const choice = fresh.length > 0 ? rnd(fresh) : rnd(pool);
      recent.unshift(choice);
      while (recent.length > n) recent.pop();
      return choice;
    }
    function escapeHtml(s) {
      return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    }
    function md(s) {
      // mini markdown → HTML safe
      let h = escapeHtml(s)
        .replace(/\*\*(.+?)\*\*/g, "<b>$1</b>")
        .replace(/__(.+?)__/g, "<b>$1</b>")
        .replace(/`([^`]+)`/g, '<code class="bg-ink-50 px-1 rounded">$1</code>');
      const lines = h.split("\n");
      const out = []; let inUl = false;
      for (const ln of lines) {
        const isBullet = /^\s*(?:[-•])\s+/.test(ln);
        if (isBullet) {
          if (!inUl) { out.push("<ul>"); inUl = true; }
          out.push(`<li>${ln.replace(/^\s*[-•]\s+/, "")}</li>`);
        } else {
          if (inUl) { out.push("</ul>"); inUl = false; }
          out.push(ln);
        }
      }
      if (inUl) out.push("</ul>");
      return out.join("<br/>").replace(/<br\/>\s*<ul>/g, "<ul>").replace(/<\/ul>\s*<br\/>/g, "</ul>");
    }
    function missingPill(label) {
      return `<span class="missing-data-pill">given not disponibile</span><span class="text-ink-400 text-[11px]"> ${escapeHtml(label)}</span>`;
    }
    function chooseOpener(been) {
      const recent = (been.lastOpeners = been.lastOpeners || []);
      let pool;
      if (been.tone === "aggressive") pool = [...OPENERS.aggressive, ...OPENERS.neutral.slice(0, 4)];
      else if (been.tone === "conservative") pool = [...OPENERS.conservative, ...OPENERS.neutral.slice(0, 4)];
      else if (been.tone === "quickwin") pool = [...OPENERS.quickwin, ...OPENERS.neutral.slice(0, 4)];
      else pool = OPENERS.neutral;
      return pickFresh(pool, recent, 4);
    }
    function chooseClosing(been, alwaysQuestion = false) {
      const recent = (been.lastClosings = been.lastClosings || []);
      const r = Math.random();
      if (alwaysQuestion || r < 0.55) return pickFresh(CLOSINGS.open_question, recent, 4);
      if (r < 0.75) return pickFresh(CLOSINGS.affirmative, recent, 3);
      return "";
    }
    function refToPast(been) {
      // If in passato il tono è been impostato, ne does un mini riferimento
      const past = been.topicsCovered || [];
      if (been.tone === "conservative" && !been._refdConservative && past.length > 1) {
        been._refdConservative = true;
        return rnd([
          "Coerente con il tono conservative che mi have chiesto,",
          "Restando nel profilo conservative:",
          "Tenendo l'approccio low-risk che have indicato:",
        ]);
      }
      if (been.tone === "aggressive" && !been._refdAggressive && past.length > 1) {
        been._refdAggressive = true;
        return rnd([
          "On the linea aggressive che have indicato,",
          "In ottica spinta:",
          "Con la pressione che you want mettere:",
        ]);
      }
      if (been.focusProducts && been.focusProducts.length === 1 && !been._refdFocus) {
        been._refdFocus = true;
        const p = been.focusProducts[0].toUpperCase();
        return rnd([
          `Data point che you want restare on ${p},`,
          `Tenendo il focus on ${p},`,
          `Con la lente only on ${p},`,
        ]);
      }
      return "";
    }

    // ========================================================
    // Default been
    // ========================================================
    function defaultState() {
      return {
        tone: "default",
        focusProducts: [],
        excludeComplex: false,
        outputRequests: [],
        topicsCovered: [],
        lastOpeners: [],
        lastClosings: [],
        questionCount: 0,
      };
    }

    // ========================================================
    // Intent detection
    // ========================================================
    /**
     * Riconosce uno o più intent dal messaggio.
     * Restituisce array di intent objects. L'ordine è priority.
     */
    function detectIntents(msg, been, mode) {
      const lc = (msg || "").toLowerCase();
      const intents = [];

      // ---- tone / mood (modificano lo been, but not are intent finali da soli) ----
      const toneMatches = [];
      if (/(conservativ|prudent|sicur|low risk|low.?risk|niente.?risk|cautel)/i.test(lc)) toneMatches.push("conservative");
      if (/(aggressiv|spinta|massim|full.?cross|tirare|spingere)/i.test(lc)) toneMatches.push("aggressive");
      if (/(quick.?win|veloce|rapid|subito|in.?fretta|2.?weeks)/i.test(lc)) toneMatches.push("quickwin");
      if (/(rorac|margin|reddit)/i.test(lc)) toneMatches.push("focus_rorac");

      // ---- product focus ----
      if (/forward|fwd|hedging/i.test(lc) && !/(less.?forward|no.?forward|niente.?forward)/i.test(lc)) {
        if (!been.focusProducts.includes("forward")) been.focusProducts.push("forward");
      }
      if (/\bspot\b/i.test(lc) && !/no.?spot|niente.?spot/i.test(lc)) {
        if (!been.focusProducts.includes("spot")) been.focusProducts.push("spot");
      }
      if (/\bswap\b|fxs/i.test(lc)) {
        if (!been.focusProducts.includes("swap")) been.focusProducts.push("swap");
      }
      if (/(opzioni|tarf|collar|strutturat|barrier)/i.test(lc) && !/(no.?opzioni|niente.?opzion|esclud.*opzion|less.?opzion)/i.test(lc)) {
        if (!been.focusProducts.includes("options")) been.focusProducts.push("options");
      }
      if (/(no.?opzioni|niente.?opzion|esclud.*opzion|niente.?strutturat|not.?wants.?prodott.?compless|senza.?compless|più.?sempl)/i.test(lc)) {
        been.excludeComplex = true;
        been.focusProducts = been.focusProducts.filter(x => x !== "options");
      }

      // Apply tone modifications to been
      toneMatches.forEach(t => {
        if (t === "conservative") been.tone = "conservative";
        if (t === "aggressive") been.tone = "aggressive";
        if (t === "quickwin") been.tone = "quickwin";
        if (t === "focus_rorac") { /* keep current tone, just adds focus */ }
      });

      // ---- output requests ----
      if (/(email|email|e-email|scriv.*email|scriv.*email|messaggio.*scritto)/i.test(lc)) {
        intents.push({ intent: "compose_mail", weight: 0.95 });
        if (!been.outputRequests.includes("email")) been.outputRequests.push("email");
      }
      if (/(script.*call|script.*chiamat|telefonat.*comm|telefonata|chiamat.*comm)/i.test(lc)) {
        intents.push({ intent: "compose_script", weight: 0.9 });
        if (!been.outputRequests.includes("script")) been.outputRequests.push("script");
      }
      if (/(meeting|incontro|prepar.*riunion|prepar.*meeting|prepare for me.*incontr)/i.test(lc)) {
        intents.push({ intent: "prepare_meeting", weight: 0.85 });
        if (!been.outputRequests.includes("meeting")) been.outputRequests.push("meeting");
      }
      if (/(agenda|piano.*days|piano.*week|prossim.*days|prossim.*week|day for day)/i.test(lc)) {
        intents.push({ intent: "agenda", weight: 0.95 });
      }
      if (/(follow.?up|follow up.*30|piano.*follow)/i.test(lc)) {
        intents.push({ intent: "followup_plan", weight: 0.9 });
      }
      if (/(email.*manager|email.*capo|email.*supervisore|email.*manager|email.*head)/i.test(lc)) {
        intents.push({ intent: "internal_mail", weight: 0.92 });
      }

      // ---- Portfolio-specific intents ----
      if (mode === "portfolio") {
        if (/(10.?client|dieci.?client|client.*da.?chiam|client.*chiamar|client.?week|chi I must chiama)/i.test(lc)) {
          intents.push({ intent: "p_call_list", weight: 0.95 });
        }
        if (/(comparison.*altri.?rm|altri.?rm|vs.?rm|come mi comparison|vs average|peggior.*average|sotto average|dove are peggio)/i.test(lc)) {
          intents.push({ intent: "p_vs_rm", weight: 0.9 });
        }
        if (/(money.?sul.?tavolo|denaro.?lasciato|opport.*persa|value at stake|tavolo)/i.test(lc)) {
          intents.push({ intent: "p_money_on_table", weight: 0.9 });
        }
        if (/(campagna.?(fx|forward)|piano.*campagna|prepare for me.*campagna)/i.test(lc)) {
          intents.push({ intent: "p_campaign", weight: 0.9, slots: { product: /forward|fwd/.test(lc) ? "forward" : (/spot/.test(lc) ? "spot" : "fx") } });
        }
        if (/(reduce.*concentr|diversific|concentration.?portaf|less.?concentrat)/i.test(lc)) {
          intents.push({ intent: "p_reduce_concentration", weight: 0.85 });
        }
        if (/(cluster.*aggred|quale cluster|cluster.?prior)/i.test(lc)) {
          intents.push({ intent: "p_top_cluster", weight: 0.8 });
        }
        if (/(client.*potenz|client.*high.?potenz|più.?potenz|client.?più.?promet)/i.test(lc)) {
          intents.push({ intent: "p_high_potential", weight: 0.85 });
        }
        if (/(client.?sottopenetrat|piano.?sottopenetrat|sottopenetrat)/i.test(lc)) {
          intents.push({ intent: "p_underpenetrated", weight: 0.82 });
        }
      }

      // ---- Client-specific intents ----
      if (mode === "client") {
        if (/(quale prodott|prodott.*propor|propor.*for primo|cosa propon|prodott.*adatto)/i.test(lc)) {
          intents.push({ intent: "c_product_first", weight: 0.9 });
        }
        if (/(perché.*sottopenetrat|perche.*sotto|perch.*not.?svilupp)/i.test(lc)) {
          intents.push({ intent: "c_why_underpenetrated", weight: 0.85 });
        }
        if (/(peer|stesso sector|chi stai confront|quali peer|confront)/i.test(lc)) {
          intents.push({ intent: "c_peers", weight: 0.8 });
        }
        if (/(domani|oggi|imm.*action|action concret|cosa faccio|next best action)/i.test(lc)) {
          intents.push({ intent: "c_next_action", weight: 0.85 });
        }
        if (/(evidence|argoment|convincere|motivo|razionale)/i.test(lc)) {
          intents.push({ intent: "c_evidence_pitch", weight: 0.8 });
        }
      }

      // ---- Shared intents ----
      if (/(data mancan|cosa missing|piu precis|data not.*disponi|info missing|che given.*serv)/i.test(lc)) {
        intents.push({ intent: "missing_data", weight: 0.9 });
      }
      if (/(riformul|più.?sintet|sinteti|riassum|breve|sintetizza|più.?short)/i.test(lc)) {
        intents.push({ intent: "reformulate", weight: 0.85 });
      }
      if (/(perché|spiegami|spiega.*scelta|razionale.*scelta|chiarisci)/i.test(lc)) {
        intents.push({ intent: "explain_choice", weight: 0.5 });
      }
      if (/^(grazie|perfetto|ok grazie|bene grazie|ottimo grazie)$/i.test(lc.trim())) {
        intents.push({ intent: "thanks", weight: 1 });
      }

      // ---- Tone-only intents (richiede ricalibratura senza altri output) ----
      const isToneOnly = toneMatches.length > 0 && intents.length === 0;
      if (isToneOnly) {
        intents.push({ intent: "recalibrate", weight: 0.9 });
      }

      // ---- Fallback ----
      if (intents.length === 0) {
        intents.push({ intent: "free_dialogue", weight: 0.5 });
      }

      // Marca il topic come coperto
      intents.forEach(i => {
        if (!been.topicsCovered.includes(i.intent)) been.topicsCovered.push(i.intent);
      });

      return intents;
    }

    // ========================================================
    // Handlers for intent (mode CLIENT)
    // ========================================================
    function clientName(ctx) { return ctx.client?.id_cliente || "il client"; }
    function valOrMissing(v, label, formatter = (x) => x) {
      if (v == null || (typeof v === "number" && !isFinite(v))) return missingPill(label);
      return formatter(v);
    }

    const clientHandlers = {
      c_product_first(ctx, been) {
        const sugg = filterSuggestionsByState(ctx.suggestions || [], been);
        if (!sugg.length) {
          return `Sul portfolio attuale di <b>${escapeHtml(clientName(ctx))}</b> not ho identificato products con priority high. Ti propongo di partire da una discovery call: ${rnd(["capire cash management, currencies prevalenti, frequency payments esteri", "qualificare bisogni FX e GTB", "mappare i flussi cross-border for currency"])}.`;
        }
        const s = sugg[0];
        const cli = ctx.client;
        const lines = [];
        lines.push(`For <b>${escapeHtml(cli.id_cliente)}</b> partirei da <b>${escapeHtml(s.title)}</b> (product: ${escapeHtml(s.product)}).`);
        const reasonBits = [];
        if (cli.cross_border > 0) reasonBits.push(`flussi cross-border di ${fmt.eurC(cli.cross_border)}`);
        if (cli.num_prodotti_fx === 0) reasonBits.push("nessun product FX active (client greenfield)");
        else if (cli.num_prodotti_fx === 1) reasonBits.push(`only ${cli.num_prodotti_fx} product FX active`);
        if (cli.copertura_crossborder != null && cli.copertura_crossborder < 30) reasonBits.push(`coverage FX ${fmt.pct(cli.copertura_crossborder)} (median peer ~${fmt.pct(ctx.bench?.peerStat?.cov?.med || 30)})`);
        if (reasonBits.length) lines.push(`Razionale: ${reasonBits.join(", ")}.`);
        lines.push(`Impact estimated: <b>${escapeHtml(s.impattoRorac)}</b> di RORAC, effort ${escapeHtml(s.effort).toLowerCase()}.`);
        lines.push(`<i>Next:</i> ${escapeHtml(s.prossimaAzione)}`);
        return lines.join("\n");
      },

      c_why_underpenetrated(ctx, been) {
        const cli = ctx.client; const bench = ctx.bench;
        const reasons = [];
        if ((cli.cross_border || 0) > 0 && !cli.ha_fwd) reasons.push(`has cross-border for ${fmt.eurC(cli.cross_border)} but <b>nessun FX Forward active</b>`);
        if (cli.copertura_crossborder != null && cli.copertura_crossborder < 20) reasons.push(`coverage FX appena ${fmt.pct(cli.copertura_crossborder)} (peer ~${fmt.pct(bench?.peerStat?.cov?.med || 25)})`);
        if (cli.num_prodotti_fx === 0) reasons.push("è greenfield: nessun product FX attivato");
        else if (cli.num_prodotti_fx === 1 && cli.ha_spot) reasons.push("opera only spot (missing forward/swap)");
        if ((cli.trigger_attivi || []).includes("GAP-04")) reasons.push("trigger <b>GAP-04</b>: opera FX con banks concorrenti");
        if ((cli.trg_totali || 0) >= 6) reasons.push(`${cli.trg_totali} trigger commerciali active not still monetizzati`);
        if (!reasons.length) reasons.push("rispetto ai peer not risulta particularly underpenetrated — il radar in section B mostra only lievi gap");
        const opener = chooseOpener(been);
        const main = reasons.length === 1
          ? `Il motivo main è uno only: ${reasons[0]}.`
          : `Più fattori: ${reasons.slice(0, 4).map(r => `(${reasons.indexOf(r)+1}) ${r}`).join("; ")}.`;
        return `${opener} ${main}`;
      },

      c_peers(ctx) {
        const cli = ctx.client; const bench = ctx.bench;
        if (!bench) return missingPill("benchmark peer del client");
        const peerInfo = [
          `<b>Sector</b>: ${escapeHtml(cli.industry || "n/d")}`,
          `<b>Band turnover</b>: ${escapeHtml(cli.fascia_pon || "n/d")}`,
          `<b>Numerosità peer</b>: ${bench.n}${bench.n < 10 ? " (filter rilassato al only sector — il sottocampione di band turnover was < 10)" : ""}`,
          `<b>Median FX revenues peer</b>: ${fmt.eurC(bench.peerStat.revenues.med)}`,
          `<b>Median N° products FX</b>: ${bench.peerStat.products.med.toFixed(1)}`,
          `<b>Median coverage FX</b>: ${fmt.pct(bench.peerStat.cov.med)}`,
        ];
        return `I peer usati for il comparison:\n- ${peerInfo.join("\n- ")}`;
      },

      c_next_action(ctx, been) {
        const sugg = filterSuggestionsByState(ctx.suggestions || [], been);
        const first = sugg[0];
        const cli = ctx.client;
        if (!first) return `For ${escapeHtml(cli.id_cliente)} l'action di domani è una <b>discovery call di 20 minuti</b>: chiedi al CFO currencies prevalenti, frequency payments esteri, coverage attuale. Senza queste 3 info, qualunque proposal sarebbe a indovinare.`;
        return `For domani mattina: <b>${escapeHtml(first.prossimaAzione)}</b>. Razionale (1 frase): ${escapeHtml(first.razionale)}. Output atteso entro giovedì: ${rnd(["calendario meeting", "primo no/yes dal CFO", "lista currencies e flussi"])}.`;
      },

      c_evidence_pitch(ctx) {
        const cli = ctx.client; const bench = ctx.bench;
        const facts = [];
        if ((cli.cross_border || 0) > 0) facts.push(`flussi cross-border <b>${fmt.eurC(cli.cross_border)}</b>`);
        if (cli.num_prodotti_fx === 0) facts.push("nessun product FX active");
        else facts.push(`${cli.num_prodotti_fx}/4 products FX active (median peer ${bench?.peerStat?.products?.med?.toFixed(1) || "n/d"})`);
        if (cli.copertura_crossborder != null) facts.push(`coverage FX <b>${fmt.pct(cli.copertura_crossborder)}</b>`);
        if (bench && bench.gapRicavi > 0) facts.push(`gap FX revenues vs peer <b>${fmt.eurC(bench.gapRicavi)}</b>`);
        if (ctx.cashFlow) facts.push(`${(ctx.cashFlow.rows || []).filter(x => x.category === "Estero / Cross-Border").length} transactions cross-border osservati a statement conto`);
        if (!facts.length) facts.push(missingPill("evidence sufficienti — serve qualificare bisogni in discovery"));
        return `<b>Evidence da usare</b> in pitch on ${escapeHtml(cli.id_cliente)}:\n- ${facts.join("\n- ")}`;
      },

      compose_mail(ctx, been) {
        const cli = ctx.client; const bench = ctx.bench;
        const sugg = filterSuggestionsByState(ctx.suggestions || [], been);
        const first = sugg[0];
        const toneOpener = {
          conservative: "in an ottica conservative di gestione del risk FX",
          aggressive: "con un piano articolato for cogliere appieno l'opportunity",
          quickwin: "con focus on actions rapide a low impact operativo",
        }[been.tone] || "in linea con il vostro profilo operativo";
        const fwdOnly = been.focusProducts.length === 1 && been.focusProducts[0] === "forward";
        const productSentence = fwdOnly
          ? "una strategy di coverage FX basata on FX Forward, evitando strutturati complessi."
          : first ? `<b>${escapeHtml(first.title)}</b>: ${escapeHtml(first.razionale)}` : "una review completa della relazione FX.";

        const subj = rnd([
          `Proposal partnership FX – ${escapeHtml(cli.industry || "vostro sector")}`,
          `Punto on relazione FX – ${escapeHtml(cli.id_cliente)}`,
          `Spunti operativi on flussi FX – ${escapeHtml(cli.industry || "vostra area")}`,
        ]);
        const opener = rnd([
          "from the analisi of flussi della Vostra company emergono evidence che vorremmo condividere",
          "dal lavoro che stiamo facendo on clients del Vostro sector ho notato un paio di temi che credo Vi interessino",
          "approfondendo i data operativi on the relazione FX ho individuato spazi di miglioramento concreti",
        ]);
        const body = `<div class="bg-ink-50 border border-ink-100 rounded-lg p-3 mt-1 font-mono text-[12px]" style="white-space:pre-wrap; line-height:1.5"><b>Oggetto:</b> ${subj}\n\nGentile [Name CFO],\n\n${opener} ${escapeHtml(toneOpener)}:\n\n${cli.cross_border > 0 ? `• flussi cross-border 2025 di ${fmt.eurC(cli.cross_border)}\n` : ""}${(cli.num_prodotti_fx < (bench?.peerStat?.products?.med || 2)) ? `• penetration FX limitata (${cli.num_prodotti_fx}/4 products vs median peer ${(bench?.peerStat?.products?.med || 0).toFixed(1)})\n` : ""}${bench?.oppStimata > 1000 ? `• opportunity estimated di ${fmt.eurC(bench.oppStimata)}/anno if allineati alla median del sector\n` : ""}\nProponiamo ${fwdOnly ? "" : "in particolare "}${productSentence}\n\nSaremmo lieti di approfondire in un incontro di 30 minuti con Lei e il Vostro team Treasury.\n\nCordiali saluti,\n[Name RM]\nCorporate &amp; Investment Banking</div>`;
        return `Draft email for <b>${escapeHtml(cli.id_cliente)}</b> ${been.tone !== "default" ? `(tono: <i>${been.tone}</i>)` : ""}${fwdOnly ? " · focus FX Forward" : ""}:\n${body}`;
      },

      compose_script(ctx, been) {
        const cli = ctx.client; const bench = ctx.bench;
        const sugg = filterSuggestionsByState(ctx.suggestions || [], been);
        const first = sugg[0];
        const cb = cli.cross_border || 0;
        const covPct = cli.copertura_crossborder != null ? fmt.pct(cli.copertura_crossborder) : "not disponibile";
        const peerCov = fmt.pct(bench?.peerStat?.cov?.med || 25);
        const script = [
          `<b>Apertura (15s)</b>: «Good morning, are [Name] del CIB di [Bank]. La chiamo perché c'è un punto on Vostri flussi FX che I wanted discutere con Lei.»`,
          `<b>Hook given (30s)</b>: «Avete movimentato <b>${fmt.eurC(cb)}</b> in cross-border, but la coverage FX è ${covPct} — i peer del sector <i>${escapeHtml(cli.industry || "—")}</i> are mediamente al <b>${peerCov}</b>.»`,
          `<b>Proposal (60s)</b>: «Volevo proporVi <b>${escapeHtml(first?.product || "una review FX structured")}</b>. ${escapeHtml(first?.razionale || "Vi spiego in due punti il razionale.")} L'impact estimated è di <b>${escapeHtml(first?.impattoRorac || "qualche decimo di RORAC")}</b>, con effort commerciale ${escapeHtml(first?.effort || "moderato").toLowerCase()}.»`,
          `<b>Obiezione tipo "quanto ci costa?"</b>: si tratta di execution on flussi che già fate; not aumenta capitale assorbito in modo significativo.`,
          `<b>Close (15s)</b>: «Le mando an analisi di 1 pagina entro fine week e fissiamo 30 min con il Vostro CFO entro 10 days?»`,
        ];
        return `Script di call (~3 min) for <b>${escapeHtml(cli.id_cliente)}</b>:\n- ${script.join("\n- ")}`;
      },

      prepare_meeting(ctx, been) {
        const cli = ctx.client; const bench = ctx.bench;
        const sugg = filterSuggestionsByState(ctx.suggestions || [], been);
        const top3 = sugg.slice(0, 3);
        const checklist = [
          `<b>Apertura (3 min)</b>: come si posiziona ${escapeHtml(cli.id_cliente)} nel sector ${escapeHtml(cli.industry || "—")}.`,
          `<b>Hook data (5 min)</b>: Turnover ${fmt.eurC(cli.turnover)}, cross-border ${fmt.eurC(cli.cross_border)}, ${cli.num_prodotti_fx || 0}/4 products FX (vs median peer ${(bench?.peerStat?.products?.med || 0).toFixed(1)}).`,
          `<b>Proposal (10 min)</b>: ` + (top3.length ? top3.map((s, i) => `(${i + 1}) ${escapeHtml(s.title)}`).join(" · ") : "discovery of bisogni FX."),
          `<b>Closing (5 min)</b>: opportunity estimated <b>${fmt.eurC(bench?.oppStimata || 0)}</b>/anno; allineare 1-pager + scheduling kick-off entro 2 weeks.`,
        ];
        return `Checklist meeting con CFO di <b>${escapeHtml(cli.id_cliente)}</b>:\n- ${checklist.join("\n- ")}`;
      },
    };

    // ========================================================
    // Handlers for intent (mode PORTFOLIO)
    // ========================================================
    const portfolioHandlers = {
      p_call_list(ctx, been) {
        const top = (ctx.topClients || []).slice(0, 10);
        if (!top.length) return "Not riesco a estrarre una lista significativa: il portfolio has few clients qualificati. " + missingPill("data di priority");
        const opener = chooseOpener(been);
        const intro = rnd([
          "Ecco i 10 names on cui mettere il telefono.",
          "Lista pronta: questi are i 10 da call.",
          "Te li ho sorted for impact estimated.",
        ]);
        const items = top.map((c, i) =>
          `<b>${i + 1}. ${escapeHtml(c.id_cliente)}</b> · ${escapeHtml(c.industry || "—")} · Turnover ${fmt.eurC(c.turnover)} · cluster <i>${escapeHtml(c._cluster)}</i>` +
          (c.cross_border > 0 ? ` · cross-border ${fmt.eurC(c.cross_border)}` : "")
        );
        return `${opener} ${intro}\n- ${items.join("\n- ")}\n${rnd(["Vuoi che ti tiri fuori uno script di call dedicato for i primi 3?", "Te li raggruppo for industry, if preferisci?", "Posso prepare una email-tipo personalizzabile on questi 10."])}`;
      },

      p_vs_rm(ctx, been) {
        const bench = ctx.bench;
        if (!bench) return missingPill("benchmark RM");
        const opener = chooseOpener(been);
        const punti = [];
        const weak = bench.rows.filter(r => r.higherBetter ? r.gap < 0 : r.gap > 0)
          .sort((a, b) => Math.abs(b.gap / (b.mean || 1)) - Math.abs(a.gap / (a.mean || 1))).slice(0, 3);
        const strong = bench.rows.filter(r => r.higherBetter ? r.gap > 0 : r.gap < 0)
          .sort((a, b) => Math.abs(b.gap / (b.mean || 1)) - Math.abs(a.gap / (a.mean || 1))).slice(0, 2);
        if (strong.length) {
          punti.push(`<b>Dove are sopra average</b>: ${strong.map(r => `${escapeHtml(r.label)} (gap ${formatGap(r)})`).join(", ")}.`);
        }
        if (weak.length) {
          punti.push(`<b>Dove are sotto average</b>: ${weak.map(r => `${escapeHtml(r.label)} (gap ${formatGap(r)})`).join(", ")}.`);
        }
        const ranks = bench.rankings;
        const rankParts = [];
        if (ranks.ricavoTotFX) rankParts.push(`FX Revenues #${ranks.ricavoTotFX.pos}/${ranks.ricavoTotFX.total}`);
        if (ranks.attivipct) rankParts.push(`Penetration FX #${ranks.attivipct.pos}/${ranks.attivipct.total}`);
        if (ranks.roracMed) rankParts.push(`RORAC #${ranks.roracMed.pos}/${ranks.roracMed.total}`);
        if (rankParts.length) punti.push(`<b>Posizioni</b>: ${rankParts.join(" · ")}.`);
        const focus = weak[0] ? `Il fronte da attaccare for primo è chiaramente <b>${escapeHtml(weak[0].label)}</b>.` : "Are sopra average on all i KPI main — concentrated on retention.";
        const closing = chooseClosing(been);
        return `${opener} Ti riassumo il comparison.\n${punti.join("\n")}\n\n${focus}${closing ? " " + closing : ""}`;
      },

      p_money_on_table(ctx, been) {
        const bench = ctx.bench;
        if (!bench) return missingPill("benchmark RM");
        const oppQ = bench.oppTopQuart || 0;
        const oppM = bench.oppMediana || 0;
        const sotto = (ctx.clients || []).filter(c => !c.attivo_fx);
        const dorm = sotto.filter(c => (c.turnover || 0) > 1e6).length;
        const opener = chooseOpener({ ...been, tone: "aggressive" });
        return `${opener} Estimate of money <b>fuori dal tavolo</b> for ${escapeHtml(ctx.rm)}:\n` +
          `- <b>${fmt.eurC(oppQ)}/anno</b> if ti allinei al <b>top quartile</b> RM on FX Revenues/client (target aspirazionale).\n` +
          `- <b>${fmt.eurC(oppM)}/anno</b> nello scenario conservative (median RM).\n` +
          `- <b>${dorm}</b> clients dormienti con Turnover > 1M oggi a zero FX revenues (probabilmente operano FX altrove).\n` +
          `- Realisticamente catturabile in 12 months (30-50% del gap top quartile): ~${fmt.eurC(oppQ * 0.4)}.\n\n` +
          rnd([
            "Vuoi che lo trasformi in piano operativo for trimestre?",
            "Ti tiro fuori la lista clients dietro a questo numero?",
            "Procediamo a costruire la campagna Q1 on questo value?",
          ]);
      },

      p_campaign(ctx, been, slots) {
        const product = (slots && slots.product) || "fx";
        const productName = product === "forward" ? "FX Forward" : product === "spot" ? "FX Spot" : "FX";
        let targets;
        if (product === "forward") {
          targets = (ctx.clients || []).filter(c => !c.ha_fwd && (c.cross_border || 0) > 0).sort((a, b) => (b.cross_border || 0) - (a.cross_border || 0));
        } else if (product === "spot") {
          targets = (ctx.clients || []).filter(c => !c.ha_spot && (c.turnover || 0) > 1e6).sort((a, b) => (b.turnover || 0) - (a.turnover || 0));
        } else {
          targets = (ctx.clients || []).filter(c => !c.attivo_fx && (c.turnover || 0) > 1e6).sort((a, b) => (b.turnover || 0) - (a.turnover || 0));
        }
        const top10 = targets.slice(0, 10);
        if (!top10.length) return `Nel tuo portfolio not ci are target adatti a una campagna ${productName} con criteri rigorosi. Vuoi che allarghi i criteri (es. cross-border > 0 instead di > 500k)?`;
        const cbTot = top10.reduce((s, c) => s + (c.cross_border || 0), 0);
        const opener = chooseOpener(been);
        return `${opener} <b>Campagna ${productName}</b> · target ${top10.length} clients.\n` +
          `- <b>Razionale</b>: clients senza ${productName} active, con size/operatività rilevante. Cross-border target total ${fmt.eurC(cbTot)}.\n` +
          `- <b>Top 5 prospect</b>: ${top10.slice(0, 5).map(c => `${escapeHtml(c.id_cliente)} (cb ${fmt.eurC(c.cross_border)})`).join(", ")}.\n` +
          `- <b>Pitch base</b>: «Avete cross-border for X but no coverage forward → vi proponiamo rolling 3M on currency main come test».\n` +
          `- <b>Cadenza consigliata</b>: 3-4 meeting/week for 4 weeks.\n` +
          `- <b>KPI di campagna</b>: 25% conversion on contatti = ${Math.round(top10.length * 0.25)} new relazioni ${productName} active.\n\n` +
          rnd(["Ti scrivo la email open-campagna da mandare alla lista?", "Vuoi also uno script di call for il primo round?", "Posso sort la lista for accessibilità (RM-friendliness)?"]);
      },

      p_reduce_concentration(ctx, been) {
        const clients = ctx.clients || [];
        // Concentration misurata on RICAVI FX (= value portfolio CIB FX)
        const sorted = clients.slice().sort((a, b) => (b.ricavi_fx || 0) - (a.ricavi_fx || 0));
        const top5 = sorted.filter(c => (c.ricavi_fx || 0) > 0).slice(0, 5);
        const top5Ric = top5.reduce((s, c) => s + (c.ricavi_fx || 0), 0);
        const totRic = clients.reduce((s, c) => s + (c.ricavi_fx || 0), 0);
        const top5Pct = totRic > 0 ? (top5Ric / totRic) * 100 : 0;
        // Mid-tier candidati allo sviluppo: clients FX-active tra il 6° e 25° for FX Revenues
        // con potential High/Average. If ne few, allargo a clients con cross-border > 0.
        let midSize = sorted.slice(5, 25).filter(c => (c.potential === "High" || c.potential === "Average")).slice(0, 12);
        if (midSize.length < 5) {
          midSize = sorted.slice(5, 50).filter(c => (c.cross_border || 0) > 0 || (c.potential === "High" || c.potential === "Average")).slice(0, 12);
        }
        if (top5Pct < 30) return `Good news: il portfolio FX not è particularly concentrated (top 5 contributors = <b>${fmt.pct(top5Pct)}</b> of FX Revenues). Not c'è un problem strutturale di concentration. Vuoi anyway boost il mid-tier for grow i FX revenues overall?`;
        const opener = chooseOpener({ ...been, tone: "conservative" });
        return `${opener} La concentration top 5 on FX Revenues è al <b>${fmt.pct(top5Pct)}</b> (€${fmt.eurC(top5Ric)} on €${fmt.eurC(totRic)}). La leva not è reduce i top (sarebbe controproducente), but <b>develop il mid-tier</b> for grow il value portfolio.\n` +
          `- <b>Top 5 da defend</b>: ${top5.slice(0, 5).map(c => escapeHtml(c.id_cliente)).join(", ")}.\n` +
          `- <b>Target mid-tier ad high potential</b>: ${midSize.length} clients con potential High/Average o cross-border active.\n` +
          `- <b>Examples</b>: ${midSize.slice(0, 5).map(c => escapeHtml(c.id_cliente)).join(", ")}.\n` +
          `- <b>Mossa</b>: piano commerciale dedicato — 3 contatti/month × 6 months.\n` +
          `- <b>Effetto atteso</b>: ribilanciamento progressivo, top5 sotto il 40% of FX Revenues in 12-18 months.\n\n` +
          rnd(["Vuoi che costruisca la pipeline mid-tier come piano scritto?", "Devo includere also un piano di retention on top 5 for proteggerli?"]);
      },

      p_top_cluster(ctx, been) {
        if (!ctx.clusters) return missingPill("cluster del portfolio");
        const cl = ctx.clusters;
        const ranked = Object.entries(cl)
          .map(([name, info]) => ({ name, n: info.clients.length, color: info.color, action: info.action }))
          .sort((a, b) => b.n - a.n);
        const opener = chooseOpener(been);
        return `${opener} Il cluster da aggredire for primo dipende from the orizzonte. Ti dò 2 letture:\n` +
          `- <b>Cluster numericamente più large</b>: ${escapeHtml(ranked[0].name)} (${ranked[0].n} clients). Action: ${escapeHtml(ranked[0].action)}.\n` +
          `- <b>Cluster con main impact rapido</b>: ${cl["Priority FX"]?.clients.length ? "Priority FX (" + cl["Priority FX"].clients.length + " clients)" : "Repricing (" + (cl["Repricing"]?.clients.length || 0) + " clients)"} — questi are i quick win.\n\n` +
          `For portare il numero del trimestre punta sul secondo. For costruire base sostenibile attacca il primo. Cosa è prioritario for te?`;
      },

      p_high_potential(ctx, been) {
        // Clients ad high potential sorted for size (Turnover) come proxy
        // del FX Revenues potenzialmente attivabile: clients più large con potential
        // high = leve di crescita più rapide del value portfolio.
        const hp = (ctx.clients || []).filter(c => (c.potential === "High") || (c.trg_totali || 0) >= 6).sort((a, b) => (b.turnover || 0) - (a.turnover || 0)).slice(0, 10);
        if (!hp.length) return "Nel portfolio not ci are clients con potential High o ≥6 trigger active. " + missingPill("trigger commerciali sufficienti");
        return `Clients ad <b>high potential</b> di crescita FX Revenues (top 10 for size, sorted for Turnover come proxy del potential FX):\n- ` +
          hp.map(c => `${escapeHtml(c.id_cliente)} · ${escapeHtml(c.industry || "—")} · FX Revenues attuali ${fmt.eurC(c.ricavi_fx)} · Turnover ${fmt.eurC(c.turnover)} · ${c.trg_totali || 0} trigger`).join("\n- ");
      },

      p_underpenetrated(ctx, been) {
        // Tra i underpenetrated (not active FX) priorizziamo quelli con larger flussi
        // cross-border = bisogno FX più high = potential di FX Revenues rapidamente attivabile.
        // Fallback a Turnover if cross-border not disponibile.
        const sotto = (ctx.clients || [])
          .filter(c => !c.attivo_fx)
          .sort((a, b) => {
            const cba = a.cross_border || 0, cbb = b.cross_border || 0;
            if (cba !== cbb) return cbb - cba;
            return (b.turnover || 0) - (a.turnover || 0);
          });
        const top = sotto.slice(0, 10);
        if (!top.length) return "All i tuoi clients are active FX — situazione anomala. " + missingPill("sotto-segmentazione del FX active");
        const cbTot = top.reduce((s, c) => s + (c.cross_border || 0), 0);
        return `Piano commerciale on underpenetrated FX (${sotto.length} clients total, top 10 for cross-border = bisogno FX):\n- ` +
          top.map(c => `${escapeHtml(c.id_cliente)} · cb ${fmt.eurC(c.cross_border)} · Turnover ${fmt.eurC(c.turnover)}`).join("\n- ") +
          `\n\nCross-border total top 10: <b>${fmt.eurC(cbTot)}</b>. Mossa: ${cbTot > 1e7 ? "campagna FX Forward dedicata (FX revenues potential estimated ~" + fmt.eurC(cbTot * 0.0015) + "/anno)" : "discovery uno-a-uno for qualificare bisogni"}.`;
      },

      internal_mail(ctx, been) {
        const bench = ctx.bench;
        const rmName = ctx.rm || "—";
        const totSugg = (ctx.suggestions || []).length;
        return `Draft email al manager:\n<div class="bg-ink-50 border border-ink-100 rounded-lg p-3 mt-1 font-mono text-[12px]" style="white-space:pre-wrap; line-height:1.5"><b>A:</b> [Manager Area CIB]\n<b>Oggetto:</b> Piano portfolio ${escapeHtml(rmName)} – evidence e priority Q1\n\nCiao [Name],\n\nti aggiorno sul piano del portfolio:\n\n• Diagnosi: ${bench ? `posizione #${bench.rankings.ricavoTotFX?.pos || "n/d"} on ${bench.rankings.ricavoTotFX?.total || "n/d"} for FX revenues, con gap on ${bench.rows.filter(r => r.higherBetter && r.gap < 0).slice(0,2).map(r => r.label).join(" e ") || "some KPI"}` : "in costruzione"}.\n• Opportunità a tavolo: ${bench ? fmt.eurC(bench.oppTopQuart) : "TBD"}/anno if FX revenues/client allineati al top quartile RM (scenario conservative median: ${bench ? fmt.eurC(bench.oppMediana) : "TBD"}).\n• Iniziative: ${totSugg} insights aggregati, di cui 2-3 lanciabili come campagne immediate (FX Forward on underpenetrated, repricing on clients volume-heavy).\n• Pipeline: ${(ctx.topClients || []).length} clients priority già identificati.\n• KPI Q1: + ${bench ? fmt.eurC(bench.oppPortafoglio * 0.2) : "TBD"} di FX revenues, + 5 new relazioni FX Forward active.\n\nVuoi che ne parliamo nello slot di [day]?\n\nGrazie,\n${escapeHtml(rmName)}</div>`;
      },

      agenda(ctx, been) {
        const sugg = (ctx.suggestions || []).slice(0, 5);
        const top = (ctx.topClients || []).slice(0, 10);
        const opener = chooseOpener(been);
        const days = ["Lunedì", "Martedì", "Mercoledì", "Giovedì", "Venerdì"];
        const plan = [];
        const top3 = top.slice(0, 3);
        const top4_6 = top.slice(3, 6);
        const top7_10 = top.slice(6, 10);
        plan.push(`<b>${days[0]}</b> — Preparazione: review fascicoli of top 3 (${top3.map(c => escapeHtml(c.id_cliente)).join(", ") || "—"}). Stesura pitch + 1-pager.`);
        plan.push(`<b>${days[1]}</b> — Call window: contatto top 3 clients priority. Obiettivo 2 meeting fissati.`);
        plan.push(`<b>${days[2]}</b> — Meeting con top client #1 (slot mattutino) + redazione proposal scritta for top #2 nel pomeriggio.`);
        plan.push(`<b>${days[3]}</b> — Call campagna ${sugg[0]?.cluster || "campagna main"}: ${top4_6.length} contatti rapidi on clients ${top4_6.map(c => escapeHtml(c.id_cliente)).join(", ") || "secondari"}.`);
        plan.push(`<b>${days[4]}</b> — Wrap-up: chiusura email di follow-up, scheduling week successiva. Touch leggero on ${top7_10.length} clients coda (${top7_10.map(c => escapeHtml(c.id_cliente)).slice(0, 3).join(", ")}…).`);
        return `${opener} Agenda operativa for la prossima week (focus campagne active):\n- ${plan.join("\n- ")}\n\nA fine week ti aspetti: <b>2-3 meeting calendarizzati</b>, <b>1 proposal scritta inviata</b>, <b>5 contatti di apertura campagna</b>.`;
      },

      followup_plan(ctx, been) {
        const sugg = (ctx.suggestions || []).slice(0, 3);
        const cliName2 = ctx.mode === "client" ? clientName(ctx) : (ctx.rm || "portfolio");
        return `Piano follow-up <b>30 days</b> on ${escapeHtml(cliName2)}:\n` +
          `- <b>Week 1</b>: invio 1-pager + scheduling primo meeting.\n` +
          `- <b>Week 2</b>: meeting discovery, capire currencies prevalenti, frequency, coverage attuale.\n` +
          `- <b>Week 3</b>: invio proposal scritta on <b>${escapeHtml(sugg[0]?.title || sugg[0]?.product || "product main")}</b>.\n` +
          `- <b>Week 4</b>: call di chiusura for primo deal pilota o decisione "no-go" motivata.`;
      },
    };

    function formatGap(row) {
      const v = row.gap;
      const sign = v >= 0 ? "+" : "";
      switch (row.fmt) {
        case "eur": return `${sign}${fmt.eurC(v)}`;
        case "pct": return `${sign}${fmt.pct(v)}`;
        case "permille": return `${sign}${(v * 1000).toFixed(2)}‰`;
        case "num": return `${sign}${fmt.num(v)}`;
        default: return `${sign}${v.toFixed(1)}`;
      }
    }

    // ========================================================
    // Handlers comuni
    // ========================================================
    const sharedHandlers = {
      missing_data(ctx, been) {
        const miss = [];
        if (ctx.mode === "client") {
          const cli = ctx.client; const cf = ctx.cashFlow; const bench = ctx.bench;
          if (cli.rorac_stimato == null) miss.push("RORAC ufficiale del client (usiamo proxy)");
          if (cli.copertura_crossborder == null) miss.push("rapporto Coverage / CrossBorder esplicito");
          if (!cf) miss.push("statement conto Tab 2 (not loaded)");
          if (bench && bench.n < 10) miss.push(`peer group ristretto (${bench.n} elementi)`);
          if (!cli.ricavi_fx && cli.attivo_fx) miss.push("dettaglio FX revenues for channel");
        } else {
          if (!ctx.bench) miss.push("benchmark RM cross-portfolio");
          if (!ctx.suggestions || !ctx.suggestions.length) miss.push("insights di portfolio (criteri troppo stringenti?)");
        }
        if (!miss.length) miss.push("all i data main are disponibili");
        return `<b>Cosa missing o è surrogato</b>:\n- ${miss.join("\n- ")}`;
      },

      reformulate(ctx, been) {
        // Sintetizza l'ultima answer of the agent
        const sugg = filterSuggestionsByState(ctx.suggestions || [], been);
        const first = sugg[0];
        if (ctx.mode === "client") {
          return `<b>In una riga</b>: ${first ? `propon${been.tone === "aggressive" ? "iamo subito" : "iamo"} <b>${escapeHtml(first.product)}</b> for <b>${escapeHtml(ctx.client.id_cliente)}</b>, impact ${escapeHtml(first.impattoRorac)}.` : `discovery del client, missing info for go oltre.`}`;
        }
        return `<b>In una riga</b>: ${first ? `lancia <b>${escapeHtml(first.title)}</b> (${first.nClienti || "n/d"} clients coinvolti), priority ${first.priorita ? first.priorita.toLowerCase() : "—"}.` : "in costruzione dal portfolio."}`;
      },

      explain_choice(ctx, been) {
        return `La scelta not è arbitraria: ${rnd([
          "è guidata dai trigger active nel file sorgente (rule-based on 80+ flag pre-calculated in the table clients)",
          "deriva dal comparison numerico con i peer dello stesso sector e band di turnover",
          "incrocia evidence del client con le statistiche aggregate degli altri RM",
          "combina size del client (Turnover), gap operativi (volumes/coverage) e potential (trigger commerciali)",
        ])}. Vuoi che ti mostri la formula esatta?`;
      },

      recalibrate(ctx, been) {
        const toneIt = { conservative: "conservative", aggressive: "spinto", quickwin: "quick-win", default: "balanced", focus_rorac: "focus RORAC" }[been.tone] || "ricalibrato";
        const focusBit = been.focusProducts.length ? ` con focus ${been.focusProducts.join("/")}` : "";
        const excl = been.excludeComplex ? " (esclusi products complessi)" : "";
        return `Tono <b>${toneIt}</b>${focusBit}${excl} attivato. La strategy post-chat la trovi aggiornata qui sopra. ${rnd(["Vuoi che ti elenchi cosa cambia in concreto?", "Procedo a darti il primo output operativo coerente?", "Ti tiro fuori la lista clients che il filter has selezionato?"])}`;
      },

      thanks(ctx, been) {
        return rnd([
          "Figurati. Quando have bisogno chiedi pure.",
          "Prego. If serve approfondire un punto, are qui.",
          "Quando you want. Continuiamo quando have il prossimo dubbio.",
          "Niente. Buon lavoro, e fammi sapere come goes sul client.",
        ]);
      },

      free_dialogue(ctx, been, message) {
        // Answer veramente libera: usa numeri freschi dal contesto
        const opener = chooseOpener(been);
        const lastIntent = been.topicsCovered[been.topicsCovered.length - 2];
        const ref = lastIntent && lastIntent !== "free_dialogue" ? rnd([
          `Riprendo da quello che dicevamo prima.`,
          `Restando sul filo del discorso,`,
          `Considerando dove siamo arrivati,`,
          "",
        ]) : "";

        let body;
        if (ctx.mode === "client") {
          const cli = ctx.client; const bench = ctx.bench;
          const sugg = filterSuggestionsByState(ctx.suggestions || [], been);
          const angle = rnd([
            `${escapeHtml(cli.id_cliente)} è in ${escapeHtml(cli.fascia_pon || "—")}, sector ${escapeHtml(cli.industry || "—")}. ${cli.num_prodotti_fx === 0 ? "Zero products FX active: è greenfield." : `${cli.num_prodotti_fx}/4 products FX, c'è room for upsell.`}`,
            bench ? `Vs peer dello stesso sector e band di turnover: ${bench.gapRicavi > 0 ? `gap revenues <b>${fmt.eurC(bench.gapRicavi)}</b>, opportunity a tavolo <b>${fmt.eurC(bench.oppStimata)}</b>` : `client sopra median, focus retention`}.` : "Bench not disponibile for questo client.",
            sugg[0] ? `La mossa più immediata sarebbe <b>${escapeHtml(sugg[0].title)}</b> (${escapeHtml(sugg[0].product)}).` : "",
          ].filter(Boolean));
          body = `Have chiesto: «${escapeHtml(message)}». ${ref} ${angle}`;
        } else {
          const bench = ctx.bench;
          const angle = rnd([
            bench && bench.rankings.ricavoTotFX ? `${escapeHtml(ctx.rm)} è in posizione <b>#${bench.rankings.ricavoTotFX.pos}/${bench.rankings.ricavoTotFX.total}</b> for FX revenues total.` : "",
            ctx.clients ? `Il portfolio has <b>${ctx.clients.length}</b> clients, di cui <b>${ctx.clients.filter(c => c.attivo_fx).length}</b> active FX.` : "",
            (ctx.suggestions && ctx.suggestions.length) ? `Are pronte <b>${ctx.suggestions.length}</b> mosse di portfolio, di cui ${(ctx.suggestions.filter(s => s.priorita === "High").length)} a priority high.` : "",
          ].filter(Boolean));
          body = `Have scritto: «${escapeHtml(message)}». ${ref} ${angle}`;
        }

        return `${opener} ${body}\n\n${rnd([
          "Vuoi che ti dia una direzione operativa specifica?",
          "Posso entrare nel dettaglio on un aspetto preciso — quale ti serve?",
          "Riformulami la question con un focus (client / product / action) così ti rispondo in modo più puntuale.",
          "On cosa you want che mi concentri: product da spingere, client da contattare, email/script da write?",
        ])}`;
      },
    };

    // ========================================================
    // Suggestion filter (for been)
    // ========================================================
    function filterSuggestionsByState(suggList, been) {
      let out = suggList.slice();
      if (been.excludeComplex) {
        out = out.filter(s => !/opzioni|tarf|collar|strutturat/i.test((s.product || "") + " " + (s.title || "")));
      }
      if (been.focusProducts && been.focusProducts.length) {
        const productRx = { forward: /forward|fwd/i, spot: /spot/i, swap: /swap|fxs/i, options: /opzion|tarf|collar/i };
        const boosted = [], others = [];
        out.forEach(s => {
          const matches = been.focusProducts.some(p => productRx[p] && productRx[p].test((s.product || "") + " " + (s.title || "")));
          if (matches) boosted.push(s); else others.push(s);
        });
        out = boosted.concat(others);
      }
      if (been.tone === "conservative") {
        out.sort((a, b) => {
          const score = s => (/forward|hedging|cash management|reporting|advisory|cover/i.test((s.product || "") + (s.title || "")) ? -1 : 0) - (s.priorita === "High" ? 0.5 : 0);
          return score(a) - score(b);
        });
      } else if (been.tone === "aggressive") {
        out.sort((a, b) => {
          const score = s => -parseFloat(String(s.impattoRorac || "0").replace(/[^0-9.,-]/g, "").replace(",", "."));
          return score(a) - score(b);
        });
      } else if (been.tone === "quickwin") {
        out.sort((a, b) => {
          const score = s => (s.effort === "Low" ? -2 : (s.effort === "Average" ? 0 : 1)) + (s.priorita === "High" ? -1 : 0);
          return score(a) - score(b);
        });
      }
      return out;
    }

    // ========================================================
    // Public API
    // ========================================================
    /**
     * Risponde al messaggio of the utente.
     * Restituisce { html, didUpdateStrategy }.
     */
    function respond(message, ctx, been, history) {
      been.questionCount = (been.questionCount || 0) + 1;
      const intents = detectIntents(message, been, ctx.mode);
      const handlers = ctx.mode === "client" ? clientHandlers : portfolioHandlers;

      // Eseguo handler for every intent rilevato (multi-intent)
      const parts = [];
      for (const it of intents) {
        const h = handlers[it.intent] || sharedHandlers[it.intent];
        if (h) {
          try {
            const out = h(ctx, been, it.slots || {}, message);
            if (out) parts.push(out);
          } catch (e) { console.error("Agent handler error:", it.intent, e); }
        }
      }
      if (parts.length === 0) parts.push(sharedHandlers.free_dialogue(ctx, been, message));

      // Reference al passato (if presente) come prefisso al body
      const past = refToPast(been);
      let body = (past ? past + " " : "") + parts.join("\n\n");
      // Closing question opzionale (50%) — only if il body è "long" e not finisce già con question
      if (!/[?]\s*$/.test(body.trim()) && body.length > 220) {
        const cl = chooseClosing(been);
        if (cl) body += "\n\n" + cl;
      }

      return {
        html: md(body),
        didUpdateStrategy: intents.some(i => ["recalibrate", "p_campaign", "p_reduce_concentration", "compose_mail", "compose_script", "agenda", "internal_mail", "p_call_list", "p_underpenetrated", "p_money_on_table", "c_product_first", "prepare_meeting"].includes(i.intent)),
      };
    }

    return {
      respond,
      defaultState,
      filterSuggestionsByState,
      SYSTEM_PROMPTS,
    };
  })();
  window.Agent = Agent;

  // ===================================================================
  // ECharts pool
  // ===================================================================
  const charts = {};
  function getChart(id) {
    const el = document.getElementById(id);
    if (!el) return null;
    if (charts[id]) return charts[id];
    const c = echarts.init(el);
    charts[id] = c;
    return c;
  }
  window.addEventListener("resize", () => Object.values(charts).forEach(c => c.resize()));

  // ===================================================================
  // tab switching
  // ===================================================================
  function activateTab(id) {
    document.querySelectorAll("[data-tab]").forEach(b => {
      const on = b.dataset.tab === id;
      b.classList.toggle("active", on);
      if (b.hasAttribute("role")) b.setAttribute("aria-selected", on ? "true" : "false");
    });
    document.querySelectorAll(".tab-content").forEach(s => s.classList.toggle("hidden", s.id !== `tab-${id}`));
    // on mobile, chiudo la sidebar dopo la selezione
    const sb = document.getElementById("app-sidebar");
    if (sb) sb.classList.remove("mobile-open");
    setTimeout(() => Object.values(charts).forEach(c => c.resize()), 60);
  }
  document.getElementById("tab-nav").addEventListener("click", e => {
    const btn = e.target.closest("[data-tab]");
    if (btn) activateTab(btn.dataset.tab);
  });

  // Sidebar toggle (collapse on desktop, overlay on mobile)
  const sidebarToggle = document.getElementById("sidebar-toggle");
  if (sidebarToggle) {
    sidebarToggle.addEventListener("click", () => {
      const shell = document.getElementById("app-shell");
      const sb = document.getElementById("app-sidebar");
      const isMobile = window.matchMedia("(max-width: 900px)").matches;
      if (isMobile) {
        sb.classList.toggle("mobile-open");
      } else {
        shell.classList.toggle("collapsed");
        setTimeout(() => Object.values(charts).forEach(c => c.resize()), 260);
      }
    });
  }

  // ===================================================================
  // Autocomplete generico
  // ===================================================================
  function attachAutocomplete(inputEl, listEl, source, onPick) {
    let cur = -1; let filtered = [];
    function render() {
      if (!filtered.length) { listEl.classList.add("hidden"); return; }
      listEl.innerHTML = filtered.slice(0, 80).map((item, i) =>
        `<div class="ac-item ${i === cur ? "highlight" : ""}" data-i="${i}">${item}</div>`
      ).join("");
      listEl.classList.remove("hidden");
    }
    inputEl.addEventListener("input", () => {
      const q = inputEl.value.trim().toLowerCase();
      if (q.length < 1) { listEl.classList.add("hidden"); return; }
      filtered = source.filter(s => s.toLowerCase().includes(q));
      cur = -1;
      render();
    });
    inputEl.addEventListener("keydown", e => {
      if (e.key === "ArrowDown") { cur = Math.min(filtered.length - 1, cur + 1); render(); e.preventDefault(); }
      else if (e.key === "ArrowUp") { cur = Math.max(0, cur - 1); render(); e.preventDefault(); }
      else if (e.key === "Enter") {
        if (cur >= 0 && filtered[cur]) {
          inputEl.value = filtered[cur]; listEl.classList.add("hidden");
          onPick && onPick(filtered[cur]); e.preventDefault();
        } else if (filtered[0]) {
          inputEl.value = filtered[0]; listEl.classList.add("hidden");
          onPick && onPick(filtered[0]); e.preventDefault();
        }
      } else if (e.key === "Escape") {
        listEl.classList.add("hidden");
      }
    });
    inputEl.addEventListener("blur", () => setTimeout(() => listEl.classList.add("hidden"), 150));
    listEl.addEventListener("mousedown", e => {
      const el = e.target.closest(".ac-item");
      if (el) {
        const v = filtered[+el.dataset.i];
        inputEl.value = v; listEl.classList.add("hidden");
        onPick && onPick(v);
      }
    });
  }

  // ===================================================================
  // ========================================================
  // TAB 1 · PORTAFOGLIO GESTORE
  // ========================================================
  // ===================================================================
  const tab1 = {
    currentRM: null,
    currentClients: [],
    sortKey: "turnover",
    sortDir: -1,
    filter: "all",

    init() {
      const data = core.loadClientData();
      if (!data.clients.length) {
        document.getElementById("t1-placeholder").innerHTML =
          `<div class="notice notice-err">Nessun given in <code>data.js</code>. Eseguire <code>py prepare_data.py</code>.</div>`;
        return;
      }
      document.getElementById("dataset-info").textContent =
        `${fmt.num(data.clients.length)} clients · ${fmt.num(data.rms.length)} RMs`;

      // Autocomplete
      attachAutocomplete(
        document.getElementById("rm-search"),
        document.getElementById("rm-ac"),
        data.rms,
        (rm) => tab1.load(rm)
      );
      document.getElementById("rm-load-btn").addEventListener("click", () => {
        const v = document.getElementById("rm-search").value.trim();
        if (v) tab1.load(v);
      });
      document.getElementById("rm-random-btn").addEventListener("click", () => {
        // Demo RM significativo: portfolio con almeno 20 clients, ≥ 3 active FX
        // e FX revenues > 0 → garantisce KPI/charts visibili instead di "0".
        let stats = core.computeAllRmStats().filter(x =>
          x.n >= 20 && x.nAttivi >= 3 && x.ricavoTotFX > 0
        );
        if (stats.length === 0) stats = core.computeAllRmStats().filter(x => x.n >= 10 && x.ricavoTotFX > 0);
        if (stats.length === 0) stats = core.computeAllRmStats().filter(x => x.n >= 5);
        const pick = stats[Math.floor(Math.random() * stats.length)];
        const rm = pick ? pick.rm : data.rms[0];
        document.getElementById("rm-search").value = rm;
        tab1.load(rm);
      });

      // Suggestion RM (3 RMs "ricchi": tanti clients + FX revenues > 0)
      const allStats = core.computeAllRmStats();
      const big = allStats
        .filter(s => s.ricavoTotFX > 0)
        .sort((a, b) => (b.ricavoTotFX - a.ricavoTotFX))
        .slice(0, 6)
        .map(s => ({ rm: s.rm, n: s.n }));
      ["suggest-rm1", "suggest-rm2", "suggest-rm3"].forEach((id, i) => {
        const el = document.getElementById(id);
        if (big[i]) {
          el.textContent = big[i].rm;
          el.classList.add("cursor-pointer", "underline");
          el.addEventListener("click", () => {
            document.getElementById("rm-search").value = big[i].rm;
            tab1.load(big[i].rm);
          });
        }
      });

      // Table sort handlers
      document.querySelectorAll("#tbl-clients thead th[data-sort]").forEach(th => {
        th.style.cursor = "pointer";
        th.addEventListener("click", () => {
          const k = th.dataset.sort;
          if (tab1.sortKey === k) tab1.sortDir = -tab1.sortDir;
          else { tab1.sortKey = k; tab1.sortDir = -1; }
          tab1.renderTable();
        });
      });
      document.getElementById("tbl-search").addEventListener("input", () => tab1.renderTable());
      document.getElementById("tbl-filter").addEventListener("change", e => {
        tab1.filter = e.target.value;
        tab1.renderTable();
      });
    },

    load(rmName) {
      const clients = core.analyzePortfolioByManager(rmName);
      if (!clients.length) {
        alert(`Nessun client for il RM "${rmName}".`);
        return;
      }
      tab1.currentRM = rmName;
      tab1.currentClients = clients;
      document.getElementById("t1-placeholder").classList.add("hidden");
      document.getElementById("t1-dashboard").classList.remove("hidden");

      // Banner profilo
      document.getElementById("rm-name").textContent = rmName;
      document.getElementById("rm-initials").textContent = fmt.initials(rmName);
      const first = clients[0];
      document.getElementById("rm-uog").textContent = first.unita_territoriale || "—";
      document.getElementById("rm-bu").textContent = first.bu || "—";
      document.getElementById("rm-grm").textContent = `GRM: ${first.grm || "—"}`;
      document.getElementById("rm-country").textContent = first.country || "—";

      // KPIs
      const k = core.calculatePortfolioKPIs(clients);
      const el = id => document.getElementById(id);
      el("kpi-n-clients").textContent = fmt.num(k.n);
      el("kpi-n-clients-sub").textContent = `${fmt.num(k.attiviFX)} active · ${fmt.num(k.sottoFX)} not-FX`;
      el("kpi-pon-tot").textContent = fmt.eurC(k.ponTotal);
      el("kpi-pon-medio").textContent = fmt.eurC(k.ponMedio);
      el("kpi-pon-medio-sub").textContent = `vs median ${fmt.eurC(k.ponMediano)}`;
      el("kpi-pon-med").textContent = fmt.eurC(k.ponMediano);
      el("kpi-c5").textContent = fmt.pct(k.top5pctRev);
      el("kpi-c5-sub").textContent = `primi 5 clients FX · Turnover: ${fmt.pct(k.top5pct)}`;
      el("kpi-c10").textContent = fmt.pct(k.top10pctRev);
      el("kpi-c10-sub").textContent = `primi 10 clients FX · Turnover: ${fmt.pct(k.top10pct)}`;

      el("kpi-attivi-fx").textContent = fmt.num(k.attiviFX);
      el("kpi-attivi-fx-sub").textContent = fmt.pct(k.attiviFXPct);
      el("kpi-sotto").textContent = fmt.num(k.sottoFX);
      el("kpi-sotto-sub").textContent = fmt.pct(100 - k.attiviFXPct);
      el("kpi-ric-tot").textContent = fmt.eurC(k.ricavoTotFX);
      const deltaSign = k.deltaFX >= 0 ? "+" : "";
      el("kpi-ric-tot-sub").innerHTML = `<span class="${k.deltaFX >= 0 ? "text-intesa-600" : "text-red-600"}">${deltaSign}${fmt.eurC(k.deltaFX)} YoY (${fmt.pct(k.deltaPct)})</span>`;
      el("kpi-ric-med").textContent = fmt.eurC(k.ricavoMedioAttivi);
      el("kpi-rorac").textContent = fmt.pct(k.roracMedio);
      el("kpi-rorac-sub").textContent = `${fmt.num(k.roracBasso)} sotto soglia`;
      el("kpi-rorac-low").textContent = fmt.num(k.roracBasso);

      el("kpi-pot-alto").textContent = fmt.num(k.potAlto);
      el("kpi-pot-medio").textContent = fmt.num(k.potMedio);
      el("kpi-cb").textContent = fmt.eurC(k.cbTotal);
      el("kpi-cb-sub").textContent = `${fmt.num(k.cbAttivi)} clients`;
      el("kpi-cov").textContent = fmt.pct(k.covMedia);
      el("kpi-marg").textContent = fmt.eurC(k.margineLibero);
      el("kpi-trig").textContent = fmt.num(k.triggerTot);

      // Charts
      tab1.renderChartTop10(clients);
      tab1.renderChartConcentration(clients);   // sostituisce il old Pareto
      tab1.renderChartIndustry(clients);
      tab1.renderChartCluster(clients);
      tab1.renderChartScatter(clients);
      tab1.renderChartHeatmap(clients);
      tab1.renderChartTrend(clients, k);
      tab1.renderChartProdMix(clients);

      // Table
      tab1.renderTable();

      // resize
      setTimeout(() => Object.values(charts).forEach(c => c.resize()), 80);
    },

    renderChartTop10(clients) {
      // Top 10 contributors al value portfolio = sorted for FX Revenues (not for turnover).
      // Are i clients che il RM must supervise for retention.
      const top = core.topByMetric(clients, "ricavi_fx", 10).filter(c => (c.ricavi_fx || 0) > 0);
      const rev = top.slice().reverse();
      const truncate = (s, n) => {
        s = String(s || "—");
        return s.length > n ? s.slice(0, n - 1) + "…" : s;
      };
      const c = getChart("ch-top10");
      c.setOption({
        ...CHART_BASE,
        grid: { left: 12, right: 90, top: 14, bottom: 30, containLabel: true },
        tooltip: { trigger: "axis", formatter: p => {
          const cli = rev[p[0].dataIndex];
          return `<b>${cli.id_cliente}</b><br/>Industry: ${cli.industry || "—"}<br/>FX Revenues: <b>${fmt.eurC(cli.ricavi_fx)}</b><br/>Turnover: ${fmt.eurC(cli.turnover)}`;
        } },
        xAxis: { type: "value", axisLabel: { formatter: v => fmt.eurC(v) }, splitLine: { lineStyle: { color: PALETTE.grid } } },
        yAxis: {
          type: "category",
          data: rev.map(cli => truncate(cli.id_cliente, 16)),
          axisLine: { show: false }, axisTick: { show: false },
          axisLabel: { color: PALETTE.ink, fontSize: 11 },
        },
        series: [{
          type: "bar",
          data: rev.map(cli => cli.ricavi_fx || 0),
          barWidth: "62%",
          itemStyle: {
            color: { type: "linear", x: 0, y: 0, x2: 1, y2: 0, colorStops: [
              { offset: 0, color: PALETTE.primaryDark }, { offset: 1, color: PALETTE.primaryLight },
            ]},
            borderRadius: [0, 8, 8, 0],
          },
          label: { show: true, position: "right", formatter: ({ value }) => fmt.eurC(value), color: PALETTE.ink, fontSize: 11, fontWeight: 600 },
        }],
      });
    },

    /**
     * Chart "Curva di concentration FX Revenues cumulati".
     *
     * Asse X = numero progressivo di clients FX-active (sorted for FX Revenues decrescente).
     * Asse Y = % cumulata of FX Revenues total del portfolio.
     *
     * Aggiunge:
     *  - markPoint visibile sul punto in cui la curva supera l'80%
     *    (label con coordinate esplicite "X clients · Y% FX Revenues");
     *  - markLine orizzontale to the 80% (guida visiva);
     *  - frase interpretativa automatica sotto al chart
     *    (concentration high/average/low) basata on the regola:
     *      - 80% raggiunto con < 20% of clients  → high
     *      - 80% raggiunto con 20-40% of clients → average
     *      - 80% raggiunto con > 40% of clients  → low
     */
    renderChartConcentration(clients) {
      // La concentration è calculated on RICAVI FX (= value portfolio CIB FX),
      // not sul turnover. Only i clients che generate effettivamente FX revenues
      // entrano in the curva.
      const curve = core.paretoCurve(clients, "ricavi_fx");   // [{ x, id, val, cum }, ...]
      const N = curve.length;
      const totalClients = clients.length;
      const activeClients = N; // clients con FX revenues > 0

      // Client al quale viene raggiunto/superato l'80%
      const idx80 = curve.findIndex(p => p.cum >= 80);
      const point80 = idx80 >= 0 ? curve[idx80] : (curve[curve.length - 1] || null);

      // Concentration = % clients FX-active necessari for coprire l'80% of FX revenues
      const pctClienti80 = point80 ? (point80.x / Math.max(activeClients, 1)) * 100 : 0;
      let level, levelClass, levelTxt;
      if (point80 == null || N === 0) {
        level = "n/d"; levelClass = "low"; levelTxt = "Dati insufficienti: nessun client con FX Revenues > 0 nel portfolio.";
      } else if (pctClienti80 < 20) {
        level = "high"; levelClass = "high";
        levelTxt = "concentration <b>high</b> on FX Revenues: few clients generate la main part del value. Retention structured on top contributors.";
      } else if (pctClienti80 < 40) {
        level = "average"; levelClass = "medium";
        levelTxt = "concentration <b>average</b> on FX Revenues: portfolio balanced but con some contributors key da supervise.";
      } else {
        level = "low"; levelClass = "low";
        levelTxt = "concentration <b>low</b> on FX Revenues: portfolio ben diversificato sul value FX.";
      }

      const c = getChart("ch-concentration");
      c.setOption({
        ...CHART_BASE,
        grid: { left: 60, right: 30, top: 30, bottom: 50, containLabel: true },
        tooltip: {
          trigger: "axis",
          axisPointer: { type: "cross", lineStyle: { color: PALETTE.primary, opacity: .4 } },
          formatter: (p) => {
            const x = curve[p[0].dataIndex];
            return `<b>Primi ${x.x} clients FX-active</b><br/>` +
                   `FX Revenues cumulati: <b>${fmt.pct(x.cum)}</b><br/>` +
                   `FX Revenues client: ${fmt.eurC(x.val)}`;
          },
        },
        xAxis: {
          type: "value", min: 1, max: Math.max(N, 1),
          name: "# Clients FX-active (sorted for FX Revenues decrescente)",
          nameLocation: "middle", nameGap: 32,
          nameTextStyle: { color: PALETTE.inkLight, fontSize: 11 },
          axisLine: { lineStyle: { color: "#C7CCD6" } },
          splitLine: { lineStyle: { color: PALETTE.grid, type: "dashed" } },
        },
        yAxis: {
          type: "value", min: 0, max: 100,
          name: "FX Revenues cumulati (%)",
          nameLocation: "middle", nameGap: 45,
          nameTextStyle: { color: PALETTE.inkLight, fontSize: 11 },
          axisLabel: { formatter: "{value}%" },
          splitLine: { lineStyle: { color: PALETTE.grid } },
        },
        series: [{
          type: "line",
          smooth: 0.25,
          showSymbol: false,
          sampling: "lttb",
          data: curve.map(p => [p.x, p.cum]),
          lineStyle: { color: PALETTE.primary, width: 3 },
          areaStyle: {
            color: {
              type: "linear", x: 0, y: 0, x2: 0, y2: 1,
              colorStops: [
                { offset: 0, color: "rgba(0,109,63,0.30)" },
                { offset: 1, color: "rgba(0,109,63,0.02)" },
              ],
            },
          },
          markLine: {
            silent: true,
            symbol: "none",
            lineStyle: { color: PALETTE.danger, type: "dashed", width: 1.5 },
            label: { color: PALETTE.danger, fontWeight: 600, formatter: "Soglia 80%" },
            data: [{ yAxis: 80 }],
          },
          markPoint: point80 ? {
            symbol: "circle", symbolSize: 14,
            itemStyle: { color: PALETTE.gold, borderColor: "#fff", borderWidth: 2, shadowBlur: 6, shadowColor: "rgba(0,0,0,.20)" },
            label: {
              show: true, position: "top", distance: 8,
              backgroundColor: "#FFFFFF",
              borderColor: PALETTE.gold, borderWidth: 1.5, borderRadius: 6,
              padding: [4, 8], color: PALETTE.ink, fontWeight: 700, fontSize: 11,
              formatter: `80% FX Revenues · ${point80.x} clients on ${activeClients}`,
            },
            data: [{ coord: [point80.x, point80.cum], name: "80% FX Revenues" }],
          } : undefined,
        }],
      });

      // Frase interpretativa sotto al chart
      const narrEl = document.getElementById("ch-concentration-narrative");
      if (narrEl) {
        if (!point80 || N === 0) {
          narrEl.style.display = "none";
        } else {
          narrEl.className = `conc-narrative ${levelClass}`;
          narrEl.style.display = "block";
          narrEl.innerHTML =
            `Il portfolio raggiunge l'<b>80% of FX Revenues</b> con <b>${point80.x} clients on ${activeClients}</b> FX-active ` +
            `(${fmt.pct(pctClienti80)} of clients FX-active · ${fmt.pct((point80.x / Math.max(totalClients,1)) * 100)} del portfolio total). Questo indica una ${levelTxt}`;
        }
      }
    },

    renderChartIndustry(clients) {
      const data = core.distByKey(clients, "industry", 8);
      const rev = data.slice().reverse();
      const truncate = (s, n) => (String(s || "—").length > n ? String(s).slice(0, n - 1) + "…" : String(s || "—"));
      const c = getChart("ch-industry");
      c.setOption({
        ...CHART_BASE,
        tooltip: { trigger: "axis", formatter: p => `<b>${rev[p[0].dataIndex].name}</b><br/>${p[0].value} clients` },
        grid: { left: 12, right: 50, top: 14, bottom: 30, containLabel: true },
        xAxis: { type: "value", splitLine: { lineStyle: { color: PALETTE.grid } } },
        yAxis: {
          type: "category",
          data: rev.map(d => truncate(d.name, 22)),
          axisLine: { show: false },
          axisLabel: { color: PALETTE.ink, fontSize: 11 },
        },
        series: [{
          type: "bar",
          data: rev.map(d => d.value),
          barWidth: "62%",
          itemStyle: { color: PALETTE.accent, borderRadius: [0, 6, 6, 0] },
          label: { show: true, position: "right", color: PALETTE.ink, fontWeight: 600, fontSize: 11 },
        }],
      });
    },

    renderChartCluster(clients) {
      const data = core.distByKey(clients, "cluster", 8);
      const c = getChart("ch-cluster");
      c.setOption({
        ...CHART_BASE,
        tooltip: { trigger: "item", formatter: "{b}: <b>{c}</b> ({d}%)" },
        legend: {
          orient: "vertical", right: 0, top: "middle",
          textStyle: { color: PALETTE.ink, fontSize: 11 },
          icon: "circle", itemWidth: 10, itemHeight: 10,
        },
        series: [{
          type: "pie",
          radius: ["48%", "75%"],
          center: ["38%", "50%"],
          avoidLabelOverlap: true,
          itemStyle: { borderRadius: 6, borderColor: "#fff", borderWidth: 2 },
          label: { show: true, formatter: "{d}%", fontSize: 11, fontWeight: 600, color: "#fff", position: "inside" },
          labelLine: { show: false },
          data,
        }],
      });
    },

    renderChartScatter(clients) {
      const c = getChart("ch-scatter");
      const series = ["Active FX", "Not active / underpenetrated"].map((name, i) => ({
        name, type: "scatter",
        symbolSize: d => Math.min(40, Math.max(6, Math.sqrt(d[2] / 1e6 || 0))),
        data: clients
          .filter(cl => (i === 0 ? cl.attivo_fx : !cl.attivo_fx))
          .map(cl => [
            Math.max(cl.turnover || 0, 1),
            Math.max(cl.ricavi_fx || 0, 1),
            cl.cross_border || 0,
            cl.id_cliente, cl.industry || "—", cl.potential,
          ]),
        itemStyle: { color: i === 0 ? PALETTE.primary : PALETTE.warning, opacity: 0.7 },
      }));
      c.setOption({
        ...CHART_BASE,
        grid: { left: 12, right: 24, top: 40, bottom: 52, containLabel: true },
        legend: { top: 4, textStyle: { fontSize: 11 } },
        tooltip: { trigger: "item", formatter: p => {
          const [pon, ric, cb, id, ind, pot] = p.value;
          return `<b>${id}</b><br/>Industry: ${ind}<br/>Turnover: ${fmt.eurC(pon)}<br/>FX Revenues: ${fmt.eurC(ric)}<br/>CrossBorder: ${fmt.eurC(cb)}<br/>Potential: ${pot}`;
        } },
        xAxis: {
          type: "log", logBase: 10, min: 1,
          name: "Turnover (€) — scala log", nameLocation: "middle", nameGap: 36,
          nameTextStyle: { color: PALETTE.inkLight, fontSize: 11 },
          axisLabel: { formatter: v => fmt.eurC(v), fontSize: 10 },
          splitLine: { lineStyle: { color: PALETTE.grid } },
        },
        yAxis: {
          type: "log", logBase: 10, min: 1,
          name: "FX Revenues (€) — scala log", nameLocation: "middle", nameGap: 56,
          nameTextStyle: { color: PALETTE.inkLight, fontSize: 11 },
          axisLabel: { formatter: v => fmt.eurC(v), fontSize: 10 },
          splitLine: { lineStyle: { color: PALETTE.grid } },
        },
        series,
      });
    },

    renderChartHeatmap(clients) {
      const hm = core.heatmapPotPen(clients);
      const max = Math.max(1, ...hm.data.map(d => d[2]));
      const c = getChart("ch-heatmap");
      c.setOption({
        ...CHART_BASE,
        grid: { left: 12, right: 24, top: 28, bottom: 70, containLabel: true },
        tooltip: { position: "top", formatter: p => `${hm.y[p.value[1]]} × ${hm.x[p.value[0]]}<br/><b>${p.value[2]}</b> clients` },
        xAxis: {
          type: "category", data: hm.x,
          splitArea: { show: true },
          name: "Potential commerciale", nameLocation: "middle", nameGap: 28,
          nameTextStyle: { color: PALETTE.inkLight, fontSize: 11 },
          axisLabel: { fontSize: 11, color: PALETTE.ink },
        },
        yAxis: {
          type: "category", data: hm.y,
          splitArea: { show: true },
          name: "Penetration FX", nameLocation: "middle", nameGap: 60, nameRotate: 90,
          nameTextStyle: { color: PALETTE.inkLight, fontSize: 11 },
          axisLabel: { fontSize: 11, color: PALETTE.ink },
        },
        visualMap: {
          min: 0, max, calculable: false,
          orient: "horizontal", left: "center", bottom: 4,
          itemWidth: 14, itemHeight: 110,
          textStyle: { color: PALETTE.inkLight, fontSize: 11 },
          inRange: { color: ["#E8F5EE", "#3F955E", "#005931", "#00432A"] },
        },
        series: [{
          type: "heatmap",
          data: hm.data,
          label: { show: true, color: "#0F1421", fontWeight: 700, fontSize: 12,
            formatter: (p) => p.value[2] > 0 ? p.value[2] : "" },
          itemStyle: { borderColor: "#fff", borderWidth: 2 },
          emphasis: { itemStyle: { shadowBlur: 10, shadowColor: "rgba(0,0,0,.2)" } },
        }],
      });
    },

    renderChartTrend(clients, k) {
      const ricPrec = (k.ricavoTotFX || 0) - (k.deltaFX || 0);
      const c = getChart("ch-trend");
      c.setOption({
        ...CHART_BASE,
        grid: { left: 12, right: 30, top: 40, bottom: 30, containLabel: true },
        tooltip: { trigger: "axis", formatter: p => p.map(x => `${x.name}: <b>${fmt.eurC(x.value)}</b>`).join("<br/>") },
        xAxis: {
          type: "category",
          data: ["Anno precedente", "Anno corrente"],
          axisLine: { lineStyle: { color: "#C7CCD6" } },
          axisLabel: { color: PALETTE.ink, fontSize: 11 },
        },
        yAxis: { type: "value", axisLabel: { formatter: v => fmt.eurC(v), fontSize: 10 }, splitLine: { lineStyle: { color: PALETTE.grid } } },
        series: [{
          type: "line", smooth: true,
          areaStyle: { color: { type: "linear", x: 0, y: 0, x2: 0, y2: 1, colorStops: [
            { offset: 0, color: "rgba(0,109,63,0.4)" }, { offset: 1, color: "rgba(0,109,63,0.0)" },
          ] } },
          data: [Math.max(0, ricPrec), k.ricavoTotFX],
          symbolSize: 12,
          lineStyle: { color: PALETTE.primary, width: 3 }, itemStyle: { color: PALETTE.primary, borderColor: "#fff", borderWidth: 2 },
          label: { show: true, formatter: ({ value }) => fmt.eurC(value), position: "top", color: PALETTE.ink, fontWeight: 600, fontSize: 11 },
        }],
      });
    },

    renderChartProdMix(clients) {
      const att = clients.filter(c => c.attivo_fx);
      const mix = [
        { name: "SPOT", value: att.filter(c => c.ha_spot).length },
        { name: "FWD", value: att.filter(c => c.ha_fwd).length },
        { name: "FXS (Swap)", value: att.filter(c => c.ha_fxs).length },
        { name: "DCS", value: att.filter(c => c.ha_dcs).length },
      ];
      const max = Math.max(1, ...mix.map(m => m.value));
      const c = getChart("ch-prodmix");
      c.setOption({
        ...CHART_BASE,
        grid: { left: 12, right: 20, top: 40, bottom: 30, containLabel: true },
        tooltip: { trigger: "axis", formatter: p => `<b>${p[0].name}</b>: ${p[0].value} clients<br/>${fmt.pct((p[0].value / Math.max(att.length, 1)) * 100)} of clients active FX` },
        xAxis: { type: "category", data: mix.map(m => m.name), axisLabel: { color: PALETTE.ink, fontSize: 11, fontWeight: 600 } },
        yAxis: { type: "value", max: max * 1.18, splitLine: { lineStyle: { color: PALETTE.grid } } },
        series: [{
          type: "bar",
          data: mix.map((m, i) => ({
            value: m.value,
            itemStyle: {
              color: [PALETTE.primary, PALETTE.primaryLight, PALETTE.accent, PALETTE.info][i],
              borderRadius: [8, 8, 0, 0],
            },
          })),
          barWidth: "50%",
          label: { show: true, position: "top", formatter: ({ value }) => fmt.num(value), fontWeight: 700, color: PALETTE.ink, fontSize: 12 },
        }],
      });
    },

    renderTable() {
      const clients = tab1.currentClients;
      const q = (document.getElementById("tbl-search").value || "").toLowerCase();
      const filter = tab1.filter;
      let rows = clients.slice();
      if (q) {
        rows = rows.filter(c =>
          (c.id_cliente || "").toLowerCase().includes(q) ||
          (c.industry || "").toLowerCase().includes(q) ||
          (c.cluster || "").toLowerCase().includes(q)
        );
      }
      if (filter === "active") rows = rows.filter(c => c.attivo_fx);
      else if (filter === "sotto") rows = rows.filter(c => !c.attivo_fx && (c.cross_border || 0) > 0);
      else if (filter === "potential") rows = rows.filter(c => c.potential === "High" || c.potential === "Average");
      else if (filter === "rorac") rows = rows.filter(c => (c.rorac_stimato || 0) > 0 && (c.rorac_stimato || 0) < 10);

      const k = tab1.sortKey, d = tab1.sortDir;
      rows.sort((a, b) => {
        let goes = a[k]; let vb = b[k];
        if (goes === undefined || goes === null) goes = "";
        if (vb === undefined || vb === null) vb = "";
        if (typeof goes === "number" && typeof vb === "number") return (goes - vb) * d;
        return String(goes).localeCompare(String(vb)) * d;
      });

      const potBadge = p => ({
        "High": '<span class="badge badge-red">High</span>',
        "Average": '<span class="badge badge-amber">Average</span>',
        "Low": '<span class="badge badge-blue">Low</span>',
        "Trascurabile": '<span class="badge badge-grey">Tracc.</span>',
      }[p] || "—");
      const html = rows.slice(0, 200).map(c => `
        <tr>
          <td class="font-mono text-[12px]" title="${c.id_cliente}">${(c.id_cliente || "—").slice(0, 18)}…</td>
          <td>${c.industry || "—"}</td>
          <td><span class="badge badge-grey">${c.cluster || "—"}</span></td>
          <td class="num">${fmt.eurC(c.turnover)}</td>
          <td class="num">${c.ricavi_fx ? fmt.eurC(c.ricavi_fx) : '<span class="text-ink-300">—</span>'}</td>
          <td class="num">${c.vol_fx ? fmt.eurC(c.vol_fx) : '<span class="text-ink-300">—</span>'}</td>
          <td class="num">${c.num_prodotti_fx || 0}/4</td>
          <td class="num">${c.rorac_stimato != null ? fmt.pct(c.rorac_stimato) : '<span class="text-ink-300">n/a</span>'}</td>
          <td class="num"><span class="badge ${(c.trg_totali || 0) >= 6 ? "badge-red" : (c.trg_totali || 0) >= 3 ? "badge-amber" : "badge-grey"}">${c.trg_totali || 0}</span></td>
          <td>${potBadge(c.potential)}</td>
          <td>
            <button class="btn-ghost text-[12px] text-intesa-600 border border-intesa-100 hover:bg-intesa-50" data-cli="${c.id_cliente}">→ Tab 3</button>
          </td>
        </tr>
      `).join("");
      document.querySelector("#tbl-clients tbody").innerHTML = html || `<tr><td colspan="11" class="text-center py-6 text-ink-400">Nessun client corrispondente ai filters.</td></tr>`;
      document.getElementById("tbl-info").textContent = `${rows.length} clients dopo filters (mostrati primi ${Math.min(200, rows.length)}).`;

      // Bind row buttons
      document.querySelectorAll("#tbl-clients [data-cli]").forEach(btn => {
        btn.addEventListener("click", () => {
          activateTab("t3");
          document.getElementById("cli-search").value = btn.dataset.cli;
          tab3.load(btn.dataset.cli);
        });
      });
    },
  };

  // ===================================================================
  // ========================================================
  // TAB 2 · CASH FLOW
  // ========================================================
  // ===================================================================
  const tab2 = {
    currentAnalysis: null,

    init() {
      const file = document.getElementById("ec-file");
      const dz = document.getElementById("dropzone");
      dz.addEventListener("dragover", e => { e.preventDefault(); dz.classList.add("border-intesa-500"); });
      dz.addEventListener("dragleave", () => dz.classList.remove("border-intesa-500"));
      dz.addEventListener("drop", e => {
        e.preventDefault(); dz.classList.remove("border-intesa-500");
        const f = e.dataTransfer.files[0]; if (f) tab2.handleFile(f);
      });
      file.addEventListener("change", e => {
        const f = e.target.files[0]; if (f) tab2.handleFile(f);
      });
      document.getElementById("ec-demo-btn").addEventListener("click", () => tab2.loadDemo());
      document.getElementById("ec-clear-btn").addEventListener("click", () => tab2.clear());
    },

    setStatus(html, type = "info") {
      const s = document.getElementById("ec-status");
      s.classList.remove("hidden");
      s.innerHTML = `<div class="notice notice-${type}">${html}</div>`;
    },
    clear() {
      tab2.currentAnalysis = null;
      document.getElementById("t2-placeholder").classList.remove("hidden");
      document.getElementById("t2-dashboard").classList.add("hidden");
      document.getElementById("ec-status").classList.add("hidden");
      document.getElementById("ec-clear-btn").classList.add("hidden");
    },

    handleFile(file) {
      const name = file.name.toLowerCase();
      tab2.setStatus(`Caricamento <b>${file.name}</b>…`, "info");
      if (name.endsWith(".pdf")) tab2.parsePDF(file);
      else if (name.endsWith(".csv")) tab2.parseCSV(file);
      else if (name.endsWith(".xlsx") || name.endsWith(".xls")) tab2.parseXLSX(file);
      else tab2.setStatus("Formato not supportato. Usare PDF, XLSX, XLS o CSV.", "err");
    },

    /** Load il file XLSX demo da fetch locale, fallback a embedded data. */
    async loadDemo() {
      tab2.setStatus("Caricamento statement conto demo…", "info");
      try {
        const r = await fetch("estratto_conto_finto_dashboard_cib.xlsx");
        if (!r.ok) throw new Error("fetch failed");
        const buf = await r.arrayBuffer();
        tab2.parseXLSXBuffer(buf, "estratto_conto_finto_dashboard_cib.xlsx");
      } catch (e) {
        // Fallback: generiamo transactions finti inline
        tab2.setStatus("Statement demo not trovato come file: uso data embedded.", "warn");
        tab2.runAnalysis(tab2.embeddedDemoRows(), "demo-embedded");
      }
    },

    parseCSV(file) {
      const reader = new FileReader();
      reader.onload = e => {
        const text = e.target.result;
        const rows = tab2.parseCSVText(text);
        tab2.runAnalysis(rows, file.name);
      };
      reader.readAsText(file);
    },

    parseCSVText(text) {
      const lines = text.split(/\r?\n/).filter(l => l.trim());
      if (!lines.length) return [];
      const delim = lines[0].includes(";") ? ";" : ",";
      const header = lines[0].split(delim).map(s => s.replace(/^"|"$/g, "").trim().toLowerCase());
      const idx = {
        date: header.findIndex(h => /data|date/.test(h)),
        cp: header.findIndex(h => /counterparty|counterparty|beneficiario|ordinante/.test(h)),
        desc: header.findIndex(h => /desc|causal|motivo/.test(h)),
        amt: header.findIndex(h => /^amount|^amount|amount$/.test(h)),
        amtIn: header.findIndex(h => /avere|credit|entrata/.test(h)),
        amtOut: header.findIndex(h => /give|debit|uscita/.test(h)),
        sal: header.findIndex(h => /balance|balance/.test(h)),
      };
      const rows = [];
      for (let i = 1; i < lines.length; i++) {
        const cols = lines[i].split(delim).map(s => s.replace(/^"|"$/g, "").trim());
        if (cols.length < 2) continue;
        const dt = tab2.parseItDate(cols[idx.date] || cols[0]);
        if (!dt) continue;
        let amt;
        if (idx.amt >= 0) amt = tab2.parseItNumber(cols[idx.amt]);
        else if (idx.amtIn >= 0 || idx.amtOut >= 0) {
          const a = tab2.parseItNumber(cols[idx.amtIn] || "0");
          const b = tab2.parseItNumber(cols[idx.amtOut] || "0");
          amt = (a || 0) - (b || 0);
        }
        if (amt === null || isNaN(amt)) continue;
        rows.push({
          date: dt,
          counterparty: cols[idx.cp] || cols[1] || "—",
          description: cols[idx.desc] || cols[2] || "",
          amount: amt,
          balance: idx.sal >= 0 ? tab2.parseItNumber(cols[idx.sal]) : null,
        });
      }
      return rows;
    },

    parseItNumber(s) {
      if (!s) return null;
      s = String(s).trim().replace(/€|EUR/i, "").replace(/\./g, "").replace(",", ".");
      const v = parseFloat(s);
      return isNaN(v) ? null : v;
    },
    parseItDate(s) {
      if (!s) return null;
      if (s instanceof Date) return s;
      const m = String(s).match(/(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{2,4})/);
      if (m) {
        const y = +m[3] < 100 ? 2000 + +m[3] : +m[3];
        return new Date(y, +m[2] - 1, +m[1]);
      }
      const m2 = String(s).match(/(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
      if (m2) return new Date(+m2[1], +m2[2] - 1, +m2[3]);
      const d = new Date(s); return isNaN(d) ? null : d;
    },

    parseXLSX(file) {
      const reader = new FileReader();
      reader.onload = e => tab2.parseXLSXBuffer(e.target.result, file.name);
      reader.readAsArrayBuffer(file);
    },

    parseXLSXBuffer(buf, fname) {
      try {
        const wb = XLSX.read(buf, { type: "array", cellDates: true });
        const sh = wb.Sheets[wb.SheetNames[0]];
        const json = XLSX.utils.sheet_to_json(sh, { defval: null, raw: true });
        const rows = json.map(r => {
          const keys = Object.keys(r);
          const find = (rx) => keys.find(k => rx.test(k.toLowerCase()));
          const kDate = find(/data|date|val/);
          const kCp = find(/controp|beneficiari|ordinante|counterp/);
          const kDesc = find(/desc|causal|motivo/);
          const kAmt = find(/^amount$|^amount$/);
          const kIn = find(/avere|credit|entrata/);
          const kOut = find(/give|debit|uscita/);
          const kSal = find(/balance|balance/);
          let amt = null;
          if (kAmt && r[kAmt] != null) amt = +r[kAmt];
          else {
            const a = kIn && r[kIn] != null ? +r[kIn] : 0;
            const b = kOut && r[kOut] != null ? +r[kOut] : 0;
            amt = (a || 0) - (b || 0);
          }
          const dt = r[kDate];
          return {
            date: dt instanceof Date ? dt : tab2.parseItDate(dt),
            counterparty: kCp ? r[kCp] : "—",
            description: kDesc ? r[kDesc] : "",
            amount: amt,
            balance: kSal ? +r[kSal] : null,
          };
        }).filter(x => x.date && !isNaN(x.amount) && x.amount !== 0);
        if (!rows.length) {
          tab2.setStatus("Nessun transaction riconosciuto nel file XLSX. Controllare colonne (Data, Counterparty, Give, Avere o Amount).", "warn");
          return;
        }
        tab2.runAnalysis(rows, fname);
      } catch (e) {
        tab2.setStatus(`Errore parsing XLSX: ${e.message}`, "err");
      }
    },

    parsePDF(file) {
      const reader = new FileReader();
      reader.onload = async e => {
        try {
          const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(e.target.result) }).promise;
          let allText = [];
          for (let i = 1; i <= pdf.numPages; i++) {
            const page = await pdf.getPage(i);
            const tc = await page.getTextContent();
            // Raggruppa for Y for ricostruire righe
            const lines = {};
            tc.items.forEach(it => {
              const y = Math.round(it.transform[5]);
              const x = it.transform[4];
              lines[y] = lines[y] || [];
              lines[y].push({ x, s: it.str });
            });
            const sorted = Object.keys(lines).sort((a, b) => +b - +a);
            for (const y of sorted) {
              const text = lines[y].sort((a, b) => a.x - b.x).map(o => o.s).join(" ").trim();
              if (text) allText.push(text);
            }
          }
          const rows = tab2.extractRowsFromPDFLines(allText);
          if (!rows.length) {
            tab2.setStatus("PDF letto but no riga di transaction riconosciuta. Provare con XLSX/CSV.", "warn");
            return;
          }
          tab2.runAnalysis(rows, file.name);
        } catch (err) {
          tab2.setStatus(`Errore lettura PDF: ${err.message}`, "err");
        }
      };
      reader.readAsArrayBuffer(file);
    },

    /**
     * Estrazione transactions da PDF "best-effort": search pattern
     *   DD/MM/YYYY ... DESCRIZIONE ... amount
     */
    extractRowsFromPDFLines(lines) {
      const rowRx = /(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4})/;
      const numRx = /(-?\d{1,3}(?:[\.\s]\d{3})*(?:,\d{2})?)/g;
      const out = [];
      for (const ln of lines) {
        const dm = ln.match(rowRx);
        if (!dm) continue;
        const dt = tab2.parseItDate(dm[1]);
        if (!dt) continue;
        const numbers = [...ln.matchAll(numRx)].map(m => ({ s: m[1], idx: m.index })).filter(x => /\d/.test(x.s) && x.s.length > 2);
        if (numbers.length === 0) continue;
        // amount = ultimo numero che NON sia balance finale (heuristic: penultimo if ce ne are >=2)
        const amtStr = numbers.length >= 2 ? numbers[numbers.length - 2].s : numbers[numbers.length - 1].s;
        const saldoStr = numbers.length >= 2 ? numbers[numbers.length - 1].s : null;
        const amt = tab2.parseItNumber(amtStr);
        const balance = saldoStr ? tab2.parseItNumber(saldoStr) : null;
        if (amt == null) continue;
        // everything ciò che sta tra date e primo numero = description
        const dEnd = dm.index + dm[0].length;
        const desc = ln.substring(dEnd, numbers[0].idx).trim();
        // counterparty euristica: prendi 2-4 parole più "in maiuscolo"
        let cp = desc.split(/\s{2,}|·|\-|–/)[0] || desc;
        if (cp.length > 60) cp = cp.slice(0, 60);
        // if il segno not è esplicito, prova a dedurlo dal balance precedente (semplificato: positivo)
        let signedAmt = amt;
        if (/usc|addeb|paga|comm|trasport|f24|stipend/i.test(desc) && signedAmt > 0) signedAmt = -signedAmt;
        out.push({ date: dt, counterparty: cp, description: desc, amount: signedAmt, balance });
      }
      return out;
    },

    embeddedDemoRows() {
      // Mini fallback (subset di pattern del generator)
      const today = new Date(); const start = new Date(today.getFullYear(), today.getMonth() - 6, 1);
      const rows = []; let balance = 320000;
      const pat = [
        { cp: "Factorit Spa", desc: "Anticipo Fatture Factoring", days: 7, amt: [80000, 200000] },
        { cp: "Global Logistics USA Inc.", desc: "Payment Fattura Export USD", days: 30, amt: [200000, 400000] },
        { cp: "DHL Express Italy", desc: "Payment Trasporto", days: 7, amt: [-15000, -40000] },
        { cp: "Maersk Italia Spa", desc: "Container Shipping", days: 14, amt: [-30000, -100000] },
        { cp: "Capogruppo - Cash Pooling", desc: "Giro Cash Pooling", days: 7, amt: [-50000, -300000] },
        { cp: "Agenzia Inflows F24", desc: "Deposit F24", days: 30, amt: [-30000, -80000] },
        { cp: "Bank - Commissioni", desc: "Commissioni Operative", days: 7, amt: [-200, -1500] },
        { cp: "Buste Paga Dipendenti", desc: "Bonifico Stipendi", days: 30, amt: [-210000, -240000] },
      ];
      for (const p of pat) {
        for (let d = new Date(start); d <= today; d = new Date(d.getTime() + p.days * 86400000)) {
          const a = p.amt[0] + Math.random() * (p.amt[1] - p.amt[0]);
          balance += a;
          rows.push({ date: new Date(d), counterparty: p.cp, description: p.desc, amount: Math.round(a), balance: Math.round(balance) });
        }
      }
      return rows.sort((a, b) => a.date - b.date);
    },

    runAnalysis(rows, fname) {
      tab2.setStatus(`Analisi di <b>${rows.length}</b> transactions da <b>${fname}</b>…`, "ok");
      const an = core.analyzeBankStatement(rows);
      if (!an) { tab2.setStatus("Impossibile analizzare il file: nessun transaction valido.", "err"); return; }
      tab2.currentAnalysis = an;
      window.LAST_CASH_ANALYSIS = an; // condiviso con Tab 3
      document.getElementById("t2-placeholder").classList.add("hidden");
      document.getElementById("t2-dashboard").classList.remove("hidden");
      document.getElementById("ec-clear-btn").classList.remove("hidden");
      tab2.renderAll(an);
    },

    renderAll(an) {
      const el = id => document.getElementById(id);
      el("cf-periodo").textContent = `${fmt.date(an.startDate)} → ${fmt.date(an.endDate)}`;
      el("cf-periodo-giorni").textContent = `${an.days} days`;
      el("cf-n-mov").textContent = fmt.num(an.n);
      el("cf-mov-sub").textContent = `≈ ${fmt.num(an.n / (an.days / 30))} / month`;
      el("cf-tot-in").textContent = fmt.eurC(an.totIn);
      el("cf-tot-in-sub").textContent = `${an.rows.filter(x => x.isInflow).length} mov.`;
      el("cf-tot-out").textContent = fmt.eurC(an.totOut);
      el("cf-tot-out-sub").textContent = `${an.rows.filter(x => !x.isInflow).length} mov.`;
      el("cf-saldo-netto").textContent = fmt.eurC(an.saldoNetto);
      el("cf-gg-neg").textContent = fmt.num(an.ggNeg);
      el("cf-ticket-in").textContent = fmt.eurC(an.avgTicketIn);
      el("cf-ticket-out").textContent = fmt.eurC(an.avgTicketOut);
      el("cf-vol").textContent = fmt.pct(an.cv);
      el("cf-picchi").textContent = fmt.num(an.peakDays);
      el("cf-picchi-sub").textContent = `> +1.5σ`;
      el("cf-conc").textContent = fmt.pct(an.concTop5);
      el("cf-rec-in").textContent = fmt.pct(an.pctRecIn);
      el("cf-rec-in-sub").textContent = `out: ${fmt.pct(an.pctRecOut)}`;

      tab2.chSaldo(an); tab2.chInOut(an); tab2.chWaterfall(an); tab2.chCal(an);
      tab2.chTopIn(an); tab2.chTopOut(an);
      tab2.tblInflows(an); tab2.tblOutflows(an);
      tab2.tblAnomalies(an); tab2.gridOpportunities(an);
      setTimeout(() => Object.values(charts).forEach(c => c.resize()), 60);
    },

    chSaldo(an) {
      const c = getChart("cf-ch-balance");
      const fmtItDate = d => {
        const [y, m, day] = d.split("-");
        return `${day}/${m}`;
      };
      c.setOption({
        ...CHART_BASE,
        grid: { left: 12, right: 20, top: 24, bottom: 36, containLabel: true },
        tooltip: { trigger: "axis", formatter: p => `<b>${p[0].name}</b><br/>Balance: <b>${fmt.eurC(p[0].value)}</b>` },
        xAxis: {
          type: "category",
          data: an.seriesDaily.map(d => d.date),
          boundaryGap: false,
          axisLabel: {
            interval: Math.max(1, Math.floor(an.seriesDaily.length / 9)),
            rotate: 0, fontSize: 10, color: PALETTE.inkLight,
            formatter: fmtItDate,
          },
          axisLine: { lineStyle: { color: "#C7CCD6" } },
        },
        yAxis: { type: "value", axisLabel: { formatter: v => fmt.eurC(v), fontSize: 10 }, splitLine: { lineStyle: { color: PALETTE.grid } } },
        series: [{
          type: "line", showSymbol: false, smooth: true, sampling: "lttb",
          data: an.seriesDaily.map(d => d.balance),
          lineStyle: { color: PALETTE.primary, width: 2 },
          areaStyle: { color: { type: "linear", x: 0, y: 0, x2: 0, y2: 1, colorStops: [
            { offset: 0, color: "rgba(0,109,63,0.30)" }, { offset: 1, color: "rgba(0,109,63,0.0)" }] } },
          markLine: { silent: true, symbol: "none",
            lineStyle: { color: PALETTE.danger, type: "dashed" },
            label: { formatter: "Balance zero", color: PALETTE.danger, fontWeight: 600 },
            data: [{ yAxis: 0 }] },
        }],
      });
    },

    chInOut(an) {
      const c = getChart("cf-ch-inout");
      // Label "2026-04" → "Apr 2026"
      const MONTHS_IT = ["Gen","Feb","Mar","Apr","Mag","Giu","Lug","Ago","Set","Ott","Nov","Dic"];
      const fmtMonth = s => {
        const [y, m] = s.split("-").map(Number);
        return `${MONTHS_IT[(m||1) - 1]} ${String(y).slice(2)}`;
      };
      c.setOption({
        ...CHART_BASE,
        grid: { left: 12, right: 20, top: 40, bottom: 50, containLabel: true },
        legend: { top: 4, textStyle: { fontSize: 11 } },
        tooltip: { trigger: "axis", axisPointer: { type: "shadow" },
          formatter: p => `<b>${fmtMonth(p[0].name)}</b><br/>` + p.map(x => `${x.seriesName}: <b>${fmt.eurC(x.value)}</b>`).join("<br/>") },
        xAxis: {
          type: "category",
          data: an.monthly.map(m => m.month),
          axisLabel: { rotate: an.monthly.length > 6 ? 25 : 0, fontSize: 10, color: PALETTE.ink, formatter: fmtMonth },
        },
        yAxis: { type: "value", axisLabel: { formatter: v => fmt.eurC(v), fontSize: 10 }, splitLine: { lineStyle: { color: PALETTE.grid } } },
        series: [
          { name: "Inflows", type: "bar", data: an.monthly.map(m => m.in), barMaxWidth: 28, itemStyle: { color: PALETTE.primary, borderRadius: [4, 4, 0, 0] } },
          { name: "Outflows", type: "bar", data: an.monthly.map(m => m.out), barMaxWidth: 28, itemStyle: { color: PALETTE.danger, borderRadius: [4, 4, 0, 0] } },
        ],
      });
    },

    chWaterfall(an) {
      const sIni = an.initialBalance;
      const sFin = an.seriesDaily[an.seriesDaily.length - 1].balance;
      const data = [
        { name: "Balance iniziale", value: sIni, itemStyle: { color: PALETTE.ink } },
        { name: "Inflows", value: an.totIn, itemStyle: { color: PALETTE.primary } },
        { name: "Outflows", value: -Math.abs(an.totOut), itemStyle: { color: PALETTE.danger } },
        { name: "Balance finale", value: sFin, itemStyle: { color: PALETTE.primaryDark } },
      ];
      // Simulazione waterfall con due serie stack (placeholder trasparente + barra value).
      const placeholder = [];
      let run = 0;
      data.forEach((d, i) => {
        if (i === 0 || i === data.length - 1) {
          placeholder.push(0);
          run = d.value;
        } else {
          placeholder.push(d.value >= 0 ? run : run + d.value);
          run += d.value;
        }
      });
      const maxV = Math.max(...data.map(d => Math.abs(d.value)));
      const c = getChart("cf-ch-waterfall");
      c.setOption({
        ...CHART_BASE,
        grid: { left: 12, right: 20, top: 50, bottom: 36, containLabel: true },
        tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, formatter: p => {
          const item = p.find(x => x.seriesName === "Transaction");
          return item ? `<b>${item.name}</b><br/>${fmt.eurC(data[item.dataIndex].value)}` : "";
        }},
        xAxis: {
          type: "category", data: data.map(d => d.name),
          axisLabel: { color: PALETTE.ink, fontSize: 11, fontWeight: 600,
            interval: 0, width: 86, overflow: "break" },
        },
        yAxis: {
          type: "value",
          max: maxV * 1.20,
          axisLabel: { formatter: v => fmt.eurC(v), fontSize: 10 },
          splitLine: { lineStyle: { color: PALETTE.grid } },
        },
        series: [
          { name: "Place", type: "bar", stack: "wf", itemStyle: { color: "transparent" }, emphasis: { itemStyle: { color: "transparent" } }, data: placeholder },
          {
            name: "Transaction", type: "bar", stack: "wf",
            barMaxWidth: 80,
            data: data.map(d => ({ value: Math.abs(d.value), itemStyle: d.itemStyle })),
            label: {
              show: true, position: "top", distance: 6,
              formatter: ({ dataIndex }) => fmt.eurC(data[dataIndex].value),
              color: PALETTE.ink, fontWeight: 700, fontSize: 11,
            },
          },
        ],
      });
    },

    chCal(an) {
      const c = getChart("cf-ch-cal");
      const data = an.seriesDaily.map(d => [d.date, d.n || 0]);
      const max = Math.max(...data.map(d => d[1])) || 1;
      c.setOption({
        ...CHART_BASE,
        tooltip: { position: "top", formatter: p => {
          const [y, m, d] = p.data[0].split("-");
          return `<b>${d}/${m}/${y}</b><br/>${p.data[1]} transactions`;
        } },
        visualMap: {
          min: 0, max, calculable: false,
          orient: "horizontal", left: "center", bottom: 4,
          itemWidth: 12, itemHeight: 120,
          textStyle: { color: PALETTE.inkLight, fontSize: 11 },
          inRange: { color: ["#E8F5EE", "#3F955E", "#005931", "#00432A"] },
        },
        calendar: {
          top: 30, left: 36, right: 16, bottom: 56,
          range: [an.seriesDaily[0].date, an.seriesDaily[an.seriesDaily.length - 1].date],
          cellSize: ["auto", 14],
          itemStyle: { borderColor: "#fff", borderWidth: 1.5 },
          dayLabel: { color: PALETTE.inkLight, fontSize: 10, nameMap: ["D","L","M","M","G","V","S"] },
          monthLabel: { color: PALETTE.ink, fontWeight: 600, fontSize: 11, nameMap: ["Gen","Feb","Mar","Apr","Mag","Giu","Lug","Ago","Set","Ott","Nov","Dic"] },
          yearLabel: { show: false },
          splitLine: { show: false },
        },
        series: [{ type: "heatmap", coordinateSystem: "calendar", data }],
      });
    },

    chTopIn(an) {
      const top = an.topInCp.slice(0, 8);
      const rev = top.slice().reverse();
      const truncate = (s, n) => (String(s || "—").length > n ? String(s).slice(0, n - 1) + "…" : String(s || "—"));
      const c = getChart("cf-ch-top-in");
      c.setOption({
        ...CHART_BASE,
        grid: { left: 12, right: 100, top: 16, bottom: 36, containLabel: true },
        tooltip: { trigger: "axis", formatter: p => {
          const cp = rev[p[0].dataIndex];
          return `<b>${cp.cp}</b><br/>Tot: ${fmt.eurC(cp.in)}<br/>${cp.n} transactions · ${cp.freq}`;
        } },
        xAxis: { type: "value", axisLabel: { formatter: v => fmt.eurC(v), fontSize: 10 }, splitLine: { lineStyle: { color: PALETTE.grid } } },
        yAxis: {
          type: "category",
          data: rev.map(t => truncate(t.cp, 28)),
          axisLine: { show: false }, axisTick: { show: false },
          axisLabel: { color: PALETTE.ink, fontSize: 11 },
        },
        series: [{
          type: "bar",
          data: rev.map(t => t.in),
          barMaxWidth: 22,
          itemStyle: { color: PALETTE.primary, borderRadius: [0, 6, 6, 0] },
          label: { show: true, position: "right", formatter: ({ value }) => fmt.eurC(value), color: PALETTE.ink, fontWeight: 600, fontSize: 11 },
        }],
      });
    },

    chTopOut(an) {
      const top = an.topOutCp.slice(0, 8);
      const rev = top.slice().reverse();
      const truncate = (s, n) => (String(s || "—").length > n ? String(s).slice(0, n - 1) + "…" : String(s || "—"));
      const c = getChart("cf-ch-top-out");
      c.setOption({
        ...CHART_BASE,
        grid: { left: 12, right: 100, top: 16, bottom: 36, containLabel: true },
        tooltip: { trigger: "axis", formatter: p => {
          const cp = rev[p[0].dataIndex];
          return `<b>${cp.cp}</b><br/>Tot: ${fmt.eurC(cp.out)}<br/>${cp.n} transactions · ${cp.freq}`;
        } },
        xAxis: { type: "value", axisLabel: { formatter: v => fmt.eurC(v), fontSize: 10 }, splitLine: { lineStyle: { color: PALETTE.grid } } },
        yAxis: {
          type: "category",
          data: rev.map(t => truncate(t.cp, 28)),
          axisLine: { show: false }, axisTick: { show: false },
          axisLabel: { color: PALETTE.ink, fontSize: 11 },
        },
        series: [{
          type: "bar",
          data: rev.map(t => Math.abs(t.out)),
          barMaxWidth: 22,
          itemStyle: { color: PALETTE.danger, borderRadius: [0, 6, 6, 0] },
          label: { show: true, position: "right", formatter: ({ value }) => fmt.eurC(value), color: PALETTE.ink, fontWeight: 600, fontSize: 11 },
        }],
      });
    },

    tblInflows(an) {
      const rows = an.cps.filter(c => c.in > 0).sort((a, b) => b.in - a.in).slice(0, 12);
      const obs = c => {
        const ob = [];
        if (c.category === "Factoring") ob.push("Inflows ricorrenti da factoring");
        if (c.category === "Estero / Cross-Border") ob.push("Client internazionale strategico");
        if (c.recurring && c.freq === "Monthly") ob.push("Payments recurring a balance fatture");
        if (c.recurring && c.freq === "Weekly") ob.push("Inflows recurring settimanali");
        if (c.n >= 10) ob.push("Counterparty ricorrente high frequency");
        if (c.in / an.totIn > 0.20) ob.push("Forte dipendenza da questo incassatore");
        return ob.join(" · ") || "—";
      };
      const html = rows.map(c => `
        <tr>
          <td><b>${c.cp}</b></td>
          <td><span class="badge badge-grey">${c.freq}</span></td>
          <td class="num">${fmt.eurC(c.minA)} – ${fmt.eurC(c.maxA)}</td>
          <td class="num font-semibold text-intesa-700">${fmt.eurC(c.in)}</td>
          <td class="num">${c.n}</td>
          <td class="text-[12px] text-ink-500">${obs(c)}</td>
        </tr>`).join("");
      document.querySelector("#tbl-inflows tbody").innerHTML = html;
    },

    tblOutflows(an) {
      const rows = an.cps.filter(c => c.out < 0).sort((a, b) => a.out - b.out).slice(0, 14);
      const obs = c => {
        const ob = [];
        if (c.category === "Cash Pooling / Treasury") ob.push("Cash pooling intra-group");
        if (c.category === "Taxes / F24") ob.push("Deposits tax recurring");
        if (c.category === "Personale") ob.push("Stipendi a fine month");
        if (c.recurring && c.freq === "Weekly") ob.push("Outflows ad high frequency");
        if (c.category === "Commissioni Bancarie") ob.push("Micro-commissioni ripetute");
        if (c.category === "Trasporti / Logistica") ob.push("Spese operative core business");
        return ob.join(" · ") || "—";
      };
      const html = rows.map(c => `
        <tr>
          <td><b>${c.cp}</b></td>
          <td><span class="badge badge-blue">${c.category}</span></td>
          <td><span class="badge badge-grey">${c.freq}</span></td>
          <td class="num">${fmt.eurC(c.minA)} – ${fmt.eurC(c.maxA)}</td>
          <td class="num font-semibold text-red-600">${fmt.eurC(c.out)}</td>
          <td class="num">${c.n}</td>
          <td class="text-[12px] text-ink-500">${obs(c)}</td>
        </tr>`).join("");
      document.querySelector("#tbl-outflows tbody").innerHTML = html;
    },

    tblAnomalies(an) {
      const badge = s => ({
        "High": '<span class="badge badge-red">High</span>',
        "Average": '<span class="badge badge-amber">Average</span>',
        "Low": '<span class="badge badge-blue">Low</span>',
      }[s] || s);
      const html = an.anomalies.map(a => `
        <tr>
          <td><b>${a.evidence}</b></td>
          <td class="text-[12px]">${a.description}</td>
          <td class="text-[12px]">${a.impact}</td>
          <td>${badge(a.severita)}</td>
          <td class="text-[12px] text-intesa-700">${a.action}</td>
        </tr>`).join("");
      document.querySelector("#tbl-anomalies tbody").innerHTML = html || `<tr><td colspan="5" class="text-center py-4 text-ink-400">No anomaly rilevante.</td></tr>`;
    },

    gridOpportunities(an) {
      const prio = p => ({
        "High": "prio-high", "Average": "prio-average", "Low": "prio-low",
      }[p] || "prio-low");
      const html = an.opportunities.map((o, i) => `
        <div class="opp-card cursor-pointer relative" data-opp-idx="${i}">
          <span class="info-icon info-icon-sm absolute" style="top:10px; right:10px;">i</span>
          <div class="flex items-start justify-between mb-1 pr-7">
            <div class="opp-label">${o.area}</div>
            <span class="badge ${prio(o.priorita)}">Priorità ${o.priorita}</span>
          </div>
          <div class="opp-title mb-1">${o.opportunita}</div>
          <div class="text-[12px] text-ink-500 mb-2">${o.razionale}</div>
          <div class="flex flex-wrap items-center gap-2 text-[12px]">
            <span class="badge badge-green">${o.product}</span>
            <span class="text-ink-400">Impact RORAC: <b class="text-ink-700">${o.impattoRorac}</b></span>
          </div>
        </div>`).join("");
      const grid = document.getElementById("grid-opportunities");
      grid.innerHTML = html || `<div class="text-ink-400 col-span-2 text-center py-4">No opportunity rilevata.</div>`;
      grid.querySelectorAll("[data-opp-idx]").forEach(card => {
        card.addEventListener("click", () => {
          const idx = +card.dataset.oppIdx;
          const o = an.opportunities[idx];
          if (!o) return;
          const def = (window.INFO_DEF?.suggestion?.suggestionDetail || (() => null))(o);
          if (def) InfoModal.open(`opportunity:#${idx}`, { ...def, _type: "opportunity" });
        });
      });
    },
  };

  // ===================================================================
  // ========================================================
  // TAB 3 · SUGGERIMENTI & AGENT
  // ========================================================
  // ===================================================================
  const tab3 = {
    currentClient: null,
    currentBench: null,
    currentSuggestions: [],
    currentStrategy: null,
    chatHistory: [],     // [{role, text}]
    stratVersion: 1,
    /**
     * Stato conversazionale: usato for chain-aware behaviour.
     * Examples:
     *   tone = "conservative" → poi "write me la email" produce email conservative
     *   focusProducts = ["forward"] → la prossima strategy filter for forward
     */
    chatState: null,

    _defaultChatState() {
      return {
        tone: "default",            // default | conservative | aggressive | quickwin | rorac
        focusProducts: [],          // forward | spot | swap | options
        excludeComplex: false,      // if true: niente strutturati/opzioni
        outputRequests: [],         // email | script | meeting (storico)
        lastQuestion: null,
      };
    },

    init() {
      const data = core.loadClientData();
      const opts = data.clients.map(c => c.id_cliente).filter(Boolean);
      attachAutocomplete(
        document.getElementById("cli-search"),
        document.getElementById("cli-ac"),
        opts,
        (v) => tab3.load(v)
      );
      document.getElementById("cli-load-btn").addEventListener("click", () => {
        const v = document.getElementById("cli-search").value.trim();
        if (v) tab3.load(v);
      });
      document.getElementById("cli-random-btn").addEventListener("click", () => {
        // Only clients con part FX VALORIZZATA (= analisi commerciale ricca):
        //   - attivo_fx = true (has almeno un product FX)
        //   - ricavi_fx > 0 (generate revenues misurabili)
        //   - num_prodotti_fx >= 1 (catalogo FX presente)
        //   - cross_border > 0 (has flussi esteri analizzabili)
        //   - potential High/Average (client con margin di sviluppo)
        //   - almeno 3 trigger commerciali active
        let candidates = data.clients.filter(c =>
          c.attivo_fx === true &&
          (c.ricavi_fx || 0) > 0 &&
          (c.num_prodotti_fx || 0) >= 1 &&
          (c.cross_border || 0) > 0 &&
          (c.potential === "High" || c.potential === "Average") &&
          (c.trg_totali || 0) >= 3
        );
        // Fallback progressivi if nessun candidato matcha (sicurezza)
        if (candidates.length === 0) {
          candidates = data.clients.filter(c => c.attivo_fx === true && (c.ricavi_fx || 0) > 0);
        }
        if (candidates.length === 0) {
          candidates = data.clients.filter(c => c.attivo_fx === true);
        }
        const pick = candidates[Math.floor(Math.random() * candidates.length)] || data.clients[0];
        document.getElementById("cli-search").value = pick.id_cliente;
        tab3.load(pick.id_cliente);
      });

      // Chat
      document.getElementById("chat-send").addEventListener("click", () => tab3.sendChat());
      document.getElementById("chat-input").addEventListener("keydown", e => {
        if (e.key === "Enter") { e.preventDefault(); tab3.sendChat(); }
      });
      document.querySelectorAll("#chat-suggestions [data-q]").forEach(b => {
        b.addEventListener("click", () => {
          document.getElementById("chat-input").value = b.dataset.q;
          tab3.sendChat();
        });
      });
      // Reset button
      const resetBtn = document.getElementById("chat-reset");
      if (resetBtn) {
        resetBtn.addEventListener("click", () => tab3.resetChat());
      }
    },

    load(idOrName) {
      const data = core.loadClientData();
      const cli = data.clients.find(c => c.id_cliente === idOrName)
        || data.clients.find(c => (c.id_cliente || "").toLowerCase() === (idOrName || "").toLowerCase())
        || data.clients.find(c => (c.codice_gruppo || "").toLowerCase() === (idOrName || "").toLowerCase());
      if (!cli) { alert(`Client "${idOrName}" not trovato.`); return; }
      tab3.currentClient = cli;
      tab3.chatHistory = [];
      tab3.chatState = tab3._defaultChatState();
      tab3.stratVersion = 1;
      document.getElementById("t3-placeholder").classList.add("hidden");
      document.getElementById("t3-dashboard").classList.remove("hidden");

      // Section A
      const el = id => document.getElementById(id);
      el("cli-id").textContent = (cli.id_cliente || "—");
      el("cli-gruppo").textContent = cli.codice_gruppo || "—";
      el("cli-rm").textContent = cli.rm || "—";
      el("cli-grm").textContent = `GRM ${cli.grm || "—"}`;
      el("cli-industry").textContent = cli.industry || "—";
      el("cli-cluster").textContent = cli.cluster || "—";
      el("cli-pon").textContent = fmt.eurC(cli.turnover);
      el("cli-fascia").textContent = cli.fascia_pon || "—";
      el("cli-ric").textContent = fmt.eurC(cli.ricavi_fx);
      const deltaTxt = cli.delta_fx_pon != null
        ? `${cli.delta_fx_pon >= 0 ? "+" : ""}${fmt.eurC(cli.delta_fx_pon)} YoY`
        : "—";
      el("cli-ric-delta").innerHTML = `<span class="${(cli.delta_fx_pon || 0) >= 0 ? "text-intesa-600" : "text-red-600"}">${deltaTxt}</span>`;
      el("cli-rorac").textContent = cli.rorac_stimato != null ? fmt.pct(cli.rorac_stimato) : "n/a";
      el("cli-cb").textContent = fmt.eurC(cli.cross_border);
      el("cli-cov").textContent = cli.copertura_crossborder != null ? fmt.pct(cli.copertura_crossborder) : "—";
      const prods = [
        cli.ha_spot && "SPOT", cli.ha_fwd && "FWD", cli.ha_fxs && "FXS", cli.ha_dcs && "DCS",
      ].filter(Boolean);
      el("cli-prod").textContent = prods.join(" · ") || "No one";
      el("cli-prod-n").textContent = `${prods.length}/4 products`;
      el("cli-valute").textContent = (cli.valute_cash || cli.divise_spot || "—").slice(0, 36);
      el("cli-canale").textContent = (cli.canali_cash || "—").slice(0, 30);
      el("cli-canale-mix").textContent = (cli.pct_volumi_canale || "—").slice(0, 36);
      el("cli-trg").textContent = fmt.num(cli.trg_totali || 0);
      el("cli-trg-sub").textContent = `EXP ${cli.trg_exp_n || 0} · GAP ${cli.trg_gap_n || 0} · TRD ${cli.trg_trd_n || 0} · UPS ${cli.trg_ups_n || 0}`;

      // Section B - Peer benchmark
      const bench = core.benchmarkClientVsPeers(cli, data.clients);
      tab3.currentBench = bench;
      tab3.renderPeerRadar(cli, bench);
      el("peer-group").textContent = `${cli.industry || "—"} · ${cli.fascia_pon || "—"}`;
      el("peer-group-n").textContent = `${bench.n} peer comparabili`;
      el("peer-gap-ric").innerHTML = bench.gapRicavi > 0
        ? `<span class="text-red-600">- ${fmt.eurC(bench.gapRicavi)}</span> sotto median`
        : `<span class="text-intesa-600">+ ${fmt.eurC(-bench.gapRicavi)}</span> sopra median`;
      el("peer-gap-prod").innerHTML = bench.gapProd > 0
        ? `<span class="text-red-600">- ${bench.gapProd.toFixed(1)}</span> products vs peer`
        : `<span class="text-intesa-600">+ ${(-bench.gapProd).toFixed(1)}</span> products`;
      el("peer-opp").textContent = fmt.eurC(bench.oppStimata);
      el("peer-narrative").innerHTML = tab3.peerNarrative(cli, bench);

      // Section C - Insights
      const cashFlow = window.LAST_CASH_ANALYSIS || null;
      const suggestions = core.generateRORACImprovementSuggestions(cli, bench, cashFlow);
      tab3.currentSuggestions = suggestions;
      tab3.renderSuggestions(suggestions);

      // Section D - Strategy iniziale
      const strat = core.generateInitialStrategy(cli, suggestions, bench);
      tab3.currentStrategy = strat;
      el("strat-initial-title").textContent = strat.title;
      el("strat-initial-list").innerHTML = strat.steps.map(s => `<li>${s}</li>`).join("");
      document.getElementById("strategy-updated").classList.add("hidden");

      // Reset chat con messaggio di benvenuto contestuale
      tab3.renderChat([{ role: "bot", text: tab3._welcomeMessage(cli, suggestions, bench) }]);
      tab3.renderContextTags();
    },

    _welcomeMessage(cli, sugg, bench) {
      const lines = [
        `**Benvenuto.** Ho analysed il profilo di **${cli.id_cliente}**`,
        `(sector ${cli.industry || "—"}, Turnover ${fmt.eurC(cli.turnover)}, ${cli.num_prodotti_fx || 0}/4 products FX active).`,
        ``,
        `Ho generated **${sugg.length} insights commerciali** sorted for impact on RORAC, basandomi on: data client, ${bench.n} peer del sector, ${window.LAST_CASH_ANALYSIS ? "analisi of the statement conto (Tab 2), " : ""}trigger commerciali active.`,
        ``,
        `Write me liberamente: questions di prioritizzazione, ricalibrazione tono (conservative/aggressive/quick-win), richieste di output (email for il CFO, script di call), focus on product specifico (forward/spot/swap), o qualunque altra cosa ti serva. Userò only i data realmente disponibili: if missing an informazione, te lo dichiaro.`,
      ];
      return lines.join("\n");
    },

    renderPeerRadar(cli, bench) {
      const c = getChart("ch-peer-radar");
      const norm = (v, max) => max > 0 ? Math.min(100, (v / max) * 100) : 0;
      const max = {
        ric: Math.max(cli.ricavi_fx || 0, bench.peerStat.revenues.mean, bench.peerStat.revenues.med, 1) * 1.1,
        prod: 4,
        rorac: Math.max(cli.rorac_stimato || 0, bench.peerStat.rorac.mean, 30) * 1.1,
        cov: 100,
        vol: Math.max(cli.vol_fx || 0, bench.peerStat.vol.mean, 1) * 1.1,
        cb: Math.max(cli.cross_border || 0, bench.peerStat.cb.mean, 1) * 1.1,
      };
      c.setOption({
        ...CHART_BASE,
        legend: { top: 8, left: "center", textStyle: { color: PALETTE.ink, fontSize: 12 }, itemWidth: 12, itemHeight: 8 },
        tooltip: { trigger: "item" },
        radar: {
          center: ["50%", "56%"],
          radius: "62%",
          indicator: [
            { name: "FX Revenues", max: 100 },
            { name: "N° products FX", max: 100 },
            { name: "RORAC", max: 100 },
            { name: "Coverage FX", max: 100 },
            { name: "Volume FX", max: 100 },
            { name: "Cross-Border", max: 100 },
          ],
          shape: "polygon",
          splitArea: { areaStyle: { color: ["rgba(0,109,63,0.03)", "rgba(0,109,63,0.07)"] } },
          axisLine: { lineStyle: { color: "#C7CCD6" } },
          splitLine: { lineStyle: { color: "#D5DAE3" } },
          name: { textStyle: { color: PALETTE.ink, fontSize: 11, fontWeight: 600 }, padding: 3 },
        },
        series: [{
          type: "radar",
          data: [
            { name: "Client", value: [
              norm(cli.ricavi_fx || 0, max.ric), norm(cli.num_prodotti_fx || 0, max.prod),
              norm(cli.rorac_stimato || 0, max.rorac), norm(cli.copertura_crossborder || 0, max.cov),
              norm(cli.vol_fx || 0, max.vol), norm(cli.cross_border || 0, max.cb),
            ], lineStyle: { color: PALETTE.primary, width: 3 }, areaStyle: { color: "rgba(0,109,63,0.30)" }, symbol: "circle", symbolSize: 6 },
            { name: "Median peer", value: [
              norm(bench.peerStat.revenues.med, max.ric), norm(bench.peerStat.products.med, max.prod),
              norm(bench.peerStat.rorac.med, max.rorac), norm(bench.peerStat.cov.med, max.cov),
              norm(bench.peerStat.vol.med, max.vol), norm(bench.peerStat.cb.med, max.cb),
            ], lineStyle: { color: PALETTE.accent, type: "dashed", width: 2 }, areaStyle: { color: "rgba(196,165,114,0.20)" }, symbol: "diamond", symbolSize: 6 },
          ],
        }],
      });
    },

    peerNarrative(cli, bench) {
      const parts = [];
      if (bench.gapRicavi > 0) {
        parts.push(`Il client risulta <b>underpenetrated</b> rispetto ai peer del sector <b>${cli.industry || "—"}</b>: i peer con Turnover simile generate in average <b>${fmt.eurC(bench.peerStat.revenues.med)}</b> di FX revenues (qui ${fmt.eurC(cli.ricavi_fx)}, gap <b>${fmt.eurC(bench.gapRicavi)}</b>).`);
      } else {
        parts.push(`Il client è <b>sopra median</b> for FX revenues rispetto ai peer del sector <b>${cli.industry || "—"}</b>.`);
      }
      if (bench.gapProd > 0) {
        parts.push(`Penetration products FX limitata (${cli.num_prodotti_fx || 0} products on 4 vs median ${bench.peerStat.products.med.toFixed(0)}).`);
      }
      if ((cli.cross_border || 0) > 0 && !cli.ha_fwd) {
        parts.push(`Flussi cross-border importanti (${fmt.eurC(cli.cross_border)}) but <b>FX Forward not active</b>: opportunity chiara di hedging.`);
      }
      if (bench.oppStimata > 1000) {
        parts.push(`Opportunità estimated di <b>${fmt.eurC(bench.oppStimata)}</b> di FX revenues if allineato alla median peer.`);
      }
      return parts.join(" ");
    },

    renderSuggestions(sugg) {
      const prio = p => ({
        "High": "prio-high", "Average": "prio-average", "Low": "prio-low",
      }[p] || "prio-low");
      const html = sugg.map((s, i) => `
        <div class="opp-card cursor-pointer relative" data-sugg-idx="${i}">
          <span class="info-icon info-icon-sm absolute" style="top:10px; right:10px;">i</span>
          <div class="flex items-start justify-between mb-2 pr-7">
            <div class="flex items-center gap-2 flex-wrap">
              <div class="w-7 h-7 rounded-full bg-intesa-50 text-intesa-700 flex items-center justify-center font-bold text-[12px]">${i + 1}</div>
              <span class="badge ${prio(s.priorita)}">Priorità ${s.priorita}</span>
              <span class="badge badge-grey">Effort ${s.effort}</span>
            </div>
            <div class="text-right ml-auto">
              <div class="text-[10px] uppercase tracking-wider text-ink-400">Impact RORAC</div>
              <div class="font-bold text-intesa-700 text-[13px]">${s.impattoRorac}</div>
            </div>
          </div>
          <div class="opp-title mb-1">${s.title}</div>
          <div class="text-[12px] text-ink-500 mb-2">${s.razionale}</div>
          <div class="grid grid-cols-1 gap-1.5 text-[12px]">
            <div><b class="text-ink-700">Product:</b> ${s.product}</div>
            <div><b class="text-ink-700">Evidence:</b> ${s.evidence}</div>
            <div><b class="text-ink-700">Peer:</b> ${s.peer}</div>
            <div class="pt-2 mt-1 border-t border-ink-100"><b class="text-intesa-700">→ Prossima action:</b> ${s.prossimaAzione}</div>
          </div>
        </div>`).join("");
      const grid = document.getElementById("grid-suggestions");
      grid.innerHTML = html || `<div class="text-ink-400 col-span-2 text-center py-4">Nessun insight applicabile al client.</div>`;
      // Click handler: apre InfoModal con dettaglio del singolo insight
      grid.querySelectorAll("[data-sugg-idx]").forEach(card => {
        card.addEventListener("click", () => {
          const idx = +card.dataset.suggIdx;
          const s = sugg[idx];
          if (!s) return;
          const def = (window.INFO_DEF?.suggestion?.suggestionDetail || (() => null))(s);
          if (def) {
            InfoModal.open(`suggestion:#${idx}`, { ...def, _type: "suggestion" });
          }
        });
      });
    },

    renderChat(msgs) {
      const c = document.getElementById("chat-messages");
      c.innerHTML = "";
      msgs.forEach(m => tab3.appendMsg(m.role, m.text));
    },
    appendMsg(role, text, opts) {
      const c = document.getElementById("chat-messages");
      const d = document.createElement("div");
      d.className = `chat-bubble ${role === "user" ? "chat-user" : "chat-bot"} fade-in`;
      if (opts && opts.html) {
        d.innerHTML = text; // testo già renderizzato (es. answers strutturate)
      } else {
        d.innerHTML = tab3._mdToHtml(text);
      }
      c.appendChild(d);
      c.scrollTop = c.scrollHeight;
      return d;
    },

    /** Mini-markdown safe: escape + **bold** + linee + bullet. */
    _mdToHtml(text) {
      let s = String(text || "")
        .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
        .replace(/\*\*(.+?)\*\*/g, "<b>$1</b>")
        .replace(/__(.+?)__/g, "<b>$1</b>")
        .replace(/`([^`]+)`/g, '<code class="bg-ink-50 px-1 rounded">$1</code>');
      // Trasforma righe `- ` o `• ` in <ul>
      const lines = s.split("\n");
      const out = []; let inUl = false;
      for (const ln of lines) {
        const isBullet = /^\s*(?:[-•])\s+/.test(ln);
        if (isBullet) {
          if (!inUl) { out.push("<ul>"); inUl = true; }
          out.push(`<li>${ln.replace(/^\s*[-•]\s+/, "")}</li>`);
        } else {
          if (inUl) { out.push("</ul>"); inUl = false; }
          out.push(ln);
        }
      }
      if (inUl) out.push("</ul>");
      return out.join("<br/>").replace(/<br\/>\s*<ul>/g, "<ul>").replace(/<\/ul>\s*<br\/>/g, "</ul>");
    },

    showTyping() {
      const c = document.getElementById("chat-messages");
      const d = document.createElement("div");
      d.className = "chat-bubble chat-bot fade-in";
      d.id = "chat-typing-indicator";
      d.innerHTML = `<span class="typing-dots"><span></span><span></span><span></span></span>`;
      c.appendChild(d);
      c.scrollTop = c.scrollHeight;
    },
    hideTyping() {
      const el = document.getElementById("chat-typing-indicator");
      if (el) el.remove();
    },

    resetChat() {
      if (!tab3.currentClient) return;
      tab3.chatHistory = [];
      tab3.chatState = tab3._defaultChatState();
      tab3.stratVersion = 1;
      document.getElementById("strategy-updated").classList.add("hidden");
      tab3.renderContextTags();
      tab3.renderChat([{ role: "bot", text: tab3._welcomeMessage(tab3.currentClient, tab3.currentSuggestions, tab3.currentBench) }]);
    },

    /** Renderizza i tag di contesto correnti sotto la strategy post-chat. */
    renderContextTags() {
      const box = document.getElementById("strat-context-tags");
      if (!box) return;
      const st = tab3.chatState || tab3._defaultChatState();
      const tags = [];
      if (st.tone && st.tone !== "default") {
        const map = { conservative: "Tono: conservative", aggressive: "Tono: aggressive", quickwin: "Tono: quick win", rorac: "Focus: RORAC" };
        tags.push(map[st.tone] || st.tone);
      }
      if (st.focusProducts.length) tags.push(`Focus products: ${st.focusProducts.join(", ").toUpperCase()}`);
      if (st.excludeComplex) tags.push("Esclusi: strutturati / opzioni");
      if (!tags.length) { box.innerHTML = ""; return; }
      box.innerHTML = `<div class="text-[10px] uppercase tracking-wider opacity-70 mb-1">Contesto chat active</div>` +
        tags.map(t => `<span class="badge bg-white/20 text-white" style="margin-right:4px">${t}</span>`).join("");
    },

    /** Aggiorna lo been conversazionale in base al messaggio of the utente. */
    _updateChatStateFromMessage(msg) {
      const st = tab3.chatState;
      const lc = msg.toLowerCase();
      // Tono
      if (/(conservativ|prudent|sicur|low risk)/i.test(lc)) st.tone = "conservative";
      else if (/(aggressiv|spinta|massim|full cross)/i.test(lc)) st.tone = "aggressive";
      else if (/(quick.?win|veloce|rapid|subito)/i.test(lc)) st.tone = "quickwin";
      else if (/(rorac|margin|reddit)/i.test(lc)) st.tone = "rorac";
      // Focus products
      const addP = p => { if (!st.focusProducts.includes(p)) st.focusProducts.push(p); };
      const removeP = p => { st.focusProducts = st.focusProducts.filter(x => x !== p); };
      if (/forward|fwd/i.test(lc) && !/(less|no\s+forward|niente forward)/i.test(lc)) addP("forward");
      if (/\bspot\b/i.test(lc) && !/no\s+spot|niente spot/i.test(lc)) addP("spot");
      if (/swap|fxs/i.test(lc)) addP("swap");
      if (/(opzioni|opzion|tarf|collar)/i.test(lc) && !/(no opzioni|niente opzioni|esclud.*opzioni|less.*opzion)/i.test(lc)) addP("options");
      if (/(no opzioni|niente opzioni|esclud.*opzioni|less.*opzion|no.*strutturat|niente.*strutturat|not wants prodott.*compless|senza.*compless)/i.test(lc)) {
        st.excludeComplex = true;
        removeP("options");
      }
      if (/(più\s+orientata.*forward|più\s+forward|focus.*forward|only forward)/i.test(lc)) {
        st.focusProducts = ["forward"];
      }
      if (/(only spot|focus.*spot)/i.test(lc)) st.focusProducts = ["spot"];
      if (/(only swap|focus.*swap)/i.test(lc)) st.focusProducts = ["swap"];
      // Output requests
      if (/(email|email|e-email)/i.test(lc) && !st.outputRequests.includes("email")) st.outputRequests.push("email");
      if (/(script.*call|script.*chiamat|telefonat)/i.test(lc) && !st.outputRequests.includes("script")) st.outputRequests.push("script");
      if (/(meeting|prepar.*incontr)/i.test(lc) && !st.outputRequests.includes("meeting")) st.outputRequests.push("meeting");
      st.lastQuestion = msg;
    },

    /**
     * Filter/riordina i insights in base allo been conversazionale.
     */
    _filterSuggestionsByState(suggList) {
      const st = tab3.chatState;
      let out = suggList.slice();
      if (st.excludeComplex) {
        out = out.filter(s => !/opzioni|tarf|collar|strutturat/i.test(s.product + " " + (s.title || "")));
      }
      if (st.focusProducts.length) {
        const productRx = {
          forward: /forward|fwd/i, spot: /spot/i, swap: /swap|fxs/i, options: /opzion|tarf|collar/i,
        };
        const boosted = [];
        const others = [];
        out.forEach(s => {
          const matches = st.focusProducts.some(p => productRx[p] && productRx[p].test(s.product + " " + s.title));
          if (matches) boosted.push(s); else others.push(s);
        });
        out = boosted.concat(others);
      }
      if (st.tone === "conservative") {
        // privilegia hedging, cash, reporting; deprioritizza spinta cross-sell
        out.sort((a, b) => {
          const score = s => (/forward|hedging|cash management|reporting|advisory|cover/i.test(s.product + s.title) ? -1 : 0) - (s.priorita === "High" ? 0.5 : 0);
          return score(a) - score(b);
        });
      } else if (st.tone === "aggressive") {
        // ordina for impact RORAC estimated decrescente
        out.sort((a, b) => {
          const score = s => -parseFloat((s.impattoRorac || "0").replace(/[^0-9.,-]/g, "").replace(",", "."));
          return score(a) - score(b);
        });
      } else if (st.tone === "quickwin") {
        out.sort((a, b) => {
          const score = s => (s.effort === "Low" ? -2 : (s.effort === "Average" ? 0 : 1)) + (s.priorita === "High" ? -1 : 0);
          return score(a) - score(b);
        });
      } else if (st.tone === "rorac") {
        out.sort((a, b) => {
          const score = s => -parseFloat((s.impattoRorac || "0").replace(/[^0-9.,-]/g, "").replace(",", ".")) + (s.effort === "High" ? 0.4 : 0);
          return score(a) - score(b);
        });
      }
      return out;
    },

    /** Costruisce la strategy aggiornata in base allo been conversazionale. */
    _buildStrategyFromState(cli, sugg, bench) {
      const st = tab3.chatState;
      const filtered = tab3._filterSuggestionsByState(sugg);
      let title;
      let limit = 4;
      let note = "";
      switch (st.tone) {
        case "conservative":
          title = `Strategy conservative · ${cli.id_cliente?.slice(0, 12) || "Client"}`;
          note = "Filter: hedging, cash management, reporting. Esclude strutturati e leveraged.";
          break;
        case "aggressive":
          title = `Strategy aggressive · ${cli.id_cliente?.slice(0, 12) || "Client"}`;
          limit = Math.min(6, filtered.length);
          note = "Cross-sell completo. Massimizza impact RORAC e share-of-wallet.";
          break;
        case "quickwin":
          title = `Quick win · ${cli.id_cliente?.slice(0, 12) || "Client"}`;
          limit = 3;
          note = "Only actions effort low / priority high, deliverable in 30 days.";
          break;
        case "rorac":
          title = `Focus RORAC · ${cli.id_cliente?.slice(0, 12) || "Client"}`;
          note = "Optimisation del ritorno for unità di capitale assorbito.";
          break;
        default:
          title = `Piano commerciale aggiornato · ${cli.id_cliente?.slice(0, 12) || "Client"}`;
          note = "Strategy ricalibrata in base alla conversazione corrente.";
      }
      if (st.focusProducts.length) {
        title += ` · focus ${st.focusProducts.map(p => p.toUpperCase()).join("/")}`;
      }
      const top = filtered.slice(0, limit);
      const steps = top.map(s => `${s.title} — ${s.prossimaAzione || s.product}`);
      // Aggiungi step di output if richiesti
      if (st.outputRequests.includes("email")) {
        steps.push("Send la email commerciale al CFO (vedi draft in chat).");
      }
      if (st.outputRequests.includes("script")) {
        steps.push("Eseguire la call commerciale con lo script prepared.");
      }
      if (st.outputRequests.includes("meeting")) {
        steps.push("Calendarizzare meeting con il CFO con materiale di pitch.");
      }
      if (!steps.length) {
        steps.push("Discovery call for qualificare i bisogni FX e affinare il pitch.");
      }
      return { title, steps, note };
    },

    /** Disegna la card strategy aggiornata. */
    _applyUpdatedStrategy(updated) {
      tab3.stratVersion += 1;
      document.getElementById("strat-version").textContent = `v${tab3.stratVersion}`;
      document.getElementById("strat-updated-title").textContent = updated.title;
      document.getElementById("strat-updated-list").innerHTML = updated.steps.map(s => `<li>${s}</li>`).join("");
      document.getElementById("strat-updated-note").textContent = updated.note || "";
      document.getElementById("strategy-updated").classList.remove("hidden");
      tab3.currentStrategy = updated;
      tab3.renderContextTags();
    },

    sendChat() {
      const input = document.getElementById("chat-input");
      const q = input.value.trim();
      if (!q || !tab3.currentClient) return;
      input.value = "";
      tab3.appendMsg("user", q);
      tab3.chatHistory.push({ role: "user", text: q });

      tab3.showTyping();
      // Latenza realistica (350-750ms)
      const delay = 350 + Math.random() * 400;
      setTimeout(() => {
        tab3.hideTyping();
        const ctx = {
          mode: "client",
          client: tab3.currentClient,
          suggestions: tab3.currentSuggestions || [],
          bench: tab3.currentBench,
          cashFlow: window.LAST_CASH_ANALYSIS,
        };
        let reply;
        try {
          reply = Agent.respond(q, ctx, tab3.chatState, tab3.chatHistory);
        } catch (e) {
          console.error("Agent error:", e);
          reply = { html: `<i>Mi è sfuggito qualcosa in the elaborare la answer. Riprovami la question in modo diverso o controlla la console.</i>` };
        }
        tab3.appendMsg("bot", reply.html, { html: true });
        tab3.chatHistory.push({ role: "bot", text: "[agent]" });

        // Aggiorna la strategy post-chat
        const updated = tab3._buildStrategyFromState(tab3.currentClient, tab3.currentSuggestions, tab3.currentBench);
        tab3._applyUpdatedStrategy(updated);
      }, delay);
    },

    /** @deprecated Sostituita da window.Agent.respond — mantenuta only come archivio rule-based. */
    _generateChatReply_legacy(q) {
      const cli = tab3.currentClient;
      const sugg = tab3.currentSuggestions;
      const filtered = tab3._filterSuggestionsByState(sugg);
      const bench = tab3.currentBench;
      const cf = window.LAST_CASH_ANALYSIS;
      const st = tab3.chatState;
      const lc = q.toLowerCase();

      const cliName = cli.id_cliente || "Client";
      const ind = cli.industry || "—";
      const missing = (label) => `<span class="missing-data-pill">given not disponibile</span><span class="text-ink-400 text-[11px]"> ${escapeHtml(label)}</span>`;

      function escapeHtml(s) {
        return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      }
      function block(label, body) {
        return `<div class="chat-reply-block"><strong class="chat-label">${escapeHtml(label)}</strong><br/>${body}</div>`;
      }
      function structured({ sintesi, evidence, impact, risk, prossima, missingFields }) {
        const parts = [];
        if (sintesi) parts.push(block("Sintesi", sintesi));
        if (evidence) parts.push(block("Evidence data", evidence));
        if (impact) parts.push(block("Impact on RORAC", impact));
        if (risk) parts.push(block("Risk / attenzione", risk));
        if (prossima) parts.push(block("Prossima action", prossima));
        if (missingFields && missingFields.length) {
          parts.push(block("Dati missing dichiarati",
            missingFields.map(f => `${missing(f)}`).join(" · ")));
        }
        return { html: parts.join("") };
      }
      function bullets(arr) { return "<ul>" + arr.map(x => `<li>${x}</li>`).join("") + "</ul>"; }

      // ============================
      // INTENT: product da propose
      // ============================
      if (/(quale prodott|prodott.*propor|propor.*for primo|prodott.*adatto|cosa propon)/i.test(lc)) {
        const first = filtered[0];
        if (!first) {
          return structured({
            sintesi: `Not ho identificato products ad high priority for <b>${cliName}</b> given il contesto attuale.`,
            prossima: "Schedulare un meeting di discovery for qualificare i bisogni FX/GTB.",
            missingFields: ["dettaglio volumes forward storici", "tariffe pricing esistenti"],
          });
        }
        return structured({
          sintesi: `For <b>${cliName}</b> il product da propose for primo è <b>${escapeHtml(first.title)}</b> (product bancario: ${escapeHtml(first.product)}).`,
          evidence: escapeHtml(first.evidence) + "<br/>" + escapeHtml(first.peer),
          impact: `Impact estimated: <b>${escapeHtml(first.impattoRorac)}</b>.`,
          risk: `Effort commerciale: ${escapeHtml(first.effort)}. Priorità: ${escapeHtml(first.priorita)}.`,
          prossima: escapeHtml(first.prossimaAzione),
        });
      }

      // ============================
      // INTENT: meeting CFO
      // ============================
      if (/(meeting.*cfo|prepar.*meeting|incontro.*cfo|prepar.*riunion)/i.test(lc)) {
        const top3 = filtered.slice(0, 3);
        const checklist = bullets([
          `<b>Apertura</b> (3 min): posizionamento di ${escapeHtml(cliName)} nel sector ${escapeHtml(ind)}.`,
          `<b>Hook data</b> (5 min): Turnover ${fmt.eurC(cli.turnover)}, cross-border ${fmt.eurC(cli.cross_border)}, ${cli.num_prodotti_fx || 0}/4 products FX active vs median peer ${bench.peerStat.products.med.toFixed(1)}.`,
          `<b>Proposal</b> (10 min): ` + top3.map((s, i) => `(${i + 1}) ${escapeHtml(s.title)}`).join(" · "),
          `<b>Closing</b> (5 min): opportunity estimated <b>${fmt.eurC(bench.oppStimata)}</b>/anno if allineato a median peer.`,
          `<b>Next step</b>: condividere 1-pager + scheduling kick-off entro 2 weeks.`,
        ]);
        const missingFields = [];
        if (cli.rorac_stimato == null) missingFields.push("RORAC ufficiale (usato proxy)");
        if (bench.n < 10) missingFields.push("peer group ristretto (< 10 elementi)");
        return structured({
          sintesi: `Checklist meeting con CFO di <b>${escapeHtml(cliName)}</b>:`,
          evidence: checklist,
          impact: `Combinazione top 3 actions: impact cumulato estimated <b>${tab3._sumRorac(top3)}</b> p.p. RORAC.`,
          prossima: "Mandare in anticipo al CFO un 1-pager con queste 3 actions e relative metriche.",
          missingFields,
        });
      }

      // ============================
      // INTENT: email (chain-aware con tone)
      // ============================
      if (/(email|email|e-email|scriv.*email)/i.test(lc)) {
        const first = filtered[0];
        const toneOpener = {
          conservative: "in an ottica di gestione conservative del risk FX",
          aggressive:   "con un piano di sviluppo articolato e ambizioso",
          quickwin:     "con focus on actions rapide a low effort",
          rorac:        "con focus on the optimisation del ritorno for capitale assorbito",
        }[st.tone] || "in linea con il vostro profilo operativo";

        const fwdOnly = st.focusProducts.length === 1 && st.focusProducts[0] === "forward";
        const productSentence = fwdOnly
          ? "una strategy di coverage FX basata on FX Forward, evitando strutturati complessi."
          : first ? `<b>${escapeHtml(first.title)}</b>: ${escapeHtml(first.razionale || "")}` : "una review completa della relazione FX.";

        const body = `<div class="bg-ink-50 border border-ink-100 rounded-lg p-3 mt-1 font-mono text-[12px]" style="white-space:pre-wrap; line-height:1.5">` +
          `<b>Oggetto:</b> Proposal partnership FX – ${escapeHtml(ind)}\n\n` +
          `Gentile [Name CFO],\n\n` +
          `from the analisi of flussi della Vostra company, condotta dal nostro team CIB, emergono some evidence rilevanti che vorremmo condividere ${escapeHtml(toneOpener)}:\n\n` +
          (cli.cross_border > 0 ? `• flussi cross-border 2025 di ${fmt.eurC(cli.cross_border)}\n` : "") +
          (cli.num_prodotti_fx < (bench.peerStat.products.med || 2) ? `• penetration FX limitata (${cli.num_prodotti_fx}/4 products vs median peer ${bench.peerStat.products.med.toFixed(1)})\n` : "") +
          (bench.oppStimata > 1000 ? `• opportunity estimated di ${fmt.eurC(bench.oppStimata)}/anno if allineati alla median peer del sector\n` : "") +
          (cf ? `• analisi del Vostro statement conto evidenzia ${cf.rows.filter(x => x.category === "Estero / Cross-Border").length} transactions cross-border ricorrenti\n` : "") +
          `\nProponiamo ${fwdOnly ? "" : "in particolare "}${productSentence}\n\n` +
          `Saremmo lieti di approfondire in un incontro dedicato di 30 minuti con Lei e il Vostro team Treasury.\n\n` +
          `Cordiali saluti,\n[Name RM]\nCorporate & Investment Banking</div>`;

        return structured({
          sintesi: `Draft email for <b>${escapeHtml(cliName)}</b> ${st.tone !== "default" ? `(tono: <b>${st.tone}</b>)` : ""}${fwdOnly ? " · focus FX Forward" : ""}:`,
          evidence: body,
          prossima: "Personalizzare con il name del CFO, allegare il 1-pager, inviare entro 48h.",
        });
      }

      // ============================
      // INTENT: script di call
      // ============================
      if (/(script|telefonat|chiamat.*comm|telefonata)/i.test(lc)) {
        const first = filtered[0];
        const cb = cli.cross_border || 0;
        const covPct = cli.copertura_crossborder != null ? fmt.pct(cli.copertura_crossborder) : "n/d";
        const peerCov = fmt.pct(bench.peerStat.cov.med);
        const script = bullets([
          `<b>Apertura</b> (15s): "Good morning, are [Name] del CIB di [Bank]. La chiamo perché abbiamo analysed i Vostri flussi e c'è an evidence che I wanted discutere."`,
          `<b>Hook given</b> (30s): "Avete movimentato <b>${fmt.eurC(cb)}</b> in cross-border but la coverage FX è only <b>${covPct}</b> — i peer del sector ${escapeHtml(ind)} are mediamente al <b>${peerCov}</b>."`,
          `<b>Proposal</b> (60s): "Volevo proporvi <b>${escapeHtml(first?.product || "una review FX")}</b>. ${escapeHtml(first?.razionale || "")} Impact potential: <b>${escapeHtml(first?.impattoRorac || "TBD")}</b> di RORAC, con effort ${escapeHtml(first?.effort || "limitato")}."`,
          `<b>Obiezione tipo</b>: "Quanto ci costa?" → Spiegare che si tratta di execution on flussi esistenti, niente capitale assorbito straordinario.`,
          `<b>Close</b> (15s): "Le mando an analisi di 1 pagina e fissiamo 30 min con il Vostro CFO la prossima week?"`,
        ]);
        return structured({
          sintesi: `Script di call (~3 min) for <b>${escapeHtml(cliName)}</b>:`,
          evidence: script,
          prossima: "Esercitare lo script con un collega prima della call; prepare 1-pager da mandare entro 1h dopo.",
          missingFields: cli.copertura_crossborder == null ? ["coverage FX attuale del client"] : [],
        });
      }

      // ============================
      // INTENT: quick win
      // ============================
      if (/(quick.?win|prioritar|veloce|rapid|subito)/i.test(lc)) {
        const qw = filtered.filter(s => s.effort === "Low" || s.priorita === "High").slice(0, 3);
        if (!qw.length) {
          return structured({
            sintesi: `For <b>${escapeHtml(cliName)}</b> not are presenti actions a low effort/high priority identificate.`,
            prossima: "Approfondimento data o discovery call for identificare leve rapide.",
          });
        }
        const list = bullets(qw.map((s, i) =>
          `<b>(${i + 1}) ${escapeHtml(s.title)}</b> — ${escapeHtml(s.prossimaAzione)}<br/><span class="text-ink-400 text-[11px]">Impact: ${escapeHtml(s.impattoRorac)} · Effort: ${escapeHtml(s.effort)} · Priorità: ${escapeHtml(s.priorita)}</span>`
        ));
        return structured({
          sintesi: `Top quick win for <b>${escapeHtml(cliName)}</b>:`,
          evidence: list,
          impact: `Combinazione: impact estimated <b>${tab3._sumRorac(qw)}</b> p.p. RORAC, time-to-execute < 60 days.`,
          prossima: "Iniziare from the action (1): può partire entro 2 weeks.",
        });
      }

      // ============================
      // INTENT: conservative
      // ============================
      if (/(conservativ|prudent|sicur|low risk|no.*compless)/i.test(lc)) {
        return structured({
          sintesi: `Strategy ricalibrata in tono <b>conservative</b> for ${escapeHtml(cliName)}.`,
          evidence: bullets([
            "Privilegiati: FX Forward on flussi noti, cash management structured, reporting integrato, execution advisory.",
            "Esclusi: products strutturati, opzioni leveraged, posizioni speculative.",
          ]),
          impact: "Impact RORAC più contenuto but profilo di risk low. Pannello 'Strategy aggiornata' riflette il filter.",
          prossima: "Validare l'approccio con il client in apertura di meeting — è coerente con un profilo CFO conservative.",
        });
      }

      // ============================
      // INTENT: aggressive
      // ============================
      if (/(aggressiv|spinta|massim|full cross)/i.test(lc)) {
        return structured({
          sintesi: `Strategy in tono <b>aggressive</b> for ${escapeHtml(cliName)}: cross-sell completo on ${filtered.length} insights identificati.`,
          impact: `Impact cumulato estimated: <b>${tab3._sumRorac(filtered.slice(0, 6))}</b> p.p. RORAC on prossimi 12 months.`,
          risk: "Effort commerciale elevato. Necessaria coverage senior + team product dedicato. Monitorare la profondità della relazione for not saturare il client.",
          prossima: "Costruire un piano 90/180/360 days con milestones chiare e ownership condivisa.",
        });
      }

      // ============================
      // INTENT: focus product specifico
      // ============================
      if (/forward|fwd/i.test(lc) && (st.focusProducts.includes("forward") || /focus|only|orient.*forward|più.*forward/i.test(lc))) {
        const cb = cli.cross_border || 0;
        return structured({
          sintesi: `Strategy <b>focus FX Forward</b> for ${escapeHtml(cliName)}.`,
          evidence: bullets([
            `Cross-border 2025: ${fmt.eurC(cb)}${cb > 0 ? " (base di exposure)" : " — base exposure limitata"}.`,
            `FX Forward ${cli.ha_fwd ? "già active" : "<b>not still active</b>"}: ${cli.ha_fwd ? "ampliare a più currencies / aumentare quota coperta" : "opportunity greenfield."}`,
            `Coperture peer del sector mediamente al ${fmt.pct(bench.peerStat.cov.med)}, qui ${cli.copertura_crossborder != null ? fmt.pct(cli.copertura_crossborder) : "n/d"}.`,
          ]),
          impact: "Coperture forward semplici aumentano i FX revenues senza assorbire very capitale (RORAC-friendly).",
          risk: "Importante mappare con il client l'orizzonte temporale (3/6/12M) prima di chiudere la prima coverage.",
          prossima: "Proporre una coverage rolling pilota on uno specifico flusso USD/EUR ricorrente.",
          missingFields: cli.copertura_crossborder == null ? ["dettaglio coverage attuale for currency"] : [],
        });
      }

      // ============================
      // INTENT: rorac improvement
      // ============================
      if (/rorac|margin|reddit/i.test(lc)) {
        return structured({
          sintesi: `For migliorare il RORAC di <b>${escapeHtml(cliName)}</b> mantenendo il risk controllato, tre leve main:`,
          evidence: bullets([
            "<b>Coperture FX strutturate</b> (Forward/Swap) — aumentano revenues senza assorbire very capitale.",
            "<b>Pricing tiering</b> on SPOT esistente — repricing selettivo senza new products.",
            "<b>Cash management efficiente</b> — reduces assorbimento di linea on scoperti tecnici.",
          ]),
          impact: `Impact cumulato: <b>${tab3._sumRorac(filtered.filter(s => /forward|cash|pricing|advisory/i.test(s.product)).slice(0, 3))}</b> p.p. RORAC.`,
          risk: "Il repricing goes done selettivamente: client strategico, occhio a not rompere la relazione.",
          prossima: "Pricing review trimestrale con Trader/Sales + 1 coverage forward pilota nei prossimi 30 days.",
          missingFields: cli.rorac_stimato == null ? ["RORAC ufficiale (usato proxy basato on revenues/capitale assorbito estimated)"] : [],
        });
      }

      // ============================
      // INTENT: peer info
      // ============================
      if (/(peer|stesso sector|chi stai confront|quali peer|confront)/i.test(lc)) {
        return structured({
          sintesi: `Peer group usato for il comparison di <b>${escapeHtml(cliName)}</b>:`,
          evidence: bullets([
            `Sector: <b>${escapeHtml(cli.industry || "—")}</b>`,
            `Band turnover: <b>${escapeHtml(cli.fascia_pon || "—")}</b>`,
            `Numerosità peer comparabili: <b>${bench.n}</b>`,
            `${bench.n < 10 ? "Peer < 10: ho rilassato il filter al only sector (band di turnover ignorata) for avere significatività statistica." : "Peer ≥ 10: filter sector + band di turnover applicato."}`,
            `Median peer · FX Revenues: <b>${fmt.eurC(bench.peerStat.revenues.med)}</b>`,
            `Median peer · N° products FX: <b>${bench.peerStat.products.med.toFixed(1)}</b>`,
            `Median peer · Coverage FX: <b>${fmt.pct(bench.peerStat.cov.med)}</b>`,
          ]),
        });
      }

      // ============================
      // INTENT: data missing
      // ============================
      if (/(data mancan|cosa missing|piu precis|data not.*disponi)/i.test(lc)) {
        const miss = [];
        if (cli.rorac_stimato == null) miss.push("RORAC ufficiale: usato proxy = FX Revenues / capitale assorbito estimated.");
        if (cli.copertura_crossborder == null) miss.push("Rapporto Coverage vs CrossBorder for questo client.");
        if (!cf) miss.push("Statement conto del client (Tab 2 not loaded).");
        if (bench.n < 10) miss.push(`Peer group ristretto (${bench.n} elementi).`);
        if (!cli.ricavi_fx && cli.attivo_fx) miss.push("Dettaglio FX revenues for channel (Voice/Inbiz/3rd-party).");
        if (!miss.length) miss.push("All i data main are presenti for il client.");
        return structured({
          sintesi: `Dati che missing o are surrogati for <b>${escapeHtml(cliName)}</b>:`,
          evidence: bullets(miss.map(m => escapeHtml(m))),
          prossima: !cf
            ? "Load l'statement conto nel Tab 2 for arricchire la diagnosi (anomalies + opportunity Cash Flow)."
            : "Procedere con i data attuali: sufficienti for costruire un pitch credibile.",
        });
      }

      // ============================
      // INTENT: perché underpenetrated
      // ============================
      if (/(perché.*sottopenetrat|perche.*sotto|perch.*not.*svilupp)/i.test(lc)) {
        const reasons = [];
        if ((cli.cross_border || 0) > 0 && !cli.ha_fwd) reasons.push(`Has cross-border ${fmt.eurC(cli.cross_border)} but <b>FX Forward not active</b> (trigger GAP-07).`);
        if (cli.copertura_crossborder != null && cli.copertura_crossborder < 20) reasons.push(`Coverage FX attuale ${fmt.pct(cli.copertura_crossborder)} (< 20%) vs median peer ${fmt.pct(bench.peerStat.cov.med)}.`);
        if ((cli.trigger_attivi || []).includes("GAP-04")) reasons.push("Trigger <b>GAP-04 (Coperto da Competitor)</b>: opera FX con banks concorrenti.");
        if ((cli.trg_totali || 0) >= 6) reasons.push(`Numerosi trigger commerciali active (${cli.trg_totali}): contesto fertile but not still monetizzato.`);
        if (!reasons.length) reasons.push("Client not particularly underpenetrated: vedi Tab 3 section B for il radar di comparison.");
        return structured({
          sintesi: `Perché <b>${escapeHtml(cliName)}</b> risulta underpenetrated:`,
          evidence: bullets(reasons),
          prossima: "Trasformare ciascuna evidence in proposal concreta — usare i insights della Section C come playbook.",
        });
      }

      // ============================
      // INTENT: action domani mattina
      // ============================
      if (/(domani|oggi|imm.*action|action concret|cosa faccio)/i.test(lc)) {
        const first = filtered[0];
        return structured({
          sintesi: `Action da do in prossime 24h for <b>${escapeHtml(cliName)}</b>:`,
          evidence: first ? `<b>${escapeHtml(first.title)}</b><br/>${escapeHtml(first.razionale)}` : "Discovery call con il client for qualificare bisogni FX.",
          prossima: first ? escapeHtml(first.prossimaAzione) : "Schedulare una call di 20 minuti questa week.",
          impact: first ? `Impact estimated: <b>${escapeHtml(first.impattoRorac)}</b>` : "TBD una volta qualificato il bisogno.",
        });
      }

      // ============================
      // INTENT: senza products complessi
      // ============================
      if (/(not.*compless|senza.*compless|niente.*strutturat|più.*sempl)/i.test(lc)) {
        const simple = filtered.filter(s => !/opzioni|tarf|collar|strutturat/i.test(s.product + s.title)).slice(0, 4);
        return structured({
          sintesi: `Strategy <b>senza products complessi</b> for ${escapeHtml(cliName)} (filter applicato):`,
          evidence: bullets(simple.map((s, i) => `<b>(${i+1}) ${escapeHtml(s.title)}</b> — product: ${escapeHtml(s.product)}`)),
          risk: "Restano fuori dal piano: opzioni strutturate, TARF, collar, derivati esotici.",
          prossima: simple[0] ? escapeHtml(simple[0].prossimaAzione) : "Discovery call for affinare il pitch on products vanilla.",
        });
      }

      // ============================
      // FALLBACK INTELLIGENTE
      // ============================
      const cliCount = window.CIB_DATA && window.CIB_DATA.clients ? window.CIB_DATA.clients.length : 0;
      return structured({
        sintesi: `Ho preso nota della richiesta: <i>"${escapeHtml(q)}"</i>.`,
        evidence: `For <b>${escapeHtml(cliName)}</b> are disponibili <b>${filtered.length}</b> insights (top priority: "${escapeHtml(filtered[0]?.title || "—")}"). Il portfolio gestito include ${cliCount} clients total.`,
        prossima: "Posso aiutarti con: <b>prioritizzazione</b> (Quale product FX I must propose for primo?), <b>tono</b> (rendi conservative / aggressive / quick win), <b>output</b> (email for CFO / script di call), <b>focus product</b> (più forward / less opzioni), <b>analisi</b> (perché underpenetrated / quali peer / data missing).",
      });
    },

    /** Somma rapida degli impatti RORAC dichiarati in stringhe tipo "+1.0 – +1.8 p.p." */
    _sumRorac(arr) {
      let sumLo = 0, sumHi = 0;
      arr.forEach(s => {
        const m = String(s.impattoRorac || "").match(/([+\-]?\d+[.,]?\d*).*?([+\-]?\d+[.,]?\d*)/);
        if (m) {
          sumLo += parseFloat(m[1].replace(",", ".")) || 0;
          sumHi += parseFloat(m[2].replace(",", ".")) || 0;
        }
      });
      if (sumLo === 0 && sumHi === 0) return "+0.0 – +0.0";
      const sign = v => (v >= 0 ? "+" : "") + v.toFixed(1).replace(".", ",");
      return `${sign(sumLo)} – ${sign(sumHi)}`;
    },
  };

  // espongo tab3 for uso da tab1 (deep link)
  window.tab3 = tab3;

  // ===================================================================
  // ====================== TAB 4 · PORTAFOGLIO & AGENT =================
  // ===================================================================
  const tab4 = {
    currentRm: null,
    currentClients: [],
    currentBench: null,
    currentClusters: null,
    currentSuggestions: [],
    currentTopClients: [],
    chatHistory: [],
    chatState: Agent.defaultState(),
    stratVersion: 1,
    initialStrategy: null,

    init() {
      const data = core.loadClientData();
      const rms = Array.from(new Set(data.clients.map(c => c.rm).filter(Boolean))).sort();
      attachAutocomplete(
        document.getElementById("rm4-search"),
        document.getElementById("rm4-ac"),
        rms,
        v => tab4.load(v)
      );
      document.getElementById("rm4-load-btn").addEventListener("click", () => {
        const v = document.getElementById("rm4-search").value.trim();
        if (v) tab4.load(v);
      });
      document.getElementById("rm4-random-btn").addEventListener("click", () => {
        // Only RM con portfolio FX VALORIZZATO:
        //   - almeno 10 clients total (significatività statistica)
        //   - almeno 3 clients active FX (sennò not c'è nulla da analizzare)
        //   - FX revenues total > 0 (portfolio not spento)
        //   - almeno il 5% del portfolio active (not puramente dormiente)
        let stats = core.computeAllRmStats().filter(x =>
          x.n >= 10 &&
          x.nAttivi >= 3 &&
          x.ricavoTotFX > 0 &&
          x.attivipct >= 5
        );
        // Fallback progressivi
        if (stats.length === 0) {
          stats = core.computeAllRmStats().filter(x => x.nAttivi >= 1 && x.ricavoTotFX > 0);
        }
        if (stats.length === 0) {
          stats = core.computeAllRmStats().filter(x => x.n >= 5);
        }
        const pick = stats[Math.floor(Math.random() * stats.length)];
        if (!pick) return;
        document.getElementById("rm4-search").value = pick.rm;
        tab4.load(pick.rm);
      });

      // Chat
      document.getElementById("p-chat-send").addEventListener("click", () => tab4.sendChat());
      document.getElementById("p-chat-input").addEventListener("keydown", e => {
        if (e.key === "Enter") { e.preventDefault(); tab4.sendChat(); }
      });
      document.querySelectorAll("#p-chat-suggestions [data-q]").forEach(b => {
        b.addEventListener("click", () => {
          document.getElementById("p-chat-input").value = b.dataset.q;
          tab4.sendChat();
        });
      });
      const resetBtn = document.getElementById("p-chat-reset");
      if (resetBtn) resetBtn.addEventListener("click", () => tab4.resetChat());
    },

    load(rmName) {
      const data = core.loadClientData();
      const lc = (rmName || "").trim().toLowerCase();
      const clients = data.clients.filter(c => (c.rm || "").toLowerCase() === lc);
      if (clients.length === 0) { alert(`RM "${rmName}" not trovato o senza clients.`); return; }
      // Uso il name canonico (case of data) for coerenza con benchmark cross-RM
      const canonRm = clients[0].rm;
      tab4.currentRm = canonRm;
      tab4.currentClients = clients;
      tab4.chatHistory = [];
      tab4.chatState = Agent.defaultState();
      tab4.stratVersion = 1;
      document.getElementById("t4-placeholder").classList.add("hidden");
      document.getElementById("t4-content").classList.remove("hidden");
      document.getElementById("p-strategy-updated").classList.add("hidden");

      // Compute analytics
      const k = core.calculatePortfolioKPIs(clients);
      const bench = core.benchmarkRm(canonRm);
      const cluObj = core.classifyClientsForPortfolio(clients);
      const sugg = core.generatePortfolioSuggestions(canonRm, clients, bench);
      const top = core.topPriorityClients(clients, 12);
      tab4.currentBench = bench;
      tab4.currentClusters = cluObj.clusters;
      tab4.currentSuggestions = sugg;
      tab4.currentTopClients = top;

      const el = id => document.getElementById(id);

      // KPI Section A
      el("p-rm").textContent = canonRm;
      el("p-grm").textContent = `GRM ${clients[0]?.grm || "—"}`;
      el("p-nclients").textContent = fmt.num(clients.length);
      el("p-nclients-sub").textContent = `${k.attiviFX} active FX · ${k.sottoFX} sotto`;
      el("p-pontot").textContent = fmt.eurC(k.ponTotal);
      el("p-ponmed").textContent = fmt.eurC(k.ponMedio);
      el("p-ponmediano").textContent = fmt.eurC(k.ponMediano);
      el("p-conctop5").textContent = fmt.pct(k.top5pctRev);
      el("p-conctop5-sub").textContent = `% FX Revenues on top 5 · Top 10: ${fmt.pct(k.top10pctRev)}`;

      el("p-ricfx").textContent = fmt.eurC(k.ricavoTotFX);
      el("p-ricfx-sub").textContent = `${k.attiviFX} active`;
      el("p-ricfxcli").textContent = fmt.eurC(clients.length > 0 ? k.ricavoTotFX / clients.length : 0);
      el("p-rorac").textContent = isFinite(k.roracMedio) && k.roracMedio > 0 ? fmt.pct(k.roracMedio) : "n/a";
      el("p-attivipct").textContent = fmt.pct(k.attiviFXPct);
      el("p-attivi-abs").textContent = `${k.attiviFX} clients`;
      const sottoPct = clients.length > 0 ? (k.sottoFX / clients.length) * 100 : 0;
      el("p-sottopct").textContent = fmt.pct(sottoPct);
      el("p-sotto-abs").textContent = `${k.sottoFX} clients`;
      el("p-potalto").textContent = `${k.potAlto + k.potMedio}`;
      el("p-potalto-sub").textContent = `${k.potAlto} high + ${k.potMedio} average`;

      // Section B - benchmark
      if (bench) {
        const fmtRank = r => r ? `#${r.pos} <span class="text-ink-400 text-[12px]">on ${r.total}</span>` : "—";
        el("p-rank-ric").innerHTML = fmtRank(bench.rankings.ricavoTotFX);
        el("p-rank-pen").innerHTML = fmtRank(bench.rankings.attivipct);
        el("p-rank-rorac").innerHTML = fmtRank(bench.rankings.roracMed);
        el("p-opp").textContent = fmt.eurC(bench.oppPortafoglio);
        // 3 scenari di uplift (median / top quartile / best performer)
        if (el("p-opp-med"))  el("p-opp-med").textContent  = fmt.eurC(bench.oppMediana);
        if (el("p-opp-q75"))  el("p-opp-q75").textContent  = fmt.eurC(bench.oppTopQuart);
        if (el("p-opp-best")) el("p-opp-best").textContent = fmt.eurC(bench.oppBest);

        // Narrative
        const weak = bench.rows.filter(r => r.higherBetter ? r.gap < 0 : r.gap > 0)
          .sort((a, b) => Math.abs(b.gap / (b.mean || 1)) - Math.abs(a.gap / (a.mean || 1)));
        const narr = weak.length
          ? `Il RM ${escapeHtml(canonRm)} si posiziona sotto la average degli altri RM on <b>${weak.slice(0, 2).map(r => r.label).join(" e ")}</b>. Gap main: <b>${weak[0].label}</b> con scarto rilevante. Opportunità portfolio estimated: <b>${fmt.eurC(bench.oppTopQuart)}</b>/anno if allineato al <b>top quartile</b> RM (scenario median: ${fmt.eurC(bench.oppMediana)}; scenario best: ${fmt.eurC(bench.oppBest)}).`
          : `Il RM ${escapeHtml(canonRm)} si posiziona sopra average on all i KPI main — focus on retention e protezione del posizionamento.`;
        const outlierNote = bench.totalOutliersRemoved > 0
          ? ` <span class="badge bg-ink-50 border border-ink-100 text-ink-500 text-[10px]" title="Esclusi dal calculation di average, top quartile e best (metodo IQR 1.5×)">${bench.totalOutliersRemoved} outlier RM esclusi</span>`
          : "";
        el("p-bench-narrative").innerHTML = narr + outlierNote;

        // Table benchmark
        const tbody = el("p-tbl-bench").querySelector("tbody");
        tbody.innerHTML = bench.rows.map(r => {
          const fmtVal = v => {
            switch (r.fmt) {
              case "eur": return fmt.eurC(v);
              case "pct": return fmt.pct(v);
              case "permille": return `${(v * 1000).toFixed(2)}‰`;
              case "num": return fmt.num(v);
              default: return v.toFixed(1);
            }
          };
          const gapV = r.gap;
          const gapClass = (r.higherBetter ? gapV >= 0 : gapV <= 0) ? "text-intesa-600" : "text-red-600";
          const gapSign = gapV >= 0 ? "+" : "";
          const interp = (r.higherBetter ? gapV >= 0 : gapV <= 0) ? "sopra average" : "gap commerciale";
          return `<tr>
            <td><b>${escapeHtml(r.label)}</b></td>
            <td class="text-right num">${fmtVal(r.selfVal)}</td>
            <td class="text-right num text-ink-500">${fmtVal(r.mean)}</td>
            <td class="text-right num text-ink-500">${fmtVal(r.q75)}</td>
            <td class="text-right num text-ink-500">${fmtVal(r.best)}</td>
            <td class="text-right num ${gapClass}"><b>${gapSign}${fmtVal(Math.abs(gapV))}</b></td>
            <td class="text-[12px] ${gapClass}">${interp}</td>
          </tr>`;
        }).join("");
      }

      // Render charts
      tab4.renderBenchChart(bench);
      tab4.renderOppMap(clients, cluObj.assignments, cluObj.clusters);
      tab4.renderFunnel(clients);
      tab4.renderConcentration(clients);
      tab4.renderRankChart(canonRm);

      // Section C - cluster cards
      const clCards = el("p-cluster-cards");
      clCards.innerHTML = Object.entries(cluObj.clusters)
        .filter(([_, info]) => info.clients.length > 0)
        .map(([name, info]) => `
          <div class="border-l-4 rounded-lg p-3 bg-ink-50 hover:bg-white transition cursor-pointer" style="border-color:${info.color}" data-info-id="section:p_sectionClusters">
            <div class="flex items-center justify-between">
              <div class="font-bold text-[14px]" style="color:${info.color}">${info.icon} ${escapeHtml(name)}</div>
              <span class="badge bg-white border border-ink-100">${info.clients.length} clients</span>
            </div>
            <div class="text-[12px] text-ink-500 mt-1.5">${escapeHtml(info.action)}</div>
            <div class="text-[11px] text-ink-400 mt-1.5">Examples: ${info.clients.slice(0, 3).map(c => escapeHtml(c.id_cliente)).join(", ")}${info.clients.length > 3 ? "…" : ""}</div>
          </div>
        `).join("");

      // Top clients table
      const tblTopBody = el("p-tbl-top").querySelector("tbody");
      tblTopBody.innerHTML = top.map(c => `
        <tr>
          <td><b>${escapeHtml(c.id_cliente)}</b></td>
          <td class="text-[12px]">${escapeHtml(c.industry || "—")}</td>
          <td class="text-right num">${fmt.eurC(c.turnover)}</td>
          <td class="text-right num">${fmt.eurC(c.ricavi_fx)}</td>
          <td class="text-right num">${c.rorac_stimato != null ? fmt.pct(c.rorac_stimato) : "n/a"}</td>
          <td class="text-[12px]"><span class="badge" style="background:${cluObj.clusters[c._cluster]?.color || "#94a3b8"}20; color:${cluObj.clusters[c._cluster]?.color || "#94a3b8"}; border:1px solid ${cluObj.clusters[c._cluster]?.color || "#94a3b8"}40">${escapeHtml(c._cluster)}</span></td>
          <td class="text-[12px]">${escapeHtml(c.ha_fwd ? "FX Swap / Hedging" : "FX Forward")}</td>
          <td>${(c._cluster === "Defend" || c._cluster === "Priority FX") ? '<span class="badge badge-red">High</span>' : '<span class="badge badge-blue">Average</span>'}</td>
          <td class="text-[12px]">${escapeHtml(cluObj.clusters[c._cluster]?.action || "—").slice(0, 60)}…</td>
        </tr>
      `).join("");

      // Section D - insights portfolio
      tab4.renderSuggestions(sugg);

      // Strategy iniziale
      const stratInit = core.generatePortfolioStrategy(canonRm, clients, sugg, bench);
      tab4.initialStrategy = stratInit;
      el("p-strat-initial-title").textContent = stratInit.title;
      el("p-strat-initial-list").innerHTML = stratInit.steps.map(s => `<li>${s}</li>`).join("");
      el("p-strat-initial-note").textContent = stratInit.note || "";

      // Reset chat
      tab4.resetChatUI();
    },

    renderBenchChart(bench) {
      if (!bench || !window.echarts) return;
      // 4 mini-charts separati, ciascuno con la sua scala/formato nativi.
      // Ognuno mostra: RM | Average altri RM | Top quartile | Best performer.
      const charts = [
        { divId: "p-ch-bench-ric",   key: "ricavoCli",    fmt: "eur",      title: "FX Revenues / client" },
        { divId: "p-ch-bench-pen",   key: "attivipct",    fmt: "pct",      title: "% Penetration FX" },
        { divId: "p-ch-bench-rorac", key: "roracMed",     fmt: "pct",      title: "RORAC average" },
        { divId: "p-ch-bench-yield", key: "ricavoSuPon",  fmt: "permille", title: "FX Revenues / Turnover" },
      ];
      const formatVal = (v, f) => {
        if (v == null || !isFinite(v)) return "—";
        if (f === "eur") return fmt.eurC(v);
        if (f === "pct") return fmt.pct(v);
        if (f === "permille") return `${(v * 1000).toFixed(2)}‰`;
        return fmt.num(v);
      };

      charts.forEach(cfg => {
        const el = document.getElementById(cfg.divId);
        if (!el) return;
        const row = bench.rows.find(r => r.key === cfg.key);
        if (!row) return;
        const ch = echarts.getInstanceByDom(el) || echarts.init(el);

        // Categorie con etichette compatte; values nativi (not normalizzati).
        const labels = ["RM", "Average altri", "Top quartile", "Best"];
        const values = [row.selfVal, row.mean, row.q75, row.best].map(v => +v || 0);
        const colors = ["#006D3F", "#94A3B8", "#3B82F6", "#C4A572"];

        // For permille mostro asse in ‰ for leggibilità
        const isPermille = cfg.fmt === "permille";
        const displayVals = isPermille ? values.map(v => v * 1000) : values;
        const yAxisFmt = cfg.fmt === "eur"
          ? (v => fmt.eurC(v))
          : cfg.fmt === "pct"
            ? (v => `${v.toFixed(1)}%`)
            : isPermille
              ? (v => `${v.toFixed(2)}‰`)
              : (v => fmt.num(v));

        // Highlight RM con colore più intenso, label sempre visibile sopra
        const outlierNote = row.outlierCount > 0
          ? `${row.outlierCount} outlier esclusi`
          : "";
        ch.setOption({
          tooltip: {
            trigger: "axis",
            axisPointer: { type: "shadow" },
            formatter: (params) => {
              const p = params[0];
              const note = row.outlierCount > 0
                ? `<br/><span style="color:#94a3b8;font-size:10px">Calculated on ${row.nUsed}/${row.nTotal} RM (${row.outlierCount} outlier esclusi · IQR 1.5×)</span>`
                : "";
              return `<b>${escapeHtml(labels[p.dataIndex])}</b><br/>${escapeHtml(cfg.title)}: <b>${formatVal(values[p.dataIndex], cfg.fmt)}</b>${note}`;
            },
          },
          graphic: outlierNote ? [{
            type: "text",
            right: 6, top: 4,
            style: {
              text: outlierNote,
              fontSize: 9,
              fill: "#94a3b8",
              fontStyle: "italic",
            },
          }] : [],
          grid: { left: 8, right: 12, top: 30, bottom: 28, containLabel: true },
          xAxis: {
            type: "category",
            data: labels,
            axisLabel: { interval: 0, fontSize: 10, color: "#475569" },
            axisLine: { lineStyle: { color: "#cbd5e1" } },
          },
          yAxis: {
            type: "value",
            axisLabel: { formatter: yAxisFmt, fontSize: 9, color: "#94a3b8" },
            splitLine: { lineStyle: { color: "#f1f5f9" } },
          },
          series: [{
            type: "bar",
            data: displayVals.map((v, i) => ({
              value: v,
              itemStyle: { color: colors[i], borderRadius: [4, 4, 0, 0] },
            })),
            barMaxWidth: 36,
            label: {
              show: true,
              position: "top",
              fontSize: 10,
              fontWeight: 600,
              color: "#1e293b",
              formatter: (p) => formatVal(values[p.dataIndex], cfg.fmt),
            },
          }],
        });
      });
    },

    renderOppMap(clients, assignments, clusters) {
      const el = document.getElementById("p-ch-oppmap");
      if (!el || !window.echarts) return;
      const ch = echarts.getInstanceByDom(el) || echarts.init(el);
      const dataByCluster = {};
      Object.keys(clusters).forEach(k => { dataByCluster[k] = []; });
      const potSize = { "High": 24, "Average": 16, "Low": 9, "Trascurabile": 6 };
      clients.forEach(c => {
        const cl = assignments.get(c.id_cliente) || "Low priority";
        dataByCluster[cl].push({
          value: [Math.max(1, c.turnover || 1), Math.max(1, c.ricavi_fx || 1)],
          name: c.id_cliente,
          symbolSize: potSize[c.potential || "Trascurabile"] || 6,
          itemStyle: { color: clusters[cl].color, opacity: 0.7 },
          client: c,
        });
      });
      ch.setOption({
        tooltip: {
          trigger: "item",
          formatter: p => {
            const c = p.data.client;
            return `<b>${escapeHtml(c.id_cliente)}</b><br/>${escapeHtml(c.industry || "—")}<br/>Turnover: ${fmt.eurC(c.turnover)}<br/>FX Revenues: ${fmt.eurC(c.ricavi_fx)}<br/>Cluster: <i>${escapeHtml(p.seriesName)}</i><br/>Potential: ${escapeHtml(c.potential || "—")}`;
          },
        },
        legend: { top: 4, left: "center", textStyle: { fontSize: 10 } },
        grid: { left: 60, right: 20, top: 50, bottom: 50, containLabel: true },
        xAxis: { type: "log", name: "Turnover (€)", nameLocation: "middle", nameGap: 28, min: 1, axisLabel: { formatter: v => fmt.eurC(v) } },
        yAxis: { type: "log", name: "FX Revenues (€)", nameLocation: "middle", nameGap: 42, min: 1, axisLabel: { formatter: v => fmt.eurC(v) } },
        series: Object.entries(dataByCluster).filter(([_, arr]) => arr.length > 0).map(([name, data]) => ({
          name, type: "scatter", data,
        })),
      });
    },

    renderFunnel(clients) {
      const el = document.getElementById("p-ch-funnel");
      if (!el || !window.echarts) return;
      const ch = echarts.getInstanceByDom(el) || echarts.init(el);
      const data = core.portfolioFunnel(clients);
      ch.setOption({
        tooltip: { trigger: "item", formatter: "{b}<br/><b>{c}</b> clients" },
        legend: { show: false },
        series: [{
          name: "Funnel", type: "funnel", left: "8%", right: "8%", top: 20, bottom: 20,
          minSize: "20%", maxSize: "100%", sort: "descending", gap: 4,
          label: { show: true, position: "inside", fontSize: 12, fontWeight: 600, formatter: "{b}\n{c}" },
          labelLine: { show: false },
          itemStyle: { borderColor: "#fff", borderWidth: 2 },
          data: data.map((d, i) => ({ value: d.value, name: d.name, itemStyle: { color: ["#006D3F", "#0F7C50", "#3B82F6", "#C4A572", "#7C3AED"][i] } })),
        }],
      });
    },

    renderConcentration(clients) {
      const el = document.getElementById("p-ch-conc");
      if (!el || !window.echarts) return;
      const ch = echarts.getInstanceByDom(el) || echarts.init(el);
      // Concentration calculated on RICAVI FX (= value portfolio CIB FX).
      const curve = core.paretoCurve(clients, "ricavi_fx");
      if (!curve.length) { ch.clear(); return; }
      const xs = curve.map(p => p.x);
      const ys = curve.map(p => parseFloat(p.cum.toFixed(2)));
      const total = curve.length; // clients FX-active (con FX Revenues > 0)
      const crossoverIdx = curve.findIndex(p => p.cum >= 80);
      const crossoverX = crossoverIdx >= 0 ? curve[crossoverIdx].x : total;
      const crossoverPct = total > 0 ? (crossoverX / total) * 100 : 100;

      ch.setOption({
        tooltip: { trigger: "axis", formatter: p => `Client FX-active #${p[0].axisValue}<br/>FX Revenues cum: <b>${p[0].data}%</b>` },
        grid: { left: 50, right: 20, top: 30, bottom: 40, containLabel: true },
        xAxis: { type: "category", data: xs, name: "Clients FX-active (sorted for FX Revenues ↓)", nameLocation: "middle", nameGap: 24, axisLabel: { fontSize: 10, interval: Math.max(1, Math.floor(total / 8)) } },
        yAxis: { type: "value", name: "% FX Revenues cumulati", max: 100, axisLabel: { formatter: "{value}%", fontSize: 10 } },
        series: [{
          name: "FX Revenues cumulati", type: "line", data: ys, smooth: true,
          areaStyle: { color: "rgba(0,109,63,0.15)" },
          lineStyle: { color: "#006D3F", width: 2 },
          symbol: "none",
          markLine: {
            silent: true,
            symbol: "none",
            label: { formatter: "80%", position: "end", color: "#C4A572", fontWeight: 700 },
            data: [{ yAxis: 80, lineStyle: { color: "#C4A572", type: "dashed" } }],
          },
          markPoint: crossoverIdx >= 0 ? {
            symbolSize: 50, symbolOffset: [0, -10],
            label: { formatter: () => `80% FX Revenues\n${crossoverX} on ${total}`, fontSize: 10, fontWeight: 700, color: "#fff" },
            itemStyle: { color: "#C4A572" },
            data: [{ xAxis: String(crossoverX), yAxis: 80 }],
          } : undefined,
        }],
      });

      // Narrative
      const narr = document.getElementById("p-ch-conc-narrative");
      if (narr) {
        let cls = "low"; let msg = "";
        if (crossoverPct <= 20) { cls = "high"; msg = `<b>High concentration on FX Revenues</b>: il 20% of clients FX-active (${crossoverX}/${total}) generate l'80% of FX Revenues. Portfolio risky → priority retention on top contributors + diversification.`; }
        else if (crossoverPct <= 40) { cls = "med"; msg = `<b>Average concentration on FX Revenues</b>: l'80% of FX Revenues è on ${crossoverX} clients on ${total} FX-active (${fmt.pct(crossoverPct)}). Portfolio balanced, attenzione a not perdere i top.`; }
        else { cls = "low"; msg = `<b>Low concentration on FX Revenues</b>: i FX Revenues are distribuiti on ${crossoverX} clients on ${total} FX-active (${fmt.pct(crossoverPct)}). Portfolio ben diversificato sul value FX.`; }
        narr.className = `conc-narrative ${cls}`;
        narr.innerHTML = msg;
        narr.style.display = "block";
      }
    },

    renderRankChart(rmName) {
      const el = document.getElementById("p-ch-rank");
      if (!el || !window.echarts) return;
      const ch = echarts.getInstanceByDom(el) || echarts.init(el);
      const stats = core.computeAllRmStats().slice();
      // ordino for penetration decrescente
      stats.sort((a, b) => (b.attivipct || 0) - (a.attivipct || 0));
      const labels = stats.map(s => s.rm);
      const vals = stats.map(s => parseFloat((s.attivipct || 0).toFixed(1)));
      const colors = stats.map(s => s.rm === rmName ? "#006D3F" : "#CBD5E1");
      ch.setOption({
        tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, formatter: p => `${escapeHtml(p[0].name)}<br/>% Penetration FX: <b>${p[0].data}%</b>` },
        grid: { left: 60, right: 20, top: 20, bottom: 40, containLabel: true },
        xAxis: { type: "category", data: labels, axisLabel: { show: false }, name: "RM (asc → desc for penetration)", nameLocation: "middle", nameGap: 12 },
        yAxis: { type: "value", name: "% Penetration FX", max: 100, axisLabel: { formatter: "{value}%" } },
        series: [{ type: "bar", data: vals, itemStyle: { color: (p) => colors[p.dataIndex] } }],
      });
    },

    renderSuggestions(sugg) {
      const grid = document.getElementById("p-grid-sugg");
      if (!grid) return;
      if (!sugg || !sugg.length) {
        grid.innerHTML = `<div class="text-ink-400 text-center p-6">Nessun insight di portfolio active: il portfolio è ben presidiato on criteri standard.</div>`;
        return;
      }
      const prioColor = { "High": "#DC2626", "Average": "#C4A572", "Low": "#94A3B8" };
      grid.innerHTML = sugg.map(s => `
        <div class="border border-ink-100 rounded-lg p-4 hover:shadow-md transition cursor-pointer bg-white" data-port-sugg="${escapeHtml(s.title)}">
          <div class="flex items-start justify-between gap-2 mb-2">
            <div class="text-[14px] font-bold text-ink-700">${escapeHtml(s.title)}</div>
            <span class="badge text-white" style="background:${prioColor[s.priorita] || "#94A3B8"}">${escapeHtml(s.priorita)}</span>
          </div>
          <div class="text-[11px] text-ink-400 mb-2">Cluster: ${escapeHtml(s.cluster)} · ${s.nClienti} clients</div>
          <div class="text-[12px] text-ink-600 mb-2"><b>Evidence:</b> ${escapeHtml(s.evidence)}</div>
          <div class="text-[11px] text-ink-500 mb-1.5">${escapeHtml(s.benchmark || "")}</div>
          <div class="grid grid-cols-3 gap-2 text-[11px] mb-2 pt-2 border-t border-ink-100">
            <div><div class="text-ink-400">Product</div><div class="font-semibold">${escapeHtml(s.product)}</div></div>
            <div><div class="text-ink-400">Impact FX</div><div class="font-semibold text-intesa-600">${escapeHtml(s.impattoRicavi)}</div></div>
            <div><div class="text-ink-400">RORAC</div><div class="font-semibold">${escapeHtml(s.impattoRorac)}</div></div>
          </div>
          <div class="text-[11px] text-ink-400 mb-1">Top: ${(s.clientiPrincipali || []).slice(0, 4).map(escapeHtml).join(", ")}</div>
          <div class="text-[12px] text-ink-600 mt-2 pt-2 border-t border-ink-100"><b>Next:</b> ${escapeHtml(s.action)}</div>
          <div class="text-[11px] text-ink-400 mt-1">Effort: ${escapeHtml(s.effort)}</div>
        </div>
      `).join("");

      // Click → info modal con dettaglio
      grid.querySelectorAll("[data-port-sugg]").forEach((node, idx) => {
        const item = sugg[idx];
        node.addEventListener("click", e => {
          if (window.INFO_DEF && window.INFO_DEF.suggestion && window.INFO_DEF.suggestion.suggestionDetail) {
            const def = window.INFO_DEF.suggestion.suggestionDetail(item);
            InfoModal.open(null, def);
          }
        });
      });
    },

    resetChatUI() {
      const messages = document.getElementById("p-chat-messages");
      if (!messages) return;
      messages.innerHTML = "";
      const opening = `Hello, are il tuo sparring partner commerciale for il portfolio <b>${escapeHtml(tab4.currentRm)}</b>. Ho già letto i ${tab4.currentClients.length} clients, il benchmark vs gli altri RM e i ${tab4.currentSuggestions.length} insights di portfolio active. Write me liberamente come faresti con un collega senior: I can ragionarti sopra, prepararti email/script, costruire an agenda weekly o una campagna mirata.`;
      tab4.appendMsg("bot", opening, { html: true });
    },

    appendMsg(role, text, opts) {
      const wrap = document.getElementById("p-chat-messages");
      if (!wrap) return null;
      const div = document.createElement("div");
      // Riusiamo le stesse classi della chat di Tab 3 (definite nel CSS main).
      div.className = `chat-bubble ${role === "user" ? "chat-user" : "chat-bot"} fade-in`;
      if (opts && opts.html) {
        div.innerHTML = text;
      } else {
        div.textContent = text;
      }
      wrap.appendChild(div);
      wrap.scrollTop = wrap.scrollHeight;
      return div;
    },

    showTyping() {
      const wrap = document.getElementById("p-chat-messages");
      if (!wrap) return;
      const div = document.createElement("div");
      div.id = "p-chat-typing";
      div.className = "chat-bubble chat-bot fade-in";
      div.innerHTML = '<span class="typing-dots"><span></span><span></span><span></span></span>';
      wrap.appendChild(div);
      wrap.scrollTop = wrap.scrollHeight;
    },
    hideTyping() {
      const t = document.getElementById("p-chat-typing");
      if (t) t.remove();
    },

    sendChat() {
      const input = document.getElementById("p-chat-input");
      if (!input) return;
      const q = input.value.trim();
      if (!q) return;
      // Guard: nessun portfolio loaded → comunichiamolo in chat instead di restare muti.
      if (!tab4.currentRm) {
        tab4.appendMsg(
          "bot",
          "For usare lo sparring partner di portfolio you must prima <b>load un RM</b>: digita il name in the barra in high oppure usa l'icona della lente for un example random.",
          { html: true }
        );
        return;
      }
      input.value = "";
      tab4.appendMsg("user", q);
      tab4.chatHistory.push({ role: "user", text: q });
      tab4.showTyping();
      const delay = 400 + Math.random() * 500;
      setTimeout(() => {
        try {
          tab4.hideTyping();
          const ctx = {
            mode: "portfolio",
            rm: tab4.currentRm,
            clients: tab4.currentClients || [],
            bench: tab4.currentBench || null,
            clusters: tab4.currentClusters || null,
            suggestions: tab4.currentSuggestions || [],
            topClients: tab4.currentTopClients || [],
          };
          let reply;
          try {
            reply = Agent.respond(q, ctx, tab4.chatState, tab4.chatHistory);
          } catch (e) {
            console.error("[tab4] Agent.respond error:", e);
            reply = { html: "<i>Si è verificato un errore in the elaborazione della answer. Riprova con una formulazione diversa.</i>" };
          }
          if (!reply || !reply.html) {
            reply = { html: "<i>No answer generated.</i>" };
          }
          tab4.appendMsg("bot", reply.html, { html: true });
          tab4.chatHistory.push({ role: "bot", text: "[agent]" });
          try {
            tab4._applyUpdatedStrategy();
          } catch (e) {
            console.error("[tab4] _applyUpdatedStrategy error:", e);
          }
        } catch (e) {
          console.error("[tab4] sendChat fatal error:", e);
          tab4.hideTyping();
          tab4.appendMsg("bot", "<i>Errore imprevisto in the chat. Controlla la console for i dettagli.</i>", { html: true });
        }
      }, delay);
    },

    resetChat() {
      tab4.chatHistory = [];
      tab4.chatState = Agent.defaultState();
      tab4.stratVersion = 1;
      document.getElementById("p-strategy-updated").classList.add("hidden");
      tab4.resetChatUI();
    },

    _applyUpdatedStrategy() {
      // Costruisce la strategy post-chat coerente con il chatState
      const st = tab4.chatState || Agent.defaultState();
      // Guard: senza strategy iniziale (es. RM not still loaded a fondo) not aggiorniamo nulla.
      if (!tab4.initialStrategy) return;
      const init = tab4.initialStrategy;
      const sugg = Agent.filterSuggestionsByState(tab4.currentSuggestions || [], st);
      const top = (tab4.currentTopClients || []).slice(0, 5);
      let title = init.title || `Piano commerciale portfolio · ${tab4.currentRm || ""}`;
      let steps = [];
      let note = init.note || "";
      const tagBits = [];
      if (st.tone === "aggressive") {
        title = `Piano aggressive · ${tab4.currentRm}`;
        steps = sugg.slice(0, 4).map(s => `${s.title} (${s.nClienti} clients, priority ${s.priorita}) — ${s.action}`);
        note = "Filter: massimizzazione impact, accettato effort più high.";
        tagBits.push("Tono: <b>aggressive</b>");
      } else if (st.tone === "conservative") {
        title = `Piano conservative · ${tab4.currentRm}`;
        steps = sugg.slice(0, 4).map(s => `${s.title} — ${s.action}`);
        note = "Filter: priority a hedging, retention e actions a low risk.";
        tagBits.push("Tono: <b>conservative</b>");
      } else if (st.tone === "quickwin") {
        title = `Only quick win · ${tab4.currentRm}`;
        steps = sugg.filter(s => s.effort === "Low" || s.effort === "Average").slice(0, 4).map(s => `${s.title} (effort ${s.effort}) — ${s.action}`);
        note = "Filter: only actions a effort Low/Average attivabili in 2-4 weeks.";
        tagBits.push("Tono: <b>quick win</b>");
      } else {
        steps = sugg.slice(0, 4).map(s => `${s.title} — ${s.action}`);
      }
      if (st.focusProducts && st.focusProducts.length) {
        tagBits.push(`Focus products: <b>${st.focusProducts.map(p => p.toUpperCase()).join("/")}</b>`);
      }
      if (st.excludeComplex) tagBits.push("Esclusi products complessi");
      if (st.outputRequests.includes("email")) tagBits.push("Email richiesta");
      if (st.outputRequests.includes("script")) tagBits.push("Script richiesto");
      // Intent-specific augmentations
      const last = tab4.chatHistory.filter(m => m.role === "user").pop();
      const lc = (last && last.text || "").toLowerCase();
      if (/agenda|piano.*days|5 days|prossim.*days|week/.test(lc)) {
        steps = steps.slice(0, 2).concat([
          "Lun: preparazione fascicoli top 3 + 1-pager.",
          "Mar-Mer: 5-6 call mirate on clients priority.",
          "Gio-Ven: 1 meeting key client + invio proposals scritte.",
        ]);
        title = `Agenda operativa · ${tab4.currentRm}`;
      }
      if (/reduce.*concentr|diversific/.test(lc)) {
        steps = ["Maintain stewardship top 5 (review trimestrale).", "Develop mid-tier ad high potential (10-15 clients).", "3 contatti/month × 6 months."].concat(steps.slice(0, 1));
        title = `Riduzione concentration · ${tab4.currentRm}`;
      }
      if (/campagna.*forward|fx forward/.test(lc)) {
        const target = (tab4.currentClients || []).filter(c => !c.ha_fwd && (c.cross_border || 0) > 0).length;
        steps = [
          `Campagna FX Forward on ${target} clients target`,
          "Email open-campagna + script di call",
          "3-4 meeting/week for 4 weeks",
          "KPI: 25% conversion = new relazioni Forward active",
        ];
        title = `Campagna FX Forward · ${tab4.currentRm}`;
      }
      if (!steps.length) steps = (init.steps || []).slice();
      tab4.stratVersion += 1;
      const setText = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
      const setHtml = (id, v) => { const el = document.getElementById(id); if (el) el.innerHTML = v; };
      setText("p-strat-updated-title", title);
      setHtml("p-strat-updated-list", steps.map(s => `<li>${s}</li>`).join(""));
      setText("p-strat-updated-note", note);
      setText("p-strat-version", `v${tab4.stratVersion}`);
      setHtml("p-strat-context-tags", tagBits.length
        ? tagBits.map(t => `<span class="badge bg-white/15 text-white border border-white/20 mr-1.5">${t}</span>`).join("")
        : `<span class="badge bg-white/15 text-white border border-white/20">Nessun filter active</span>`);
      const card = document.getElementById("p-strategy-updated");
      if (card) card.classList.remove("hidden");
    },
  };
  window.tab4 = tab4;

  // ===================================================================
  // INIT
  // ===================================================================
  document.addEventListener("DOMContentLoaded", () => {
    if (!window.CIB_DATA) {
      console.error("CIB_DATA missing. Eseguire prepare_data.py.");
      document.getElementById("t1-placeholder").innerHTML =
        `<div class="notice notice-err">File <code>data.js</code> not loaded.</div>`;
    }
    if (!window.INFO_DEF) {
      console.warn("INFO_DEF missing (infoDefinitions.js not loaded). Le spiegazioni mostreranno un fallback.");
    }
    InfoModal.init();
    tab1.init();
    tab2.init();
    tab3.init();
    tab4.init();
  });

})();
