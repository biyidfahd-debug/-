import React, { useState, useMemo, useEffect } from 'react';
import {
  CalendarRange,
  Plus,
  ShoppingBasket,
  SlidersHorizontal,
  Receipt,
  Pencil,
  Trash2,
  ArrowUpRight,
  Search,
  FastForward,
} from 'lucide-react';
import {
  MonthBudget,
  CategoryMeta,
  DailyExpense,
  PaymentAccountSource,
  ExpenseLocation,
  ExpenseNatureCategory,
} from '../types/budget';
import { Language, TRANSLATIONS } from '../i18n/translations';
import {
  formatMAD,
  getActiveFinancialWeek,
  getFinancialCountdown,
  getWeekExpenses,
  splitTotalEvenlyInto4,
  isFoodExpense,
  getEnvelopeSpendingProgress,
  resolveExpenseNature,
  getExpenseNatureMeta,
  getPaymentSourceLabel,
  PAYMENT_ACCOUNT_ORDER,
  PAYMENT_ACCOUNT_META,
  formatToDateStr,
  parseDateStrLocal,
  parseExpenseAmountInput,
  getMonthLabel,
  getSoldeBreakdown,
  getBudgetRemainingBalance,
} from '../utils/budgetUtils';
import { playTapSound, playSelectSound } from '../services/audioService';
import { PredictiveDepletionAlerts } from './PredictiveDepletionAlerts';
import { SpotlightPersona } from './ExpressiveAvatarSpotlightModal';
import { HorizonExpressiveAvatar } from './HorizonExpressiveAvatar';

interface WeekViewProps {
  currentBudget: MonthBudget;
  categoriesMeta: CategoryMeta[];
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
  onDeleteExpense: (expenseId: string) => void;
  onEditExpense?: (expense: DailyExpense) => void;
  onOpenAddExpense: () => void;
  onOpenEditWeeks?: () => void;
  onOpenAccountsModal?: () => void;
  onNavigateToTab: (tabId: string) => void;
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
  onOpenPaydayDistribution?: () => void;
  onOpenAvatarSpotlight?: (persona: SpotlightPersona) => void;
  liveTodayStr?: string;
  lang: Language;
  compact?: boolean;
}

