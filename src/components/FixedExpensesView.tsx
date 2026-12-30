import React, { useMemo, useState } from 'react';
import {
  Pin,
  CheckCircle2,
  Circle,
  Plus,
  Pencil,
  Trash2,
  CalendarClock,
  Receipt,
  Settings,
  AlertTriangle,
  Wallet,
} from 'lucide-react';
import {
  MonthBudget,
  BudgetItem,
  DailyExpense,
  PaymentAccountSource,
  ExpenseNatureCategory,
  ExpenseLocation,
} from '../types/budget';
import { Language } from '../i18n/translations';
import {
  formatMAD,
  formatToDateStr,
  calculateItemSpent,
  calculateFixedAllocated,
  calculateFixedSpent,
  getMonthLabel,
  getPaymentSourceLabel,
  resolveExpenseWeekNumber,
  PAYMENT_ACCOUNT_ORDER,
  PAYMENT_ACCOUNT_META,
  suggestNatureForEnvelope,
} from '../utils/budgetUtils';
import { playTapSound, playSuccessSound } from '../services/audioService';

interface FixedExpensesViewProps {
  currentBudget: MonthBudget;
  autoRecordFixedEnabled: boolean;
  onToggleItemPaid: (itemId: string, targetMonthId?: string, silent?: boolean) => void;
  onOpenAddFixedEnvelope: () => void;
  onOpenEditItem: (item: BudgetItem) => void;
  onDeleteItem: (itemId: string) => void;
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
  onOpenAutoFixedModal: () => void;
  lang: Language;
}

