import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpenText,
  Clock,
  Plus,
  Download,
  Printer,
  Search,
  Pencil,
  Trash2,
  Landmark,
  ShoppingBasket,
  Pin,
  HandCoins,
  Wallet,
} from 'lucide-react';
import {
  MonthBudget,
  DailyExpense,
  CategoryMeta,
  PaymentAccountSource,
  OPEN_EXPENSE_NATURES,
  OPEN_EXPENSE_NATURE_ORDER,
} from '../types/budget';
import {
  ShoppingListItem,
  PersonalLoan,
  STORAGE_KEYS_NEW,
  DEFAULT_SHOPPING_LIST,
  SHOPPING_UPDATED_EVENT,
  LOANS_UPDATED_EVENT,
  BACKUP_RESTORED_EVENT,
  loadStored,
} from '../types/newFeatures';
import { Language } from '../i18n/translations';
import {
  formatMAD,
  formatDateLatin,
  formatTimeLatin,
  formatToDateStr,
  calculateTotalSpent,
  calculateFixedSpent,
  calculateVariableSpent,
  calculateItemSpent,
  getSoldeBreakdown,
  getMonthLabel,
  getPaymentSourceLabel,
  getTodayExpenses,
  getWeekExpenses,
  getFinancialCountdown,
  resolveExpenseNature,
  getExpenseNatureMeta,
  exportExpensesToCsv,
  PAYMENT_ACCOUNT_ORDER,
  PAYMENT_ACCOUNT_META,
  getBudgetTotalResources,
  getBudgetRemainingBalance,
  getVariableSafeDailyMetrics,
} from '../utils/budgetUtils';
import { playTapSound } from '../services/audioService';

interface FinancialJournalViewProps {
  currentBudget: MonthBudget;
  categoriesMeta: CategoryMeta[];
  onOpenQuickAddExpense: () => void;
  onEditExpense: (expense: DailyExpense) => void;
  onDeleteExpense: (expenseId: string) => void;
  onOpenAccountsModal: () => void;
  onNavigateTab: (tabId: string) => void;
  lang: Language;
}

