import React, { useMemo } from 'react';
import { AlertTriangle, TrendingUp, Wallet, CalendarClock, PlusCircle } from 'lucide-react';
import { MonthBudget } from '../types/budget';
import { Language } from '../i18n/translations';
import {
  calculateTotalSpent,
  calculateFixedAllocated,
  formatMAD,
  getFinancialCountdown,
  getBudgetExtraIncome,
  getBudgetTotalResources,
  getBudgetRemainingBalance,
  getVariableSafeDailyMetrics,
} from '../utils/budgetUtils';
import { STORAGE_KEYS_NEW, loadStored } from '../types/newFeatures';
import { playTapSound } from '../services/audioService';

interface SalaryConsumptionTopBarProps {
  budget: MonthBudget;
  lang: Language;
  referenceDate?: Date;
  onOpenEditSalary?: () => void;
  onOpenPaydayCycle?: () => void;
  onOpenPacingAdvice?: () => void;
  onOpenFundingTransfer?: () => void;
}

function formatDaysLabelAr(days: number): string {
  if (days <= 0) return 'آخر يوم';
  if (days === 1) return 'يوم واحد متبقٍ';
  if (days === 2) return 'يومان متبقيان';
  if (days <= 10) return `${days} أيام متبقية`;
  return `${days} يوماً متبقياً`;
}

