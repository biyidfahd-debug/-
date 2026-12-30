import React, { useState, useEffect } from 'react';
import {
  X,
  Calendar,
  TrendingDown,
  TrendingUp,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  Sparkles,
  Flame,
  ShoppingBag,
  Sun,
  Moon,
  Compass,
  Gauge,
  Coins,
} from 'lucide-react';
import { MonthBudget } from '../types/budget';
import {
  formatMAD,
  calculateTotalSpent,
  getActiveFinancialWeek,
  getEnvelopesDeficitCoverage,
  isFoodExpense,
  getBudgetTotalResources,
  getVariableSafeDailyMetrics,
} from '../utils/budgetUtils';
import { Language } from '../i18n/translations';
import { playTapSound, playGuidanceCueSound } from '../services/audioService';

interface PacingAdviceModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentBudget: MonthBudget;
  lang: Language;
  currentDay: number;
  onOpenAddExpense?: () => void;
  onOpenAdvisor?: () => void;
  onNavigateToTab?: (tabId: string) => void;
}

type PacingTab = 'today' | 'week' | 'month';

export const PacingAdviceModal: React.FC<PacingAdviceModalProps> = ({
  isOpen,
  onClose,
  currentBudget,
  lang,
  currentDay,
  onOpenAddExpense,
  onOpenAdvisor,
}) => {
  const [activeTab, setActiveTab] = useState<PacingTab>('today');

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const { year, month, items, expenses, paydayStartDay = 1 } = currentBudget;
  const salary = getBudgetTotalResources(currentBudget);
  const totalSpent = calculateTotalSpent(expenses);

  // Financial Cycle Days & Calculation
  const daysInMonth = new Date(year, month, 0).getDate();
  const todayDate = new Date();

  // Calculate elapsed days in cycle
  let daysElapsed = 1;
  let daysRemaining = 30;

  if (currentDay >= paydayStartDay) {
    daysElapsed = Math.max(1, currentDay - paydayStartDay + 1);
    daysRemaining = Math.max(1, daysInMonth - currentDay + paydayStartDay);
  } else {
    daysElapsed = Math.max(1, daysInMonth - paydayStartDay + currentDay + 1);
    daysRemaining = Math.max(1, paydayStartDay - currentDay);
  }

  const cycleDaysTotal = daysElapsed + daysRemaining;
  const cycleProgressPct = Math.min(100, Math.round((daysElapsed / cycleDaysTotal) * 100));

  // Spending Velocity (strictly variable expenses; fixed bills excluded from daily ceiling & burn rate)
  const dailyMetrics = getVariableSafeDailyMetrics(currentBudget, lang, todayDate);
  const actualDailyAvg = daysElapsed > 0 ? dailyMetrics.variableSpentTotal / daysElapsed : 0;
  const dailySafeSpend = Math.max(0, Math.floor(dailyMetrics.effectiveDailyCap));
  const velocityRatio = dailySafeSpend > 0 ? actualDailyAvg / dailySafeSpend : 1;

  // Velocity status
  let velocityStatus: 'calm' | 'balanced' | 'fast' | 'critical' = 'balanced';
  let velocityLabel = lang === 'ar' ? 'وتيرة متزنة ومضبوطة' : 'Rythme équilibré';

  if (velocityRatio <= 0.85) {
    velocityStatus = 'calm';
    velocityLabel = lang === 'ar' ? 'وتيرة هادئة وموفرة 🟢' : 'Rythme économe';
  } else if (velocityRatio <= 1.1) {
    velocityStatus = 'balanced';
    velocityLabel = lang === 'ar' ? 'وتيرة متزنة ضمن السقف الآمن 🔵' : 'Rythme équilibré';
  } else if (velocityRatio <= 1.4) {
    velocityStatus = 'fast';
    velocityLabel = lang === 'ar' ? 'وتيرة متسارعة تتطلب فرملة 🟡' : 'Rythme accéléré (attention)';
  } else {
    velocityStatus = 'critical';
    velocityLabel = lang === 'ar' ? 'وتيرة استنزاف حرجة تتطلب تدخلاً 🔴' : 'Consommation critique';
  }

  const pacingCuePlayedRef = React.useRef(false);
  useEffect(() => {
    if (!isOpen) {
      pacingCuePlayedRef.current = false;
      return;
    }
    if (pacingCuePlayedRef.current) return;
    pacingCuePlayedRef.current = true;
    const tone =
      velocityStatus === 'critical'
        ? 'urgent'
        : velocityStatus === 'fast'
        ? 'warning'
        : velocityStatus === 'calm'
        ? 'positive'
        : 'advice';
    playGuidanceCueSound(tone);
  }, [isOpen, velocityStatus]);

  if (!isOpen) return null;

  // Today's variable expenses vs safe daily ceiling (fixed bills settled today excluded)
  const todaySpent = dailyMetrics.todayVariableSpent;
  const todayFixedSpent = dailyMetrics.todayFixedSpent;
  const todayDiff = dailySafeSpend - todaySpent;
  const isTodayUnderCeiling = todayDiff >= 0;

  // This Week's Calculations
  const { activeWeek } = getActiveFinancialWeek(currentBudget, lang);
  const weekNumber = activeWeek.weekNumber;

  const foodItem =
    items.find((i) => i.isWeeklyFood) ||
    items.find((i) => /تغذية|أكل|طعام|سوق|courses|aliment/i.test(i.name));

  const totalFoodBudget = foodItem ? foodItem.allocatedAmount : 2000;
  const weeklyAllocation = foodItem?.weeklyAllocation || [
    Math.round(totalFoodBudget / 4),
    Math.round(totalFoodBudget / 4),
    Math.round(totalFoodBudget / 4),
    Math.round(totalFoodBudget / 4),
  ];

  const thisWeekAlloc = weeklyAllocation[weekNumber - 1] ?? Math.round(totalFoodBudget / 4);
  const thisWeekExpenses = expenses.filter((e) => {
    if (!isFoodExpense(e, foodItem, items)) return false;
    if (e.weekNumber) return e.weekNumber === weekNumber;
    return e.date >= activeWeek.startDate && e.date <= activeWeek.endDate;
  });
  const thisWeekSpent = thisWeekExpenses.reduce((s, e) => s + e.amount, 0);
  const thisWeekRemaining = thisWeekAlloc - thisWeekSpent;

  // Month Projections (variable daily pace + remaining unpaid fixed commitments)
  const projectedSpend = Math.round(
    totalSpent + actualDailyAvg * daysRemaining + dailyMetrics.unpaidFixedReserved
  );
  const projectedSolde = salary - projectedSpend;
  const isProjectedSurplus = projectedSolde >= 0;

  // Deficit Coverage Info
  const deficitReport = getEnvelopesDeficitCoverage(currentBudget);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200 dark:border-neutral-800 w-full max-w-2xl max-h-[92vh] shadow-2xl flex flex-col overflow-hidden text-neutral-900 dark:text-white animate-in fade-in zoom-in-95 duration-200">
        {/* Header with Speedometer Gauge */}
        <div className="p-4 sm:p-5 border-b border-neutral-200 dark:border-neutral-800 bg-gradient-to-r from-emerald-600 via-teal-600 to-indigo-700 text-white relative">
          <button
            onClick={onClose}
            className="absolute top-4 left-4 rtl:left-4 rtl:right-auto ltr:right-4 ltr:left-auto p-1.5 text-white/80 hover:text-white rounded-full hover:bg-white/20 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-2 mb-1">
            <div className="w-7 h-7 rounded-lg bg-white/20 backdrop-blur-xs flex items-center justify-center">
              <Gauge className="w-4 h-4 text-amber-300" />
            </div>
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-100">
              {lang === 'ar' ? 'بوصلة وتيرة المصاريف الذكية' : 'Boussole de Rythme de Dépenses'}
            </span>
          </div>

          <h3 className="text-lg sm:text-xl font-black">
            {lang === 'ar' ? 'نصائح وتوجيهات اليوم والأسبوع والشهر' : 'Conseils & Pacing du Jour, Semaine et Mois'}
          </h3>
          <p className="text-xs text-white/80 mt-0.5">
            {lang === 'ar'
              ? 'توجيهات مالية ديناميكية للأخ فهد محسوبة بناءً على سرعة الصرف والأيام المتبقية'
              : 'Guidage financier personnalisé calculé selon la cadence réelle de dépenses'}
          </p>

          {/* Quick Velocity Banner */}
          <div className="mt-3.5 p-3 rounded-2xl bg-white/10 backdrop-blur-md border border-white/20 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="text-2xl">
                {velocityStatus === 'calm'
                  ? '🟢'
                  : velocityStatus === 'balanced'
                  ? '🔵'
                  : velocityStatus === 'fast'
                  ? '🟡'
                  : '🔴'}
              </span>
              <div>
                <div className="text-[11px] text-white/70">
                  {lang === 'ar' ? 'حالة وتيرة المصاريف الحالية:' : 'Cadence actuelle :'}
                </div>
                <div className="font-bold text-sm text-white">{velocityLabel}</div>
              </div>
            </div>

            <div className="text-right rtl:text-left ltr:text-right font-mono">
              <div className="text-[10px] text-white/70">
                {lang === 'ar' ? 'السقف اليومي الآمن:' : 'Plafond sûr :'}
              </div>
              <div className="text-base font-black text-amber-200">
                {formatMAD(dailySafeSpend, lang)}/يوم
              </div>
            </div>
          </div>
        </div>

        {/* Tab Switcher: Today / Week / Month */}
        <div className="p-2 sm:p-3 bg-neutral-50 dark:bg-neutral-800/60 border-b border-neutral-200 dark:border-neutral-800 flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              playTapSound();
              setActiveTab('today');
            }}
            className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
              activeTab === 'today'
                ? 'bg-white dark:bg-neutral-900 text-emerald-600 dark:text-emerald-400 shadow-sm border border-neutral-200 dark:border-neutral-700'
                : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
            }`}
          >
            <Sun className="w-3.5 h-3.5" />
            <span>{lang === 'ar' ? '📅 نصائح اليوم' : 'Aujourd’hui'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              playTapSound();
              setActiveTab('week');
            }}
            className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
              activeTab === 'week'
                ? 'bg-white dark:bg-neutral-900 text-emerald-600 dark:text-emerald-400 shadow-sm border border-neutral-200 dark:border-neutral-700'
                : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
            }`}
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>{lang === 'ar' ? `🗓️ الأسبوع ${weekNumber}` : `Semaine ${weekNumber}`}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              playTapSound();
              setActiveTab('month');
            }}
            className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
              activeTab === 'month'
                ? 'bg-white dark:bg-neutral-900 text-emerald-600 dark:text-emerald-400 shadow-sm border border-neutral-200 dark:border-neutral-700'
                : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
            }`}
          >
            <Compass className="w-3.5 h-3.5" />
            <span>{lang === 'ar' ? '📊 خطة الشهر' : 'Le Mois'}</span>
          </button>
        </div>

        {/* Modal Scrollable Body */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-4">
          {/* ============================================================== */}
          {/* TAB 1: TODAY'S PACING & TIMELINE                                */}
          {/* ============================================================== */}
          {activeTab === 'today' && (
            <div className="space-y-4 animate-in fade-in">
              {/* Daily Scoreboard */}
              <div className="grid grid-cols-3 gap-2.5">
                <div className="p-3 rounded-2xl bg-neutral-50 dark:bg-neutral-800/70 border border-neutral-200 dark:border-neutral-700/60 text-center">
                  <span className="text-[10px] text-neutral-500 font-bold block">
                    {lang === 'ar' ? 'سقف صرف اليوم' : 'Plafond'}
                  </span>
                  <span className="text-sm sm:text-base font-black font-mono text-neutral-900 dark:text-white mt-0.5 block">
                    {formatMAD(dailySafeSpend, lang)}
                  </span>
                </div>

                <div className="p-3 rounded-2xl bg-amber-50/60 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-center">
                  <span className="text-[10px] text-amber-700 dark:text-amber-400 font-bold block">
                    {lang === 'ar' ? 'المتغير اليوم' : 'Var. aujourd’hui'}
                  </span>
                  <span className="text-sm sm:text-base font-black font-mono text-amber-900 dark:text-amber-200 mt-0.5 block">
                    {formatMAD(todaySpent, lang)}
                  </span>
                  {todayFixedSpent > 0 && (
                    <span className="text-[9px] text-sky-700 dark:text-sky-300 font-bold block mt-0.5">
                      {lang === 'ar' ? `+ ثابت ${formatMAD(todayFixedSpent, lang)}` : `+ Fixe ${formatMAD(todayFixedSpent, lang)}`}
                    </span>
                  )}
                </div>

                <div
                  className={`p-3 rounded-2xl border text-center ${
                    isTodayUnderCeiling
                      ? 'bg-emerald-50/60 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/60'
                      : 'bg-rose-50/60 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800/60'
                  }`}
                >
                  <span
                    className={`text-[10px] font-bold block ${
                      isTodayUnderCeiling
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-rose-700 dark:text-rose-400'
                    }`}
                  >
                    {isTodayUnderCeiling
                      ? lang === 'ar' ? 'المتبقي لليوم' : 'Marge'
                      : lang === 'ar' ? 'تجاوز السقف' : 'Excès'}
                  </span>
                  <span
                    className={`text-sm sm:text-base font-black font-mono mt-0.5 block ${
                      isTodayUnderCeiling
                        ? 'text-emerald-900 dark:text-emerald-200'
                        : 'text-rose-900 dark:text-rose-200'
                    }`}
                  >
                    {formatMAD(Math.abs(todayDiff), lang)}
                  </span>
                </div>
              </div>

              {/* Today's Status Banner */}
              <div
                className={`p-3.5 rounded-2xl border flex items-center gap-3 ${
                  isTodayUnderCeiling
                    ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-100'
                    : 'bg-rose-50 dark:bg-rose-950/50 border-rose-300 dark:border-rose-800 text-rose-900 dark:text-rose-100'
                }`}
              >
                {isTodayUnderCeiling ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                ) : (
                  <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
                )}
                <div className="text-xs leading-relaxed">
                  <span className="font-bold">
                    {isTodayUnderCeiling
                      ? lang === 'ar' ? 'يوم مالي منضبط وممتاز! 👏' : 'Journée bien maîtrisée !'
                      : lang === 'ar' ? 'تنبيه: وتيرة اليوم أعلى من السقف الآمن ⚠️' : 'Attention au dépassement !'}
                  </span>{' '}
                  {isTodayUnderCeiling
                    ? lang === 'ar'
                      ? `أنت توفر ${formatMAD(todayDiff, lang)} مقارنة بسقف اليوم الآمن، وهذا يحافظ على شياطة الاحتياط.`
                      : `Vous économisez ${formatMAD(todayDiff, lang)} par rapport au plafond journalier.`
                    : lang === 'ar'
                      ? `تجاوزت سقف اليوم بـ ${formatMAD(Math.abs(todayDiff), lang)}. يوصى بتخفيض مصاريف يوم الغد لتعويض الفارق.`
                      : `Dépassement de ${formatMAD(Math.abs(todayDiff), lang)}. Réduisez la dépense de demain.`}
                </div>
              </div>

              {/* 3 Time-of-Day Actionable Tips */}
              <div className="space-y-2.5 pt-1">
                <h4 className="font-bold text-xs text-neutral-800 dark:text-neutral-200 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                  <span>{lang === 'ar' ? 'توجيهات اليوم للأخ فهد (صباحاً، ظهراً، ومساءً):' : 'Conseils du Jour :'}</span>
                </h4>

                {/* Morning Tip */}
                <div className="p-3 rounded-2xl bg-amber-50/40 dark:bg-neutral-800 border border-amber-200/60 dark:border-neutral-700/60 flex items-start gap-2.5">
                  <Sun className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  <div>
                    <h5 className="font-bold text-xs text-neutral-900 dark:text-white">
                      {lang === 'ar' ? '1. انطلاقة الصباح (الكاش والقهوة):' : '1. Matinée :'}
                    </h5>
                    <p className="text-[11px] text-neutral-600 dark:text-neutral-300 mt-0.5">
                      {lang === 'ar'
                        ? `ضع في جيبك مبلغاً لا يتعدى ${Math.min(50, dailySafeSpend)} درهم كاش لمصاريف القهوة والطاكسي، وتجنب استخدام البطاقة البنكية في الصباح.`
                        : `Prenez au maximum ${Math.min(50, dailySafeSpend)} MAD en liquide pour vos cafés et transports.`}
                    </p>
                  </div>
                </div>

                {/* Midday Tip */}
                <div className="p-3 rounded-2xl bg-emerald-50/40 dark:bg-neutral-800 border border-emerald-200/60 dark:border-neutral-700/60 flex items-start gap-2.5">
                  <ShoppingBag className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <div>
                    <h5 className="font-bold text-xs text-neutral-900 dark:text-white">
                      {lang === 'ar' ? '2. وجبة الغداء والتغذية:' : '2. Midi & Déjeuner :'}
                    </h5>
                    <p className="text-[11px] text-neutral-600 dark:text-neutral-300 mt-0.5">
                      {lang === 'ar'
                        ? 'إذا كنت تتناول الغداء بالخارج، حدد سقفاً لا يتجاوز 30 درهماً، أو احرص على أخذ وجبة خفيفة منزلية لتوفير ظرف الأسبوع.'
                        : 'Privilégiez les repas faits maison ou fixez un plafond strict de 30 MAD.'}
                    </p>
                  </div>
                </div>

                {/* Evening Tip */}
                <div className="p-3 rounded-2xl bg-indigo-50/40 dark:bg-neutral-800 border border-indigo-200/60 dark:border-neutral-700/60 flex items-start gap-2.5">
                  <Moon className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                  <div>
                    <h5 className="font-bold text-xs text-neutral-900 dark:text-white">
                      {lang === 'ar' ? '3. مراجعة المساء قبل النوم:' : '3. Soirée & Bilan :'}
                    </h5>
                    <p className="text-[11px] text-neutral-600 dark:text-neutral-300 mt-0.5">
                      {lang === 'ar'
                        ? 'سجل أي درهم صرفته اليوم عبر زر "تسجيل مصروف"، وضع الفراطة المتبقية في حصالة التوفير لتبدأ الغد برصيد نقي.'
                        : 'Enregistrez vos dépenses du jour et déposez la petite monnaie dans votre tirelire.'}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 2: THIS WEEK'S PACING & WEEKLY FOOD                        */}
          {/* ============================================================== */}
          {activeTab === 'week' && (
            <div className="space-y-4 animate-in fade-in">
              {/* Weekly Overview Card */}
              <div className="p-4 rounded-2xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="w-7 h-7 rounded-lg bg-emerald-600 text-white font-bold text-xs flex items-center justify-center">
                      S{weekNumber}
                    </span>
                    <div>
                      <h4 className="font-bold text-xs text-neutral-900 dark:text-white">
                        {lang === 'ar' ? `وضعية الأسبوع ${weekNumber} للتغذية` : `Semaine ${weekNumber} - Alimentation`}
                      </h4>
                      <p className="text-[10px] text-neutral-500 font-mono">
                        {activeWeek.startDate} ➔ {activeWeek.endDate}
                      </p>
                    </div>
                  </div>

                  <div className="text-right rtl:text-left ltr:text-right font-mono">
                    <span className="text-[10px] text-neutral-500 block">
                      {lang === 'ar' ? 'المتبقي في أسبوعك' : 'Reste Semaine'}
                    </span>
                    <span
                      className={`text-sm sm:text-base font-black ${
                        thisWeekRemaining >= 0
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {formatMAD(thisWeekRemaining, lang)}
                    </span>
                  </div>
                </div>

                {/* Progress bar */}
                <div className="space-y-1">
                  <div className="flex justify-between text-[10px] font-mono text-neutral-500">
                    <span>
                      {lang === 'ar' ? 'المصروف:' : 'Dépensé :'} {formatMAD(thisWeekSpent, lang)}
                    </span>
                    <span>
                      {lang === 'ar' ? 'المخصص:' : 'Budget :'} {formatMAD(thisWeekAlloc, lang)}
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full overflow-hidden bg-neutral-200 dark:bg-neutral-700">
                    <div
                      style={{
                        width: `${Math.min(100, Math.max(3, (thisWeekSpent / (thisWeekAlloc || 1)) * 100))}%`,
                      }}
                      className={`h-full rounded-full transition-all ${
                        thisWeekRemaining < 0
                          ? 'bg-rose-500'
                          : thisWeekAlloc > 0 && thisWeekSpent / thisWeekAlloc > 0.85
                          ? 'bg-amber-500'
                          : 'bg-emerald-600'
                      }`}
                    />
                  </div>
                </div>

                {/* Deficit / Spillover notice if applicable */}
                {thisWeekRemaining < 0 && (
                  <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-800 text-[11px] text-amber-900 dark:text-amber-200 flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>
                      {weekNumber < 4
                        ? lang === 'ar'
                          ? `نفد رصيد هذا الأسبوع وتم تفعيل الاقتطاع التلقائي من الأسبوع ${weekNumber + 1}.`
                          : `Budget épuisé : report automatique sur la Semaine ${weekNumber + 1}.`
                        : lang === 'ar'
                          ? `نفد رصيد الأسابيع الـ 4 وتم امتصاص العجز تلقائياً من ظرف التوفير (شياطة الاحتياط).`
                          : `Budget 4 semaines épuisé : déficit absorbé par l'enveloppe épargne.`}
                    </span>
                  </div>
                )}
              </div>

              {/* Weekly Strategy Tips */}
              <div className="space-y-2.5">
                <h4 className="font-bold text-xs text-neutral-800 dark:text-neutral-200 flex items-center gap-1.5">
                  <Flame className="w-3.5 h-3.5 text-rose-500" />
                  <span>{lang === 'ar' ? 'توصيات الأسبوع لضبط الصرف:' : 'Conseils de la Semaine :'}</span>
                </h4>

                <div className="p-3 rounded-2xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 space-y-1">
                  <div className="font-bold text-xs text-neutral-900 dark:text-white">
                    🛒 {lang === 'ar' ? 'التقضية باللائحة من السويقة والهري:' : 'Marché & Épicerie :'}
                  </div>
                  <p className="text-[11px] text-neutral-600 dark:text-neutral-300">
                    {lang === 'ar'
                      ? 'اقتناء الخضر واللحوم دفعة واحدة أسبوعياً يوفر 15% إلى 20% مقارنة بالشراء اليومي المتقطع.'
                      : 'Faites vos courses une seule fois par semaine au souk pour économiser 15 à 20%.'}
                  </p>
                </div>

                <div className="p-3 rounded-2xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 space-y-1">
                  <div className="font-bold text-xs text-neutral-900 dark:text-white">
                    🛡️ {lang === 'ar' ? 'فخ عطلة نهاية الأسبوع (الويكاند):' : 'Piège du Week-end :'}
                  </div>
                  <p className="text-[11px] text-neutral-600 dark:text-neutral-300">
                    {lang === 'ar'
                      ? 'حدد سقفاً مسبقاً لمصاريف السبت والأحد (مثلاً 100 د.م) ولا تسمح للخرجات العفوية بابتلاع ميزانية الأسبوع الموالي.'
                      : 'Fixez un budget strict pour le week-end afin de préserver la semaine suivante.'}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 3: MONTHLY FORECAST & PROTECTION                           */}
          {/* ============================================================== */}
          {activeTab === 'month' && (
            <div className="space-y-4 animate-in fade-in">
              {/* Financial Month Timeline */}
              <div className="p-4 rounded-2xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 space-y-2">
                <div className="flex justify-between items-center text-xs">
                  <span className="font-bold text-neutral-900 dark:text-white">
                    {lang === 'ar' ? 'تقدم الدورة المالية الشهرية:' : 'Progression du cycle :'}
                  </span>
                  <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                    {cycleProgressPct}% ({daysElapsed} / {cycleDaysTotal} يوماً)
                  </span>
                </div>

                <div className="w-full h-2.5 rounded-full overflow-hidden bg-neutral-200 dark:bg-neutral-700">
                  <div
                    style={{ width: `${cycleProgressPct}%` }}
                    className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-600 transition-all"
                  />
                </div>

                <div className="flex justify-between text-[10px] text-neutral-500 font-mono">
                  <span>{daysElapsed} أيام مضت</span>
                  <span>{daysRemaining} أيام متبقية حتى الأجرة القادمة</span>
                </div>
              </div>

              {/* End of Month Projection Card */}
              <div
                className={`p-4 rounded-2xl border space-y-2 ${
                  isProjectedSurplus
                    ? 'bg-emerald-50/70 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800'
                    : 'bg-rose-50/70 dark:bg-rose-950/40 border-rose-300 dark:border-rose-800'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    {isProjectedSurplus ? (
                      <TrendingUp className="w-5 h-5 text-emerald-600 shrink-0" />
                    ) : (
                      <TrendingDown className="w-5 h-5 text-rose-600 shrink-0" />
                    )}
                    <div>
                      <h4 className="font-bold text-xs text-neutral-900 dark:text-white">
                        {lang === 'ar' ? 'توقع الرصيد في نهاية الشهر (Solde Prévisionnel):' : 'Solde Prévisionnel :'}
                      </h4>
                      <p className="text-[10px] text-neutral-500">
                        {lang === 'ar' ? 'إذا استمر الصرف بنفس الوتيرة الحالية' : 'Selon la cadence actuelle'}
                      </p>
                    </div>
                  </div>

                  <div className="font-mono text-base font-black">
                    <span
                      className={
                        isProjectedSurplus
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-rose-700 dark:text-rose-400'
                      }
                    >
                      {isProjectedSurplus ? '+' : ''}
                      {formatMAD(projectedSolde, lang)}
                    </span>
                  </div>
                </div>

                <p className="text-[11px] text-neutral-600 dark:text-neutral-300 pt-1 border-t border-neutral-200/60 dark:border-neutral-700/60">
                  {isProjectedSurplus
                    ? lang === 'ar'
                      ? `ممتاز أخي فهد! وتيرتك الحالية تضمن لك إنهاء الشهر بفائض نقدي متوقع يبلغ ${formatMAD(projectedSolde, lang)} يمكنك تحويله لصناديق الأهداف.`
                      : `Excellent ! Vous devriez terminer le mois avec un surplus de ${formatMAD(projectedSolde, lang)}.`
                    : lang === 'ar'
                      ? `تنبيه: إذا حافظت على معدل الصرف الحالي، قد تواجه عجزاً قدره ${formatMAD(Math.abs(projectedSolde), lang)}. يوصى بتقليص وتيرة الصرف اليومي إلى ${dailySafeSpend} د.م.`
                      : `Attention : risque de déficit de ${formatMAD(Math.abs(projectedSolde), lang)}. Plafonnez vos dépenses.`}
                </p>
              </div>

              {/* Strategic Month Milestones */}
              <div className="space-y-2">
                <h4 className="font-bold text-xs text-neutral-800 dark:text-neutral-200">
                  {lang === 'ar' ? 'ركائز تأمين الصالير الشهرية:' : 'Piliers du Mois :'}
                </h4>

                <div className="p-3 rounded-2xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>{lang === 'ar' ? 'حماية الالتزامات الثابتة (الكراء والفواتير)' : 'Charges fixes sécurisées'}</span>
                  </div>
                  <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                    {lang === 'ar' ? 'مؤمنة ✓' : 'Sécurisé ✓'}
                  </span>
                </div>

                <div className="p-3 rounded-2xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <Coins className="w-4 h-4 text-indigo-600 shrink-0" />
                    <span>{lang === 'ar' ? 'شياطة الاحتياط وصندوق الطوارئ' : 'Épargne & Imprévus'}</span>
                  </div>
                  <span className="font-mono font-bold text-indigo-700 dark:text-indigo-400">
                    {formatMAD(deficitReport.effectiveSavingsRemaining, lang)}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer Controls */}
        <div className="p-3.5 sm:p-4 border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/80 flex items-center justify-between gap-2">
          {onOpenAdvisor && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenAdvisor();
              }}
              className="px-3.5 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:hover:bg-indigo-900/70 text-indigo-700 dark:text-indigo-300 font-bold text-xs flex items-center gap-1.5 transition-colors border border-indigo-200 dark:border-indigo-800"
            >
              <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
              <span>{lang === 'ar' ? 'استشارة Gemini AI' : 'Gemini Advisor'}</span>
            </button>
          )}

          <div className="flex items-center gap-2 ml-auto rtl:ml-0 rtl:mr-auto">
            {onOpenAddExpense && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAddExpense();
                }}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 shadow-sm transition-transform active:scale-95"
              >
                <span>+</span>
                <span>{lang === 'ar' ? 'تسجيل مصروف اليوم' : 'Dépense'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-bold text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-800 rounded-xl transition-colors"
            >
              {lang === 'ar' ? 'إغلاق' : 'Fermer'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
