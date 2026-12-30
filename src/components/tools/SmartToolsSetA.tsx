import React, { useState, useEffect, useRef } from 'react';
import {
  Trophy,
  Plus,
  Check,
  Trash2,
  Pencil,
  X,
  ImageDown,
  HandCoins,
  ArrowUpRight,
  ArrowDownLeft,
  HeartHandshake,
  ShoppingCart,
  ShieldCheck,
  Calendar,
  CheckCircle2,
  RotateCcw,
} from 'lucide-react';
import marketBasketHeaderImg from '../../assets/images/market_basket_header_1794678610621.jpg';
import { MonthBudget, ExpenseLocation } from '../../types/budget';
import { Language } from '../../i18n/translations';
import {
  formatMAD,
  formatToDateStr,
  resolveExpenseWeekNumber,
  parseExpenseAmountInput,
} from '../../utils/budgetUtils';
import { downloadShoppingPng } from '../../utils/shoppingImageExport';
import {
  SavingsChallenge,
  PersonalLoan,
  CharityRecord,
  ShoppingListItem,
  FrequentGroceryItem,
  GROCERY_CATEGORY_LABELS,
  WarrantyItem,
  STORAGE_KEYS_NEW,
  LOANS_UPDATED_EVENT,
  BACKUP_RESTORED_EVENT,
  DEFAULT_CHALLENGES,
  DEFAULT_SHOPPING_LIST,
  DEFAULT_FREQUENT_GROCERIES,
  loadStored,
  saveStored,
} from '../../types/newFeatures';

interface ToolCommonProps {
  currentBudget: MonthBudget;
  lang: Language;
  onAddExpense: (
    itemId: string,
    amount: number,
    description: string,
    date: string,
    weekNumber?: number,
    time?: string,
    location?: ExpenseLocation
  ) => void;
  onNotify?: (msg: string) => void;
}

function getDefaultItemId(budget: MonthBudget, preferFood = false): string {
  if (preferFood) {
    const food = budget.items.find(
      (i) => i.isWeeklyFood || i.name.includes('التغذية') || i.name.toLowerCase().includes('aliment')
    );
    if (food) return food.id;
  }
  return budget.items[0]?.id || '';
}