export const FixedExpensesView: React.FC<FixedExpensesViewProps> = ({
  currentBudget,
  autoRecordFixedEnabled,
  onToggleItemPaid,
  onOpenAddFixedEnvelope,
  onOpenEditItem,
  onDeleteItem,
  onAddExpense,
  onDeleteExpense,
  onEditExpense,
  onOpenAutoFixedModal,
  lang,
}) => {
  const isAr = lang === 'ar';
  const [filter, setFilter] = useState<'all' | 'unpaid' | 'paid'>('all');
  const [paySourceByItem, setPaySourceByItem] = useState<Record<string, PaymentAccountSource>>({});

  const fixedItems = useMemo(
    () =>
      (currentBudget.items || [])
        .filter((it) => it.expenseType === 'fixed')
        .sort((a, b) => (a.dueDay || 31) - (b.dueDay || 31)),
    [currentBudget.items]
  );

  const fixedIds = useMemo(() => new Set(fixedItems.map((i) => i.id)), [fixedItems]);

  const fixedExpensesLog = useMemo(
    () =>
      (currentBudget.expenses || [])
        .filter((e) => fixedIds.has(e.itemId))
        .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)),
    [currentBudget.expenses, fixedIds]
  );

  const totalFixedAllocated = useMemo(
    () => calculateFixedAllocated(currentBudget.items),
    [currentBudget.items]
  );
  const totalFixedSpent = useMemo(
    () => calculateFixedSpent(currentBudget.items, currentBudget.expenses),
    [currentBudget.items, currentBudget.expenses]
  );

  const paidItemsCount = useMemo(
    () =>
      fixedItems.filter((it) => {
        const spent = calculateItemSpent(it.id, currentBudget.expenses);
        return it.isPaid || (it.allocatedAmount > 0 && spent >= it.allocatedAmount);
      }).length,
    [fixedItems, currentBudget.expenses]
  );

  const unpaidReservedTotal = useMemo(
    () =>
      fixedItems.reduce((sum, it) => {
        const spent = calculateItemSpent(it.id, currentBudget.expenses);
        if (it.isPaid || spent >= it.allocatedAmount) return sum;
        return sum + Math.max(0, it.allocatedAmount - spent);
      }, 0),
    [fixedItems, currentBudget.expenses]
  );

  const salarySharePct =
    currentBudget.salary > 0 ? Math.round((totalFixedAllocated / currentBudget.salary) * 100) : 0;

  const filteredItems = useMemo(() => {
    return fixedItems.filter((it) => {
      const spent = calculateItemSpent(it.id, currentBudget.expenses);
      const done = Boolean(it.isPaid || (it.allocatedAmount > 0 && spent >= it.allocatedAmount));
      if (filter === 'paid') return done;
      if (filter === 'unpaid') return !done;
      return true;
    });
  }, [fixedItems, currentBudget.expenses, filter]);

  const handlePayFixedNow = (item: BudgetItem) => {
    const alreadySpent = calculateItemSpent(item.id, currentBudget.expenses);
    const remainingToPay = Math.max(0, Number((item.allocatedAmount - alreadySpent).toFixed(2)));
    const source = paySourceByItem[item.id] || 'attijari';
    const todayStr = formatToDateStr(new Date());
    const nowTime = new Date().toTimeString().slice(0, 5);

    if (remainingToPay > 0) {
      onAddExpense(
        item.id,
        remainingToPay,
        isAr ? `أداء ثابت: ${item.name}` : `Paiement fixe : ${item.name}`,
        todayStr,
        resolveExpenseWeekNumber(todayStr, currentBudget),
        nowTime,
        undefined,
        currentBudget.id,
        source,
        suggestNatureForEnvelope(item)
      );
      if (!item.isPaid) {
        onToggleItemPaid(item.id, currentBudget.id, true);
      }
    } else if (!item.isPaid) {
      onToggleItemPaid(item.id, currentBudget.id, false);
    } else {
      playSuccessSound();
    }
  };

  const todayNow = new Date();
  const isCurrentCalendarMonth =
    currentBudget.year === todayNow.getFullYear() &&
    currentBudget.month === todayNow.getMonth() + 1;
  const currentDayOfMonth = todayNow.getDate();

  return (
    <div className="space-y-5 pb-6">
      {/* Header Banner */}
      <div
        style={{ borderColor: 'var(--fin-border)' }}
        className="rounded-3xl bg-gradient-to-br from-[#0B1F2E] via-[#0F3946] to-[#0D4A45] text-white p-5 sm:p-6 border shadow-sm space-y-4 transition-colors duration-500"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2">
              <Pin className="w-5 h-5 text-emerald-300 shrink-0" />
              <h1 className="text-lg sm:text-xl font-black tracking-tight">
                {isAr ? 'المصاريف الثابتة والفواتير الشهرية' : 'Charges fixes & Factures mensuelles'}
              </h1>
            </div>
            <p className="text-xs text-slate-300">
              {getMonthLabel(currentBudget.year, currentBudget.month, lang)} ·{' '}
              {isAr
                ? `${fixedItems.length} التزامات ثابتة · تم أداء ${paidItemsCount} منها`
                : `${fixedItems.length} charges fixes · ${paidItemsCount} réglée(s)`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                playTapSound();
                onOpenAutoFixedModal();
              }}
              className="tactile-touch min-h-[42px] px-3.5 rounded-xl bg-white/12 hover:bg-white/20 border border-white/15 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Settings className="w-4 h-4 text-emerald-300" />
              <span>
                {isAr
                  ? autoRecordFixedEnabled
                    ? 'التسجيل التلقائي: مفعل'
                    : 'التسجيل التلقائي: متوقف'
                  : autoRecordFixedEnabled
                  ? 'Auto-fixe : actif'
                  : 'Auto-fixe : inactif'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                playTapSound();
                onOpenAddFixedEnvelope();
              }}
              className="tactile-touch min-h-[42px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{isAr ? 'إضافة مصروف ثابت' : 'Ajouter charge fixe'}</span>
            </button>
          </div>
        </div>

        {/* 4 Summary KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div className="rounded-2xl bg-white/10 border border-white/10 p-3">
            <span className="text-[11px] text-slate-300 block">
              {isAr ? 'إجمالي الثوابت المخصصة' : 'Total fixes alloué'}
            </span>
            <p className="text-base sm:text-lg font-black font-mono tabular-nums mt-0.5">
              {formatMAD(totalFixedAllocated, lang)}
            </p>
            <span className="text-[11px] text-emerald-300 font-mono tabular-nums">
              {salarySharePct}% {isAr ? 'من الأجرة' : 'du salaire'}
            </span>
          </div>

          <div className="rounded-2xl bg-white/10 border border-white/10 p-3">
            <span className="text-[11px] text-slate-300 block">
              {isAr ? 'المؤدى فعلياً' : 'Déjà payé'}
            </span>
            <p className="text-base sm:text-lg font-black font-mono tabular-nums text-emerald-300 mt-0.5">
              {formatMAD(totalFixedSpent, lang)}
            </p>
            <span className="text-[11px] text-slate-300 font-mono tabular-nums">
              {paidItemsCount}/{fixedItems.length} {isAr ? 'مكتمل' : 'réglées'}
            </span>
          </div>

          <div className="rounded-2xl bg-white/10 border border-white/10 p-3">
            <span className="text-[11px] text-slate-300 block">
              {isAr ? 'المتبقي المحجوز للأداء' : 'Reste à payer'}
            </span>
            <p
              className={`text-base sm:text-lg font-black font-mono tabular-nums mt-0.5 ${
                unpaidReservedTotal > 0 ? 'text-amber-300' : 'text-emerald-300'
              }`}
            >
              {formatMAD(unpaidReservedTotal, lang)}
            </p>
            <span className="text-[11px] text-slate-300">
              {unpaidReservedTotal > 0
                ? isAr
                  ? 'محمي قبل الصرف الحر'
                  : 'Réservé avant dépenses libres'
                : isAr
                ? 'تم تأمين كل الثوابت'
                : 'Tout est réglé'}
            </span>
          </div>

          <div className="rounded-2xl bg-white/10 border border-white/10 p-3">
            <span className="text-[11px] text-slate-300 block">
              {isAr ? 'المتاح بعد الثوابت' : 'Disponible après fixes'}
            </span>
            <p className="text-base sm:text-lg font-black font-mono tabular-nums mt-0.5">
              {formatMAD(Math.max(0, currentBudget.salary - totalFixedAllocated), lang)}
            </p>
            <span className="text-[11px] text-slate-300">
              {isAr ? 'للمتغيرات والادخار' : 'Pour variables & épargne'}
            </span>
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1 p-1 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800">
          {[
            { id: 'all' as const, label: isAr ? `الكل (${fixedItems.length})` : `Toutes (${fixedItems.length})` },
            {
              id: 'unpaid' as const,
              label: isAr
                ? `غير مؤداة (${fixedItems.length - paidItemsCount})`
                : `À payer (${fixedItems.length - paidItemsCount})`,
            },
            { id: 'paid' as const, label: isAr ? `مؤداة (${paidItemsCount})` : `Payées (${paidItemsCount})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                playTapSound();
                setFilter(tab.id);
              }}
              className={`min-h-[38px] px-3.5 rounded-xl text-xs font-extrabold transition-colors cursor-pointer ${
                filter === tab.id
                  ? 'bg-teal-700 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {unpaidReservedTotal > 0 && (
          <div className="flex items-center gap-1.5 text-xs font-bold text-amber-700 dark:text-amber-300">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span className="font-mono tabular-nums">
              {isAr
                ? `يُنصح بحجز ${formatMAD(unpaidReservedTotal, lang)} حتى إتمام جميع الفواتير`
                : `Gardez ${formatMAD(unpaidReservedTotal, lang)} réservés pour vos échéances`}
            </span>
          </div>
        )}
      </div>

      {/* Fixed Envelopes List */}
      {filteredItems.length === 0 ? (
        <div className="rounded-3xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-10 text-center space-y-2">
          <Wallet className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-sm font-extrabold text-slate-700 dark:text-slate-200">
            {fixedItems.length === 0
              ? isAr
                ? 'لا توجد مصاريف ثابتة مسجلة في هذا الشهر بعد'
                : 'Aucune charge fixe enregistrée ce mois'
              : isAr
              ? 'لا توجد عناصر تطابق هذا التصفية'
              : 'Aucun élément pour ce filtre'}
          </p>
          {fixedItems.length === 0 && (
            <button
              type="button"
              onClick={onOpenAddFixedEnvelope}
              className="min-h-[42px] px-4 rounded-xl bg-teal-700 hover:bg-teal-600 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer mt-2"
            >
              <Plus className="w-4 h-4" />
              <span>{isAr ? 'إضافة أول مصروف ثابت' : 'Créer une charge fixe'}</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {filteredItems.map((item) => {
            const spent = calculateItemSpent(item.id, currentBudget.expenses);
            const remaining = Number((item.allocatedAmount - spent).toFixed(2));
            const isSettled = Boolean(
              item.isPaid || (item.allocatedAmount > 0 && spent >= item.allocatedAmount)
            );
            const pct =
              item.allocatedAmount > 0
                ? Math.min(100, Math.round((spent / item.allocatedAmount) * 100))
                : isSettled
                ? 100
                : 0;
            const selectedAccount = paySourceByItem[item.id] || 'attijari';

            return (
              <div
                key={item.id}
                className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-4 space-y-3 shadow-2xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <button
                      type="button"
                      onClick={() => {
                        playTapSound();
                        onToggleItemPaid(item.id);
                      }}
                      title={isAr ? 'تبديل حالة الأداء' : 'Changer statut payé'}
                      className={`mt-0.5 w-6 h-6 rounded-lg flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                        isSettled
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-slate-400 hover:text-teal-600'
                      }`}
                    >
                      {isSettled ? (
                        <CheckCircle2 className="w-5 h-5" />
                      ) : (
                        <Circle className="w-5 h-5" />
                      )}
                    </button>
                    <div className="min-w-0">
                      <h3
                        className={`text-sm font-extrabold truncate ${
                          isSettled
                            ? 'text-slate-500 dark:text-slate-400 line-through'
                            : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        {item.name}
                      </h3>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {item.dueDay ? (
                          <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                            <CalendarClock className="w-3 h-3 text-teal-600 dark:text-emerald-400" />
                            <span>
                              {isAr ? `يوم الاستحقاق: ${item.dueDay}` : `Échéance : J${item.dueDay}`}
                            </span>
                          </span>
                        ) : (
                          <span>{isAr ? 'التزام شهري ثابت' : 'Charge fixe'}</span>
                        )}
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            isSettled
                              ? 'font-bold text-emerald-700 dark:text-emerald-400'
                              : isCurrentCalendarMonth && item.dueDay && item.dueDay < currentDayOfMonth
                              ? 'font-bold text-rose-600 dark:text-rose-400'
                              : 'font-bold text-amber-700 dark:text-amber-300'
                          }
                        >
                          {isSettled
                            ? isAr
                              ? 'مؤدى'
                              : 'Payé'
                            : isCurrentCalendarMonth && item.dueDay
                            ? item.dueDay === currentDayOfMonth
                              ? isAr
                                ? 'مستحق اليوم'
                                : "Échéance aujourd'hui"
                              : item.dueDay < currentDayOfMonth
                              ? isAr
                                ? `متأخر بـ ${currentDayOfMonth - item.dueDay} يوم`
                                : `En retard (${currentDayOfMonth - item.dueDay}j)`
                              : isAr
                              ? `بعد ${item.dueDay - currentDayOfMonth} يوم`
                              : `Dans ${item.dueDay - currentDayOfMonth}j`
                            : isAr
                            ? 'في انتظار الأداء'
                            : 'En attente'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        playTapSound();
                        onOpenEditItem(item);
                      }}
                      aria-label={isAr ? 'تعديل' : 'Modifier'}
                      className="w-9 h-9 rounded-xl text-slate-400 hover:text-teal-700 dark:hover:text-emerald-400 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        playTapSound();
                        onDeleteItem(item.id);
                      }}
                      aria-label={isAr ? 'حذف' : 'Supprimer'}
                      className="w-9 h-9 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Financial Figures */}
                <div className="flex items-baseline justify-between gap-2 text-xs font-mono tabular-nums">
                  <div>
                    <span className="text-slate-500 dark:text-slate-400 font-sans">
                      {isAr ? 'المخصص: ' : 'Alloué : '}
                    </span>
                    <strong className="text-sm font-black text-slate-900 dark:text-white">
                      {formatMAD(item.allocatedAmount, lang)}
                    </strong>
                  </div>
                  <div
                    className={
                      remaining < 0
                        ? 'text-rose-600 dark:text-rose-400 font-bold'
                        : 'text-slate-600 dark:text-slate-300 font-bold'
                    }
                  >
                    {isAr ? 'المصروف: ' : 'Payé : '}
                    {formatMAD(spent, lang)}
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      remaining < 0
                        ? 'bg-rose-500'
                        : isSettled
                        ? 'bg-emerald-600'
                        : 'bg-teal-600'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>

                {/* Quick 1-Tap Pay & Record Expense */}
                {!isSettled && (
                  <div className="pt-1 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 dark:border-slate-800">
                    <div className="flex items-center gap-1">
                      {PAYMENT_ACCOUNT_ORDER.map((acc) => (
                        <button
                          key={acc}
                          type="button"
                          onClick={() =>
                            setPaySourceByItem((prev) => ({ ...prev, [item.id]: acc }))
                          }
                          className={`min-h-[32px] px-2 rounded-lg text-[10.5px] font-bold border transition-colors cursor-pointer ${
                            selectedAccount === acc
                              ? 'bg-teal-700 border-teal-700 text-white'
                              : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {acc === 'especes' ? (isAr ? 'نقدي' : 'Cash') : PAYMENT_ACCOUNT_META[acc].shortFr}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => handlePayFixedNow(item)}
                      className="tactile-touch min-h-[38px] px-3.5 rounded-xl bg-teal-700 hover:bg-teal-600 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>
                        {isAr
                          ? `أداء وتسجيل (${formatMAD(Math.max(0, remaining), lang)})`
                          : `Payer (${formatMAD(Math.max(0, remaining), lang)})`}
                      </span>
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Fixed Expenses Logged This Month */}
      <div className="rounded-3xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Receipt className="w-4 h-4 text-teal-700 dark:text-emerald-400" />
            <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
              {isAr ? 'سجل أداء المصاريف الثابتة هذا الشهر' : 'Historique des paiements fixes'}
            </h2>
          </div>
          <span className="text-xs font-mono tabular-nums font-bold text-slate-500 dark:text-slate-400">
            {fixedExpensesLog.length} {isAr ? 'عملية' : 'op.'}
          </span>
        </div>

        {fixedExpensesLog.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
            {isAr
              ? 'لم يتم تسجيل أي عملية أداء لمصروف ثابت خلال هذا الشهر بعد.'
              : 'Aucun paiement fixe enregistré ce mois-ci.'}
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {fixedExpensesLog.map((exp) => {
              const linked = fixedItems.find((i) => i.id === exp.itemId);
              return (
                <div
                  key={exp.id}
                  className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                >
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                      {exp.description || linked?.name}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      {exp.date}
                      {exp.time ? ` · ${exp.time}` : ''} ·{' '}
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
