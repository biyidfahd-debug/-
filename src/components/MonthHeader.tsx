import React, { useState } from 'react';
import {
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  ChevronUp,
  Home,
  Calendar,
  Copy,
  Edit3,
  CheckCircle2,
  AlertTriangle,
  ArrowRightLeft,
  Clock,
  Scale,
  Coins,
  Target,
  Flame,
  Wallet,
  Landmark,
} from 'lucide-react';
import { MonthBudget } from '../types/budget';
import {
  formatMAD,
  calculateTotalAllocated,
  calculateTotalSpent,
  getBudgetCycleRangeLabel,
  getBudgetTotalResources,
  getBudgetExtraIncome,
  getBudgetRemainingBalance,
} from '../utils/budgetUtils';
import { Language, TRANSLATIONS } from '../i18n/translations';

interface MonthHeaderProps {
  currentBudget: MonthBudget;
  onSelectMonth: (year: number, month: number) => void;
  onOpenEditSalary: () => void;
  onOpenDuplicateMonth: () => void;
  onOpenPaydayModal?: () => void;
  onOpenPaydayArrival?: () => void;
  onOpenRolloverModal?: () => void;
  onOpenReconciliation?: () => void;
  onOpenMonthManager?: () => void;
  onBackHome?: () => void;
  todayBudgetId?: string;
  onJumpToTodayPeriod?: () => void;
  compact?: boolean;
  lang: Language;
}

