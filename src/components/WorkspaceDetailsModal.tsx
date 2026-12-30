import React, { useState, useEffect } from 'react';
import {
  X,
  Layers,
  Compass,
  CalendarRange,
  ShoppingBasket,
  Briefcase,
  ArrowRightLeft,
  SlidersHorizontal,
  Landmark,
  PiggyBank,
  Scale,
  BarChart3,
  Clock,
  Target,
} from 'lucide-react';
import {
  MonthBudget,
  CategoryMeta,
  ExpenseLocation,
  PaymentAccountSource,
  ExpenseNatureCategory,
  OPEN_EXPENSE_NATURES,
  OPEN_EXPENSE_NATURE_ORDER,
} from '../types/budget';
import { SmartToolId, STORAGE_KEYS_NEW, loadStored } from '../types/newFeatures';
import { Language } from '../i18n/translations';
import {
  formatMAD,
  getActiveFinancialWeek,
  getFinancialCountdown,
  getSoldeBreakdown,
  getPaymentSourceLabel,
  PAYMENT_ACCOUNT_ORDER,
  PAYMENT_ACCOUNT_META,
  getEnvelopeSpendingProgress,
  isFoodExpense,
  resolveExpenseWeekNumber,
  splitTotalEvenlyInto4,
  calculateOpenClassificationTotals,
} from '../utils/budgetUtils';
import { playTapSound } from '../services/audioService';
import { Rule503020EnvelopesCard } from './Rule503020EnvelopesCard';
import { VisualShoppingBoard } from './VisualShoppingBoard';

export type WorkspaceSection =
  | 'rule503020'
  | 'classification'
  | 'strips'
  | 'shopping'
  | 'tools';

interface WorkspaceDetailsModalProps {
  isOpen: boolean;
  initialSection?: WorkspaceSection;
  onClose: () => void;
  currentBudget: MonthBudget;
  categoriesMeta: CategoryMeta[];
  lang: Language;
  onAddExpense: (
    itemId: string,
    amount: number,
    description: string,
    date: string,
    weekNumber?: number,
    time?: string,
    location?: ExpenseLocation,
    targetMonthId?: string,
    paymentSource?: PaymentAccountSource,
    expenseNature?: ExpenseNatureCategory,
    customNatureLabel?: string
  ) => void;
  onNavigateToTab: (tabId: string) => void;
  onOpenSmartTools?: (toolId?: SmartToolId) => void;
  onOpenAccountsModal?: () => void;
  onOpenBankWithdrawal?: () => void;
  onOpenEditWeeks?: () => void;
  onOpenSavingsSimulator?: () => void;
  onOpenReconciliation?: () => void;
  onOpenForecast?: () => void;
  onOpenPacingAdvice?: () => void;
  onOpenPaydayDistribution?: () => void;
  onOpenTransferSurplus?: () => void;
  onOpenAutoRules?: () => void;
  onOpenExportImport?: () => void;
  onTransferBetweenEnvelopes?: (
    sourceItemId: string,
    targetItemId: string,
    amount: number,
    reason: string
  ) => void;
  onAdvanceWeeklyFoodBudget?: (
    fromWeekNumber: number,
    toWeekNumber: number,
    amount: number
  ) => void;
  onOpenTransferForTarget?: (itemId: string) => void;
}

