import React, { useState, useEffect, useMemo } from 'react';
import {
  Sun,
  Plus,
  Landmark,
  Scale,
  Zap,
  Receipt,
  Pencil,
  Trash2,
  Sparkles,
  Search,
  ArrowUpRight,
  Calendar,
  ShoppingBasket,
  ArrowDownLeft,
} from 'lucide-react';
import {
  MonthBudget,
  CategoryMeta,
  DailyExpense,
  QuickExpenseShortcut,
  PaymentAccountSource,
  ExpenseLocation,
  ExpenseNatureCategory,
} from '../types/budget';
import {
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
  formatToDateStr,
  formatDateLatin,
  getActiveFinancialWeek,
  getTodayExpenses,
  getSoldeBreakdown,
  getPaymentSourceLabel,
  PAYMENT_ACCOUNT_ORDER,
  PAYMENT_ACCOUNT_META,
  getEnvelopeSpendingProgress,
  resolveExpenseNature,
  getExpenseNatureMeta,
  getMonthLabel,
  getMonthId,
  computeWhiteDaysAndStreak,
  parseDateStrLocal,
  isDateInBudgetCycle,
  getBudgetRemainingBalance,
  getVariableSafeDailyMetrics,
} from '../utils/budgetUtils';
import { playTapSound } from '../services/audioService';
import { ManualDailyTasksCard } from './ManualDailyTasksCard';
import { SmartShoppingBasket } from './SmartShoppingBasket';
import { SpotlightPersona } from './ExpressiveAvatarSpotlightModal';
import { HorizonExpressiveAvatar } from './HorizonExpressiveAvatar';
import { FinancialThemeState } from '../utils/financialTheme';
import { suggestEnvelopeForExpense } from '../utils/budgetUtils';
import { WeatherDateLocationBadge } from './WeatherDateLocationBadge';

interface TodayViewProps {
  todayBudget: MonthBudget;
  monthBudget?: MonthBudget;
  activeMonthId: string;
  allMonths: Record<string, MonthBudget>;
  categoriesMeta: CategoryMeta[];
  shortcuts?: QuickExpenseShortcut[];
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
  onOpenBankWithdrawal?: () => void;
  onOpenFundingTransfer?: () => void;
  onOpenAccountsModal?: () => void;
  onOpenReconciliation?: () => void;
  onOpenShortcutsManager?: () => void;
  onOpenAvatarSpotlight?: (persona: SpotlightPersona) => void;
  onTaskCompletedBurst?: (taskTitle: string) => void;
  onBasketPurchaseBurst?: (title: string, subtitle: string) => void;
  onSelectMonth?: (year: number, month: number) => void;
  onOpenMonthManager?: () => void;
  onSwitchHorizon?: (horizon: 'today' | 'week' | 'month') => void;
  onNavigateTab?: (tabId: string) => void;
  onOpenShareApp?: () => void;
  financialTheme?: FinancialThemeState;
  liveTodayStr?: string;
  lang: Language;
  compact?: boolean;
}

