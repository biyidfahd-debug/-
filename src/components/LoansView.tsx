import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Landmark,
  HandCoins,
  ArrowUpRight,
  ArrowDownLeft,
  Plus,
  CheckCircle2,
  Circle,
  CalendarClock,
  Pencil,
  Trash2,
  CreditCard,
  Check,
} from 'lucide-react';
import {
  MonthBudget,
  BudgetItem,
  PaymentAccountSource,
  ExpenseNatureCategory,
  ExpenseLocation,
} from '../types/budget';
import {
  PersonalLoan,
  STORAGE_KEYS_NEW,
  LOANS_UPDATED_EVENT,
  BACKUP_RESTORED_EVENT,
  loadStored,
  saveStored,
} from '../types/newFeatures';
import { Language } from '../i18n/translations';
import {
  formatMAD,
  formatToDateStr,
  calculateItemSpent,
  getMonthLabel,
  resolveExpenseWeekNumber,
  parseExpenseAmountInput,
  PAYMENT_ACCOUNT_ORDER,
  PAYMENT_ACCOUNT_META,
  toWesternDigits,
} from '../utils/budgetUtils';
import { playTapSound, playSuccessSound } from '../services/audioService';

interface LoansViewProps {
  currentBudget: MonthBudget;
  onToggleItemPaid: (itemId: string, targetMonthId?: string, silent?: boolean) => void;
  onOpenAddLoanEnvelope: () => void;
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
  lang: Language;
}

const SAVINGS_EXCLUDE_REGEX = /ادخار|شياطة|توفير|حصالة|épargne|epargne|savings|cagnotte|طوارئ|urgence/i;
const CREDIT_HINT_REGEX = /قرض|دين|سلف|قسط|بنك|تمويل|سيارة|سكن|تسهيل|crédit|credit|prêt|pret|dette|mensualité|banque|trait/i;