export const MonthHeader: React.FC<MonthHeaderProps> = ({
  currentBudget,
  onSelectMonth,
  onOpenEditSalary,
  onOpenDuplicateMonth,
  onOpenPaydayModal,
  onOpenPaydayArrival,
  onOpenRolloverModal,
  onOpenReconciliation,
  onOpenMonthManager,
  onBackHome,
  todayBudgetId,
  onJumpToTodayPeriod,
  compact = false,
  lang,
}) => {
  const t = TRANSLATIONS[lang];
  const { year, month, salary, items, expenses } = currentBudget;
  const [compactExpanded, setCompactExpanded] = useState(false);

  const totalAllocated = calculateTotalAllocated(items);
  const totalSpent = calculateTotalSpent(expenses);
  const extraIncome = getBudgetExtraIncome(currentBudget);
  const totalResources = getBudgetTotalResources(currentBudget);
  const remainingCash = getBudgetRemainingBalance(currentBudget);
  const allocationDiff = Number((totalResources - totalAllocated).toFixed(2));
  const isZeroBased = Math.abs(allocationDiff) < 0.01;

  const handlePrevMonth = () => {
    if (month === 1) {
      onSelectMonth(year - 1, 12);
    } else {
      onSelectMonth(year, month - 1);
    }
  };

  const handleNextMonth = () => {
    if (month === 12) {
      onSelectMonth(year + 1, 1);
    } else {
      onSelectMonth(year, month + 1);
    }
  };

  const nowDate = new Date();
  const liveYear = nowDate.getFullYear();
  const liveMonth = nowDate.getMonth() + 1;
  const isCurrentLiveMonth = todayBudgetId
    ? currentBudget.id === todayBudgetId
    : year === liveYear && month === liveMonth;

  const availableYears = Array.from(
    new Set([2025, 2026, 2027, 2028, 2029, 2030, year, liveYear])
  ).sort((a, b) => a - b);

  const showFullDetails = !compact || compactExpanded;

  return (
    <div
      style={{ borderColor: 'var(--fin-border)' }}
      className={`bg-white/82 dark:bg-[#0F172A]/82 backdrop-blur-sm border-b transition-colors duration-500 ${
        compact ? 'py-2 px-2.5 sm:px-4' : 'py-4 px-4 sm:px-6'
      }`}
    >
      <div className={`${compact ? 'max-w-xl space-y-2.5' : 'max-w-7xl space-y-4'} mx-auto`}>
        {/* Controls Row */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
          {/* Month / Year Navigator */}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 min-w-0">
              {compact && onBackHome && (
                <button
                  type="button"
                  onClick={onBackHome}
                  aria-label={lang === 'ar' ? 'العودة للرئيسية' : 'Accueil'}
                  title={lang === 'ar' ? 'العودة للرئيسية' : 'Accueil'}
                  className="tactile-touch w-9 h-9 rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 text-teal-700 dark:text-emerald-300 flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <Home className="w-4 h-4" />
                </button>
              )}
              <div className="flex items-center bg-slate-100 dark:bg-slate-800/90 rounded-xl p-1 border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={handlePrevMonth}
                title={t.previousMonth}
                aria-label={t.previousMonth}
                className="p-1.5 hover:bg-white dark:hover:bg-slate-700 rounded-lg text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
              >
                {lang === 'ar' ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
              </button>

              <div className="flex items-center gap-1.5 px-2.5 sm:px-3">
                <Calendar className="w-4 h-4 text-teal-600 dark:text-emerald-400 shrink-0" />
                <select
                  value={month}
                  onChange={(e) => onSelectMonth(year, parseInt(e.target.value, 10))}
                  aria-label={t.month}
                  className="bg-transparent text-sm font-bold text-slate-900 dark:text-white cursor-pointer focus:outline-none"
                >
                  {t.monthsList.map((name, idx) => (
                    <option key={idx + 1} value={idx + 1} className="dark:bg-slate-900 text-slate-900 dark:text-slate-100">
                      {name}
                    </option>
                  ))}
                </select>

                <select
                  value={year}
                  onChange={(e) => onSelectMonth(parseInt(e.target.value, 10), month)}
                  aria-label={t.year}
                  className="bg-transparent text-sm font-bold text-slate-700 dark:text-slate-300 cursor-pointer focus:outline-none font-mono tabular-nums"
                >
                  {availableYears.map((y) => (
                    <option key={y} value={y} className="dark:bg-slate-900 text-slate-900 dark:text-slate-100">
                      {y}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={handleNextMonth}
                title={t.nextMonth}
                aria-label={t.nextMonth}
                className="p-1.5 hover:bg-white dark:hover:bg-slate-700 rounded-lg text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
              >
                {lang === 'ar' ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
              </button>
            </div>
            </div>

            {compact && (
              <button
                type="button"
                onClick={() => setCompactExpanded((v) => !v)}
                aria-expanded={compactExpanded}
                className="tactile-touch min-h-[36px] px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <span className={`font-mono tabular-nums font-black ${remainingCash >= 0 ? 'text-teal-700 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                  {formatMAD(remainingCash, lang)}
                </span>
                {compactExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>
            )}

            {/* Quick jump to actual live current financial period */}
            {!isCurrentLiveMonth && (
              <button
                type="button"
                onClick={() => {
                  if (onJumpToTodayPeriod) {
                    onJumpToTodayPeriod();
                  } else {
                    onSelectMonth(liveYear, liveMonth);
                  }
                }}
                className="px-2.5 py-1.5 rounded-lg text-xs font-bold text-teal-700 dark:text-emerald-400 bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800/60 hover:bg-teal-100 dark:hover:bg-teal-900/50 transition-colors cursor-pointer whitespace-nowrap"
              >
                {lang === 'ar' ? 'فترة اليوم الحالية' : 'Période actuelle'}
              </button>
            )}

            {/* Financial Cycle Range Badge (Always visible with from-to dates) */}
            <button
              type="button"
              onClick={onOpenPaydayModal}
              title={t.paydayCycleTip}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 border border-emerald-300 dark:border-emerald-700/60 rounded-xl hover:bg-emerald-100 dark:hover:bg-emerald-900/50 transition-colors cursor-pointer whitespace-nowrap shadow-2xs"
            >
              <Clock className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span className="font-mono text-xs font-bold tabular-nums">
                {getBudgetCycleRangeLabel(currentBudget, lang)}
              </span>
            </button>
          </div>

          {/* Action Tools (Ordered by usage frequency & operational importance) */}
          {showFullDetails && (
          <div className="flex items-center gap-2 flex-wrap">
            {onOpenMonthManager && (
              <button
                type="button"
                onClick={onOpenMonthManager}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white fin-primary-bg hover:brightness-105 rounded-xl transition-all shadow-2xs cursor-pointer whitespace-nowrap"
                title={lang === 'ar' ? 'إدارة ميزانيات الشهور (إنشاء / تعديل / مسح)' : 'Gérer les mois'}
              >
                <Calendar className="w-3.5 h-3.5" />
                <span>{lang === 'ar' ? 'إدارة الشهور' : 'Gérer les mois'}</span>
              </button>
            )}

            {onOpenPaydayArrival && (
              <button
                type="button"
                onClick={onOpenPaydayArrival}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 rounded-xl border border-emerald-200 dark:border-emerald-800/60 transition-colors cursor-pointer whitespace-nowrap"
                title={lang === 'ar' ? 'تسجيل دخول الأجرة في التجاري وبداية الشهر المالي' : 'Enregistrer l’arrivée du salaire sur Attijari'}
              >
                <Landmark className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>{lang === 'ar' ? 'دخول الأجرة' : 'Arrivée salaire'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenEditSalary}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
            >
              <Edit3 className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
              <span>{t.editSalary}</span>
            </button>

            {onOpenPaydayModal && (
              <button
                type="button"
                onClick={onOpenPaydayModal}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
                title={t.paydayCycleTip}
              >
                <Clock className="w-3.5 h-3.5 text-teal-600 dark:text-emerald-400" />
                <span>{t.paydayCycleLabel} ({currentBudget.paydayStartDay || 1})</span>
              </button>
            )}

            {onOpenRolloverModal && (
              <button
                type="button"
                onClick={onOpenRolloverModal}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/40 hover:bg-sky-100 dark:hover:bg-sky-900/50 rounded-xl transition-colors border border-sky-200 dark:border-sky-800/60 cursor-pointer whitespace-nowrap"
                title={t.rolloverAction}
              >
                <ArrowRightLeft className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                <span>{lang === 'ar' ? 'ترحيل الرصيد' : 'Report solde'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenDuplicateMonth}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
            >
              <Copy className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
              <span>{t.duplicateBudget}</span>
            </button>
          </div>
          )}
        </div>

        {/* Financial Summary Strip (Ordered by daily decision priority: Remaining -> Spent -> Salary -> Allocated -> Balance) */}
        {showFullDetails && (
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3 pt-1">
          {/* 1. Remaining Cash */}
          <div className="p-3 bg-slate-50/90 dark:bg-slate-800/60 rounded-2xl border border-slate-200/80 dark:border-slate-700/60 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">{t.remainingCash}</span>
                <div className="w-6 h-6 rounded-lg bg-sky-100 dark:bg-sky-950/70 text-sky-600 dark:text-sky-400 flex items-center justify-center">
                  <Wallet className="w-3.5 h-3.5" />
                </div>
              </div>
              <div className={`text-base sm:text-lg font-extrabold font-mono tabular-nums ${
                remainingCash >= 0 ? 'text-sky-700 dark:text-sky-400' : 'text-rose-600 dark:text-rose-400'
              }`}>
                {formatMAD(remainingCash, lang)}
              </div>
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-400 mt-1">
              <span>{t.availableLiquidity}</span>
              {onOpenReconciliation && (
                <button
                  type="button"
                  onClick={onOpenReconciliation}
                  className="text-[11px] font-bold text-amber-600 dark:text-amber-400 hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <Scale className="w-3 h-3" />
                  <span>{lang === 'ar' ? 'تسوية' : 'Régul.'}</span>
                </button>
              )}
            </div>
          </div>

          {/* 2. Actual Spent */}
          <div className="p-3 bg-slate-50/90 dark:bg-slate-800/60 rounded-2xl border border-slate-200/80 dark:border-slate-700/60">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">{t.actualSpent}</span>
              <div className="w-6 h-6 rounded-lg bg-amber-100 dark:bg-amber-950/70 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                <Flame className="w-3.5 h-3.5" />
              </div>
            </div>
            <div className="text-base sm:text-lg font-extrabold font-mono tabular-nums text-amber-600 dark:text-amber-400">
              {formatMAD(totalSpent, lang)}
            </div>
            <div className="text-[11px] text-slate-400 font-mono tabular-nums mt-0.5">
              {totalResources > 0
                ? `${Math.min(999, Math.round((totalSpent / totalResources) * 100))}% ${t.ofSalary}`
                : totalSpent > 0
                ? `100% ${t.ofSalary}`
                : t.noExpenses}
            </div>
          </div>

          {/* 3. Salary & Resources */}
          <button
            type="button"
            onClick={onOpenEditSalary}
            className="text-start p-3 bg-slate-50/90 dark:bg-slate-800/60 rounded-2xl border border-slate-200/80 dark:border-slate-700/60 hover:border-teal-400 dark:hover:border-teal-600 transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                {extraIncome > 0
                  ? lang === 'ar'
                    ? 'الأجرة + التحويلات'
                    : 'Salaire + Virements'
                  : t.totalSalary}
              </span>
              <div className="w-6 h-6 rounded-lg bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-400 flex items-center justify-center">
                <Coins className="w-3.5 h-3.5" />
              </div>
            </div>
            <div className="text-base sm:text-lg font-extrabold font-mono tabular-nums text-slate-900 dark:text-white">
              {formatMAD(totalResources, lang)}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium mt-0.5">
              {extraIncome > 0
                ? lang === 'ar'
                  ? `الأجرة ${formatMAD(salary, lang)} + ${formatMAD(extraIncome, lang)}`
                  : `Base ${formatMAD(salary, lang)} + ${formatMAD(extraIncome, lang)}`
                : lang === 'ar'
                ? `دورة يوم ${currentBudget.paydayStartDay || 1} من الشهر`
                : `Cycle le ${currentBudget.paydayStartDay || 1} du mois`}
            </div>
          </button>

          {/* 4. Allocated */}
          <div className="p-3 bg-slate-50/90 dark:bg-slate-800/60 rounded-2xl border border-slate-200/80 dark:border-slate-700/60">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">{t.allocatedToEnvelopes}</span>
              <div className="w-6 h-6 rounded-lg bg-teal-100 dark:bg-teal-950/70 text-teal-700 dark:text-teal-400 flex items-center justify-center">
                <Target className="w-3.5 h-3.5" />
              </div>
            </div>
            <div className="text-base sm:text-lg font-extrabold font-mono tabular-nums text-teal-700 dark:text-teal-400">
              {formatMAD(totalAllocated, lang)}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">{t.allocatedSubtitle}</div>
          </div>

          {/* 5. Zero-Based Balance Check */}
          <div className={`p-3 rounded-2xl border col-span-2 md:col-span-1 transition-colors ${
            isZeroBased
              ? 'bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800'
              : allocationDiff > 0
              ? 'bg-sky-50/80 dark:bg-sky-950/30 border-sky-300 dark:border-sky-800'
              : 'bg-rose-50/80 dark:bg-rose-950/30 border-rose-300 dark:border-rose-800'
          }`}>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">{t.budgetBalance}</span>
              <div className={`w-6 h-6 rounded-lg flex items-center justify-center ${
                isZeroBased
                  ? 'bg-emerald-200 dark:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300'
                  : allocationDiff > 0
                  ? 'bg-sky-200 dark:bg-sky-900/60 text-sky-700 dark:text-sky-300'
                  : 'bg-rose-200 dark:bg-rose-900/60 text-rose-700 dark:text-rose-300'
              }`}>
                {isZeroBased ? (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                ) : (
                  <AlertTriangle className="w-3.5 h-3.5" />
                )}
              </div>
            </div>
            <div className="text-base sm:text-lg font-extrabold font-mono tabular-nums text-slate-900 dark:text-white">
              {formatMAD(allocationDiff, lang)}
            </div>
            <div className="text-[11px] font-medium mt-0.5">
              {isZeroBased ? (
                <span className="text-emerald-700 dark:text-emerald-400 font-semibold">{t.balanced100}</span>
              ) : allocationDiff > 0 ? (
                <span className="text-sky-700 dark:text-sky-400 font-semibold">{t.surplusNotice}</span>
              ) : (
                <span className="text-rose-700 dark:text-rose-400 font-semibold">{t.deficitNotice}</span>
              )}
            </div>
          </div>
        </div>
        )}
      </div>
    </div>
  );
};
