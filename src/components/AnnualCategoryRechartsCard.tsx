import React, { useEffect, useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  PieChart as RechartsPieChart,
  Pie,
  Cell,
  Tooltip,
  BarChart as RechartsBarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
} from 'recharts';
import {
  PieChart as PieChartIcon,
  BarChart3,
  Layers,
  Sparkles,
  Calendar,
  RotateCcw,
  ArrowUpRight,
} from 'lucide-react';
import {
  MonthBudget,
  CategoryMeta,
  PaymentAccountSource,
  OPEN_EXPENSE_NATURES,
  OPEN_EXPENSE_NATURE_ORDER,
} from '../types/budget';
import {
  formatMAD,
  calculateOpenClassificationTotals,
  calculateCategoryAllocated,
  calculateTotalAllocated,
  calculateTotalSpent,
  getExpenseNatureMeta,
  getMonthId,
  getMonthLabel,
  PAYMENT_ACCOUNT_ORDER,
  PAYMENT_ACCOUNT_META,
} from '../utils/budgetUtils';
import { Language, TRANSLATIONS } from '../i18n/translations';
import { playTapSound } from '../services/audioService';

export interface AnnualCategoryRechartsCardProps {
  months: Record<string, MonthBudget>;
  selectedYear: number;
  analysisBudget?: MonthBudget;
  categoriesMeta?: CategoryMeta[];
  lang: Language;
  onNavigateToMonth?: (year: number, month: number) => void;
}

type DataScope = 'annual_actual' | 'month_actual' | 'planned_envelopes';
type ChartViewMode = 'donut' | 'bars' | 'monthly_trend';

interface CategorySlice {
  id: string;
  label: string;
  shortLabel: string;
  emoji: string;
  color: string;
  amount: number;
  pct: number;
  pctExact: number;
  count: number;
  activeMonthsCount: number;
  peakMonthNum: number | null;
  peakMonthAmount: number;
}

interface MonthlyCategoryRow {
  monthNum: number;
  monthLabel: string;
  shortMonth: string;
  hasData: boolean;
  total: number;
  food: number;
  essentials: number;
  occasions_luxuries: number;
  debts_savings: number;
  divers: number;
  custom: number;
}

interface CustomTooltipEntry {
  name?: string | number;
  value?: number | string | ReadonlyArray<number | string>;
  color?: string;
  dataKey?: string | number | ((obj: Record<string, unknown>) => unknown);
  payload?: Record<string, unknown>;
}

const CATEGORY_COLORS: Record<string, string> = {
  food: '#0d9488',
  essentials: '#059669',
  occasions_luxuries: '#f59e0b',
  debts_savings: '#4f46e5',
  divers: '#0284c7',
  custom: '#9333ea',
};

const CUSTOM_PALETTE = ['#9333ea', '#db2777', '#0891b2', '#65a30d', '#ea580c'];

function getCategoryColor(id: string, customIndex = 0): string {
  if (CATEGORY_COLORS[id]) return CATEGORY_COLORS[id];
  return CUSTOM_PALETTE[customIndex % CUSTOM_PALETTE.length];
}

function getShortMonthName(monthIndex: number, lang: Language, monthsList: string[]): string {
  const full = monthsList[monthIndex] || `${monthIndex + 1}`;
  if (lang === 'fr') return full.slice(0, 3);
  return full;
}

