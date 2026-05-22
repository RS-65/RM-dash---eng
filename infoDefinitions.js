/* =====================================================================
   infoDefinitions.js
   ---------------------------------------------------------------------
   Modulo centralizzato di TUTTE le definizioni esplicative for KPI,
   charts, tables, sections e insights della dashboard CIB.

   Struttura di every definizione:
   {
     title:                    string,        // title modal
     description:              string,        // description breve
     calculation?:             string,        // metodo di calculation
     formula?:                 string,        // formula matematica
     variables?:               string[],      // variables usate
     assumptions?:             string,        // assumptions
     managerialInterpretation: string,        // lettura manageriale
     suggestedActions?:        string[],      // actions commerciali
     notes?:                   string,        // note / limiti
   }

   Everything load on window.INFO_DEF
   ===================================================================== */

window.INFO_DEF = (function () {
  "use strict";

  // ===================================================================
  // KPI definitions
  // ===================================================================
  const kpi = {
    // ---------- TAB 1 ----------
    totalClients: {
      title: "Numero total clients",
      description: "Quanti clients appartengono al portfolio del RM selezionato.",
      calculation: "Conteggio of clients unici associati al RM selezionato.",
      formula: "Numero clients = count(distinct ID client | RM = RM)",
      variables: ["RM (RM)", "ID client"],
      assumptions: "Every client has un identificativo univoco nel file sorgente.",
      managerialInterpretation: "Dà la size commerciale del portfolio. Un numero high può indicare frammentazione, un numero low può indicare un portfolio very concentrated on few clients rilevanti.",
      suggestedActions: [
        "Valutare if il portfolio è troppo frammentato (molti clients small) o troppo concentrated (few clients large)",
        "Leggere il given insieme alla curva di concentration del Turnover",
      ],
    },
    totalPON: {
      title: "Turnover aggregato del portfolio",
      description: "Somma of turnovers di all i clients del RM. Misura la DIMENSIONE clients, not la performance: il value del portfolio nel mondo CIB FX si legge on FX Revenues.",
      calculation: "Somma del Turnover di all i clients del RM (colonna Excel 'Turnover').",
      formula: "Turnover aggregato = Σ Turnover(client i)  for i ∈ portfolio RM",
      variables: ["RM", "ID client", "Turnover (colonna Excel 'Turnover')"],
      assumptions: "Nel jargon CIB il termine 'PON' a livello client è equivalente al turnover — qui si usa la dicitura 'Turnover' for evitare ambiguità tra size client e value del portfolio (FX Revenues).",
      managerialInterpretation: "Indica quanto are 'large' (for turnover) i clients del portfolio. NON è una metrica di performance del RM: for quella usa 'FX Revenues total'.",
      suggestedActions: [
        "Confrontare con la concentration Top 5 / Top 10 for capire if la size dipende da few clients",
        "Usare insieme a FX Revenues total for capire if il value FX è proporzionato alla size clients",
      ],
    },
    avgPON: {
      title: "Turnover average for client",
      description: "Size average of clients del portfolio (turnover).",
      calculation: "Average aritmetica del Turnover on clients del RM.",
      formula: "Turnover average = Turnover aggregato / Numero clients",
      variables: ["Turnover client (colonna Excel 'Turnover')", "Numero clients"],
      assumptions: "Una average è sensibile agli outlier: confrontare sempre con la median.",
      managerialInterpretation: "If la average è very più high della median, ci are clients very large che 'tirano' la average. Significa portfolio con cluster polarizzato (few large vs molti small).",
      suggestedActions: [
        "If average >> median, segmentare ulteriormente il portfolio for priorità commerciale",
      ],
    },
    medianPON: {
      title: "Turnover median for client",
      description: "Il turnover 'tipico' del portfolio, resistente agli outlier.",
      calculation: "Median del Turnover on clients del RM.",
      formula: "Turnover median = median(Turnover client)",
      variables: ["Turnover client (colonna Excel 'Turnover')"],
      managerialInterpretation: "È un indicatore più robusto della average for descrivere il client 'tipico' del RM.",
      suggestedActions: [
        "Confrontare average e median for capire il livello di skewness del portfolio",
      ],
    },
    top5Concentration: {
      title: "Concentration Top 5 on FX Revenues",
      description: "Quota of RICAVI FX del portfolio generated dai 5 clients che producono più FX revenues. È la concentration del VALORE del portfolio CIB FX. La sub-label riporta also la concentration sul Turnover (= size clients) for riferimento.",
      calculation: "Ordina i clients for FX Revenues decrescente, somma i FX Revenues of primi 5, dividi for i FX Revenues total del portfolio.",
      formula: "Top5 % FX Revenues = Σ FX Revenues(top5 for revenues) / FX Revenues total × 100",
      variables: ["FX Revenues for client (Total Revenues Cash)", "FX Revenues total portfolio"],
      assumptions: "I clients not active on FX (FX Revenues = 0) not contribuiscono né al numeratore né alla classifica top 5. If il portfolio has few clients active FX, la concentration sarà naturalmente high.",
      managerialInterpretation: "Misura quanto i FX revenues dipendono da few clients. > 60% = portfolio FX very fragile (perdere un top client significa perdere ~10-15% of revenues del RM). < 30% = portfolio FX diversificato.",
      suggestedActions: [
        "If > 60%: piano retention structured on top 5 contributors FX + sviluppo mid-tier for rebalance",
        "If < 30%: focus on crescita aggregata (più underpenetrated attivati, più cross-sell)",
        "Confrontare con peer RM (Tab 2): if concentration very sopra la average, il modello è più risky",
      ],
    },
    top10Concentration: {
      title: "Concentration Top 10 on FX Revenues",
      description: "Quota of FX Revenues del portfolio generated dai 10 clients più contributors. Sub-label riporta also la versione on Turnover come riferimento.",
      calculation: "Stesso calculation della Top 5 but on primi 10 clients sorted for FX Revenues.",
      formula: "Top10 % FX Revenues = Σ FX Revenues(top10) / FX Revenues total × 100",
      variables: ["FX Revenues for client", "FX Revenues total portfolio"],
      managerialInterpretation: "If la Top 10 supera l'80-90% of FX Revenues, il portfolio è strutturalmente concentrated e richiede coverage dedicata on top contributors.",
      suggestedActions: [
        "Vedi also il chart 'Curva di concentration FX Revenues'",
        "Lavorare sul mid-tier (6°-30° for FX Revenues) for allungare la coda di contribuzione",
      ],
    },
    activeFX: {
      title: "Clients active FX",
      description: "Quanti clients del portfolio have operatività FX in corso.",
      calculation: "Conteggio of clients con almeno un contratto FX oppure FX revenues > 0.",
      formula: "Active FX = count(client | num_contratti_FX > 0 OR ricavi_FX > 0)",
      variables: ["Num Contratti FX", "Total Revenues Cash FX"],
      assumptions: "Operatività FX rilevata via Database 1; clients che operano FX only con banks terze not risultano qui (questi are identificati instead dal trigger GAP-04).",
      managerialInterpretation: "Misura la penetration del product FX nel portfolio. Più è high, più la base FX è consolidata; più è low, più c'è potential di sviluppo greenfield.",
      suggestedActions: [
        "Confrontare con i clients 'underpenetrated' for identificare la pipeline di sviluppo",
      ],
    },
    underPenFX: {
      title: "Clients underpenetrated on FX",
      description: "Clients del portfolio attualmente not active sul product FX (o sotto-soglia).",
      calculation: "Differenza tra clients total e clients active FX.",
      formula: "Underpenetrated = Numero clients total − Clients active FX",
      variables: ["Numero clients", "Clients active FX"],
      managerialInterpretation: "Are il bacino primario di sviluppo. Filtrando for cross-border > 0 si identificano i target più caldi for attività di proposizione FX.",
      suggestedActions: [
        "Usare il filter 'Sotto-penetrati' in the table clients for estrarre la pipeline",
        "Prioritizzare for band di turnover e presenza di flussi cross-border",
      ],
    },
    totalRevFX: {
      title: "FX Revenues total (VALORE PORTAFOGLIO)",
      description: "KPI main del portfolio del RM CIB FX: identifica il VALORE del portfolio. È il riferimento for qualsiasi comparison vs peer e for il calculation of opportunità.",
      calculation: "Somma of FX revenues (Total Revenues Cash) di all i clients del RM.",
      formula: "FX Revenues total = Σ FX Revenues(client i)",
      variables: ["Total Revenues Cash - CTV EUR"],
      assumptions: "Include only FX revenues cash via Database 1; not include opzioni o derivati strutturati. I clients not active on FX contribuiscono 0 (nel file Excel originale erano NaN → trattati come 0).",
      managerialInterpretation: "È il KPI economico main di performance FX del RM. Goes letto insieme alla variazione YoY (Delta FX) e al comparison vs altri RM (Tab 2). A livello portfolio il value di business è qui (i FX revenues), not sul turnover aggregato.",
      suggestedActions: [
        "Confrontare con la median/top quartile of peer RM (Tab 2) for capire il proprio posizionamento",
        "Identificare i top contributors e i clients in calo (trigger TRD-02/03)",
        "Spingere attivazione FX of underpenetrated if il value è sotto la median peer",
      ],
    },
    avgRevFX: {
      title: "FX Revenues average for client active",
      description: "FX Revenue average for every client active sul product FX.",
      calculation: "FX Revenues total diviso il numero di clients active FX (not sul total of clients).",
      formula: "Revenue average = FX Revenues total / Clients active FX",
      variables: ["FX Revenues", "Clients active FX"],
      managerialInterpretation: "Misura la profondità di penetration FX for client active. Un value low può indicare pricing aggressive o operatività limitata a spot.",
      suggestedActions: [
        "If low → review pricing on spot + upsell verso forward/swap",
      ],
    },
    avgRorac: {
      title: "RORAC average (estimated)",
      description: "RORAC average del portfolio, calculated come proxy.",
      calculation: "For every client con FX revenues > 0, si calcola RORAC = FX Revenues / capitale assorbito estimated. Poi if ne does la average.",
      formula: "RORAC client = FX Revenues / max(Margin linea NATURA 04 , Total Active × 10%)",
      variables: ["FX Revenues", "MARGINE UTILIZZO NATURA 04", "Total Active"],
      assumptions: "Il file sorgente not contiene un RORAC esplicito. Il value è un PROXY didattico costruito on the migliore informazione disponibile (margin linea o, in mancanza, total active × 10% come capitale economico estimated).",
      managerialInterpretation: "Indicatore di qualità della relazione FX. Un RORAC elevato (>15%) indica una relazione very remunerativa rispetto al capitale assorbito; values low richiedono review pricing o repricing selettivo.",
      suggestedActions: [
        "Identificare clients con RORAC < soglia for pricing review",
        "Cercare leve di cross-sell FX a low assorbimento di capitale (es. spot, forward semplici)",
      ],
      notes: "RORAC stated esplicitamente come 'estimated' also in UI for not confonderlo con il RORAC ufficiale di bank.",
    },
    lowRorac: {
      title: "Clients con RORAC sotto soglia",
      description: "Quanti clients del portfolio have RORAC estimated < 10%.",
      calculation: "Conteggio of clients con RORAC estimated calcolabile e inferiore alla soglia di 10%.",
      formula: "Low RORAC count = count(client | RORAC < 10%)",
      variables: ["RORAC estimated"],
      assumptions: "Soglia 10% scelta arbitrariamente come cut-off conservative; configurabile.",
      managerialInterpretation: "Pool di clients da rivedere prioritariamente: o si recupera margin via repricing/cross-sell, o si currency una de-prioritizzazione commerciale.",
      suggestedActions: [
        "Filtrare la table on 'RORAC sotto soglia' e generare una lista di repricing review",
        "Distinguere tra RORAC low strutturale (client small) e RORAC low anomalo (client large male prezzato)",
      ],
    },
    potHigh: {
      title: "Clients con potential High",
      description: "Clients che combinano forti trigger commerciali active e sotto-penetration FX.",
      calculation: "Client con ≥ 6 trigger commerciali total active E FX revenues < 5.000 €.",
      formula: "Pot. High = count(client | # Trigger Total Active ≥ 6 AND FX Revenues < 5.000 €)",
      variables: ["# Trigger Total Active", "FX Revenues"],
      assumptions: "Combinazione di high numero di segnali commerciali (CrossBorder, GAP, TRD, UPS) e low volume FX corrente: è il profilo target dello sviluppo.",
      managerialInterpretation: "È la pipeline più calda. Are clients dove data e business case are già allineati: serve only l'action commerciale.",
      suggestedActions: [
        "Schedulare almeno un meeting/call commerciale for ognuno entro il trimestre",
        "Usare la Tab 3 for generare il piano client-for-client",
      ],
    },
    potMedium: {
      title: "Clients con potential Average",
      description: "Clients con discreto numero di trigger active but profilo già parzialmente sviluppato.",
      calculation: "Client con ≥ 4 trigger commerciali total active che not are già classificati 'High'.",
      formula: "Pot. Average = count(client | # Trigger Total Active ∈ [4, 5])",
      variables: ["# Trigger Total Active"],
      managerialInterpretation: "Pipeline secondary. Sviluppo tipicamente via upsell e ampliamento di products già active.",
      suggestedActions: [
        "Approfondire con peer benchmarking nel Tab 3 for identificare i gap specifici",
      ],
    },
    crossBorderTot: {
      title: "Volumes CrossBorder total",
      description: "Volume aggregato di flussi import/export del portfolio.",
      calculation: "Somma of volumes cross-border 2025 di all i clients del RM.",
      formula: "CrossBorder tot = Σ Volumes CrossBorder 2025(client)",
      variables: ["Total Volumes CrossBorder 2025"],
      assumptions: "Volumes rilevati da EBSO (Estero Bancario Sistema Operativo).",
      managerialInterpretation: "Misura la base potential di question FX latente nel portfolio (every € di cross-border è exposure FX potential).",
      suggestedActions: [
        "Confrontare con il Rapporto di Coverage average: if low, opportunità enorme di hedging",
      ],
    },
    fxCoverage: {
      title: "Coverage FX average",
      description: "Quota average of flussi cross-border coperti via products FX strutturati.",
      calculation: "Average (on clients con given disponibile) del rapporto tra coverages FX e volumes cross-border.",
      formula: "Coverage % = average(Nozionale FX / Volumes CrossBorder)",
      variables: ["Nozionale FX client", "Total Volumes CrossBorder"],
      assumptions: "Calculated only on clients con coverage > 0; clients senza coverage not are inclusi in the average.",
      managerialInterpretation: "Tipicamente è low (< 20%) e segnala una grossa opportunità di hedging structured (FX Forward/Swap rolling).",
      suggestedActions: [
        "Lanciare campagna FX Forward on clients con cross-border > 5M e coverage < 20%",
      ],
    },
    freeMargin: {
      title: "Margin linee FX libero",
      description: "Capacità inutilizzata di linee FX (natura 04) sul portfolio.",
      calculation: "Somma del margin not utilizzato of linee FX of clients del portfolio.",
      formula: "Margin libero = Σ (Accordato − |Utilizzato|) for Natura 04",
      variables: ["ACCORDATO NATURA 04", "UTILIZZATO NATURA 04"],
      managerialInterpretation: "Capacità immediatamente disponibile for new operations FX senza dover passare for delibere di linea.",
      suggestedActions: [
        "Map clients con margin high E zero operatività: target perfetto for execution rapida",
      ],
    },
    triggerTotal: {
      title: "Trigger commerciali total",
      description: "Somma di all i trigger commerciali active on clients del portfolio.",
      calculation: "Somma del campo '# Trigger Total Active' on all i clients del RM.",
      formula: "Trigger tot = Σ # Trigger Total Active(client)",
      variables: ["# Trigger EXP/GAP/TRD/UPS/CAN/LIN/GRP Active"],
      assumptions: "I trigger are 80+ flag rule-based pre-calculated nel file sorgente (vedi foglio 'Nota Metodologica Trigger').",
      managerialInterpretation: "Indicatore aggregato della 'temperatura commerciale' del portfolio.",
      suggestedActions: [
        "Drill-down for client in the table in low for vedere chi has più trigger active",
      ],
    },

    // ---------- TAB 2 ----------
    cfPeriod: {
      title: "Period analysed",
      description: "Range temporale coperto dai transactions loaded from the statement conto.",
      calculation: "Data minima e massima of transactions validi nel file loaded.",
      variables: ["Data transaction"],
      managerialInterpretation: "Un period long (≥ 6 months) consente analisi stagionali e identificazione di pattern ricorrenti più affidabili.",
    },
    cfNumMov: {
      title: "Numero transactions",
      description: "Quanti transactions validi are presenti in the statement conto loaded.",
      calculation: "Conteggio righe valide (data + amount not nullo).",
      formula: "Numero mov. = count(transaction)",
      variables: ["Data", "Amount"],
      managerialInterpretation: "Volume operativo del conto. Volumes high (es. > 500/month) suggeriscono automazione e cash management structured.",
    },
    cfTotIn: {
      title: "Total inflows",
      description: "Somma di all i flussi in entrata nel period.",
      calculation: "Somma degli amounts positivi (Avere).",
      formula: "Tot. inflows = Σ amount(mov. | amount > 0)",
      variables: ["Amount transaction (segno positivo)"],
      managerialInterpretation: "Misura il volume di inflows nel period. Goes letto rispetto al turnover client for stimare la share-of-wallet della relazione bancaria.",
      suggestedActions: [
        "Confrontare con il Turnover del client: if total inflows << Turnover, il client opera also con altre banks",
      ],
    },
    cfTotOut: {
      title: "Total outflows",
      description: "Somma di all i flussi in uscita nel period.",
      calculation: "Somma degli amounts negativi (Give).",
      formula: "Tot. outflows = Σ amount(mov. | amount < 0)",
      variables: ["Amount transaction (segno negativo)"],
      managerialInterpretation: "Volume operativo passivo. Una concentration on few categorie (es. trasporti, F24) caratterizza il business model.",
    },
    cfNetBalance: {
      title: "Balance netto period",
      description: "Differenza tra inflows e outflows nel period.",
      calculation: "Total inflows − total outflows (in value assoluto).",
      formula: "Balance netto = Σ amount inflows − |Σ amount outflows|",
      variables: ["Amount transaction", "Segno transaction"],
      managerialInterpretation: "Positivo = generazione di cassa nel period. Vicino a zero o negativo = assorbimento di cassa, possibile bisogno di linee elastic o optimisation treasury.",
      suggestedActions: [
        "If negativo: indagare if è stagionale o strutturale",
        "If very positivo: propose remunerazione peaks (time deposit, MM fund)",
      ],
    },
    cfNegDays: {
      title: "Days con balance negativo",
      description: "Quanti days del period il balance è been sotto zero.",
      calculation: "Costruzione della serie giornaliera del balance cumulato e conteggio of days con balance < 0.",
      formula: "GG neg = count(day | balance(day) < 0)",
      variables: ["Balance giornaliero", "Balance iniziale estimated"],
      assumptions: "If il file not contiene il balance iniziale, viene estimated a 320.000 € (assumption documentata).",
      managerialInterpretation: "Risk sconfinamento e costo interessi passivi on scoperto. Also few days > 0 implicano una linea elastic not optimised.",
      suggestedActions: [
        "Proporre linea hot money / commercial paper line",
        "Reverse factoring for smoothing of payments",
      ],
    },
    cfTicketIn: {
      title: "Ticket average inflows",
      description: "Value average di un singolo transaction in entrata.",
      formula: "Ticket average in = Tot. inflows / Numero transactions entrata",
      variables: ["Amount transaction entrata", "Numero transactions entrata"],
      managerialInterpretation: "Identifica il modello commerciale del client: ticket high = few clients large (B2B); ticket low = molti clients small (retail/wholesale).",
    },
    cfTicketOut: {
      title: "Ticket average outflows",
      description: "Value average di un singolo transaction in uscita.",
      formula: "Ticket average out = |Tot. outflows| / Numero transactions uscita",
      variables: ["Amount transaction uscita", "Numero transactions uscita"],
      managerialInterpretation: "Molti ticket small = potential optimisation on pacchetti flat bonifici. Few ticket large = focus on FX e payment hedging.",
    },
    cfVolatility: {
      title: "Volatilità balance (CV)",
      description: "Coefficient of Variation del balance giornaliero: misura quanto oscilla il balance nel period.",
      calculation: "Deviazione standard del balance / value assoluto del balance average.",
      formula: "CV % = (σ balance / |μ balance|) × 100",
      variables: ["Balance giornaliero"],
      managerialInterpretation: "Volatilità high (> 50%) indica una treasury not smoothed: opportunità di cash management dinamico, sweep automatico, time deposit short term.",
    },
    cfPeakDays: {
      title: "Days con peaks di liquidità",
      description: "Quanti days il balance has superato +1.5σ rispetto al balance average.",
      calculation: "Identifica i days in cui il balance è 'anormalmente high' (sopra +1.5σ).",
      formula: "Peaks = count(day | balance > μ + 1.5σ)",
      variables: ["Balance giornaliero", "σ balance", "μ balance"],
      managerialInterpretation: "Liquidità giacente improduttiva sul c/c ordinario. Are opportunità immediate di remunerazione.",
      suggestedActions: [
        "Sweep automatico verso time deposit o money market fund",
      ],
    },
    cfTop5Conc: {
      title: "Concentration Top 5 counterparties",
      description: "% del volume total movimentato concentrated on primi 5 partner di transazione.",
      calculation: "Volume cumulato (inflows + outflows) of top 5 partner diviso il volume total movimentato.",
      formula: "Top5 % = Σ |volume(top5 counterparties)| / Σ |volume| × 100",
      variables: ["Amount transaction", "Counterparty"],
      managerialInterpretation: "Values > 60% segnalano dipendenza forte da few partner: risk commerciale high.",
      suggestedActions: [
        "For gli inflows: valutare credit insurance",
        "For le outflows: rinegoziare condizioni con i top suppliers",
      ],
    },
    cfRecInflows: {
      title: "% inflows ricorrenti",
      description: "Quota degli inflows proveniente da counterparties con pattern ricorrente.",
      calculation: "Una counterparty è 'ricorrente' if has ≥ 4 transactions con cadenza weekly, quindicinale o monthly. Il KPI è la quota of suoi inflows sul total.",
      formula: "% rec. in = Σ inflows(counterparties ricorrenti) / Σ inflows total × 100",
      variables: ["Amount entrata", "Numero transactions for counterparty", "Intervalli average"],
      managerialInterpretation: "Quota high = base revenues prevedibile. Quota low = business one-shot, larger variabilità.",
    },

    // ---------- TAB 3 ----------
    cliId: {
      title: "Identificativo client",
      description: "ID univoco del client nel sistema CIB e codice del group commerciale di appartenenza.",
      variables: ["ID client", "Codice Group Commerciale"],
      managerialInterpretation: "Un client che appartiene a un group commerciale numeroso può richiedere coordinamento multi-rapporto.",
    },
    cliRm: {
      title: "RM (RM) e GRM",
      description: "Relationship Manager titolare e Group RM di riferimento.",
      variables: ["RM", "GRM"],
      managerialInterpretation: "Conoscere la struttura RM/GRM è fondamentale for attivare i giusti livelli di escalation o di partnership commerciale.",
    },
    cliIndustry: {
      title: "Sector e cluster commerciale",
      description: "Industry di appartenenza e cluster commerciale (Ambition, Top Client, ecc.).",
      variables: ["Industry", "Cluster Commerciale"],
      managerialInterpretation: "Determina il peer group di benchmarking e il livello di intensità commerciale atteso.",
    },
    cliPon: {
      title: "Turnover del client",
      description: "Size economica del client espressa via turnover (colonna Excel 'Turnover').",
      formula: "Turnover client = colonna 'Turnover' (da bilancio più recente disponibile)",
      variables: ["Turnover", "Data bilancio"],
      assumptions: "Il termine 'PON client' è equivalente al turnover in the prassi CIB italiana.",
      managerialInterpretation: "Determina la band dimensionale (Micro / Small / Mid / Large / Corporate) e influenza il peer group.",
    },
    cliRicaviFx: {
      title: "FX Revenues del client",
      description: "FX Revenues generati dal client in the anno corrente, con variazione YoY.",
      formula: "FX Revenues = Total Revenues Cash FX; ΔYoY = Delta FX (variazione anno on anno)",
      variables: ["Total Revenues Cash - CTV EUR", "Delta FX YoY"],
      managerialInterpretation: "Variazione negativa significativa (TRD-02 'Forte Calo') è un campanello d'allarme: indagare cause + competitor activity.",
    },
    cliRorac: {
      title: "RORAC estimated client",
      description: "RORAC estimated del client basato on FX revenues e sul capitale economico.",
      formula: "RORAC = FX Revenues / max(Margin linea, Total Active × 10%) × 100",
      variables: ["FX Revenues", "MARGINE NATURA 04", "Total Active"],
      assumptions: "Value estimated. Vedi also la card 'RORAC average (estimated)' del Tab 1.",
      managerialInterpretation: "Migliorare il RORAC richiede o aumento revenues o riduzione capitale assorbito. Le coverages FX semplici (forward) tipicamente aumentano i revenues senza consumare molta linea.",
    },
    cliCrossBorder: {
      title: "Volumes CrossBorder client",
      description: "Flussi import/export del client nel 2025 rilevati da EBSO.",
      variables: ["Total Volumes CrossBorder 2025"],
      managerialInterpretation: "Base di exposure FX teorica. If large but coverage low = large opportunità FX.",
    },
    cliCoverage: {
      title: "Coverage FX client",
      description: "% of flussi cross-border coperti via products FX bancari.",
      formula: "Coverage = Nozionale FX / Volumes CrossBorder × 100",
      variables: ["Nozionale FX", "Total Volumes CrossBorder"],
      managerialInterpretation: "Una coverage del 0% con cross-border importanti = trigger GAP-07 active = opportunità immediata.",
    },
    cliProductsFx: {
      title: "Products FX active",
      description: "Quali products FX (SPOT/FWD/FXS/DCS) il client usa attualmente con la bank.",
      variables: ["Has SPOT", "Has FWD", "Has FXS", "Has DCS"],
      managerialInterpretation: "0 products = greenfield. 1 product (tipicamente SPOT) = upsell verso FWD. 2+ products = relazione structured, focus on retention e pricing.",
    },
    cliCurrencies: {
      title: "Currencies active",
      description: "Divise on quali il client opera con la bank.",
      variables: ["Currencies CASH", "Divise SPOT/FWD/FXS/DCS"],
      managerialInterpretation: "Una sola currency active con flussi multi-country = trigger GAP-08 = opportunità multi-currency coverage.",
    },
    cliChannel: {
      title: "Channel prevalente",
      description: "Mix of channels di esecuzione FX (Voice, Inbiz, Piattaforma Terza).",
      variables: ["Channels CASH", "% Volumes for Channel"],
      managerialInterpretation: "Operatività Voice al 100% on volumes large → opportunità di migrazione digitale (Inbiz) e di execution advisory.",
    },
    cliTriggers: {
      title: "Trigger commerciali active",
      description: "Numero e tipologia di trigger commerciali rule-based active sul client.",
      variables: ["# Trigger EXP/GAP/TRD/UPS/CAN/LIN/GRP/SGN/ESC"],
      managerialInterpretation: "Sintetizza in un numero quanti segnali commerciali are active. ≥6 = profilo very caldo. La distribuzione for categoria suggerisce DOVE intervenire (EXP = exposure, GAP = coverage, TRD = trend, UPS = upsell, CAN = channel).",
    },
    peerGapRicavi: {
      title: "Gap FX Revenues vs peer",
      description: "Differenza tra median FX revenues of peer e FX revenues del client.",
      formula: "Gap revenues = Median(FX Revenues peer) − FX Revenues client",
      variables: ["FX Revenues", "Industry", "Band turnover"],
      assumptions: "I peer are clients dello stesso sector e band di turnover; if < 10 peer, si rilassa al only sector.",
      managerialInterpretation: "Positivo = client underpenetrated rispetto ai pari. È la estimate diretta del 'denaro lasciato sul tavolo'.",
      suggestedActions: [
        "Costruire business case di pitch usando questo gap come benchmark",
      ],
    },
    peerGapProd: {
      title: "Gap penetration products FX vs peer",
      description: "Differenza tra il numero median di products FX active on peer e quello del client.",
      formula: "Gap products = Median(N products FX peer) − N products FX client",
      variables: ["Has SPOT/FWD/FXS/DCS", "Industry", "Band turnover"],
      managerialInterpretation: "If positivo, il client è less 'attrezzato' of peer: opportunità di product cross-selling.",
    },
    peerOpportunity: {
      title: "Opportunità estimated",
      description: "Estimate of FX revenues aggiuntivi annui if il client fosse allineato alla median of peer.",
      formula: "Opportunità = max(0, Median FX Revenues peer − FX Revenues client)",
      variables: ["FX Revenues client", "FX Revenues peer (median)"],
      assumptions: "Estimate di massimo teorico assumendo execution perfetta; in pratica le campagne commerciali catturano una frazione del gap (tipicamente 30-50%).",
      managerialInterpretation: "Numero da portare in meeting con il CFO come 'value at stake'.",
    },

    // ---------- TAB 4 · PORTAFOGLIO & AGENT ----------
    p_rm: {
      title: "RM e GRM del portfolio",
      description: "Relationship Manager titolare e Group Relationship Manager di riferimento.",
      variables: ["RM", "GRM"],
      managerialInterpretation: "Identifica la struttura organizzativa che gestisce il portfolio.",
    },
    p_nclienti: {
      title: "Numero clients del portfolio",
      description: "Quanti clients are nel portfolio del RM selezionato.",
      calculation: "Conteggio of clients unici associati al RM.",
      variables: ["RM", "ID client"],
      managerialInterpretation: "Goes sempre letto insieme alla concentration: un portfolio con molti clients può be frammentato; uno con few può be concentrated.",
    },
    p_pontot: {
      title: "Turnover aggregato del portfolio",
      description: "Somma of turnovers of clients gestiti dal RM. È una misura di DIMENSIONE clients, not di value portfolio. For il value vedi 'FX Revenues total'.",
      formula: "Turnover aggregato = Σ Turnover(client i ∈ RM)",
      variables: ["RM", "Turnover (colonna Excel 'Turnover')"],
      assumptions: "Nel jargon CIB italiano 'PON client' è equivalente al turnover. A livello PORTAFOGLIO la size di business si misura forò on FX Revenues (mondo CIB FX). Questo KPI serve only come contesto dimensionale.",
      managerialInterpretation: "Comparison della 'taglia' clients del portfolio. NON usarlo come KPI di performance del RM (for quello usa FX Revenues total).",
    },
    p_ponmed: {
      title: "Turnover average for client",
      description: "Size average of clients del RM (for turnover).",
      formula: "Turnover average = Turnover aggregato / Numero clients",
      managerialInterpretation: "If è very > median, ci are clients very large che alzano la average (skew).",
    },
    p_ponmediano: {
      title: "Turnover median for client",
      description: "Client 'tipico' del portfolio (for turnover), robusto agli outlier.",
      formula: "Turnover median = median(Turnover client)",
      managerialInterpretation: "Indicatore della size tipica del client del RM. Più affidabile della average in caso di few large clients.",
    },
    p_conctop5: {
      title: "Concentration Top 5 on FX Revenues",
      description: "% of RICAVI FX del portfolio generated dai 5 clients più contributors. Sub-label riporta also Top 10 on FX Revenues.",
      formula: "Top5 % FX Revenues = Σ FX Revenues(top5 for revenues) / FX Revenues total × 100",
      variables: ["FX Revenues for client (Total Revenues Cash)", "FX Revenues total portfolio"],
      assumptions: "Misura la concentration del VALORE del portfolio FX (i 5 clients che generate più FX revenues, not i 5 più large for turnover). Only clients FX-active entrano in the classifica.",
      managerialInterpretation: "> 60% = portfolio FX very dipendente da few clients → priorità retention structured e sviluppo del mid-tier. < 30% = portfolio FX ben diversificato → focus on crescita aggregata.",
    },
    p_ricfx: {
      title: "FX Revenues total del portfolio (VALORE PORTAFOGLIO)",
      description: "KPI main del portfolio del RM. Identifica il VALORE del portfolio nel mondo CIB FX.",
      formula: "FX Revenues total = Σ 'Total Revenues Cash - CTV EUR' for every client del RM",
      variables: ["Total Revenues Cash FX"],
      assumptions: "I clients not active on FX contribuiscono 0. Nel file Excel di partenza il campo è NaN for i not active → trattato come 0.",
      managerialInterpretation: "Il vero KPI di performance del RM. All i confronti con altri RM e all le opportunità si costruiscono on questo.",
      commercialActions: "Compare con peer RM (section B): if are sotto la median → focus on attivazione FX of underpenetrated. If are sopra il top quartile → focus on retention e upsell products strutturati.",
    },
    p_ricfxcli: {
      title: "FX Revenues for client",
      description: "FX Revenues average del portfolio (on all i clients, not only active).",
      formula: "FX Revenues / client = FX Revenues total / Numero clients",
      managerialInterpretation: "Confrontalo con la average degli altri RM for capire la 'densità FX' del portfolio.",
    },
    p_rorac: {
      title: "RORAC average del portfolio",
      description: "Average of RORAC estimated of clients del RM (only clients con RORAC calcolabile).",
      assumptions: "RORAC estimated come proxy (vedi card 'RORAC average' del Tab 1). I clients senza FX revenues not rientrano in the average.",
      managerialInterpretation: "Indicatore di qualità della relazione FX del portfolio.",
    },
    p_attivipct: {
      title: "% clients active FX",
      description: "Quota del portfolio che opera FX con la bank.",
      formula: "% active = Clients active FX / Numero clients × 100",
      managerialInterpretation: "La penetration FX del portfolio: confrontala con la average degli altri RM (section B) for capire dove c'è gap di sviluppo.",
    },
    p_sottopct: {
      title: "% clients underpenetrated FX",
      description: "Quota del portfolio not active (o sotto-soglia) on FX.",
      formula: "% sotto = (Clients total − Clients active FX) / Clients total × 100",
      managerialInterpretation: "La 'pipeline grezza' di sviluppo FX. Da incrociare con cross-border e potential for estrarre la pipeline qualificata.",
    },
    p_potalto: {
      title: "Clients potential high/average",
      description: "Numero clients del RM classificati come potential 'High' o 'Average' (= ≥ 4 trigger commerciali active).",
      variables: ["# Trigger Total Active", "FX Revenues"],
      managerialInterpretation: "Pipeline qualificata: are i clients on cui agire prioritariamente.",
    },
    p_rankRic: {
      title: "Ranking · FX Revenues total",
      description: "Posizione del RM rispetto a all gli altri RM del database for FX revenues total.",
      formula: "Posizione = 1 + count(RM con FX Revenues > FX Revenues(RM selezionato))",
      managerialInterpretation: "Più la posizione è low, meglio è. Example: '#3 on 132' = RM very performante.",
    },
    p_rankPen: {
      title: "Ranking · % Penetration FX",
      description: "Posizione del RM for % clients active FX.",
      managerialInterpretation: "Un ranking high on penetration e low on revenues total può segnalare clients small (molti active but con little volume for client).",
    },
    p_rankRorac: {
      title: "Ranking · RORAC average",
      description: "Posizione del RM for RORAC average del portfolio.",
      managerialInterpretation: "Un ranking high on RORAC indica pricing efficace, eventualmente compensa volumes più low.",
    },
    p_oppPort: {
      title: "Opportunità portfolio estimated (€/anno)",
      description:
        "Quanti FX revenues aggiuntivi to the anno il RM può do if il portfolio si allinea ad altri RM on FX Revenues/client. " +
        "Vengono mostrati 3 scenari (median, top quartile, best performer) for give un range completo. " +
        "Il value main è lo scenario TOP QUARTILE.",
      formula:
        "Opportunità(scenario) = max(0, RicavoCli_target − RicavoCli_RM) × N clients RM\n" +
        "dove RicavoCli_target è:\n" +
        "  • Median       = 50° percentile of RM (target conservative)\n" +
        "  • Top quartile  = 75° percentile of RM (target aspirazionale realistico)\n" +
        "  • Best performer= massimo of RM (target teorico massimo)",
      variables: ["FX Revenues / client RM selezionato", "Distribuzione FX Revenues / client di all gli RM", "Numero clients del RM"],
      assumptions:
        "All i target di riferimento are calculated con rimozione outlier (IQR 1.5×) for evitare distorsioni da few RM estremi. " +
        "Il value è 'value at stake' teorico: in pratica una campagna commerciale ben eseguita cattura tipicamente 30-50% del gap estimated in 12 months.",
      managerialInterpretation:
        "Lo scenario top quartile è il riferimento più utile for costruire un piano commerciale ambizioso but raggiungibile. " +
        "Es. if il RM has 60 clients e FX Revenues/client €1k vs top quartile €4k, l'opportunità è (4k − 1k) × 60 = €180k/anno aggiuntivi.",
      suggestedActions: [
        "Definire % di cattura realistica (30-50%) come obiettivo Q1",
        "Trasformare il numero in N clients da attivare/develop for raggiungerlo",
      ],
    },
  };

  // ===================================================================
  // CHART definitions
  // ===================================================================
  const chart = {
    chartTop10: {
      title: "Top 10 clients for FX Revenues",
      description: "Bar chart orizzontale of 10 clients che generate più FX Revenues nel portfolio del RM — are i main contributors al VALORE del portfolio CIB FX.",
      calculation: "Si filter il portfolio sul RM, si tengono only i clients con FX Revenues > 0, si ordina for FX Revenues decrescente e si prendono i primi 10.",
      formula: "Top10 = sort(clients FX-active, by=FX Revenues, desc)[0:10]",
      variables: ["RM", "ID client", "FX Revenues (Total Revenues Cash)", "Turnover (for tooltip)"],
      managerialInterpretation: "Identifica i 'key contributor' FX del RM: i clients la cui perdita avrebbe l'impact più immediato on revenues del RM. Priorità retention.",
      suggestedActions: [
        "Garantire coverage senior e relazione structured on Top 3 contributors FX",
        "Verificare RORAC of Top 10 nel dettaglio (table): contributors large but a low RORAC vanno re-prezzati, not only difesi",
        "Confrontare la concentration of top 10 con quella of peer RM (Tab 2)",
      ],
    },
    chartConcentration: {
      title: "Curva di concentration FX Revenues",
      description: "Mostra quanti clients FX-active servono for raggiungere progressivamente il 100% of FX Revenues del portfolio. È il vero indicatore di concentration del VALORE del portfolio CIB FX.",
      calculation: "I clients del RM con FX Revenues > 0 are sorted for FX Revenues decrescente. For every posizione N si calcola la quota cumulata of FX Revenues total rappresentata dai primi N clients.",
      formula: "FX Revenues cum %(N) = Σ FX Revenues(top N clients FX-active) / FX Revenues total × 100",
      variables: ["Client", "FX Revenues client", "FX Revenues total portfolio"],
      assumptions: "Calculation limitato ai soli clients con FX Revenues > 0 (i underpenetrated / not-FX not entrano in the curva). Il marker 80% indica quanti clients FX-active spiegano l'80% del value.",
      managerialInterpretation: "Curva 'a gomito ripido' (80% raggiunto con < 20% of clients active) = portfolio FX very concentrated → priorità retention on top contributors. Curva piatta = portfolio FX diversificato → focus on volume aggregato.",
      suggestedActions: [
        "Identificare i clients che compongono l'80% of FX Revenues e mettere on they retention structured",
        "If la curva è ripida, develop il mid-tier (clients tra 80% e 95%) for allungare la coda di contribuzione",
        "Confrontare l'inclinazione con quella di peer RM dello stesso BU for capire if il modello è anomalo",
      ],
    },
    chartIndustry: {
      title: "Distribuzione clients for Industry",
      description: "Bar chart orizzontale che mostra quanti clients del portfolio appartengono a ciascun sector (top 8).",
      calculation: "Conteggio clients for industry, top 8 sectors; gli altri raggruppati in 'Altro'.",
      variables: ["Industry"],
      managerialInterpretation: "Indica la specializzazione sectoral del portfolio. Una forte verticalità on 1-2 sectors richiede team dedicati di product.",
    },
    chartCluster: {
      title: "Distribuzione for cluster commerciale",
      description: "Donut chart of cluster commerciali (Ambition, Top Client, No Cluster, ecc.).",
      calculation: "Conteggio clients for cluster.",
      variables: ["Cluster Commerciale"],
      managerialInterpretation: "Mix qualitativo del portfolio: high % di 'Top Client' e 'Ambition' indicano portfolio di high value strategico.",
    },
    chartScatter: {
      title: "Turnover vs FX Revenues",
      description: "Scatter plot in scala log-log: every punto è un client, posizionato for Turnover (x) e FX Revenues (y), separato for active/not active FX.",
      calculation: "Plot log-log on all i clients del RM. Size del marker proporzionale al cross-border. Colore in base allo been FX.",
      variables: ["Turnover", "FX Revenues", "CrossBorder", "Active FX"],
      managerialInterpretation: "Quadrante 'high Turnover / low FX revenues' = clients underpenetrated (in low a destra). Quadrante 'high Turnover / high FX revenues' = clients già ben sviluppati.",
      suggestedActions: [
        "Focalizzare l'action commerciale FX on clients in high a sinistra del chart",
      ],
    },
    chartHeatmap: {
      title: "Heatmap potential × penetration FX",
      description: "Matrice 4×4 che incrocia il potential commerciale del client con il numero di products FX già active.",
      calculation: "For every client, si calcolano (a) il potential Trascurabile/Low/Average/High, (b) il numero di products FX active (0/1/2/3+). Le celle contano i clients in every combinazione.",
      variables: ["Potential", "Num products FX active"],
      managerialInterpretation: "Le celle in high a destra (High potential + 0 products) are target priority di sviluppo greenfield. Le celle in low a destra (High potential + 3+ products) are target di retention structured.",
    },
    chartTrend: {
      title: "Trend FX revenues YoY",
      description: "Comparison FX revenues anno corrente vs anno precedente del portfolio.",
      calculation: "Anno precedente estimated come FX Revenues correnti − Delta FX YoY sommati on everything il portfolio.",
      formula: "FX Revenues(t-1) = FX Revenues(t) − Σ Delta FX YoY",
      variables: ["FX Revenues corrente", "Delta FX YoY"],
      assumptions: "Estimate YoY semplificata: il file not contiene la serie storica completa.",
      managerialInterpretation: "Pendenza positiva forte = portfolio in crescita; pendenza piatta o negativa = serve action commerciale.",
    },
    chartProdMix: {
      title: "Mix products FX on clients active",
      description: "Quanti clients active FX usano ciascuno of 4 products (SPOT / FWD / FXS / DCS).",
      calculation: "Conteggio of clients active FX che have il flag 'Has [product]' = TRUE.",
      variables: ["Has SPOT", "Has FWD", "Has FXS", "Has DCS"],
      managerialInterpretation: "Sproporzione SPOT >> FWD = scarsa cultura hedging tra i clients; opportunità di education + cross-selling.",
    },

    // ---------- TAB 2 ----------
    chartBalance: {
      title: "Balance giornaliero",
      description: "Andamento giornaliero del balance di conto nel period analysed.",
      calculation: "Costruzione della serie giornaliera del balance cumulando inflows e outflows a partire dal balance iniziale estimated.",
      formula: "balance(d) = balance(d-1) + inflows(d) − |outflows(d)|",
      variables: ["Data transaction", "Amount transaction"],
      assumptions: "Balance iniziale estimated a 320.000 € if il file not lo contiene esplicitamente.",
      managerialInterpretation: "Linea piatta vicino a zero = treasury smoothed (cash pooling intenso). Linea volatile = liquidità not gestita. Linee sotto zero = sconfino.",
    },
    chartInOut: {
      title: "Inflows vs Outflows (monthly)",
      description: "Bar chart che compare inflows (positive) e outflows (negative) aggregate for month.",
      calculation: "Aggregazione for anno-month di all i transactions, separati for segno.",
      variables: ["Data transaction", "Amount transaction"],
      managerialInterpretation: "Permette di vedere stagionalità e months 'critici' (outflows >> inflows).",
    },
    chartWaterfall: {
      title: "Waterfall: balance iniziale → inflows → outflows → balance finale",
      description: "Visualizzazione cascading of the evoluzione del balance nel period.",
      calculation: "Quattro barre: balance iniziale (base), inflows (incremento), outflows (decremento), balance finale (base).",
      variables: ["Balance iniziale", "Total inflows", "Total outflows", "Balance finale"],
      managerialInterpretation: "Comunicazione immediata della 'storia' del period: capisco a colpo d'occhio if il client has generated o consumato cassa.",
    },
    chartCalendar: {
      title: "Calendar heatmap transactions",
      description: "Heatmap a calendario che colora every day in base al numero di transactions.",
      calculation: "Conteggio transactions for every day del period.",
      variables: ["Data transaction"],
      managerialInterpretation: "Permette di identificare days 'hot' (fine month, scadenze fiscali) e propose payment runs schedulati.",
    },
    chartTopIn: {
      title: "Top counterparties in entrata",
      description: "Le 8 counterparties che più have contribuito agli inflows del period.",
      calculation: "Aggregazione of inflows for counterparty, ordinamento decrescente, top 8.",
      variables: ["Counterparty", "Amount entrata"],
      managerialInterpretation: "Concentration on few clients = dipendenza commerciale. For gli inflows internazionali è also segnale FX rilevante.",
    },
    chartTopOut: {
      title: "Top suppliers in uscita",
      description: "Gli 8 suppliers/categorie che più have assorbito cassa nel period.",
      calculation: "Aggregazione of outflows for counterparty, ordinamento for value assoluto decrescente, top 8.",
      variables: ["Counterparty", "Amount uscita"],
      managerialInterpretation: "I top suppliers are leve di reverse factoring e supply chain finance. If in the lista compaiono suppliers esteri = trigger FX/trade finance.",
    },

    // ---------- TAB 3 ----------
    // ---------- TAB 4 chart ----------
    p_chBenchRic: {
      title: "Benchmark · FX Revenues for client",
      description: "Compare il value di FX Revenues for client del RM selezionato con: average degli altri RM, top quartile (75° percentile) e best performer.",
      formula: "FX Revenues / client = FX Revenues total del portfolio / Numero clients",
      managerialInterpretation: "Indica la 'densità FX' del portfolio. Sotto la average = potential di sviluppo client for client.",
    },
    p_chBenchPen: {
      title: "Benchmark · % Penetration FX",
      description: "Comparison della quota di clients active FX (almeno un product active) sul total clients.",
      formula: "% Penetration = Clients active FX / Numero total clients × 100",
      managerialInterpretation: "Misura quanti clients del portfolio are già monetizzati on FX. Sotto la average = pipeline grezza ampia.",
    },
    p_chBenchRorac: {
      title: "Benchmark · RORAC average",
      description: "RORAC average of clients del RM (only clients con RORAC stimabile) confrontato con altri RM.",
      assumptions: "RORAC estimated come proxy (FX Revenues / capitale assorbito estimated).",
      managerialInterpretation: "Misura la redditività della relazione FX. Sotto la average = pricing inefficace o mix product little profittevole.",
    },
    p_chBenchYield: {
      title: "Benchmark · FX Revenues / Turnover",
      description: "'Yield' del portfolio: quanti euro di FX revenues si estraggono for every euro di Turnover. Espresso in for thousand (‰).",
      formula: "Yield ‰ = FX Revenues / Turnover × 1000",
      managerialInterpretation: "Indipendente from the size del portfolio: misura quanto bene il RM 'estrae value FX' dal proprio book. Sotto la average = mix client o execution sub-ottimale.",
    },
    p_chOppMap: {
      title: "Map opportunità clients",
      description: "Scatter del portfolio: every punto è un client, posizionato for Turnover (x) e FX Revenues (y), colorato for cluster commerciale e dimensionato for potential.",
      managerialInterpretation: "I cluster 'Priority FX' e 'Cross-selling' in low a destra (Turnover high, FX Revenues low) are i target di sviluppo main.",
    },
    p_chFunnel: {
      title: "Funnel commerciale del portfolio",
      description: "Pipeline dai clients total → con potential → priority → da contattare subito → ad high impact.",
      calculation: "Filters progressivi: total clients → con cross-border > 0 → con almeno 4 trigger active → priorità High + effort Low/Average → impact estimated > soglia.",
      managerialInterpretation: "Definisce la pipeline operativa del RM: from the high verso il low every step richiede larger qualificazione.",
    },
    p_chConc: {
      title: "Curva di concentration FX Revenues",
      description: "Mostra la concentration del VALORE del portfolio del RM: quanti clients FX-active generate l'80% of FX Revenues. Stessa logica del Tab 1.",
      formula: "FX Revenues cum %(N) = Σ FX Revenues(top N FX-active) / FX Revenues total × 100",
      assumptions: "Only clients con FX Revenues > 0. Sotto-penetrati esclusi (are pipeline, not value attuale).",
      managerialInterpretation: "Curva ripida → portfolio FX dipende da few clients, priorità retention. Curva piatta → portfolio diversificato, focus on crescita aggregata. Compare l'inclinazione con peer RM.",
    },
    p_chRank: {
      title: "Ranking RM for % Penetration FX",
      description: "Distribuzione di all gli RM sorted for % penetration FX, con il RM selezionato evidenziato.",
      managerialInterpretation: "Permette di capire if il RM è in 'tail performance' (in fondo) o tra i performer top.",
    },

    peerBenchRobust: {
      title: "Note sul benchmark peer del client",
      description: "Le statistiche of peer (average, median FX revenues, products, RORAC, coverage) are calculated con rimozione outlier IQR 1.5× for be più robuste.",
      calculation: "For every metrica si calcolano Q1 e Q3, si esclude every peer fuori da [Q1−1.5·IQR, Q3+1.5·IQR]. On < 8 peer il filter not si active.",
      managerialInterpretation: "Garantisce che un only peer estremo not distorca la rappresentazione del 'client tipo' del sector/band di turnover.",
    },

    chartPeerRadar: {
      title: "Radar client vs median peer",
      description: "Comparison multidimensionale tra il client e la median of suoi peer on 6 assi: FX Revenues, Products FX, RORAC, Coverage, Volume FX, Cross-Border.",
      calculation: "For every asse: value client vs median of peer (clients dello stesso sector e band di turnover). All i values are normalizzati 0-100 sul massimo of due.",
      variables: ["FX Revenues", "N products FX", "RORAC", "Coverage FX", "Volume FX", "CrossBorder"],
      assumptions: "Peer group = clients stesso sector + stessa band di turnover (almeno 10 peer, altrimenti only sector).",
      managerialInterpretation: "Area client più small della median peer = sottopenetrazione. Le 'punte' della median peer che il client not raggiunge are i gap commerciali specifici.",
      suggestedActions: [
        "Usare i gap on singoli assi (Products, Coverage) come argomenti specifici di pitch",
      ],
    },
  };

  // ===================================================================
  // TABLES & SECTIONS
  // ===================================================================
  const table = {
    tblClients: {
      title: "Table clients del portfolio",
      description: "Anagrafica analitica di all i clients del RM selezionato con KPI fondamentali e link al Tab 3.",
      calculation: "Una riga for client; campi calculated: Turnover, FX Revenues, Volume FX, Numero products FX, RORAC estimated, Numero trigger, Potential commerciale.",
      variables: ["All i campi del client"],
      managerialInterpretation: "Strumento operativo di drill-down. Usare i filters (Only active FX / Sotto-penetrati / Potential high / RORAC sotto soglia) for costruire liste di lavoro.",
      suggestedActions: [
        "Filter 'Sotto-penetrati' → estrai lista di clients for campagna FX Forward",
        "Filter 'RORAC sotto soglia' → estrai lista for pricing review",
        "Click sul pulsante '→ Tab 3' di una riga for generare il piano client",
      ],
    },
    tblInflows: {
      title: "Section B · Main inflows ricorrenti",
      description: "Table of counterparties che have pagato il client in modo ricorrente nel period.",
      calculation: "Aggregazione transactions for counterparty (only inflows); frequency dedotta from the median degli intervalli temporali tra transactions. Una counterparty è 'ricorrente' if has ≥ 4 transactions con intervallo average weekly/quindicinale/monthly.",
      variables: ["Counterparty", "Data", "Amount", "Categoria"],
      managerialInterpretation: "Le 'notes' automatiche (Factoring, Client internazionale strategico, high frequency, high dipendenza) indicano dove c'è opportunità FX, trade finance o credit insurance.",
      suggestedActions: [
        "If compare Factoring con quota > 12% degli inflows: revisione pricing factoring",
        "If compare client internazionale ricorrente: FX Forward dedicato",
      ],
    },
    tblOutflows: {
      title: "Section C · Main suppliers e outflows",
      description: "Table of counterparties che have ricevuto payments dal client, categorizzate for macro-area.",
      calculation: "Classificazione automatica della counterparty/description tramite keyword (es. 'maersk' → Trasporti, 'F24' → Taxes).",
      variables: ["Counterparty", "Categoria (Trasporti/Logistica/Terminal/Leasing/Finanziario/Servizi/F24/Commissioni/Personale)"],
      managerialInterpretation: "Aiuta a costruire il profilo operativo del client. La presenza di suppliers esteri active l'opportunità FX cross-border; la presenza di leasing/F24 active l'opportunità di payments programmati.",
    },
    tblAnomalies: {
      title: "Section D · Anomalies nei cash flow",
      description: "Pattern atipici rilevati nei transactions tramite rule-based detection.",
      calculation: "8 regole indipendenti (uso massivo factoring, cash pooling intenso, saldi negativi, commissioni ripetute, concentration fine month, dipendenza pagatori, transactions estero, peaks liquidità not remunerata). Every regola has una soglia e produce 0 o 1 anomaly con severità.",
      variables: ["Categoria counterparty", "Frequency", "Amounts", "Balance giornaliero"],
      managerialInterpretation: "Every anomaly è an opportunità mascherata: trasformarla in an action commerciale (vedi Section E).",
    },
    tblOpportunities: {
      title: "Section E · Opportunità commerciali GTB/FX",
      description: "Cards con le opportunità commerciali derivate dalle anomalies e dai pattern osservati in the statement conto.",
      calculation: "Mapping dalle anomalies + pattern ai products GTB/FX della bank: every opportunità has area, razionale data-driven, product suggerito, priorità e impact estimated on RORAC.",
      variables: ["Anomalies rilevate", "Categorie counterparties", "Pattern temporali"],
      managerialInterpretation: "Are le 'actions concrete' che il RM può portare al client la mattina dopo. Ordinate for priorità.",
    },
    p_tblBench: {
      title: "Table benchmark KPI vs altri RM",
      description: "Comparison numerico tra il RM e gli altri on main KPI (FX Revenues total, FX Revenues/client, % active FX, RORAC average, FX Revenues/Turnover, % underpenetrated).",
      calculation: "For every KPI: value RM, average altri RM, top quartile (75° percentile), best performer (massimo). Il gap è valore_RM − media_altri.",
      managerialInterpretation: "Lo purpose è capire DOVE il RM è dietro e di QUANTO. Gap negativo = punto di miglioramento prioritario.",
    },
    p_tblTop: {
      title: "Top clients priority",
      description: "Lista of clients del RM sorted for priorità commerciale.",
      calculation: "Score = w1 × potential + w2 × gap vs peer + w3 × size (Turnover). I top 12 vengono mostrati con cluster e action suggerita.",
      managerialInterpretation: "Pipeline operativa: chi call for primo.",
      suggestedActions: ["Schedulare contatto entro 5 days on top 5"],
    },
    p_tblSuggestions: {
      title: "Insights commerciali di portfolio",
      description: "Insights aggregati for cluster di clients, not for singolo client.",
      calculation: "Every insight aggrega 1-N clients del portfolio che condividono lo stesso pattern (es. 'underpenetrated con cross-border').",
      managerialInterpretation: "Are mosse di portfolio, not actions singole. Vanno gestite come 'campagne' commerciali con timeline e ownership.",
    },

    tblSuggestions: {
      title: "Section C · Insights commerciali del client",
      description: "Cards con i insights specifici for il client selezionato, prioritizzati for impact on RORAC.",
      calculation: "Generati combinando profilo client, trigger active, peer benchmarking e (if disponibile) l'analisi of the statement conto del Tab 2.",
      variables: ["Profilo client", "Peer median", "Trigger active", "Eventuale analisi cash flow"],
      managerialInterpretation: "Every card has: razionale data-driven, evidence specifica, comparison peer, impact RORAC, effort commerciale, priorità, prossima action. È il 'playbook' del meeting client.",
      suggestedActions: [
        "Click on the card for la explanation di dettaglio",
        "Usare la chat agent in low for ricalibrare i insights (conservative, aggressive, focus FWD, ecc.)",
      ],
    },
  };

  const section = {
    sectionProfile: {
      title: "Section A · Profilo client",
      description: "Anagrafica e KPI fondamentali del client selezionato.",
      managerialInterpretation: "È la 'scheda client' di apertura: everything ciò che serve for un primo briefing operativo.",
    },
    sectionPeer: {
      title: "Section B · Peer benchmarking",
      description: "Comparison sistematico del client con i suoi peer (stesso sector e band di turnover) on are sizes FX.",
      calculation: "Peer = clients stesso sector + stessa band di turnover (almeno 10 elementi, fallback al only sector).",
      managerialInterpretation: "Standard di comparison oggettivo for costruire il pitch al client: 'i tuoi peer fanno X, tu are a Y'.",
    },
    stratPre: {
      title: "Strategy commerciale iniziale (pre-chat)",
      description: "Piano d'action automatico generated a partire dai insights commerciali priority.",
      calculation: "Prende i top 4 insights for priorità e li trasforma in step azionabili.",
      managerialInterpretation: "È la 'baseline strategy' prima di qualunque interazione con la chat. Serve da punto di partenza for il pitch.",
    },
    stratPost: {
      title: "Strategy commerciale aggiornata (post-chat)",
      description: "Strategy ricalibrata in tempo reale dopo le interazioni del RM con la chat agent.",
      calculation: "L'agent interpreta le richieste del RM (es. 'più conservative', 'quick win', 'focus forward') e riordina/filter i insights coerentemente. La versione (v1, v2, …) aumenta ad every interazione rilevante.",
      managerialInterpretation: "Permette di adattare la strategy alle preferenze del RM o alle peculiarità del client in tempo reale.",
      suggestedActions: [
        "Chiedere to the agent: 'rendi più conservative', 'only quick win', 'focus forward', 'come miglioro il RORAC senza più risk'",
      ],
    },
    p_sectionProfile: {
      title: "Section A · Profilo portfolio RM",
      description: "KPI sintetici del portfolio del Relationship Manager selezionato.",
      managerialInterpretation: "Open con la size (Turnover aggregato, # clients) e con la performance FX (FX Revenues, % active, RORAC). Are i numeri di apertura di qualunque conversazione on questo RM.",
    },
    p_sectionBench: {
      title: "Section B · Benchmark vs altri RM",
      description: "Comparison sistematico del RM con all gli altri RM del database on 6+ KPI.",
      calculation:
        "For every KPI: si calcolano average, top quartile (75° percentile) e best performer on all gli RM (escluso il selezionato).\n" +
        "Prima del calculation, si rimuovono gli outlier con metodo IQR (Tukey fences) a soglia k = 1.5: " +
        "vengono esclusi i values sotto Q1 − 1.5·IQR e sopra Q3 + 1.5·IQR. " +
        "Questo evita che few RM con performance estreme (positive o negative) drogano average e 'best performer'.\n" +
        "If il campione has less di 8 RM, il filter not si applica.\n" +
        "Il ranking del RM è instead calculated on TUTTI gli RM (gli outlier not vengono nascosti dal ranking).",
      managerialInterpretation: "Lo purpose è identificare i gap relativi a un benchmark robusto: dove il RM sta sotto average (esclusi outlier) è prioritario for piano di miglioramento.",
    },
    p_sectionClusters: {
      title: "Section C · Cluster opportunità",
      description: "Segmentazione of clients del RM in 6 cluster commerciali.",
      calculation:
        "1. Priority FX: Turnover high + FX Revenues low + potential high (= upside FX più rapido)\n" +
        "2. Repricing: high operatività FX (volumes/contratti) but RORAC low\n" +
        "3. Cross-selling: few products FX vs median peer\n" +
        "4. Defend: top 5 for RICAVI FX (key contributor da retentare)\n" +
        "5. Dormienti: Turnover significativo but FX Revenues ≈ 0 (operano FX con altre banks)\n" +
        "6. Low priorità: all gli altri (no upside FX evidente)",
      managerialInterpretation: "Every cluster has una 'mossa' commerciale dedicata. Lavorare for cluster anziché for singolo client moltiplica l'effort.",
      suggestedActions: ["Iniziare da Priority + Repricing (impact rapido), poi Cross-selling + Dormienti (sviluppo), poi Defend (retention)"],
    },
    p_stratPre: {
      title: "Strategy portfolio iniziale (pre-chat)",
      description: "Piano d'action automatico generated from the analisi del portfolio e dal benchmarking RM.",
      calculation: "Si selezionano i top 4-5 insights di portfolio for priorità e impact e li si trasforma in step azionabili settimanali.",
      managerialInterpretation: "Baseline strategy: punto di partenza prima della conversazione con l'agent.",
    },
    p_stratPost: {
      title: "Strategy portfolio aggiornata (post-chat)",
      description: "Strategy ricalibrata in real-time dopo le interazioni con l'agent commerciale.",
      managerialInterpretation: "L'agent interpreta richieste libere (più aggressive, quick win, focus FWD, agenda week, reduce concentration, email al manager) e aggiorna il piano coerentemente.",
      suggestedActions: ["Example richieste utili: 'Quali 10 clients I must call', 'Preparami una campagna FX Forward', 'Agenda 5 days', 'Riduci la concentration', 'Dove sto lasciando money sul tavolo'"],
    },
    p_chatAgent: {
      title: "Chat Agent commerciale · Portfolio",
      description: "Sparring partner conversazionale che ragiona on the intero portfolio del RM (not sul singolo client).",
      calculation: "Considera: data portfolio RM, comparison con all gli altri RM, ranking, cluster clients, concentration, insights aggregati, storico conversazione.",
      managerialInterpretation: "Scrivere liberamente come si farebbe con un collega senior che conosce il portfolio. L'agent compone answers ad-hoc (no template fissi) e aggiorna la strategy post-chat.",
      assumptions: "Fallback rule-based con answers composite (opener + analisi + closing question). Pronto a be collegato a un LLM reale via /api/portfolio-strategy-chat (vedi commenti nel codice).",
    },

    chatAgent: {
      title: "Chat Agent commerciale CIB",
      description: "Assistente conversazionale specializzato on FX e GTB che usa all i data della dashboard.",
      calculation: "L'agent considera (1) data client selezionato, (2) portfolio del RM, (3) peer benchmarking, (4) insights commerciali generati, (5) analisi cash flow del Tab 2 if loaded, (6) storico della conversazione corrente.",
      managerialInterpretation: "Si può write liberamente: questions di prioritizzazione, richieste di output (email, script di call), ricalibrazioni di strategy. Every messaggio rilevante aggiorna la 'Strategy post-chat' sopra.",
      assumptions: "Not inventa numeri: if un given missing, lo declares esplicitamente. È un fallback rule-based ricco; il prompt è progettato for be collegato a un LLM reale in futuro senza modificare la UI.",
      suggestedActions: [
        "Examples di prompt: 'Quale product FX I must propose for primo?', 'Preparami una email for il CFO', 'Focus only on quick win', 'Quali peer stai usando?'",
        "Reset → clear la conversazione e riparti from the strategy iniziale",
      ],
      notes: "La chat ricorda il contesto della sessione: if prima chiedi 'rendi più conservative' e poi 'write me la email', la email rifletterà il tono conservative.",
    },
  };

  // ===================================================================
  // SUGGESTION / OPPORTUNITY (for dettaglio singolo)
  // ===================================================================
  const suggestion = {
    suggestionDetail: (s) => ({
      title: s.title || s.opportunita || "Insight",
      description: s.razionale || s.description || "—",
      calculation: "Generated combinando i data del client, i trigger commerciali active, il comparison con i peer e (if disponibile) l'analisi of the statement conto.",
      formula: null,
      variables: ["Profilo client", "Trigger commerciali", "Peer median", "Cash flow"],
      managerialInterpretation:
        (s.evidence ? `Evidence data: ${s.evidence}\n\n` : "") +
        (s.peer ? `Posizionamento peer: ${s.peer}\n\n` : "") +
        (s.impattoRorac ? `Impact estimated on RORAC: ${s.impattoRorac}\n` : "") +
        (s.effort ? `Effort commerciale: ${s.effort}\n` : "") +
        (s.priorita ? `Priorità: ${s.priorita}` : ""),
      suggestedActions: s.prossimaAzione ? [s.prossimaAzione] : [],
      notes: s.product ? `Product proposed: ${s.product}` : null,
    }),
  };

  return { kpi, chart, table, section, suggestion };
})();