export const WorkspaceDetailsModal: React.FC<WorkspaceDetailsModalProps> = ({
  isOpen,
  initialSection = 'rule503020',
  onClose,
  currentBudget,
  categoriesMeta,
  lang,
  onAddExpense,
  onNavigateToTab,
  onOpenSmartTools,
  onOpenAccountsModal,
  onOpenBankWithdrawal,
  onOpenEditWeeks,
  onOpenSavingsSimulator,
  onOpenReconciliation,
  onOpenForecast,
  onOpenPacingAdvice,
  onOpenPaydayDistribution,
  onOpenTransferSurplus,
  onOpenAutoRules,
  onOpenExportImport,
}) => {
  const isAr = lang === 'ar';
  const [section, setSection] = useState<WorkspaceSection>(initialSection);

  useEffect(() => {
    if (isOpen) {
      setSection(initialSection);
    }
  }, [isOpen, initialSection]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const totalSpentMonth = currentBudget.expenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);
  const soldeRestant = currentBudget.salary - totalSpentMonth;
  const countdown = getFinancialCountdown(currentBudget, lang);
  const soldeBreakdown = getSoldeBreakdown(currentBudget, soldeRestant);
  const openSummary = calculateOpenClassificationTotals(currentBudget, categoriesMeta, lang);

  // Performance metrics
  const elapsedDays = countdown.isPastMonth
    ? Math.max(1, countdown.totalDaysInMonth)
    : countdown.isFutureMonth
    ? 1
    : Math.max(1, countdown.totalDaysInMonth - countdown.daysRemainingInMonth);
  const dailyBurnPace = totalSpentMonth / elapsedDays;
  const targetSavingsRate = loadStored<number>(STORAGE_KEYS_NEW.targetSavingsRate, 20);
  const projectedMonthSpend = countdown.isPastMonth
    ? totalSpentMonth
    : dailyBurnPace * countdown.totalDaysInMonth;
  const projectedSavingsPct =
    currentBudget.salary > 0
      ? Math.max(
          0,
          Math.round(((currentBudget.salary - projectedMonthSpend) / currentBudget.salary) * 100)
        )
      : 0;
  let fixedSpent = 0;
  let variableSpent = 0;
  currentBudget.expenses.forEach((exp) => {
    const amt = Number(exp.amount) || 0;
    const linked = currentBudget.items.find((it) => it.id === exp.itemId);
    if (linked?.expenseType === 'fixed') fixedSpent += amt;
    else variableSpent += amt;
  });
  const fixedPct = totalSpentMonth > 0 ? Math.round((fixedSpent / totalSpentMonth) * 100) : 0;

  // Weekly food calculations
  const { activeWeek } = getActiveFinancialWeek(currentBudget, lang);
  const foodItem =
    currentBudget.items.find((i) => i.isWeeklyFood) ||
    currentBudget.items.find(
      (i) => i.name.includes('التغذية') || i.name.toLowerCase().includes('alimentation')
    );
  const totalFoodBudget = foodItem ? foodItem.allocatedAmount : 2000;
  const fallbackSplit = splitTotalEvenlyInto4(totalFoodBudget);
  const weeklyAllocation =
    foodItem?.weeklyAllocation?.length === 4 ? foodItem.weeklyAllocation : fallbackSplit;
  const weekAlloc = weeklyAllocation[activeWeek.weekNumber - 1] ?? 500;
  const weekFoodExpenses = currentBudget.expenses.filter(
    (e) =>
      (e.weekNumber || resolveExpenseWeekNumber(e.date, currentBudget)) === activeWeek.weekNumber &&
      isFoodExpense(e, foodItem, currentBudget.items)
  );
  const weekFoodSpent = weekFoodExpenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);

  const topEnvelopes = [...currentBudget.items]
    .filter((i) => i.allocatedAmount > 0)
    .sort((a, b) => b.allocatedAmount - a.allocatedAmount)
    .slice(0, 6)
    .map((item) => {
      const spent = currentBudget.expenses
        .filter((e) => e.itemId === item.id)
        .reduce((s, e) => s + (Number(e.amount) || 0), 0);
      return {
        item,
        spent,
        progress: getEnvelopeSpendingProgress(spent, item.allocatedAmount, lang),
      };
    });

  const tabs: { id: WorkspaceSection; label: string; icon: React.ReactNode }[] = [
    {
      id: 'rule503020',
      label: isAr ? 'الأظرفة و 50/30/20' : 'Enveloppes 50/30/20',
      icon: <Layers className="w-3.5 h-3.5" />,
    },
    {
      id: 'classification',
      label: isAr ? 'التصنيف المفتوح' : 'Répartition ouverte',
      icon: <Compass className="w-3.5 h-3.5" />,
    },
    {
      id: 'strips',
      label: isAr ? 'الأشرطة والحسابات' : 'Jauges & Comptes',
      icon: <CalendarRange className="w-3.5 h-3.5" />,
    },
    {
      id: 'shopping',
      label: isAr ? 'لائحة التقدية' : 'Courses',
      icon: <ShoppingBasket className="w-3.5 h-3.5" />,
    },
    {
      id: 'tools',
      label: isAr ? 'كل الأدوات الذكية' : 'Tous les outils',
      icon: <Briefcase className="w-3.5 h-3.5" />,
    },
  ];

  const runTool = (cb?: () => void) => {
    if (!cb) return;
    playTapSound();
    onClose();
    cb();
  };

  return (
    <div
      dir={isAr ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
    >
      <div className="wallet-modal-unfold bg-[#F5F7FA] dark:bg-[#090E17] w-full max-w-5xl rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="p-4 sm:p-5 bg-white dark:bg-[#111827] border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-[#0F766E] to-[#059669] text-white flex items-center justify-center shadow-xs shrink-0">
              <Layers className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white truncate">
                {isAr
                  ? 'نافذة التفاصيل والتحكم المتقدم'
                  : 'Espace avancé des enveloppes & outils'}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {isAr
                  ? 'كافة تحليلات الأظرفة، قاعدة 50/30/20، الأشرطة التفصيلية، ولائحة التسوق في مكان واحد منظم'
                  : 'Toutes les analyses, enveloppes 50/30/20, jauges et outils sans encombrer l’accueil'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              playTapSound();
              onClose();
            }}
            className="tactile-touch w-10 h-10 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center cursor-pointer shrink-0"
            aria-label={isAr ? 'إغلاق' : 'Fermer'}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Tabs Inside Drawer */}
        <div className="px-4 py-2.5 bg-white/80 dark:bg-[#111827]/80 border-b border-slate-200 dark:border-slate-800 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {tabs.map((tab) => {
            const active = section === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  playTapSound();
                  setSection(tab.id);
                }}
                className={`tactile-touch min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#0F766E] text-white shadow-2xs'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:border-teal-500'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          <div key={section} className="wallet-pocket-enter space-y-5">
            {section === 'rule503020' && (
              <>
                <Rule503020EnvelopesCard
                  currentBudget={currentBudget}
                  categoriesMeta={categoriesMeta}
                  lang={lang}
                  onOpenEnvelopes={() => runTool(() => onNavigateToTab('envelopes'))}
                  onOpenPaydayDistribution={
                    onOpenPaydayDistribution ? () => runTool(onOpenPaydayDistribution) : undefined
                  }
                />

                <div className="bg-white dark:bg-[#111827] rounded-3xl p-4 sm:p-5 border border-slate-200 dark:border-slate-800 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                      <Layers className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                      <span>{isAr ? 'تقدم الأظرفة النشطة' : 'Enveloppes actives'}</span>
                    </h3>
                    <button
                      type="button"
                      onClick={() => runTool(() => onNavigateToTab('envelopes'))}
                      className="text-xs font-bold text-teal-700 dark:text-emerald-400 hover:underline cursor-pointer"
                    >
                      {isAr ? 'إدارة الأظرفة ↗' : 'Gérer ↗'}
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {topEnvelopes.map(({ item, spent, progress }) => (
                      <div
                        key={item.id}
                        className="p-3 rounded-2xl bg-slate-50/80 dark:bg-slate-900/50 border border-slate-200/80 dark:border-slate-800 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-bold text-slate-800 dark:text-slate-100 truncate">
                            {item.name}
                          </span>
                          <span className={`font-mono font-black ${progress.textClass}`}>
                            {progress.displayPct}%
                          </span>
                        </div>
                        <div className="relative w-full h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${progress.barBgClass}`}
                            style={{ width: `${progress.fillWidthPct}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          <span>{formatMAD(spent, lang)}</span>
                          <span>/ {formatMAD(item.allocatedAmount, lang)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}

            {section === 'classification' && (
              <div className="space-y-4">
                {/* Performance Indicators Row */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="bg-white dark:bg-[#111827] rounded-2xl p-4 border border-slate-200 dark:border-slate-800">
                    <span className="text-[11px] font-bold text-slate-500 block">
                      {isAr ? 'توازن الثابت والمتغير' : 'Fixes vs Variables'}
                    </span>
                    <div className="flex items-baseline justify-between mt-1 font-mono tabular-nums">
                      <strong className="text-sm font-black text-slate-900 dark:text-white">
                        {fixedPct}% {isAr ? 'ثابت' : 'fixe'}
                      </strong>
                      <span className="text-xs text-slate-500">
                        {100 - fixedPct}% {isAr ? 'متغير' : 'var.'}
                      </span>
                    </div>
                  </div>
                  <div className="bg-white dark:bg-[#111827] rounded-2xl p-4 border border-slate-200 dark:border-slate-800">
                    <span className="text-[11px] font-bold text-slate-500 block">
                      {isAr ? 'توقع نسبة الادخار' : 'Épargne projetée'}
                    </span>
                    <div className="flex items-baseline justify-between mt-1 font-mono tabular-nums">
                      <strong className="text-sm font-black text-emerald-700 dark:text-emerald-400">
                        {projectedSavingsPct}%
                      </strong>
                      <span className="text-xs text-slate-500">
                        {isAr ? `الهدف ${targetSavingsRate}%` : `Cible ${targetSavingsRate}%`}
                      </span>
                    </div>
                  </div>
                  <div className="bg-white dark:bg-[#111827] rounded-2xl p-4 border border-slate-200 dark:border-slate-800">
                    <span className="text-[11px] font-bold text-slate-500 block">
                      {isAr ? 'إجمالي المصروف' : 'Total dépensé'}
                    </span>
                    <strong className="text-sm font-black font-mono tabular-nums text-slate-900 dark:text-white mt-1 block">
                      {formatMAD(totalSpentMonth, lang)}
                    </strong>
                  </div>
                </div>

                {/* Open Classification Grid */}
                <div className="bg-white dark:bg-[#111827] rounded-3xl p-4 sm:p-5 border border-slate-200 dark:border-slate-800 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                      <Compass className="w-4 h-4 text-emerald-600" />
                      <span>
                        {isAr ? 'توزيع المصاريف المفتوح حسب الطبيعة' : 'Répartition par nature'}
                      </span>
                    </h3>
                    <span className="text-xs font-mono tabular-nums text-slate-500">
                      {isAr
                        ? `الأظرفة: ${formatMAD(openSummary.fromEnvelopesSpent, lang)} · مباشر: ${formatMAD(openSummary.directUnlinkedSpent, lang)}`
                        : `Env : ${formatMAD(openSummary.fromEnvelopesSpent, lang)} · Direct : ${formatMAD(openSummary.directUnlinkedSpent, lang)}`}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {OPEN_EXPENSE_NATURE_ORDER.map((key) => {
                      const meta = OPEN_EXPENSE_NATURES[key];
                      const bucket = openSummary.byNature[key];
                      const amt = bucket?.amount || 0;
                      const sharePct =
                        openSummary.totalSpent > 0
                          ? Math.round((amt / openSummary.totalSpent) * 100)
                          : 0;
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => runTool(() => onNavigateToTab('daily'))}
                          className="tactile-touch text-start p-3 rounded-2xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 hover:border-teal-500 space-y-1.5 cursor-pointer"
                        >
                          <div className="flex items-center justify-between text-xs font-bold text-slate-800 dark:text-slate-100">
                            <span>
                              {meta.emoji} {isAr ? meta.shortAr : meta.shortFr}
                            </span>
                            <span className="font-mono text-[11px] text-slate-500">{sharePct}%</span>
                          </div>
                          <p className="text-xs font-black font-mono tabular-nums text-slate-900 dark:text-white">
                            {formatMAD(amt, lang)}
                          </p>
                          <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${meta.barClass}`}
                              style={{ width: `${amt > 0 ? Math.max(4, sharePct) : 0}%` }}
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {section === 'strips' && (
              <div className="space-y-4">
                {/* Month & Food Week Strips */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="bg-white dark:bg-[#111827] rounded-3xl p-4 sm:p-5 border border-slate-200 dark:border-slate-800 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold text-indigo-800 dark:text-indigo-300">
                        {isAr ? 'مصاريف الشهر المالي' : 'Mois financier'}
                      </span>
                      <span className="text-[11px] font-mono text-slate-500">
                        {countdown.monthCountdownLabel}
                      </span>
                    </div>
                    <p className="text-lg font-black font-mono tabular-nums text-slate-900 dark:text-white">
                      {formatMAD(totalSpentMonth, lang)} / {formatMAD(currentBudget.salary, lang)}
                    </p>
                    <div className="w-full h-3 rounded-full bg-indigo-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-indigo-600 rounded-full"
                        style={{
                          width: `${Math.min(
                            100,
                            currentBudget.salary > 0
                              ? Math.round((totalSpentMonth / currentBudget.salary) * 100)
                              : 0
                          )}%`,
                        }}
                      />
                    </div>
                  </div>

                  <div className="bg-white dark:bg-[#111827] rounded-3xl p-4 sm:p-5 border border-slate-200 dark:border-slate-800 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold text-emerald-800 dark:text-emerald-300">
                        {isAr
                          ? `الأسبوع الغذائي ${activeWeek.weekNumber}`
                          : `Semaine alimentaire ${activeWeek.weekNumber}`}
                      </span>
                      {onOpenEditWeeks && (
                        <button
                          type="button"
                          onClick={() => runTool(onOpenEditWeeks)}
                          className="text-xs font-bold text-teal-700 dark:text-emerald-400 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5" />
                          <span>{isAr ? 'تعديل الأسابيع' : 'Ajuster'}</span>
                        </button>
                      )}
                    </div>
                    <p className="text-lg font-black font-mono tabular-nums text-slate-900 dark:text-white">
                      {formatMAD(weekFoodSpent, lang)} / {formatMAD(weekAlloc, lang)}
                    </p>
                    <div className="w-full h-3 rounded-full bg-emerald-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-emerald-600 rounded-full"
                        style={{
                          width: `${Math.min(
                            100,
                            weekAlloc > 0 ? Math.round((weekFoodSpent / weekAlloc) * 100) : 0
                          )}%`,
                        }}
                      />
                    </div>
                  </div>
                </div>

                {/* Accounts Breakdown */}
                <div className="bg-white dark:bg-[#111827] rounded-3xl p-4 sm:p-5 border border-slate-200 dark:border-slate-800 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                      <Landmark className="w-4 h-4 text-teal-700 dark:text-emerald-400" />
                      <span>{isAr ? 'توزيع الأرصدة عبر الحسابات' : 'Soldes des comptes'}</span>
                    </h3>
                    <div className="flex items-center gap-2">
                      {onOpenBankWithdrawal && (
                        <button
                          type="button"
                          onClick={() => runTool(onOpenBankWithdrawal)}
                          className="tactile-touch px-3 py-1.5 rounded-xl bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800 text-xs font-bold cursor-pointer"
                        >
                          {isAr ? 'سحب بنكي للسيولة' : 'Retrait banque → cash'}
                        </button>
                      )}
                      {onOpenAccountsModal && (
                        <button
                          type="button"
                          onClick={() => runTool(onOpenAccountsModal)}
                          className="tactile-touch px-3 py-1.5 rounded-xl bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-emerald-300 border border-teal-200 dark:border-teal-800 text-xs font-bold cursor-pointer"
                        >
                          {isAr ? 'إدارة وتحويل ↗' : 'Gérer ↗'}
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2.5">
                    {PAYMENT_ACCOUNT_ORDER.map((acc) => {
                      const meta = PAYMENT_ACCOUNT_META[acc];
                      return (
                        <div
                          key={acc}
                          className={`p-3 rounded-2xl border border-slate-200 dark:border-slate-800 ${meta.bgSoftClass}`}
                        >
                          <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block truncate">
                            {getPaymentSourceLabel(acc, lang, false)}
                          </span>
                          <strong className="text-sm font-black font-mono tabular-nums text-slate-900 dark:text-white mt-1 block">
                            {formatMAD(soldeBreakdown[acc] || 0, lang)}
                          </strong>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {section === 'shopping' && (
              <VisualShoppingBoard
                lang={lang}
                currentBudget={currentBudget}
                onAddExpense={(...args) => {
                  onAddExpense(...args);
                }}
                onOpenFullModal={
                  onOpenSmartTools ? () => runTool(() => onOpenSmartTools('shopping')) : undefined
                }
              />
            )}

            {section === 'tools' && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {[
                  {
                    title: isAr ? 'سحب بنكي → سيولة → ظرف' : 'Retrait banque → enveloppe',
                    icon: <Landmark className="w-5 h-5 text-sky-600" />,
                    onClick: onOpenBankWithdrawal || onOpenAccountsModal,
                  },
                  {
                    title: isAr ? 'محاكي المدخرات السنوية' : 'Simulateur d’épargne',
                    icon: <PiggyBank className="w-5 h-5 text-teal-600" />,
                    onClick: onOpenSavingsSimulator,
                  },
                  {
                    title: isAr ? 'الأدوات المالية الذكية (6)' : 'Outils intelligents (6)',
                    icon: <Briefcase className="w-5 h-5 text-indigo-600" />,
                    onClick: () => onOpenSmartTools?.(),
                  },
                  {
                    title: isAr ? 'توزيع الراتب على الأظرفة' : 'Répartir salaire',
                    icon: <Layers className="w-5 h-5 text-emerald-700" />,
                    onClick: onOpenPaydayDistribution,
                  },
                  {
                    title: isAr ? 'تحويل الفائض والمناقلات' : 'Virements surplus',
                    icon: <ArrowRightLeft className="w-5 h-5 text-amber-600" />,
                    onClick: onOpenTransferSurplus,
                  },
                  {
                    title: isAr ? 'مطابقة الجيب الفعلية' : 'Ajuster espèces',
                    icon: <Scale className="w-5 h-5 text-teal-700" />,
                    onClick: onOpenReconciliation,
                  },
                  {
                    title: isAr ? 'توقعات ومؤشر الوتيرة' : 'Prévisions & Rythme',
                    icon: <Compass className="w-5 h-5 text-sky-700" />,
                    onClick: onOpenForecast || onOpenPacingAdvice,
                  },
                  {
                    title: isAr ? 'التصنيف التلقائي والنسخ' : 'Règles auto & Sauvegarde',
                    icon: <BarChart3 className="w-5 h-5 text-violet-600" />,
                    onClick: onOpenAutoRules || onOpenExportImport,
                  },
                  {
                    title: isAr ? 'أهداف الادخار' : 'Objectifs d’épargne',
                    icon: <Target className="w-5 h-5 text-emerald-600" />,
                    onClick: () => onNavigateToTab('goals'),
                  },
                  {
                    title: isAr ? 'المؤجلات الشهرية' : 'Engagements différés',
                    icon: <Clock className="w-5 h-5 text-rose-600" />,
                    onClick: () => onNavigateToTab('postponed'),
                  },
                ]
                  .filter((tool) => Boolean(tool.onClick))
                  .map((tool, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => runTool(tool.onClick)}
                      className="tactile-touch p-4 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 hover:border-teal-500 text-start flex flex-col gap-2.5 shadow-2xs cursor-pointer"
                    >
                      <div className="w-10 h-10 rounded-xl bg-slate-50 dark:bg-slate-800 flex items-center justify-center">
                        {tool.icon}
                      </div>
                      <span className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white leading-snug">
                        {tool.title}
                      </span>
                    </button>
                  ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