export const FinancialJournalView: React.FC<FinancialJournalViewProps> = ({
  currentBudget,
  categoriesMeta,
  onOpenQuickAddExpense,
  onEditExpense,
  onDeleteExpense,
  onOpenAccountsModal,
  onNavigateTab,
  lang,
}) => {
  const isAr = lang === 'ar';

  // Live ticking clock
  const [now, setNow] = useState<Date>(() => new Date());
  const [shoppingItems, setShoppingItems] = useState<ShoppingListItem[]>(() =>
    loadStored<ShoppingListItem[]>(STORAGE_KEYS_NEW.shopping, DEFAULT_SHOPPING_LIST)
  );
  const [personalLoans, setPersonalLoans] = useState<PersonalLoan[]>(() =>
    loadStored<PersonalLoan[]>(STORAGE_KEYS_NEW.loans, [])
  );

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [periodFilter, setPeriodFilter] = useState<'all' | 'today' | 'week'>('all');
  const [accountFilter, setAccountFilter] = useState<'all' | PaymentAccountSource>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | 'fixed' | 'variable'>('all');
  const [natureFilter, setNatureFilter] = useState<string>('all');

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const syncExternal = () => {
      setShoppingItems(loadStored<ShoppingListItem[]>(STORAGE_KEYS_NEW.shopping, DEFAULT_SHOPPING_LIST));
      setPersonalLoans(loadStored<PersonalLoan[]>(STORAGE_KEYS_NEW.loans, []));
    };
    window.addEventListener(SHOPPING_UPDATED_EVENT, syncExternal);
    window.addEventListener(LOANS_UPDATED_EVENT, syncExternal);
    window.addEventListener(BACKUP_RESTORED_EVENT, syncExternal);
    window.addEventListener('storage', syncExternal);
    return () => {
      window.removeEventListener(SHOPPING_UPDATED_EVENT, syncExternal);
      window.removeEventListener(LOANS_UPDATED_EVENT, syncExternal);
      window.removeEventListener(BACKUP_RESTORED_EVENT, syncExternal);
      window.removeEventListener('storage', syncExternal);
    };
  }, []);

  const totalSpent = useMemo(
    () => calculateTotalSpent(currentBudget.expenses),
    [currentBudget.expenses]
  );
  const netBalance = getBudgetRemainingBalance(currentBudget);
  const accounts = useMemo(
    () => getSoldeBreakdown(currentBudget, netBalance),
    [currentBudget, netBalance]
  );

  const fixedSpent = useMemo(
    () => calculateFixedSpent(currentBudget.items, currentBudget.expenses),
    [currentBudget.items, currentBudget.expenses]
  );
  const variableSpent = useMemo(
    () => calculateVariableSpent(currentBudget.items, currentBudget.expenses),
    [currentBudget.items, currentBudget.expenses]
  );

  const todayStr = formatToDateStr(now);
  const todayExpenses = useMemo(
    () => getTodayExpenses(currentBudget, todayStr),
    [currentBudget, todayStr]
  );
  const countdown = useMemo(() => getFinancialCountdown(currentBudget, lang), [currentBudget, lang]);
  const daysRemaining = Math.max(1, countdown.daysRemainingInMonth);
  const dailyMetrics = useMemo(
    () => getVariableSafeDailyMetrics(currentBudget, lang, now),
    [currentBudget, lang, now]
  );
  const todayVariableTotal = dailyMetrics.todayVariableSpent;
  const todayFixedTotal = dailyMetrics.todayFixedSpent;
  const safeDailyCap = useMemo(
    () => Math.max(0, Math.floor(dailyMetrics.effectiveDailyCap)),
    [dailyMetrics.effectiveDailyCap]
  );

  const unpaidFixedCount = useMemo(
    () =>
      (currentBudget.items || []).filter((it) => {
        if (it.expenseType !== 'fixed') return false;
        const sp = calculateItemSpent(it.id, currentBudget.expenses);
        return !it.isPaid && sp < it.allocatedAmount;
      }).length,
    [currentBudget.items, currentBudget.expenses]
  );

  const shoppingPendingTotal = useMemo(
    () =>
      shoppingItems
        .filter((i) => !i.checked)
        .reduce((sum, i) => sum + (Number(i.estimatedPrice) || 0), 0),
    [shoppingItems]
  );

  const activeLoansCount = useMemo(
    () => personalLoans.filter((l) => !l.settled).length,
    [personalLoans]
  );

  const itemById = useMemo(() => {
    const map = new Map<string, (typeof currentBudget.items)[number]>();
    (currentBudget.items || []).forEach((it) => map.set(it.id, it));
    return map;
  }, [currentBudget.items]);

  // Compute running balance chronologically (oldest -> newest) across ALL month expenses
  const runningBalanceByExpenseId = useMemo(() => {
    const chronological = [...(currentBudget.expenses || [])].sort((a, b) => {
      const dateCmp = (a.date || '').localeCompare(b.date || '');
      if (dateCmp !== 0) return dateCmp;
      const timeCmp = (a.time || '').localeCompare(b.time || '');
      if (timeCmp !== 0) return timeCmp;
      return (a.createdAt || 0) - (b.createdAt || 0);
    });
    let running = getBudgetTotalResources(currentBudget);
    const map = new Map<string, number>();
    chronological.forEach((exp) => {
      running = Number((running - (Number(exp.amount) || 0)).toFixed(2));
      map.set(exp.id, running);
    });
    return map;
  }, [currentBudget]);

  const todayExpenseIds = useMemo(
    () => new Set(todayExpenses.map((e) => e.id)),
    [todayExpenses]
  );

  const weekExpenseIds = useMemo(
    () => new Set(getWeekExpenses(currentBudget, countdown.currentWeekNumber).map((e) => e.id)),
    [currentBudget, countdown.currentWeekNumber]
  );

  const filteredExpenses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return (currentBudget.expenses || [])
      .filter((exp) => {
        if (periodFilter === 'today' && !todayExpenseIds.has(exp.id)) return false;
        if (periodFilter === 'week' && !weekExpenseIds.has(exp.id)) return false;

        const src = exp.paymentSource || 'especes';
        if (accountFilter !== 'all' && src !== accountFilter) return false;

        const linked = itemById.get(exp.itemId);
        const isFixed = linked?.expenseType === 'fixed';
        if (typeFilter === 'fixed' && !isFixed) return false;
        if (typeFilter === 'variable' && isFixed) return false;

        const resolvedNature = resolveExpenseNature(exp, currentBudget.items);
        if (natureFilter !== 'all' && resolvedNature !== natureFilter) return false;

        if (!q) return true;
        return (
          (exp.description || '').toLowerCase().includes(q) ||
          (linked?.name || '').toLowerCase().includes(q) ||
          (exp.date || '').includes(q)
        );
      })
      .sort((a, b) => {
        const dCmp = (b.date || '').localeCompare(a.date || '');
        if (dCmp !== 0) return dCmp;
        const tCmp = (b.time || '').localeCompare(a.time || '');
        if (tCmp !== 0) return tCmp;
        return (b.createdAt || 0) - (a.createdAt || 0);
      });
  }, [
    currentBudget.expenses,
    currentBudget.items,
    periodFilter,
    todayExpenseIds,
    weekExpenseIds,
    accountFilter,
    typeFilter,
    natureFilter,
    searchQuery,
    itemById,
  ]);

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    periodFilter !== 'all' ||
    accountFilter !== 'all' ||
    typeFilter !== 'all' ||
    natureFilter !== 'all';

  const formatDayHeaderLabel = (dateStr: string) => {
    const parts = dateStr.split('-').map(Number);
    if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return '';
    const d = new Date(parts[0], parts[1] - 1, parts[2]);
    if (Number.isNaN(d.getTime())) return '';
    return formatDateLatin(d, lang, { weekday: 'short', day: 'numeric', month: 'short' });
  };

  const groupedByDay = useMemo(() => {
    const groups: { date: string; total: number; items: DailyExpense[] }[] = [];
    const indexMap = new Map<string, number>();

    filteredExpenses.forEach((exp) => {
      const key = exp.date || todayStr;
      const existingIdx = indexMap.get(key);
      if (existingIdx !== undefined) {
        groups[existingIdx].items.push(exp);
        groups[existingIdx].total = Number(
          (groups[existingIdx].total + (Number(exp.amount) || 0)).toFixed(2)
        );
      } else {
        indexMap.set(key, groups.length);
        groups.push({ date: key, total: Number(exp.amount) || 0, items: [exp] });
      }
    });
    return groups;
  }, [filteredExpenses, todayStr]);

  const filteredTotal = useMemo(
    () => filteredExpenses.reduce((s, e) => s + (Number(e.amount) || 0), 0),
    [filteredExpenses]
  );

  const handleExportCsv = () => {
    playTapSound();
    exportExpensesToCsv(currentBudget, lang);
  };

  return (
    <div className="space-y-5 pb-6">
      {/* Live Executive Journal Header */}
      <div className="rounded-3xl bg-gradient-to-br from-[#0B1F2E] via-[#0F3946] to-[#065F46] text-white p-5 sm:p-6 border border-emerald-500/25 shadow-sm space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2">
              <BookOpenText className="w-5 h-5 text-emerald-300 shrink-0" />
              <h1 className="text-lg sm:text-xl font-black tracking-tight">
                {isAr ? 'اليومية المالية المحيّنة' : 'Journal Financier en Direct'}
              </h1>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-200 font-mono tabular-nums">
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-emerald-300" />
                <strong>{formatTimeLatin(now, true)}</strong>
              </span>
              <span>·</span>
              <span>{formatDateLatin(now, lang, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</span>
              <span>·</span>
              <span>{getMonthLabel(currentBudget.year, currentBudget.month, lang)}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 no-print">
            <button
              type="button"
              onClick={handleExportCsv}
              className="tactile-touch min-h-[40px] px-3 rounded-xl bg-white/12 hover:bg-white/20 border border-white/15 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-4 h-4 text-emerald-300" />
              <span>CSV</span>
            </button>
            <button
              type="button"
              onClick={() => {
                playTapSound();
                window.print();
              }}
              className="tactile-touch min-h-[40px] px-3 rounded-xl bg-white/12 hover:bg-white/20 border border-white/15 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-4 h-4 text-sky-300" />
              <span>{isAr ? 'طباعة' : 'Imprimer'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                playTapSound();
                onOpenQuickAddExpense();
              }}
              className="tactile-touch min-h-[40px] px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{isAr ? 'مصروف جديد' : 'Nouvelle dépense'}</span>
            </button>
          </div>
        </div>

        {/* Core 4 Live Balances */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div className="rounded-2xl bg-white/10 border border-white/10 p-3">
            <span className="text-[11px] text-slate-200 block">
              {isAr ? 'الأجرة الشهرية' : 'Revenu mensuel'}
            </span>
            <p className="text-base sm:text-lg font-black font-mono tabular-nums mt-0.5">
              {formatMAD(currentBudget.salary, lang)}
            </p>
            <span className="text-[11px] text-slate-300 font-mono tabular-nums">
              {(currentBudget.expenses || []).length} {isAr ? 'عملية مسجلة' : 'opérations'}
            </span>
          </div>

          <div className="rounded-2xl bg-white/10 border border-white/10 p-3">
            <span className="text-[11px] text-slate-200 block">
              {isAr ? 'مجموع المصاريف المحيّن' : 'Total dépensé'}
            </span>
            <p className="text-base sm:text-lg font-black font-mono tabular-nums text-amber-300 mt-0.5">
              {formatMAD(totalSpent, lang)}
            </p>
            <span className="text-[11px] text-slate-200 font-mono tabular-nums">
              {isAr ? 'ثابت:' : 'Fixes :'} {formatMAD(fixedSpent, lang)} · {isAr ? 'متغير:' : 'Var :'} {formatMAD(variableSpent, lang)}
            </span>
          </div>

          <div className="rounded-2xl bg-white/10 border border-white/10 p-3">
            <span className="text-[11px] text-slate-200 block">
              {isAr ? 'الرصيد الصافي المتبقي' : 'Solde net disponible'}
            </span>
            <p
              className={`text-base sm:text-lg font-black font-mono tabular-nums mt-0.5 ${
                netBalance >= 0 ? 'text-emerald-300' : 'text-rose-300'
              }`}
            >
              {formatMAD(netBalance, lang)}
            </p>
            <span className="text-[11px] text-slate-200 font-mono tabular-nums">
              {isAr ? `متبقي ${daysRemaining} يوم` : `${daysRemaining} j restants`}
            </span>
          </div>

          <div className="rounded-2xl bg-white/10 border border-white/10 p-3">
            <span className="text-[11px] text-slate-200 block">
              {isAr ? 'متغير اليوم / السقف الآمن' : "Var. jour / Cap sûr"}
            </span>
            <p className="text-base sm:text-lg font-black font-mono tabular-nums mt-0.5">
              {formatMAD(todayVariableTotal, lang)}
            </p>
            <span
              className={`text-[11px] font-mono tabular-nums block ${
                todayVariableTotal > safeDailyCap ? 'text-rose-300' : 'text-emerald-300'
              }`}
            >
              {isAr ? 'السقف:' : 'Cap :'} {formatMAD(safeDailyCap, lang)}
            </span>
            {todayFixedTotal > 0 && (
              <span className="text-[10px] text-sky-200/90 font-mono tabular-nums block">
                {isAr ? `ثابت اليوم: ${formatMAD(todayFixedTotal, lang)}` : `Fixe : ${formatMAD(todayFixedTotal, lang)}`}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Live Snapshot Strip: 3 Accounts + Cross-App Live Indicators */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
        {/* 3 Accounts Live Breakdown */}
        <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Landmark className="w-4 h-4 text-teal-700 dark:text-emerald-400" />
              <h2 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white">
                {isAr ? 'أرصدة الحسابات المحيّنة' : 'Soldes des 3 comptes en direct'}
              </h2>
            </div>
            <button
              type="button"
              onClick={onOpenAccountsModal}
              className="text-[11px] font-extrabold text-teal-700 dark:text-emerald-400 hover:underline cursor-pointer"
            >
              {isAr ? 'إدارة الحسابات' : 'Gérer'}
            </button>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {PAYMENT_ACCOUNT_ORDER.map((acc) => {
              const meta = PAYMENT_ACCOUNT_META[acc];
              const bal = Number(accounts[acc]) || 0;
              return (
                <div
                  key={acc}
                  className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700"
                >
                  <span className="text-[10.5px] font-bold text-slate-500 dark:text-slate-400 block truncate">
                    {isAr ? meta.shortAr : meta.shortFr}
                  </span>
                  <p className="text-xs sm:text-sm font-black font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
                    {formatMAD(bal, lang)}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Live Module Pulse Links */}
        <div className="lg:col-span-5 grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => onNavigateTab('fixed-expenses')}
            className="tactile-touch rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-3 text-start hover:border-teal-500 transition-colors cursor-pointer flex flex-col justify-between"
          >
            <Pin className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <div className="mt-2">
              <p className="text-base font-black font-mono tabular-nums text-slate-900 dark:text-white">
                {unpaidFixedCount}
              </p>
              <span className="text-[10.5px] font-bold text-slate-500 dark:text-slate-400 leading-tight block">
                {isAr ? 'ثوابت غير مؤداة' : 'Fixes à payer'}
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('today')}
            className="tactile-touch rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-3 text-start hover:border-teal-500 transition-colors cursor-pointer flex flex-col justify-between"
          >
            <ShoppingBasket className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <div className="mt-2">
              <p className="text-xs sm:text-sm font-black font-mono tabular-nums text-slate-900 dark:text-white truncate">
                {formatMAD(shoppingPendingTotal, lang)}
              </p>
              <span className="text-[10.5px] font-bold text-slate-500 dark:text-slate-400 leading-tight block">
                {isAr ? 'قفة التقدية' : 'Panier courses'}
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('loans')}
            className="tactile-touch rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-3 text-start hover:border-teal-500 transition-colors cursor-pointer flex flex-col justify-between"
          >
            <HandCoins className="w-4 h-4 text-sky-600 dark:text-sky-400" />
            <div className="mt-2">
              <p className="text-base font-black font-mono tabular-nums text-slate-900 dark:text-white">
                {activeLoansCount}
              </p>
              <span className="text-[10.5px] font-bold text-slate-500 dark:text-slate-400 leading-tight block">
                {isAr ? 'سلف نشط' : 'Prêts actifs'}
              </span>
            </div>
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-3.5 space-y-2.5 no-print">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
          <div className="sm:col-span-4 relative">
            <Search className="w-4 h-4 text-slate-400 absolute start-3 top-3 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={isAr ? 'بحث في اليومية...' : 'Rechercher dans le journal...'}
              className="w-full min-h-[40px] ps-9 pe-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs outline-none focus:border-teal-600"
            />
          </div>

          <select
            value={periodFilter}
            onChange={(e) => setPeriodFilter(e.target.value as 'all' | 'today' | 'week')}
            className="sm:col-span-2 min-h-[40px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-bold outline-none"
          >
            <option value="all">{isAr ? 'كل الشهر' : 'Tout le mois'}</option>
            <option value="today">{isAr ? 'اليوم فقط' : "Aujourd'hui"}</option>
            <option value="week">{isAr ? 'هذا الأسبوع' : 'Cette semaine'}</option>
          </select>

          <select
            value={accountFilter}
            onChange={(e) => setAccountFilter(e.target.value as 'all' | PaymentAccountSource)}
            className="sm:col-span-2 min-h-[40px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-bold outline-none"
          >
            <option value="all">{isAr ? 'كل الحسابات' : 'Tous comptes'}</option>
            {PAYMENT_ACCOUNT_ORDER.map((acc) => (
              <option key={acc} value={acc}>
                {isAr ? PAYMENT_ACCOUNT_META[acc].shortAr : PAYMENT_ACCOUNT_META[acc].shortFr}
              </option>
            ))}
          </select>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as 'all' | 'fixed' | 'variable')}
            className="sm:col-span-2 min-h-[40px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-bold outline-none"
          >
            <option value="all">{isAr ? 'ثابت + متغير' : 'Fixes + Var'}</option>
            <option value="fixed">{isAr ? 'ثابت فقط' : 'Fixes'}</option>
            <option value="variable">{isAr ? 'متغير فقط' : 'Variables'}</option>
          </select>

          <select
            value={natureFilter}
            onChange={(e) => setNatureFilter(e.target.value)}
            className="sm:col-span-2 min-h-[40px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-bold outline-none"
          >
            <option value="all">{isAr ? 'كل التصنيفات' : 'Toutes natures'}</option>
            {OPEN_EXPENSE_NATURE_ORDER.map((nat) => (
              <option key={nat} value={nat}>
                {isAr ? OPEN_EXPENSE_NATURES[nat].titleAr : OPEN_EXPENSE_NATURES[nat].titleFr}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums pt-0.5">
          <div className="flex items-center gap-2">
            <span>
              {isAr
                ? `عدد العمليات المعروضة: ${filteredExpenses.length}`
                : `${filteredExpenses.length} opération(s) affichée(s)`}
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  playTapSound();
                  setSearchQuery('');
                  setPeriodFilter('all');
                  setAccountFilter('all');
                  setTypeFilter('all');
                  setNatureFilter('all');
                }}
                className="font-sans text-[11px] font-extrabold text-teal-700 dark:text-emerald-400 hover:underline cursor-pointer"
              >
                {isAr ? 'إعادة تعيين' : 'Réinitialiser'}
              </button>
            )}
          </div>
          <span className="font-black text-slate-800 dark:text-slate-200">
            {isAr ? 'المجموع:' : 'Total :'} {formatMAD(filteredTotal, lang)}
          </span>
        </div>
      </div>

      {/* Chronological Day-Grouped Ledger */}
      {groupedByDay.length === 0 ? (
        <div className="rounded-3xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-10 text-center space-y-2">
          <Wallet className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-sm font-extrabold text-slate-700 dark:text-slate-200">
            {isAr ? 'لا توجد عمليات مطابقة في اليومية المالية' : 'Aucune opération trouvée dans le journal'}
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {groupedByDay.map((group) => (
            <div
              key={group.date}
              className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 overflow-hidden"
            >
              {/* Day Header */}
              <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span className="text-xs font-black font-mono tabular-nums text-slate-900 dark:text-white">
                    {group.date}
                  </span>
                  {formatDayHeaderLabel(group.date) && (
                    <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                      · {formatDayHeaderLabel(group.date)}
                    </span>
                  )}
                  {group.date === todayStr && (
                    <span className="text-[10.5px] font-extrabold text-teal-700 dark:text-emerald-400">
                      · {isAr ? 'اليوم' : "Aujourd'hui"}
                    </span>
                  )}
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    ({group.items.length})
                  </span>
                </div>
                <span className="text-xs sm:text-sm font-black font-mono tabular-nums text-slate-900 dark:text-white shrink-0">
                  -{formatMAD(group.total, lang)}
                </span>
              </div>

              {/* Day Rows */}
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {group.items.map((exp) => {
                  const linked = itemById.get(exp.itemId);
                  const natKey = resolveExpenseNature(exp, currentBudget.items);
                  const natMeta = getExpenseNatureMeta(natKey, categoriesMeta, lang, exp.customNatureLabel);
                  const runningAfter = runningBalanceByExpenseId.get(exp.id);

                  return (
                    <div
                      key={exp.id}
                      className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/35"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                            {exp.description || linked?.name || (isAr ? 'مصروف' : 'Dépense')}
                          </span>
                          <span className="text-[10.5px] font-bold text-teal-700 dark:text-emerald-400">
                            {natMeta.shortLabel}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                          {exp.time ? `${exp.time} · ` : ''}
                          {getPaymentSourceLabel(exp.paymentSource, lang, true)}
                          {linked ? ` · ${linked.name}` : ''}
                          {linked?.expenseType === 'fixed'
                            ? isAr
                              ? ' · ثابت'
                              : ' · Fixe'
                            : isAr
                            ? ' · متغير'
                            : ' · Variable'}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <div className="text-end">
                          <p className="text-xs sm:text-sm font-black font-mono tabular-nums text-rose-600 dark:text-rose-400">
                            -{formatMAD(exp.amount, lang)}
                          </p>
                          {runningAfter !== undefined && (
                            <p className="text-[10px] font-mono tabular-nums text-slate-400">
                              {isAr ? 'الرصيد:' : 'Solde :'} {formatMAD(runningAfter, lang)}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => onEditExpense(exp)}
                          aria-label={isAr ? 'تعديل' : 'Modifier'}
                          className="no-print w-8 h-8 rounded-lg text-slate-400 hover:text-teal-700 flex items-center justify-center cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteExpense(exp.id)}
                          aria-label={isAr ? 'حذف' : 'Supprimer'}
                          className="no-print w-8 h-8 rounded-lg text-slate-400 hover:text-rose-600 flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