export const WeekView: React.FC<WeekViewProps> = ({
  currentBudget,
  categoriesMeta,
  onAddExpense,
  onDeleteExpense,
  onEditExpense,
  onOpenAddExpense,
  onOpenEditWeeks,
  onOpenAccountsModal,
  onNavigateToTab,
  onTransferBetweenEnvelopes,
  onAdvanceWeeklyFoodBudget,
  onOpenTransferForTarget,
  onOpenPaydayDistribution,
  onOpenAvatarSpotlight,
  liveTodayStr,
  lang,
  compact = false,
}) => {
  const t = TRANSLATIONS[lang];
  const isAr = lang === 'ar';

  const [todayDate, setTodayDate] = useState<string>(() => liveTodayStr || formatToDateStr(new Date()));

  useEffect(() => {
    if (liveTodayStr) {
      setTodayDate(liveTodayStr);
    }
  }, [liveTodayStr]);

  useEffect(() => {
    const syncDate = () => {
      const nextDate = formatToDateStr(new Date());
      setTodayDate((prev) => (prev === nextDate ? prev : nextDate));
    };
    const interval = setInterval(syncDate, 60000);
    window.addEventListener('focus', syncDate);
    document.addEventListener('visibilitychange', syncDate);
    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', syncDate);
      document.removeEventListener('visibilitychange', syncDate);
    };
  }, []);

  const nowObj = useMemo(() => {
    const parsed = parseDateStrLocal(todayDate);
    return isNaN(parsed.getTime()) ? new Date() : parsed;
  }, [todayDate]);

  const { activeWeek, allWeeks } = useMemo(
    () => getActiveFinancialWeek(currentBudget, lang, nowObj),
    [currentBudget, lang, nowObj]
  );
  const countdown = useMemo(
    () => getFinancialCountdown(currentBudget, lang, nowObj),
    [currentBudget, lang, nowObj]
  );

  const [selectedWeekNum, setSelectedWeekNum] = useState<number>(activeWeek.weekNumber);
  const [filterMode, setFilterMode] = useState<'all' | 'food' | 'other'>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Quick weekly food expense form
  const [quickFoodAmount, setQuickFoodAmount] = useState<string>('');
  const [quickFoodDesc, setQuickFoodDesc] = useState<string>('');
  const [quickFoodSource, setQuickFoodSource] = useState<PaymentAccountSource>('especes');

  useEffect(() => {
    setSelectedWeekNum(activeWeek.weekNumber);
  }, [currentBudget.id, activeWeek.weekNumber]);

  const selectedWeekInfo =
    allWeeks.find((w) => w.weekNumber === selectedWeekNum) || activeWeek;

  const foodItem =
    currentBudget.items.find((i) => i.isWeeklyFood) ||
    currentBudget.items.find(
      (i) =>
        i.name.includes('التغذية') ||
        i.name.includes('أكل') ||
        i.name.toLowerCase().includes('alimentation') ||
        i.name.toLowerCase().includes('nourriture')
    );
  const totalFoodBudget = foodItem ? foodItem.allocatedAmount : 2000;
  const fallbackWeekSplit = splitTotalEvenlyInto4(totalFoodBudget);
  const weeklyAllocation =
    foodItem?.weeklyAllocation && foodItem.weeklyAllocation.length === 4
      ? foodItem.weeklyAllocation.map((v, i) =>
          typeof v === 'number' && Number.isFinite(v) ? Math.max(0, v) : fallbackWeekSplit[i]
        )
      : fallbackWeekSplit;

  const weekFoodAllocated =
    weeklyAllocation[selectedWeekNum - 1] ?? fallbackWeekSplit[selectedWeekNum - 1] ?? 500;

  // All expenses belonging to selected week
  const weekAllExpenses = useMemo(
    () => getWeekExpenses(currentBudget, selectedWeekNum),
    [currentBudget, selectedWeekNum]
  );

  const weekFoodExpenses = useMemo(
    () => weekAllExpenses.filter((e) => isFoodExpense(e, foodItem, currentBudget.items)),
    [weekAllExpenses, foodItem, currentBudget.items]
  );

  const weekFoodSpent = useMemo(
    () => weekFoodExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0),
    [weekFoodExpenses]
  );
  const weekAllSpent = useMemo(
    () => weekAllExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0),
    [weekAllExpenses]
  );
  const weekFoodRemaining = weekFoodAllocated - weekFoodSpent;
  const weekFoodProgress = getEnvelopeSpendingProgress(
    weekFoodSpent,
    Math.max(0, weekFoodAllocated),
    lang
  );

  // Days remaining inside selected week
  const weekRemainingDays = useMemo(() => {
    if (selectedWeekInfo.isCurrent) {
      return Math.max(1, countdown.daysRemainingInWeek + 1);
    }
    return Math.max(1, selectedWeekInfo.daysCount);
  }, [selectedWeekInfo, countdown.daysRemainingInWeek]);

  const safeFoodDailyPace = Math.max(0, weekFoodRemaining) / weekRemainingDays;

  // Month-only account balances (Espèces / CIH / Attijari)
  const monthSoldeRestant = getBudgetRemainingBalance(currentBudget);
  const monthSoldeBreakdown = useMemo(
    () => getSoldeBreakdown(currentBudget, monthSoldeRestant),
    [currentBudget, monthSoldeRestant]
  );
  const monthLabel = getMonthLabel(currentBudget.year, currentBudget.month, lang);

  // Check if next week has surplus available to advance
  const nextWeekNum = selectedWeekNum < 4 ? selectedWeekNum + 1 : null;
  const nextWeekAlloc = nextWeekNum ? weeklyAllocation[nextWeekNum - 1] || 0 : 0;

  const displayedExpenses = useMemo(() => {
    let list = weekAllExpenses;
    if (filterMode === 'food') {
      list = weekFoodExpenses;
    } else if (filterMode === 'other') {
      list = weekAllExpenses.filter((e) => !isFoodExpense(e, foodItem, currentBudget.items));
    }
    const q = searchQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter((e) => {
      const it = e.itemId ? currentBudget.items.find((i) => i.id === e.itemId) : undefined;
      return (
        (e.description || '').toLowerCase().includes(q) ||
        (it?.name || '').toLowerCase().includes(q)
      );
    });
  }, [weekAllExpenses, weekFoodExpenses, filterMode, searchQuery, foodItem, currentBudget.items]);

  const handleQuickFoodSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numAmt = parseExpenseAmountInput(quickFoodAmount);
    if (numAmt === null || !Number.isFinite(numAmt) || numAmt <= 0) return;

    const targetDate =
      todayDate >= selectedWeekInfo.startDate && todayDate <= selectedWeekInfo.endDate
        ? todayDate
        : selectedWeekInfo.startDate;
    const nowTime = new Date().toTimeString().slice(0, 5);
    const desc =
      quickFoodDesc.trim() ||
      (isAr ? `تقضية الأسبوع ${selectedWeekNum}` : `Courses Semaine ${selectedWeekNum}`);

    onAddExpense(
      foodItem ? foodItem.id : '',
      numAmt,
      desc,
      targetDate,
      selectedWeekNum,
      nowTime,
      undefined,
      targetDate === todayDate ? undefined : currentBudget.id,
      quickFoodSource,
      'food'
    );

    setQuickFoodAmount('');
    setQuickFoodDesc('');
  };

  return (
    <div className="space-y-4 sm:space-y-5 pb-4 relative z-10">
      {/* 1. Week Header & 4-Week Selector */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 pb-3 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-9 h-9 rounded-xl bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800 text-sky-700 dark:text-sky-400 flex items-center justify-center shrink-0">
            <CalendarRange className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <h1 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white truncate">
              {isAr
                ? `الأسبوع المالي ${selectedWeekNum} · ${selectedWeekInfo.label}`
                : `Semaine financière ${selectedWeekNum} · ${selectedWeekInfo.label}`}
            </h1>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
              {getMonthLabel(currentBudget.year, currentBudget.month, lang)} ·{' '}
              {selectedWeekInfo.isCurrent
                ? countdown.weekCountdownLabel
                : `${selectedWeekInfo.daysCount} ${isAr ? 'أيام' : 'j'}`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {onOpenEditWeeks && (
            <button
              type="button"
              onClick={() => {
                playTapSound();
                onOpenEditWeeks();
              }}
              className="tactile-touch min-h-[38px] px-3 py-1.5 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 hover:border-teal-500 text-xs font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-teal-700 dark:text-emerald-400" />
              <span>{isAr ? 'ضبط الأسابيع' : 'Configurer'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              playTapSound();
              onNavigateToTab('weekly-food');
            }}
            className="tactile-touch min-h-[38px] px-3 py-1.5 rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 text-teal-800 dark:text-emerald-300 text-xs font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <span>{isAr ? 'التغذية 4 أسابيع' : '4 semaines'}</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Interactive 4-Week Selector Buttons */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {allWeeks.map((wk) => {
          const isSelected = wk.weekNumber === selectedWeekNum;
          const alloc = weeklyAllocation[wk.weekNumber - 1] ?? 0;
          return (
            <button
              key={wk.weekNumber}
              type="button"
              onClick={() => {
                playSelectSound();
                setSelectedWeekNum(wk.weekNumber);
              }}
              className={`tactile-touch text-start p-3 rounded-2xl border transition-all cursor-pointer ${
                isSelected
                  ? 'bg-[#0F766E] border-[#0F766E] text-white shadow-sm'
                  : 'bg-white dark:bg-[#111827] border-slate-200 dark:border-slate-800 hover:border-teal-500 text-slate-800 dark:text-slate-100'
              }`}
            >
              <div className="flex items-center justify-between gap-1 text-xs font-extrabold">
                <span>
                  {isAr ? `الأسبوع ${wk.weekNumber}` : `Semaine ${wk.weekNumber}`}
                </span>
                {wk.isCurrent && (
                  <span
                    className={`text-[10px] font-bold ${
                      isSelected ? 'text-emerald-200' : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    {isAr ? '· الحالي' : '· Actuel'}
                  </span>
                )}
              </div>
              <p
                className={`text-[10.5px] font-mono tabular-nums mt-0.5 truncate ${
                  isSelected ? 'text-emerald-100' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {wk.label} · {formatMAD(alloc, lang)}
              </p>
            </button>
          );
        })}
      </div>

      {/* 2. Primary Week KPI & Weekly Food Envelope Card */}
      <div
        key={`wk-kpi-${selectedWeekNum}`}
        className="nav-anim-tab-panel bg-gradient-to-br from-[#0B1F2E] via-[#0D3138] to-[#0A2E2A] text-white rounded-3xl p-5 sm:p-6 border border-teal-500/25 shadow-lg space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <span className="text-xs font-bold text-emerald-300 block">
              {isAr
                ? `رصيد ظرف التغذية — الأسبوع ${selectedWeekNum}`
                : `Reste enveloppe alimentaire — S${selectedWeekNum}`}
            </span>
            <div className="flex items-baseline gap-2.5 flex-wrap">
              <span
                className={`text-3xl sm:text-4xl font-black font-mono tabular-nums ${
                  weekFoodRemaining >= 0 ? 'text-white' : 'text-rose-300'
                }`}
              >
                {formatMAD(weekFoodRemaining, lang)}
              </span>
              <span className="text-xs sm:text-sm text-slate-300 font-mono tabular-nums">
                / {formatMAD(weekFoodAllocated, lang)}
              </span>
            </div>
            <p className="text-xs text-slate-300 font-mono tabular-nums">
              {isAr
                ? `صرف التغذية: ${formatMAD(weekFoodSpent, lang)} · إجمالي مصاريف الأسبوع: ${formatMAD(
                    weekAllSpent,
                    lang
                  )} · وتيرة آمنة: ${formatMAD(safeFoodDailyPace, lang)}/ي`
                : `Alim. : ${formatMAD(weekFoodSpent, lang)} · Total sem. : ${formatMAD(
                    weekAllSpent,
                    lang
                  )} · Rythme sûr : ${formatMAD(safeFoodDailyPace, lang)}/j`}
            </p>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-xl bg-white/10 border border-white/15 text-xs font-mono tabular-nums">
              <span className="text-emerald-200 font-sans font-bold">
                {isAr ? 'الرصيد المتاح الإجمالي:' : 'Solde global disponible :'}
              </span>
              <strong className={monthSoldeRestant >= 0 ? 'text-white' : 'text-rose-300'}>
                {formatMAD(monthSoldeRestant, lang)}
              </strong>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                playTapSound();
                onOpenAddExpense();
              }}
              className="tactile-touch min-h-[44px] px-4 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs sm:text-sm flex items-center gap-2 shadow-lg shadow-emerald-950/40 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4 stroke-[2.8]" />
              <span>{isAr ? 'مصروف للأسبوع' : 'Ajouter dépense'}</span>
            </button>

            {onAdvanceWeeklyFoodBudget &&
              nextWeekNum !== null &&
              nextWeekAlloc >= 100 &&
              weekFoodRemaining < weekFoodAllocated * 0.35 && (
                <button
                  type="button"
                  onClick={() => {
                    playTapSound();
                    const advanceAmt = Math.min(100, Math.round(nextWeekAlloc * 0.25));
                    onAdvanceWeeklyFoodBudget(nextWeekNum, selectedWeekNum, advanceAmt);
                  }}
                  className="tactile-touch min-h-[44px] px-3.5 py-2.5 rounded-2xl bg-white/12 hover:bg-white/20 border border-white/15 text-amber-200 font-bold text-xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <FastForward className="w-3.5 h-3.5" />
                  <span>
                    {isAr
                      ? `تقديم من الأسبوع ${nextWeekNum}`
                      : `Avancer de S${nextWeekNum}`}
                  </span>
                </button>
              )}
          </div>
        </div>

        {/* Dynamic 3-State Progress Bar */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-300">
            <span>
              {isAr
                ? `نسبة استهلاك ظرف الأسبوع (${weekFoodProgress.displayPct}%)`
                : `Utilisation semaine (${weekFoodProgress.displayPct}%)`}
            </span>
            <span>
              {weekAllExpenses.length} {isAr ? 'عملية هذا الأسبوع' : 'opération(s)'}
            </span>
          </div>
          <div
            role="progressbar"
            aria-valuenow={Math.min(100, weekFoodProgress.displayPct)}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={isAr ? 'مؤشر ظرف الأسبوع' : 'Jauge semaine'}
            className="w-full h-2.5 rounded-full bg-white/15 overflow-hidden"
          >
            <div
              className={`h-full rounded-full transition-all duration-500 ${weekFoodProgress.barBgClass}`}
              style={{ width: `${weekFoodProgress.fillWidthPct}%` }}
            />
          </div>
        </div>

        {/* Monthly Account Balances Only (Cash / CIH / Attijari) */}
        <div className="pt-1 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-emerald-200/90 font-bold">
            <div className="flex flex-wrap items-center gap-2">
              <span>
                {isAr
                  ? `أرصدة حسابات الشهر (${monthLabel})`
                  : `Soldes du mois (${monthLabel})`}
              </span>
              <span className="font-mono tabular-nums text-white/95">
                · {isAr ? 'المتبقي:' : 'Reste :'} {formatMAD(monthSoldeRestant, lang)}
              </span>
            </div>
            {onOpenAccountsModal && (
              <button
                type="button"
                onClick={() => {
                  playTapSound();
                  onOpenAccountsModal();
                }}
                className="text-white/80 hover:text-white underline cursor-pointer"
              >
                {isAr ? 'التفاصيل' : 'Détails'}
              </button>
            )}
          </div>
          <div className="grid grid-cols-3 gap-2">
            {PAYMENT_ACCOUNT_ORDER.map((accKey) => {
              const meta = PAYMENT_ACCOUNT_META[accKey];
              const bal = monthSoldeBreakdown[accKey] || 0;
              return (
                <button
                  key={accKey}
                  type="button"
                  onClick={() => {
                    if (onOpenAccountsModal) {
                      playTapSound();
                      onOpenAccountsModal();
                    }
                  }}
                  className="tactile-touch text-start rounded-2xl bg-white/10 hover:bg-white/15 border border-white/12 px-3 py-2 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-1.5 text-[10.5px] font-bold text-slate-200 truncate">
                    <span className={`w-2 h-2 rounded-full shrink-0 ${meta.dotClass}`} />
                    <span className="truncate">{isAr ? meta.shortAr : meta.shortFr}</span>
                  </div>
                  <strong
                    className={`block text-xs sm:text-sm font-black font-mono tabular-nums mt-0.5 truncate ${
                      bal < 0 ? 'text-rose-300' : 'text-white'
                    }`}
                  >
                    {formatMAD(bal, lang)}
                  </strong>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 2B. Week's Bespoke Expressive Illustration & Interactive Avatar */}
      <HorizonExpressiveAvatar
        horizon="week"
        lang={lang}
        compact={compact}
        weekNumber={selectedWeekNum}
        weekFoodAllocated={weekFoodAllocated}
        weekFoodSpent={weekFoodSpent}
        weekAllSpent={weekAllSpent}
        onOpenSpotlight={onOpenAvatarSpotlight}
        onPrimaryAction={() => onNavigateToTab('weekly-food')}
        primaryActionLabel={isAr ? 'تفاصيل التغذية' : 'Détails alim.'}
      />

      {/* 3. Smart Weekly Depletion Alerts & Rebalance Actions */}
      <PredictiveDepletionAlerts
        currentBudget={currentBudget}
        lang={lang}
        compact={compact}
        onTransferBetweenEnvelopes={onTransferBetweenEnvelopes}
        onAdvanceWeeklyFoodBudget={onAdvanceWeeklyFoodBudget}
        onOpenTransferModal={onOpenTransferForTarget}
        onOpenPaydayDistribution={onOpenPaydayDistribution}
        onNavigateToEnvelopes={() => onNavigateToTab('envelopes')}
      />

      {/* 4. Asymmetric Week Grid: Selected Week Expenses (7 cols) & Quick Food Entry + Food Avatar (5 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Selected Week Expenses List */}
        <div
          key={`wk-exp-${selectedWeekNum}`}
          className="nav-anim-tab-panel lg:col-span-7 bg-white dark:bg-[#111827] rounded-3xl p-4 sm:p-5 border border-slate-200 dark:border-slate-800 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800/60 flex items-center justify-center shrink-0">
                <Receipt className="w-4 h-4 text-sky-600 dark:text-sky-400" />
              </span>
              <div>
                <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                  {isAr
                    ? `مصاريف الأسبوع ${selectedWeekNum}`
                    : `Dépenses de la semaine ${selectedWeekNum}`}
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  {selectedWeekInfo.label} · {displayedExpenses.length}{' '}
                  {isAr ? 'عملية' : 'opération(s)'}
                </p>
              </div>
            </div>

            <span className="text-sm sm:text-base font-black font-mono tabular-nums text-slate-900 dark:text-white">
              {formatMAD(
                displayedExpenses.reduce((s, e) => s + (Number(e.amount) || 0), 0),
                lang
              )}
            </span>
          </div>

          {/* Segment filter & Search */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {(
                [
                  { id: 'all', label: isAr ? 'الكل' : 'Tout' },
                  { id: 'food', label: isAr ? 'التغذية' : 'Alimentation' },
                  { id: 'other', label: isAr ? 'مصاريف أخرى' : 'Autres' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    playTapSound();
                    setFilterMode(tab.id);
                  }}
                  className={`min-h-[34px] px-3 py-1 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    filterMode === tab.id
                      ? 'bg-[#0F766E] text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {weekAllExpenses.length > 3 && (
              <div className="relative flex-1 min-w-[160px] max-w-xs">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute top-2.5 start-3 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={isAr ? 'بحث في الأسبوع...' : 'Rechercher...'}
                  className="w-full h-9 ps-9 pe-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>
            )}
          </div>

          {displayedExpenses.length === 0 ? (
            <div className="py-8 text-center space-y-3">
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                {isAr
                  ? `لا توجد مصاريف مسجلة في الأسبوع ${selectedWeekNum} حسب التصفية المختارة.`
                  : `Aucune dépense enregistrée pour la semaine ${selectedWeekNum}.`}
              </p>
              <button
                type="button"
                onClick={onOpenAddExpense}
                className="tactile-touch inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 text-xs font-extrabold text-teal-800 dark:text-emerald-300 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{isAr ? 'تسجيل مصروف جديد' : 'Nouvelle dépense'}</span>
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {displayedExpenses.map((expense) => {
                const item = expense.itemId
                  ? currentBudget.items.find((i) => i.id === expense.itemId)
                  : undefined;
                const natureMeta = getExpenseNatureMeta(
                  resolveExpenseNature(expense, currentBudget.items),
                  categoriesMeta,
                  lang,
                  expense.customNatureLabel
                );

                return (
                  <div
                    key={expense.id}
                    className="py-3 flex items-center justify-between gap-2.5"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-9 h-9 rounded-xl bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800/60 flex items-center justify-center text-sm shrink-0">
                        {natureMeta.emoji}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                          {expense.description}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-0.5 truncate">
                          {expense.date}
                          {expense.time ? ` · ${expense.time}` : ''} ·{' '}
                          <span className={`font-sans font-semibold ${natureMeta.textClass}`}>
                            {natureMeta.shortLabel}
                          </span>
                          <span className="font-sans">
                            {' '}
                            · {item ? item.name : isAr ? 'صرف حر' : 'Direct'} ·{' '}
                            {getPaymentSourceLabel(expense.paymentSource, lang, true)}
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <span className="text-sm font-extrabold font-mono tabular-nums text-slate-900 dark:text-white me-1">
                        {formatMAD(expense.amount, lang)}
                      </span>
                      {onEditExpense && (
                        <button
                          type="button"
                          onClick={() => {
                            playTapSound();
                            onEditExpense(expense);
                          }}
                          title={isAr ? 'تعديل' : 'Modifier'}
                          aria-label={isAr ? 'تعديل' : 'Modifier'}
                          className="tactile-touch w-10 h-10 rounded-xl border border-transparent hover:border-teal-500/40 flex items-center justify-center text-slate-400 hover:text-teal-700 dark:hover:text-emerald-400 transition-colors cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onDeleteExpense(expense.id)}
                        title={t.deleteItem}
                        aria-label={t.deleteItem}
                        className="tactile-touch w-10 h-10 rounded-xl border border-transparent hover:border-rose-300 dark:hover:border-rose-800 flex items-center justify-center text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Column: Quick Week Food Logger + Food & Household Avatar */}
        <div className="lg:col-span-5 space-y-4">
          <form
            onSubmit={handleQuickFoodSubmit}
            className="bg-white dark:bg-[#111827] rounded-3xl p-4 sm:p-5 border border-slate-200 dark:border-slate-800 space-y-3"
          >
            <div className="flex items-center gap-2">
              <span className="w-7 h-7 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <ShoppingBasket className="w-3.5 h-3.5" />
              </span>
              <h3 className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white">
                {isAr
                  ? `تسجيل سريع في تغذية الأسبوع ${selectedWeekNum}`
                  : `Ajout rapide alim. S${selectedWeekNum}`}
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                inputMode="decimal"
                value={quickFoodAmount}
                onChange={(e) => setQuickFoodAmount(e.target.value)}
                placeholder={isAr ? 'المبلغ (مثال: 85)' : 'Montant (ex: 85)'}
                className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-bold font-mono tabular-nums text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
              <input
                type="text"
                value={quickFoodDesc}
                onChange={(e) => setQuickFoodDesc(e.target.value)}
                placeholder={isAr ? 'سويقة، خضار، بقال...' : 'Courses, épicerie...'}
                className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                {PAYMENT_ACCOUNT_ORDER.map((src) => {
                  const meta = PAYMENT_ACCOUNT_META[src];
                  const active = quickFoodSource === src;
                  return (
                    <button
                      key={src}
                      type="button"
                      onClick={() => setQuickFoodSource(src)}
                      className={`min-h-[34px] px-2.5 py-1 rounded-xl text-[11px] font-bold border transition-colors cursor-pointer flex items-center gap-1 ${
                        active
                          ? 'bg-[#0F766E] text-white border-[#0F766E]'
                          : 'bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`} />
                      <span>
                        {src === 'especes'
                          ? isAr
                            ? 'نقدي'
                            : 'Cash'
                          : src === 'cih'
                          ? 'CIH'
                          : 'Attijari'}
                      </span>
                    </button>
                  );
                })}
              </div>

              <button
                type="submit"
                className="tactile-touch min-h-[38px] px-4 py-1.5 rounded-xl bg-[#0F766E] hover:bg-[#0D625B] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isAr ? 'حفظ' : 'Enregistrer'}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
