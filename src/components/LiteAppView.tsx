import React, { useState, useEffect } from 'react';
import {
  Wallet,
  Plus,
  Calendar,
  Trash2,
  Edit2,
  Receipt,
  CalendarRange,
  ChevronDown,
  Bell,
  Layers,
  DollarSign,
  Hourglass,
  BarChart3,
  Landmark,
  ArrowRightLeft,
  Compass,
  ShoppingBasket,
  ArrowDownUp,
  Sparkles,
  PiggyBank,
} from 'lucide-react';
import {
  SmartToolId,
  STORAGE_KEYS_NEW,
  ShoppingListItem,
  DEFAULT_SHOPPING_LIST,
  SHOPPING_UPDATED_EVENT,
  BACKUP_RESTORED_EVENT,
  loadStored,
} from '../types/newFeatures';
import {
  MonthBudget,
  BudgetItem,
  CategoryMeta,
  DailyExpense,
  FinancialGoal,
  PaymentAccountSource,
  ExpenseLocation,
  ExpenseNatureCategory,
} from '../types/budget';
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
  PAYMENT_ACCOUNT_META,
  splitTotalEvenlyInto4,
  computeWhiteDaysAndStreak,
  isFoodExpense,
  resolveExpenseNature,
  getExpenseNatureMeta,
  calculateOpenClassificationTotals,
} from '../utils/budgetUtils';
import { playTapSound } from '../services/audioService';
import { HorizonExpressiveAvatar } from './HorizonExpressiveAvatar';
import { FinancialThemeState } from '../utils/financialTheme';
import { ManualDailyTasksCard } from './ManualDailyTasksCard';
import { PredictiveDepletionAlerts } from './PredictiveDepletionAlerts';
import { WorkspaceSection } from './WorkspaceDetailsModal';
import { SpotlightPersona } from './ExpressiveAvatarSpotlightModal';
import { WeatherDateLocationBadge } from './WeatherDateLocationBadge';

export interface LiteAppViewProps {
  currentBudget: MonthBudget;
  activeMonthId: string;
  allMonths?: Record<string, MonthBudget>;
  categoriesMeta: CategoryMeta[];
  goals?: FinancialGoal[];
  onSelectMonth?: (year: number, month: number) => void;
  onOpenMonthManager?: () => void;
  onOpenEditSalary?: () => void;
  onOpenDuplicateMonth?: () => void;
  onOpenPaydayModal?: () => void;
  onOpenRolloverModal?: () => void;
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
  onToggleItemPaid?: (itemId: string) => void;
  onOpenAddExpense?: () => void;
  onSaveData?: () => void;
  onDeleteExpense: (expenseId: string) => void;
  onEditExpense?: (expense: DailyExpense) => void;
  onSwitchToFullApp: () => void;
  onNavigateToTab?: (tabId: string) => void;
  onOpenSyncModal: () => void;
  onOpenReconciliation?: () => void;
  onOpenAdvisor?: () => void;
  onOpenGoals?: () => void;
  onOpenPaydayDistribution?: () => void;
  onOpenWeeklyFood?: () => void;
  onOpenCalendar?: () => void;
  onOpenAnalytics?: () => void;
  onOpenPdfReport?: () => void;
  onOpenExportImport?: () => void;
  onOpenSettings?: () => void;
  onOpenAddEnvelope?: () => void;
  onEditEnvelope?: (item: BudgetItem) => void;
  onOpenNotifications?: () => void;
  onOpenPptReport?: () => void;
  onOpenInvoice?: () => void;
  onOpenShareApp?: () => void;
  alertsCount?: number;
  onOpenSmartTools?: (toolId?: SmartToolId) => void;
  onOpenAccountsModal?: () => void;
  onOpenSavingsSimulator?: () => void;
  onReplayLaunchAnimation?: () => void;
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
  financialTheme?: FinancialThemeState;
  liveTodayStr?: string;
  lang: Language;
}

