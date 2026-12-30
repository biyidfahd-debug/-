import React, { useState, useEffect } from 'react';
import {
  Calendar,
  Plus,
  Trash2,
  Pencil,
  Wallet,
  Receipt,
  CalendarRange,
  ChevronDown,
  Bell,
  Layers,
  Scale,
  Compass,
  Sparkles,
  DollarSign,
  ArrowUpRight,
  Zap,
  Hourglass,
  BarChart3,
  Landmark,
  ArrowRightLeft,
  ShoppingBasket,
  Volume2,
  Square,
  Activity,
  Target,
  ArrowDownUp,
  PiggyBank,
  ArrowDownLeft,
} from 'lucide-react';
import {
  MonthBudget,
  CategoryMeta,
  DailyExpense,
  QuickExpenseShortcut,
  PaymentAccountSource,
  ExpenseNatureCategory,
} from '../types/budget';
import {
  SmartToolId,
  STORAGE_KEYS_NEW,
  ShoppingListItem,
  DEFAULT_SHOPPING_LIST,
  SHOPPING_UPDATED_EVENT,
  BACKUP_RESTORED_EVENT,
  loadStored,
} from '../types/newFeatures';
import { Language, TRANSLATIONS } from '../i18n/translations';
import {
  formatMAD,
  getActiveFinancialWeek,
  getFinancialCountdown,
  resolveExpenseWeekNumber,
  getMonthLabel,
  formatToDateStr,
  parseDateStrLocal,
  getSoldeBreakdown,
  getPaymentSourceLabel,
  PAYMENT_ACCOUNT_ORDER,
  getEnvelopeSpendingProgress,
  PAYMENT_ACCOUNT_META,
  splitTotalEvenlyInto4,
  computeWhiteDaysAndStreak,
  isFoodExpense,
  resolveExpenseNature,
  getExpenseNatureMeta,
  calculateOpenClassificationTotals,
  suggestEnvelopeForExpense,
  getBudgetExtraIncome,
  getBudgetTotalResources,
  getBudgetRemainingBalance,
} from '../utils/budgetUtils';
import {
  playTapSound,
  playCoinChime,
  speakText,
  stopSpeaking,
  buildSmartFinancialBriefing,
} from '../services/audioService';
import { FoodHouseholdAvatar } from './FoodHouseholdAvatar';
import { HorizonExpressiveAvatar } from './HorizonExpressiveAvatar';
import { FinancialThemeState } from '../utils/financialTheme';
import { ManualDailyTasksCard } from './ManualDailyTasksCard';
import { PredictiveDepletionAlerts } from './PredictiveDepletionAlerts';
import { WorkspaceSection } from './WorkspaceDetailsModal';
import { SpotlightPersona } from './ExpressiveAvatarSpotlightModal';
import { ExpenseLocation } from '../types/budget';
import { WeatherDateLocationBadge } from './WeatherDateLocationBadge';

interface HomeDashboardViewProps {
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
  onToggleItemPaid?: (itemId: string) => void;
  onNavigateToTab: (tabId: string) => void;
  onOpenAddExpense?: () => void;
  onOpenLiteMode?: () => void;
  onOpenSyncModal?: () => void;
  onOpenAdvisor?: () => void;
  onOpenPaydayDistribution?: () => void;
  onOpenNotifications?: () => void;
  onSaveData?: () => void;
  onOpenTransferSurplus?: () => void;
  onOpenScheduledExpenses?: () => void;
  onOpenAutoFixedExpenses?: () => void;
  onOpenReconciliation?: () => void;
  onOpenForecast?: () => void;
  onOpenEmergencyMode?: () => void;
  onOpenEditWeeks?: () => void;
  shortcuts?: QuickExpenseShortcut[];
  onOpenShortcutsManager?: () => void;
  onOpenMonthManager?: () => void;
  onOpenPacingAdvice?: () => void;
  onOpenPptReport?: () => void;
  alertsCount?: number;
  onOpenSmartTools?: (toolId?: SmartToolId) => void;
  onOpenAccountsModal?: () => void;
  onReplayLaunchAnimation?: () => void;
  onOpenAutoRules?: () => void;
  onOpenExportImport?: () => void;
  onOpenSavingsSimulator?: () => void;
  onOpenMenu?: () => void;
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
  onOpenWorkspaceDetails?: (section?: WorkspaceSection) => void;
  onOpenBankWithdrawal?: () => void;
  onOpenFundingTransfer?: () => void;
  onOpenAvatarSpotlight?: (persona: SpotlightPersona) => void;
  onTaskCompletedBurst?: (taskTitle: string) => void;
  onOpenShareApp?: () => void;
  financialTheme?: FinancialThemeState;
  liveTodayStr?: string;
  lang: Language;
}

