import React, { useMemo, useState } from 'react';
import {
  Activity,
  Plus,
  Pencil,
  Trash2,
  Search,
  Layers,
  Receipt,
  TrendingUp,
} from 'lucide-react';
import {
  MonthBudget,
  BudgetItem,
  CategoryMeta,
  DailyExpense,
  PaymentAccountSource,
  ExpenseNatureCategory,
  ExpenseLocation,
  OPEN_EXPENSE_NATURES,
  OPEN_EXPENSE_NATURE_ORDER,
} from '../types/budget';
import { Language } from '../i18n/translations';
import {
  formatMAD,
  formatToDateStr,
  calculateItemSpent,
  calculateVariableAllocated,
  calculateVariableSpent,
  getMonthLabel,
  getPaymentSourceLabel,
  getFinancialCountdown,
  resolveExpenseWeekNumber,
  resolveExpenseNature,
  getExpenseNatureMeta,
  parseExpenseAmountInput,
  PAYMENT_ACCOUNT_ORDER,
  PAYMENT_ACCOUNT_META,
  toWesternDigits,
} from '../utils/budgetUtils';
import { playTapSound } from '../services/audioService';

interface VariableExpensesViewProps {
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
  onEditExpense: (expense: DailyExpense) => void;
  onOpenAddVariableEnvelope: () => void;
  onOpenEditItem: (item: BudgetItem) => void;
  lang: Language;
}