export const LoansView: React.FC<LoansViewProps> = ({
  currentBudget,
  onToggleItemPaid,
  onOpenAddLoanEnvelope,
  onOpenEditItem,
  onDeleteItem,
  onAddExpense,
  lang,
}) => {
  const isAr = lang === 'ar';

  const [personalLoans, setPersonalLoans] = useState<PersonalLoan[]>(() =>
    loadStored<PersonalLoan[]>(STORAGE_KEYS_NEW.loans, [])
  );
  const [direction, setDirection] = useState<'lent' | 'borrowed'>('borrowed');
  const [personName, setPersonName] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [note, setNote] = useState('');
  const [p2pFilter, setP2pFilter] = useState<'all' | 'active' | 'settled'>('all');
  const [partialInputs, setPartialInputs] = useState<Record<string, string>>({});
  const [paySourceByItem, setPaySourceByItem] = useState<Record<string, PaymentAccountSource>>({});
  const [p2pPaySourceByLoan, setP2pPaySourceByLoan] = useState<Record<string, PaymentAccountSource>>({});
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const syncLoans = () => {
      setPersonalLoans(loadStored<PersonalLoan[]>(STORAGE_KEYS_NEW.loans, []));
    };
    window.addEventListener(LOANS_UPDATED_EVENT, syncLoans);
    window.addEventListener(BACKUP_RESTORED_EVENT, syncLoans);
    window.addEventListener('storage', syncLoans);
    return () => {
      window.removeEventListener(LOANS_UPDATED_EVENT, syncLoans);
      window.removeEventListener(BACKUP_RESTORED_EVENT, syncLoans);
      window.removeEventListener('storage', syncLoans);
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const showToast = (msg: string) => {
    setFeedbackMsg(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setFeedbackMsg((prev) => (prev === msg ? null : prev));
      toastTimerRef.current = null;
    }, 3200);
  };

  const persistPersonalLoans = (next: PersonalLoan[]) => {
    setPersonalLoans(next);
    saveStored(STORAGE_KEYS_NEW.loans, next);
    try {
      window.dispatchEvent(new CustomEvent(LOANS_UPDATED_EVENT));
    } catch {}
  };

  // Monthly bank/credit envelopes from current month budget
  const creditEnvelopes = useMemo(() => {
    return (currentBudget.items || [])
      .filter((item) => {
        if (SAVINGS_EXCLUDE_REGEX.test(item.name)) return false;
        return item.category === 'debts_savings' || CREDIT_HINT_REGEX.test(item.name);
      })
      .sort((a, b) => (a.dueDay || 31) - (b.dueDay || 31));
  }, [currentBudget.items]);

  const totalMonthlyInstallments = useMemo(
    () => creditEnvelopes.reduce((sum, it) => sum + (Number(it.allocatedAmount) || 0), 0),
    [creditEnvelopes]
  );

  const totalPaidInstallments = useMemo(
    () =>
      creditEnvelopes.reduce((sum, it) => {
        const spent = calculateItemSpent(it.id, currentBudget.expenses);
        return sum + spent;
      }, 0),
    [creditEnvelopes, currentBudget.expenses]
  );

  const remainingUnpaidInstallments = useMemo(
    () =>
      creditEnvelopes.reduce((sum, it) => {
        const spent = calculateItemSpent(it.id, currentBudget.expenses);
        if (it.isPaid || spent >= it.allocatedAmount) return sum;
        return sum + Math.max(0, it.allocatedAmount - spent);
      }, 0),
    [creditEnvelopes, currentBudget.expenses]
  );

  const debtToIncomePct =
    currentBudget.salary > 0
      ? Math.round((totalMonthlyInstallments / currentBudget.salary) * 100)
      : 0;

  const totalLentRemaining = useMemo(
    () =>
      personalLoans
        .filter((l) => l.direction === 'lent' && !l.settled)
        .reduce((sum, l) => sum + Math.max(0, l.amount - l.paidAmount), 0),
    [personalLoans]
  );

  const totalBorrowedRemaining = useMemo(
    () =>
      personalLoans
        .filter((l) => l.direction === 'borrowed' && !l.settled)
        .reduce((sum, l) => sum + Math.max(0, l.amount - l.paidAmount), 0),
    [personalLoans]
  );

  const filteredPersonalLoans = useMemo(() => {
    return personalLoans.filter((l) => {
      if (p2pFilter === 'active') return !l.settled;
      if (p2pFilter === 'settled') return l.settled;
      return true;
    });
  }, [personalLoans, p2pFilter]);

  const handlePayInstallmentNow = (item: BudgetItem) => {
    const alreadySpent = calculateItemSpent(item.id, currentBudget.expenses);
    const dueNow = Math.max(0, Number((item.allocatedAmount - alreadySpent).toFixed(2)));
    const source = paySourceByItem[item.id] || 'attijari';
    const todayStr = formatToDateStr(new Date());
    const nowTime = new Date().toTimeString().slice(0, 5);

    if (dueNow > 0) {
      onAddExpense(
        item.id,
        dueNow,
        isAr ? `أداء قسط: ${item.name}` : `Échéance crédit : ${item.name}`,
        todayStr,
        resolveExpenseWeekNumber(todayStr, currentBudget),
        nowTime,
        undefined,
        currentBudget.id,
        source,
        'debts_savings'
      );
      if (!item.isPaid) {
        onToggleItemPaid(item.id, currentBudget.id, true);
      }
    } else if (!item.isPaid) {
      onToggleItemPaid(item.id, currentBudget.id, false);
    } else {
      playSuccessSound();
    }
    showToast(isAr ? `تم تسجيل أداء قسط «${item.name}»` : `Échéance « ${item.name} » payée`);
  };

  const handleAddPersonalLoan = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAmount = parseExpenseAmountInput(amountInput);
    if (!personName.trim() || parsedAmount === null || !Number.isFinite(parsedAmount) || parsedAmount <= 0) return;

    const newLoan: PersonalLoan = {
      id: `loan-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      direction,
      personName: personName.trim(),
      amount: Number(parsedAmount.toFixed(2)),
      paidAmount: 0,
      date: formatToDateStr(new Date()),
      dueDate: dueDate || undefined,
      note: note.trim() || undefined,
      settled: false,
    };

    playSuccessSound();
    persistPersonalLoans([newLoan, ...personalLoans]);
    setPersonName('');
    setAmountInput('');
    setDueDate('');
    setNote('');
    showToast(
      isAr ? 'تمت إضافة القرض الشخصي إلى السجل بنجاح' : 'Prêt personnel enregistré avec succès'
    );
  };

  const handleRecordP2PPayment = (loan: PersonalLoan, alsoDeductFromBudget: boolean) => {
    const remaining = Math.max(0, Number((loan.amount - loan.paidAmount).toFixed(2)));
    const raw = (partialInputs[loan.id] || '').trim();
    if (raw !== '') {
      const parsed = parseExpenseAmountInput(raw);
      if (parsed === null || !Number.isFinite(parsed) || parsed <= 0) {
        showToast(isAr ? 'يرجى إدخال مبلغ صحيح للدفع' : 'Veuillez saisir un montant valide');
        return;
      }
    }
    const parsed = raw ? parseExpenseAmountInput(raw) : remaining;
    const payVal = parsed !== null && Number.isFinite(parsed) && parsed > 0 ? Math.min(remaining, parsed) : remaining;
    if (payVal <= 0) return;

    const next = personalLoans.map((l) => {
      if (l.id !== loan.id) return l;
      const newPaid = Number((l.paidAmount + payVal).toFixed(2));
      return { ...l, paidAmount: newPaid, settled: newPaid >= l.amount - 0.01 };
    });

    persistPersonalLoans(next);
    setPartialInputs((prev) => ({ ...prev, [loan.id]: '' }));

    if (alsoDeductFromBudget && loan.direction === 'borrowed') {
      // Only link to an actual debt/credit envelope — never corrupt unrelated envelopes like Rent/Food
      const targetItem =
        creditEnvelopes[0] ||
        currentBudget.items.find(
          (i) => i.category === 'debts_savings' && !SAVINGS_EXCLUDE_REGEX.test(i.name)
        );
      const todayStr = formatToDateStr(new Date());
      const source = p2pPaySourceByLoan[loan.id] || 'especes';
      onAddExpense(
        targetItem ? targetItem.id : '',
        payVal,
        isAr ? `سداد سلف: ${loan.personName}` : `Remboursement prêt : ${loan.personName}`,
        todayStr,
        resolveExpenseWeekNumber(todayStr, currentBudget),
        new Date().toTimeString().slice(0, 5),
        undefined,
        currentBudget.id,
        source,
        'debts_savings'
      );
    } else {
      playSuccessSound();
    }
    showToast(
      isAr ? `تم تسجيل دفعة بقيمة ${formatMAD(payVal, lang)}` : `Paiement de ${formatMAD(payVal, lang)} enregistré`
    );
  };

  const handleDeletePersonalLoan = (id: string) => {
    playTapSound();
    persistPersonalLoans(personalLoans.filter((l) => l.id !== id));
  };

  return (
    <div className="space-y-5 pb-6">
      {/* Header Banner */}
      <div className="rounded-3xl bg-gradient-to-br from-[#172554] via-[#1E3A5F] to-[#0F4C5C] text-white p-5 sm:p-6 border border-sky-400/25 shadow-sm space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2">
              <Landmark className="w-5 h-5 text-amber-300 shrink-0" />
              <h1 className="text-lg sm:text-xl font-black tracking-tight">
                {isAr ? 'القروض والأقساط والسلف الشخصي' : 'Crédits, Mensualités & Prêts Personnels'}
              </h1>
            </div>
            <p className="text-xs text-slate-200">
              {getMonthLabel(currentBudget.year, currentBudget.month, lang)} ·{' '}
              {isAr
                ? `نسبة الأقساط الشهرية من الأجرة: ${debtToIncomePct}%`
                : `Taux d’endettement mensuel : ${debtToIncomePct}%`}
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              playTapSound();
              onOpenAddLoanEnvelope();
            }}
            className="tactile-touch min-h-[42px] px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{isAr ? 'إضافة ظرف قرض / قسط' : 'Ajouter mensualité crédit'}</span>
          </button>
        </div>

        {/* 4 Summary KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div className="rounded-2xl bg-white/10 border border-white/10 p-3">
            <span className="text-[11px] text-slate-200 block">
              {isAr ? 'إجمالي الأقساط الشهرية' : 'Mensualités totales'}
            </span>
            <p className="text-base sm:text-lg font-black font-mono tabular-nums mt-0.5">
              {formatMAD(totalMonthlyInstallments, lang)}
            </p>
            <span className="text-[11px] text-sky-200 font-mono tabular-nums">
              {creditEnvelopes.length} {isAr ? 'التزام بنكي/شهري' : 'crédit(s)'}
            </span>
          </div>

          <div className="rounded-2xl bg-white/10 border border-white/10 p-3">
            <span className="text-[11px] text-slate-200 block">
              {isAr ? 'المتبقي للأداء هذا الشهر' : 'Reste à payer ce mois'}
            </span>
            <p
              className={`text-base sm:text-lg font-black font-mono tabular-nums mt-0.5 ${
                remainingUnpaidInstallments > 0 ? 'text-amber-300' : 'text-emerald-300'
              }`}
            >
              {formatMAD(remainingUnpaidInstallments, lang)}
            </p>
            <span className="text-[11px] text-slate-200 font-mono tabular-nums">
              {isAr ? 'تم أداء:' : 'Payé :'} {formatMAD(totalPaidInstallments, lang)}
            </span>
          </div>

          <div className="rounded-2xl bg-white/10 border border-white/10 p-3">
            <span className="text-[11px] text-emerald-200 flex items-center gap-1">
              <ArrowUpRight className="w-3.5 h-3.5" />
              <span>{isAr ? 'سلف لي عند الناس' : 'Prêté (à recevoir)'}</span>
            </span>
            <p className="text-base sm:text-lg font-black font-mono tabular-nums text-emerald-300 mt-0.5">
              {formatMAD(totalLentRemaining, lang)}
            </p>
            <span className="text-[11px] text-slate-200">
              {isAr ? 'دفتر السلف الشخصي' : 'Carnet P2P'}
            </span>
          </div>

          <div className="rounded-2xl bg-white/10 border border-white/10 p-3">
            <span className="text-[11px] text-rose-200 flex items-center gap-1">
              <ArrowDownLeft className="w-3.5 h-3.5" />
              <span>{isAr ? 'سلف عليّ للناس' : 'Emprunté (à rendre)'}</span>
            </span>
            <p className="text-base sm:text-lg font-black font-mono tabular-nums text-rose-300 mt-0.5">
              {formatMAD(totalBorrowedRemaining, lang)}
            </p>
            <span className="text-[11px] text-slate-200">
              {isAr ? 'ديون شخصية نشطة' : 'Dettes actives'}
            </span>
          </div>
        </div>
      </div>

      {feedbackMsg && (
        <div className="px-4 py-2.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-xs font-bold text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{feedbackMsg}</span>
        </div>
      )}

      {/* Section 1: Monthly Credit & Debt Envelopes */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-teal-700 dark:text-emerald-400" />
            <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
              {isAr ? 'الأقساط والالتزامات البنكية الشهرية' : 'Mensualités bancaires & crédits du mois'}
            </h2>
          </div>
          <span className="text-xs font-mono tabular-nums font-bold text-slate-500 dark:text-slate-400">
            {creditEnvelopes.length}
          </span>
        </div>

        {creditEnvelopes.length === 0 ? (
          <div className="rounded-3xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-7 text-center space-y-2">
            <Landmark className="w-7 h-7 text-slate-400 mx-auto" />
            <p className="text-sm font-extrabold text-slate-700 dark:text-slate-200">
              {isAr
                ? 'لا توجد أظرفة قروض أو أقساط مسجلة في هذا الشهر'
                : 'Aucune mensualité de crédit configurée pour ce mois'}
            </p>
            <button
              type="button"
              onClick={onOpenAddLoanEnvelope}
              className="min-h-[42px] px-4 rounded-xl bg-teal-700 hover:bg-teal-600 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{isAr ? 'إضافة قسط قرض شهري' : 'Ajouter un crédit mensuel'}</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {creditEnvelopes.map((item) => {
              const spent = calculateItemSpent(item.id, currentBudget.expenses);
              const remaining = Math.max(0, Number((item.allocatedAmount - spent).toFixed(2)));
              const isPaid = Boolean(
                item.isPaid || (item.allocatedAmount > 0 && spent >= item.allocatedAmount)
              );
              const pct =
                item.allocatedAmount > 0
                  ? Math.min(100, Math.round((spent / item.allocatedAmount) * 100))
                  : isPaid
                  ? 100
                  : 0;
              const selectedSource = paySourceByItem[item.id] || 'attijari';

              return (
                <div
                  key={item.id}
                  className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <button
                        type="button"
                        onClick={() => {
                          playTapSound();
                          onToggleItemPaid(item.id);
                        }}
                        className={`mt-0.5 w-6 h-6 rounded-lg flex items-center justify-center shrink-0 cursor-pointer ${
                          isPaid ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400 hover:text-teal-600'
                        }`}
                        aria-label={isAr ? 'تبديل حالة القسط' : 'Changer statut'}
                      >
                        {isPaid ? <CheckCircle2 className="w-5 h-5" /> : <Circle className="w-5 h-5" />}
                      </button>
                      <div className="min-w-0">
                        <h3 className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                          {item.name}
                        </h3>
                        <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
                          {item.dueDay ? (
                            <span className="inline-flex items-center gap-1">
                              <CalendarClock className="w-3 h-3 text-teal-600 dark:text-emerald-400" />
                              {isAr ? `الاستحقاق يوم ${item.dueDay}` : `Échéance J${item.dueDay}`}
                            </span>
                          ) : (
                            <span>{isAr ? 'قسط شهري' : 'Mensualité'}</span>
                          )}
                          <span>·</span>
                          <span
                            className={
                              isPaid
                                ? 'text-emerald-600 dark:text-emerald-400 font-bold'
                                : 'text-amber-600 dark:text-amber-300 font-bold'
                            }
                          >
                            {isPaid ? (isAr ? 'مؤدى' : 'Payé') : isAr ? 'متبقي' : 'À payer'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onOpenEditItem(item)}
                        aria-label={isAr ? 'تعديل' : 'Modifier'}
                        className="w-8 h-8 rounded-xl text-slate-400 hover:text-teal-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteItem(item.id)}
                        aria-label={isAr ? 'حذف' : 'Supprimer'}
                        className="w-8 h-8 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="flex items-baseline justify-between gap-2 text-xs font-mono tabular-nums">
                    <span>
                      <span className="font-sans text-slate-500 dark:text-slate-400">
                        {isAr ? 'القسط: ' : 'Montant : '}
                      </span>
                      <strong className="text-sm font-black text-slate-900 dark:text-white">
                        {formatMAD(item.allocatedAmount, lang)}
                      </strong>
                    </span>
                    <span className="text-slate-600 dark:text-slate-300 font-bold">
                      {isAr ? 'المؤدى: ' : 'Réglé : '}
                      {formatMAD(spent, lang)}
                    </span>
                  </div>

                  <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        isPaid ? 'bg-emerald-600' : 'bg-sky-600'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>

                  {!isPaid && (
                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1">
                        {PAYMENT_ACCOUNT_ORDER.map((acc) => (
                          <button
                            key={acc}
                            type="button"
                            onClick={() =>
                              setPaySourceByItem((prev) => ({ ...prev, [item.id]: acc }))
                            }
                            className={`min-h-[32px] px-2 rounded-lg text-[10.5px] font-bold border cursor-pointer ${
                              selectedSource === acc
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
                        onClick={() => handlePayInstallmentNow(item)}
                        className="tactile-touch min-h-[38px] px-3.5 rounded-xl bg-teal-700 hover:bg-teal-600 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>
                          {isAr
                            ? `أداء القسط (${formatMAD(remaining, lang)})`
                            : `Payer (${formatMAD(remaining, lang)})`}
                        </span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Section 2: Personal P2P Loans Ledger */}
      <div className="rounded-3xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <HandCoins className="w-5 h-5 text-teal-700 dark:text-emerald-400" />
            <div>
              <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
                {isAr ? 'دفتر السلف والديون الشخصية (لي وعليّ)' : 'Carnet des prêts personnels (P2P)'}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {isAr
                  ? 'متابعة دقيقة للأموال التي أسلفتها أو تسلفتها مع الدفعات الجزئية والربط بالميزانية'
                  : 'Suivi précis des sommes prêtées et empruntées avec paiements partiels'}
              </p>
            </div>
          </div>

          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
            {[
              { id: 'all' as const, label: isAr ? `الكل (${personalLoans.length})` : `Tous (${personalLoans.length})` },
              {
                id: 'active' as const,
                label: isAr
                  ? `نشط (${personalLoans.filter((l) => !l.settled).length})`
                  : `Actifs (${personalLoans.filter((l) => !l.settled).length})`,
              },
              {
                id: 'settled' as const,
                label: isAr
                  ? `مصفّى (${personalLoans.filter((l) => l.settled).length})`
                  : `Soldés (${personalLoans.filter((l) => l.settled).length})`,
              },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  playTapSound();
                  setP2pFilter(tab.id);
                }}
                className={`min-h-[34px] px-3 rounded-lg text-[11px] font-extrabold cursor-pointer transition-colors ${
                  p2pFilter === tab.id
                    ? 'bg-teal-700 text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Add Personal Loan Form */}
        <form
          onSubmit={handleAddPersonalLoan}
          className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-3"
        >
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setDirection('borrowed')}
              className={`min-h-[40px] rounded-xl text-xs font-extrabold border cursor-pointer transition-colors ${
                direction === 'borrowed'
                  ? 'bg-rose-600 text-white border-rose-600'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
              }`}
            >
              {isAr ? 'تسلفتُ من شخص (عليّ له)' : 'J’ai emprunté (à rendre)'}
            </button>
            <button
              type="button"
              onClick={() => setDirection('lent')}
              className={`min-h-[40px] rounded-xl text-xs font-extrabold border cursor-pointer transition-colors ${
                direction === 'lent'
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
              }`}
            >
              {isAr ? 'أسلفتُ شخصاً (لي عنده)' : 'J’ai prêté (à recevoir)'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <input
              type="text"
              required
              value={personName}
              onChange={(e) => setPersonName(e.target.value)}
              placeholder={isAr ? 'اسم الشخص أو الجهة...' : 'Nom de la personne...'}
              className="sm:col-span-4 min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm outline-none focus:border-teal-600"
            />
            <input
              type="text"
              inputMode="decimal"
              required
              value={amountInput}
              onChange={(e) => setAmountInput(toWesternDigits(e.target.value))}
              placeholder={isAr ? 'المبلغ (د.م)' : 'Montant (MAD)'}
              className="sm:col-span-3 min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm font-mono tabular-nums outline-none focus:border-teal-600"
            />
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              title={isAr ? 'تاريخ الإرجاع المتوقع' : 'Date prévue'}
              className="sm:col-span-3 min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono outline-none focus:border-teal-600"
            />
            <button
              type="submit"
              className="sm:col-span-2 min-h-[42px] px-3 rounded-xl bg-teal-700 hover:bg-teal-600 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{isAr ? 'تسجيل' : 'Ajouter'}</span>
            </button>
          </div>

          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={isAr ? 'ملاحظة اختيارية (السبب / الاتفاق)...' : 'Note facultative...'}
            className="w-full min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs outline-none focus:border-teal-600"
          />
        </form>

        {/* P2P Loans List */}
        {filteredPersonalLoans.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">
            {isAr
              ? 'لا توجد سجلات سلف شخصي مطابقة حالياً.'
              : 'Aucun prêt personnel dans cette vue.'}
          </div>
        ) : (
          <div className="space-y-3">
            {filteredPersonalLoans.map((loan) => {
              const remaining = Math.max(0, Number((loan.amount - loan.paidAmount).toFixed(2)));
              const pct =
                loan.amount > 0 ? Math.min(100, Math.round((loan.paidAmount / loan.amount) * 100)) : 100;
              const todayStr = formatToDateStr(new Date());
              const isOverdue = Boolean(!loan.settled && loan.dueDate && loan.dueDate < todayStr);
              const selectedP2pSource = p2pPaySourceByLoan[loan.id] || 'especes';

              return (
                <div
                  key={loan.id}
                  className={`p-3.5 rounded-2xl border space-y-2.5 ${
                    isOverdue
                      ? 'bg-rose-50/50 dark:bg-rose-950/20 border-rose-200 dark:border-rose-900/60'
                      : 'bg-slate-50/70 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white">
                        <span>{loan.personName}</span>
                        <span className="text-slate-400">·</span>
                        <span
                          className={
                            loan.direction === 'lent'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }
                        >
                          {loan.direction === 'lent'
                            ? isAr
                              ? 'لي عنده'
                              : 'À recevoir'
                            : isAr
                            ? 'عليّ له'
                            : 'À rembourser'}
                        </span>
                        {loan.settled && (
                          <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                            · {isAr ? 'مصفّى بالكامل' : 'Soldé'}
                          </span>
                        )}
                        {isOverdue && (
                          <span className="text-rose-600 dark:text-rose-400 font-bold text-[11px]">
                            · {isAr ? 'تجاوز موعد الإرجاع' : 'Échéance dépassée'}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-0.5">
                        {isAr ? 'الأصل:' : 'Initial :'} {formatMAD(loan.amount, lang)} ·{' '}
                        {isAr ? 'المؤدى:' : 'Payé :'} {formatMAD(loan.paidAmount, lang)} ·{' '}
                        <strong className="text-slate-800 dark:text-slate-200">
                          {isAr ? 'المتبقي:' : 'Reste :'} {formatMAD(remaining, lang)}
                        </strong>
                        {loan.dueDate ? ` · ${loan.dueDate}` : ''}
                      </p>
                      {loan.note && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          {loan.note}
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => handleDeletePersonalLoan(loan.id)}
                      aria-label={isAr ? 'حذف' : 'Supprimer'}
                      className="w-8 h-8 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        loan.direction === 'lent' ? 'bg-emerald-600' : 'bg-rose-500'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>

                  {!loan.settled && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <input
                        type="text"
                        inputMode="decimal"
                        value={partialInputs[loan.id] || ''}
                        onChange={(e) =>
                          setPartialInputs((prev) => ({
                            ...prev,
                            [loan.id]: toWesternDigits(e.target.value),
                          }))
                        }
                        placeholder={
                          isAr
                            ? `دفعة (الكامل ${remaining})`
                            : `Montant (${remaining})`
                        }
                        className="w-36 min-h-[36px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono tabular-nums"
                      />
                      <button
                        type="button"
                        onClick={() => handleRecordP2PPayment(loan, false)}
                        className="min-h-[36px] px-3 rounded-xl bg-slate-900 dark:bg-slate-700 text-white text-xs font-extrabold hover:opacity-90 cursor-pointer"
                      >
                        {isAr ? 'تسجيل دفعة / تصفية' : 'Enregistrer paiement'}
                      </button>
                      {loan.direction === 'borrowed' && (
                        <>
                          <div className="flex items-center gap-1">
                            {PAYMENT_ACCOUNT_ORDER.map((acc) => (
                              <button
                                key={acc}
                                type="button"
                                onClick={() =>
                                  setP2pPaySourceByLoan((prev) => ({ ...prev, [loan.id]: acc }))
                                }
                                className={`min-h-[32px] px-2 rounded-lg text-[10.5px] font-bold border cursor-pointer ${
                                  selectedP2pSource === acc
                                    ? 'bg-teal-700 border-teal-700 text-white'
                                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                                }`}
                              >
                                {acc === 'especes'
                                  ? isAr
                                    ? 'نقدي'
                                    : 'Cash'
                                  : PAYMENT_ACCOUNT_META[acc].shortFr}
                              </button>
                            ))}
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRecordP2PPayment(loan, true)}
                            className="min-h-[36px] px-3 rounded-xl bg-teal-700 hover:bg-teal-600 text-white text-xs font-extrabold cursor-pointer"
                          >
                            {isAr ? 'أداء وخصم من مصاريف الشهر' : 'Payer & déduire du mois'}
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