export const TodayView: React.FC<TodayViewProps> = ({
  todayBudget,
  monthBudget,
  activeMonthId,
  allMonths,
  categoriesMeta,
  shortcuts = [],
  onAddExpense,
  onDeleteExpense,
  onEditExpense,
  onOpenAddExpense,
  onOpenBankWithdrawal,
  onOpenFundingTransfer,
  onOpenAccountsModal,
  onOpenReconciliation,
  onOpenShortcutsManager,
  onOpenAvatarSpotlight,
  onTaskCompletedBurst,
  onBasketPurchaseBurst,
  onSelectMonth,
  onOpenMonthManager,
  onSwitchHorizon,
  onNavigateTab,
  liveTodayStr,
  lang,
  compact = false,
}) => {
  const t = TRANSLATIONS[lang];
  const isAr = lang === 'ar';

  const [todayDate, setTodayDate] = useState<string>(() => liveTodayStr || formatToDateStr(new Date()));
  const [searchQuery, setSearchQuery] = useState<string>('');
  const computeBasketSummary = () => {
    const raw = loadStored<ShoppingListItem[]>(STORAGE_KEYS_NEW.shopping, DEFAULT_SHOPPING_LIST);
    const list = Array.isArray(raw) ? raw : [];
    const totalCount = list.length;
    const checkedCount = list.filter((i) => i.checked).length;
    const totalCost = Number(
      list.reduce((s, i) => s + (Number(i.estimatedPrice) || 0), 0).toFixed(2)
    );
    const checkedCost = Number(
      list
        .filter((i) => i.checked)
        .reduce((s, i) => s + (Number(i.estimatedPrice) || 0), 0)
        .toFixed(2)
    );
    return { totalCount, checkedCount, totalCost, checkedCost };
  };
  const [basketSummary, setBasketSummary] = useState(computeBasketSummary);
  const basketSectionRef = React.useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const syncBasketSummary = () => setBasketSummary(computeBasketSummary());
    window.addEventListener(SHOPPING_UPDATED_EVENT, syncBasketSummary);
    window.addEventListener(BACKUP_RESTORED_EVENT, syncBasketSummary);
    window.addEventListener('storage', syncBasketSummary);
    return () => {
      window.removeEventListener(SHOPPING_UPDATED_EVENT, syncBasketSummary);
      window.removeEventListener(BACKUP_RESTORED_EVENT, syncBasketSummary);
      window.removeEventListener('storage', syncBasketSummary);
    };
  }, []);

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
  const realCalendarMonthId = getMonthId(nowObj.getFullYear(), nowObj.getMonth() + 1);
  const hasRealCalendarMonth =
    Boolean(allMonths[realCalendarMonthId]) || isDateInBudgetCycle(todayDate, todayBudget);

  const formattedWeekday = useMemo(() => {
    try {
      return formatDateLatin(nowObj, lang, {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
      });
    } catch {
      return todayDate;
    }
  }, [nowObj, lang, todayDate]);

  // Daily calculations strictly from todayBudget
  const todayExpenses = useMemo(
    () => getTodayExpenses(todayBudget, todayDate),
    [todayBudget, todayDate]
  );

  const filteredTodayExpenses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return todayExpenses;
    return todayExpenses.filter((exp) => {
      const item = exp.itemId ? todayBudget.items.find((i) => i.id === exp.itemId) : undefined;
      return (
        (exp.description || '').toLowerCase().includes(q) ||
        (item?.name || '').toLowerCase().includes(q)
      );
    });
  }, [todayExpenses, searchQuery, todayBudget.items]);

  const customDailyCap = loadStored<number>(STORAGE_KEYS_NEW.dailySoftCap, 0);
  const dailyMetrics = useMemo(
    () => getVariableSafeDailyMetrics(todayBudget, lang, nowObj, customDailyCap),
    [todayBudget, lang, nowObj, customDailyCap]
  );

  const totalSpentToday = dailyMetrics.todayTotalSpent;
  const todayVariableSpent = dailyMetrics.todayVariableSpent;
  const todayFixedSpent = dailyMetrics.todayFixedSpent;
  const unpaidFixedReserved = dailyMetrics.unpaidFixedReserved;

  // Account balances reflect the active cycle month where Today's expenses are recorded
  const balanceBudget = todayBudget || monthBudget;
  const activeMonthSoldeRestant = getBudgetRemainingBalance(balanceBudget);
  const soldeBreakdown = getSoldeBreakdown(balanceBudget, activeMonthSoldeRestant);
  const balanceMonthLabel = getMonthLabel(balanceBudget.year, balanceBudget.month, lang);

  const { activeWeek } = getActiveFinancialWeek(todayBudget, lang, nowObj);

  // Safe daily allowance excludes fixed commitments & reserves unpaid fixed obligations
  const effectiveDailyCap = dailyMetrics.effectiveDailyCap;
  const remainingTodayAllowance = dailyMetrics.remainingTodayAllowance;
  const dailyProgress = getEnvelopeSpendingProgress(
    todayVariableSpent,
    Math.max(0, effectiveDailyCap),
    lang
  );

  const whiteDaysStats = computeWhiteDaysAndStreak(todayBudget);
  const visibleShortcuts = shortcuts.slice(0, 6);

  const handleQuickShortcutClick = (shortcut: QuickExpenseShortcut) => {
    const matchedItem =
      (shortcut.itemId ? todayBudget.items.find((i) => i.id === shortcut.itemId) : undefined) ||
      suggestEnvelopeForExpense(
        shortcut.label,
        shortcut.expenseNature || 'essentials',
        todayBudget.items
      );
    const nowTime = new Date().toTimeString().slice(0, 5);
    onAddExpense(
      matchedItem ? matchedItem.id : '',
      shortcut.amount,
      shortcut.label,
      todayDate,
      activeWeek.weekNumber,
      nowTime,
      undefined,
      todayBudget.id,
      'especes',
      shortcut.expenseNature
    );
  };

  return (
    <div className="space-y-4 sm:space-y-5 pb-4 relative z-10">
      {/* 1. Today Context Header Strip (Readable frosted metadata · single-row responsive) */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-2xl bg-white/85 dark:bg-slate-900/82 backdrop-blur-md border border-slate-200/85 dark:border-slate-800/85 shadow-2xs">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
            <Sun className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <h1 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white truncate">
              {isAr ? `اليوم · ${formattedWeekday}` : `Aujourd'hui · ${formattedWeekday}`}
            </h1>
            <p className="text-[11px] text-slate-600 dark:text-slate-300 font-mono tabular-nums truncate">
              {todayDate} ·{' '}
              {onOpenMonthManager ? (
                <button
                  type="button"
                  onClick={() => {
                    playTapSound();
                    onOpenMonthManager();
                  }}
                  className="font-sans font-bold text-teal-700 dark:text-emerald-400 hover:underline cursor-pointer"
                >
                  {getMonthLabel(todayBudget.year, todayBudget.month, lang)}
                </button>
              ) : (
                getMonthLabel(todayBudget.year, todayBudget.month, lang)
              )}{' '}
              · {isAr ? `أسبوع ${activeWeek.weekNumber}` : `S${activeWeek.weekNumber}`} · 🌿{' '}
              {whiteDaysStats.currentStreak}{' '}
              {isAr ? 'سلسلة' : 'série'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 max-w-full min-w-0">
          {!hasRealCalendarMonth && onSelectMonth && (
            <button
              type="button"
              onClick={() => {
                playTapSound();
                onSelectMonth(nowObj.getFullYear(), nowObj.getMonth() + 1);
              }}
              className="tactile-touch min-h-[36px] px-3 py-1 rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 text-teal-800 dark:text-emerald-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>
                {isAr
                  ? `إنشاء ميزانية ${getMonthLabel(nowObj.getFullYear(), nowObj.getMonth() + 1, lang)}`
                  : `Créer ${getMonthLabel(nowObj.getFullYear(), nowObj.getMonth() + 1, lang)}`}
              </span>
            </button>
          )}

          {todayBudget.id !== activeMonthId && onSelectMonth && (
            <button
              type="button"
              onClick={() => {
                playTapSound();
                onSelectMonth(todayBudget.year, todayBudget.month);
              }}
              className="tactile-touch min-h-[36px] px-3 py-1 rounded-xl bg-sky-50 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800 text-sky-800 dark:text-sky-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <span>
                {isAr
                  ? `تفعيل ${getMonthLabel(todayBudget.year, todayBudget.month, lang)}`
                  : `Activer ${getMonthLabel(todayBudget.year, todayBudget.month, lang)}`}
              </span>
            </button>
          )}

          <WeatherDateLocationBadge
            lang={lang}
            todayDate={todayDate}
            showDate
            showClock
            variant="card"
            className="max-w-full"
          />
        </div>
      </div>

      {/* 2. Primary Daily Cockpit Card (Strictly Today's Safe Allowance, Spent Today & Liquid Cash) */}
      <div
        style={{ borderColor: 'var(--fin-border)' }}
        className="bg-gradient-to-br from-[#0B1F2E] via-[#0D3138] to-[#0A2E2A] text-white rounded-3xl p-5 sm:p-6 border shadow-lg space-y-4 transition-colors duration-500"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <span className="text-xs font-bold text-emerald-300 block">
              {isAr
                ? 'صرف اليوم المتغير مقابل السقف اليومي الآمن'
                : 'Dépense variable du jour / Plafond sûr'}
            </span>
            <div className="flex items-baseline gap-2.5 flex-wrap">
              <span className="text-3xl sm:text-4xl font-black font-mono tabular-nums text-white">
                {formatMAD(todayVariableSpent, lang)}
              </span>
              <span className="text-xs sm:text-sm text-slate-300 font-mono tabular-nums">
                / {formatMAD(effectiveDailyCap, lang)}
              </span>
            </div>
            <p
              className={`text-xs font-bold font-mono tabular-nums ${
                remainingTodayAllowance >= 0 ? 'text-emerald-300' : 'text-rose-300'
              }`}
            >
              {todayVariableSpent === 0
                ? isAr
                  ? `يوم أبيض متغير حتى الآن · متاح لليوم ${formatMAD(effectiveDailyCap, lang)}`
                  : `0 MAD variable aujourd'hui · disponible ${formatMAD(effectiveDailyCap, lang)}`
                : remainingTodayAllowance >= 0
                ? isAr
                  ? `المتبقي الآمن لباقي اليوم: ${formatMAD(remainingTodayAllowance, lang)}`
                  : `Reste sûr aujourd'hui : ${formatMAD(remainingTodayAllowance, lang)}`
                : isAr
                ? `تجاوز سقف اليوم بـ ${formatMAD(Math.abs(remainingTodayAllowance), lang)}`
                : `Plafond dépassé de ${formatMAD(Math.abs(remainingTodayAllowance), lang)}`}
            </p>
            {(todayFixedSpent > 0 || unpaidFixedReserved > 0) && (
              <p className="text-[11px] text-sky-200/90 font-mono tabular-nums">
                {todayFixedSpent > 0
                  ? isAr
                    ? `التزامات ثابتة مؤداة اليوم: ${formatMAD(todayFixedSpent, lang)} (مستثناة من السقف)`
                    : `Charges fixes réglées aujourd'hui : ${formatMAD(todayFixedSpent, lang)} (hors plafond)`
                  : isAr
                  ? `محجوز للثوابت غير المؤداة: ${formatMAD(unpaidFixedReserved, lang)}`
                  : `Réservé aux charges fixes : ${formatMAD(unpaidFixedReserved, lang)}`}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              playTapSound();
              onOpenAddExpense();
            }}
            className="tactile-touch min-h-[48px] px-5 py-3 rounded-2xl fin-primary-bg hover:brightness-110 active:scale-[0.98] text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg shadow-slate-950/35 transition-all cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <Plus className="w-4 h-4 stroke-[2.8]" />
            <span>{isAr ? 'تسجيل مصروف اليوم' : 'Nouvelle dépense'}</span>
          </button>
        </div>

        {/* Dynamic Daily Spend Progress Bar (Green <50%, Amber 50-80%, Red >80%) */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-300">
            <span>
              {isAr ? `استهلاك سقف اليوم (${dailyProgress.displayPct}%)` : `Consommation (${dailyProgress.displayPct}%)`}
            </span>
            <span>
              {isAr
                ? `${todayExpenses.length} عملية اليوم`
                : `${todayExpenses.length} opération(s)`}
            </span>
          </div>
          <div
            role="progressbar"
            aria-valuenow={Math.min(100, dailyProgress.displayPct)}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={isAr ? 'مؤشر صرف اليوم' : 'Jauge du jour'}
            className="w-full h-2.5 rounded-full bg-white/15 overflow-hidden"
          >
            <div
              className={`h-full rounded-full transition-all duration-500 ${dailyProgress.barBgClass}`}
              style={{ width: `${dailyProgress.fillWidthPct}%` }}
            />
          </div>
        </div>

        {/* Monthly Liquid Accounts Row (Cash / CIH / Attijari — Monthly Balances Only) */}
        <div className="pt-1 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-emerald-200/90 font-bold">
            <div className="flex flex-wrap items-center gap-2">
              <span>
                {isAr
                  ? `أرصدة حسابات الشهر (${balanceMonthLabel})`
                  : `Soldes du mois (${balanceMonthLabel})`}
              </span>
              <span className="font-mono tabular-nums text-white/95">
                · {isAr ? 'المتبقي الشهري:' : 'Solde mois :'} {formatMAD(activeMonthSoldeRestant, lang)}
              </span>
            </div>
            <div className="flex items-center gap-3">
              {onOpenFundingTransfer && (
                <button
                  type="button"
                  onClick={() => {
                    playTapSound();
                    onOpenFundingTransfer();
                  }}
                  className="inline-flex items-center gap-1 text-emerald-200 hover:text-white underline cursor-pointer"
                >
                  <ArrowDownLeft className="w-3 h-3" />
                  <span>{isAr ? 'تغذية خارج الأجرة' : 'Alimenter'}</span>
                </button>
              )}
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
          </div>
          <div className="grid grid-cols-3 gap-2">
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

      {/* 3. Quick 1-Tap Daily Shortcuts (Fastest Daily Logging Right Under Cockpit) */}
      {visibleShortcuts.length > 0 && (
        <div className="bg-white dark:bg-[#111827] rounded-2xl px-4 py-3 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 inline-flex items-center gap-1 me-1">
              <Zap className="w-3.5 h-3.5 text-amber-500" />
              <span>{isAr ? 'تسجيل سريع:' : 'Rapide :'}</span>
            </span>
            {visibleShortcuts.map((sc) => (
              <button
                key={sc.id}
                type="button"
                onClick={() => handleQuickShortcutClick(sc)}
                className="tactile-touch min-h-[36px] px-3 py-1 rounded-xl bg-slate-100 hover:bg-teal-50 dark:bg-slate-800 dark:hover:bg-teal-950/60 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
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
              className="text-[11px] font-bold text-slate-500 hover:text-teal-700 dark:hover:text-emerald-400 cursor-pointer whitespace-nowrap"
            >
              {isAr ? 'إدارة الاختصارات' : 'Gérer'}
            </button>
          )}
        </div>
      )}

      {/* 4. Daily Essential Operations Grid (Fixed 4-column desktop symmetry) */}
      <div className={`grid ${compact ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-4'} gap-2.5`}>
        <button
          type="button"
          onClick={() => {
            playTapSound();
            basketSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }}
          className="tactile-touch min-h-[52px] px-3 py-2 rounded-2xl bg-emerald-50/90 dark:bg-emerald-950/45 border border-emerald-200 dark:border-emerald-800 hover:border-emerald-500 text-emerald-950 dark:text-emerald-100 text-start flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
        >
          <ShoppingBasket className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
          <div className="min-w-0 leading-tight">
            <p className="text-xs font-black truncate">
              {isAr ? `سلة التقدية (${basketSummary.totalCount})` : `Panier (${basketSummary.totalCount})`}
            </p>
            <p className="text-[10.5px] font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-300 truncate mt-0.5">
              {basketSummary.checkedCount > 0
                ? isAr
                  ? `السلة: ${formatMAD(basketSummary.checkedCost, lang)}`
                  : `Panier : ${formatMAD(basketSummary.checkedCost, lang)}`
                : formatMAD(basketSummary.totalCost, lang)}
            </p>
          </div>
        </button>

        {onOpenBankWithdrawal && (
          <button
            type="button"
            onClick={() => {
              playTapSound();
              onOpenBankWithdrawal();
            }}
            className="tactile-touch min-h-[46px] px-3 py-2.5 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 hover:border-sky-500 text-slate-800 dark:text-slate-100 text-xs font-extrabold flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Landmark className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
            <span className="truncate">{isAr ? 'سحب وتتبع البنوك' : 'Retraits & Suivi'}</span>
          </button>
        )}

        {onOpenReconciliation && (
          <button
            type="button"
            onClick={() => {
              playTapSound();
              onOpenReconciliation();
            }}
            className="tactile-touch min-h-[46px] px-3 py-2.5 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 hover:border-teal-500 text-slate-800 dark:text-slate-100 text-xs font-extrabold flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Scale className="w-4 h-4 text-teal-700 dark:text-emerald-400 shrink-0" />
            <span className="truncate">{isAr ? 'مطابقة الجيب' : 'Ajuster espèces'}</span>
          </button>
        )}

        {onOpenAvatarSpotlight && (
          <button
            type="button"
            onClick={() => {
              playTapSound();
              onOpenAvatarSpotlight('coach');
            }}
            className="tactile-touch min-h-[46px] px-3 py-2.5 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 hover:border-amber-500 text-slate-800 dark:text-slate-100 text-xs font-extrabold flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Sparkles className="w-4 h-4 text-amber-500 shrink-0" />
            <span className="truncate">{isAr ? 'نصيحة اليوم' : 'Conseil du jour'}</span>
          </button>
        )}
      </div>

      {/* 5. Main Daily Grid: Today's Expenses Feed (7 cols) & Daily Tasks + Alarms (5 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Today's Expenses ONLY */}
        <div className="lg:col-span-7 bg-white dark:bg-[#111827] rounded-3xl p-4 sm:p-5 border border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 flex items-center justify-center shrink-0">
                <Receipt className="w-4 h-4 text-rose-600 dark:text-rose-400" />
              </span>
              <div>
                <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                  {isAr ? 'مصاريف اليوم فقط' : "Dépenses d'aujourd'hui"}
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  {todayDate} · {todayExpenses.length}{' '}
                  {isAr ? 'عملية' : 'opération(s)'}
                </p>
              </div>
            </div>

            <span className="text-sm sm:text-base font-black font-mono tabular-nums text-rose-600 dark:text-rose-400">
              {formatMAD(totalSpentToday, lang)}
            </span>
          </div>

          {todayExpenses.length > 3 && (
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute top-2.5 start-3 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={isAr ? 'تصفية مصاريف اليوم...' : "Filtrer aujourd'hui..."}
                className="w-full h-9 ps-9 pe-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>
          )}

          {filteredTodayExpenses.length === 0 ? (
            <div className="py-8 text-center space-y-3">
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                {todayExpenses.length === 0
                  ? isAr
                    ? 'لم تسجل أي مصروفات لليوم بعد — ابدأ بيوم أبيض أو سجل أول عملية.'
                    : "Aucune dépense enregistrée aujourd'hui pour le moment."
                  : isAr
                  ? 'لا توجد نتائج مطابقة للبحث في مصاريف اليوم.'
                  : 'Aucun résultat trouvé.'}
              </p>
              {todayExpenses.length === 0 && (
                <button
                  type="button"
                  onClick={onOpenAddExpense}
                  className="tactile-touch inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 hover:border-teal-500 text-xs font-extrabold text-teal-800 dark:text-emerald-300 transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>{isAr ? 'تسجيل أول مصروف لليوم' : 'Ajouter la 1re dépense'}</span>
                </button>
              )}
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {filteredTodayExpenses.map((expense) => {
                const item = expense.itemId
                  ? todayBudget.items.find((i) => i.id === expense.itemId)
                  : undefined;
                const createdDate = Number.isFinite(expense.createdAt)
                  ? new Date(expense.createdAt)
                  : null;
                const timeDisplay =
                  expense.time ||
                  (createdDate && !isNaN(createdDate.getTime())
                    ? createdDate.toTimeString().slice(0, 5)
                    : '--:--');
                const natureMeta = getExpenseNatureMeta(
                  resolveExpenseNature(expense, todayBudget.items),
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
                          {timeDisplay} ·{' '}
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

        {/* Today's Manual Tasks & Phone Alarms + Quick Jump to Week */}
        <div className="lg:col-span-5 space-y-4">
          <ManualDailyTasksCard
            lang={lang}
            compact={compact}
            onTaskCompletedBurst={onTaskCompletedBurst}
          />

          {(onSwitchHorizon || onNavigateTab) && (
            <div className="grid grid-cols-2 gap-2.5">
              {onSwitchHorizon && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      playTapSound();
                      onSwitchHorizon('week');
                    }}
                    className="tactile-touch min-h-[44px] px-3.5 py-2.5 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 hover:border-teal-500 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <span className="truncate">
                      {isAr ? `واجهة الأسبوع ${activeWeek.weekNumber}` : `Vue Semaine ${activeWeek.weekNumber}`}
                    </span>
                    <ArrowUpRight className="w-3.5 h-3.5 text-teal-700 dark:text-emerald-400 shrink-0" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      playTapSound();
                      onSwitchHorizon('month');
                    }}
                    className="tactile-touch min-h-[44px] px-3.5 py-2.5 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 hover:border-teal-500 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <span className="truncate">{isAr ? 'واجهة الشهر' : 'Vue Mois'}</span>
                    <ArrowUpRight className="w-3.5 h-3.5 text-teal-700 dark:text-emerald-400 shrink-0" />
                  </button>
                </>
              )}

              {onNavigateTab && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      playTapSound();
                      onNavigateTab('financial-journal');
                    }}
                    className="tactile-touch min-h-[44px] px-3.5 py-2.5 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 hover:border-teal-500 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <span className="truncate">{isAr ? 'اليومية المالية' : 'Journal Live'}</span>
                    <ArrowUpRight className="w-3.5 h-3.5 text-teal-700 dark:text-emerald-400 shrink-0" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      playTapSound();
                      onNavigateTab('forecasts');
                    }}
                    className="tactile-touch min-h-[44px] px-3.5 py-2.5 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 hover:border-teal-500 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <span className="truncate">{isAr ? 'التوقعات المالية' : 'Prévisions'}</span>
                    <ArrowUpRight className="w-3.5 h-3.5 text-teal-700 dark:text-emerald-400 shrink-0" />
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* 6. Smart Interactive Animated Shopping Basket */}
      <div ref={basketSectionRef} className="scroll-mt-20">
        <SmartShoppingBasket
          todayBudget={todayBudget}
          lang={lang}
          compact={compact}
          onAddExpense={onAddExpense}
          onBasketPurchaseBurst={onBasketPurchaseBurst}
        />
      </div>

      {/* 7. Today's Expressive Avatar */}
      <HorizonExpressiveAvatar
        horizon="today"
        lang={lang}
        compact={compact}
        todaySpent={todayVariableSpent}
        dailyCap={effectiveDailyCap}
        todayCount={todayExpenses.length}
        whiteStreak={whiteDaysStats.currentStreak}
        onOpenSpotlight={onOpenAvatarSpotlight}
        onPrimaryAction={onOpenAddExpense}
        primaryActionLabel={isAr ? '+ مصروف اليوم' : '+ Dépense'}
      />
    </div>
  );
};
