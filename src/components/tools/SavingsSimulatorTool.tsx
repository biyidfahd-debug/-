import React, { useState, useMemo, useEffect } from 'react';
import {
  TrendingUp,
  SlidersHorizontal,
  Plus,
  Trash2,
  RotateCcw,
  RefreshCw,
  CheckCircle2,
  Sparkles,
  PiggyBank,
  CalendarRange,
  Target,
  ArrowUpRight,
} from 'lucide-react';
import { MonthBudget, CategoryMeta, FinancialGoal } from '../../types/budget';
import { Language } from '../../i18n/translations';
import {
  formatMAD,
  calculateTotalSpent,
  calculateOpenClassificationTotals,
  getMonthLabel,
} from '../../utils/budgetUtils';
import {
  SavingsReductionLever,
  RecurringHabitOrSub,
  STORAGE_KEYS_NEW,
  DEFAULT_SUBSCRIPTIONS,
  BACKUP_RESTORED_EVENT,
  loadStored,
  saveStored,
} from '../../types/newFeatures';
import { playTapSound, playCoinChime } from '../../services/audioService';

interface SimulatorConfig {
  initialReserve: number;
  horizon: 'year_end' | '12m' | '24m';
  customMonthlyBaseline: number | null;
}

export interface SavingsSimulatorToolProps {
  currentBudget: MonthBudget;
  allMonths: Record<string, MonthBudget>;
  categoriesMeta?: CategoryMeta[];
  goals?: FinancialGoal[];
  lang: Language;
  onNotify?: (msg: string) => void;
}

function buildLeversFromBudget(
  currentBudget: MonthBudget,
  allMonths: Record<string, MonthBudget>,
  categoriesMeta: CategoryMeta[],
  lang: Language
): SavingsReductionLever[] {
  const levers: SavingsReductionLever[] = [];
  const openSummary = calculateOpenClassificationTotals(currentBudget, categoriesMeta, lang);

  // 1. Discretionary envelopes (occasions_luxuries) from currentBudget
  const luxuryItems = currentBudget.items.filter((it) => it.category === 'occasions_luxuries');
  luxuryItems.forEach((it) => {
    const spentOnItem = currentBudget.expenses
      .filter((e) => e.itemId === it.id)
      .reduce((s, e) => s + (Number(e.amount) || 0), 0);
    const estMonthly = Math.max(spentOnItem, it.allocatedAmount || 0);
    if (estMonthly > 0) {
      levers.push({
        id: `env-${it.id}`,
        titleAr: it.name,
        titleFr: it.name,
        monthlyAmount: Math.round(estMonthly),
        reductionPct: 30,
        enabled: true,
        source: 'budget_auto',
        emoji: '✨',
      });
    }
  });

  // 2. Direct / unlinked "divers" and "occasions_luxuries" open spend
  const directDiscretionary = currentBudget.expenses
    .filter((e) => {
      if (e.itemId) return false;
      return e.expenseNature === 'occasions_luxuries' || e.expenseNature === 'divers';
    })
    .reduce((s, e) => s + (Number(e.amount) || 0), 0);

  const diversOpenTotal = openSummary.byNature.divers?.amount || 0;
  const extraMisc = Math.max(directDiscretionary, diversOpenTotal);
  if (extraMisc > 0) {
    levers.push({
      id: 'open-divers',
      titleAr: 'مصاريف متفرقة وطوارئ صغيرة (Divers)',
      titleFr: 'Dépenses diverses & imprévus',
      monthlyAmount: Math.round(extraMisc),
      reductionPct: 40,
      enabled: true,
      source: 'budget_auto',
      emoji: '🧩',
    });
  }

  // 3. Coffee / Dining / Small habits detected in expenses or habits store
  const storedHabits = loadStored<RecurringHabitOrSub[]>(STORAGE_KEYS_NEW.subscriptions, DEFAULT_SUBSCRIPTIONS);
  const dailyHabits = storedHabits.filter((h) => h.active && h.kind === 'habit');
  dailyHabits.forEach((h) => {
    const monthly =
      h.cadence === 'daily'
        ? h.amount * 30
        : h.cadence === 'weekly'
        ? h.amount * 4.33
        : h.cadence === 'yearly'
        ? h.amount / 12
        : h.amount;
    if (monthly > 0 && !levers.some((l) => l.titleAr.includes(h.name))) {
      levers.push({
        id: `habit-${h.id}`,
        titleAr: h.name,
        titleFr: h.name,
        monthlyAmount: Math.round(monthly),
        reductionPct: 50,
        enabled: true,
        source: 'budget_auto',
        emoji: '☕',
      });
    }
  });

  // 4. Average historical occasions_luxuries across other months if current month has none
  if (levers.length === 0) {
    const monthList = Object.values(allMonths);
    let totalLux = 0;
    let countLuxMonths = 0;
    monthList.forEach((mb) => {
      const luxIds = new Set(mb.items.filter((i) => i.category === 'occasions_luxuries').map((i) => i.id));
      const mLux = mb.expenses
        .filter((e) => luxIds.has(e.itemId) || e.expenseNature === 'occasions_luxuries' || e.expenseNature === 'divers')
        .reduce((s, e) => s + (Number(e.amount) || 0), 0);
      if (mLux > 0) {
        totalLux += mLux;
        countLuxMonths += 1;
      }
    });
    if (countLuxMonths > 0 && totalLux > 0) {
      levers.push({
        id: 'hist-lux',
        titleAr: 'معدل الكماليات والمناسبات الشهري',
        titleFr: 'Moyenne loisirs & extras',
        monthlyAmount: Math.round(totalLux / countLuxMonths),
        reductionPct: 35,
        enabled: true,
        source: 'budget_auto',
        emoji: '🎯',
      });
    }
  }

  // 5. Helpful customizable non-essential presets if user still has < 2 levers
  const presets: SavingsReductionLever[] = [
    {
      id: 'preset-cafe',
      titleAr: 'القهوة والمأكولات بالخارج',
      titleFr: 'Cafés & repas à l’extérieur',
      monthlyAmount: 450,
      reductionPct: 40,
      enabled: true,
      source: 'preset',
      emoji: '☕',
    },
    {
      id: 'preset-delivery',
      titleAr: 'طلبات التوصيل والوجبات السريعة',
      titleFr: 'Livraisons & fast-food',
      monthlyAmount: 300,
      reductionPct: 50,
      enabled: true,
      source: 'preset',
      emoji: '🛵',
    },
    {
      id: 'preset-impulse',
      titleAr: 'مشتريات عشوائية وكماليات غير مخططة',
      titleFr: 'Achats impulsifs & extras',
      monthlyAmount: 350,
      reductionPct: 50,
      enabled: true,
      source: 'preset',
      emoji: '🛍️',
    },
    {
      id: 'preset-subs',
      titleAr: 'اشتراكات وتطبيقات غير مستعملة',
      titleFr: 'Abonnements peu utilisés',
      monthlyAmount: 150,
      reductionPct: 70,
      enabled: true,
      source: 'preset',
      emoji: '📱',
    },
  ];

  presets.forEach((p) => {
    const existsSimilar = levers.some(
      (l) =>
        l.titleAr.includes('قهوة') && p.id === 'preset-cafe'
    );
    if (!existsSimilar && levers.length < 5) {
      levers.push(p);
    }
  });

  return levers;
}

