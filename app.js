(() => {
  'use strict';

  // =========================================================================
  // Default State & Constraints
  // =========================================================================
  const DEFAULTS = {
    tab: 'joiners',
    projectCost: 60000,
    numFounders: 12,
    totalApartments: 69,

    // Tab 1: Joiners payback
    t1JoinerFee: 2500,
    t1JoinersPerYear: 6,
    t1CompMode: 'fixed', // 'none' | 'fixed' | 'interest'
    t1FixedComp: 250,
    t1AnnualRate: 5,

    // Tab 2: Monthly committee payback
    t2TargetShare: 2500,
    t2MonthlyPayback: 100,
    t2CompMode: 'interest', // 'none' | 'fixed' | 'interest'
    t2FixedComp: 250,
    t2AnnualRate: 5,

    // Tab 3: Hybrid (Setup fund + Founders)
    t3SetupFundPerApt: 500,
    t3JoinerFee: 2500,
    t3JoinersPerYear: 6,
    t3CompMode: 'fixed', // 'none' | 'fixed' | 'interest'
    t3FixedComp: 250,
    t3AnnualRate: 5,
  };

  const BOUNDS = {
    projectCost: { min: 30000, max: 150000, step: 5000 },
    numFounders: { min: 5, max: 30, step: 1 },
    totalApartments: { min: 10, max: 300, step: 1 },

    t1JoinerFee: { min: 1000, max: 6000, step: 250 },
    t1JoinersPerYear: { min: 1, max: 15, step: 1 },
    t1FixedComp: { min: 0, max: 1000, step: 50 },
    t1AnnualRate: { min: 0, max: 15, step: 0.5 },

    t2TargetShare: { min: 1000, max: 6000, step: 250 },
    t2MonthlyPayback: { min: 50, max: 500, step: 25 },
    t2FixedComp: { min: 0, max: 1000, step: 50 },
    t2AnnualRate: { min: 0, max: 15, step: 0.5 },

    t3SetupFundPerApt: { min: 0, max: 1500, step: 50 },
    t3JoinerFee: { min: 1000, max: 6000, step: 250 },
    t3JoinersPerYear: { min: 1, max: 15, step: 1 },
    t3FixedComp: { min: 0, max: 1000, step: 50 },
    t3AnnualRate: { min: 0, max: 15, step: 0.5 },
  };

  // Compact query param keys for short, WhatsApp-friendly share URLs
  const URL_KEYS = {
    tab: 'tab',
    projectCost: 'cost',
    numFounders: 'f',
    totalApartments: 'apts',

    t1JoinerFee: 't1_jf',
    t1JoinersPerYear: 't1_jpy',
    t1CompMode: 't1_cm',
    t1FixedComp: 't1_fc',
    t1AnnualRate: 't1_ar',

    t2TargetShare: 't2_ts',
    t2MonthlyPayback: 't2_mp',
    t2CompMode: 't2_cm',
    t2FixedComp: 't2_fc',
    t2AnnualRate: 't2_ar',

    t3SetupFundPerApt: 't3_sf',
    t3JoinerFee: 't3_jf',
    t3JoinersPerYear: 't3_jpy',
    t3CompMode: 't3_cm',
    t3FixedComp: 't3_fc',
    t3AnnualRate: 't3_ar',
  };

  const VALID_TABS = new Set(['joiners', 'committee', 'hybrid']);
  const VALID_COMP = new Set(['none', 'fixed', 'interest']);

  let state = { ...DEFAULTS };

  // Chart.js instances
  const charts = {
    joiners: null,
    committee: null,
    hybrid: null,
  };

  // =========================================================================
  // Formatting Helpers
  // =========================================================================
  const intFmt = new Intl.NumberFormat('he-IL', { maximumFractionDigits: 0 });
  const decFmt = new Intl.NumberFormat('he-IL', { maximumFractionDigits: 1 });

  /**
   * Formats a number as NIS with thousands separator.
   * Uses explicit LRM so negative and currency signs always render predictably in RTL.
   */
  function formatNIS(value) {
    if (!Number.isFinite(value)) return '—';
    const rounded = Math.round(value);
    if (rounded < 0) {
      return `\u2066-₪${intFmt.format(Math.abs(rounded))}\u2069`;
    }
    return `\u2066₪${intFmt.format(rounded)}\u2069`;
  }

  function formatYears(months) {
    if (months <= 0) return 'מיידי';
    const years = months / 12;
    if (years < 1) return `פחות משנה`;
    return `כ-${decFmt.format(years)} שנים`;
  }

  function clamp(val, min, max) {
    return Math.min(max, Math.max(min, val));
  }

  function parseBoundedNumber(raw, key) {
    const num = Number(raw);
    if (!Number.isFinite(num)) return DEFAULTS[key];
    const b = BOUNDS[key];
    return b ? clamp(num, b.min, b.max) : num;
  }

  // =========================================================================
  // URL State Encode / Decode
  // =========================================================================
  function loadStateFromURL() {
    const params = new URLSearchParams(window.location.search);
    if ([...params.keys()].length === 0) return;

    const next = { ...DEFAULTS };
    for (const [stateKey, paramKey] of Object.entries(URL_KEYS)) {
      if (!params.has(paramKey)) continue;
      const raw = params.get(paramKey);
      if (stateKey === 'tab') {
        if (VALID_TABS.has(raw)) next.tab = raw;
      } else if (stateKey.endsWith('CompMode')) {
        if (VALID_COMP.has(raw)) next[stateKey] = raw;
      } else {
        next[stateKey] = parseBoundedNumber(raw, stateKey);
      }
    }
    state = next;
  }

  function buildShareURL() {
    const params = new URLSearchParams();
    for (const [stateKey, paramKey] of Object.entries(URL_KEYS)) {
      params.set(paramKey, String(state[stateKey]));
    }
    const url = new URL(window.location.href);
    url.search = params.toString();
    url.hash = '';
    return url.toString();
  }

  // =========================================================================
  // Slider Track Visual Fill (RTL aware)
  // =========================================================================
  function updateRangeVisual(rangeEl) {
    if (!rangeEl) return;
    const min = Number(rangeEl.min);
    const max = Number(rangeEl.max);
    const val = Number(rangeEl.value);
    const pct = max > min ? ((val - min) / (max - min)) * 100 : 0;
    // In dir="rtl", sliders start at the right edge and grow toward the left
    rangeEl.style.background = `linear-gradient(to left, #059669 0%, #059669 ${pct}%, #e2e8f0 ${pct}%, #e2e8f0 100%)`;
  }

  // =========================================================================
  // Input Bindings
  // =========================================================================
  const INPUT_BINDINGS = [
    { key: 'projectCost', rangeId: 'projectCost-range', numId: 'projectCost-num' },
    { key: 'numFounders', rangeId: 'numFounders-range', numId: 'numFounders-num' },
    { key: 'totalApartments', rangeId: null, numId: 'totalApartments-num' },

    { key: 't1JoinerFee', rangeId: 't1-joinerFee-range', numId: 't1-joinerFee-num' },
    { key: 't1JoinersPerYear', rangeId: 't1-joinersPerYear-range', numId: 't1-joinersPerYear-num' },
    { key: 't1FixedComp', rangeId: 't1-fixedComp-range', numId: 't1-fixedComp-num' },
    { key: 't1AnnualRate', rangeId: 't1-annualRate-range', numId: 't1-annualRate-num' },

    { key: 't2TargetShare', rangeId: 't2-targetShare-range', numId: 't2-targetShare-num' },
    { key: 't2MonthlyPayback', rangeId: 't2-monthlyPayback-range', numId: 't2-monthlyPayback-num' },
    { key: 't2FixedComp', rangeId: 't2-fixedComp-range', numId: 't2-fixedComp-num' },
    { key: 't2AnnualRate', rangeId: 't2-annualRate-range', numId: 't2-annualRate-num' },

    { key: 't3SetupFundPerApt', rangeId: 't3-setupFundPerApt-range', numId: 't3-setupFundPerApt-num' },
    { key: 't3JoinerFee', rangeId: 't3-joinerFee-range', numId: 't3-joinerFee-num' },
    { key: 't3JoinersPerYear', rangeId: 't3-joinersPerYear-range', numId: 't3-joinersPerYear-num' },
    { key: 't3FixedComp', rangeId: 't3-fixedComp-range', numId: 't3-fixedComp-num' },
    { key: 't3AnnualRate', rangeId: 't3-annualRate-range', numId: 't3-annualRate-num' },
  ];

  function syncControlsFromState() {
    for (const b of INPUT_BINDINGS) {
      const val = state[b.key];
      const numEl = document.getElementById(b.numId);
      if (numEl && document.activeElement !== numEl) {
        numEl.value = val;
      }
      if (b.rangeId) {
        const rangeEl = document.getElementById(b.rangeId);
        if (rangeEl) {
          rangeEl.value = clamp(val, Number(rangeEl.min), Number(rangeEl.max));
          updateRangeVisual(rangeEl);
        }
      }
    }

    syncCompToggleUI('t1', state.t1CompMode);
    syncCompToggleUI('t2', state.t2CompMode);
    syncCompToggleUI('t3', state.t3CompMode);
    syncTabUI(state.tab);
  }

  function syncCompToggleUI(prefix, mode) {
    document.querySelectorAll(`.comp-btn[data-tab="${prefix}"]`).forEach((btn) => {
      const isActive = btn.dataset.comp === mode;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-pressed', String(isActive));
    });
    const fixedWrap = document.getElementById(`${prefix}-comp-fixed-wrap`);
    const interestWrap = document.getElementById(`${prefix}-comp-interest-wrap`);
    if (fixedWrap) fixedWrap.classList.toggle('hidden', mode !== 'fixed');
    if (interestWrap) interestWrap.classList.toggle('hidden', mode !== 'interest');
  }

  function syncTabUI(activeTab) {
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      const isActive = btn.dataset.tab === activeTab;
      btn.classList.toggle('active', isActive);
      btn.classList.toggle('font-bold', isActive);
      btn.classList.toggle('font-semibold', !isActive);
      btn.setAttribute('aria-selected', String(isActive));
    });

    ['joiners', 'committee', 'hybrid'].forEach((tab) => {
      const panel = document.getElementById(`panel-${tab}`);
      if (panel) panel.classList.toggle('hidden', tab !== activeTab);
    });
  }

  function bindAllEvents() {
    // Synced sliders & numeric inputs
    for (const b of INPUT_BINDINGS) {
      const numEl = document.getElementById(b.numId);
      const rangeEl = b.rangeId ? document.getElementById(b.rangeId) : null;

      if (rangeEl) {
        rangeEl.addEventListener('input', () => {
          const val = Number(rangeEl.value);
          state[b.key] = val;
          if (numEl) numEl.value = val;
          updateRangeVisual(rangeEl);
          recalculateAll();
        });
      }

      if (numEl) {
        numEl.addEventListener('input', () => {
          if (numEl.value === '') return;
          const parsed = Number(numEl.value);
          if (!Number.isFinite(parsed)) return;
          const bounds = BOUNDS[b.key];
          // Allow typing intermediate values smoothly, clamp for calculation
          state[b.key] = clamp(parsed, bounds.min, bounds.max);
          if (rangeEl) {
            rangeEl.value = state[b.key];
            updateRangeVisual(rangeEl);
          }
          recalculateAll();
        });

        numEl.addEventListener('blur', () => {
          const parsed = parseBoundedNumber(numEl.value, b.key);
          state[b.key] = parsed;
          numEl.value = parsed;
          if (rangeEl) {
            rangeEl.value = parsed;
            updateRangeVisual(rangeEl);
          }
          recalculateAll();
        });
      }
    }

    // Main tab buttons
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextTab = btn.dataset.tab;
        if (!VALID_TABS.has(nextTab)) return;
        state.tab = nextTab;
        syncTabUI(nextTab);
        // Render/resize visible chart cleanly after panel becomes visible
        requestAnimationFrame(() => {
          recalculateAll();
          if (charts[nextTab]) {
            charts[nextTab].resize();
            charts[nextTab].update('none');
          }
        });
      });
    });

    // 3-way compensation toggles
    document.querySelectorAll('.comp-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const prefix = btn.dataset.tab;
        const mode = btn.dataset.comp;
        if (!VALID_COMP.has(mode)) return;
        state[`${prefix}CompMode`] = mode;
        syncCompToggleUI(prefix, mode);
        recalculateAll();
      });
    });

    // Share button
    const shareBtn = document.getElementById('btn-share');
    if (shareBtn) {
      shareBtn.addEventListener('click', handleShareClick);
    }

    // Reset button
    const resetBtn = document.getElementById('btn-reset');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        const currentTab = state.tab;
        state = { ...DEFAULTS, tab: currentTab };
        syncControlsFromState();
        recalculateAll();
        // Clean URL query params on reset
        const cleanUrl = new URL(window.location.href);
        cleanUrl.search = '';
        window.history.replaceState({}, '', cleanUrl.toString());
        showToast('הערכים אופסו לברירת המחדל.');
      });
    }
  }

  // =========================================================================
  // Share & Toast UX
  // =========================================================================
  let toastTimer = null;
  function showToast(message) {
    const toast = document.getElementById('toast');
    const msgEl = document.getElementById('toast-message');
    if (!toast || !msgEl) return;
    msgEl.textContent = message;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.classList.remove('show');
    }, 2800);
  }

  async function handleShareClick() {
    const shareUrl = buildShareURL();
    try {
      window.history.replaceState({}, '', shareUrl);
    } catch (_) {
      // ignore if restricted
    }

    let copied = false;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      try {
        await navigator.clipboard.writeText(shareUrl);
        copied = true;
      } catch (_) {
        copied = false;
      }
    }

    if (!copied) {
      // Fallback for older browsers / in-app webviews
      const temp = document.createElement('textarea');
      temp.value = shareUrl;
      temp.setAttribute('readonly', '');
      temp.style.position = 'fixed';
      temp.style.opacity = '0';
      document.body.appendChild(temp);
      temp.select();
      try {
        copied = document.execCommand('copy');
      } catch (_) {
        copied = false;
      }
      document.body.removeChild(temp);
    }

    const iconCopy = document.getElementById('share-icon-copy');
    const iconCheck = document.getElementById('share-icon-check');
    const btnText = document.getElementById('share-btn-text');

    if (copied) {
      if (iconCopy) iconCopy.classList.add('hidden');
      if (iconCheck) iconCheck.classList.remove('hidden');
      if (btnText) btnText.textContent = 'הקישור הועתק!';
      showToast('הקישור הועתק ללוח! ניתן לשתף ישירות בוואטסאפ.');
      setTimeout(() => {
        if (iconCopy) iconCopy.classList.remove('hidden');
        if (iconCheck) iconCheck.classList.add('hidden');
        if (btnText) btnText.textContent = 'העתק קישור עם הנתונים הנוכחיים';
      }, 2200);
    } else {
      showToast('הכתובת עודכנה בשורת הכתובת — ניתן להעתיק משם.');
    }
  }

  // =========================================================================
  // Core Financial Formulas
  // =========================================================================

  /**
   * Computes Joiner-based payback model (used by Tab 1 and Tab 3).
   */
  function computeJoinerModel({
    upfront,
    numFounders,
    joinerFee,
    joinersPerYear,
    compMode,
    fixedComp,
    annualRate,
  }) {
    const loan = Math.max(0, upfront - joinerFee);

    let comp = 0;
    let avgLifeYears = 0;

    if (loan > 0) {
      if (compMode === 'fixed') {
        comp = fixedComp;
      } else if (compMode === 'interest') {
        const baseYears = (loan * numFounders) / (joinerFee * joinersPerYear);
        avgLifeYears = baseYears / 2;
        comp = loan * (annualRate / 100) * avgLifeYears;
      }
    }

    const totalPayback = loan + comp;
    const netCost = upfront - totalPayback;
    const joinersNeeded = totalPayback > 0 ? Math.ceil((totalPayback * numFounders) / joinerFee) : 0;
    const monthsToPayback = joinersNeeded > 0 ? Math.round((joinersNeeded / joinersPerYear) * 12) : 0;

    return {
      upfront,
      loan,
      comp,
      avgLifeYears,
      totalPayback,
      netCost,
      joinersNeeded,
      monthsToPayback,
    };
  }

  /**
   * Computes Monthly Committee Payback model (Tab 2) with exact Spitzer amortization.
   */
  function computeCommitteeModel({
    projectCost,
    numFounders,
    targetShare,
    monthlyPayback,
    compMode,
    fixedComp,
    annualRate,
  }) {
    const upfront = projectCost / numFounders;
    const loan = Math.max(0, upfront - targetShare);
    const monthlyCommitteeLoad = loan > 0 ? monthlyPayback * numFounders : 0;

    if (loan <= 0) {
      return {
        upfront,
        loan: 0,
        totalPayback: 0,
        totalInterest: 0,
        months: 0,
        finalPayment: 0,
        monthlyCommitteeLoad: 0,
        balances: [0],
        invalidSpitzer: false,
        firstMonthInterest: 0,
      };
    }

    if (compMode === 'none') {
      const totalPayback = loan;
      const months = Math.ceil(loan / monthlyPayback);
      const remainder = loan - (months - 1) * monthlyPayback;
      const finalPayment = remainder > 0.01 ? remainder : monthlyPayback;
      const balances = [];
      for (let m = 0; m <= months; m++) {
        balances.push(Math.max(0, loan - m * monthlyPayback));
      }
      return {
        upfront,
        loan,
        totalPayback,
        totalInterest: 0,
        months,
        finalPayment,
        monthlyCommitteeLoad,
        balances,
        invalidSpitzer: false,
        firstMonthInterest: 0,
      };
    }

    if (compMode === 'fixed') {
      const totalPayback = loan + fixedComp;
      const months = Math.ceil(totalPayback / monthlyPayback);
      const remainder = totalPayback - (months - 1) * monthlyPayback;
      const finalPayment = remainder > 0.01 ? remainder : monthlyPayback;
      const balances = [];
      for (let m = 0; m <= months; m++) {
        balances.push(Math.max(0, totalPayback - m * monthlyPayback));
      }
      return {
        upfront,
        loan,
        totalPayback,
        totalInterest: fixedComp,
        months,
        finalPayment,
        monthlyCommitteeLoad,
        balances,
        invalidSpitzer: false,
        firstMonthInterest: 0,
      };
    }

    // Exact monthly Spitzer amortization
    const r = (annualRate / 100) / 12;
    const firstMonthInterest = loan * r;

    if (r === 0) {
      const months = Math.ceil(loan / monthlyPayback);
      const remainder = loan - (months - 1) * monthlyPayback;
      const finalPayment = remainder > 0.01 ? remainder : monthlyPayback;
      const balances = [];
      for (let m = 0; m <= months; m++) {
        balances.push(Math.max(0, loan - m * monthlyPayback));
      }
      return {
        upfront,
        loan,
        totalPayback: loan,
        totalInterest: 0,
        months,
        finalPayment,
        monthlyCommitteeLoad,
        balances,
        invalidSpitzer: false,
        firstMonthInterest: 0,
      };
    }

    if (monthlyPayback <= firstMonthInterest) {
      return {
        upfront,
        loan,
        totalPayback: NaN,
        totalInterest: NaN,
        months: Infinity,
        finalPayment: NaN,
        monthlyCommitteeLoad,
        balances: [],
        invalidSpitzer: true,
        firstMonthInterest,
      };
    }

    let balance = loan;
    let months = 0;
    let totalInterest = 0;
    let finalPayment = 0;
    const balances = [balance];
    const MAX_MONTHS = 1200;

    while (balance > 0.005 && months < MAX_MONTHS) {
      const interest = balance * r;
      totalInterest += interest;
      if (balance + interest <= monthlyPayback + 0.005) {
        finalPayment = balance + interest;
        balance = 0;
      } else {
        balance = balance + interest - monthlyPayback;
        finalPayment = monthlyPayback;
      }
      months += 1;
      balances.push(Math.max(0, balance));
    }

    return {
      upfront,
      loan,
      totalPayback: loan + totalInterest,
      totalInterest,
      months,
      finalPayment,
      monthlyCommitteeLoad,
      balances,
      invalidSpitzer: false,
      firstMonthInterest,
    };
  }

  // =========================================================================
  // Alert Banner Helper
  // =========================================================================
  function setAlert(id, variant, htmlMessage) {
    const el = document.getElementById(id);
    if (!el) return;
    if (!htmlMessage) {
      el.classList.add('hidden');
      el.innerHTML = '';
      return;
    }
    el.classList.remove(
      'hidden',
      'bg-amber-50', 'border-amber-200', 'text-amber-900',
      'bg-rose-50', 'border-rose-200', 'text-rose-900',
      'bg-brand-50', 'border-brand-200', 'text-brand-900'
    );
    if (variant === 'error') {
      el.classList.add('bg-rose-50', 'border-rose-200', 'text-rose-900');
    } else if (variant === 'success') {
      el.classList.add('bg-brand-50', 'border-brand-200', 'text-brand-900');
    } else {
      el.classList.add('bg-amber-50', 'border-amber-200', 'text-amber-900');
    }
    el.innerHTML = htmlMessage;
  }

  // =========================================================================
  // Chart.js Shared Config & Updaters
  // =========================================================================
  Chart.defaults.font.family = "'Heebo', 'Assistant', sans-serif";
  Chart.defaults.color = '#475569';

  function buildJoinerChartData(result, numFounders, joinerFee) {
    const maxJoiners = Math.max(result.joinersNeeded + 3, 6);
    const labels = [];
    const paybackSeries = [];
    const surplusPerFounderSeries = [];
    const totalSurplusBuildingSeries = [];
    const targetLine = [];
    const paybackColors = [];

    const perJoinerPerFounder = joinerFee / numFounders;

    for (let k = 1; k <= maxJoiners; k++) {
      labels.push(`מצטרף ${k}`);
      const rawPerFounder = k * perJoinerPerFounder;
      const founderPayback = Math.min(result.totalPayback, rawPerFounder);
      const surplusPerFounder = Math.max(0, rawPerFounder - result.totalPayback);
      const totalSurplusBuilding = Math.max(0, k * joinerFee - result.totalPayback * numFounders);

      paybackSeries.push(Math.round(founderPayback));
      surplusPerFounderSeries.push(Math.round(surplusPerFounder));
      totalSurplusBuildingSeries.push(Math.round(totalSurplusBuilding));
      targetLine.push(Math.round(result.totalPayback));

      if (result.joinersNeeded > 0 && k === result.joinersNeeded) {
        paybackColors.push('#047857'); // Highlight exact breakeven joiner
      } else if (result.joinersNeeded > 0 && k > result.joinersNeeded) {
        paybackColors.push('#34d399'); // Completed payback
      } else {
        paybackColors.push('#10b981'); // Active payback phase
      }
    }

    return {
      labels,
      paybackSeries,
      surplusPerFounderSeries,
      totalSurplusBuildingSeries,
      targetLine,
      paybackColors,
    };
  }

  function isElementVisible(el) {
    return Boolean(el && el.offsetParent !== null && el.clientWidth > 0 && el.clientHeight > 0);
  }

  function renderJoinerChart(chartKey, canvasId, result, numFounders, joinerFee) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    // Never initialize a new Chart.js instance while its tab panel is display:none
    if (!charts[chartKey] && !isElementVisible(canvas.parentElement)) return;

    const data = buildJoinerChartData(result, numFounders, joinerFee);

    const datasets = [
      {
        type: 'bar',
        label: 'החזר מצטבר למייסד',
        data: data.paybackSeries,
        backgroundColor: data.paybackColors,
        borderRadius: { topLeft: 4, topRight: 4, bottomLeft: 0, bottomRight: 0 },
        stack: 'payback',
        order: 2,
      },
      {
        type: 'bar',
        label: 'עודף לקרן שדרוג הבניין (לפי מייסד)',
        data: data.surplusPerFounderSeries,
        backgroundColor: '#f59e0b',
        borderRadius: { topLeft: 6, topRight: 6, bottomLeft: 0, bottomRight: 0 },
        stack: 'payback',
        order: 2,
      },
    ];

    if (result.totalPayback > 0) {
      datasets.push({
        type: 'line',
        label: 'יעד השלמת החזר למייסד',
        data: data.targetLine,
        borderColor: '#0f172a',
        borderWidth: 2,
        borderDash: [6, 5],
        pointRadius: 0,
        pointHoverRadius: 0,
        fill: false,
        order: 1,
      });
    }

    if (!charts[chartKey]) {
      charts[chartKey] = new Chart(canvas, {
        type: 'bar',
        data: {
          labels: data.labels,
          datasets,
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: false,
          interaction: {
            mode: 'index',
            intersect: false,
          },
          plugins: {
            legend: {
              display: false,
            },
            tooltip: {
              rtl: true,
              textDirection: 'rtl',
              backgroundColor: 'rgba(15, 23, 42, 0.94)',
              titleFont: { size: 13, weight: 'bold' },
              bodyFont: { size: 12 },
              padding: 12,
              cornerRadius: 10,
              callbacks: {
                title(items) {
                  const idx = items[0].dataIndex;
                  const k = idx + 1;
                  const meta = charts[chartKey].$customMeta;
                  if (meta && meta.joinersNeeded > 0 && k === meta.joinersNeeded) {
                    return `מצטרף #${k} — נקודת האיזון!`;
                  }
                  if (meta && k > meta.joinersNeeded) {
                    return `מצטרף #${k} — עודף לקרן השדרוג`;
                  }
                  return `מצטרף #${k}`;
                },
                label(ctx) {
                  const val = ctx.parsed.y;
                  if (ctx.datasetIndex === 0) {
                    return `החזר מצטבר למייסד: ${formatNIS(val)}`;
                  }
                  if (ctx.datasetIndex === 1) {
                    if (val <= 0) return null;
                    const meta = charts[chartKey].$customMeta;
                    const totalBuilding = meta ? meta.totalSurplusBuildingSeries[ctx.dataIndex] : 0;
                    return `עודף לקרן שדרוג הבניין (סה"כ): ${formatNIS(totalBuilding)}`;
                  }
                  if (ctx.datasetIndex === 2) {
                    return `יעד החזר למייסד: ${formatNIS(val)}`;
                  }
                  return `${ctx.dataset.label}: ${formatNIS(val)}`;
                },
              },
            },
          },
          scales: {
            x: {
              stacked: true,
              grid: { display: false },
              ticks: {
                font: { size: 11 },
                maxRotation: 45,
                autoSkip: true,
              },
            },
            y: {
              stacked: true,
              beginAtZero: true,
              grid: { color: 'rgba(226, 232, 240, 0.7)' },
              ticks: {
                precision: 0,
                font: { size: 11 },
                callback: (val) => formatNIS(val),
              },
            },
          },
        },
      });
    } else {
      charts[chartKey].data.labels = data.labels;
      charts[chartKey].data.datasets = datasets;
    }

    charts[chartKey].$customMeta = {
      joinersNeeded: result.joinersNeeded,
      totalSurplusBuildingSeries: data.totalSurplusBuildingSeries,
    };

    charts[chartKey].update('none');
  }

  function renderCommitteeChart(result) {
    const canvas = document.getElementById('chart-committee');
    const wrap = document.getElementById('t2-chart-wrap');
    const emptyEl = document.getElementById('t2-chart-empty');
    const emptyTitle = document.getElementById('t2-chart-empty-title');
    const emptySub = document.getElementById('t2-chart-empty-sub');
    if (!canvas || !wrap || !emptyEl) return;

    // Show clean empty state instead of a broken ₪0..₪1 grid when there is no valid curve
    if (result.invalidSpitzer || result.loan <= 0) {
      wrap.classList.add('hidden');
      emptyEl.classList.remove('hidden');
      if (result.invalidSpitzer) {
        emptyTitle.textContent = 'לוח הסילוקין אינו מתכנס בתנאים הנוכחיים';
        emptySub.textContent =
          'ההחזר החודשי נמוך או שווה לריבית החודשית הראשונית, ולכן היתרה אינה יורדת. יש להגדיל את ההחזר החודשי או להקטין את הריבית.';
      } else {
        emptyTitle.textContent = 'אין יתרת הלוואה להחזר';
        emptySub.textContent =
          'העלות הראשונית למייסד אינה עולה על החלק ההוגן, ולכן לא נדרשים תשלומי החזר חודשיים מקופת הוועד.';
      }
      return;
    }

    emptyEl.classList.add('hidden');
    wrap.classList.remove('hidden');

    // Never initialize a new Chart.js instance while Tab 2 panel is display:none
    if (!charts.committee && !isElementVisible(wrap)) return;

    const labels = result.balances.map((_, idx) => (idx === 0 ? 'התחלה' : `חודש ${idx}`));
    const values = result.balances.map((v) => Math.round(v));

    if (!charts.committee) {
      charts.committee = new Chart(canvas, {
        type: 'line',
        data: {
          labels,
          datasets: [
            {
              label: 'יתרת הלוואה למייסד',
              data: values,
              borderColor: '#059669',
              backgroundColor(context) {
                const { ctx, chartArea } = context.chart;
                if (!chartArea) return 'rgba(5, 150, 105, 0.14)';
                const gradient = ctx.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
                gradient.addColorStop(0, 'rgba(5, 150, 105, 0.24)');
                gradient.addColorStop(1, 'rgba(5, 150, 105, 0.02)');
                return gradient;
              },
              borderWidth: 2.5,
              fill: true,
              tension: 0,
              pointRadius(ctx) {
                const count = ctx.chart.data.labels.length;
                return count > 30 ? 0 : 2.5;
              },
              pointHitRadius: 12,
              pointHoverRadius: 5,
              pointBackgroundColor: '#059669',
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: false,
          interaction: {
            mode: 'index',
            intersect: false,
          },
          plugins: {
            legend: { display: false },
            tooltip: {
              rtl: true,
              textDirection: 'rtl',
              backgroundColor: 'rgba(15, 23, 42, 0.94)',
              titleFont: { size: 13, weight: 'bold' },
              bodyFont: { size: 12 },
              padding: 12,
              cornerRadius: 10,
              callbacks: {
                label(ctx) {
                  const val = ctx.parsed.y;
                  const meta = charts.committee.$customMeta;
                  const startBal = meta && meta.startBalance > 0 ? meta.startBalance : 0;
                  const paidPct = startBal > 0 ? Math.round(((startBal - val) / startBal) * 100) : 100;
                  return [
                    `יתרת הלוואה למייסד: ${formatNIS(val)}`,
                    `הוחזר עד כה: ${clamp(paidPct, 0, 100)}%`,
                  ];
                },
              },
            },
          },
          scales: {
            x: {
              grid: { display: false },
              ticks: {
                font: { size: 11 },
                maxTicksLimit: 8,
                autoSkip: true,
                autoSkipPadding: 12,
              },
            },
            y: {
              beginAtZero: true,
              grid: { color: 'rgba(226, 232, 240, 0.7)' },
              ticks: {
                precision: 0,
                font: { size: 11 },
                callback: (val) => formatNIS(val),
              },
            },
          },
        },
      });
    } else {
      charts.committee.data.labels = labels;
      charts.committee.data.datasets[0].data = values;
    }

    charts.committee.$customMeta = {
      startBalance: values.length > 0 ? values[0] : 0,
    };

    if (isElementVisible(wrap) && (charts.committee.width === 0 || charts.committee.height === 0)) {
      charts.committee.resize();
    }
    charts.committee.update('none');
  }

  // =========================================================================
  // Master Recalculation & DOM Render
  // =========================================================================
  function recalculateAll() {
    const { projectCost, numFounders, totalApartments } = state;
    const baseUpfront = projectCost / numFounders;
    const potentialJoiners = Math.max(0, totalApartments - numFounders);

    // --- Global Bar ---
    document.getElementById('global-upfront-pill').textContent = formatNIS(baseUpfront);
    document.getElementById('available-apts-hint').textContent =
      `${intFmt.format(potentialJoiners)} דירות פוטנציאליות להצטרפות`;

    // --- TAB 1: Joiners Payback ---
    const t1 = computeJoinerModel({
      upfront: baseUpfront,
      numFounders,
      joinerFee: state.t1JoinerFee,
      joinersPerYear: state.t1JoinersPerYear,
      compMode: state.t1CompMode,
      fixedComp: state.t1FixedComp,
      annualRate: state.t1AnnualRate,
    });

    document.getElementById('t1-kpi-loan').textContent = formatNIS(t1.loan);
    document.getElementById('t1-kpi-loan-sub').textContent =
      t1.loan > 0
        ? `מתוך ${formatNIS(t1.upfront)} עלות ראשונית`
        : `העלות הראשונית אינה עולה על דמי המצטרף`;

    document.getElementById('t1-kpi-payback').textContent = formatNIS(t1.totalPayback);
    if (t1.loan <= 0) {
      document.getElementById('t1-kpi-payback-sub').textContent = 'אין הלוואה להחזר';
    } else if (state.t1CompMode === 'none') {
      document.getElementById('t1-kpi-payback-sub').textContent = 'קרן בלבד (ללא פיצוי)';
    } else if (state.t1CompMode === 'fixed') {
      document.getElementById('t1-kpi-payback-sub').textContent = `כולל ${formatNIS(t1.comp)} פיצוי קבוע`;
    } else {
      document.getElementById('t1-kpi-payback-sub').textContent =
        `כולל ${formatNIS(t1.comp)} ריבית (מח"מ ${decFmt.format(t1.avgLifeYears)} שנים)`;
    }

    document.getElementById('t1-kpi-net').textContent = formatNIS(t1.netCost);
    document.getElementById('t1-kpi-net-sub').textContent =
      t1.comp > 0
        ? `${formatNIS(t1.comp)} פחות ממצטרף חדש`
        : `זהה לדמי מצטרף חדש`;

    document.getElementById('t1-kpi-time').textContent = `${intFmt.format(t1.joinersNeeded)} מצטרפים`;
    document.getElementById('t1-kpi-time-sub').textContent =
      t1.joinersNeeded > 0
        ? `${intFmt.format(t1.monthsToPayback)} חודשים (${formatYears(t1.monthsToPayback)})`
        : 'מאוזן כבר בשלב ההקמה';

    if (t1.joinersNeeded > potentialJoiners) {
      setAlert(
        't1-alert',
        'warning',
        `שים לב: נדרשים <strong>${intFmt.format(t1.joinersNeeded)}</strong> מצטרפים לאיזון, אך יש רק <strong>${intFmt.format(potentialJoiners)}</strong> דירות לא-מייסדות בבניין. מומלץ להעלות את דמי ההשתתפות או להוסיף מייסדים.`
      );
    } else if (t1.loan <= 0) {
      setAlert(
        't1-alert',
        'success',
        `העלות הראשונית למייסד (${formatNIS(t1.upfront)}) נמוכה או שווה לדמי המצטרף (${formatNIS(state.t1JoinerFee)}) — אין הלוואה למייסדים, וכל הכנסה ממצטרפים חדשים עוברת ישירות לקרן שדרוג הבניין.`
      );
    } else {
      setAlert('t1-alert', null, '');
    }

    renderJoinerChart('joiners', 'chart-joiners', t1, numFounders, state.t1JoinerFee);

    // --- TAB 2: Monthly Committee Payback ---
    const t2 = computeCommitteeModel({
      projectCost,
      numFounders,
      targetShare: state.t2TargetShare,
      monthlyPayback: state.t2MonthlyPayback,
      compMode: state.t2CompMode,
      fixedComp: state.t2FixedComp,
      annualRate: state.t2AnnualRate,
    });

    document.getElementById('t2-kpi-loan').textContent = formatNIS(t2.loan);
    document.getElementById('t2-kpi-loan-sub').textContent =
      t2.loan > 0
        ? `מעבר לחלק ההוגן (${formatNIS(state.t2TargetShare)})`
        : 'אין עודף מעבר לחלק ההוגן';

    if (t2.invalidSpitzer) {
      document.getElementById('t2-kpi-payback').textContent = 'לא מתכנס';
      document.getElementById('t2-kpi-payback-sub').textContent = 'הריבית גבוהה מההחזר';
      document.getElementById('t2-kpi-months').textContent = '∞';
      document.getElementById('t2-kpi-months-sub').textContent = 'יש להגדיל החזר חודשי';
      document.getElementById('t2-kpi-load').textContent = formatNIS(t2.monthlyCommitteeLoad);
      document.getElementById('t2-kpi-load-sub').textContent = `${formatNIS(state.t2MonthlyPayback)} × ${numFounders} מייסדים`;

      setAlert(
        't2-alert',
        'error',
        `<strong>אזהרת לוח שפיצר:</strong> ההחזר החודשי למייסד (${formatNIS(state.t2MonthlyPayback)}) נמוך או שווה לריבית החודשית הראשונית (${formatNIS(Math.ceil(t2.firstMonthInterest))}). בתנאים אלו ההלוואה לא תיסגר לעולם — יש להגדיל את ההחזר החודשי או להקטין את שיעור הריבית.`
      );
    } else {
      document.getElementById('t2-kpi-payback').textContent = formatNIS(t2.totalPayback);
      if (t2.loan <= 0) {
        document.getElementById('t2-kpi-payback-sub').textContent = 'אין הלוואה להחזר';
      } else if (state.t2CompMode === 'none') {
        document.getElementById('t2-kpi-payback-sub').textContent = 'קרן בלבד (ללא פיצוי)';
      } else if (state.t2CompMode === 'fixed') {
        document.getElementById('t2-kpi-payback-sub').textContent = `כולל ${formatNIS(t2.totalInterest)} פיצוי קבוע`;
      } else {
        document.getElementById('t2-kpi-payback-sub').textContent = `כולל ${formatNIS(t2.totalInterest)} ריבית שפיצר`;
      }

      document.getElementById('t2-kpi-months').textContent =
        t2.months > 0 ? `${intFmt.format(t2.months)} תשלומים` : '0 תשלומים';

      if (t2.months <= 0) {
        document.getElementById('t2-kpi-months-sub').textContent = 'אין צורך בהחזר חודשי';
      } else if (Math.abs(t2.finalPayment - state.t2MonthlyPayback) > 0.5) {
        document.getElementById('t2-kpi-months-sub').textContent =
          `תשלום אחרון חלקי: ${formatNIS(t2.finalPayment)} (${formatYears(t2.months)})`;
      } else {
        document.getElementById('t2-kpi-months-sub').textContent =
          `תשלומים מלאים של ${formatNIS(state.t2MonthlyPayback)} (${formatYears(t2.months)})`;
      }

      document.getElementById('t2-kpi-load').textContent = formatNIS(t2.monthlyCommitteeLoad);
      const perAptMonthly = totalApartments > 0 ? t2.monthlyCommitteeLoad / totalApartments : 0;
      document.getElementById('t2-kpi-load-sub').textContent =
        t2.monthlyCommitteeLoad > 0
          ? `${formatNIS(state.t2MonthlyPayback)} × ${numFounders} • כ-${formatNIS(perAptMonthly)} לדירה`
          : 'ללא עומס על קופת הוועד';

      if (t2.loan <= 0) {
        setAlert(
          't2-alert',
          'success',
          `העלות הראשונית למייסד (${formatNIS(t2.upfront)}) אינה עולה על החלק ההוגן (${formatNIS(state.t2TargetShare)}), ולכן אין צורך בהחזר חודשי מקופת הוועד.`
        );
      } else {
        setAlert('t2-alert', null, '');
      }
    }

    renderCommitteeChart(t2);

    // --- TAB 3: Hybrid (Setup Fund + Founders) ---
    const setupFundTotal = state.t3SetupFundPerApt * totalApartments;
    const foundersTotalNeeded = Math.max(0, projectCost - setupFundTotal);
    const t3Upfront = foundersTotalNeeded / numFounders;

    const t3 = computeJoinerModel({
      upfront: t3Upfront,
      numFounders,
      joinerFee: state.t3JoinerFee,
      joinersPerYear: state.t3JoinersPerYear,
      compMode: state.t3CompMode,
      fixedComp: state.t3FixedComp,
      annualRate: state.t3AnnualRate,
    });

    const fundCovered = Math.min(projectCost, setupFundTotal);
    const fundPct = projectCost > 0 ? Math.round((fundCovered / projectCost) * 100) : 0;
    const foundersPct = Math.max(0, 100 - fundPct);

    document.getElementById('t3-kpi-fund').textContent = formatNIS(setupFundTotal);
    document.getElementById('t3-kpi-fund-sub').textContent =
      `${fundPct}% מהפרויקט (${formatNIS(state.t3SetupFundPerApt)} × ${totalApartments} דירות)`;

    document.getElementById('t3-kpi-upfront').textContent = formatNIS(t3.upfront);
    document.getElementById('t3-kpi-upfront-sub').textContent =
      foundersTotalNeeded > 0
        ? `מתוך יתרת מימון של ${formatNIS(foundersTotalNeeded)}`
        : 'קרן ההקמה מכסה 100% מהעלות';

    document.getElementById('t3-kpi-net').textContent = formatNIS(t3.netCost);
    document.getElementById('t3-kpi-net-sub').textContent =
      t3.loan > 0
        ? `הלוואה ${formatNIS(t3.loan)} • החזר ${formatNIS(t3.totalPayback)}`
        : `ללא הלוואת מייסדים (מתחת לדמי המצטרף)`;

    document.getElementById('t3-kpi-joiners').textContent = `${intFmt.format(t3.joinersNeeded)} מצטרפים`;
    document.getElementById('t3-kpi-joiners-sub').textContent =
      t3.joinersNeeded > 0
        ? `${intFmt.format(t3.monthsToPayback)} חודשים (${formatYears(t3.monthsToPayback)})`
        : 'מאוזן כבר בהקמה!';

    // Update funding source breakdown bar
    document.getElementById('t3-bar-fund').style.width = `${fundPct}%`;
    document.getElementById('t3-bar-founders').style.width = `${foundersPct}%`;
    document.getElementById('t3-bar-fund-label').textContent =
      `קרן הקמה: ${formatNIS(fundCovered)} (${fundPct}%)`;
    document.getElementById('t3-bar-founders-label').textContent =
      `מימון מייסדים: ${formatNIS(foundersTotalNeeded)} (${foundersPct}%)`;

    if (setupFundTotal > projectCost) {
      setAlert(
        't3-alert',
        'success',
        `קרן ההקמה (${formatNIS(setupFundTotal)}) מכסה את מלוא עלות שלב א' (${formatNIS(projectCost)}) ומשאירה יתרה של <strong>${formatNIS(setupFundTotal - projectCost)}</strong> לשדרוגים עתידיים — ללא צורך במימון נוסף מהמייסדים.`
      );
    } else if (t3.loan <= 0) {
      setAlert(
        't3-alert',
        'success',
        `<strong>מאוזן כבר בהקמה!</strong> בזכות קרן ההקמה, העלות הראשונית למייסד יורדת ל-${formatNIS(t3.upfront)} בלבד (נמוך מדמי מצטרף חדש של ${formatNIS(state.t3JoinerFee)}). כל מצטרף חדש מועבר ישירות לקרן שדרוג הבניין.`
      );
    } else if (t3.joinersNeeded > potentialJoiners) {
      setAlert(
        't3-alert',
        'warning',
        `שים לב: נדרשים <strong>${intFmt.format(t3.joinersNeeded)}</strong> מצטרפים לאיזון, אך יש רק <strong>${intFmt.format(potentialJoiners)}</strong> דירות לא-מייסדות בבניין.`
      );
    } else {
      setAlert('t3-alert', null, '');
    }

    renderJoinerChart('hybrid', 'chart-hybrid', t3, numFounders, state.t3JoinerFee);
  }

  // =========================================================================
  // Initialize App
  // =========================================================================
  function init() {
    loadStateFromURL();
    bindAllEvents();
    syncControlsFromState();
    recalculateAll();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