export const VariableExpensesView: React.FC<VariableExpensesViewProps> = ({
  currentBudget,
  categoriesMeta,
  onAddExpense,
  onDeleteExpense,
  onEditExpense,
  onOpenAddVariableEnvelope,
  onOpenEditItem,
  lang,
}) => {
  const isAr = lang === 'ar';

  const [quickDesc, setQuickDesc] = useState('');
  const [quickAmount, setQuickAmount] = useState('');
  const [quickEnvelopeId, setQuickEnvelopeId] = useState('');
  const [quickNature, setQuickNature] = useState<ExpenseNatureCategory>('food');
  const [quickAccount, setQuickAccount] = useState<PaymentAccountSource>('especes');

  const [searchQuery, setSearchQuery] = useState('');
  const [filterAccount, setFilterAccount] = useState<'all' | PaymentAccountSource>('all');
  const [filterNature, setFilterNature] = useState<string>('all');

  const variableItems = useMemo(
    () => (currentBudget.items || []).filter((it) => it.expenseType !== 'fixed'),
    [currentBudget.items]
  );

  const fixedIds = useMemo(
    () => new Set((currentBudget.items || []).filter((i) => i.expenseType === 'fixed').map((i) => i.id)),
    [currentBudget.items]
  );

  const variableExpenses = useMemo(
    () =>
      (currentBudget.expenses || [])
        .filter((e) => !e.itemId || !fixedIds.has(e.itemId))
        .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)),
    [currentBudget.expenses, fixedIds]
  );

  const totalVarAllocated = useMemo(
    () => calculateVariableAllocated(currentBudget.items),
    [currentBudget.items]
  );
  const totalVarSpent = useMemo(
    () => calculateVariableSpent(currentBudget.items, currentBudget.expenses),
    [currentBudget.items, currentBudget.expenses]
  );
  const varRemaining = Number((totalVarAllocated - totalVarSpent).toFixed(2));

  const countdown = useMemo(
    () => getFinancialCountdown(currentBudget, lang),
    [currentBudget, lang]
  );
  const daysElapsed = Math.max(1, countdown.totalDaysInMonth - countdown.daysRemainingInMonth);
  const dailyVarBurn = Number((totalVarSpent / daysElapsed).toFixed(2));
  const safeDailyVar = Number(
    (Math.max(0, varRemaining) / Math.max(1, countdown.daysRemainingInMonth + 1)).toFixed(2)
  );

  const natureBreakdown = useMemo(() => {
    const map = new Map<string, { id: string; label: string; amount: number; count: number; barClass: string }>();
    variableExpenses.forEach((exp) => {
      const nature = resolveExpenseNature(exp, currentBudget.items);
      const meta = getExpenseNatureMeta(nature, categoriesMeta, lang, exp.customNatureLabel);
      const cur = map.get(nature) || {
        id: nature,
        label: meta.shortLabel,
        amount: 0,
        count: 0,
        barClass: meta.barClass,
      };
      cur.amount = Number((cur.amount + (Number(exp.amount) || 0)).toFixed(2));
      cur.count += 1;
      map.set(nature, cur);
    });
    return Array.from(map.values()).sort((a, b) => b.amount - a.amount);
  }, [variableExpenses, currentBudget.items, categoriesMeta, lang]);

  const filteredExpenses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return variableExpenses.filter((exp) => {
      if (filterAccount !== 'all' && (exp.paymentSource || 'especes') !== filterAccount) return false;
      const nature = resolveExpenseNature(exp, currentBudget.items);
      if (filterNature !== 'all' && nature !== filterNature) return false;
      if (!q) return true;
      const env = currentBudget.items.find((i) => i.id === exp.itemId);
      return (
        (exp.description || '').toLowerCase().includes(q) ||
        (env?.name || '').toLowerCase().includes(q)
      );
    });
  }, [variableExpenses, searchQuery, filterAccount, filterNature, currentBudget.items]);

  const handleQuickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseExpenseAmountInput(quickAmount);
    if (val === null || val <= 0) return;
    const todayStr = formatToDateStr(new Date());
    const nowTime = new Date().toTimeString().slice(0, 5);
    const chosenItem = variableItems.find((i) => i.id === quickEnvelopeId);
    const desc =
      toWesternDigits(quickDesc.trim()) ||
      chosenItem?.name ||
      (isAr ? 'مصروف متغير' : 'Dépense variable');

    onAddExpense(
      chosenItem ? chosenItem.id : '',
      val,
      desc,
      todayStr,
      resolveExpenseWeekNumber(todayStr, currentBudget),
      nowTime,
      undefined,
      currentBudget.id,
      quickAccount,
      quickNature
    );
    setQuickDesc('');
    setQuickAmount('');
  };

  return (
    <div className="space-y-5 pb-6">
      {/* Header Summary */}
      <div className="rounded-3xl bg-gradient-to-br from-[#0B1F2E] via-[#123845] to-[#0C4A47] text-white p-5 sm:p-6 border border-teal-500/25 shadow-sm space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Activity className="w-5 h-5 text-emerald-300 shrink-0" />
              <h1 className="text-lg sm:text-xl font-black tracking-tight">
                {isAr ? 'المصاريف المتغيرة واليومية' : 'Dépenses variables & quotidiennes'}
              </h1>
            </div>
            <p className="text-xs text-slate-300">
              {getMonthLabel(currentBudget.year, currentBudget.month, lang)} ·{' '}
              {isAr
                ? `${variableItems.length} أظرفة متغيرة · ${variableExpenses.length} عملية مسجلة`
                : `${variableItems.length} enveloppes variables · ${variableExpenses.length} opérations`}
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              playTapSound();
              onOpenAddVariableEnvelope();
            }}
            className="tactile-touch min-h-[42px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{isAr ? 'إضافة ظرف متغير' : 'Ajouter enveloppe variable'}</span>
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div className="rounded-2xl bg-white/10 border border-white/10 p-3">
            <span className="text-[11px] text-slate-300 block">
              {isAr ? 'سقف المتغيرات المخصص' : 'Budget variable alloué'}
            </span>
            <p className="text-base sm:text-lg font-black font-mono tabular-nums mt-0.5">
              {formatMAD(totalVarAllocated, lang)}
            </p>
            <span className="text-[11px] text-slate-300">
              {isAr ? 'يشمل التغذية واليوميات' : 'Alimentation, loisirs, etc.'}
            </span>
          </div>

          <div className="rounded-2xl bg-white/10 border border-white/10 p-3">
            <span className="text-[11px] text-slate-300 block">
              {isAr ? 'المصروف المتغير الفعلي' : 'Dépensé (variable)'}
            </span>
            <p className="text-base sm:text-lg font-black font-mono tabular-nums text-amber-300 mt-0.5">
              {formatMAD(totalVarSpent, lang)}
            </p>
            <span className="text-[11px] text-slate-300 font-mono tabular-nums">
              {totalVarAllocated > 0 ? Math.round((totalVarSpent / totalVarAllocated) * 100) : 0}%{' '}
              {isAr ? 'مستهلَك' : 'consommé'}
            </span>
          </div>

          <div className="rounded-2xl bg-white/10 border border-white/10 p-3">
            <span className="text-[11px] text-slate-300 block">
              {isAr ? 'المتبقي للمصاريف المتغيرة' : 'Reste variable'}
            </span>
            <p
              className={`text-base sm:text-lg font-black font-mono tabular-nums mt-0.5 ${
                varRemaining >= 0 ? 'text-emerald-300' : 'text-rose-300'
              }`}
            >
              {formatMAD(varRemaining, lang)}
            </p>
            <span className="text-[11px] text-slate-300 font-mono tabular-nums">
              {isAr ? `آمن: ${formatMAD(safeDailyVar, lang)}/يوم` : `Sûr : ${formatMAD(safeDailyVar, lang)}/j`}
            </span>
          </div>

          <div className="rounded-2xl bg-white/10 border border-white/10 p-3">
            <span className="text-[11px] text-slate-300 block">
              {isAr ? 'وتيرة الصرف المتغير' : 'Rythme quotidien'}
            </span>
            <p className="text-base sm:text-lg font-black font-mono tabular-nums mt-0.5">
              {formatMAD(dailyVarBurn, lang)}
            </p>
            <span className="text-[11px] text-slate-300 font-mono tabular-nums">
              {isAr ? `متوسط آخر ${daysElapsed} يوم` : `Moyenne sur ${daysElapsed} j`}
            </span>
          </div>
        </div>
      </div>

      {/* Inline Quick Variable Expense Logger */}
      <form
        onSubmit={handleQuickAdd}
        className="rounded-3xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-4 space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <Plus className="w-4 h-4 text-teal-700 dark:text-emerald-400" />
            <span>{isAr ? 'تسجيل مصروف متغير سريع' : 'Enregistrer une dépense variable'}</span>
          </h2>
          <div className="flex items-center gap-1">
            {PAYMENT_ACCOUNT_ORDER.map((acc) => (
              <button
                key={acc}
                type="button"
                onClick={() => setQuickAccount(acc)}
                className={`min-h-[30px] px-2.5 rounded-lg text-[10.5px] font-bold border cursor-pointer transition-colors ${
                  quickAccount === acc
                    ? 'bg-teal-700 border-teal-700 text-white'
                    : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                {acc === 'especes' ? (isAr ? 'نقدي' : 'Cash') : PAYMENT_ACCOUNT_META[acc].shortFr}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
          <input
            type="text"
            value={quickDesc}
            onChange={(e) => setQuickDesc(toWesternDigits(e.target.value))}
            placeholder={isAr ? 'وصف المصروف المتغير (مثلاً: قهوة، خضار، طاكسي...)' : 'Description...'}
            className="sm:col-span-4 min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1422] text-xs font-bold text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-teal-500"
          />
          <input
            type="text"
            inputMode="decimal"
            value={quickAmount}
            onChange={(e) => setQuickAmount(toWesternDigits(e.target.value))}
            placeholder={isAr ? 'المبلغ (د.م)' : 'Montant (MAD)'}
            className="sm:col-span-2 min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1422] text-xs font-mono tabular-nums font-black text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-teal-500"
          />
          <select
            value={quickEnvelopeId}
            onChange={(e) => setQuickEnvelopeId(e.target.value)}
            aria-label={isAr ? 'الظرف المتغير' : 'Enveloppe'}
            className="sm:col-span-2 min-h-[42px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1422] text-xs font-bold text-slate-900 dark:text-white outline-none"
          >
            <option value="">{isAr ? 'مباشر بدون ظرف' : 'Direct sans env.'}</option>
            {variableItems.map((it) => (
              <option key={it.id} value={it.id}>
                {it.name}
              </option>
            ))}
          </select>
          <select
            value={quickNature}
            onChange={(e) => setQuickNature(e.target.value)}
            aria-label={isAr ? 'الطبيعة' : 'Nature'}
            className="sm:col-span-2 min-h-[42px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1422] text-xs font-bold text-slate-900 dark:text-white outline-none"
          >
            {OPEN_EXPENSE_NATURE_ORDER.map((k) => (
              <option key={k} value={k}>
                {isAr ? OPEN_EXPENSE_NATURES[k].shortAr : OPEN_EXPENSE_NATURES[k].shortFr}
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={!quickAmount.trim()}
            className="tactile-touch sm:col-span-2 min-h-[42px] px-4 rounded-xl bg-teal-700 hover:bg-teal-600 disabled:opacity-40 text-white text-xs font-extrabold cursor-pointer"
          >
            {isAr ? 'تسجيل' : 'Ajouter'}
          </button>
        </div>
      </form>

      {/* Two-Column Breakdown: Variable Envelopes & Nature Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Variable Envelopes */}
        <div className="lg:col-span-7 rounded-3xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <Layers className="w-4 h-4 text-teal-700 dark:text-emerald-400" />
              <span>{isAr ? 'أظرفة المصاريف المتغيرة' : 'Enveloppes variables'}</span>
            </h2>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {variableItems.length}
            </span>
          </div>

          <div className="space-y-2.5">
            {variableItems.map((item) => {
              const spent = calculateItemSpent(item.id, currentBudget.expenses);
              const rem = Number((item.allocatedAmount - spent).toFixed(2));
              const pct =
                item.allocatedAmount > 0
                  ? Math.min(100, Math.round((spent / item.allocatedAmount) * 100))
                  : 0;
              return (
                <div
                  key={item.id}
                  className="p-3 rounded-2xl bg-slate-50/80 dark:bg-slate-900/50 border border-slate-200/80 dark:border-slate-800 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white truncate">
                      {item.name}
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`text-xs font-mono tabular-nums font-black ${
                          rem < 0
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-teal-700 dark:text-emerald-400'
                        }`}
                      >
                        {formatMAD(spent, lang)} / {formatMAD(item.allocatedAmount, lang)}
                      </span>
                      <button
                        type="button"
                        onClick={() => onOpenEditItem(item)}
                        aria-label={isAr ? 'تعديل' : 'Modifier'}
                        className="w-7 h-7 rounded-lg text-slate-400 hover:text-teal-700 flex items-center justify-center cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        rem < 0 ? 'bg-rose-500' : pct >= 80 ? 'bg-amber-500' : 'bg-teal-600'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Distribution by Nature */}
        <div className="lg:col-span-5 rounded-3xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-4 space-y-3">
          <h2 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-teal-700 dark:text-emerald-400" />
            <span>{isAr ? 'توزيع المتغيرات حسب الطبيعة' : 'Répartition par nature'}</span>
          </h2>
          {natureBreakdown.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-8 text-center">
              {isAr ? 'لا توجد مصاريف متغيرة مسجلة بعد' : 'Aucune dépense variable'}
            </p>
          ) : (
            <div className="space-y-2">
              {natureBreakdown.map((row) => {
                const share =
                  totalVarSpent > 0 ? Math.round((row.amount / totalVarSpent) * 100) : 0;
                const isActive = filterNature === row.id;
                return (
                  <button
                    key={row.id}
                    type="button"
                    onClick={() => {
                      playTapSound();
                      setFilterNature((prev) => (prev === row.id ? 'all' : row.id));
                    }}
                    className={`w-full text-start p-2 rounded-xl border transition-colors cursor-pointer space-y-1 ${
                      isActive
                        ? 'bg-teal-50/80 dark:bg-teal-950/40 border-teal-400 dark:border-teal-700'
                        : 'border-transparent hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-800 dark:text-slate-200">
                        {row.label}{' '}
                        <span className="text-slate-400 font-mono tabular-nums">({row.count})</span>
                      </span>
                      <span className="font-mono tabular-nums font-black text-slate-900 dark:text-white">
                        {formatMAD(row.amount, lang)} · {share}%
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${row.barClass}`}
                        style={{ width: `${Math.min(100, share)}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Filterable Variable Transactions Ledger */}
      <div className="rounded-3xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <Receipt className="w-4 h-4 text-teal-700 dark:text-emerald-400" />
            <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
              {isAr ? 'سجل المصاريف المتغيرة' : 'Journal des dépenses variables'}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:flex-initial">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={isAr ? 'بحث...' : 'Rechercher...'}
                className="w-full sm:w-44 min-h-[36px] ps-8 pe-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1422] text-xs font-semibold outline-none"
              />
            </div>

            <select
              value={filterAccount}
              onChange={(e) => setFilterAccount(e.target.value as 'all' | PaymentAccountSource)}
              className="min-h-[36px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1422] text-xs font-bold outline-none"
            >
              <option value="all">{isAr ? 'كل الحسابات' : 'Tous comptes'}</option>
              {PAYMENT_ACCOUNT_ORDER.map((acc) => (
                <option key={acc} value={acc}>
                  {getPaymentSourceLabel(acc, lang, true)}
                </option>
              ))}
            </select>

            <select
              value={filterNature}
              onChange={(e) => setFilterNature(e.target.value)}
              className="min-h-[36px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1422] text-xs font-bold outline-none"
            >
              <option value="all">{isAr ? 'كل التصنيفات' : 'Toutes natures'}</option>
              {OPEN_EXPENSE_NATURE_ORDER.map((k) => (
                <option key={k} value={k}>
                  {isAr ? OPEN_EXPENSE_NATURES[k].shortAr : OPEN_EXPENSE_NATURES[k].shortFr}
                </option>
              ))}
            </select>

            {(searchQuery.trim() !== '' || filterAccount !== 'all' || filterNature !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  playTapSound();
                  setSearchQuery('');
                  setFilterAccount('all');
                  setFilterNature('all');
                }}
                className="min-h-[36px] px-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                {isAr ? 'مسح التصفية' : 'Réinitialiser'}
              </button>
            )}
          </div>
        </div>

        {filteredExpenses.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
            {isAr ? 'لا توجد مصاريف متغيرة مطابقة للبحث.' : 'Aucune dépense variable trouvée.'}
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filteredExpenses.map((exp) => {
              const linked = currentBudget.items.find((i) => i.id === exp.itemId);
              const natureMeta = getExpenseNatureMeta(
                resolveExpenseNature(exp, currentBudget.items),
                categoriesMeta,
                lang,
                exp.customNatureLabel
              );
              return (
                <div
                  key={exp.id}
                  className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                >
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                      {exp.description || linked?.name || natureMeta.shortLabel}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
                      {exp.date}
                      {exp.time ? ` · ${exp.time}` : ''} · {natureMeta.shortLabel} ·{' '}
                      {getPaymentSourceLabel(exp.paymentSource, lang, true)}
                      {linked ? ` · ${linked.name}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-xs sm:text-sm font-black font-mono tabular-nums text-slate-900 dark:text-white">
                      {formatMAD(exp.amount, lang)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onEditExpense(exp)}
                      aria-label={isAr ? 'تعديل' : 'Modifier'}
                      className="w-8 h-8 rounded-lg text-slate-400 hover:text-teal-700 flex items-center justify-center cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteExpense(exp.id)}
                      aria-label={isAr ? 'حذف' : 'Supprimer'}
                      className="w-8 h-8 rounded-lg text-slate-400 hover:text-rose-600 flex items-center justify-center cursor-pointer"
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
    </div>
  );
};