export const LiteAppView: React.FC<LiteAppViewProps> = ({
  currentBudget,
  categoriesMeta,
  onOpenMonthManager,
  onOpenAddExpense,
  onDeleteExpense,
  onEditExpense,
  onNavigateToTab,
  onOpenAnalytics,
  onOpenWeeklyFood,
  onOpenNotifications,
  onOpenAdvisor,
  onOpenPaydayDistribution,
  onOpenExportImport,
  alertsCount = 0,
  onOpenSmartTools,
  onOpenAccountsModal,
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

  const parsedToday = parseDateStrLocal(todayDate);
  const nowObj = isNaN(parsedToday.getTime()) ? new Date() : parsedToday;

  // Balance & Monthly Account Totals (base salary + external transfers)
  const extraIncomeMonth = (currentBudget.extraTransfers || []).reduce(
    (sum, tr) => sum + (Number(tr.amount) || 0),
    0
  );
  const totalResourcesMonth = Number(((Number(currentBudget.salary) || 0) + extraIncomeMonth).toFixed(2));
  const totalSpentMonth = currentBudget.expenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
  const soldeRestant = Number((totalResourcesMonth - totalSpentMonth).toFixed(2));
  const isSoldePositive = soldeRestant >= 0;
  const soldePercentage =
    totalResourcesMonth > 0
      ? Math.max(0, Math.min(100, (soldeRestant / totalResourcesMonth) * 100))
      : 0;
  const monthRawPct =
    totalResourcesMonth > 0
      ? Math.min(999, Math.max(0, Math.round((totalSpentMonth / totalResourcesMonth) * 100)))
      : totalSpentMonth > 0
      ? 100
      : 0;
  const remainingPctRounded =
    totalResourcesMonth > 0
      ? isSoldePositive
        ? Math.max(0, Math.min(100, 100 - monthRawPct))
        : 0
      : 0;

  const heroRingRadius = 27;
  const heroRingCircumference = 2 * Math.PI * heroRingRadius;
  const heroRingOffset = heroRingCircumference * (1 - soldePercentage / 100);

  // Envelopes Progress
  const totalEnvelopesCount = currentBudget.items.length;
  const paidEnvelopesCount = currentBudget.items.filter((i) => i.isPaid).length;

  // Current Week Strip & Financial Countdowns
  const { activeWeek } = getActiveFinancialWeek(currentBudget, lang, nowObj);
  const currentWeekNumber = activeWeek.weekNumber;
  const countdown = getFinancialCountdown(currentBudget, lang, nowObj);

  // Account Balances (Espèces / CIH / Attijari) & Burn Pace
  const soldeBreakdown = getSoldeBreakdown(currentBudget, soldeRestant);
  const elapsedDays = countdown.isPastMonth
    ? Math.max(1, countdown.totalDaysInMonth)
    : countdown.isFutureMonth
    ? 1
    : Math.max(1, countdown.totalDaysInMonth - countdown.daysRemainingInMonth);
  const dailyBurnPace = totalSpentMonth / elapsedDays;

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
  const weekRatio =
    weekAllocated > 0
      ? Math.min(999, Math.max(0, (weekSpent / weekAllocated) * 100))
      : weekSpent > 0
      ? 100
      : 0;

  // Today's Expenses
  const todayExpenses = currentBudget.expenses.filter((e) => e.date === todayDate);
  const totalSpentToday = todayExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
  const openSummary = calculateOpenClassificationTotals(currentBudget, categoriesMeta, lang);
  const [pendingShoppingCount, setPendingShoppingCount] = useState<number>(() =>
    loadStored<ShoppingListItem[]>(STORAGE_KEYS_NEW.shopping, DEFAULT_SHOPPING_LIST).filter(
      (s) => !s.checked
    ).length
  );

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

  const quickActionItems = [
    ...(onOpenFundingTransfer
      ? [
          {
            id: 'external-funding',
            label: lang === 'ar' ? 'تغذية بتحويل خارجي' : 'Alimenter (hors sal.)',
            icon: <DollarSign className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />,
            className:
              'bg-emerald-50/90 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 hover:border-emerald-500 text-emerald-900 dark:text-emerald-200 font-extrabold',
            onClick: () => {
              playTapSound();
              onOpenFundingTransfer();
            },
          },
        ]
      : []),
    ...(onOpenBankWithdrawal
      ? [
          {
            id: 'bank-withdrawal',
            label: lang === 'ar' ? 'سحب وتتبع البنوك' : 'Retraits & Suivi',
            icon: <Landmark className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />,
            className:
              'bg-sky-50/90 dark:bg-sky-950/40 border-sky-200 dark:border-sky-800 hover:border-sky-500 text-sky-900 dark:text-sky-200 font-extrabold',
            onClick: () => {
              playTapSound();
              onOpenBankWithdrawal();
            },
          },
        ]
      : []),
    ...(onOpenWeeklyFood || onNavigateToTab
      ? [
          {
            id: 'weekly-food',
            label: lang === 'ar' ? 'التغذية والمنزل' : 'Alim. & Maison',
            icon: <ShoppingBasket className="w-3.5 h-3.5 text-teal-600 dark:text-emerald-400 shrink-0" />,
            className:
              'bg-white dark:bg-[#111827] border-slate-200 dark:border-slate-800 hover:border-teal-500/60 text-slate-800 dark:text-slate-100 font-bold',
            onClick: () => {
              playTapSound();
              if (onOpenWeeklyFood) onOpenWeeklyFood();
              else if (onNavigateToTab) onNavigateToTab('weekly-food');
            },
          },
        ]
      : []),
    ...(onOpenPaydayDistribution
      ? [
          {
            id: 'payday-dist',
            label: lang === 'ar' ? 'توزيع الأجرة' : 'Répartir',
            icon: <DollarSign className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />,
            className:
              'bg-white dark:bg-[#111827] border-slate-200 dark:border-slate-800 hover:border-emerald-500/60 text-slate-800 dark:text-slate-100 font-bold',
            onClick: () => {
              playTapSound();
              onOpenPaydayDistribution();
            },
          },
        ]
      : []),
    ...(onOpenAdvisor
      ? [
          {
            id: 'advisor',
            label: lang === 'ar' ? 'المستشار' : 'Conseiller',
            icon: <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0" />,
            className:
              'bg-white dark:bg-[#111827] border-slate-200 dark:border-slate-800 hover:border-amber-500/60 text-slate-800 dark:text-slate-100 font-bold',
            onClick: () => {
              playTapSound();
              onOpenAdvisor();
            },
          },
        ]
      : []),
    ...(onOpenSavingsSimulator
      ? [
          {
            id: 'savings-sim',
            label: lang === 'ar' ? 'محاكي المدخرات' : 'Simulateur',
            icon: <PiggyBank className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />,
            className:
              'bg-emerald-50/90 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 hover:border-emerald-400 text-emerald-900 dark:text-emerald-200 font-extrabold',
            onClick: () => {
              playTapSound();
              onOpenSavingsSimulator();
            },
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-3 max-w-xl mx-auto pb-4 select-none relative z-10">
      {/* 1. Compact Mobile Context Bar (Ordered: Month -> Notifications -> White Days -> Weather/Date -> Import/Export) */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-800 text-xs">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onOpenMonthManager}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-2.5 py-1 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 font-extrabold text-slate-900 dark:text-white cursor-pointer"
          >
            <Calendar className="w-3.5 h-3.5 text-teal-700 dark:text-emerald-400" />
            <span>{getMonthLabel(currentBudget.year, currentBudget.month, lang)}</span>
            {onOpenMonthManager && <ChevronDown className="w-3 h-3 text-teal-700 dark:text-emerald-400" />}
          </button>

          {onOpenNotifications && (
            <button
              type="button"
              onClick={onOpenNotifications}
              aria-label={lang === 'ar' ? 'التنبيهات' : 'Alertes'}
              className={`min-h-[40px] px-2.5 py-1 rounded-xl border text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                alertsCount > 0
                  ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800 text-amber-700 dark:text-amber-300'
                  : 'bg-white dark:bg-[#111827] border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-300'
              }`}
            >
              <Bell className="w-3.5 h-3.5" />
              {alertsCount > 0 && <span className="font-mono tabular-nums">{alertsCount}</span>}
            </button>
          )}

          {onOpenExportImport && (
            <button
              type="button"
              onClick={() => {
                playTapSound();
                onOpenExportImport();
              }}
              aria-label={lang === 'ar' ? 'استيراد / تصدير' : 'Import / Export'}
              className="min-h-[40px] px-2.5 py-1 rounded-xl bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800 text-sky-800 dark:text-sky-300 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <ArrowDownUp className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
              <span>{lang === 'ar' ? 'استيراد / تصدير' : 'Import / Export'}</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap text-[11px] text-slate-600 dark:text-slate-300 font-mono tabular-nums">
          <span className="px-2 py-1 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 font-bold text-[10px]">
            🌿 {computeWhiteDaysAndStreak(currentBudget).whiteDaysCount}{lang === 'ar' ? 'ي' : 'j'}
          </span>
          <WeatherDateLocationBadge
            lang={lang}
            todayDate={todayDate}
            showDate
            showClock
            variant="card"
          />
        </div>
      </div>

      {/* 2. FinTech Navy-Teal Hero Balance Card + Primary CTA */}
      <div className="bg-gradient-to-br from-[#0B1F2E] via-[#0D3138] to-[#0A2E2A] text-white rounded-3xl p-4 shadow-md border border-teal-500/25 space-y-3 relative overflow-hidden">
        <div
          className="pointer-events-none absolute -top-12 -left-12 w-32 h-32 rounded-full border border-emerald-400/15"
          aria-hidden="true"
        />

        <div className="relative z-10 flex items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="inline-flex items-center gap-1.5 text-[11px] text-emerald-300 font-bold">
              <Wallet className="w-3.5 h-3.5 text-emerald-300" />
              <span>{lang === 'ar' ? 'الرصيد المتاح' : 'Solde disponible'}</span>
            </div>

            <div className="flex items-baseline gap-1.5">
              <span
                className={`text-2xl sm:text-3xl font-black font-mono tabular-nums tracking-tight ${
                  isSoldePositive ? 'text-white' : 'text-rose-400'
                }`}
              >
                {soldeRestant.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
              <span className="text-xs font-bold text-emerald-400">{t.currency}</span>
            </div>
          </div>

          <div className="relative w-16 h-16 flex items-center justify-center shrink-0">
            <svg viewBox="0 0 68 68" className="w-full h-full -rotate-90" aria-hidden="true">
              <circle
                cx="34"
                cy="34"
                r={heroRingRadius}
                fill="none"
                stroke="rgba(255, 255, 255, 0.16)"
                strokeWidth="5"
              />
              <circle
                cx="34"
                cy="34"
                r={heroRingRadius}
                fill="none"
                stroke={
                  soldePercentage > 30 ? '#10B981' : soldePercentage > 15 ? '#F59E0B' : '#F43F5E'
                }
                strokeWidth="5"
                strokeLinecap="round"
                strokeDasharray={heroRingCircumference}
                strokeDashoffset={heroRingOffset}
                className="transition-all duration-500"
              />
            </svg>
            <span
              className={`absolute text-xs font-black font-mono tabular-nums ${
                soldePercentage > 30
                  ? 'text-emerald-300'
                  : soldePercentage > 15
                  ? 'text-amber-300'
                  : 'text-rose-400'
              }`}
            >
              {remainingPctRounded}%
            </span>
          </div>
        </div>

        {/* Compact Financial Month & Week Countdown Strip */}
        <div className="relative z-10 grid grid-cols-2 gap-2 text-[11px]">
          <div className="rounded-xl bg-white/10 border border-white/10 px-2.5 py-2 flex items-center gap-2 min-w-0">
            <Hourglass className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
            <div className="min-w-0">
              <span className="text-[10px] text-slate-300 block truncate">
                {lang === 'ar' ? 'خروج الشهر المالي' : 'Fin du mois'}
              </span>
              <strong className="text-emerald-200 font-mono tabular-nums truncate block">
                {countdown.monthCountdownLabel}
              </strong>
            </div>
          </div>

          <div className="rounded-xl bg-white/10 border border-white/10 px-2.5 py-2 flex items-center gap-2 min-w-0">
            <CalendarRange className="w-3.5 h-3.5 text-sky-300 shrink-0" />
            <div className="min-w-0">
              <span className="text-[10px] text-slate-300 block truncate">
                {lang === 'ar' ? `الأسبوع ${currentWeekNumber}` : `Semaine ${currentWeekNumber}`}
              </span>
              <strong className="text-sky-200 font-mono tabular-nums truncate block">
                {countdown.weekCountdownLabel}
              </strong>
            </div>
          </div>
        </div>

        {onOpenAddExpense && (
          <button
            type="button"
            onClick={() => {
              playTapSound();
              onOpenAddExpense();
            }}
            className="relative z-10 w-full min-h-[44px] px-4 bg-emerald-600 hover:bg-emerald-500 active:scale-[0.98] text-white font-extrabold text-sm rounded-2xl flex items-center justify-center gap-2 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4 stroke-[2.8]" />
            <span>{lang === 'ar' ? 'أدخل مصروف جديد' : 'Entrer une nouvelle dépense'}</span>
          </button>
        )}
      </div>

      {/* 3. Mobile Quick Actions Grid (Balanced symmetry, ordered by daily usage) */}
      {quickActionItems.length > 0 && (
        <div className="grid grid-cols-2 gap-2 text-[11px]">
          {quickActionItems.map((item, idx) => {
            const isOddLast =
              quickActionItems.length % 2 === 1 && idx === quickActionItems.length - 1;
            return (
              <button
                key={item.id}
                type="button"
                onClick={item.onClick}
                className={`tactile-touch min-h-[42px] px-2.5 py-2 rounded-2xl border inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${item.className} ${
                  isOddLast ? 'col-span-2' : ''
                }`}
              >
                {item.icon}
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* 4. Compact Predictive Weekly Depletion Alerts (Early warning priority) */}
      <PredictiveDepletionAlerts
        currentBudget={currentBudget}
        lang={lang}
        compact
        onTransferBetweenEnvelopes={onTransferBetweenEnvelopes}
        onAdvanceWeeklyFoodBudget={onAdvanceWeeklyFoodBudget}
        onOpenTransferModal={onOpenTransferForTarget}
        onOpenPaydayDistribution={onOpenPaydayDistribution}
        onNavigateToEnvelopes={() => onNavigateToTab && onNavigateToTab('envelopes')}
      />

      {/* 5. Compact Accounts Strip (Espèces / CIH / Attijari) & Analytics Jump */}
      <div className="bg-white dark:bg-[#111827] rounded-2xl p-3 border border-slate-200 dark:border-slate-800 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
            <Landmark className="w-3.5 h-3.5 text-teal-700 dark:text-emerald-400 shrink-0" />
            <span className="text-[11px] font-extrabold text-slate-900 dark:text-white truncate">
              {lang === 'ar'
                ? `أرصدة حسابات الشهر (${getMonthLabel(currentBudget.year, currentBudget.month, lang)})`
                : `Soldes du mois (${getMonthLabel(currentBudget.year, currentBudget.month, lang)})`}
            </span>
            <span className="text-[11px] font-mono tabular-nums font-bold text-teal-700 dark:text-emerald-300">
              · {lang === 'ar' ? 'المتبقي:' : 'Reste :'} {formatMAD(soldeRestant, lang)}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {(onOpenAnalytics || onNavigateToTab) && (
              <button
                type="button"
                onClick={() => {
                  playTapSound();
                  if (onOpenAnalytics) onOpenAnalytics();
                  else if (onNavigateToTab) onNavigateToTab('annual');
                }}
                className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[10.5px] font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <BarChart3 className="w-3 h-3 text-teal-700 dark:text-emerald-400" />
                <span>
                  {lang === 'ar' ? 'التحليل' : 'Analyse'} · {Math.round(dailyBurnPace)} {lang === 'ar' ? 'د.م/ي' : 'MAD/j'}
                </span>
              </button>
            )}
            {onOpenAccountsModal && (
              <button
                type="button"
                onClick={() => {
                  playTapSound();
                  onOpenAccountsModal();
                }}
                className="px-2 py-1 rounded-lg bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 text-teal-700 dark:text-emerald-300 text-[10.5px] font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <ArrowRightLeft className="w-3 h-3" />
                <span>{lang === 'ar' ? 'تحويل' : 'Gérer'}</span>
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          {PAYMENT_ACCOUNT_ORDER.map((accKey) => {
            const meta = PAYMENT_ACCOUNT_META[accKey];
            const bal = soldeBreakdown[accKey] || 0;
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
                className={`text-start p-2 rounded-xl border ${meta.bgSoftClass} ${meta.borderClass} ${
                  onOpenAccountsModal ? 'cursor-pointer' : 'cursor-default'
                }`}
              >
                <div className="flex items-center gap-1 text-[10px] font-bold text-slate-600 dark:text-slate-300 truncate">
                  <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${meta.dotClass}`} />
                  <span className="truncate">{lang === 'ar' ? meta.shortAr : meta.shortFr}</span>
                </div>
                <strong
                  className={`block text-[11px] sm:text-xs font-black font-mono tabular-nums mt-0.5 truncate ${
                    bal < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white'
                  }`}
                >
                  {formatMAD(bal, lang)}
                </strong>
              </button>
            );
          })}
        </div>
      </div>

      {/* 6. Mobile 2-Column Key Metrics Strip */}
      <div className="grid grid-cols-2 gap-2.5 text-xs">
        <button
          type="button"
          onClick={() => onNavigateToTab && onNavigateToTab('envelopes')}
          className="tactile-touch text-start bg-white dark:bg-[#111827] rounded-2xl p-3 border border-slate-200 dark:border-slate-800 cursor-pointer"
        >
          <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 mb-1">
            <span>{lang === 'ar' ? 'الأظرفة المؤداة' : 'Enveloppes'}</span>
            <Layers className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
          </div>
          <strong className="font-mono tabular-nums text-sm text-slate-900 dark:text-white">
            {paidEnvelopesCount} / {totalEnvelopesCount}
          </strong>
        </button>

        <button
          type="button"
          onClick={onOpenMonthManager}
          className="tactile-touch text-start bg-white dark:bg-[#111827] rounded-2xl p-3 border border-slate-200 dark:border-slate-800 cursor-pointer"
        >
          <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 mb-1">
            <span>{lang === 'ar' ? 'الأجرة الشهرية' : 'Salaire'}</span>
            <DollarSign className="w-3.5 h-3.5 text-teal-700 dark:text-emerald-400" />
          </div>
          <strong className="font-mono tabular-nums text-sm text-slate-900 dark:text-white">
            {formatMAD(currentBudget.salary, lang)}
          </strong>
        </button>
      </div>

      {/* 7. Compact Today's Expenses (Daily core logging right after metrics) */}
      <div className="bg-white dark:bg-[#111827] rounded-2xl p-3.5 border border-slate-200 dark:border-slate-800 space-y-2">
        <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 flex items-center justify-center">
              <Receipt className="w-3 h-3 text-rose-600 dark:text-rose-400" />
            </span>
            <h3 className="text-xs font-extrabold text-slate-900 dark:text-white">
              {lang === 'ar' ? 'مصاريف اليوم' : 'Dépenses du jour'}
            </h3>
            <span className="text-[11px] text-slate-400 font-mono tabular-nums">
              ({todayExpenses.length})
            </span>
          </div>

          <span className="text-xs font-black font-mono tabular-nums text-rose-600 dark:text-rose-400">
            {formatMAD(totalSpentToday, lang)}
          </span>
        </div>

        {todayExpenses.length === 0 ? (
          <div className="py-4 text-center text-xs text-slate-400">
            {lang === 'ar' ? 'لا توجد مصاريف مسجلة اليوم حتى الآن' : 'Aucune dépense aujourd’hui'}
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {todayExpenses.map((exp) => {
              const matchedItem = exp.itemId ? currentBudget.items.find((i) => i.id === exp.itemId) : undefined;
              const natureMeta = getExpenseNatureMeta(
                resolveExpenseNature(exp, currentBudget.items),
                categoriesMeta,
                lang,
                exp.customNatureLabel
              );
              return (
                <div key={exp.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-7 h-7 rounded-lg bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800/60 flex items-center justify-center text-xs shrink-0">
                      {natureMeta.emoji}
                    </span>
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 dark:text-white truncate">
                        {exp.description}
                      </div>
                      <div className="text-[10px] text-slate-400 font-mono tabular-nums truncate flex items-center gap-1 flex-wrap">
                        <span>{exp.time || '12:00'}</span>
                        <span className={`px-1 rounded font-bold ${natureMeta.bgSoftClass} ${natureMeta.textClass}`}>
                          {natureMeta.shortLabel}
                        </span>
                        <span>· {matchedItem ? matchedItem.name : lang === 'ar' ? 'مباشر' : 'Direct'}</span>
                        <span>· {getPaymentSourceLabel(exp.paymentSource, lang, true)}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-0.5 shrink-0">
                    <span className="font-black font-mono tabular-nums text-xs sm:text-sm text-slate-900 dark:text-white me-1">
                      {formatMAD(exp.amount, lang)}
                    </span>
                    {onEditExpense && (
                      <button
                        type="button"
                        onClick={() => {
                          playTapSound();
                          onEditExpense(exp);
                        }}
                        title={lang === 'ar' ? 'تعديل' : 'Modifier'}
                        aria-label={lang === 'ar' ? 'تعديل' : 'Modifier'}
                        className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-400 hover:text-teal-700 dark:hover:text-emerald-400 transition-colors cursor-pointer"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onDeleteExpense(exp.id)}
                      title={lang === 'ar' ? 'حذف' : 'Supprimer'}
                      aria-label={lang === 'ar' ? 'حذف' : 'Supprimer'}
                      className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 8. Compact Manual Daily Tasks (with Phone Alarm & Ringtone) */}
      <ManualDailyTasksCard
        compact
        lang={lang}
        onTaskCompletedBurst={onTaskCompletedBurst}
      />

      {/* 9. Compact Workspace Hub Tiles (Opens Dedicated WorkspaceDetailsModal) */}
      <div className="bg-white dark:bg-[#111827] rounded-2xl p-3 border border-slate-200 dark:border-slate-800 space-y-2">
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <span className="font-extrabold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-teal-700 dark:text-emerald-400" />
            <span>{lang === 'ar' ? 'تفاصيل الأظرفة والتقارير (نافذة مخصصة)' : 'Détails & Enveloppes'}</span>
          </span>
          <button
            type="button"
            onClick={() => {
              playTapSound();
              onOpenWorkspaceDetails?.('rule503020');
            }}
            className="text-teal-700 dark:text-emerald-400 font-bold cursor-pointer"
          >
            {lang === 'ar' ? 'عرض الكل ↗' : 'Ouvrir ↗'}
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {[
            {
              section: 'rule503020' as WorkspaceSection,
              title: lang === 'ar' ? 'الأظرفة و 50/30/20' : 'Enveloppes 50/30/20',
              metric: `${paidEnvelopesCount}/${totalEnvelopesCount}`,
              icon: <Layers className="w-3.5 h-3.5 text-sky-600" />,
            },
            {
              section: 'classification' as WorkspaceSection,
              title: lang === 'ar' ? 'التصنيف المفتوح' : 'Répartition ouverte',
              metric: formatMAD(openSummary.totalSpent, lang),
              icon: <Compass className="w-3.5 h-3.5 text-emerald-600" />,
            },
            {
              section: 'strips' as WorkspaceSection,
              title: lang === 'ar' ? 'أشرطة الشهر والتغذية' : 'Mois & Alim.',
              metric: `${monthRawPct}% · ${Math.round(weekRatio)}%`,
              icon: <CalendarRange className="w-3.5 h-3.5 text-indigo-600" />,
            },
            {
              section: 'shopping' as WorkspaceSection,
              title: lang === 'ar' ? 'لائحة التقدية' : 'Courses',
              metric: `${pendingShoppingCount} ${lang === 'ar' ? 'متبقي' : 'art.'}`,
              icon: <ShoppingBasket className="w-3.5 h-3.5 text-amber-600" />,
            },
          ].map((tile) => (
            <button
              key={tile.section}
              type="button"
              onClick={() => {
                playTapSound();
                if (onOpenWorkspaceDetails) onOpenWorkspaceDetails(tile.section);
                else if (tile.section === 'rule503020' && onNavigateToTab) onNavigateToTab('envelopes');
              }}
              className="tactile-touch text-start p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 hover:border-teal-500 flex items-center justify-between gap-2 cursor-pointer"
            >
              <div className="min-w-0">
                <span className="text-[10.5px] font-bold text-slate-600 dark:text-slate-300 block truncate">
                  {tile.title}
                </span>
                <strong className="text-xs font-black font-mono tabular-nums text-slate-900 dark:text-white truncate block">
                  {tile.metric}
                </strong>
              </div>
              {tile.icon}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => {
            playTapSound();
            if (onOpenWorkspaceDetails) onOpenWorkspaceDetails('tools');
            else if (onOpenSmartTools) onOpenSmartTools();
          }}
          className="tactile-touch w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800 text-teal-800 dark:text-emerald-300 text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>{lang === 'ar' ? 'كل الأدوات الذكية (10 أدوات متاحة)' : 'Tous les outils intelligents (10)'}</span>
        </button>
      </div>

      {/* 10. Month Expressive Illustration & Interactive Vault Guardian Avatar */}
      <HorizonExpressiveAvatar
        horizon="month"
        lang={lang}
        compact
        salary={currentBudget.salary}
        monthRemaining={soldeRestant}
        daysLeftInMonth={countdown.daysRemainingInMonth}
        onOpenSpotlight={onOpenAvatarSpotlight}
        onPrimaryAction={onOpenAdvisor}
        primaryActionLabel={lang === 'ar' ? 'المستشار الذكي' : 'Conseiller'}
      />
    </div>
  );
};
