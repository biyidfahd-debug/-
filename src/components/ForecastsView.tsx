import React, { useEffect, useMemo, useState } from 'react';
import {
  Compass,
  TrendingUp,
  TrendingDown,
  PiggyBank,
  Sparkles,
  ArrowRightLeft,
  CalendarDays,
  Flame,
  AlertTriangle,
  CheckCircle2,
  Sliders,
} from 'lucide-react';
import { MonthBudget, FinancialGoal } from '../types/budget';
import { Language } from '../i18n/translations';
import {
  formatMAD,
  calculateTotalSpent,
  calculateItemSpent,
  calculateFixedAllocated,
  calculateVariableSpent,
  getFinancialCountdown,
  getMonthLabel,
  getBudgetTotalResources,
  getBudgetRemainingBalance,
} from '../utils/budgetUtils';
import { playTapSound } from '../services/audioService';

interface ForecastsViewProps {
  currentBudget: MonthBudget;
  goals: FinancialGoal[];
  onOpenSavingsSimulator: () => void;
  onOpenTransferSurplus: () => void;
  onOpenAdvisor: () => void;
  onNavigateTab: (tabId: string) => void;
  lang: Language;
}

export const ForecastsView: React.FC<ForecastsViewProps> = ({
  currentBudget,
  goals,
  onOpenSavingsSimulator,
  onOpenTransferSurplus,
  onOpenAdvisor,
  onNavigateTab,
  lang,
}) => {
  const isAr = lang === 'ar';

  const countdown = useMemo(() => getFinancialCountdown(currentBudget, lang), [currentBudget, lang]);

  const totalSpent = useMemo(
    () => calculateTotalSpent(currentBudget.expenses),
    [currentBudget.expenses]
  );
  const currentSolde = useMemo(
    () => getBudgetRemainingBalance(currentBudget),
    [currentBudget]
  );

  const unpaidFixedReserved = useMemo(() => {
    return (currentBudget.items || []).reduce((sum, item) => {
      if (item.expenseType !== 'fixed') return sum;
      const spent = calculateItemSpent(item.id, currentBudget.expenses);
      if (item.isPaid || spent >= item.allocatedAmount) return sum;
      return sum + Math.max(0, item.allocatedAmount - spent);
    }, 0);
  }, [currentBudget.items, currentBudget.expenses]);

  const totalFixedAllocated = useMemo(
    () => calculateFixedAllocated(currentBudget.items),
    [currentBudget.items]
  );
  const variableSpentSoFar = useMemo(
    () => calculateVariableSpent(currentBudget.items, currentBudget.expenses),
    [currentBudget.items, currentBudget.expenses]
  );

  const daysRemaining = Math.max(1, countdown.daysRemainingInMonth);
  const daysElapsed = Math.max(1, countdown.totalDaysInMonth - countdown.daysRemainingInMonth);

  const actualVariableDailyPace = useMemo(
    () => Math.round(variableSpentSoFar / daysElapsed),
    [variableSpentSoFar, daysElapsed]
  );

  const safeVariableDailyCap = useMemo(() => {
    const freeCash = Math.max(0, currentSolde - unpaidFixedReserved);
    return Math.floor(freeCash / daysRemaining);
  }, [currentSolde, unpaidFixedReserved, daysRemaining]);

  const [simulatedDailySpend, setSimulatedDailySpend] = useState<number>(() =>
    Math.max(20, actualVariableDailyPace || safeVariableDailyCap || 80)
  );

  const sliderMax = Math.max(300, Math.round(Math.max(actualVariableDailyPace, safeVariableDailyCap, 150) * 2));

  useEffect(() => {
    const defaultSpend = Math.max(20, actualVariableDailyPace || safeVariableDailyCap || 80);
    setSimulatedDailySpend(Math.min(sliderMax, defaultSpend));
  }, [currentBudget.id]);

  useEffect(() => {
    setSimulatedDailySpend((prev) => (prev > sliderMax ? sliderMax : prev));
  }, [sliderMax]);

  const simulatedEndBalance = useMemo(() => {
    return Number((currentSolde - unpaidFixedReserved - simulatedDailySpend * daysRemaining).toFixed(2));
  }, [currentSolde, unpaidFixedReserved, simulatedDailySpend, daysRemaining]);

  const actualProjectedEndBalance = useMemo(() => {
    return Number(
      (currentSolde - unpaidFixedReserved - actualVariableDailyPace * daysRemaining).toFixed(2)
    );
  }, [currentSolde, unpaidFixedReserved, actualVariableDailyPace, daysRemaining]);

  const simulatedDeltaVsActual = Number((simulatedEndBalance - actualProjectedEndBalance).toFixed(2));

  const projection = useMemo(() => {
    const projectedEndOfMonthSpent = Number(
      (totalSpent + unpaidFixedReserved + actualVariableDailyPace * daysRemaining).toFixed(2)
    );
    const totalResources = getBudgetTotalResources(currentBudget);
    return {
      projectedEndOfMonthSpent,
      willExceedSalary: projectedEndOfMonthSpent > totalResources,
    };
  }, [totalSpent, unpaidFixedReserved, actualVariableDailyPace, daysRemaining, currentBudget]);

  const microAudit = useMemo(() => {
    const small = (currentBudget.expenses || []).filter(
      (e) => Number(e.amount) > 0 && Number(e.amount) <= 45
    );
    const total = Number(small.reduce((s, e) => s + Number(e.amount), 0).toFixed(2));
    return {
      count: small.length,
      total,
      annualizedProjection: Number((total * 12).toFixed(2)),
    };
  }, [currentBudget.expenses]);

  const runwayDaysAtSimulatedPace = useMemo(() => {
    const freeCash = Math.max(0, currentSolde - unpaidFixedReserved);
    if (simulatedDailySpend <= 0) return 999;
    return Math.floor(freeCash / simulatedDailySpend);
  }, [currentSolde, unpaidFixedReserved, simulatedDailySpend]);

  const monthlySurplusForHorizon = Math.max(0, simulatedEndBalance);
  const totalSavedInGoals = useMemo(
    () => goals.reduce((s, g) => s + (Number(g.currentAmount) || 0), 0),
    [goals]
  );

  const horizonCards = [
    { months: 3, labelAr: 'توقع بعد 3 أشهر', labelFr: 'Projection à 3 mois' },
    { months: 6, labelAr: 'توقع بعد 6 أشهر', labelFr: 'Projection à 6 mois' },
    { months: 12, labelAr: 'توقع بعد 12 شهراً', labelFr: 'Projection à 12 mois' },
  ];

  const isHealthyEnd = simulatedEndBalance >= 0;

  return (
    <div className="space-y-5 pb-6">
      {/* Header Banner */}
      <div className="rounded-3xl bg-gradient-to-br from-[#0F172A] via-[#134E4A] to-[#065F46] text-white p-5 sm:p-6 border border-emerald-400/25 shadow-sm space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2">
              <Compass className="w-5 h-5 text-emerald-300 shrink-0" />
              <h1 className="text-lg sm:text-xl font-black tracking-tight">
                {isAr ? 'التوقعات المالية ومحاكاة نهاية الشهر' : 'Prévisions Financières & Simulations'}
              </h1>
            </div>
            <p className="text-xs text-slate-200">
              {getMonthLabel(currentBudget.year, currentBudget.month, lang)} ·{' '}
              {isAr
                ? `متبقي ${daysRemaining} يوم حتى نهاية الدورة المالية`
                : `${daysRemaining} jour(s) restant(s) dans le cycle`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                playTapSound();
                onOpenSavingsSimulator();
              }}
              className="tactile-touch min-h-[40px] px-3.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/15 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <PiggyBank className="w-4 h-4 text-amber-300" />
              <span>{isAr ? 'محاكي الادخار السنوي' : 'Simulateur annuel'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                playTapSound();
                onOpenAdvisor();
              }}
              className="tactile-touch min-h-[40px] px-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>{isAr ? 'المستشار الذكي' : 'Conseiller IA'}</span>
            </button>
          </div>
        </div>

        {/* 4 Live Forecast KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div className="rounded-2xl bg-white/10 border border-white/10 p-3">
            <span className="text-[11px] text-slate-200 block">
              {isAr ? 'الأيام المتبقية في الدورة' : 'Jours restants'}
            </span>
            <p className="text-base sm:text-lg font-black font-mono tabular-nums mt-0.5">
              {daysRemaining} {isAr ? 'يوم' : 'j'}
            </p>
            <span className="text-[11px] text-emerald-300 font-mono tabular-nums">
              {isAr ? `مضى ${daysElapsed} يوم` : `${daysElapsed} j écoulés`}
            </span>
          </div>

          <div className="rounded-2xl bg-white/10 border border-white/10 p-3">
            <span className="text-[11px] text-slate-200 block">
              {isAr ? 'وتيرة الصرف المتغير / يوم' : 'Rythme variable / jour'}
            </span>
            <p className="text-base sm:text-lg font-black font-mono tabular-nums mt-0.5">
              {formatMAD(actualVariableDailyPace, lang)}
            </p>
            <span className="text-[11px] text-slate-200 font-mono tabular-nums">
              {isAr ? 'السقف الآمن:' : 'Cap sûr :'} {formatMAD(safeVariableDailyCap, lang)}
            </span>
          </div>

          <div className="rounded-2xl bg-white/10 border border-white/10 p-3">
            <span className="text-[11px] text-slate-200 block">
              {isAr ? 'فواتير ثابتة محجوزة' : 'Fixes non payés réservés'}
            </span>
            <p className="text-base sm:text-lg font-black font-mono tabular-nums text-amber-300 mt-0.5">
              {formatMAD(unpaidFixedReserved, lang)}
            </p>
            <span className="text-[11px] text-slate-200 font-mono tabular-nums">
              {isAr ? 'إجمالي الثوابت:' : 'Total fixes :'} {formatMAD(totalFixedAllocated, lang)}
            </span>
          </div>

          <div className="rounded-2xl bg-white/10 border border-white/10 p-3">
            <span className="text-[11px] text-slate-200 block">
              {isAr ? 'الرصيد المتوقع نهاية الشهر' : 'Solde prévu fin de mois'}
            </span>
            <p
              className={`text-base sm:text-lg font-black font-mono tabular-nums mt-0.5 ${
                actualProjectedEndBalance >= 0 ? 'text-emerald-300' : 'text-rose-300'
              }`}
            >
              {formatMAD(actualProjectedEndBalance, lang)}
            </p>
            <span className="text-[11px] text-slate-200">
              {actualProjectedEndBalance >= 0
                ? isAr
                  ? 'فائض متوقع حسب وتيرتك'
                  : 'Excédent estimé'
                : isAr
                ? 'عجز محتمل إذا استمر النسق'
                : 'Déficit projeté'}
            </span>
          </div>
        </div>
      </div>

      {/* Interactive Daily Burn Rate Simulator */}
      <div className="rounded-3xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sliders className="w-5 h-5 text-teal-700 dark:text-emerald-400" />
            <div>
              <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
                {isAr ? 'محاكي وتيرة الصرف اليومي' : 'Simulateur de rythme quotidien'}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {isAr
                  ? 'حرّك المؤشر لترى فوراً رصيدك في نهاية الشهر وعدد أيام الصمود المتوقعة'
                  : 'Ajustez la dépense quotidienne cible pour voir le solde final instantanément'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                playTapSound();
                setSimulatedDailySpend(Math.max(10, safeVariableDailyCap));
              }}
              className="min-h-[34px] px-3 rounded-xl bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-emerald-300 border border-teal-200 dark:border-teal-800 text-[11px] font-extrabold cursor-pointer"
            >
              {isAr ? `السقف الآمن (${safeVariableDailyCap})` : `Cap sûr (${safeVariableDailyCap})`}
            </button>
            <button
              type="button"
              onClick={() => {
                playTapSound();
                setSimulatedDailySpend(Math.max(10, actualVariableDailyPace));
              }}
              className="min-h-[34px] px-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11px] font-bold cursor-pointer"
            >
              {isAr ? `وتيرتي (${actualVariableDailyPace})` : `Actuel (${actualVariableDailyPace})`}
            </button>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs font-bold">
            <span className="text-slate-600 dark:text-slate-300">
              {isAr ? 'الصرف اليومي المتغير المفترض:' : 'Dépense quotidienne simulée :'}
            </span>
            <span className="text-base font-black font-mono tabular-nums text-teal-700 dark:text-emerald-400">
              {formatMAD(simulatedDailySpend, lang)} / {isAr ? 'يوم' : 'jour'}
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={sliderMax}
            step={5}
            value={simulatedDailySpend}
            onChange={(e) => setSimulatedDailySpend(Number(e.target.value))}
            className="w-full accent-teal-700 cursor-pointer"
          />
          <div className="flex justify-between text-[11px] font-mono tabular-nums text-slate-400">
            <span>0 MAD</span>
            <span>{Math.round(sliderMax / 2)} MAD</span>
            <span>{sliderMax} MAD</span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
          <div
            className={`p-3.5 rounded-2xl border ${
              isHealthyEnd
                ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800'
                : 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800'
            }`}
          >
            <div className="flex items-center gap-1.5 text-xs font-bold">
              {isHealthyEnd ? (
                <TrendingUp className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <TrendingDown className="w-4 h-4 text-rose-600 dark:text-rose-400" />
              )}
              <span
                className={
                  isHealthyEnd
                    ? 'text-emerald-800 dark:text-emerald-200'
                    : 'text-rose-800 dark:text-rose-200'
                }
              >
                {isAr ? 'نتيجة نهاية الشهر المحاكاة' : 'Résultat simulé fin de mois'}
              </span>
            </div>
            <p
              className={`text-xl font-black font-mono tabular-nums mt-1 ${
                isHealthyEnd
                  ? 'text-emerald-700 dark:text-emerald-300'
                  : 'text-rose-700 dark:text-rose-300'
              }`}
            >
              {formatMAD(simulatedEndBalance, lang)}
            </p>
            {Math.abs(simulatedDeltaVsActual) >= 1 && (
              <p
                className={`text-[11px] font-bold font-mono tabular-nums mt-0.5 ${
                  simulatedDeltaVsActual > 0
                    ? 'text-emerald-700 dark:text-emerald-300'
                    : 'text-rose-700 dark:text-rose-300'
                }`}
              >
                {simulatedDeltaVsActual > 0
                  ? isAr
                    ? `+${formatMAD(simulatedDeltaVsActual, lang)} توفير إضافي مقارنة بوتيرتك`
                    : `+${formatMAD(simulatedDeltaVsActual, lang)} vs rythme actuel`
                  : isAr
                  ? `${formatMAD(simulatedDeltaVsActual, lang)} مقارنة بوتيرتك الحالية`
                  : `${formatMAD(simulatedDeltaVsActual, lang)} vs rythme actuel`}
              </p>
            )}
          </div>

          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300">
              <CalendarDays className="w-4 h-4 text-teal-600 dark:text-emerald-400" />
              <span>{isAr ? 'أيام الصمود بهذه الوتيرة' : 'Autonomie à ce rythme'}</span>
            </div>
            <p className="text-xl font-black font-mono tabular-nums text-slate-900 dark:text-white mt-1">
              {runwayDaysAtSimulatedPace >= 999
                ? isAr
                  ? 'مفتوح'
                  : 'Illimité'
                : `${runwayDaysAtSimulatedPace} ${isAr ? 'يوم' : 'jours'}`}
            </p>
          </div>

          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300">
              {projection.willExceedSalary ? (
                <AlertTriangle className="w-4 h-4 text-amber-500" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              )}
              <span>{isAr ? 'إجمالي الصرف المتوقع للشهر' : 'Dépenses totales projetées'}</span>
            </div>
            <p className="text-xl font-black font-mono tabular-nums text-slate-900 dark:text-white mt-1">
              {formatMAD(projection.projectedEndOfMonthSpent, lang)}
            </p>
          </div>
        </div>
      </div>

      {/* 3 / 6 / 12 Months Cumulative Savings Projection */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
            {isAr ? 'توقعات تراكم الادخار (3 / 6 / 12 شهراً)' : 'Projections d’épargne cumulée (3 / 6 / 12 mois)'}
          </h2>
          <button
            type="button"
            onClick={() => {
              playTapSound();
              onOpenTransferSurplus();
            }}
            className="text-xs font-extrabold text-teal-700 dark:text-emerald-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
          >
            <ArrowRightLeft className="w-3.5 h-3.5" />
            <span>{isAr ? 'تحويل الفائض الآن' : 'Transférer un surplus'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {horizonCards.map((h) => {
            const addedSavings = monthlySurplusForHorizon * h.months;
            const totalWithGoals = totalSavedInGoals + addedSavings;
            return (
              <div
                key={h.months}
                className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-4 space-y-2"
              >
                <span className="text-xs font-extrabold text-teal-700 dark:text-emerald-400">
                  {isAr ? h.labelAr : h.labelFr}
                </span>
                <p className="text-xl font-black font-mono tabular-nums text-slate-900 dark:text-white">
                  +{formatMAD(addedSavings, lang)}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  {isAr ? 'الرصيد الكلي مع الأهداف:' : 'Total avec objectifs :'}{' '}
                  <strong className="text-slate-800 dark:text-slate-200">
                    {formatMAD(totalWithGoals, lang)}
                  </strong>
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Micro-Expenses Leak Audit */}
      <div className="rounded-3xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Flame className="w-5 h-5 text-amber-500 shrink-0" />
            <h3 className="text-sm font-black text-slate-900 dark:text-white">
              {isAr
                ? 'رادار التسربات الصغيرة (مصاريف 45 د.م فأقل)'
                : 'Radar des petites dépenses (<= 45 MAD)'}
            </h3>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 font-mono tabular-nums">
            {isAr
              ? `${microAudit.count} عملية صغيرة هذا الشهر بمجموع ${formatMAD(
                  microAudit.total,
                  lang
                )} — أي ما يعادل ${formatMAD(microAudit.annualizedProjection, lang)} سنوياً!`
              : `${microAudit.count} petites dépenses (${formatMAD(
                  microAudit.total,
                  lang
                )}) soit ${formatMAD(microAudit.annualizedProjection, lang)} / an.`}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              playTapSound();
              onNavigateTab('variable-expenses');
            }}
            className="min-h-[40px] px-3.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-extrabold cursor-pointer"
          >
            {isAr ? 'مراجعة المصاريف المتغيرة' : 'Voir variables'}
          </button>
        </div>
      </div>
    </div>
  );
};