export const SavingsSimulatorTool: React.FC<SavingsSimulatorToolProps> = ({
  currentBudget,
  allMonths,
  categoriesMeta = [],
  goals = [],
  lang,
  onNotify,
}) => {
  const isAr = lang === 'ar';
  const simGradId = `simSavingsArea-${React.useId().replace(/:/g, '')}`;

  const [levers, setLevers] = useState<SavingsReductionLever[]>(() => {
    const saved = loadStored<SavingsReductionLever[] | null>(STORAGE_KEYS_NEW.savingsSimulatorLevers, null);
    if (saved && Array.isArray(saved) && saved.length > 0) return saved;
    return buildLeversFromBudget(currentBudget, allMonths, categoriesMeta, lang);
  });

  const [config, setConfig] = useState<SimulatorConfig>(() =>
    loadStored<SimulatorConfig>(STORAGE_KEYS_NEW.savingsSimulatorConfig, {
      initialReserve: 0,
      horizon: '12m',
      customMonthlyBaseline: null,
    })
  );

  // Add custom lever form state
  const [showAddForm, setShowAddForm] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newAmount, setNewAmount] = useState('');
  const [newCadence, setNewCadence] = useState<'monthly' | 'weekly' | 'daily'>('monthly');

  // Interactive chart hover/selected month index
  const [selectedMonthIdx, setSelectedMonthIdx] = useState<number | null>(null);
  const [savedRateNotice, setSavedRateNotice] = useState<string | null>(null);

  useEffect(() => {
    saveStored(STORAGE_KEYS_NEW.savingsSimulatorLevers, levers);
  }, [levers]);

  useEffect(() => {
    saveStored(STORAGE_KEYS_NEW.savingsSimulatorConfig, config);
  }, [config]);

  useEffect(() => {
    const syncSimulator = () => {
      const savedLevers = loadStored<SavingsReductionLever[] | null>(
        STORAGE_KEYS_NEW.savingsSimulatorLevers,
        null
      );
      if (savedLevers && Array.isArray(savedLevers) && savedLevers.length > 0) {
        setLevers(savedLevers);
      } else {
        setLevers(buildLeversFromBudget(currentBudget, allMonths, categoriesMeta, lang));
      }
      setConfig(
        loadStored<SimulatorConfig>(STORAGE_KEYS_NEW.savingsSimulatorConfig, {
          initialReserve: 0,
          horizon: '12m',
          customMonthlyBaseline: null,
        })
      );
    };
    window.addEventListener(BACKUP_RESTORED_EVENT, syncSimulator);
    window.addEventListener('storage', syncSimulator);
    return () => {
      window.removeEventListener(BACKUP_RESTORED_EVENT, syncSimulator);
      window.removeEventListener('storage', syncSimulator);
    };
  }, [currentBudget, allMonths, categoriesMeta, lang]);

  useEffect(() => {
    if (!savedRateNotice) return;
    const t = window.setTimeout(() => setSavedRateNotice(null), 3000);
    return () => window.clearTimeout(t);
  }, [savedRateNotice]);

  // Baseline monthly surplus from active month (or average of months with expenses)
  const autoBaselineMonthly = useMemo(() => {
    const currentSpent = calculateTotalSpent(currentBudget.expenses);
    const currentSurplus = currentBudget.salary - currentSpent;
    const recordedMonths = Object.values(allMonths).filter(
      (m) => m.salary > 0 && m.expenses.length > 0
    );
    if (recordedMonths.length >= 2) {
      const avgSurplus =
        recordedMonths.reduce((s, m) => s + (m.salary - calculateTotalSpent(m.expenses)), 0) /
        recordedMonths.length;
      return Math.round(avgSurplus);
    }
    return Math.round(currentSurplus);
  }, [currentBudget, allMonths]);

  const effectiveMonthlyBaseline =
    config.customMonthlyBaseline !== null ? config.customMonthlyBaseline : autoBaselineMonthly;

  const remainingMonthsInCurrentYear = useMemo(() => {
    const m = Math.max(1, Math.min(12, currentBudget.month || 1));
    return Math.max(1, 12 - m + 1);
  }, [currentBudget.month]);

  const horizonMonths =
    config.horizon === 'year_end'
      ? remainingMonthsInCurrentYear
      : config.horizon === '24m'
      ? 24
      : 12;

  // Compute monthly savings unlocked by active sliders
  const leverCalculations = useMemo(() => {
    return levers.map((l) => {
      const monthlySaved = l.enabled ? (l.monthlyAmount * l.reductionPct) / 100 : 0;
      return {
        ...l,
        monthlySaved,
        annualSaved: monthlySaved * 12,
      };
    });
  }, [levers]);

  const totalMonthlyCut = useMemo(
    () => leverCalculations.reduce((s, l) => s + l.monthlySaved, 0),
    [leverCalculations]
  );

  const totalAnnualExtra = totalMonthlyCut * 12;
  const totalYearEndExtra = totalMonthlyCut * remainingMonthsInCurrentYear;
  const totalHorizonExtra = totalMonthlyCut * horizonMonths;

  const simulatedMonthlySavings = effectiveMonthlyBaseline + totalMonthlyCut;

  const simulatedEndTotal = config.initialReserve + simulatedMonthlySavings * horizonMonths;

  const baselineSavingsRate =
    currentBudget.salary > 0
      ? Math.max(0, Math.round((effectiveMonthlyBaseline / currentBudget.salary) * 100))
      : 0;
  const simulatedSavingsRate =
    currentBudget.salary > 0
      ? Math.max(0, Math.min(100, Math.round((simulatedMonthlySavings / currentBudget.salary) * 100)))
      : 0;

  const salaryMonthsFreed =
    currentBudget.salary > 0 ? totalAnnualExtra / currentBudget.salary : 0;

  // Month-by-month projection points for the SVG dual-line chart
  const projectionSeries = useMemo(() => {
    const startMonth = currentBudget.month || 1;
    const startYear = currentBudget.year || new Date().getFullYear();

    return Array.from({ length: horizonMonths }, (_, idx) => {
      const step = idx + 1;
      const offsetMonth = startMonth - 1 + idx;
      const mYear = startYear + Math.floor(offsetMonth / 12);
      const mNum = (offsetMonth % 12) + 1;
      const labelShort = getMonthLabel(mYear, mNum, lang).split(' ')[0];

      const baselineCumulative = config.initialReserve + effectiveMonthlyBaseline * step;
      const simulatedCumulative = config.initialReserve + simulatedMonthlySavings * step;
      const extraGain = simulatedCumulative - baselineCumulative;

      return {
        step,
        labelShort,
        fullLabel: getMonthLabel(mYear, mNum, lang),
        baselineCumulative,
        simulatedCumulative,
        extraGain,
      };
    });
  }, [
    horizonMonths,
    currentBudget.month,
    currentBudget.year,
    config.initialReserve,
    effectiveMonthlyBaseline,
    simulatedMonthlySavings,
    lang,
  ]);

  const activePoint =
    selectedMonthIdx !== null && projectionSeries[selectedMonthIdx]
      ? projectionSeries[selectedMonthIdx]
      : projectionSeries[projectionSeries.length - 1];

  // SVG Chart Geometry
  const chartW = 640;
  const chartH = 220;
  const padL = 56;
  const padR = 20;
  const padT = 20;
  const padB = 34;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;

  const allYValues = projectionSeries.flatMap((p) => [
    p.baselineCumulative,
    p.simulatedCumulative,
    config.initialReserve,
  ]);
  const minVal = Math.min(0, ...allYValues);
  const maxVal = Math.max(1000, ...allYValues);
  const ySpan = Math.max(1, maxVal - minVal);

  const getX = (idx: number) =>
    projectionSeries.length <= 1
      ? padL + plotW / 2
      : padL + (idx / (projectionSeries.length - 1)) * plotW;

  const getY = (val: number) => padT + plotH - ((val - minVal) / ySpan) * plotH;

  const baselinePath = projectionSeries
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${getX(idx).toFixed(1)} ${getY(p.baselineCumulative).toFixed(1)}`)
    .join(' ');

  const simulatedPath = projectionSeries
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${getX(idx).toFixed(1)} ${getY(p.simulatedCumulative).toFixed(1)}`)
    .join(' ');

  const simulatedAreaPath =
    projectionSeries.length > 0
      ? `${simulatedPath} L ${getX(projectionSeries.length - 1).toFixed(1)} ${(padT + plotH).toFixed(1)} L ${getX(0).toFixed(1)} ${(padT + plotH).toFixed(1)} Z`
      : '';

  const applyPresetPct = (pct: number) => {
    playTapSound();
    setLevers((prev) => prev.map((l) => ({ ...l, enabled: pct > 0 ? true : l.enabled, reductionPct: pct })));
  };

  const handleSyncFromBudget = () => {
    playTapSound();
    const fresh = buildLeversFromBudget(currentBudget, allMonths, categoriesMeta, lang);
    const customOnly = levers.filter((l) => l.source === 'custom');
    setLevers([...fresh, ...customOnly]);
    onNotify?.(
      isAr
        ? 'تم تحديث البنود غير الضرورية انطلاقاً من مصاريف شهرك الحالي'
        : 'Postes non essentiels actualisés depuis votre budget du mois'
    );
  };

  const handleAddCustomLever = (e: React.FormEvent) => {
    e.preventDefault();
    const rawAmt = parseFloat(newAmount.replace(',', '.'));
    if (!newTitle.trim() || !Number.isFinite(rawAmt) || rawAmt <= 0) return;
    const monthlyEquivalent =
      newCadence === 'daily'
        ? Math.round(rawAmt * 30)
        : newCadence === 'weekly'
        ? Math.round(rawAmt * 4.33)
        : Math.round(rawAmt);

    playTapSound();
    setLevers((prev) => [
      {
        id: `custom-${Date.now()}`,
        titleAr: newTitle.trim(),
        titleFr: newTitle.trim(),
        monthlyAmount: monthlyEquivalent,
        reductionPct: 50,
        enabled: true,
        source: 'custom',
        emoji: '✂️',
      },
      ...prev,
    ]);
    setNewTitle('');
    setNewAmount('');
    setShowAddForm(false);
  };

  const handleAdoptTargetSavingsRate = () => {
    if (currentBudget.salary <= 0) return;
    playCoinChime(true);
    saveStored(STORAGE_KEYS_NEW.targetSavingsRate, simulatedSavingsRate);
    const msg = isAr
      ? `تم اعتماد ${simulatedSavingsRate}% كهدف شهري للادخار في التطبيق`
      : `${simulatedSavingsRate}% défini comme nouvel objectif d’épargne mensuel`;
    setSavedRateNotice(msg);
    onNotify?.(msg);
  };

  // Goal acceleration preview (if goals exist)
  const activeGoals = goals.filter((g) => g.targetAmount > g.currentAmount);
  const topGoal = activeGoals[0];
  const topGoalRemaining = topGoal ? Math.max(0, topGoal.targetAmount - topGoal.currentAmount) : 0;
  const topGoalCoveragePct =
    topGoalRemaining > 0 ? Math.min(100, Math.round((totalAnnualExtra / topGoalRemaining) * 100)) : 0;

  return (
    <div className="space-y-4">
      {/* Header Banner */}
      <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-[#0B1F2E] via-[#0D3138] to-[#064E3B] text-white border border-teal-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div className="w-11 h-11 rounded-2xl bg-emerald-500/20 border border-emerald-400/35 flex items-center justify-center shrink-0">
            <PiggyBank className="w-5 h-5 text-emerald-300" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-black truncate">
              {isAr ? 'محاكي تقليص المصاريف وتراكم المدخرات' : 'Simulateur d’Épargne & Réduction des Extras'}
            </h3>
            <p className="text-[11px] sm:text-xs text-slate-300 leading-relaxed">
              {isAr
                ? 'حرّك أشرطة التقليص للمصاريف غير الضرورية وشاهد أثرها المباشر على رصيدك في نهاية السنة'
                : 'Ajustez vos postes non essentiels et visualisez l’accumulation nette en fin d’année'}
            </p>
          </div>
        </div>

        <div className="text-start sm:text-end shrink-0 font-mono tabular-nums bg-white/10 border border-white/15 rounded-2xl px-3.5 py-2">
          <span className="text-[10px] text-emerald-300 font-sans font-bold block">
            {isAr ? 'الزيادة السنوية الصافية (12 شهر)' : 'Gain annuel net (12 mois)'}
          </span>
          <span className="text-lg sm:text-xl font-black text-white">
            +{formatMAD(totalAnnualExtra, lang)}
          </span>
        </div>
      </div>

      {/* 4 Key Simulation KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div className="p-3.5 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 space-y-1">
          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block">
            {isAr ? 'وفر شهري إضافي' : 'Économie mensuelle'}
          </span>
          <strong className="text-base sm:text-lg font-black font-mono tabular-nums text-emerald-700 dark:text-emerald-400 block">
            +{formatMAD(totalMonthlyCut, lang)}
          </strong>
          <span className="text-[10.5px] font-mono tabular-nums text-slate-500 dark:text-slate-400 block">
            {isAr ? `باقي ${currentBudget.year}: +${formatMAD(totalYearEndExtra, lang)}` : `Fin ${currentBudget.year}: +${formatMAD(totalYearEndExtra, lang)}`}
          </span>
        </div>

        <div className="p-3.5 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 space-y-1">
          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block">
            {isAr ? `المدخرات بعد ${horizonMonths} شهر` : `Cumul sur ${horizonMonths} mois`}
          </span>
          <strong className="text-base sm:text-lg font-black font-mono tabular-nums text-slate-900 dark:text-white block">
            {formatMAD(simulatedEndTotal, lang)}
          </strong>
          <span className="text-[10.5px] font-mono tabular-nums text-emerald-600 dark:text-emerald-400 font-bold block">
            +{formatMAD(totalHorizonExtra, lang)} {isAr ? 'بفضل التقليص' : 'grâce aux coupes'}
          </span>
        </div>

        <div className="p-3.5 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 space-y-1">
          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block">
            {isAr ? 'معدل الادخار الجديد' : 'Nouveau taux d’épargne'}
          </span>
          <strong className="text-base sm:text-lg font-black font-mono tabular-nums text-teal-700 dark:text-emerald-400 block">
            {simulatedSavingsRate}%
          </strong>
          <span className="text-[10.5px] font-mono tabular-nums text-slate-500 dark:text-slate-400 block">
            {isAr ? `مقابل ${baselineSavingsRate}% حالياً` : `vs ${baselineSavingsRate}% actuel`}
          </span>
        </div>

        <div className="p-3.5 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 space-y-1">
          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block">
            {isAr ? 'المكافئ بالراتب' : 'Équivalent salaire'}
          </span>
          <strong className="text-base sm:text-lg font-black font-mono tabular-nums text-indigo-700 dark:text-indigo-300 block">
            {salaryMonthsFreed.toFixed(1)} {isAr ? 'أشهر' : 'mois'}
          </strong>
          <span className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate block">
            {topGoal
              ? isAr
                ? `يغطي ${topGoalCoveragePct}% من «${topGoal.title}»`
                : `Couvre ${topGoalCoveragePct}% de « ${topGoal.title} »`
              : isAr
              ? 'وفر إضافي محرّر سنوياً'
              : 'Marge annuelle libérée'}
          </span>
        </div>
      </div>

      {/* Interactive Horizon + Baseline Controls */}
      <div className="p-3.5 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        {/* Horizon Switcher */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300 inline-flex items-center gap-1 me-1">
            <CalendarRange className="w-3.5 h-3.5 text-teal-600 dark:text-emerald-400" />
            <span>{isAr ? 'المدة:' : 'Horizon :'}</span>
          </span>
          {(
            [
              {
                id: 'year_end',
                labelAr: `نهاية ${currentBudget.year} (${remainingMonthsInCurrentYear} ش)`,
                labelFr: `Fin ${currentBudget.year} (${remainingMonthsInCurrentYear}m)`,
              },
              { id: '12m', labelAr: 'سنة كاملة (12 شهر)', labelFr: '12 mois complets' },
              { id: '24m', labelAr: 'سنتان (24 شهر)', labelFr: '24 mois' },
            ] as const
          ).map((h) => {
            const active = config.horizon === h.id;
            return (
              <button
                key={h.id}
                type="button"
                onClick={() => {
                  playTapSound();
                  setSelectedMonthIdx(null);
                  setConfig((prev) => ({ ...prev, horizon: h.id }));
                }}
                className={`min-h-[36px] px-3 py-1 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                  active
                    ? 'bg-teal-700 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {isAr ? h.labelAr : h.labelFr}
              </button>
            );
          })}
        </div>

        {/* Starting Reserve & Baseline Monthly Surplus Inputs */}
        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <label className="inline-flex items-center gap-1.5">
            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
              {isAr ? 'مدخرات حالية:' : 'Réserve init. :'}
            </span>
            <input
              type="number"
              min="0"
              step="100"
              value={config.initialReserve}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                setConfig((prev) => ({
                  ...prev,
                  initialReserve: Number.isFinite(v) && v >= 0 ? v : 0,
                }));
              }}
              className="w-24 h-9 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 font-mono font-bold text-slate-900 dark:text-white text-center"
            />
          </label>

          <label className="inline-flex items-center gap-1.5">
            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
              {isAr ? 'الفائض الشهري الأساسي:' : 'Surplus de base/m :'}
            </span>
            <input
              type="number"
              step="50"
              value={effectiveMonthlyBaseline}
              onChange={(e) => {
                const raw = e.target.value;
                if (raw === '') {
                  setConfig((prev) => ({ ...prev, customMonthlyBaseline: null }));
                  return;
                }
                const v = parseFloat(raw);
                setConfig((prev) => ({
                  ...prev,
                  customMonthlyBaseline: Number.isFinite(v) ? v : null,
                }));
              }}
              className="w-24 h-9 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 font-mono font-bold text-slate-900 dark:text-white text-center"
            />
          </label>

          {config.customMonthlyBaseline !== null && (
            <button
              type="button"
              onClick={() => setConfig((prev) => ({ ...prev, customMonthlyBaseline: null }))}
              className="text-[11px] font-bold text-teal-700 dark:text-emerald-400 hover:underline cursor-pointer"
            >
              {isAr ? 'تلقائي' : 'Auto'}
            </button>
          )}
        </div>
      </div>

      {/* Dual-Line Accumulation Chart */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <h4 className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white">
              {isAr ? 'منحنى تراكم المدخرات (قبل وبعد التقليص)' : 'Courbe d’accumulation comparée'}
            </h4>
          </div>

          <div className="flex items-center gap-3 text-[11px] font-bold">
            <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
              <span className="w-3 h-0.5 border-t-2 border-dashed border-slate-400 inline-block" />
              <span>{isAr ? 'المسار الحالي' : 'Actuel'}</span>
            </span>
            <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400">
              <span className="w-3 h-1 rounded-full bg-emerald-600 inline-block" />
              <span>{isAr ? 'بعد المحاكاة' : 'Simulé'}</span>
            </span>
          </div>
        </div>

        {/* SVG Chart */}
        <div dir="ltr" className="w-full overflow-x-auto">
          <svg
            viewBox={`0 0 ${chartW} ${chartH}`}
            className="w-full min-w-[440px] h-auto select-none"
            role="img"
            aria-label={isAr ? 'مبيان تراكم المدخرات' : 'Graphique d’épargne'}
          >
            <defs>
              <linearGradient id={simGradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#10B981" stopOpacity="0.28" />
                <stop offset="100%" stopColor="#10B981" stopOpacity="0.02" />
              </linearGradient>
            </defs>

            {/* Horizontal Grid Lines */}
            {[0, 0.25, 0.5, 0.75, 1].map((t) => {
              const y = padT + plotH * (1 - t);
              const val = Math.round(minVal + ySpan * t);
              return (
                <g key={t}>
                  <line
                    x1={padL}
                    x2={chartW - padR}
                    y1={y}
                    y2={y}
                    stroke="currentColor"
                    className="text-slate-200 dark:text-slate-800"
                    strokeWidth="1"
                  />
                  <text
                    x={padL - 8}
                    y={y + 3}
                    textAnchor="end"
                    className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono"
                  >
                    {val >= 1000 || val <= -1000 ? `${(val / 1000).toFixed(1)}k` : val}
                  </text>
                </g>
              );
            })}

            {/* Area Under Simulated Line */}
            {simulatedAreaPath && <path d={simulatedAreaPath} fill={`url(#${simGradId})`} />}

            {/* Baseline Dashed Line */}
            {baselinePath && (
              <path
                d={baselinePath}
                fill="none"
                stroke="#94A3B8"
                strokeWidth="2"
                strokeDasharray="5 5"
              />
            )}

            {/* Simulated Line */}
            {simulatedPath && (
              <path
                d={simulatedPath}
                fill="none"
                stroke="#059669"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}

            {/* Interactive Month Points */}
            {projectionSeries.map((pt, idx) => {
              const cx = getX(idx);
              const cySim = getY(pt.simulatedCumulative);
              const cyBase = getY(pt.baselineCumulative);
              const isSelected =
                selectedMonthIdx !== null
                  ? selectedMonthIdx === idx
                  : idx === projectionSeries.length - 1;

              const showXLabel =
                projectionSeries.length <= 12 || idx % 2 === 0 || idx === projectionSeries.length - 1;

              return (
                <g
                  key={pt.step}
                  className="cursor-pointer"
                  onMouseEnter={() => setSelectedMonthIdx(idx)}
                  onClick={() => {
                    playTapSound();
                    setSelectedMonthIdx(idx);
                  }}
                >
                  <rect
                    x={cx - Math.max(10, plotW / Math.max(1, projectionSeries.length) / 2)}
                    y={padT}
                    width={Math.max(20, plotW / Math.max(1, projectionSeries.length))}
                    height={plotH}
                    fill="transparent"
                  />
                  {isSelected && (
                    <line
                      x1={cx}
                      x2={cx}
                      y1={padT}
                      y2={padT + plotH}
                      stroke="#10B981"
                      strokeOpacity="0.35"
                      strokeWidth="1.5"
                    />
                  )}
                  <circle
                    cx={cx}
                    cy={cyBase}
                    r={isSelected ? 4 : 2.5}
                    fill="#94A3B8"
                  />
                  <circle
                    cx={cx}
                    cy={cySim}
                    r={isSelected ? 5.5 : 3.5}
                    fill="#059669"
                    stroke="#FFFFFF"
                    strokeWidth="1.5"
                  />
                  {showXLabel && (
                    <text
                      x={cx}
                      y={chartH - 10}
                      textAnchor="middle"
                      className={`text-[9.5px] font-mono ${
                        isSelected
                          ? 'fill-emerald-700 dark:fill-emerald-400 font-bold'
                          : 'fill-slate-400 dark:fill-slate-500'
                      }`}
                    >
                      {pt.labelShort}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </div>

        {/* Selected / Final Month Comparison Bar */}
        {activePoint && (
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-extrabold text-slate-800 dark:text-slate-100">
              {activePoint.fullLabel} ({isAr ? `الشهر ${activePoint.step}` : `Mois ${activePoint.step}`})
            </span>
            <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums">
              <span className="text-slate-500 dark:text-slate-400">
                {isAr ? 'حالي:' : 'Actuel :'} <strong>{formatMAD(activePoint.baselineCumulative, lang)}</strong>
              </span>
              <span className="text-emerald-700 dark:text-emerald-400 font-bold">
                {isAr ? 'محاكى:' : 'Simulé :'} <strong>{formatMAD(activePoint.simulatedCumulative, lang)}</strong>
              </span>
              <span className="px-2 py-0.5 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 font-black">
                +{formatMAD(activePoint.extraGain, lang)}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Presets + Sync Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300 inline-flex items-center gap-1 me-1">
            <SlidersHorizontal className="w-3.5 h-3.5 text-teal-600 dark:text-emerald-400" />
            <span>{isAr ? 'سيناريوهات سريعة:' : 'Scénarios rapides :'}</span>
          </span>
          {[
            { pct: 25, labelAr: 'خفيف (-25%)', labelFr: 'Léger (-25%)' },
            { pct: 50, labelAr: 'متوازن (-50%)', labelFr: 'Équilibré (-50%)' },
            { pct: 75, labelAr: 'قوي (-75%)', labelFr: 'Strict (-75%)' },
            { pct: 100, labelAr: 'توقف كامل (-100%)', labelFr: 'Total (-100%)' },
          ].map((p) => (
            <button
              key={p.pct}
              type="button"
              onClick={() => applyPresetPct(p.pct)}
              className="min-h-[34px] px-2.5 py-1 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 hover:border-emerald-500 text-[11px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer transition-colors"
            >
              {isAr ? p.labelAr : p.labelFr}
            </button>
          ))}
          <button
            type="button"
            onClick={() => applyPresetPct(0)}
            className="min-h-[34px] px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-[11px] font-bold text-slate-600 dark:text-slate-300 inline-flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>{isAr ? 'تصفير' : '0%'}</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleSyncFromBudget}
            className="min-h-[34px] px-2.5 py-1 rounded-xl bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800 text-teal-800 dark:text-emerald-300 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
            <span>{isAr ? 'استخلاص من مصاريف الشهر' : 'Depuis ce mois'}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowAddForm((prev) => !prev)}
            className="min-h-[34px] px-3 py-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{isAr ? 'إضافة مصروف للتجربة' : 'Ajouter poste'}</span>
          </button>
        </div>
      </div>

      {/* Add Custom Discretionary Expense Form */}
      {showAddForm && (
        <form
          onSubmit={handleAddCustomLever}
          className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-12 gap-2"
        >
          <input
            type="text"
            required
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder={isAr ? 'مثال: وجبات سريعة، ألعاب، ملابس غير ضرورية...' : 'Ex: Snacks, sorties, achats impulsifs...'}
            className="sm:col-span-5 h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-xs text-slate-900 dark:text-white"
          />
          <input
            type="number"
            required
            min="1"
            step="any"
            value={newAmount}
            onChange={(e) => setNewAmount(e.target.value)}
            placeholder={isAr ? 'المبلغ (د.م)' : 'Montant (MAD)'}
            className="sm:col-span-3 h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-xs font-mono text-slate-900 dark:text-white"
          />
          <select
            value={newCadence}
            onChange={(e) => setNewCadence(e.target.value as 'monthly' | 'weekly' | 'daily')}
            className="sm:col-span-2 h-10 px-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-xs font-bold text-slate-900 dark:text-white"
          >
            <option value="monthly">{isAr ? 'شهرياً' : 'Par mois'}</option>
            <option value="weekly">{isAr ? 'أسبوعياً' : 'Par sem.'}</option>
            <option value="daily">{isAr ? 'يومياً' : 'Par jour'}</option>
          </select>
          <button
            type="submit"
            className="sm:col-span-2 h-10 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
          >
            {isAr ? '+ إضافة' : '+ Ajouter'}
          </button>
        </form>
      )}

      {/* Interactive Reduction Levers List */}
      <div className="space-y-2.5">
        {leverCalculations.map((lever) => (
          <div
            key={lever.id}
            className={`p-3.5 rounded-2xl border transition-colors space-y-2.5 ${
              lever.enabled
                ? 'bg-white dark:bg-[#111827] border-slate-200 dark:border-slate-800'
                : 'bg-slate-100/70 dark:bg-slate-900/40 border-slate-200/60 dark:border-slate-800/60 opacity-65'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex items-center gap-2.5 cursor-pointer min-w-0 flex-1">
                <input
                  type="checkbox"
                  checked={lever.enabled}
                  onChange={() => {
                    playTapSound();
                    setLevers((prev) =>
                      prev.map((x) => (x.id === lever.id ? { ...x, enabled: !x.enabled } : x))
                    );
                  }}
                  className="w-4 h-4 accent-emerald-600 rounded cursor-pointer shrink-0"
                />
                <span className="text-sm shrink-0" aria-hidden="true">
                  {lever.emoji || '✂️'}
                </span>
                <div className="min-w-0">
                  <span className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white block truncate">
                    {isAr ? lever.titleAr : lever.titleFr}
                  </span>
                  <span className="text-[10.5px] text-slate-500 dark:text-slate-400">
                    {lever.source === 'budget_auto'
                      ? isAr ? 'من ميزانيتك الفعلية' : 'Issu de votre budget'
                      : lever.source === 'custom'
                      ? isAr ? 'مضاف يدوياً' : 'Personnalisé'
                      : isAr ? 'مصروف اختياري مقترح' : 'Poste suggéré'}
                  </span>
                </div>
              </label>

              <div className="flex items-center gap-2 shrink-0">
                <div className="flex items-center gap-1 text-xs">
                  <span className="text-[10.5px] text-slate-400">{isAr ? 'شهري:' : 'Mensuel:'}</span>
                  <input
                    type="number"
                    min="0"
                    step="10"
                    value={lever.monthlyAmount}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      setLevers((prev) =>
                        prev.map((x) =>
                          x.id === lever.id
                            ? { ...x, monthlyAmount: Number.isFinite(val) && val >= 0 ? val : 0 }
                            : x
                        )
                      );
                    }}
                    className="w-20 h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono font-bold text-center text-slate-900 dark:text-white"
                  />
                </div>
                {levers.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setLevers((prev) => prev.filter((x) => x.id !== lever.id))}
                    title={isAr ? 'حذف البند' : 'Supprimer'}
                    aria-label={isAr ? 'حذف البند' : 'Supprimer'}
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Slider + Live Monthly & Annual Impact */}
            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
              <div className="flex-1 flex items-center gap-2.5">
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 shrink-0">
                  {isAr ? 'تقليص:' : 'Réduire :'}
                </span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  disabled={!lever.enabled}
                  value={lever.reductionPct}
                  onChange={(e) => {
                    const pct = parseInt(e.target.value, 10);
                    setLevers((prev) =>
                      prev.map((x) => (x.id === lever.id ? { ...x, reductionPct: pct } : x))
                    );
                  }}
                  className="flex-1 accent-emerald-600 cursor-pointer"
                />
                <span className="w-11 text-center font-mono tabular-nums text-xs font-black text-emerald-700 dark:text-emerald-400 shrink-0">
                  -{lever.reductionPct}%
                </span>
              </div>

              <div className="flex items-center justify-between sm:justify-end gap-3 text-[11px] font-mono tabular-nums shrink-0 pt-1 sm:pt-0 border-t sm:border-t-0 border-slate-100 dark:border-slate-800">
                <span className="text-slate-600 dark:text-slate-300">
                  +{formatMAD(lever.monthlySaved, lang)}/{isAr ? 'ش' : 'm'}
                </span>
                <span className="font-black text-emerald-700 dark:text-emerald-400">
                  +{formatMAD(lever.annualSaved, lang)}/{isAr ? 'سنة' : 'an'}
                </span>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Bottom Action Footer: Apply New Savings Rate Target */}
      <div className="p-3.5 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-2.5">
          <Sparkles className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5 sm:mt-0" />
          <div className="text-xs">
            <p className="font-bold text-emerald-950 dark:text-emerald-200">
              {isAr
                ? `بتطبيق هذا التقليص يرتفع ادخارك السنوي إلى ${formatMAD(simulatedMonthlySavings * 12, lang)}`
                : `Avec ces coupes, votre épargne sur 12 mois atteint ${formatMAD(simulatedMonthlySavings * 12, lang)}`}
            </p>
            {savedRateNotice && (
              <p className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1 mt-0.5">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{savedRateNotice}</span>
              </p>
            )}
          </div>
        </div>

        {currentBudget.salary > 0 && (
          <button
            type="button"
            onClick={handleAdoptTargetSavingsRate}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer transition-colors"
          >
            <Target className="w-3.5 h-3.5" />
            <span>
              {isAr
                ? `اعتماد ${simulatedSavingsRate}% كهدف ادخار`
                : `Adopter ${simulatedSavingsRate}% comme objectif`}
            </span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
};