export const HomeDashboardView: React.FC<HomeDashboardViewProps> = ({
  currentBudget,
  categoriesMeta,
  onAddExpense,
  onDeleteExpense,
  onEditExpense,
  onNavigateToTab,
  onOpenAddExpense,
  onOpenAdvisor,
  onOpenPaydayDistribution,
  onOpenNotifications,
  onOpenReconciliation,
  onOpenForecast,
  shortcuts = [],
  onOpenShortcutsManager,
  onOpenMonthManager,
  alertsCount = 0,
  onOpenSmartTools,
  onOpenAccountsModal,
  onOpenAutoRules,
  onOpenExportImport,
  onOpenSavingsSimulator,
  onTransferBetweenEnvelopes,
  onAdvanceWeeklyFoodBudget,
  onOpenTransferForTarget,
  onOpenWorkspaceDetails,
  onOpenBankWithdrawal,
  onOpenFundingTransfer,
  onOpenAvatarSpotlight,
  onTaskCompletedBurst,
  liveTodayStr,
  lang,
}) => {
  const t = TRANSLATIONS[lang];

  const [todayDate, setTodayDate] = useState<string>(() => liveTodayStr || formatToDateStr(new Date()));
  const [isAudioBriefingPlaying, setIsAudioBriefingPlaying] = useState<boolean>(false);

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
      stopSpeaking();
    };
  }, []);

  const parsedToday = parseDateStrLocal(todayDate);
  const nowObj = isNaN(parsedToday.getTime()) ? new Date() : parsedToday;

  // Core Financial KPIs
  const totalSpentMonth = currentBudget.expenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
  const extraIncome = getBudgetExtraIncome(currentBudget);
  const totalResources = getBudgetTotalResources(currentBudget);
  const soldeRestant = getBudgetRemainingBalance(currentBudget);
  const isSoldePositive = soldeRestant >= 0;
  const soldePercentage =
    totalResources > 0
      ? Math.max(0, Math.min(100, (soldeRestant / totalResources) * 100))
      : 0;
  const spentPercentage =
    totalResources > 0
      ? Math.min(999, Math.max(0, (totalSpentMonth / totalResources) * 100))
      : totalSpentMonth > 0
      ? 100
      : 0;
  const spentPctRounded = Math.round(spentPercentage);
  const remainingPctRounded =
    totalResources > 0
      ? isSoldePositive
        ? Math.max(0, Math.min(100, 100 - spentPctRounded))
        : 0
      : 0;
  const monthRawPct = spentPctRounded;

  // Balance Ring Math
  const heroRingRadius = 46;
  const heroRingCircumference = 2 * Math.PI * heroRingRadius;
  const heroRingOffset = heroRingCircumference * (1 - soldePercentage / 100);

  // Envelopes Progress
  const totalEnvelopesCount = currentBudget.items.length;
  const paidEnvelopesCount = currentBudget.items.filter((i) => i.isPaid).length;
  const unpaidFixedItems = currentBudget.items.filter(
    (i) =>
      !i.isPaid &&
      !i.isWeeklyFood &&
      (i.expenseType === 'fixed' || i.autoRecordOnDue || i.category === 'essentials' || i.category === 'debts_savings')
  );

  // Current Week, Financial Countdowns & Food Budget Calculations
  const { activeWeek } = getActiveFinancialWeek(currentBudget, lang, nowObj);
  const currentWeekNumber = activeWeek.weekNumber;
  const countdown = getFinancialCountdown(currentBudget, lang, nowObj);

  // Account Balances (Espèces / CIH / Attijari) & Quick Burn Pace
  const soldeBreakdown = getSoldeBreakdown(currentBudget, soldeRestant);
  const totalAccountsPositive = PAYMENT_ACCOUNT_ORDER.reduce(
    (s, acc) => s + Math.max(0, soldeBreakdown[acc] || 0),
    0
  );
  const elapsedDaysInMonth = countdown.isPastMonth
    ? Math.max(1, countdown.totalDaysInMonth)
    : countdown.isFutureMonth
    ? 1
    : Math.max(1, countdown.totalDaysInMonth - countdown.daysRemainingInMonth);
  const dailyBurnPace = totalSpentMonth / elapsedDaysInMonth;
  const remainingDaysInclusive = countdown.isPastMonth
    ? 1
    : Math.max(1, countdown.daysRemainingInMonth + 1);
  const safeDailyAllowance = soldeRestant / remainingDaysInclusive;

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
  const weekAllocated = weeklyAllocation[currentWeekNumber - 1] ?? fallbackWeekSplit[currentWeekNumber - 1] ?? Math.round(totalFoodBudget / 4);
  const weekFoodExpenses = currentBudget.expenses.filter((e) => {
    const wk = e.weekNumber || resolveExpenseWeekNumber(e.date, currentBudget);
    if (wk !== currentWeekNumber) return false;
    return isFoodExpense(e, foodItem, currentBudget.items);
  });
  const weekSpent = weekFoodExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
  const weekRemaining = weekAllocated - weekSpent;
  const weekRatio =
    weekAllocated > 0
      ? Math.min(999, Math.max(0, (weekSpent / weekAllocated) * 100))
      : weekSpent > 0
      ? 100
      : 0;
  const isWeekOver = weekRemaining < 0;

  // Today's Expenses
  const todayExpenses = currentBudget.expenses.filter((e) => e.date === todayDate);
  const totalSpentToday = todayExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);

  // White Days (No-Spend Streak)
  const whiteDaysStats = computeWhiteDaysAndStreak(currentBudget);

  // Smart Home Indicators (Fixed vs Variable, Target Savings, Daily Cap, Top Burn Envelope)
  const targetSavingsRate = loadStored<number>(STORAGE_KEYS_NEW.targetSavingsRate, 20);
  const customDailyCap = loadStored<number>(STORAGE_KEYS_NEW.dailySoftCap, 0);
  const effectiveDailyCap = customDailyCap > 0 ? customDailyCap : Math.max(0, safeDailyAllowance);
  let fixedMonthSpent = 0;
  let variableMonthSpent = 0;
  currentBudget.expenses.forEach((exp) => {
    const amt = Number(exp.amount) || 0;
    const linked = currentBudget.items.find((it) => it.id === exp.itemId);
    if (linked?.expenseType === 'fixed') fixedMonthSpent += amt;
    else variableMonthSpent += amt;
  });
  const fixedSharePct = totalSpentMonth > 0 ? Math.round((fixedMonthSpent / totalSpentMonth) * 100) : 0;
  const projectedMonthSpend = countdown.isPastMonth ? totalSpentMonth : dailyBurnPace * countdown.totalDaysInMonth;
  const projectedSavingsPct =
    totalResources > 0
      ? Math.max(0, Math.round(((totalResources - projectedMonthSpend) / totalResources) * 100))
      : 0;
  const topConsumedEnvelope = currentBudget.items
    .filter((i) => i.allocatedAmount > 0)
    .map((item) => {
      const spent = currentBudget.expenses
        .filter((e) => e.itemId === item.id)
        .reduce((s, e) => s + (Number(e.amount) || 0), 0);
      const progress = getEnvelopeSpendingProgress(spent, item.allocatedAmount, lang);
      return { item, spent, ratio: progress.displayPct, progress };
    })
    .sort((a, b) => b.progress.rawPct - a.progress.rawPct)[0];

  const handleToggleAudioBriefing = () => {
    if (isAudioBriefingPlaying) {
      stopSpeaking();
      setIsAudioBriefingPlaying(false);
      return;
    }
    playCoinChime(true);
    const script = buildSmartFinancialBriefing(currentBudget, lang, targetSavingsRate);
    setIsAudioBriefingPlaying(true);
    speakText(script, lang, () => setIsAudioBriefingPlaying(false), true);
  };

  const openSummary = calculateOpenClassificationTotals(currentBudget, categoriesMeta, lang);
  const [pendingShoppingCount, setPendingShoppingCount] = useState<number>(() => {
    const raw = loadStored<ShoppingListItem[]>(STORAGE_KEYS_NEW.shopping, DEFAULT_SHOPPING_LIST);
    return Array.isArray(raw) ? raw.filter((s) => !s.checked).length : 0;
  });

  useEffect(() => {
    const syncShopping = () => {
      const list = loadStored<ShoppingListItem[]>(STORAGE_KEYS_NEW.shopping, DEFAULT_SHOPPING_LIST);
      setPendingShoppingCount(Array.isArray(list) ? list.filter((s) => !s.checked).length : 0);
    };
    window.addEventListener(SHOPPING_UPDATED_EVENT, syncShopping);
    window.addEventListener(BACKUP_RESTORED_EVENT, syncShopping);
    window.addEventListener('storage', syncShopping);
    return () => {
      window.removeEventListener(SHOPPING_UPDATED_EVENT, syncShopping);
      window.removeEventListener(BACKUP_RESTORED_EVENT, syncShopping);
      window.removeEventListener('storage', syncShopping);
    };
  }, []);

  const visibleShortcuts = shortcuts.slice(0, 4);

  const handleQuickShortcutClick = (shortcut: QuickExpenseShortcut) => {
    const matchedItem =
      (shortcut.itemId ? currentBudget.items.find((i) => i.id === shortcut.itemId) : undefined) ||
      suggestEnvelopeForExpense(
        shortcut.label,
        shortcut.expenseNature || 'essentials',
        currentBudget.items
      );
    const nowTime = new Date().toTimeString().slice(0, 5);
    onAddExpense(
      matchedItem ? matchedItem.id : '',
      shortcut.amount,
      shortcut.label,
      todayDate,
      currentWeekNumber,
      nowTime,
      undefined,
      undefined,
      'especes',
      shortcut.expenseNature
    );
  };

  return (
    <div className="max-w-full space-y-5 pb-6 animate-in fade-in duration-200 relative z-10">
      {/* 1. Dashboard Command Header Strip (Logical left context · right high-value tools) */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-slate-200 dark:border-slate-800 text-xs sm:text-sm">
        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={onOpenMonthManager}
            className="inline-flex items-center gap-2 min-h-[40px] px-3 py-1.5 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 font-extrabold text-slate-900 dark:text-white hover:border-teal-600 dark:hover:border-teal-500 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
          >
            <span className="w-6 h-6 rounded-lg bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 flex items-center justify-center shrink-0">
              <Calendar className="w-3.5 h-3.5 text-teal-700 dark:text-emerald-400" />
            </span>
            <span>{getMonthLabel(currentBudget.year, currentBudget.month, lang)}</span>
            {onOpenMonthManager && <ChevronDown className="w-3.5 h-3.5 text-teal-700 dark:text-emerald-400" />}
          </button>

          <button
            type="button"
            onClick={() => onNavigateToTab('annual')}
            title={lang === 'ar' ? 'الأيام البيضاء (0 د.م صرف) وسلسلة الانضباط' : 'Jours sans dépense & série'}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-2.5 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-[11px] font-bold hover:border-emerald-500 transition-colors cursor-pointer"
          >
            <span>🌿</span>
            <span className="font-mono tabular-nums">
              {lang === 'ar'
                ? `${whiteDaysStats.whiteDaysCount} يوم أبيض · سلسلة ${whiteDaysStats.currentStreak}`
                : `${whiteDaysStats.whiteDaysCount}j blancs · série ${whiteDaysStats.currentStreak}`}
            </span>
          </button>

          <WeatherDateLocationBadge
            lang={lang}
            todayDate={todayDate}
            showDate
            showClock
            showConditionLabel
            variant="card"
          />
        </div>

        {/* Ordered Command Actions by Importance & Daily Usage */}
        <div className="flex items-center gap-2 flex-wrap">
          {onOpenNotifications && (
            <button
              type="button"
              onClick={onOpenNotifications}
              aria-label={lang === 'ar' ? 'التنبيهات' : 'Alertes'}
              className={`inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-bold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 ${
                alertsCount > 0
                  ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300'
                  : 'bg-white dark:bg-[#111827] border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-teal-500'
              }`}
            >
              <Bell className="w-3.5 h-3.5" />
              <span>
                {alertsCount > 0
                  ? lang === 'ar'
                    ? `${alertsCount} تنبيه`
                    : `${alertsCount} alerte(s)`
                  : lang === 'ar'
                  ? 'التنبيهات'
                  : 'Alertes'}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={handleToggleAudioBriefing}
            className={`inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-bold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 ${
              isAudioBriefingPlaying
                ? 'bg-rose-600 border-rose-500 text-white'
                : 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50'
            }`}
          >
            {isAudioBriefingPlaying ? (
              <Square className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <Volume2 className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>
              {isAudioBriefingPlaying
                ? lang === 'ar' ? 'إيقاف الموجز' : 'Stop vocal'
                : lang === 'ar' ? 'الموجز الصوتي الذكي' : 'Briefing vocal'}
            </span>
          </button>

          {onOpenSavingsSimulator && (
            <button
              type="button"
              onClick={() => {
                playTapSound();
                onOpenSavingsSimulator();
              }}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 text-teal-800 dark:text-emerald-300 text-xs font-bold hover:bg-teal-100 dark:hover:bg-teal-900/60 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
            >
              <PiggyBank className="w-3.5 h-3.5 text-teal-700 dark:text-emerald-400 shrink-0" />
              <span>{lang === 'ar' ? 'محاكي المدخرات' : 'Simulateur épargne'}</span>
            </button>
          )}

          {onOpenAutoRules && (
            <button
              type="button"
              onClick={() => {
                playTapSound();
                onOpenAutoRules();
              }}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold hover:border-teal-500 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
            >
              <Sparkles className="w-3.5 h-3.5 text-teal-600 dark:text-emerald-400 shrink-0" />
              <span>{lang === 'ar' ? 'قواعد ذكية' : 'Règles auto'}</span>
            </button>
          )}

          {onOpenExportImport && (
            <button
              type="button"
              onClick={() => {
                playTapSound();
                onOpenExportImport();
              }}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-xl bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800 text-sky-800 dark:text-sky-300 text-xs font-bold hover:bg-sky-100 dark:hover:bg-sky-900/60 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
            >
              <ArrowDownUp className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
              <span>{lang === 'ar' ? 'استيراد / تصدير' : 'Import / Export'}</span>
            </button>
          )}
        </div>
      </div>

      {/* 2. Primary Hero Balance Cockpit & Quick Monthly Actions (8 cols) + Expressive Avatar (4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-8 bg-gradient-to-br from-[#0B1F2E] via-[#0D3138] to-[#0A2E2A] text-white rounded-3xl p-6 sm:p-7 shadow-lg border border-teal-500/25 flex flex-col justify-between gap-5 relative overflow-hidden">
          {/* Subtle Architectural Vault Rings */}
          <div
            className="pointer-events-none absolute -top-24 -left-24 w-72 h-72 rounded-full border border-emerald-400/15"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute -bottom-24 -right-16 w-64 h-64 rounded-full bg-teal-500/15 blur-3xl"
            aria-hidden="true"
          />

          <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
            <div className="space-y-2.5">
              <div className="inline-flex items-center gap-2 text-xs text-emerald-300 font-bold">
                <span className="w-7 h-7 rounded-full border border-emerald-400/35 bg-emerald-500/20 flex items-center justify-center">
                  <DollarSign className="w-3.5 h-3.5 text-emerald-300" />
                </span>
                <span>
                  {lang === 'ar' ? 'ملخص الدورة الشهرية والأجرة' : 'Synthèse du cycle mensuel'}
                </span>
              </div>

              <div className="flex items-baseline gap-2.5">
                <span
                  className={`text-4xl sm:text-5xl font-black tracking-tight font-mono tabular-nums ${
                    isSoldePositive ? 'text-white' : 'text-rose-400'
                  }`}
                >
                  {soldeRestant.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
                <span className="text-lg font-bold text-emerald-400">{t.currency}</span>
              </div>

              <p className="text-xs text-slate-300 font-mono tabular-nums">
                {lang === 'ar'
                  ? `الأجرة الشهرية: ${formatMAD(currentBudget.salary, lang)}${
                      extraIncome > 0 ? ` + ${formatMAD(extraIncome, lang)} تحويلات` : ''
                    } · المصروف: ${formatMAD(totalSpentMonth, lang)}`
                  : `Salaire : ${formatMAD(currentBudget.salary, lang)}${
                      extraIncome > 0 ? ` + ${formatMAD(extraIncome, lang)} hors sal.` : ''
                    } · Dépensé : ${formatMAD(totalSpentMonth, lang)}`}
              </p>
            </div>

            {/* Functional Circular Balance Gauge */}
            <div className="relative w-28 h-28 flex items-center justify-center shrink-0 self-start sm:self-center">
              <svg viewBox="0 0 112 112" className="w-full h-full -rotate-90" aria-hidden="true">
                <circle
                  cx="56"
                  cy="56"
                  r={heroRingRadius}
                  fill="none"
                  stroke="rgba(255, 255, 255, 0.14)"
                  strokeWidth="7"
                />
                <circle
                  cx="56"
                  cy="56"
                  r={heroRingRadius}
                  fill="none"
                  stroke={
                    soldePercentage > 30 ? '#10B981' : soldePercentage > 15 ? '#F59E0B' : '#F43F5E'
                  }
                  strokeWidth="7"
                  strokeLinecap="round"
                  strokeDasharray={heroRingCircumference}
                  strokeDashoffset={heroRingOffset}
                  className="transition-all duration-700"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span
                  className={`text-lg font-black font-mono tabular-nums ${
                    soldePercentage > 30
                      ? 'text-emerald-300'
                      : soldePercentage > 15
                      ? 'text-amber-300'
                      : 'text-rose-400'
                  }`}
                >
                  {remainingPctRounded}%
                </span>
                <span className="text-[10px] text-slate-300">
                  {lang === 'ar' ? 'متبقي' : 'reste'}
                </span>
              </div>
            </div>
          </div>

          {/* Financial Month & Current Week Countdown Strip */}
          <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="rounded-2xl bg-white/8 border border-white/12 px-3.5 py-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-8 h-8 rounded-xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center shrink-0">
                  <Hourglass className="w-4 h-4 text-emerald-300" />
                </span>
                <div className="min-w-0">
                  <p className="text-[11px] text-slate-300 font-bold truncate">
                    {lang === 'ar' ? 'باقي لخروج الشهر المالي' : 'Fin du mois financier'}
                  </p>
                  <p className="text-[10px] text-slate-400 font-mono tabular-nums truncate">
                    {lang === 'ar' ? `إلى ${countdown.cycleEndDateStr}` : `Jusqu’au ${countdown.cycleEndDateStr}`}
                  </p>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-xl bg-emerald-500/20 border border-emerald-400/30 text-emerald-200 text-xs font-black font-mono tabular-nums shrink-0">
                {countdown.monthCountdownLabel}
              </span>
            </div>

            <div className="rounded-2xl bg-white/8 border border-white/12 px-3.5 py-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-8 h-8 rounded-xl bg-sky-500/20 border border-sky-400/30 flex items-center justify-center shrink-0">
                  <CalendarRange className="w-4 h-4 text-sky-300" />
                </span>
                <div className="min-w-0">
                  <p className="text-[11px] text-slate-300 font-bold truncate">
                    {lang === 'ar'
                      ? `الأسبوع المالي الحالي (${currentWeekNumber})`
                      : `Semaine financière ${currentWeekNumber}`}
                  </p>
                  <p className="text-[10px] text-slate-400 font-mono tabular-nums truncate">
                    {lang === 'ar' ? `ينتهي ${countdown.weekEndDateStr}` : `Fin le ${countdown.weekEndDateStr}`}
                  </p>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-xl bg-sky-500/20 border border-sky-400/30 text-sky-200 text-xs font-black font-mono tabular-nums shrink-0">
                {countdown.weekCountdownLabel}
              </span>
            </div>
          </div>

          {/* Primary CTA + Ordered Quick Action Buttons */}
          <div className="relative z-10 space-y-2.5">
            {onOpenAddExpense && (
              <button
                type="button"
                onClick={onOpenAddExpense}
                className="w-full min-h-[46px] py-3 px-6 bg-emerald-600 hover:bg-emerald-500 active:scale-[0.99] text-white font-extrabold text-sm sm:text-base rounded-2xl shadow-lg shadow-emerald-950/40 flex items-center justify-center gap-2.5 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <span className="w-6 h-6 rounded-full bg-white/20 flex items-center justify-center">
                  <Plus className="w-4 h-4 stroke-[2.8]" />
                </span>
                <span>{lang === 'ar' ? 'أدخل مصروف جديد' : 'Entrer une nouvelle dépense'}</span>
              </button>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              {onOpenPaydayDistribution && (
                <button
                  type="button"
                  onClick={onOpenPaydayDistribution}
                  className="min-h-[40px] px-3 py-2 rounded-xl bg-white/10 hover:bg-white/18 border border-white/10 text-slate-100 font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <DollarSign className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                  <span className="truncate">{lang === 'ar' ? 'توزيع الأجرة' : 'Répartir'}</span>
                </button>
              )}
              {onOpenReconciliation && (
                <button
                  type="button"
                  onClick={onOpenReconciliation}
                  className="min-h-[40px] px-3 py-2 rounded-xl bg-white/10 hover:bg-white/18 border border-white/10 text-slate-100 font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Scale className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                  <span className="truncate">{lang === 'ar' ? 'مطابقة الجيب' : 'Ajuster'}</span>
                </button>
              )}
              {onOpenForecast && (
                <button
                  type="button"
                  onClick={onOpenForecast}
                  className="min-h-[40px] px-3 py-2 rounded-xl bg-white/10 hover:bg-white/18 border border-white/10 text-slate-100 font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Compass className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  <span className="truncate">{lang === 'ar' ? 'توقعات الشهر' : 'Prévisions'}</span>
                </button>
              )}
              {onOpenSavingsSimulator && (
                <button
                  type="button"
                  onClick={onOpenSavingsSimulator}
                  className="min-h-[40px] px-3 py-2 rounded-xl bg-white/10 hover:bg-white/18 border border-white/10 text-slate-100 font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <PiggyBank className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                  <span className="truncate">{lang === 'ar' ? 'محاكي المدخرات' : 'Simulateur'}</span>
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="lg:col-span-4 flex flex-col justify-between gap-4">
          <HorizonExpressiveAvatar
            horizon="month"
            lang={lang}
            salary={totalResources}
            monthRemaining={soldeRestant}
            daysLeftInMonth={countdown.daysRemainingInMonth}
            onOpenSpotlight={onOpenAvatarSpotlight}
            onPrimaryAction={onOpenAdvisor}
            primaryActionLabel={lang === 'ar' ? 'المستشار الذكي' : 'Conseiller'}
          />
        </div>
      </div>

      {/* 3. Executive Top KPI Summary Strip (Primary Decision Metrics) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <button
          type="button"
          onClick={() => {
            playTapSound();
            if (onOpenAccountsModal) onOpenAccountsModal();
            else onOpenMonthManager?.();
          }}
          className="text-start bg-white dark:bg-[#111827] rounded-2xl p-4 border border-slate-200 dark:border-slate-800 hover:border-teal-500/60 transition-colors cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
        >
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
              {lang === 'ar' ? 'الرصيد المتاح حالياً' : 'Solde disponible'}
            </span>
            <span className="w-7 h-7 rounded-lg bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-emerald-400 flex items-center justify-center">
              <Wallet className="w-3.5 h-3.5" />
            </span>
          </div>
          <p
            className={`text-lg sm:text-xl font-black font-mono tabular-nums truncate ${
              isSoldePositive ? 'text-slate-900 dark:text-white' : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {formatMAD(soldeRestant, lang)}
          </p>
          <p className="text-[11px] text-teal-700 dark:text-emerald-400 font-mono font-bold mt-1 inline-flex items-center gap-1">
            <span>
              {remainingPctRounded}% {lang === 'ar' ? 'متبقي' : 'restant'}
            </span>
            <ArrowUpRight className="w-3 h-3" />
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateToTab('daily')}
          className="text-start bg-white dark:bg-[#111827] rounded-2xl p-4 border border-slate-200 dark:border-slate-800 hover:border-rose-400/60 transition-colors cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
        >
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
              {lang === 'ar' ? 'مصاريف الشهر' : 'Dépenses du mois'}
            </span>
            <span className="w-7 h-7 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 flex items-center justify-center">
              <Receipt className="w-3.5 h-3.5" />
            </span>
          </div>
          <p className="text-lg sm:text-xl font-black font-mono tabular-nums text-rose-600 dark:text-rose-400 truncate">
            {formatMAD(totalSpentMonth, lang)}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-1">
            {spentPctRounded}% {extraIncome > 0 ? (lang === 'ar' ? 'من الموارد' : 'des ressources') : (lang === 'ar' ? 'من الراتب' : 'du salaire')}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateToTab('envelopes')}
          className="text-start bg-white dark:bg-[#111827] rounded-2xl p-4 border border-slate-200 dark:border-slate-800 hover:border-sky-500/60 transition-colors cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
        >
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
              {lang === 'ar' ? 'حالة الأظرفة المؤداة' : 'Enveloppes réglées'}
            </span>
            <span className="w-7 h-7 rounded-lg bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-400 flex items-center justify-center">
              <Layers className="w-3.5 h-3.5" />
            </span>
          </div>
          <p className="text-lg sm:text-xl font-black font-mono tabular-nums text-slate-900 dark:text-white">
            {paidEnvelopesCount} / {totalEnvelopesCount}
          </p>
          <p className="text-[11px] text-sky-700 dark:text-sky-400 font-semibold mt-1 inline-flex items-center gap-1">
            <span>
              {unpaidFixedItems.length > 0
                ? lang === 'ar'
                  ? `${unpaidFixedItems.length} بانتظار الأداء`
                  : `${unpaidFixedItems.length} à régler`
                : lang === 'ar'
                ? 'عرض الأظرفة'
                : 'Voir enveloppes'}
            </span>
            <ArrowUpRight className="w-3 h-3" />
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateToTab('weekly-food')}
          className="text-start bg-white dark:bg-[#111827] rounded-2xl p-4 border border-slate-200 dark:border-slate-800 hover:border-emerald-500/60 transition-colors cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
        >
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
              {lang === 'ar'
                ? `رصيد تغذية الأسبوع ${currentWeekNumber}`
                : `Reste alim. S${currentWeekNumber}`}
            </span>
            <span className="w-7 h-7 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 flex items-center justify-center">
              <CalendarRange className="w-3.5 h-3.5" />
            </span>
          </div>
          <p
            className={`text-lg sm:text-xl font-black font-mono tabular-nums truncate ${
              isWeekOver ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-400'
            }`}
          >
            {formatMAD(weekRemaining, lang)}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-1">
            {Math.round(weekRatio)}% {lang === 'ar' ? 'مستهلك' : 'utilisé'}
          </p>
        </button>
      </div>

      {/* 4. Predictive Weekly Depletion Alerts & Actionable Rebalance Suggestions (Early warning priority) */}
      <PredictiveDepletionAlerts
        currentBudget={currentBudget}
        lang={lang}
        onTransferBetweenEnvelopes={onTransferBetweenEnvelopes}
        onAdvanceWeeklyFoodBudget={onAdvanceWeeklyFoodBudget}
        onOpenTransferModal={onOpenTransferForTarget}
        onOpenPaydayDistribution={onOpenPaydayDistribution}
        onNavigateToEnvelopes={() => onNavigateToTab('envelopes')}
      />

      {/* 5. Monthly Accounts Balances Strip (Espèces / CIH / Attijari) & Quick Insight */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-8 bg-white dark:bg-[#111827] rounded-3xl p-4 sm:p-5 border border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-7 h-7 rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 flex items-center justify-center shrink-0">
                <Landmark className="w-3.5 h-3.5 text-teal-700 dark:text-emerald-400" />
              </span>
              <h2 className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white truncate">
                {lang === 'ar'
                  ? `أرصدة حسابات الشهر — ${getMonthLabel(currentBudget.year, currentBudget.month, lang)}`
                  : `Soldes du mois — ${getMonthLabel(currentBudget.year, currentBudget.month, lang)}`}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              {onOpenFundingTransfer && (
                <button
                  type="button"
                  onClick={() => {
                    playTapSound();
                    onOpenFundingTransfer();
                  }}
                  className="tactile-touch min-h-[34px] px-3 py-1 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-xs font-bold inline-flex items-center gap-1.5 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 transition-colors cursor-pointer"
                >
                  <ArrowDownLeft className="w-3.5 h-3.5" />
                  <span>{lang === 'ar' ? 'تغذية خارجية' : '+ Alimenter'}</span>
                </button>
              )}
              {onOpenBankWithdrawal && (
                <button
                  type="button"
                  onClick={() => {
                    playTapSound();
                    onOpenBankWithdrawal();
                  }}
                  className="tactile-touch min-h-[34px] px-3 py-1 rounded-xl bg-sky-50 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800 text-sky-800 dark:text-sky-300 text-xs font-bold inline-flex items-center gap-1.5 hover:bg-sky-100 dark:hover:bg-sky-900/60 transition-colors cursor-pointer"
                >
                  <Landmark className="w-3.5 h-3.5" />
                  <span>{lang === 'ar' ? 'سحب وتتبع البنوك' : 'Retraits & Suivi'}</span>
                </button>
              )}
              {onOpenAccountsModal && (
                <button
                  type="button"
                  onClick={() => {
                    playTapSound();
                    onOpenAccountsModal();
                  }}
                  className="tactile-touch min-h-[34px] px-3 py-1 rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 text-teal-800 dark:text-emerald-300 text-xs font-bold inline-flex items-center gap-1.5 hover:bg-teal-100 dark:hover:bg-teal-900/60 transition-colors cursor-pointer"
                >
                  <ArrowRightLeft className="w-3.5 h-3.5" />
                  <span>{lang === 'ar' ? 'إدارة / تحويل' : 'Gérer / Transférer'}</span>
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {PAYMENT_ACCOUNT_ORDER.map((accKey) => {
              const meta = PAYMENT_ACCOUNT_META[accKey];
              const bal = soldeBreakdown[accKey] || 0;
              const sharePct =
                totalAccountsPositive > 0
                  ? Math.max(0, Math.round((Math.max(0, bal) / totalAccountsPositive) * 100))
                  : 0;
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
                  className={`text-start p-3 rounded-2xl border transition-all ${meta.bgSoftClass} ${meta.borderClass} ${
                    onOpenAccountsModal ? 'hover:shadow-xs cursor-pointer' : 'cursor-default'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-200 truncate">
                      <span className={`w-2 h-2 rounded-full shrink-0 ${meta.dotClass}`} />
                      <span className="truncate">{lang === 'ar' ? meta.shortAr : meta.shortFr}</span>
                    </span>
                    <span className={`text-[10px] font-mono tabular-nums font-bold ${meta.textClass}`}>
                      {sharePct}%
                    </span>
                  </div>
                  <p
                    className={`text-sm sm:text-base font-black font-mono tabular-nums mt-1 truncate ${
                      bal < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white'
                    }`}
                  >
                    {formatMAD(bal, lang)}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Smart Analytics Quick Insight Card */}
        <button
          type="button"
          onClick={() => {
            playTapSound();
            onNavigateToTab('annual');
          }}
          className="lg:col-span-4 text-start bg-gradient-to-br from-white to-teal-50/50 dark:from-[#111827] dark:to-teal-950/25 rounded-3xl p-4 sm:p-5 border border-slate-200 dark:border-slate-800 hover:border-teal-500/70 transition-all flex flex-col justify-between gap-3 cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-8 h-8 rounded-xl bg-teal-700 text-white flex items-center justify-center shrink-0">
                <BarChart3 className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <h3 className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white truncate">
                  {lang === 'ar' ? 'التحليل الذكي للميزانية' : 'Analyse Intelligente'}
                </h3>
                <p className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
                  {lang === 'ar' ? 'وتيرة الصرف والحسابات والأظرفة' : 'Vélocité, comptes & enveloppes'}
                </p>
              </div>
            </div>
            <ArrowUpRight className="w-4 h-4 text-teal-700 dark:text-emerald-400 shrink-0 group-hover:translate-x-0.5 transition-transform" />
          </div>

          <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-slate-200/70 dark:border-slate-800 text-xs">
            <div>
              <span className="text-[10.5px] text-slate-500 dark:text-slate-400 block">
                {lang === 'ar' ? 'وتيرة اليوم' : 'Rythme / j'}
              </span>
              <strong className="font-mono tabular-nums text-sm text-slate-900 dark:text-white">
                {formatMAD(dailyBurnPace, lang)}
              </strong>
            </div>
            <div className="text-end">
              <span className="text-[10.5px] text-slate-500 dark:text-slate-400 block">
                {lang === 'ar' ? 'السقف الآمن / يوم' : 'Plafond sûr / j'}
              </span>
              <strong
                className={`font-mono tabular-nums text-sm ${
                  safeDailyAllowance < 0
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                {formatMAD(safeDailyAllowance, lang)}
              </strong>
            </div>
          </div>
        </button>
      </div>

      {/* 6. Daily Operational Grid (7 cols Quick Shortcuts & Today's Expenses / 5 cols Daily Tasks & Food Avatar) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Primary Column (7 cols): Quick 1-Tap Shortcuts -> Today's Expenses */}
        <div className="lg:col-span-7 space-y-5">
          {visibleShortcuts.length > 0 && (
            <div className="bg-white dark:bg-[#111827] rounded-2xl px-4 py-3 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 inline-flex items-center gap-1 me-1">
                  <Zap className="w-3.5 h-3.5 text-amber-500" />
                  <span>{lang === 'ar' ? 'إضافة سريعة:' : 'Rapide :'}</span>
                </span>
                {visibleShortcuts.map((sc) => (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => handleQuickShortcutClick(sc)}
                    className="min-h-[34px] px-3 py-1 rounded-xl bg-slate-100 hover:bg-teal-50 dark:bg-slate-800 dark:hover:bg-teal-950/60 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <span>{sc.label}</span>
                    <span className="font-mono tabular-nums text-teal-700 dark:text-emerald-400">
                      {sc.amount}
                    </span>
                  </button>
                ))}
              </div>
              {onOpenShortcutsManager && (
                <button
                  type="button"
                  onClick={onOpenShortcutsManager}
                  className="text-[11px] font-bold text-slate-500 hover:text-teal-700 dark:hover:text-emerald-400 cursor-pointer"
                >
                  {lang === 'ar' ? 'إدارة الاختصارات' : 'Gérer'}
                </button>
              )}
            </div>
          )}

          {/* Today's Expenses Ledger Card (مصاريف اليوم) */}
          <div className="bg-white dark:bg-[#111827] rounded-3xl p-5 sm:p-6 border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 flex items-center justify-center">
                  <Receipt className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                </span>
                <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                  {lang === 'ar' ? 'مصاريف اليوم' : 'Dépenses du jour'}
                </h2>
                <span className="text-xs text-slate-400 font-mono tabular-nums">
                  ({todayExpenses.length})
                </span>
              </div>

              <span className="text-sm font-black font-mono tabular-nums text-rose-600 dark:text-rose-400">
                {formatMAD(totalSpentToday, lang)}
              </span>
            </div>

            {todayExpenses.length === 0 ? (
              <div className="py-6 text-center space-y-2.5">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {lang === 'ar' ? 'لا توجد مصاريف مسجلة اليوم حتى الآن' : 'Aucune dépense enregistrée aujourd’hui'}
                </p>
                {onOpenAddExpense && (
                  <button
                    type="button"
                    onClick={onOpenAddExpense}
                    className="tactile-touch inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-teal-50 dark:hover:bg-teal-950/50 text-xs font-bold text-teal-700 dark:text-emerald-400 transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{lang === 'ar' ? 'إضافة أول مصروف لليوم' : 'Ajouter la 1re dépense'}</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {todayExpenses.map((expense) => {
                  const item = expense.itemId ? currentBudget.items.find((i) => i.id === expense.itemId) : undefined;
                  const timeDisplay = expense.time || new Date(expense.createdAt).toTimeString().slice(0, 5);
                  const natureMeta = getExpenseNatureMeta(
                    resolveExpenseNature(expense, currentBudget.items),
                    categoriesMeta,
                    lang,
                    expense.customNatureLabel
                  );

                  return (
                    <div key={expense.id} className="py-3 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-9 h-9 rounded-xl bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800/60 flex items-center justify-center text-sm shrink-0">
                          {natureMeta.emoji}
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                            {expense.description}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-0.5 flex flex-wrap items-center gap-1">
                            <span>{timeDisplay}</span>
                            <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${natureMeta.bgSoftClass} ${natureMeta.textClass}`}>
                              {natureMeta.shortLabel}
                            </span>
                            <span>
                              · {item ? item.name : lang === 'ar' ? 'مباشر بدون ظرف' : 'Direct'}
                            </span>
                            <span>· {getPaymentSourceLabel(expense.paymentSource, lang, true)}</span>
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
                            onClick={() => onEditExpense(expense)}
                            title={lang === 'ar' ? 'تعديل' : 'Modifier'}
                            aria-label={lang === 'ar' ? 'تعديل' : 'Modifier'}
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
        </div>

        {/* Secondary Column (5 cols): Daily Tasks w/ Phone Alarm FIRST -> Food & Household Avatar */}
        <div className="lg:col-span-5 space-y-5">
          <ManualDailyTasksCard
            lang={lang}
            onTaskCompletedBurst={onTaskCompletedBurst}
          />

          <FoodHouseholdAvatar
            compact
            currentBudget={currentBudget}
            lang={lang}
            onOpenWeeklyFood={() => onNavigateToTab('weekly-food')}
            onOpenSpotlight={onOpenAvatarSpotlight ? () => onOpenAvatarSpotlight('food') : undefined}
          />
        </div>
      </div>

      {/* 7. Smart Performance & Discipline Indicators Strip */}
      <div className="bg-white dark:bg-[#111827] rounded-2xl p-4 border border-slate-200 dark:border-slate-800 grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 font-bold">
            <span>{lang === 'ar' ? 'مؤشر اليوم مقابل السقف' : 'Dépense du jour / Plafond'}</span>
            <Activity className="w-3.5 h-3.5 text-teal-600 dark:text-emerald-400" />
          </div>
          <p className="text-sm font-black font-mono tabular-nums text-slate-900 dark:text-white">
            {formatMAD(totalSpentToday, lang)}{' '}
            <span className="text-[11px] font-normal text-slate-400">
              / {formatMAD(effectiveDailyCap, lang)}
            </span>
          </p>
          <span
            className={`text-[10.5px] font-bold block ${
              totalSpentToday <= effectiveDailyCap
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {totalSpentToday === 0
              ? lang === 'ar' ? 'يوم أبيض حتى الآن' : '0 MAD aujourd’hui'
              : totalSpentToday <= effectiveDailyCap
              ? lang === 'ar' ? 'ضمن السقف اليومي' : 'Sous le plafond'
              : lang === 'ar' ? 'تجاوز السقف اليومي' : 'Plafond dépassé'}
          </span>
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 font-bold">
            <span>{lang === 'ar' ? 'الثابت مقابل المتغير' : 'Fixes vs Variables'}</span>
            <Scale className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
          </div>
          <p className="text-sm font-black font-mono tabular-nums text-slate-900 dark:text-white">
            {fixedSharePct}%{' '}
            <span className="text-[11px] font-normal text-slate-400">/ {Math.max(0, 100 - fixedSharePct)}%</span>
          </p>
          <div className="w-full h-2.5 rounded-full bg-slate-200/85 dark:bg-slate-800 overflow-hidden flex p-0.5">
            {totalSpentMonth > 0 && (
              <>
                <div style={{ width: `${fixedSharePct}%` }} className="h-full rounded-s-full bg-indigo-600 border-e border-white/60 dark:border-slate-900/60" />
                <div style={{ width: `${Math.max(0, 100 - fixedSharePct)}%` }} className="h-full rounded-e-full bg-amber-500" />
              </>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            playTapSound();
            if (onOpenSavingsSimulator) onOpenSavingsSimulator();
            else onNavigateToTab('annual');
          }}
          className="text-start space-y-1 cursor-pointer group"
        >
          <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 font-bold">
            <span>{lang === 'ar' ? `هدف الادخار (${targetSavingsRate}%)` : `Épargne (${targetSavingsRate}%)`}</span>
            <Target className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="text-sm font-black font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
            {projectedSavingsPct}%{' '}
            <span className="text-[11px] font-normal text-slate-400">
              {lang === 'ar' ? 'توقع نهاية الشهر' : 'projeté'}
            </span>
          </p>
          <span className="text-[10.5px] font-semibold text-teal-700 dark:text-emerald-400 group-hover:underline block">
            {onOpenSavingsSimulator
              ? lang === 'ar' ? 'محاكاة نهاية السنة ↗' : 'Simuler fin d’année ↗'
              : projectedSavingsPct >= targetSavingsRate
              ? lang === 'ar' ? 'مسار محقق للهدف ↗' : 'Objectif en vue ↗'
              : lang === 'ar' ? 'عرض منحنيات التوفير ↗' : 'Voir les courbes ↗'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            playTapSound();
            onNavigateToTab('envelopes');
          }}
          className="text-start space-y-1 cursor-pointer group"
        >
          <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 font-bold">
            <span>{lang === 'ar' ? 'أعلى ظرف استهلاكاً' : 'Enveloppe la plus active'}</span>
            <Layers className="w-3.5 h-3.5 text-amber-500" />
          </div>
          <p className="text-sm font-black text-slate-900 dark:text-white truncate">
            {topConsumedEnvelope ? topConsumedEnvelope.item.name : '—'}
          </p>
          <span
            className={`text-[10.5px] font-mono tabular-nums font-bold block ${
              topConsumedEnvelope
                ? topConsumedEnvelope.progress.textClass
                : 'text-teal-700 dark:text-emerald-400'
            }`}
          >
            {topConsumedEnvelope
              ? `${topConsumedEnvelope.ratio}% · ${formatMAD(topConsumedEnvelope.spent, lang)}`
              : lang === 'ar' ? 'لا يوجد استهلاك' : 'Aucun'}
          </span>
          {topConsumedEnvelope && (
            <div
              role="progressbar"
              aria-valuenow={Math.min(100, topConsumedEnvelope.ratio)}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={topConsumedEnvelope.item.name}
              className="relative w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden"
            >
              <div
                className={`h-full rounded-full transition-all duration-500 ${topConsumedEnvelope.progress.barBgClass}`}
                style={{ width: `${topConsumedEnvelope.progress.fillWidthPct}%` }}
              />
            </div>
          )}
        </button>
      </div>

      {/* 8. Clean Workspace Hub Strip (Secondary Reports & Modals Gateway) */}
      <div className="bg-white dark:bg-[#111827] rounded-3xl p-4 sm:p-5 border border-slate-200 dark:border-slate-800 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-teal-700 dark:text-emerald-400" />
            <h2 className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white">
              {lang === 'ar'
                ? 'مركز تفاصيل المحفظة والأظرفة (نافذة مخصصة)'
                : 'Centre détaillé du portefeuille & enveloppes'}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              playTapSound();
              onOpenWorkspaceDetails?.('rule503020');
            }}
            className="text-xs font-bold text-teal-700 dark:text-emerald-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
          >
            <span>{lang === 'ar' ? 'فتح النافذة الكاملة ↗' : 'Ouvrir l’espace avancé ↗'}</span>
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
          {[
            {
              section: 'rule503020' as WorkspaceSection,
              title: lang === 'ar' ? 'الأظرفة و 50/30/20' : 'Enveloppes 50/30/20',
              metric: `${paidEnvelopesCount}/${totalEnvelopesCount} ${lang === 'ar' ? 'مؤدى' : 'payées'}`,
              sub: topConsumedEnvelope
                ? `${topConsumedEnvelope.item.name} (${topConsumedEnvelope.ratio}%)`
                : lang === 'ar'
                ? 'توزيع القاعدة والأظرفة'
                : 'Vue 50/30/20',
              icon: <Layers className="w-4 h-4 text-sky-600 dark:text-sky-400" />,
              tint: 'bg-sky-50/70 dark:bg-sky-950/30 border-sky-200 dark:border-sky-800/60',
            },
            {
              section: 'classification' as WorkspaceSection,
              title: lang === 'ar' ? 'التصنيف المفتوح' : 'Nature ouverte',
              metric: formatMAD(openSummary.totalSpent, lang),
              sub: `${openSummary.directUnlinkedCount} ${lang === 'ar' ? 'صرف مباشر' : 'direct(s)'}`,
              icon: <Compass className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
              tint: 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/60',
            },
            {
              section: 'strips' as WorkspaceSection,
              title: lang === 'ar' ? 'الأشرطة والحسابات' : 'Jauges & Comptes',
              metric: `${monthRawPct}% · ${Math.round(weekRatio)}%`,
              sub: lang === 'ar' ? 'تتبع الشهر وأسبوع التغذية' : 'Mois & semaine alimentaire',
              icon: <CalendarRange className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />,
              tint: 'bg-indigo-50/70 dark:bg-indigo-950/30 border-indigo-200 dark:border-indigo-800/60',
            },
            {
              section: 'shopping' as WorkspaceSection,
              title: lang === 'ar' ? 'لائحة التقدية' : 'Liste de courses',
              metric: `${pendingShoppingCount} ${lang === 'ar' ? 'غرض متبقي' : 'article(s)'}`,
              sub: lang === 'ar' ? 'تسجيل سريع مع البقالة' : 'Tableau courses & épicerie',
              icon: <ShoppingBasket className="w-4 h-4 text-amber-600 dark:text-amber-400" />,
              tint: 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/60',
            },
            {
              section: 'tools' as WorkspaceSection,
              title: lang === 'ar' ? 'الأدوات الذكية' : 'Outils intelligents',
              metric: lang === 'ar' ? '10 أدوات' : '10 outils',
              sub: lang === 'ar' ? 'سحب، محاكاة، تسوية، أظرفة...' : 'Retrait, simulation, ajustement...',
              icon: <Sparkles className="w-4 h-4 text-teal-700 dark:text-emerald-400" />,
              tint: 'bg-teal-50/70 dark:bg-teal-950/30 border-teal-200 dark:border-teal-800/60',
            },
          ].map((tile) => (
            <button
              key={tile.section}
              type="button"
              onClick={() => {
                playTapSound();
                if (onOpenWorkspaceDetails) onOpenWorkspaceDetails(tile.section);
                else if (tile.section === 'tools' && onOpenSmartTools) onOpenSmartTools();
                else if (tile.section === 'rule503020') onNavigateToTab('envelopes');
              }}
              className={`tactile-touch text-start p-3 rounded-2xl border hover:border-teal-500 transition-all space-y-1 cursor-pointer ${tile.tint}`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-[11px] font-extrabold text-slate-800 dark:text-slate-100 truncate">
                  {tile.title}
                </span>
                {tile.icon}
              </div>
              <p className="text-xs sm:text-sm font-black font-mono tabular-nums text-slate-900 dark:text-white truncate">
                {tile.metric}
              </p>
              <span className="text-[10px] text-slate-600 dark:text-slate-400 block truncate">
                {tile.sub}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