// =====================================================================
// 1. تحديات الادخار اليومية (Savings Challenges & Streaks)
// =====================================================================
export const SavingsChallengesTool: React.FC<ToolCommonProps> = ({ lang, onNotify }) => {
  const [challenges, setChallenges] = useState<SavingsChallenge[]>(() =>
    loadStored(STORAGE_KEYS_NEW.challenges, DEFAULT_CHALLENGES)
  );
  const [newTitle, setNewTitle] = useState('');
  const [newDaily, setNewDaily] = useState('25');
  const [newDays, setNewDays] = useState('30');

  const todayStr = formatToDateStr(new Date());

  useEffect(() => {
    const syncChallenges = () => {
      setChallenges(loadStored(STORAGE_KEYS_NEW.challenges, DEFAULT_CHALLENGES));
    };
    window.addEventListener(BACKUP_RESTORED_EVENT, syncChallenges);
    window.addEventListener('storage', syncChallenges);
    return () => {
      window.removeEventListener(BACKUP_RESTORED_EVENT, syncChallenges);
      window.removeEventListener('storage', syncChallenges);
    };
  }, []);

  const persist = (next: SavingsChallenge[]) => {
    setChallenges(next);
    saveStored(STORAGE_KEYS_NEW.challenges, next);
  };

  const totalSavedAll = challenges.reduce((s, c) => s + c.completedDays * c.dailyAmount, 0);

  const handleCheckInToday = (id: string) => {
    const next = challenges.map((c) => {
      if (c.id !== id) return c;
      if (c.lastCheckedDate === todayStr || c.completedDays >= c.targetDays) return c;
      return {
        ...c,
        completedDays: c.completedDays + 1,
        lastCheckedDate: todayStr,
      };
    });
    persist(next);
    onNotify?.(lang === 'ar' ? 'أحسنت يا أخي فهد! تم تسجيل إنجاز اليوم في التحدي' : 'Bravo ! Journée validée dans le défi');
  };

  const handleResetChallenge = (id: string) => {
    persist(challenges.map((c) => (c.id === id ? { ...c, completedDays: 0, lastCheckedDate: undefined } : c)));
  };

  const handleDeleteChallenge = (id: string) => {
    persist(challenges.filter((c) => c.id !== id));
  };

  const handleCreateChallenge = (e: React.FormEvent) => {
    e.preventDefault();
    const daily = parseFloat(newDaily.replace(',', '.'));
    const days = parseInt(newDays, 10);
    if (!newTitle.trim() || !Number.isFinite(daily) || daily <= 0 || isNaN(days) || days <= 0) return;

    const item: SavingsChallenge = {
      id: `ch-${Date.now()}`,
      titleAr: newTitle.trim(),
      titleFr: newTitle.trim(),
      dailyAmount: daily,
      targetDays: days,
      completedDays: 0,
      color: 'indigo',
    };
    persist([item, ...challenges]);
    setNewTitle('');
    onNotify?.(lang === 'ar' ? 'تمت إضافة التحدي الجديد بنجاح' : 'Nouveau défi ajouté');
  };

  return (
    <div className="space-y-4">
      <div className="p-4 rounded-2xl bg-gradient-to-r from-emerald-800 to-teal-900 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
            <Trophy className="w-6 h-6 text-amber-300" />
          </div>
          <div>
            <h3 className="text-sm font-black">
              {lang === 'ar' ? 'تحديات الادخار اليومية والشياطة الذكية' : 'Défis d’Épargne Quotidiens'}
            </h3>
            <p className="text-xs text-emerald-100">
              {lang === 'ar'
                ? 'سجل التزامك كل يوم وشاهد المبلغ الذي وفرته بعيداً عن الكماليات'
                : 'Validez votre discipline quotidienne et accumulez votre épargne'}
            </p>
          </div>
        </div>
        <div className="text-start sm:text-end shrink-0">
          <span className="text-[11px] text-emerald-200 block">
            {lang === 'ar' ? 'مجموع الموفر من التحديات:' : 'Total économisé :'}
          </span>
          <span className="text-xl font-black font-mono tabular-nums text-amber-300">
            {formatMAD(totalSavedAll, lang)}
          </span>
        </div>
      </div>

      {/* Add new challenge */}
      <form onSubmit={handleCreateChallenge} className="p-3.5 rounded-2xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700 grid grid-cols-1 sm:grid-cols-12 gap-2.5">
        <input
          type="text"
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
          placeholder={lang === 'ar' ? 'اسم التحدي (مثال: بلا طاكسي لمسافات قصيرة)' : 'Nom du défi...'}
          className="sm:col-span-6 h-10 px-3 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs outline-none focus:border-emerald-500"
        />
        <input
          type="number"
          min="1"
          value={newDaily}
          onChange={(e) => setNewDaily(e.target.value)}
          placeholder={lang === 'ar' ? 'مبلغ يومي (د.م)' : 'MAD / jour'}
          className="sm:col-span-2 h-10 px-3 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs font-mono outline-none focus:border-emerald-500"
        />
        <input
          type="number"
          min="1"
          max="365"
          value={newDays}
          onChange={(e) => setNewDays(e.target.value)}
          placeholder={lang === 'ar' ? 'الأيام' : 'Jours'}
          className="sm:col-span-2 h-10 px-3 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs font-mono outline-none focus:border-emerald-500"
        />
        <button
          type="submit"
          className="sm:col-span-2 h-10 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1 transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>{lang === 'ar' ? 'إضافة' : 'Créer'}</span>
        </button>
      </form>

      {/* Challenges Grid */}
      <div className="space-y-3">
        {challenges.map((c) => {
          const pct = Math.min(100, Math.round((c.completedDays / c.targetDays) * 100));
          const saved = c.completedDays * c.dailyAmount;
          const doneToday = c.lastCheckedDate === todayStr;
          const isFinished = c.completedDays >= c.targetDays;

          return (
            <div key={c.id} className="p-4 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h4 className="text-xs sm:text-sm font-bold text-neutral-900 dark:text-white">
                    {lang === 'ar' ? c.titleAr : c.titleFr}
                  </h4>
                  <p className="text-[11px] text-neutral-500 dark:text-neutral-400 font-mono tabular-nums mt-0.5">
                    {formatMAD(c.dailyAmount, lang)}/{lang === 'ar' ? 'يوم' : 'j'} · {c.completedDays}/{c.targetDays} {lang === 'ar' ? 'يوم' : 'jours'} · {lang === 'ar' ? 'موفر:' : 'Économisé :'} <strong className="text-emerald-600 dark:text-emerald-400">{formatMAD(saved, lang)}</strong>
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleCheckInToday(c.id)}
                    disabled={doneToday || isFinished}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 transition-all ${
                      isFinished
                        ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                        : doneToday
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs active:scale-95'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>
                      {isFinished
                        ? (lang === 'ar' ? 'مكتمل' : 'Terminé')
                        : doneToday
                        ? (lang === 'ar' ? 'تم اليوم' : 'Fait')
                        : (lang === 'ar' ? 'تسجيل اليوم +' : 'Valider +')}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleResetChallenge(c.id)}
                    title={lang === 'ar' ? 'إعادة التصفير' : 'Réinitialiser'}
                    className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteChallenge(c.id)}
                    title={lang === 'ar' ? 'حذف' : 'Supprimer'}
                    className="p-1.5 rounded-lg text-neutral-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="w-full h-2 rounded-full bg-neutral-100 dark:bg-neutral-800 overflow-hidden">
                <div className="h-full bg-emerald-500 transition-all duration-300 rounded-full" style={{ width: `${pct}%` }} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

// =====================================================================
// 2. دفتر السلف والديون الشخصية (Personal P2P IOUs)
// =====================================================================
export const PersonalLoansTool: React.FC<ToolCommonProps> = ({ currentBudget, lang, onAddExpense, onNotify }) => {
  const [loans, setLoans] = useState<PersonalLoan[]>(() => loadStored(STORAGE_KEYS_NEW.loans, []));
  const [direction, setDirection] = useState<'lent' | 'borrowed'>('lent');
  const [personName, setPersonName] = useState('');
  const [amount, setAmount] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [note, setNote] = useState('');
  const [partialInputs, setPartialInputs] = useState<Record<string, string>>({});

  useEffect(() => {
    const syncLoans = () => {
      setLoans(loadStored(STORAGE_KEYS_NEW.loans, []));
    };
    window.addEventListener(LOANS_UPDATED_EVENT, syncLoans);
    window.addEventListener(BACKUP_RESTORED_EVENT, syncLoans);
    window.addEventListener('storage', syncLoans);
    return () => {
      window.removeEventListener(LOANS_UPDATED_EVENT, syncLoans);
      window.removeEventListener(BACKUP_RESTORED_EVENT, syncLoans);
      window.removeEventListener('storage', syncLoans);
    };
  }, []);

  const persist = (next: PersonalLoan[]) => {
    setLoans(next);
    saveStored(STORAGE_KEYS_NEW.loans, next);
    try {
      window.dispatchEvent(new CustomEvent(LOANS_UPDATED_EVENT));
    } catch {}
  };

  const totalLentRemaining = loans
    .filter((l) => l.direction === 'lent' && !l.settled)
    .reduce((s, l) => s + Math.max(0, l.amount - l.paidAmount), 0);

  const totalBorrowedRemaining = loans
    .filter((l) => l.direction === 'borrowed' && !l.settled)
    .reduce((s, l) => s + Math.max(0, l.amount - l.paidAmount), 0);

  const handleAddLoan = (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseExpenseAmountInput(amount);
    if (!personName.trim() || val === null || !Number.isFinite(val) || val <= 0) return;

    const item: PersonalLoan = {
      id: `loan-${Date.now()}`,
      direction,
      personName: personName.trim(),
      amount: val,
      paidAmount: 0,
      date: formatToDateStr(new Date()),
      dueDate: dueDate || undefined,
      note: note.trim() || undefined,
      settled: false,
    };
    persist([item, ...loans]);
    setPersonName('');
    setAmount('');
    setDueDate('');
    setNote('');
    onNotify?.(lang === 'ar' ? 'تم تسجيل السلف في الدفتر بنجاح' : 'Prêt enregistré dans le carnet');
  };

  const handleApplyPayment = (id: string, alsoLogExpense: boolean) => {
    const loan = loans.find((l) => l.id === id);
    if (!loan) return;
    const rawStr = (partialInputs[id] || '').trim();
    const raw = rawStr ? parseExpenseAmountInput(rawStr) : null;
    const remaining = Math.max(0, loan.amount - loan.paidAmount);
    const payVal = raw !== null && Number.isFinite(raw) && raw > 0 ? Math.min(remaining, raw) : remaining;
    if (payVal <= 0) return;

    const next = loans.map((l) => {
      if (l.id !== id) return l;
      const newPaid = l.paidAmount + payVal;
      return { ...l, paidAmount: newPaid, settled: newPaid >= l.amount };
    });
    persist(next);
    setPartialInputs((p) => ({ ...p, [id]: '' }));

    if (alsoLogExpense && loan.direction === 'borrowed') {
      const targetItem = getDefaultItemId(currentBudget, false);
      const today = formatToDateStr(new Date());
      if (targetItem) {
        onAddExpense(
          targetItem,
          payVal,
          lang === 'ar' ? `سداد سلف: ${loan.personName}` : `Remboursement prêt : ${loan.personName}`,
          today,
          resolveExpenseWeekNumber(today, currentBudget)
        );
      }
    }
    onNotify?.(lang === 'ar' ? 'تم تحديث رصيد السلف بنجاح' : 'Solde du prêt mis à jour');
  };

  const handleDeleteLoan = (id: string) => {
    persist(loans.filter((l) => l.id !== id));
  };

  return (
    <div className="space-y-4">
      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex items-center justify-between">
          <div>
            <span className="text-xs font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
              <ArrowUpRight className="w-4 h-4" />
              <span>{lang === 'ar' ? 'أموال أسلفتها (لي عند الناس)' : 'Prêts accordés (à recevoir)'}</span>
            </span>
            <p className="text-xl font-black font-mono tabular-nums text-emerald-700 dark:text-emerald-200 mt-1">
              {formatMAD(totalLentRemaining, lang)}
            </p>
          </div>
          <HandCoins className="w-8 h-8 text-emerald-500/60" />
        </div>

        <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 flex items-center justify-between">
          <div>
            <span className="text-xs font-bold text-rose-800 dark:text-rose-300 flex items-center gap-1.5">
              <ArrowDownLeft className="w-4 h-4" />
              <span>{lang === 'ar' ? 'أموال تسلفتها (عليّ للناس)' : 'Emprunts (à rembourser)'}</span>
            </span>
            <p className="text-xl font-black font-mono tabular-nums text-rose-700 dark:text-rose-200 mt-1">
              {formatMAD(totalBorrowedRemaining, lang)}
            </p>
          </div>
          <HandCoins className="w-8 h-8 text-rose-500/60" />
        </div>
      </div>

      {/* Form */}
      <form onSubmit={handleAddLoan} className="p-4 rounded-2xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700 space-y-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setDirection('lent')}
            className={`flex-1 py-2 rounded-xl text-xs font-bold border transition-all ${
              direction === 'lent'
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'bg-white dark:bg-neutral-900 text-neutral-600 dark:text-neutral-300 border-neutral-200 dark:border-neutral-700'
            }`}
          >
            {lang === 'ar' ? 'أسلفتُ شخصاً (لي عنده)' : 'J’ai prêté'}
          </button>
          <button
            type="button"
            onClick={() => setDirection('borrowed')}
            className={`flex-1 py-2 rounded-xl text-xs font-bold border transition-all ${
              direction === 'borrowed'
                ? 'bg-rose-600 text-white border-rose-600'
                : 'bg-white dark:bg-neutral-900 text-neutral-600 dark:text-neutral-300 border-neutral-200 dark:border-neutral-700'
            }`}
          >
            {lang === 'ar' ? 'تسلفتُ من شخص (عليّ له)' : 'J’ai emprunté'}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <input
            type="text"
            required
            value={personName}
            onChange={(e) => setPersonName(e.target.value)}
            placeholder={lang === 'ar' ? 'اسم الشخص...' : 'Nom de la personne...'}
            className="sm:col-span-4 h-10 px-3 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs outline-none focus:border-emerald-500"
          />
          <input
            type="number"
            required
            min="1"
            step="any"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder={lang === 'ar' ? 'المبلغ (د.م)' : 'Montant (MAD)'}
            className="sm:col-span-3 h-10 px-3 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs font-mono outline-none focus:border-emerald-500"
          />
          <input
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            title={lang === 'ar' ? 'تاريخ الإرجاع المتوقع' : 'Date prévue'}
            className="sm:col-span-3 h-10 px-3 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs font-mono outline-none"
          />
          <button
            type="submit"
            className="sm:col-span-2 h-10 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1"
          >
            <Plus className="w-4 h-4" />
            <span>{lang === 'ar' ? 'تسجيل' : 'Ajouter'}</span>
          </button>
        </div>
        <input
          type="text"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder={lang === 'ar' ? 'ملاحظة اختيارية (سبب السلف / رقم الهاتف)...' : 'Note facultative...'}
          className="w-full h-9 px-3 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs outline-none"
        />
      </form>

      {/* Loans List */}
      {loans.length === 0 ? (
        <div className="py-10 text-center text-xs text-neutral-400 border border-dashed border-neutral-200 dark:border-neutral-800 rounded-2xl">
          {lang === 'ar' ? 'دفتر السلف فارغ حالياً. يمكنك تسجيل أي مبلغ مسلَّف أو متسلَّف أعلاه.' : 'Carnet vide. Enregistrez un prêt ou emprunt ci-dessus.'}
        </div>
      ) : (
        <div className="space-y-2.5">
          {loans.map((l) => {
            const remaining = Math.max(0, l.amount - l.paidAmount);
            const pct = Math.min(100, Math.round((l.paidAmount / l.amount) * 100));
            return (
              <div key={l.id} className="p-3.5 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 text-xs font-bold text-neutral-900 dark:text-white">
                      <span>{l.personName}</span>
                      <span className="text-neutral-400">·</span>
                      <span className={l.direction === 'lent' ? 'text-emerald-600' : 'text-rose-600'}>
                        {l.direction === 'lent'
                          ? (lang === 'ar' ? 'لي عنده' : 'Me doit')
                          : (lang === 'ar' ? 'عليّ له' : 'Je lui dois')}
                      </span>
                      {l.settled && (
                        <span className="text-emerald-600 font-bold">
                          · {lang === 'ar' ? 'تمت التصفية ✓' : 'Soldé ✓'}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-neutral-500 font-mono tabular-nums mt-0.5">
                      {lang === 'ar' ? 'الأصل:' : 'Initial :'} {formatMAD(l.amount, lang)} · {lang === 'ar' ? 'المتبقي:' : 'Reste :'} <strong>{formatMAD(remaining, lang)}</strong>
                      {l.dueDate ? ` · ${l.dueDate}` : ''}
                    </p>
                    {l.note && <p className="text-[11px] text-neutral-400 mt-0.5">{l.note}</p>}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleDeleteLoan(l.id)}
                    className="p-1.5 text-neutral-400 hover:text-rose-600 rounded-lg"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="w-full h-1.5 rounded-full bg-neutral-100 dark:bg-neutral-800 overflow-hidden">
                  <div className={`h-full rounded-full ${l.direction === 'lent' ? 'bg-emerald-500' : 'bg-rose-500'}`} style={{ width: `${pct}%` }} />
                </div>

                {!l.settled && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <input
                      type="number"
                      step="any"
                      min="1"
                      placeholder={lang === 'ar' ? `دفعة (كامل: ${remaining})` : `Montant (${remaining})`}
                      value={partialInputs[l.id] || ''}
                      onChange={(e) => setPartialInputs((p) => ({ ...p, [l.id]: e.target.value }))}
                      className="w-36 h-8 px-2.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-xs font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => handleApplyPayment(l.id, false)}
                      className="px-3 py-1.5 rounded-lg bg-neutral-900 dark:bg-neutral-700 text-white text-xs font-bold hover:opacity-90"
                    >
                      {lang === 'ar' ? 'تسجيل استلام/أداء' : 'Enregistrer paiement'}
                    </button>
                    {l.direction === 'borrowed' && (
                      <button
                        type="button"
                        onClick={() => handleApplyPayment(l.id, true)}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                      >
                        {lang === 'ar' ? 'أداء وخصم من الشهر' : 'Payer & déduire du mois'}
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

// =====================================================================
// 3. حاسبة الزكاة والصدقة الشهرية (Zakat & Sadaqa Planner)
// =====================================================================
export const ZakatSadaqaTool: React.FC<ToolCommonProps> = ({ currentBudget, lang, onAddExpense, onNotify }) => {
  const [savingsBase, setSavingsBase] = useState<string>('50000');
  const [goldGramPrice, setGoldGramPrice] = useState<string>('780'); // ~780 MAD/g 21k
  const [sadaqaRate, setSadaqaRate] = useState<number>(2.5);
  const [records, setRecords] = useState<CharityRecord[]>(() => loadStored(STORAGE_KEYS_NEW.charity, []));

  useEffect(() => {
    const syncCharity = () => {
      setRecords(loadStored(STORAGE_KEYS_NEW.charity, []));
    };
    window.addEventListener(BACKUP_RESTORED_EVENT, syncCharity);
    window.addEventListener('storage', syncCharity);
    return () => {
      window.removeEventListener(BACKUP_RESTORED_EVENT, syncCharity);
      window.removeEventListener('storage', syncCharity);
    };
  }, []);

  const persist = (next: CharityRecord[]) => {
    setRecords(next);
    saveStored(STORAGE_KEYS_NEW.charity, next);
  };

  const parsedGold = parseFloat(goldGramPrice.replace(',', '.'));
  const nisabMAD = (Number.isFinite(parsedGold) && parsedGold > 0 ? parsedGold : 780) * 85;
  const parsedWealth = parseFloat(savingsBase.replace(',', '.'));
  const wealth = Number.isFinite(parsedWealth) && parsedWealth > 0 ? parsedWealth : 0;
  const zakatDue = wealth >= nisabMAD ? wealth * 0.025 : 0;
  const monthlySadaqa = Math.round((currentBudget.salary * sadaqaRate) / 100);
  const totalYearCharity = records.reduce((s, r) => s + r.amount, 0);

  const handleLogCharity = (type: 'zakat' | 'sadaqa', val: number) => {
    if (val <= 0) return;
    const today = formatToDateStr(new Date());
    const rec: CharityRecord = {
      id: `chr-${Date.now()}`,
      type,
      amount: val,
      date: today,
      note: type === 'zakat' ? (lang === 'ar' ? 'إخراج زكاة المال' : 'Versement Zakat') : (lang === 'ar' ? 'صدقة شهرية مباركة' : 'Sadaqa mensuelle'),
    };
    persist([rec, ...records]);

    const itemId = getDefaultItemId(currentBudget, false);
    if (itemId) {
      onAddExpense(itemId, val, rec.note, today, resolveExpenseWeekNumber(today, currentBudget));
    }
    onNotify?.(lang === 'ar' ? 'بارك الله في رزقك! تم تسجيل الصدقة في المصاريف والسجل' : 'Enregistré dans le journal et les dépenses');
  };

  return (
    <div className="space-y-4">
      <div className="p-4 rounded-2xl bg-gradient-to-r from-teal-900 to-emerald-950 text-white flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
            <HeartHandshake className="w-6 h-6 text-amber-300" />
          </div>
          <div>
            <h3 className="text-sm font-black">
              {lang === 'ar' ? 'حاسبة الزكاة والصدقة الشهرية' : 'Calculateur Zakat & Sadaqa'}
            </h3>
            <p className="text-xs text-emerald-100">
              {lang === 'ar'
                ? 'حساب النصاب الشرعي وزكاة المال (2.5%) مع تخصيص صدقة شهرية من الأجرة'
                : 'Calcul du Nisab, Zakat Al-Mal (2,5%) et budget Sadaqa mensuel'}
            </p>
          </div>
        </div>
        <div className="text-end shrink-0">
          <span className="text-[11px] text-emerald-200 block">{lang === 'ar' ? 'إجمالي السجل:' : 'Total versé :'}</span>
          <span className="text-lg font-black font-mono tabular-nums text-amber-300">{formatMAD(totalYearCharity, lang)}</span>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Zakat Calculator */}
        <div className="p-4 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 space-y-3">
          <h4 className="text-xs font-black text-neutral-900 dark:text-white">
            {lang === 'ar' ? 'حاسبة زكاة المال (2.5%)' : 'Calculateur Zakat Al-Mal (2,5%)'}
          </h4>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="text-[11px] font-bold text-neutral-500 block mb-1">
                {lang === 'ar' ? 'المدخرات التي حال عليها الحول (د.م)' : 'Épargne annuelle (MAD)'}
              </label>
              <input
                type="number"
                value={savingsBase}
                onChange={(e) => setSavingsBase(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-xs font-mono font-bold"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-neutral-500 block mb-1">
                {lang === 'ar' ? 'سعر غرام الذهب (د.م)' : 'Prix or / gramme (MAD)'}
              </label>
              <input
                type="number"
                value={goldGramPrice}
                onChange={(e) => setGoldGramPrice(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-xs font-mono font-bold"
              />
            </div>
          </div>

          <div className="p-3 rounded-xl bg-neutral-50 dark:bg-neutral-800/70 space-y-1 text-xs">
            <div className="flex justify-between">
              <span className="text-neutral-500">{lang === 'ar' ? 'النصاب التقديري (85 غ ذهب):' : 'Nisab estimé (85g or) :'}</span>
              <span className="font-mono font-bold">{formatMAD(nisabMAD, lang)}</span>
            </div>
            <div className="flex justify-between pt-1 border-t border-neutral-200 dark:border-neutral-700">
              <span className="font-bold text-neutral-800 dark:text-neutral-200">{lang === 'ar' ? 'الزكاة الواجبة:' : 'Zakat due :'}</span>
              <span className="font-mono font-black text-emerald-600 dark:text-emerald-400">
                {wealth >= nisabMAD ? formatMAD(zakatDue, lang) : (lang === 'ar' ? 'أقل من النصاب (0 د.م)' : 'Sous le Nisab')}
              </span>
            </div>
          </div>

          <button
            type="button"
            disabled={zakatDue <= 0}
            onClick={() => handleLogCharity('zakat', Math.round(zakatDue))}
            className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-bold transition-colors"
          >
            {lang === 'ar' ? 'تسجيل إخراج الزكاة في المصاريف' : 'Enregistrer la Zakat en dépense'}
          </button>
        </div>

        {/* Monthly Sadaqa */}
        <div className="p-4 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 space-y-3">
          <h4 className="text-xs font-black text-neutral-900 dark:text-white">
            {lang === 'ar' ? 'الصدقة الشهرية المقتطعة من الأجرة' : 'Sadaqa mensuelle sur salaire'}
          </h4>
          <p className="text-[11px] text-neutral-500">
            {lang === 'ar' ? `أجرة الشهر الحالية: ${formatMAD(currentBudget.salary, lang)}` : `Salaire actuel : ${formatMAD(currentBudget.salary, lang)}`}
          </p>

          <div className="flex items-center gap-1.5">
            {[1, 2.5, 5, 10].map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setSadaqaRate(r)}
                className={`flex-1 py-2 rounded-xl text-xs font-mono font-bold border ${
                  sadaqaRate === r
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-neutral-50 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 border-neutral-200 dark:border-neutral-700'
                }`}
              >
                {r}%
              </button>
            ))}
          </div>

          <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex items-center justify-between text-xs">
            <span className="font-bold text-emerald-900 dark:text-emerald-200">{lang === 'ar' ? 'مبلغ الصدقة المقترح:' : 'Montant suggéré :'}</span>
            <span className="text-base font-black font-mono text-emerald-700 dark:text-emerald-300">{formatMAD(monthlySadaqa, lang)}</span>
          </div>

          <button
            type="button"
            onClick={() => handleLogCharity('sadaqa', monthlySadaqa)}
            className="w-full py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold transition-colors"
          >
            {lang === 'ar' ? 'تخصيص وتسجيل الصدقة الآن' : 'Enregistrer la Sadaqa maintenant'}
          </button>
        </div>
      </div>

      {records.length > 0 && (
        <div className="p-3.5 rounded-2xl bg-neutral-50 dark:bg-neutral-800/50 border border-neutral-200 dark:border-neutral-700 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-neutral-700 dark:text-neutral-300">
            <span>{lang === 'ar' ? 'سجل الصدقات والزكاة' : 'Historique Sadaqa & Zakat'}</span>
            <button type="button" onClick={() => persist([])} className="text-[11px] text-rose-600 hover:underline">
              {lang === 'ar' ? 'مسح السجل' : 'Vider'}
            </button>
          </div>
          <div className="space-y-1.5 max-h-40 overflow-y-auto">
            {records.map((r) => (
              <div key={r.id} className="flex items-center justify-between text-xs py-1.5 px-2.5 bg-white dark:bg-neutral-900 rounded-xl border border-neutral-100 dark:border-neutral-800">
                <span>{r.note} · <span className="font-mono text-neutral-400">{r.date}</span></span>
                <span className="font-mono font-bold text-emerald-600">{formatMAD(r.amount, lang)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

// =====================================================================
// 4. لائحة التقدية والأسواق (Market Shopping Checklist + Recurring Memory + Export)
// =====================================================================
export const MarketShoppingListTool: React.FC<ToolCommonProps> = ({
  currentBudget,
  lang,
  onAddExpense,
  onNotify,
}) => {
  const [items, setItems] = useState<ShoppingListItem[]>(() =>
    loadStored(STORAGE_KEYS_NEW.shopping, DEFAULT_SHOPPING_LIST)
  );
  const [frequentGroceries, setFrequentGroceries] = useState<FrequentGroceryItem[]>(() =>
    loadStored(STORAGE_KEYS_NEW.frequentGroceries, DEFAULT_FREQUENT_GROCERIES)
  );

  const [name, setName] = useState('');
  const [qty, setQty] = useState('1');
  const [price, setPrice] = useState('');
  const [category, setCategory] = useState<ShoppingListItem['category']>('groceries');
  const [copiedJustNow, setCopiedJustNow] = useState(false);
  const copiedTimerRef = useRef<number | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editQty, setEditQty] = useState('');
  const [editPrice, setEditPrice] = useState('');
  const [editCategory, setEditCategory] = useState<ShoppingListItem['category']>('groceries');

  useEffect(() => {
    const syncState = () => {
      setItems(loadStored(STORAGE_KEYS_NEW.shopping, DEFAULT_SHOPPING_LIST));
      setFrequentGroceries(
        loadStored(STORAGE_KEYS_NEW.frequentGroceries, DEFAULT_FREQUENT_GROCERIES)
      );
    };
    window.addEventListener('mizaniyati:shopping-updated', syncState);
    window.addEventListener('mizaniyati:frequent-updated', syncState);
    window.addEventListener('mizaniyati:backup-restored', syncState);
    window.addEventListener('storage', syncState);
    return () => {
      window.removeEventListener('mizaniyati:shopping-updated', syncState);
      window.removeEventListener('mizaniyati:frequent-updated', syncState);
      window.removeEventListener('mizaniyati:backup-restored', syncState);
      window.removeEventListener('storage', syncState);
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
      }
    };
  }, []);

  const persist = (next: ShoppingListItem[]) => {
    setItems(next);
    saveStored(STORAGE_KEYS_NEW.shopping, next);
    try {
      window.dispatchEvent(new CustomEvent('mizaniyati:shopping-updated'));
    } catch {}
  };

  const persistFrequent = (next: FrequentGroceryItem[]) => {
    const sorted = [...next].sort((a, b) => b.count - a.count || b.lastUsedAt - a.lastUsedAt);
    setFrequentGroceries(sorted);
    saveStored(STORAGE_KEYS_NEW.frequentGroceries, sorted);
    try {
      window.dispatchEvent(new CustomEvent('mizaniyati:frequent-updated'));
    } catch {}
  };

  const rememberGroceryItem = (
    itemName: string,
    itemQty: string,
    itemPrice: number,
    itemCategory: ShoppingListItem['category']
  ) => {
    const normalized = itemName.trim().toLowerCase();
    if (!normalized) return;

    const existingIdx = frequentGroceries.findIndex(
      (fg) => fg.name.trim().toLowerCase() === normalized
    );

    if (existingIdx >= 0) {
      const updated = frequentGroceries.map((fg, idx) =>
        idx === existingIdx
          ? {
              ...fg,
              count: fg.count + 1,
              lastUsedAt: Date.now(),
              defaultQuantity: itemQty.trim() || fg.defaultQuantity,
              lastPrice: itemPrice > 0 ? itemPrice : fg.lastPrice,
              category: itemCategory,
            }
          : fg
      );
      persistFrequent(updated);
    } else {
      persistFrequent([
        {
          id: `fg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: itemName.trim(),
          defaultQuantity: itemQty.trim() || '1',
          lastPrice: itemPrice > 0 ? itemPrice : 0,
          category: itemCategory,
          count: 1,
          lastUsedAt: Date.now(),
        },
        ...frequentGroceries,
      ]);
    }
  };

  // Merge frequent memories with recurring food/market expenses from current month
  const expenseSuggestions = React.useMemo(() => {
    const foodItems = currentBudget.items.filter(
      (i) =>
        i.isWeeklyFood ||
        /تغذية|أكل|سوق|خضر|aliment|courses|nourriture/i.test(i.name)
    );
    const foodIds = new Set(foodItems.map((f) => f.id));
    const map = new Map<string, { name: string; amount: number; count: number }>();

    currentBudget.expenses.forEach((exp) => {
      if (!foodIds.has(exp.itemId) && !/تقدية|سوق|خضر|حليب|خبز|لحم|دجاج|courses/i.test(exp.description)) {
        return;
      }
      const cleanName = exp.description
        .replace(/^تقدية السوق:\s*/i, '')
        .replace(/^Courses\s*:\s*/i, '')
        .trim();
      if (!cleanName || cleanName.length < 2) return;
      const key = cleanName.toLowerCase();
      const prev = map.get(key);
      if (prev) {
        prev.count += 1;
        prev.amount = exp.amount;
      } else {
        map.set(key, { name: cleanName, amount: exp.amount, count: 1 });
      }
    });

    const knownNames = new Set(frequentGroceries.map((f) => f.name.trim().toLowerCase()));
    return Array.from(map.values())
      .filter((s) => !knownNames.has(s.name.toLowerCase()))
      .sort((a, b) => b.count - a.count)
      .slice(0, 4);
  }, [currentBudget.expenses, currentBudget.items, frequentGroceries]);

  const activeNamesLower = new Set(items.map((i) => i.name.trim().toLowerCase()));
  const checkedItems = items.filter((i) => i.checked);
  const checkedTotal = checkedItems.reduce((s, i) => s + (Number(i.estimatedPrice) || 0), 0);
  const allTotal = items.reduce((s, i) => s + (Number(i.estimatedPrice) || 0), 0);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) return;
    const parsedPrice = price.trim() === '' ? 0 : parseFloat(price.replace(',', '.'));
    const safePrice = !Number.isFinite(parsedPrice) || parsedPrice < 0 ? 0 : parsedPrice;
    const safeQty = qty.trim() || '1';

    persist([
      ...items,
      {
        id: `sh-${Date.now()}`,
        name: trimmedName,
        quantity: safeQty,
        estimatedPrice: safePrice,
        checked: false,
        category,
      },
    ]);
    rememberGroceryItem(trimmedName, safeQty, safePrice, category);
    setName('');
    setPrice('');
  };

  const handleQuickAddFrequent = (
    itemName: string,
    defaultQuantity: string,
    lastPrice: number,
    cat: ShoppingListItem['category']
  ) => {
    if (activeNamesLower.has(itemName.trim().toLowerCase())) {
      onNotify?.(
        lang === 'ar'
          ? `«${itemName}» موجود بالفعل في لائحة المشتريات اللازمة`
          : `« ${itemName} » est déjà dans votre liste`
      );
      return;
    }

    persist([
      ...items,
      {
        id: `sh-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        name: itemName,
        quantity: defaultQuantity || '1',
        estimatedPrice: lastPrice || 0,
        checked: false,
        category: cat,
      },
    ]);
    rememberGroceryItem(itemName, defaultQuantity || '1', lastPrice || 0, cat);
    onNotify?.(
      lang === 'ar'
        ? `تمت إضافة «${itemName}» إلى لائحة المشتريات اللازمة`
        : `« ${itemName} » ajouté à la liste`
    );
  };

  const handleAddAllMissingFrequent = () => {
    const missing = frequentGroceries.filter(
      (fg) => !activeNamesLower.has(fg.name.trim().toLowerCase())
    );
    if (missing.length === 0) {
      onNotify?.(
        lang === 'ar'
          ? 'جميع التقديات المتكررة مضافة بالفعل في اللائحة'
          : 'Tous les articles fréquents sont déjà dans la liste'
      );
      return;
    }
    const additions: ShoppingListItem[] = missing.map((fg, idx) => ({
      id: `sh-${Date.now()}-${idx}`,
      name: fg.name,
      quantity: fg.defaultQuantity || '1',
      estimatedPrice: fg.lastPrice || 0,
      checked: false,
      category: fg.category || 'groceries',
    }));
    persist([...items, ...additions]);
    onNotify?.(
      lang === 'ar'
        ? `تمت إضافة ${additions.length} من التقديات المتكررة للائحة المشتريات`
        : `${additions.length} article(s) fréquents ajoutés`
    );
  };

  const handleToggle = (id: string) => {
    persist(items.map((i) => (i.id === id ? { ...i, checked: !i.checked } : i)));
  };

  const startEdit = (it: ShoppingListItem) => {
    setEditingId(it.id);
    setEditName(it.name);
    setEditQty(it.quantity);
    setEditPrice((Number(it.estimatedPrice) || 0) > 0 ? String(it.estimatedPrice) : '');
    setEditCategory(it.category || 'groceries');
  };

  const saveEdit = (id: string) => {
    const trimmed = editName.trim();
    if (!trimmed) return;
    const parsed = editPrice.trim() === '' ? 0 : parseFloat(editPrice.replace(',', '.'));
    const safePrice = Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
    persist(
      items.map((it) =>
        it.id === id
          ? {
              ...it,
              name: trimmed,
              quantity: editQty.trim() || '1',
              estimatedPrice: safePrice,
              category: editCategory,
            }
          : it
      )
    );
    setEditingId(null);
    onNotify?.(lang === 'ar' ? 'تم تعديل الصنف' : 'Article modifié');
  };

  const handleCheckoutChecked = () => {
    const selected = items.filter((i) => i.checked);
    if (selected.length === 0) return;

    // Remember every checked item so it stays available for next shopping trips
    const nextFreq = [...frequentGroceries];
    selected.forEach((sel) => {
      const idx = nextFreq.findIndex(
        (fg) => fg.name.trim().toLowerCase() === sel.name.trim().toLowerCase()
      );
      if (idx >= 0) {
        nextFreq[idx] = {
          ...nextFreq[idx],
          count: nextFreq[idx].count + 1,
          lastUsedAt: Date.now(),
          lastPrice: sel.estimatedPrice > 0 ? sel.estimatedPrice : nextFreq[idx].lastPrice,
          defaultQuantity: sel.quantity || nextFreq[idx].defaultQuantity,
        };
      } else {
        nextFreq.unshift({
          id: `fg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: sel.name,
          defaultQuantity: sel.quantity || '1',
          lastPrice: sel.estimatedPrice || 0,
          category: sel.category || 'groceries',
          count: 1,
          lastUsedAt: Date.now(),
        });
      }
    });
    persistFrequent(nextFreq);

    if (checkedTotal > 0) {
      const foodId = getDefaultItemId(currentBudget, true);
      const today = formatToDateStr(new Date());
      const summary =
        selected
          .map((s) => s.name)
          .slice(0, 3)
          .join('، ') + (selected.length > 3 ? '...' : '');
      if (foodId) {
        onAddExpense(
          foodId,
          checkedTotal,
          lang === 'ar' ? `تقدية السوق: ${summary}` : `Courses : ${summary}`,
          today,
          resolveExpenseWeekNumber(today, currentBudget)
        );
      }
      onNotify?.(
        lang === 'ar'
          ? `تم تسجيل مشتريات السلة (${formatMAD(checkedTotal, lang)}) وحفظها في التقديات المتكررة!`
          : 'Panier enregistré en dépense et mémorisé !'
      );
    } else {
      onNotify?.(
        lang === 'ar'
          ? 'تم إتمام المشتريات المحددة وحفظها في التقديات المتكررة!'
          : 'Articles validés et mémorisés !'
      );
    }

    persist(items.filter((i) => !i.checked));
  };

  // Build formatted text for export/copy/share
  const buildFormattedExportText = () => {
    const today = formatToDateStr(new Date());
    const header =
      lang === 'ar'
        ? `🛒 لائحة التقدية والمشتريات اللازمة (${today})`
        : `🛒 Liste de Courses (${today})`;
    const pending = items.filter((i) => !i.checked);
    const done = items.filter((i) => i.checked);

    const lines: string[] = [header, '--------------------------------'];
    if (pending.length > 0) {
      lines.push(lang === 'ar' ? '📌 المشتريات المطلوبة:' : '📌 À acheter :');
      pending.forEach((it, idx) => {
        const pricePart = it.estimatedPrice > 0 ? ` — ${it.estimatedPrice} ${lang === 'ar' ? 'د.م' : 'MAD'}` : '';
        lines.push(`${idx + 1}. [ ] ${it.name} (${it.quantity})${pricePart}`);
      });
    }
    if (done.length > 0) {
      lines.push('');
      lines.push(lang === 'ar' ? '✅ تم اقتناؤها:' : '✅ Déjà pris :');
      done.forEach((it) => {
        const pricePart = it.estimatedPrice > 0 ? ` — ${it.estimatedPrice} ${lang === 'ar' ? 'د.م' : 'MAD'}` : '';
        lines.push(`- [x] ${it.name} (${it.quantity})${pricePart}`);
      });
    }
    lines.push('--------------------------------');
    lines.push(
      lang === 'ar'
        ? `💰 المجموع التقديري: ${formatMAD(allTotal, lang)} (${items.length} أصناف)`
        : `💰 Total estimé : ${formatMAD(allTotal, lang)} (${items.length} articles)`
    );
    return lines.join('\n');
  };

  const handleCopyList = async () => {
    if (items.length === 0) return;
    const text = buildFormattedExportText();
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('Clipboard unavailable');
      }
      await navigator.clipboard.writeText(text);
      setCopiedJustNow(true);
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
      }
      copiedTimerRef.current = window.setTimeout(() => setCopiedJustNow(false), 2200);
      onNotify?.(
        lang === 'ar'
          ? 'تم نسخ لائحة التقدية! يمكنك لصقها مباشرة في واتساب أو الملاحظات'
          : 'Liste copiée dans le presse-papier !'
      );
    } catch {
      onNotify?.(lang === 'ar' ? 'تعذر النسخ التلقائي' : 'Copie impossible');
    }
  };

  const handleExportTxt = () => {
    if (items.length === 0) return;
    const text = buildFormattedExportText();
    const blob = new Blob(['\uFEFF' + text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `shopping_list_${formatToDateStr(new Date())}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    onNotify?.(lang === 'ar' ? 'تم تصدير لائحة التقدية بصيغة TXT' : 'Liste exportée en TXT');
  };

  const handleExportCsv = () => {
    if (items.length === 0) return;
    const headers =
      lang === 'ar'
        ? ['الصنف', 'الكمية', 'الفئة', 'الثمن التقديري', 'الحالة']
        : ['Article', 'Quantité', 'Catégorie', 'Prix estimé', 'Statut'];
    const escapeCsv = (val: string | number) => `"${String(val).replace(/"/g, '""')}"`;
    const rows = items.map((it) => [
      escapeCsv(it.name),
      escapeCsv(it.quantity),
      escapeCsv(
        lang === 'ar'
          ? GROCERY_CATEGORY_LABELS[it.category || 'groceries'].ar
          : GROCERY_CATEGORY_LABELS[it.category || 'groceries'].fr
      ),
      it.estimatedPrice,
      escapeCsv(it.checked ? (lang === 'ar' ? 'تم الشراء' : 'Pris') : (lang === 'ar' ? 'مطلوب' : 'À acheter')),
    ]);
    const csvContent = '\uFEFF' + [headers.map(escapeCsv).join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `shopping_list_${formatToDateStr(new Date())}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    onNotify?.(lang === 'ar' ? 'تم تصدير لائحة التقدية بصيغة CSV (Excel)' : 'Liste exportée en CSV');
  };

  const handleShareList = async () => {
    if (items.length === 0) return;
    const text = buildFormattedExportText();
    if (typeof navigator !== 'undefined' && 'share' in navigator) {
      try {
        await navigator.share({
          title: lang === 'ar' ? 'لائحة التقدية والمشتريات' : 'Liste de Courses',
          text,
        });
        return;
      } catch {
        // Fallback to copy
      }
    }
    await handleCopyList();
  };

  return (
    <div className="space-y-4">
      {/* Header Banner */}
      <div className="p-4 rounded-2xl bg-gradient-to-r from-[#0B1F2E] via-[#0F4C4C] to-[#065F46] text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
            <ShoppingCart className="w-5 h-5 text-emerald-300" />
          </div>
          <div>
            <h3 className="text-sm font-black">
              {lang === 'ar' ? 'لائحة سلة التقدية والمشتريات المتكررة' : 'Liste de Courses & Achats Fréquents'}
            </h3>
            <p className="text-xs text-slate-200">
              {lang === 'ar'
                ? 'يحفظ تقدياتك المتكررة تلقائياً مع إمكانية التصدير والمشاركة'
                : 'Mémorise vos achats récurrents avec export TXT / CSV / partage'}
            </p>
          </div>
        </div>
        <div className="text-end shrink-0 text-xs font-mono tabular-nums">
          <div className="text-slate-300">
            {lang === 'ar' ? 'الإجمالي المقدر:' : 'Estimé total :'} {formatMAD(allTotal, lang)}
          </div>
          <div className="text-emerald-300 font-black text-sm">
            {lang === 'ar' ? 'المحدد:' : 'Coché :'} {formatMAD(checkedTotal, lang)} ({checkedItems.length})
          </div>
        </div>
      </div>

      {/* Add Item Form */}
      <form
        onSubmit={handleAdd}
        className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-3 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800"
      >
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={lang === 'ar' ? 'الصنف (مثال: زيت الزيتون، خضر، حليب)...' : 'Article...'}
          className="sm:col-span-4 h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-xs outline-none focus:ring-2 focus:ring-teal-600"
        />
        <input
          type="text"
          value={qty}
          onChange={(e) => setQty(e.target.value)}
          placeholder={lang === 'ar' ? 'الكمية' : 'Qté'}
          className="sm:col-span-2 h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-xs outline-none"
        />
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value as ShoppingListItem['category'])}
          className="sm:col-span-2 h-10 px-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-xs outline-none"
        >
          {Object.entries(GROCERY_CATEGORY_LABELS).map(([k, meta]) => (
            <option key={k} value={k}>
              {lang === 'ar' ? meta.ar : meta.fr}
            </option>
          ))}
        </select>
        <input
          type="number"
          step="any"
          min="0"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          placeholder={lang === 'ar' ? 'الثمن (اختياري)' : 'Prix (opt.)'}
          className="sm:col-span-2 h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-xs font-mono outline-none"
        />
        <button
          type="submit"
          className="sm:col-span-2 h-10 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{lang === 'ar' ? 'أضف' : 'Ajouter'}</span>
        </button>
      </form>

      {/* Remembered Recurring Groceries Memory Strip */}
      {(frequentGroceries.length > 0 || expenseSuggestions.length > 0) && (
        <div className="p-3.5 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-xs font-extrabold text-slate-900 dark:text-white">
                {lang === 'ar' ? 'التقديات المتكررة والمحفوظة (إضافة بنقرة)' : 'Achats fréquents mémorisés (1 clic)'}
              </h4>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {lang === 'ar'
                  ? 'يتذكرها التطبيق تلقائياً لتسهيل تسجيلها في لائحة المشتريات اللازمة'
                  : 'Mémorisés automatiquement pour remplir votre liste rapidement'}
              </p>
            </div>
            <button
              type="button"
              onClick={handleAddAllMissingFrequent}
              className="px-3 py-1.5 rounded-xl bg-teal-50 dark:bg-teal-950/60 hover:bg-teal-100 dark:hover:bg-teal-900/60 border border-teal-200 dark:border-teal-800 text-teal-700 dark:text-emerald-300 text-[11px] font-bold cursor-pointer"
            >
              {lang === 'ar' ? '+ إضافة كل المتكررة الناقصة' : '+ Tout ajouter'}
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {frequentGroceries.slice(0, 12).map((fg) => {
              const alreadyInList = activeNamesLower.has(fg.name.trim().toLowerCase());
              return (
                <div
                  key={fg.id}
                  className={`inline-flex items-center rounded-full border text-[11px] transition-colors ${
                    alreadyInList
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                      : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:border-teal-500'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() =>
                      handleQuickAddFrequent(
                        fg.name,
                        fg.defaultQuantity,
                        fg.lastPrice,
                        fg.category
                      )
                    }
                    className="px-2.5 py-1 flex items-center gap-1.5 font-bold cursor-pointer"
                  >
                    <span>{alreadyInList ? '✓' : '+'}</span>
                    <span>{fg.name}</span>
                    {fg.lastPrice > 0 && (
                      <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                        ({fg.lastPrice})
                      </span>
                    )}
                    <span className="text-[10px] font-mono text-teal-700 dark:text-emerald-400">
                      ×{fg.count}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => persistFrequent(frequentGroceries.filter((x) => x.id !== fg.id))}
                    title={lang === 'ar' ? 'حذف من الذاكرة' : 'Oublier'}
                    className="pe-2 ps-0.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                  >
                    ×
                  </button>
                </div>
              );
            })}

            {expenseSuggestions.map((es) => (
              <button
                key={es.name}
                type="button"
                onClick={() => handleQuickAddFrequent(es.name, '1', es.amount, 'groceries')}
                className="px-2.5 py-1 rounded-full border border-dashed border-sky-300 dark:border-sky-700 bg-sky-50/70 dark:bg-sky-950/30 text-sky-800 dark:text-sky-300 text-[11px] font-bold flex items-center gap-1 hover:bg-sky-100 cursor-pointer"
              >
                <span>+ {es.name}</span>
                <span className="font-mono text-[10px]">({es.amount})</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Active Needed Shopping List */}
      <div className="space-y-2 max-h-60 overflow-y-auto">
        {items.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">
            {lang === 'ar'
              ? 'لائحة المشتريات اللازمة فارغة حالياً — أضف صنفاً أو اختر من التقديات المتكررة أعلاه'
              : 'Liste vide — ajoutez un article ou cliquez sur vos achats fréquents'}
          </div>
        ) : (
          items.map((it) => {
            const catInfo = GROCERY_CATEGORY_LABELS[it.category || 'groceries'];
            const safePrice = Number(it.estimatedPrice) || 0;
            if (editingId === it.id) {
              return (
                <div
                  key={it.id}
                  className="p-2.5 rounded-xl bg-teal-50/50 dark:bg-teal-950/30 border border-teal-300 dark:border-teal-800 grid grid-cols-1 sm:grid-cols-12 gap-1.5"
                >
                  <input
                    type="text"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="sm:col-span-4 h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-xs font-bold outline-none"
                  />
                  <input
                    type="text"
                    value={editQty}
                    onChange={(e) => setEditQty(e.target.value)}
                    className="sm:col-span-2 h-9 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-xs outline-none"
                  />
                  <select
                    value={editCategory}
                    onChange={(e) => setEditCategory(e.target.value as ShoppingListItem['category'])}
                    className="sm:col-span-2 h-9 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-xs outline-none"
                  >
                    {Object.entries(GROCERY_CATEGORY_LABELS).map(([k, meta]) => (
                      <option key={k} value={k}>
                        {lang === 'ar' ? meta.ar : meta.fr}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={editPrice}
                    onChange={(e) => setEditPrice(e.target.value)}
                    placeholder={lang === 'ar' ? 'الثمن' : 'Prix'}
                    className="sm:col-span-2 h-9 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-xs font-mono outline-none"
                  />
                  <div className="sm:col-span-2 flex items-center justify-end gap-1">
                    <button
                      type="button"
                      onClick={() => saveEdit(it.id)}
                      className="h-9 px-2.5 rounded-lg bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="h-9 px-2.5 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            }
            return (
              <div
                key={it.id}
                className="p-3 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2"
              >
                <label className="flex items-center gap-2.5 cursor-pointer flex-1 min-w-0">
                  <input
                    type="checkbox"
                    checked={it.checked}
                    onChange={() => handleToggle(it.id)}
                    className="w-4 h-4 accent-emerald-600 rounded shrink-0"
                  />
                  <span
                    className={`text-xs font-bold truncate ${
                      it.checked ? 'line-through text-slate-400' : 'text-slate-900 dark:text-white'
                    }`}
                  >
                    {it.name}
                  </span>
                  <span className="text-[11px] text-slate-400 shrink-0">
                    · {it.quantity} · {lang === 'ar' ? catInfo.ar : catInfo.fr}
                  </span>
                </label>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="font-mono tabular-nums font-bold text-xs text-emerald-700 dark:text-emerald-400">
                    {safePrice > 0
                      ? formatMAD(safePrice, lang)
                      : lang === 'ar'
                      ? 'بدون ثمن'
                      : '—'}
                  </span>
                  <button
                    type="button"
                    onClick={() => startEdit(it)}
                    aria-label={lang === 'ar' ? 'تعديل' : 'Modifier'}
                    className="p-1.5 text-slate-400 hover:text-teal-700 dark:hover:text-emerald-400 cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => persist(items.filter((x) => x.id !== it.id))}
                    aria-label={lang === 'ar' ? 'حذف' : 'Supprimer'}
                    className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Export & Checkout Actions */}
      <div className="space-y-2.5 pt-1">
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
          <button
            type="button"
            disabled={items.length === 0}
            onClick={async () => {
              const ok = await downloadShoppingPng(items, lang, marketBasketHeaderImg);
              if (ok) {
                onNotify?.(lang === 'ar' ? 'تم حفظ اللائحة كصورة PNG' : 'Image PNG téléchargée');
              }
            }}
            className="min-h-[38px] px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 disabled:opacity-40 text-emerald-800 dark:text-emerald-300 font-bold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer"
          >
            <ImageDown className="w-3.5 h-3.5" />
            <span>{lang === 'ar' ? 'صورة PNG' : 'Image PNG'}</span>
          </button>
          <button
            type="button"
            disabled={items.length === 0}
            onClick={handleCopyList}
            className="min-h-[38px] px-3 py-2 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 hover:border-teal-500 disabled:opacity-40 text-slate-800 dark:text-slate-200 font-bold transition-colors cursor-pointer"
          >
            {copiedJustNow
              ? lang === 'ar'
                ? '✓ تم النسخ'
                : '✓ Copié'
              : lang === 'ar'
              ? 'نسخ اللائحة'
              : 'Copier liste'}
          </button>
          <button
            type="button"
            disabled={items.length === 0}
            onClick={handleExportTxt}
            className="min-h-[38px] px-3 py-2 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 hover:border-sky-500 disabled:opacity-40 text-slate-800 dark:text-slate-200 font-bold transition-colors cursor-pointer"
          >
            {lang === 'ar' ? 'تصدير TXT' : 'Export TXT'}
          </button>
          <button
            type="button"
            disabled={items.length === 0}
            onClick={handleExportCsv}
            className="min-h-[38px] px-3 py-2 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 hover:border-emerald-500 disabled:opacity-40 text-slate-800 dark:text-slate-200 font-bold transition-colors cursor-pointer"
          >
            {lang === 'ar' ? 'تصدير CSV' : 'Export CSV'}
          </button>
          <button
            type="button"
            disabled={items.length === 0}
            onClick={handleShareList}
            className="min-h-[38px] px-3 py-2 rounded-xl bg-teal-700 hover:bg-teal-600 disabled:opacity-40 text-white font-bold transition-colors cursor-pointer col-span-2 sm:col-span-1"
          >
            {lang === 'ar' ? 'مشاركة / واتساب' : 'Partager'}
          </button>
        </div>

        <button
          type="button"
          disabled={checkedItems.length === 0}
          onClick={handleCheckoutChecked}
          className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-black flex items-center justify-center gap-2 shadow-sm cursor-pointer"
        >
          <CheckCircle2 className="w-4 h-4" />
          <span>
            {checkedTotal > 0
              ? lang === 'ar'
                ? `تأكيد شراء المحدد وتسجيله كمصروف (${formatMAD(checkedTotal, lang)})`
                : `Valider la sélection en dépense (${formatMAD(checkedTotal, lang)})`
              : lang === 'ar'
              ? `إتمام المشتريات المحددة (${checkedItems.length})`
              : `Valider les articles cochés (${checkedItems.length})`}
          </span>
        </button>
      </div>
    </div>
  );
};

// =====================================================================
// 5. خزنة الإيصالات والضمانات (Receipts & Warranties Vault)
// =====================================================================
export const WarrantyVaultTool: React.FC<{ lang: Language; onNotify?: (m: string) => void }> = ({ lang, onNotify }) => {
  const [warranties, setWarranties] = useState<WarrantyItem[]>(() => loadStored(STORAGE_KEYS_NEW.warranties, []));
  const [title, setTitle] = useState('');
  const [store, setStore] = useState('');
  const [price, setPrice] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(formatToDateStr(new Date()));
  const [months, setMonths] = useState('12');

  useEffect(() => {
    const syncWarranties = () => {
      setWarranties(loadStored(STORAGE_KEYS_NEW.warranties, []));
    };
    window.addEventListener(BACKUP_RESTORED_EVENT, syncWarranties);
    window.addEventListener('storage', syncWarranties);
    return () => {
      window.removeEventListener(BACKUP_RESTORED_EVENT, syncWarranties);
      window.removeEventListener('storage', syncWarranties);
    };
  }, []);

  const persist = (next: WarrantyItem[]) => {
    setWarranties(next);
    saveStored(STORAGE_KEYS_NEW.warranties, next);
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const parsedPrice = parseFloat(price.replace(',', '.'));
    persist([
      {
        id: `war-${Date.now()}`,
        title: title.trim(),
        store: store.trim() || (lang === 'ar' ? 'متجر محلي' : 'Magasin'),
        price: Number.isFinite(parsedPrice) && parsedPrice > 0 ? parsedPrice : 0,
        purchaseDate,
        warrantyMonths: parseInt(months, 10) || 12,
      },
      ...warranties,
    ]);
    setTitle('');
    setStore('');
    setPrice('');
    onNotify?.(lang === 'ar' ? 'تم حفظ شهادة الضمان في الخزنة' : 'Garantie archivée dans le coffre');
  };

  const getExpiryInfo = (pDate: string, m: number) => {
    const parts = (pDate || '').split('-').map((n) => parseInt(n, 10));
    const start =
      parts.length === 3 && parts.every((n) => Number.isFinite(n))
        ? new Date(parts[0], parts[1] - 1, parts[2])
        : new Date(pDate);
    if (isNaN(start.getTime())) {
      return { expiryStr: pDate || '-', daysLeft: 0 };
    }
    const exp = new Date(start.getFullYear(), start.getMonth() + m, start.getDate());
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const daysLeft = Math.ceil((exp.getTime() - today.getTime()) / 86400000);
    return { expiryStr: formatToDateStr(exp), daysLeft };
  };

  return (
    <div className="space-y-4">
      <div className="p-4 rounded-2xl bg-slate-900 text-white flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-amber-400/20 flex items-center justify-center shrink-0">
          <ShieldCheck className="w-5 h-5 text-amber-300" />
        </div>
        <div>
          <h3 className="text-sm font-black">{lang === 'ar' ? 'خزنة الضمانات والإيصالات والعقود' : 'Coffre-fort Garanties & Contrats'}</h3>
          <p className="text-xs text-slate-300">
            {lang === 'ar' ? 'احتفظ بتواريخ انتهاء ضمانات الأجهزة وتأمين السيارة والاشتراكات' : 'Suivez les dates d’expiration de vos garanties, assurances et appareils'}
          </p>
        </div>
      </div>

      <form onSubmit={handleAdd} className="p-3.5 rounded-2xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700 grid grid-cols-1 sm:grid-cols-12 gap-2.5">
        <input
          type="text"
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={lang === 'ar' ? 'المنتج / العقد (ثلاجة، تأمين سيارة...)' : 'Article / Contrat...'}
          className="sm:col-span-4 h-10 px-3 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs"
        />
        <input
          type="text"
          value={store}
          onChange={(e) => setStore(e.target.value)}
          placeholder={lang === 'ar' ? 'المتجر / الشركة' : 'Enseigne / Assureur'}
          className="sm:col-span-2 h-10 px-3 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs"
        />
        <input
          type="number"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          placeholder={lang === 'ar' ? 'الثمن' : 'Prix'}
          className="sm:col-span-2 h-10 px-3 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs font-mono"
        />
        <input
          type="date"
          value={purchaseDate}
          onChange={(e) => setPurchaseDate(e.target.value)}
          className="sm:col-span-2 h-10 px-2 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs font-mono"
        />
        <select
          value={months}
          onChange={(e) => setMonths(e.target.value)}
          className="sm:col-span-2 h-10 px-2 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs font-bold"
        >
          <option value="6">{lang === 'ar' ? '6 أشهر' : '6 mois'}</option>
          <option value="12">{lang === 'ar' ? 'سنة (12 شهر)' : '1 an'}</option>
          <option value="24">{lang === 'ar' ? 'سنتان (24 شهر)' : '2 ans'}</option>
          <option value="36">{lang === 'ar' ? '3 سنوات' : '3 ans'}</option>
        </select>
        <button type="submit" className="sm:col-span-12 h-9 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5">
          <Plus className="w-4 h-4" />
          <span>{lang === 'ar' ? 'حفظ في خزنة الضمانات' : 'Archiver dans le coffre'}</span>
        </button>
      </form>

      {warranties.length === 0 ? (
        <div className="py-10 text-center text-xs text-neutral-400 border border-dashed border-neutral-200 dark:border-neutral-800 rounded-2xl">
          {lang === 'ar' ? 'الخزنة فارغة حالياً. أضف أول ضمان جهاز أو وثيقة تأمين.' : 'Aucune garantie archivée pour le moment.'}
        </div>
      ) : (
        <div className="space-y-2.5">
          {warranties.map((w) => {
            const { expiryStr, daysLeft } = getExpiryInfo(w.purchaseDate, w.warrantyMonths);
            const expired = daysLeft <= 0;
            const soon = daysLeft > 0 && daysLeft <= 30;
            return (
              <div key={w.id} className="p-3.5 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-xs font-bold text-neutral-900 dark:text-white">
                    <span>{w.title}</span>
                    <span className="text-neutral-400">· {w.store}</span>
                    {w.price > 0 && <span className="font-mono text-emerald-600">· {formatMAD(w.price, lang)}</span>}
                  </div>
                  <div className="flex items-center gap-2 text-[11px] text-neutral-500 font-mono mt-0.5">
                    <Calendar className="w-3 h-3" />
                    <span>{w.purchaseDate} → {expiryStr}</span>
                    <span className={expired ? 'text-rose-600 font-bold' : soon ? 'text-amber-600 font-bold' : 'text-emerald-600 font-bold'}>
                      {expired
                        ? (lang === 'ar' ? 'منتهي الصلاحية' : 'Expiré')
                        : (lang === 'ar' ? `متبقي ${daysLeft} يوم` : `${daysLeft} j restants`)}
                    </span>
                  </div>
                </div>
                <button type="button" onClick={() => persist(warranties.filter((x) => x.id !== w.id))} className="p-1.5 text-neutral-400 hover:text-rose-600">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