export const AnnualCategoryRechartsCard: React.FC<AnnualCategoryRechartsCardProps> = ({
  months,
  selectedYear,
  analysisBudget,
  categoriesMeta = [],
  lang,
  onNavigateToMonth,
}) => {
  const t = TRANSLATIONS[lang];
  const isAr = lang === 'ar';

  const [scope, setScope] = useState<DataScope>('annual_actual');
  const [chartMode, setChartMode] = useState<ChartViewMode>('donut');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [hoveredCategoryId, setHoveredCategoryId] = useState<string | null>(null);
  const [selectedMonthNum, setSelectedMonthNum] = useState<number>(
    analysisBudget && analysisBudget.year === selectedYear
      ? analysisBudget.month
      : new Date().getMonth() + 1
  );

  useEffect(() => {
    setSelectedCategoryId(null);
    setHoveredCategoryId(null);
    if (analysisBudget && analysisBudget.year === selectedYear) {
      setSelectedMonthNum(analysisBudget.month);
    }
  }, [selectedYear, analysisBudget]);

  // Sync month selector if year changes or analysisBudget switches
  const yearBudgets = useMemo(() => {
    return Array.from({ length: 12 }, (_, idx) => {
      const mNum = idx + 1;
      return months[getMonthId(selectedYear, mNum)];
    });
  }, [months, selectedYear]);

  const availableMonthsInYear = useMemo(
    () => yearBudgets.filter((b): b is MonthBudget => Boolean(b)),
    [yearBudgets]
  );

  const effectiveMonthBudget = useMemo(() => {
    const picked = months[getMonthId(selectedYear, selectedMonthNum)];
    if (picked) return picked;
    if (analysisBudget && analysisBudget.year === selectedYear) return analysisBudget;
    return availableMonthsInYear[0];
  }, [months, selectedYear, selectedMonthNum, analysisBudget, availableMonthsInYear]);

  // Compute detailed annual & monthly category breakdown across all 12 months
  const analytics = useMemo(() => {
    const annualCategoryMap: Record<
      string,
      {
        id: string;
        label: string;
        shortLabel: string;
        emoji: string;
        amount: number;
        count: number;
        activeMonthsCount: number;
        peakMonthNum: number | null;
        peakMonthAmount: number;
      }
    > = {};

    OPEN_EXPENSE_NATURE_ORDER.forEach((key) => {
      const meta = OPEN_EXPENSE_NATURES[key];
      annualCategoryMap[key] = {
        id: key,
        label: isAr ? meta.titleAr : meta.titleFr,
        shortLabel: isAr ? meta.shortAr : meta.shortFr,
        emoji: meta.emoji,
        amount: 0,
        count: 0,
        activeMonthsCount: 0,
        peakMonthNum: null,
        peakMonthAmount: 0,
      };
    });

    let totalAnnualSpent = 0;
    let totalAnnualAllocated = 0;
    let totalAnnualFromEnvelopes = 0;
    let totalAnnualDirect = 0;
    let totalEssentialsAlloc = 0;
    let totalOccasionsAlloc = 0;
    let totalDebtsAlloc = 0;
    const annualAccounts: Record<PaymentAccountSource, number> = {
      especes: 0,
      cih: 0,
      attijari: 0,
    };

    const monthlyRows: MonthlyCategoryRow[] = yearBudgets.map((budget, idx) => {
      const monthNum = idx + 1;
      const monthLabel = t.monthsList[idx] || `${monthNum}`;
      const shortMonth = getShortMonthName(idx, lang, t.monthsList);

      if (!budget) {
        return {
          monthNum,
          monthLabel,
          shortMonth,
          hasData: false,
          total: 0,
          food: 0,
          essentials: 0,
          occasions_luxuries: 0,
          debts_savings: 0,
          divers: 0,
          custom: 0,
        };
      }

      totalAnnualAllocated += calculateTotalAllocated(budget.items);
      totalEssentialsAlloc += calculateCategoryAllocated(budget.items, 'essentials');
      totalOccasionsAlloc += calculateCategoryAllocated(budget.items, 'occasions_luxuries');
      totalDebtsAlloc += calculateCategoryAllocated(budget.items, 'debts_savings');

      const openTotals = calculateOpenClassificationTotals(budget, categoriesMeta, lang);
      const mSpent = calculateTotalSpent(budget.expenses);
      totalAnnualSpent += mSpent;
      totalAnnualFromEnvelopes += openTotals.fromEnvelopesSpent;
      totalAnnualDirect += openTotals.directUnlinkedSpent;

      (budget.expenses || []).forEach((exp) => {
        const src: PaymentAccountSource =
          exp.paymentSource === 'cih' || exp.paymentSource === 'attijari' || exp.paymentSource === 'especes'
            ? exp.paymentSource
            : 'especes';
        annualAccounts[src] += Number(exp.amount) || 0;
      });

      let monthCustomTotal = 0;
      Object.entries(openTotals.byNature).forEach(([catId, info]) => {
        if (!annualCategoryMap[catId]) {
          const natureMeta = getExpenseNatureMeta(catId, categoriesMeta, lang);
          annualCategoryMap[catId] = {
            id: catId,
            label: natureMeta.label,
            shortLabel: natureMeta.shortLabel,
            emoji: natureMeta.emoji,
            amount: 0,
            count: 0,
            activeMonthsCount: 0,
            peakMonthNum: null,
            peakMonthAmount: 0,
          };
        }
        const entry = annualCategoryMap[catId];
        entry.amount += info.amount;
        entry.count += info.count;
        if (info.amount > 0) {
          entry.activeMonthsCount += 1;
          if (info.amount > entry.peakMonthAmount) {
            entry.peakMonthAmount = info.amount;
            entry.peakMonthNum = monthNum;
          }
        }
        if (!(OPEN_EXPENSE_NATURE_ORDER as readonly string[]).includes(catId)) {
          monthCustomTotal += info.amount;
        }
      });

      return {
        monthNum,
        monthLabel,
        shortMonth,
        hasData: true,
        total: Number(mSpent.toFixed(2)),
        food: Number((openTotals.byNature.food?.amount || 0).toFixed(2)),
        essentials: Number((openTotals.byNature.essentials?.amount || 0).toFixed(2)),
        occasions_luxuries: Number((openTotals.byNature.occasions_luxuries?.amount || 0).toFixed(2)),
        debts_savings: Number((openTotals.byNature.debts_savings?.amount || 0).toFixed(2)),
        divers: Number((openTotals.byNature.divers?.amount || 0).toFixed(2)),
        custom: Number(monthCustomTotal.toFixed(2)),
      };
    });

    const buildSlices = (
      rawList: Array<{
        id: string;
        label: string;
        shortLabel: string;
        emoji: string;
        amount: number;
        count: number;
        activeMonthsCount: number;
        peakMonthNum: number | null;
        peakMonthAmount: number;
      }>,
      denominator: number
    ): CategorySlice[] => {
      let customIdx = 0;
      const den = denominator > 0 ? denominator : 1;
      return rawList
        .filter((r) => r.amount > 0)
        .sort((a, b) => b.amount - a.amount)
        .map((r) => {
          const isStd = Boolean(CATEGORY_COLORS[r.id]);
          const color = getCategoryColor(r.id, isStd ? 0 : customIdx++);
          const pctExact = denominator > 0 ? (r.amount / den) * 100 : 0;
          return {
            ...r,
            amount: Number(r.amount.toFixed(2)),
            color,
            pctExact,
            pct: Math.round(pctExact),
          };
        });
    };

    const annualSlices = buildSlices(Object.values(annualCategoryMap), totalAnnualSpent);

    // Month slices for effectiveMonthBudget
    let monthSlices: CategorySlice[] = [];
    let monthTotalSpent = 0;
    let monthFromEnvelopes = 0;
    let monthDirect = 0;
    if (effectiveMonthBudget) {
      const mOpen = calculateOpenClassificationTotals(effectiveMonthBudget, categoriesMeta, lang);
      monthTotalSpent = mOpen.totalSpent;
      monthFromEnvelopes = mOpen.fromEnvelopesSpent;
      monthDirect = mOpen.directUnlinkedSpent;
      const rawMonth = Object.entries(mOpen.byNature).map(([catId, info]) => {
        const meta = getExpenseNatureMeta(catId, categoriesMeta, lang);
        return {
          id: catId,
          label: meta.label,
          shortLabel: meta.shortLabel,
          emoji: meta.emoji,
          amount: info.amount,
          count: info.count,
          activeMonthsCount: info.amount > 0 ? 1 : 0,
          peakMonthNum: effectiveMonthBudget.month,
          peakMonthAmount: info.amount,
        };
      });
      monthSlices = buildSlices(rawMonth, monthTotalSpent);
    }

    // Planned envelopes slices
    const plannedSlices = buildSlices(
      [
        {
          id: 'essentials',
          label: isAr ? 'الأساسيات والالتزامات الثابتة' : 'Essentiels & Charges fixes',
          shortLabel: isAr ? 'الأساسيات' : 'Essentiels',
          emoji: '🏠',
          amount: totalEssentialsAlloc,
          count: 0,
          activeMonthsCount: availableMonthsInYear.length,
          peakMonthNum: null,
          peakMonthAmount: 0,
        },
        {
          id: 'occasions_luxuries',
          label: isAr ? 'المناسبات والكماليات والطلاير' : 'Occasions & Loisirs',
          shortLabel: isAr ? 'الكماليات' : 'Loisirs',
          emoji: '✨',
          amount: totalOccasionsAlloc,
          count: 0,
          activeMonthsCount: availableMonthsInYear.length,
          peakMonthNum: null,
          peakMonthAmount: 0,
        },
        {
          id: 'debts_savings',
          label: isAr ? 'الديون والادخار' : 'Dettes & Épargne',
          shortLabel: isAr ? 'التوفير والديون' : 'Épargne / Dettes',
          emoji: '🏦',
          amount: totalDebtsAlloc,
          count: 0,
          activeMonthsCount: availableMonthsInYear.length,
          peakMonthNum: null,
          peakMonthAmount: 0,
        },
      ],
      totalAnnualAllocated
    );

    const hasCustomInYear = annualSlices.some(
      (s) => !(OPEN_EXPENSE_NATURE_ORDER as readonly string[]).includes(s.id)
    );

    // Diagnostic ratios (50/30/20)
    const foodAmt = annualCategoryMap.food?.amount || 0;
    const essOnlyAmt = annualCategoryMap.essentials?.amount || 0;
    const occOnlyAmt = annualCategoryMap.occasions_luxuries?.amount || 0;
    const diversAmt = annualCategoryMap.divers?.amount || 0;
    const customAmt = annualSlices
      .filter((s) => !(OPEN_EXPENSE_NATURE_ORDER as readonly string[]).includes(s.id))
      .reduce((sum, s) => sum + s.amount, 0);

    const needsAmt = foodAmt + essOnlyAmt;
    const wantsAmt = occOnlyAmt + diversAmt + customAmt;
    const essAllocRatio =
      totalAnnualAllocated > 0 ? Math.round((totalEssentialsAlloc / totalAnnualAllocated) * 100) : 0;
    const occAllocRatio =
      totalAnnualAllocated > 0 ? Math.round((totalOccasionsAlloc / totalAnnualAllocated) * 100) : 0;

    const needsRatio =
      totalAnnualSpent > 0 ? Math.round((needsAmt / totalAnnualSpent) * 100) : essAllocRatio;
    const wantsRatio =
      totalAnnualSpent > 0 ? Math.round((wantsAmt / totalAnnualSpent) * 100) : occAllocRatio;

    return {
      annualSlices,
      monthSlices,
      plannedSlices,
      monthlyRows,
      hasCustomInYear,
      totalAnnualSpent,
      totalAnnualAllocated,
      totalAnnualFromEnvelopes,
      totalAnnualDirect,
      annualAccounts,
      monthTotalSpent,
      monthFromEnvelopes,
      monthDirect,
      needsAmt,
      needsRatio,
      wantsRatio,
      occOnlyAmt,
      diversAmt,
      totalEssentialsAlloc,
      totalDebtsAlloc,
    };
  }, [yearBudgets, categoriesMeta, lang, isAr, t.monthsList, effectiveMonthBudget, availableMonthsInYear.length]);

  const activeSlices = useMemo(() => {
    if (scope === 'month_actual') return analytics.monthSlices;
    if (scope === 'planned_envelopes') return analytics.plannedSlices;
    return analytics.annualSlices;
  }, [scope, analytics]);

  const activeTotal = useMemo(() => {
    if (scope === 'month_actual') return analytics.monthTotalSpent;
    if (scope === 'planned_envelopes') return analytics.totalAnnualAllocated;
    return analytics.totalAnnualSpent;
  }, [scope, analytics]);

  const activeFromEnvelopes =
    scope === 'month_actual' ? analytics.monthFromEnvelopes : analytics.totalAnnualFromEnvelopes;
  const activeDirect =
    scope === 'month_actual' ? analytics.monthDirect : analytics.totalAnnualDirect;

  const focusedCategoryId = hoveredCategoryId || selectedCategoryId;
  const focusedSlice =
    activeSlices.find((s) => s.id === focusedCategoryId) || activeSlices[0] || null;
  const pinnedSlice = selectedCategoryId
    ? activeSlices.find((s) => s.id === selectedCategoryId) || null
    : null;

  const handleToggleCategory = (id: string) => {
    playTapSound();
    setSelectedCategoryId((prev) => (prev === id ? null : id));
  };

  const renderCategoryTooltip = (props: {
    active?: boolean;
    payload?: readonly CustomTooltipEntry[];
    label?: string | number;
  }) => {
    const { active, payload } = props;
    if (!active || !payload || payload.length === 0) return null;
    const item = payload[0];
    const slice = item.payload as unknown as CategorySlice | undefined;
    if (!slice) return null;

    return (
      <div
        dir={isAr ? 'rtl' : 'ltr'}
        className="rounded-2xl border border-neutral-200 dark:border-neutral-700 bg-white/95 dark:bg-neutral-900/95 backdrop-blur-md px-3.5 py-2.5 shadow-lg text-xs space-y-1 min-w-[180px]"
      >
        <div className="flex items-center justify-between gap-3">
          <span className="font-bold text-neutral-900 dark:text-white flex items-center gap-1.5">
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0"
              style={{ backgroundColor: slice.color }}
            />
            <span>{slice.emoji}</span>
            <span>{slice.label}</span>
          </span>
          <span className="font-mono tabular-nums font-black text-emerald-700 dark:text-emerald-400">
            {slice.pct}%
          </span>
        </div>
        <div className="flex items-center justify-between gap-3 font-mono tabular-nums text-neutral-700 dark:text-neutral-300">
          <span>{isAr ? 'المبلغ:' : 'Montant :'}</span>
          <strong className="text-neutral-900 dark:text-white">
            {formatMAD(slice.amount, lang)}
          </strong>
        </div>
        {slice.count > 0 && (
          <div className="flex items-center justify-between gap-3 text-[11px] text-neutral-500 dark:text-neutral-400">
            <span>{isAr ? 'عدد العمليات:' : 'Opérations :'}</span>
            <span className="font-mono tabular-nums font-semibold">{slice.count}</span>
          </div>
        )}
      </div>
    );
  };

  const renderMonthlyTooltip = (props: {
    active?: boolean;
    payload?: readonly CustomTooltipEntry[];
    label?: string | number;
  }) => {
    const { active, payload } = props;
    if (!active || !payload || payload.length === 0) return null;
    const row = payload[0]?.payload as unknown as MonthlyCategoryRow | undefined;
    if (!row) return null;

    const nonZeroEntries = payload.filter((p) => Number(p.value || 0) > 0);

    return (
      <div
        dir={isAr ? 'rtl' : 'ltr'}
        className="rounded-2xl border border-neutral-200 dark:border-neutral-700 bg-white/95 dark:bg-neutral-900/95 backdrop-blur-md px-3.5 py-2.5 shadow-lg text-xs space-y-1.5 min-w-[205px]"
      >
        <div className="flex items-center justify-between gap-3 border-b border-neutral-100 dark:border-neutral-800 pb-1.5">
          <span className="font-extrabold text-neutral-900 dark:text-white">
            {row.monthLabel} {selectedYear}
          </span>
          <span className="font-mono tabular-nums font-bold text-neutral-800 dark:text-neutral-200">
            {formatMAD(row.total, lang)}
          </span>
        </div>
        {nonZeroEntries.length === 0 ? (
          <p className="text-[11px] text-neutral-400">
            {isAr ? 'لا توجد مصاريف مسجلة' : 'Aucune dépense enregistrée'}
          </p>
        ) : (
          <div className="space-y-1">
            {nonZeroEntries.map((entry, idx) => (
              <div key={`${typeof entry.dataKey === 'string' || typeof entry.dataKey === 'number' ? entry.dataKey : idx}`} className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-1.5 text-neutral-700 dark:text-neutral-300">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: entry.color || '#059669' }}
                  />
                  <span>{entry.name}</span>
                </span>
                <span className="font-mono tabular-nums font-bold text-neutral-900 dark:text-white">
                  {formatMAD(Number(entry.value || 0), lang)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  const stackedSeries = useMemo(() => {
    const base = [
      {
        dataKey: 'food',
        name: isAr ? 'التغذية' : 'Alimentation',
        color: CATEGORY_COLORS.food,
      },
      {
        dataKey: 'essentials',
        name: isAr ? 'الأساسيات' : 'Essentiels',
        color: CATEGORY_COLORS.essentials,
      },
      {
        dataKey: 'occasions_luxuries',
        name: isAr ? 'الكماليات' : 'Loisirs',
        color: CATEGORY_COLORS.occasions_luxuries,
      },
      {
        dataKey: 'debts_savings',
        name: isAr ? 'التوفير والديون' : 'Épargne/Dettes',
        color: CATEGORY_COLORS.debts_savings,
      },
      {
        dataKey: 'divers',
        name: isAr ? 'متنوعات (Divers)' : 'Divers',
        color: CATEGORY_COLORS.divers,
      },
    ];
    if (analytics.hasCustomInYear) {
      base.push({
        dataKey: 'custom',
        name: isAr ? 'فئات مخصصة' : 'Personnalisées',
        color: CATEGORY_COLORS.custom,
      });
    }
    return base;
  }, [isAr, analytics.hasCustomInYear]);

  return (
    <div className="bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200/90 dark:border-neutral-800 p-5 sm:p-7 shadow-sm space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 border-b border-neutral-100 dark:border-neutral-800 pb-4">
        <div className="flex items-start sm:items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <PieChartIcon className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-extrabold text-neutral-900 dark:text-white">
              {scope === 'planned_envelopes'
                ? isAr
                  ? 'توزيع مخصصات الأظرفة حسب الفئات'
                  : 'Répartition des Enveloppes Planifiées'
                : scope === 'month_actual' && effectiveMonthBudget
                ? isAr
                  ? `توزيع مصاريف ${getMonthLabel(effectiveMonthBudget.year, effectiveMonthBudget.month, lang)} حسب الفئات`
                  : `Répartition des Dépenses — ${getMonthLabel(effectiveMonthBudget.year, effectiveMonthBudget.month, lang)}`
                : isAr
                ? `التوزيع السنوي التفاعلي للمصاريف حسب الفئات (${selectedYear})`
                : `Répartition Annuelle Interactive par Catégorie (${selectedYear})`}
            </h3>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
              {chartMode === 'monthly_trend'
                ? isAr
                  ? 'اضغط على أي شهر لعرض تفاصيله أو المرور فوق الأعمدة لمعرفة حصة كل فئة'
                  : 'Cliquez sur un mois ou survolez les barres pour analyser chaque catégorie'
                : isAr
                ? 'مرّر المؤشر أو اضغط على أي فئة لتسليط الضوء على تفاصيلها ومقارنتها بقاعدة 50/30/20'
                : 'Survolez ou cliquez sur une catégorie pour inspecter sa part et son poids réel'}
            </p>
          </div>
        </div>

        {/* Scope + Chart View Switchers */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Scope selector */}
          <div className="flex items-center p-1 bg-neutral-100 dark:bg-neutral-800 rounded-xl border border-neutral-200/80 dark:border-neutral-700/80 text-[11px] font-bold">
            <button
              type="button"
              onClick={() => {
                playTapSound();
                setScope('annual_actual');
                setSelectedCategoryId(null);
              }}
              className={`px-2.5 py-1.5 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                scope === 'annual_actual'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-neutral-600 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-white'
              }`}
            >
              {isAr ? 'السنوي الفعلي' : 'Annuel Réel'}
            </button>
            <button
              type="button"
              onClick={() => {
                playTapSound();
                setScope('month_actual');
                setSelectedCategoryId(null);
                if (chartMode === 'monthly_trend') setChartMode('donut');
              }}
              className={`px-2.5 py-1.5 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                scope === 'month_actual'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-neutral-600 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-white'
              }`}
            >
              {isAr ? 'شهر محدد' : 'Par Mois'}
            </button>
            <button
              type="button"
              onClick={() => {
                playTapSound();
                setScope('planned_envelopes');
                setSelectedCategoryId(null);
                if (chartMode === 'monthly_trend') setChartMode('donut');
              }}
              className={`px-2.5 py-1.5 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                scope === 'planned_envelopes'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-neutral-600 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-white'
              }`}
            >
              {isAr ? 'مخصصات الأظرفة' : 'Enveloppes'}
            </button>
          </div>

          {/* Month picker when scope === month_actual */}
          {scope === 'month_actual' && availableMonthsInYear.length > 0 && (
            <select
              value={effectiveMonthBudget?.month || selectedMonthNum}
              onChange={(e) => {
                playTapSound();
                setSelectedMonthNum(Number(e.target.value));
              }}
              aria-label={isAr ? 'اختيار الشهر' : 'Choisir le mois'}
              className="text-xs font-bold bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-neutral-800 dark:text-neutral-100 rounded-xl px-2.5 py-1.5 cursor-pointer outline-none"
            >
              {availableMonthsInYear.map((b) => (
                <option key={b.id} value={b.month}>
                  {t.monthsList[b.month - 1]} {b.year}
                </option>
              ))}
            </select>
          )}

          {/* Chart Visualization Mode */}
          <div className="flex items-center p-1 bg-neutral-100 dark:bg-neutral-800 rounded-xl border border-neutral-200/80 dark:border-neutral-700/80 text-[11px] font-bold">
            <button
              type="button"
              onClick={() => {
                playTapSound();
                setChartMode('donut');
              }}
              className={`px-2.5 py-1.5 rounded-lg transition-colors whitespace-nowrap shrink-0 flex items-center gap-1 cursor-pointer ${
                chartMode === 'donut'
                  ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 shadow-xs'
                  : 'text-neutral-600 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-white'
              }`}
            >
              <PieChartIcon className="w-3.5 h-3.5" />
              <span>{isAr ? 'دائري' : 'Anneau'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                playTapSound();
                setChartMode('bars');
              }}
              className={`px-2.5 py-1.5 rounded-lg transition-colors whitespace-nowrap shrink-0 flex items-center gap-1 cursor-pointer ${
                chartMode === 'bars'
                  ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 shadow-xs'
                  : 'text-neutral-600 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-white'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>{isAr ? 'أعمدة' : 'Barres'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                playTapSound();
                setScope('annual_actual');
                setChartMode('monthly_trend');
              }}
              className={`px-2.5 py-1.5 rounded-lg transition-colors whitespace-nowrap shrink-0 flex items-center gap-1 cursor-pointer ${
                chartMode === 'monthly_trend'
                  ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 shadow-xs'
                  : 'text-neutral-600 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-white'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>{isAr ? 'شهري' : 'Mensuel'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Chart + Interactive Legend Grid */}
      {chartMode === 'monthly_trend' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-600 dark:text-neutral-400">
            <span className="font-semibold">
              {isAr
                ? `تطور مصاريف كل فئة عبر أشهر ${selectedYear}`
                : `Évolution mensuelle des dépenses par catégorie (${selectedYear})`}
            </span>
            <span className="font-mono tabular-nums font-bold text-neutral-900 dark:text-white">
              {isAr ? 'الإجمالي السنوي:' : 'Total annuel :'} {formatMAD(analytics.totalAnnualSpent, lang)}
            </span>
          </div>

          {analytics.totalAnnualSpent <= 0 ? (
            <div className="h-[260px] rounded-2xl border border-dashed border-neutral-200 dark:border-neutral-800 flex flex-col items-center justify-center text-center p-6 gap-2">
              <Calendar className="w-8 h-8 text-neutral-300 dark:text-neutral-700" />
              <p className="text-sm font-bold text-neutral-700 dark:text-neutral-300">
                {isAr
                  ? `لا توجد مصاريف مسجلة في سنة ${selectedYear} لعرض المنحنى الشهري.`
                  : `Aucune dépense enregistrée en ${selectedYear}.`}
              </p>
            </div>
          ) : (
            <div dir="ltr" className="w-full h-[310px] sm:h-[340px]">
              <ResponsiveContainer width="100%" height="100%" minWidth={100} minHeight={240}>
                <RechartsBarChart
                  data={analytics.monthlyRows}
                  margin={{ top: 10, right: 12, left: 4, bottom: 8 }}
                  onClick={(state) => {
                    const rawIdx = state?.activeTooltipIndex;
                    const idx =
                      typeof rawIdx === 'number'
                        ? rawIdx
                        : typeof rawIdx === 'string' && rawIdx.trim() !== ''
                        ? Number(rawIdx)
                        : -1;
                    if (Number.isInteger(idx) && idx >= 0 && analytics.monthlyRows[idx]?.hasData && onNavigateToMonth) {
                      onNavigateToMonth(selectedYear, analytics.monthlyRows[idx].monthNum);
                    }
                  }}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(163,163,163,0.22)" />
                  <XAxis
                    dataKey="shortMonth"
                    tick={{ fontSize: 11, fill: '#737373' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#737373' }}
                    axisLine={false}
                    tickLine={false}
                    width={54}
                    tickFormatter={(v) => (Number(v) >= 1000 ? `${(Number(v) / 1000).toFixed(1)}k` : `${v}`)}
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(16,185,129,0.08)' }}
                    content={renderMonthlyTooltip}
                  />
                  {stackedSeries.map((series, sIdx) => (
                    <Bar
                      key={series.dataKey}
                      dataKey={series.dataKey}
                      name={series.name}
                      stackId="categories"
                      fill={series.color}
                      radius={sIdx === stackedSeries.length - 1 ? [6, 6, 0, 0] : [0, 0, 0, 0]}
                      className="cursor-pointer"
                    />
                  ))}
                </RechartsBarChart>
              </ResponsiveContainer>
            </div>
          )}

          {/* Stacked series legend */}
          <div className="flex flex-wrap items-center justify-center gap-4 pt-1 text-xs">
            {stackedSeries.map((s) => (
              <div key={s.dataKey} className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: s.color }} />
                <span className="font-semibold text-neutral-700 dark:text-neutral-300">{s.name}</span>
              </div>
            ))}
          </div>
        </div>
      ) : activeSlices.length === 0 || activeTotal <= 0 ? (
        <div className="rounded-2xl border border-dashed border-neutral-200 dark:border-neutral-800 p-8 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-neutral-100 dark:bg-neutral-800 text-neutral-400 mx-auto flex items-center justify-center">
            <PieChartIcon className="w-6 h-6" />
          </div>
          <div>
            <p className="text-sm font-bold text-neutral-800 dark:text-neutral-200">
              {scope === 'month_actual'
                ? isAr
                  ? 'لا توجد مصاريف مسجلة في هذا الشهر بعد.'
                  : 'Aucune dépense enregistrée pour ce mois.'
                : isAr
                ? `لا توجد مصاريف مسجلة في سنة ${selectedYear} حتى الآن.`
                : `Aucune dépense enregistrée pour l'année ${selectedYear}.`}
            </p>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
              {isAr
                ? 'يمكنك استعراض توزيع الأظرفة المخططة أو البدء بتسجيل مصاريفك اليومية.'
                : 'Vous pouvez consulter la répartition des enveloppes planifiées ou enregistrer vos dépenses.'}
            </p>
          </div>
          {analytics.totalAnnualAllocated > 0 && scope !== 'planned_envelopes' && (
            <button
              type="button"
              onClick={() => {
                playTapSound();
                setScope('planned_envelopes');
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 transition-colors cursor-pointer"
            >
              <span>{isAr ? 'عرض مخصصات الأظرفة المخططة' : 'Voir les enveloppes planifiées'}</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Interactive Recharts Canvas */}
          <div className="lg:col-span-6 flex flex-col items-center">
            <div className="relative w-full h-[290px] sm:h-[320px]" dir="ltr">
              {chartMode === 'donut' ? (
                <>
                  <ResponsiveContainer width="100%" height="100%" minWidth={100} minHeight={240}>
                    <RechartsPieChart>
                      <Pie
                        data={activeSlices}
                        dataKey="amount"
                        nameKey="shortLabel"
                        cx="50%"
                        cy="50%"
                        innerRadius="56%"
                        outerRadius="84%"
                        paddingAngle={2.5}
                        stroke="transparent"
                        onMouseEnter={(_, idx) => {
                          const slice = activeSlices[idx];
                          if (slice) setHoveredCategoryId(slice.id);
                        }}
                        onMouseLeave={() => setHoveredCategoryId(null)}
                        onClick={(_, idx) => {
                          const slice = activeSlices[idx];
                          if (slice) handleToggleCategory(slice.id);
                        }}
                      >
                        {activeSlices.map((slice) => {
                          const isFocused = focusedCategoryId === slice.id;
                          const isDimmed = Boolean(focusedCategoryId && !isFocused);
                          return (
                            <Cell
                              key={slice.id}
                              fill={slice.color}
                              fillOpacity={isDimmed ? 0.38 : 1}
                              stroke={isFocused ? slice.color : 'transparent'}
                              strokeWidth={isFocused ? 4 : 0}
                              className="cursor-pointer transition-opacity duration-200 outline-none"
                            />
                          );
                        })}
                      </Pie>
                      <Tooltip content={renderCategoryTooltip} />
                    </RechartsPieChart>
                  </ResponsiveContainer>

                  {/* Center Readout */}
                  <div
                    dir={isAr ? 'rtl' : 'ltr'}
                    className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none px-12 text-center"
                  >
                    <span className="text-[11px] font-bold text-neutral-500 dark:text-neutral-400 truncate max-w-[140px]">
                      {focusedSlice
                        ? `${focusedSlice.emoji} ${focusedSlice.shortLabel}`
                        : isAr
                        ? 'الإجمالي'
                        : 'Total'}
                    </span>
                    <span className="text-2xl sm:text-3xl font-black font-mono tabular-nums text-neutral-900 dark:text-white leading-tight mt-0.5">
                      {focusedSlice ? `${focusedSlice.pct}%` : '100%'}
                    </span>
                    <span className="text-xs font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-400 mt-0.5">
                      {focusedSlice ? formatMAD(focusedSlice.amount, lang) : formatMAD(activeTotal, lang)}
                    </span>
                    {!focusedCategoryId && (
                      <span className="text-[10px] text-neutral-400 dark:text-neutral-500 mt-0.5">
                        {isAr ? 'الأعلى صرفاً' : 'Dominant'}
                      </span>
                    )}
                  </div>
                </>
              ) : (
                <ResponsiveContainer width="100%" height="100%" minWidth={100} minHeight={240}>
                  <RechartsBarChart
                    data={activeSlices}
                    layout="vertical"
                    margin={{ top: 8, right: 20, left: 10, bottom: 8 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="rgba(163,163,163,0.22)" />
                    <XAxis
                      type="number"
                      tick={{ fontSize: 11, fill: '#737373' }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => (Number(v) >= 1000 ? `${(Number(v) / 1000).toFixed(1)}k` : `${v}`)}
                    />
                    <YAxis
                      type="category"
                      dataKey="shortLabel"
                      width={108}
                      tick={{ fontSize: 11, fontWeight: 600, fill: '#525252' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      cursor={{ fill: 'rgba(16,185,129,0.08)' }}
                      content={renderCategoryTooltip}
                    />
                    <Bar
                      dataKey="amount"
                      radius={[0, 8, 8, 0]}
                      barSize={24}
                      onMouseEnter={(_, idx) => {
                        const slice = activeSlices[idx];
                        if (slice) setHoveredCategoryId(slice.id);
                      }}
                      onMouseLeave={() => setHoveredCategoryId(null)}
                      onClick={(_, idx) => {
                        const slice = activeSlices[idx];
                        if (slice) handleToggleCategory(slice.id);
                      }}
                    >
                      {activeSlices.map((slice) => {
                        const isFocused = focusedCategoryId === slice.id;
                        const isDimmed = Boolean(focusedCategoryId && !isFocused);
                        return (
                          <Cell
                            key={slice.id}
                            fill={slice.color}
                            fillOpacity={isDimmed ? 0.38 : 1}
                            className="cursor-pointer transition-opacity duration-200"
                          />
                        );
                      })}
                    </Bar>
                  </RechartsBarChart>
                </ResponsiveContainer>
              )}
            </div>

            {/* Source & Account Reconciliation Strip */}
            {scope !== 'planned_envelopes' && activeTotal > 0 && (
              <div className="w-full mt-2 pt-3 border-t border-neutral-100 dark:border-neutral-800 space-y-2 text-[11px]">
                <div className="flex items-center justify-between font-mono tabular-nums">
                  <span className="text-emerald-700 dark:text-emerald-400 font-bold">
                    ✉️ {isAr ? 'من الأظرفة:' : 'Enveloppes :'} {formatMAD(activeFromEnvelopes, lang)}
                  </span>
                  <span className="text-sky-700 dark:text-sky-400 font-bold">
                    🔓 {isAr ? 'مباشر:' : 'Direct :'} {formatMAD(activeDirect, lang)}
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-neutral-200 dark:bg-neutral-800 overflow-hidden flex">
                  <div
                    style={{ width: `${Math.min(100, (activeFromEnvelopes / activeTotal) * 100)}%` }}
                    className="h-full bg-emerald-600 transition-all duration-300"
                  />
                  <div
                    style={{ width: `${Math.min(100, (activeDirect / activeTotal) * 100)}%` }}
                    className="h-full bg-sky-500 transition-all duration-300"
                  />
                </div>
                {scope === 'annual_actual' && (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-neutral-500 font-mono tabular-nums pt-0.5">
                    {PAYMENT_ACCOUNT_ORDER.map((acc) => (
                      <span key={acc}>
                        {isAr ? PAYMENT_ACCOUNT_META[acc].shortAr : PAYMENT_ACCOUNT_META[acc].shortFr}:{' '}
                        <strong className="text-neutral-800 dark:text-neutral-200">
                          {formatMAD(analytics.annualAccounts[acc], lang)}
                        </strong>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Interactive Category Breakdown & Drilldown List */}
          <div className="lg:col-span-6 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-neutral-700 dark:text-neutral-300">
                {isAr ? 'تفاصيل الفئات (اضغط للتثبيت)' : 'Détail par catégorie (cliquer pour fixer)'}
              </span>
              <div className="flex items-center gap-2">
                {selectedCategoryId && (
                  <button
                    type="button"
                    onClick={() => setSelectedCategoryId(null)}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>{isAr ? 'إلغاء التثبيت' : 'Réinitialiser'}</span>
                  </button>
                )}
                <span className="font-mono tabular-nums font-bold text-neutral-900 dark:text-white">
                  {formatMAD(activeTotal, lang)}
                </span>
              </div>
            </div>

            <div className="space-y-2">
              {activeSlices.map((slice) => {
                const isPinned = selectedCategoryId === slice.id;
                const isHovered = hoveredCategoryId === slice.id;
                const isActive = isPinned || isHovered;
                return (
                  <button
                    key={slice.id}
                    type="button"
                    onMouseEnter={() => setHoveredCategoryId(slice.id)}
                    onMouseLeave={() => setHoveredCategoryId(null)}
                    onClick={() => handleToggleCategory(slice.id)}
                    className={`w-full text-start rounded-2xl p-3 border transition-all cursor-pointer ${
                      isActive
                        ? 'bg-neutral-50 dark:bg-neutral-800/80 border-neutral-300 dark:border-neutral-600 shadow-xs'
                        : 'bg-white dark:bg-neutral-900 border-neutral-200/70 dark:border-neutral-800 hover:border-neutral-300 dark:hover:border-neutral-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-3 h-3 rounded-full shrink-0"
                          style={{ backgroundColor: slice.color }}
                        />
                        <span className="text-sm leading-none shrink-0">{slice.emoji}</span>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-neutral-900 dark:text-white truncate">
                            {slice.label}
                          </div>
                          <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                            {slice.count > 0
                              ? isAr
                                ? `${slice.count} عملية`
                                : `${slice.count} op.`
                              : isAr
                              ? 'حصة مبرمجة'
                              : 'Part planifiée'}
                            {scope === 'annual_actual' && slice.peakMonthNum && (
                              <>
                                {' · '}
                                {isAr
                                  ? `الذروة: ${t.monthsList[slice.peakMonthNum - 1]}`
                                  : `Pic : ${t.monthsList[slice.peakMonthNum - 1]}`}
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="text-end shrink-0 font-mono tabular-nums">
                        <div className="text-xs font-black text-neutral-900 dark:text-white">
                          {formatMAD(slice.amount, lang)}
                        </div>
                        <div className="text-[11px] font-bold" style={{ color: slice.color }}>
                          {slice.pctExact.toFixed(1)}%
                        </div>
                      </div>
                    </div>

                    <div className="w-full h-1.5 rounded-full bg-neutral-100 dark:bg-neutral-800 overflow-hidden mt-2">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${Math.max(2, Math.min(100, slice.pctExact))}%`,
                          backgroundColor: slice.color,
                        }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Pinned / Focused Category Insight */}
            {pinnedSlice && (
              <div className="rounded-2xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700 p-3.5 text-xs space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-extrabold text-neutral-900 dark:text-white flex items-center gap-1.5">
                    <span>{pinnedSlice.emoji}</span>
                    <span>{pinnedSlice.label}</span>
                  </span>
                  {scope === 'annual_actual' && pinnedSlice.peakMonthNum && onNavigateToMonth && (
                    <button
                      type="button"
                      onClick={() => onNavigateToMonth(selectedYear, pinnedSlice.peakMonthNum!)}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                    >
                      <span>
                        {isAr
                          ? `فتح شهر ${t.monthsList[pinnedSlice.peakMonthNum - 1]}`
                          : `Ouvrir ${t.monthsList[pinnedSlice.peakMonthNum - 1]}`}
                      </span>
                      <ArrowUpRight className="w-3 h-3" />
                    </button>
                  )}
                </div>
                <p className="text-[11px] text-neutral-600 dark:text-neutral-300 leading-relaxed font-mono tabular-nums">
                  {scope === 'annual_actual'
                    ? isAr
                      ? `المتوسط الشهري: ${formatMAD(
                          pinnedSlice.amount / Math.max(1, pinnedSlice.activeMonthsCount),
                          lang
                        )} عبر ${pinnedSlice.activeMonthsCount} أشهر نشطة`
                      : `Moyenne mensuelle : ${formatMAD(
                          pinnedSlice.amount / Math.max(1, pinnedSlice.activeMonthsCount),
                          lang
                        )} sur ${pinnedSlice.activeMonthsCount} mois actifs`
                    : isAr
                    ? `يمثل ${pinnedSlice.pctExact.toFixed(1)}% من إجمالي هذه الفترة (${formatMAD(activeTotal, lang)}).`
                    : `Représente ${pinnedSlice.pctExact.toFixed(1)}% du total (${formatMAD(activeTotal, lang)}).`}
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 50/30/20 Open Diagnostic Summary Strip */}
      <div className="rounded-2xl bg-neutral-50 dark:bg-neutral-800/50 border border-neutral-200/80 dark:border-neutral-800 p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-xs sm:text-sm font-bold text-neutral-900 dark:text-white flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>
              {isAr
                ? 'التشخيص السريع لتوزيع الفئات وفق قاعدة 50/30/20:'
                : 'Diagnostic rapide selon la règle 50/30/20 :'}
            </span>
          </h4>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs leading-relaxed text-neutral-700 dark:text-neutral-300">
          <div className="p-3 bg-white dark:bg-neutral-900 rounded-xl border border-neutral-200/70 dark:border-neutral-800">
            <strong className="text-emerald-700 dark:text-emerald-400 font-bold block mb-1">
              {isAr
                ? `التغذية والأساسيات (${analytics.needsRatio}%):`
                : `Alimentation & Essentiels (${analytics.needsRatio}%) :`}
            </strong>
            <p className="text-[11px]">
              {analytics.needsRatio <= 55
                ? isAr
                  ? `الإنفاق الأساسي (${formatMAD(
                      analytics.totalAnnualSpent > 0 ? analytics.needsAmt : analytics.totalEssentialsAlloc,
                      lang
                    )}) منضبط ضمن سقف 50–55%.`
                  : `Les charges vitales restent maîtrisées dans la zone 50–55%.`
                : isAr
                ? `تستهلك الضروريات ${analytics.needsRatio}% من الصرف؛ يستحسن مراجعة فواتير التسوق الأسبوعي.`
                : `Les besoins essentiels atteignent ${analytics.needsRatio}% des dépenses.`}
            </p>
          </div>

          <div className="p-3 bg-white dark:bg-neutral-900 rounded-xl border border-neutral-200/70 dark:border-neutral-800">
            <strong className="text-amber-700 dark:text-amber-400 font-bold block mb-1">
              {isAr
                ? `الكماليات وDivers (${analytics.wantsRatio}%):`
                : `Loisirs & Divers (${analytics.wantsRatio}%) :`}
            </strong>
            <p className="text-[11px]">
              {isAr
                ? `${formatMAD(analytics.occOnlyAmt, lang)} للكماليات و${formatMAD(analytics.diversAmt, lang)} لـ Divers (${
                    analytics.wantsRatio <= 30 ? 'ضمن سقف 30%' : 'أعلى من سقف 30%'
                  }).`
                : `Loisirs (${formatMAD(analytics.occOnlyAmt, lang)}) et Divers (${formatMAD(analytics.diversAmt, lang)}) pèsent ${analytics.wantsRatio}%.`}
            </p>
          </div>

          <div className="p-3 bg-white dark:bg-neutral-900 rounded-xl border border-neutral-200/70 dark:border-neutral-800">
            <strong className="text-sky-700 dark:text-sky-400 font-bold block mb-1">
              {isAr ? 'الأظرفة مقابل الصرف المباشر:' : 'Enveloppes vs Direct :'}
            </strong>
            <p className="text-[11px]">
              {isAr
                ? `${formatMAD(analytics.totalAnnualFromEnvelopes, lang)} من الأظرفة · ${formatMAD(
                    analytics.totalAnnualDirect,
                    lang
                  )} مباشر · ${formatMAD(analytics.totalDebtsAlloc, lang)} للديون والادخار.`
                : `${formatMAD(analytics.totalAnnualFromEnvelopes, lang)} sur enveloppes · ${formatMAD(
                    analytics.totalAnnualDirect,
                    lang
                  )} en direct.`}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