export const SalaryConsumptionTopBar: React.FC<SalaryConsumptionTopBarProps> = ({
  budget,
  lang,
  referenceDate = new Date(),
  onOpenEditSalary,
  onOpenPaydayCycle,
  onOpenPacingAdvice,
  onOpenFundingTransfer,
}) => {
  const isAr = lang === 'ar';

  const stats = useMemo(() => {
    const baseSalary = Math.max(0, Number(budget.salary) || 0);
    const extraIncome = getBudgetExtraIncome(budget);
    const salary = getBudgetTotalResources(budget);
    const totalSpent = calculateTotalSpent(budget.expenses || []);
    const remaining = getBudgetRemainingBalance(budget);

    const rawSpentPct = salary > 0 ? (totalSpent / salary) * 100 : totalSpent > 0 ? 100 : 0;
    const roundedSpent = Math.round(rawSpentPct);
    const spentPct =
      remaining > 0 && roundedSpent >= 100 ? 99 : Math.max(0, roundedSpent);
    const remainingPct =
      salary > 0
        ? remaining > 0
          ? Math.max(1, 100 - spentPct)
          : 0
        : 0;
    const overPct =
      salary > 0 && remaining < 0
        ? Math.max(1, Math.round(((totalSpent - salary) / salary) * 100))
        : 0;
    const fillPct = Math.max(0, Math.min(100, rawSpentPct));

    const countdown = getFinancialCountdown(budget, lang, referenceDate);
    const totalDays = Math.max(1, countdown.totalDaysInMonth || 30);
    const daysLeft = Math.max(0, countdown.daysRemainingInMonth || 0);
    const elapsedDays = countdown.isPastMonth
      ? totalDays
      : countdown.isFutureMonth
      ? 0
      : Math.max(1, totalDays - daysLeft);
    const timeElapsedPct = Math.max(0, Math.min(100, Math.round((elapsedDays / totalDays) * 100)));

    const customDailyCap = loadStored<number>(STORAGE_KEYS_NEW.dailySoftCap, 0);
    const dailyMetrics = getVariableSafeDailyMetrics(budget, lang, referenceDate, customDailyCap);
    const safeDailyAllowance = Math.max(0, Math.round(dailyMetrics.effectiveDailyCap));

    // Pace warning compares variable spend against variable budget so settling rent/bills early never panics as overspending
    const fixedAlloc = calculateFixedAllocated(budget.items || []);
    const variableBudget = Math.max(1, salary - fixedAlloc);
    const variableSpentPct = (dailyMetrics.variableSpentTotal / variableBudget) * 100;

    // Status determination
    const isDeficit = remaining < 0 || (salary > 0 && rawSpentPct >= 100);
    const isWarning =
      !isDeficit &&
      (rawSpentPct >= 85 || (variableSpentPct > timeElapsedPct + 14 && variableSpentPct >= 55));
    const isModerate = !isDeficit && !isWarning && variableSpentPct >= 55;

    return {
      baseSalary,
      extraIncome,
      salary,
      totalSpent,
      remaining,
      spentPct,
      remainingPct,
      overPct,
      fillPct,
      totalDays,
      daysLeft,
      timeElapsedPct,
      isPastMonth: countdown.isPastMonth,
      isFutureMonth: countdown.isFutureMonth,
      safeDailyAllowance,
      isDeficit,
      isWarning,
      isModerate,
    };
  }, [budget, lang, referenceDate]);

  const barFillClass = stats.isDeficit
    ? 'bg-gradient-to-r from-rose-600 to-red-500'
    : stats.isWarning
    ? 'bg-gradient-to-r from-amber-500 to-orange-500'
    : stats.isModerate
    ? 'bg-gradient-to-r from-sky-500 to-teal-500'
    : 'bg-gradient-to-r from-emerald-500 to-teal-500';

  const balanceTextClass = stats.isDeficit
    ? 'text-rose-600 dark:text-rose-400'
    : stats.isWarning
    ? 'text-amber-600 dark:text-amber-400'
    : 'text-emerald-700 dark:text-emerald-400';

  const surfaceAccentClass = stats.isDeficit
    ? 'bg-rose-50/90 dark:bg-rose-950/35 border-rose-200 dark:border-rose-900/70'
    : stats.isWarning
    ? 'bg-amber-50/85 dark:bg-amber-950/30 border-amber-200/90 dark:border-amber-900/60'
    : 'bg-white/92 dark:bg-slate-900/90 border-slate-200/90 dark:border-slate-800';

  const daysHeadline = stats.isPastMonth
    ? isAr
      ? 'دورة منتهية'
      : 'Cycle clos'
    : stats.isFutureMonth
    ? isAr
      ? `دورة قادمة (${stats.totalDays} ي)`
      : `À venir (${stats.totalDays}j)`
    : isAr
    ? formatDaysLabelAr(stats.daysLeft)
    : stats.daysLeft === 0
    ? 'Dernier jour'
    : `${stats.daysLeft} j restants`;

  return (
    <section
      aria-label={
        isAr
          ? 'شريط تتبع استهلاك الأجرة والرصيد الباقي والأيام المتبقية'
          : 'Barre de suivi de consommation du salaire'
      }
      className={`no-print relative z-30 border-b backdrop-blur-md transition-colors duration-300 ${surfaceAccentClass}`}
    >
      <div className="max-w-[1440px] mx-auto px-2.5 sm:px-6 py-2">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 md:gap-5">
          {/* Zone 1: Large & Clear Remaining Balance + Days Remaining */}
          <div className="flex items-center justify-between md:justify-start gap-3 sm:gap-4 shrink-0">
            <button
              type="button"
              onClick={() => {
                playTapSound();
                onOpenPacingAdvice?.();
              }}
              title={
                isAr
                  ? 'انقر لعرض تفاصيل الرصيد ووتيرة الصرف'
                  : 'Cliquer pour voir le détail du rythme'
              }
              className="text-start group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 rounded-lg"
            >
              <span className="flex items-center gap-1 text-[10.5px] font-bold text-slate-500 dark:text-slate-400 leading-none mb-0.5">
                <Wallet className="w-3 h-3 text-teal-600 dark:text-emerald-400 shrink-0" />
                <span>
                  {stats.remaining < 0
                    ? isAr
                      ? 'العجز الحالي'
                      : 'Déficit actuel'
                    : isAr
                    ? 'الرصيد الباقي'
                    : 'Solde restant'}
                </span>
              </span>
              <span
                className={`block text-xl sm:text-2xl font-black font-mono tabular-nums tracking-tight leading-none group-hover:opacity-85 transition-opacity ${balanceTextClass}`}
              >
                {formatMAD(stats.remaining, lang)}
              </span>
            </button>

            <div className="h-7 w-px bg-slate-200 dark:bg-slate-700/80 shrink-0" aria-hidden="true" />

            {/* Days Remaining Counter */}
            <button
              type="button"
              onClick={() => {
                playTapSound();
                onOpenPaydayCycle?.();
              }}
              title={
                isAr
                  ? 'انقر لتعديل أيام الدورة المالية'
                  : 'Cliquer pour ajuster le cycle'
              }
              className="text-start flex items-center gap-2 px-2.5 py-1 rounded-xl bg-slate-100/85 hover:bg-slate-200/80 dark:bg-slate-800/85 dark:hover:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
            >
              <CalendarClock
                className={`w-4 h-4 shrink-0 ${
                  stats.daysLeft <= 4 && !stats.isPastMonth && !stats.isFutureMonth
                    ? 'text-amber-500'
                    : 'text-teal-600 dark:text-emerald-400'
                }`}
              />
              <div className="leading-tight">
                <span className="block text-xs sm:text-[13px] font-black font-mono tabular-nums text-slate-900 dark:text-white whitespace-nowrap">
                  {daysHeadline}
                </span>
                <span className="block text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                  {stats.isPastMonth || stats.isFutureMonth
                    ? `${stats.totalDays} ${isAr ? 'يوم بالدورة' : 'j/cycle'}`
                    : isAr
                    ? `من ${stats.totalDays} ي · ${formatMAD(stats.safeDailyAllowance, lang)}/ي`
                    : `sur ${stats.totalDays}j · ${formatMAD(stats.safeDailyAllowance, lang)}/j`}
                </span>
              </div>
            </button>
          </div>

          {/* Zone 2: Compact Salary Consumption Bar with Exact Percentages */}
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[11px] font-bold mb-1">
              <div className="flex items-center gap-1.5 shrink-0">
                {stats.isDeficit ? (
                  <AlertTriangle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
                ) : (
                  <TrendingUp className="w-3.5 h-3.5 text-teal-600 dark:text-emerald-400 shrink-0" />
                )}
                <span className="text-slate-700 dark:text-slate-200 whitespace-nowrap">
                  <span className="sm:hidden">{isAr ? 'المستهلك:' : 'Conso :'}</span>
                  <span className="hidden sm:inline">
                    {isAr ? 'استهلاك الأجرة:' : 'Salaire consommé :'}
                  </span>
                </span>
                <span
                  className={`font-mono tabular-nums font-black ${
                    stats.isDeficit
                      ? 'text-rose-600 dark:text-rose-400'
                      : stats.isWarning
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-slate-900 dark:text-white'
                  }`}
                >
                  {stats.spentPct}%
                </span>
                <span className="hidden sm:inline text-slate-400 font-mono tabular-nums">
                  ({formatMAD(stats.totalSpent, lang)})
                </span>
              </div>

              <div className="flex items-center flex-wrap gap-1.5 sm:gap-2 font-mono tabular-nums">
                <span
                  className={`${balanceTextClass} ${
                    stats.remaining < 0 ? 'inline' : 'hidden sm:inline'
                  }`}
                >
                  {stats.remaining < 0
                    ? stats.salary > 0
                      ? isAr
                        ? `تجاوز +${stats.overPct}%`
                        : `Dépassement +${stats.overPct}%`
                    : isAr
                      ? 'عجز'
                      : 'Déficit'
                    : `${isAr ? 'الباقي' : 'Reste'} ${stats.remainingPct}%`}
                </span>
                <span
                  className={`text-slate-300 dark:text-slate-600 ${
                    stats.remaining < 0 ? 'inline' : 'hidden sm:inline'
                  }`}
                  aria-hidden="true"
                >
                  ·
                </span>
                <button
                  type="button"
                  onClick={() => {
                    playTapSound();
                    onOpenEditSalary?.();
                  }}
                  title={isAr ? 'تعديل مبلغ الأجرة الشهرية' : 'Modifier le salaire'}
                  className="text-slate-600 dark:text-slate-300 hover:text-teal-700 dark:hover:text-emerald-300 hover:underline cursor-pointer whitespace-nowrap"
                >
                  {isAr ? 'الأجرة:' : 'Sal.:'} {formatMAD(stats.baseSalary, lang)}
                </button>
                {onOpenFundingTransfer && (
                  <button
                    type="button"
                    onClick={() => {
                      playTapSound();
                      onOpenFundingTransfer();
                    }}
                    title={
                      isAr
                        ? 'تغذية حساب بتحويل مستلم خارج الأجرة'
                        : 'Alimenter un compte par virement hors salaire'
                    }
                    className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[10px] font-black transition-colors cursor-pointer ${
                      stats.extraIncome > 0
                        ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-300/70 dark:border-emerald-700/60'
                        : 'bg-slate-100 dark:bg-slate-800 text-teal-700 dark:text-emerald-300 hover:bg-teal-50 dark:hover:bg-teal-950/60 border border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <PlusCircle className="w-2.5 h-2.5 shrink-0" />
                    <span>
                      {stats.extraIncome > 0
                        ? `+${formatMAD(stats.extraIncome, lang)}`
                        : isAr
                        ? 'تحويل'
                        : 'Hors sal.'}
                    </span>
                  </button>
                )}
              </div>
            </div>

            {/* Sleek Track with Time-Elapsed Reference Tick */}
            <div
              role="progressbar"
              aria-valuenow={Math.min(100, Math.max(0, stats.spentPct))}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={isAr ? 'نسبة استهلاك الأجرة' : 'Pourcentage de salaire consommé'}
              onClick={() => {
                playTapSound();
                onOpenPacingAdvice?.();
              }}
              title={
                isAr
                  ? `المستهلك ${stats.spentPct}% مقابل مرور ${stats.timeElapsedPct}% من الشهر (انقر للتفاصيل)`
                  : `Consommé ${stats.spentPct}% vs ${stats.timeElapsedPct}% du mois écoulé`
              }
              className="relative h-2.5 w-full rounded-full bg-slate-200/90 dark:bg-slate-800 overflow-hidden cursor-pointer"
            >
              <div
                style={{ width: `${stats.fillPct}%` }}
                className={`h-full rounded-full transition-all duration-500 ${barFillClass}`}
              />
              {/* Subtle vertical tick marking expected pace based on elapsed days */}
              {!stats.isPastMonth && !stats.isFutureMonth && stats.timeElapsedPct > 0 && stats.timeElapsedPct < 100 && (
                <span
                  aria-hidden="true"
                  style={{ insetInlineStart: `${stats.timeElapsedPct}%` }}
                  className="absolute top-0 bottom-0 w-0.5 bg-slate-900/55 dark:bg-white/75"
                />
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
