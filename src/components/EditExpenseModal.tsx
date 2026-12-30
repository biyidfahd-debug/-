import React, { useState, useEffect, useRef, useMemo } from 'react';
import { X, Check, Calendar, Clock, Tag, Layers, AlertCircle, Compass } from 'lucide-react';
import {
  BudgetItem,
  CategoryMeta,
  DailyExpense,
  ExpenseNatureCategory,
  MonthBudget,
  OPEN_EXPENSE_NATURES,
  OPEN_EXPENSE_NATURE_ORDER,
  PaymentAccountSource,
} from '../types/budget';
import { playTapSound } from '../services/audioService';
import { Language, TRANSLATIONS } from '../i18n/translations';
import {
  formatMAD,
  getWeekNumberFromDate,
  resolveExpenseWeekNumber,
  formatToDateStr,
  PAYMENT_ACCOUNT_META,
  PAYMENT_ACCOUNT_ORDER,
  resolveExpenseNature,
  parseExpenseAmountInput,
} from '../utils/budgetUtils';

interface EditExpenseModalProps {
  isOpen: boolean;
  onClose: () => void;
  expense: DailyExpense | null;
  budgetItems: BudgetItem[];
  categoriesMeta?: CategoryMeta[];
  onSave: (expenseId: string, updatedData: Partial<DailyExpense>) => void;
  lang: Language;
  paydayStartDay?: number;
  currentBudget?: MonthBudget;
}

export const EditExpenseModal: React.FC<EditExpenseModalProps> = ({
  isOpen,
  onClose,
  expense,
  budgetItems,
  categoriesMeta = [],
  onSave,
  lang,
  paydayStartDay = 1,
  currentBudget,
}) => {
  const t = TRANSLATIONS[lang];

  const [amount, setAmount] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [itemId, setItemId] = useState<string>('');
  const [expenseNature, setExpenseNature] = useState<ExpenseNatureCategory>('essentials');
  const [customNatureLabel, setCustomNatureLabel] = useState<string>('');
  const [date, setDate] = useState<string>('');
  const [time, setTime] = useState<string>('');
  const [weekNumber, setWeekNumber] = useState<number>(1);
  const [paymentSource, setPaymentSource] = useState<PaymentAccountSource>('especes');
  const [error, setError] = useState<string | null>(null);
  const onCloseRef = useRef(onClose);
  const lastSyncedExpenseKeyRef = useRef<string | null>(null);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const customOpenCategories = useMemo(
    () => categoriesMeta.filter((c) => c.isCustom),
    [categoriesMeta]
  );

  // Sync state only when modal opens or a different expense is selected
  useEffect(() => {
    if (!isOpen || !expense) {
      lastSyncedExpenseKeyRef.current = null;
      return;
    }
    const key = `${expense.id}:${isOpen}`;
    if (lastSyncedExpenseKeyRef.current === key) return;
    lastSyncedExpenseKeyRef.current = key;

    setAmount(expense.amount.toString());
    setDescription(expense.description || '');
    setItemId(expense.itemId || '');
    setExpenseNature(resolveExpenseNature(expense, budgetItems));
    setCustomNatureLabel(expense.customNatureLabel || '');
    const d = expense.date || formatToDateStr(new Date());
    setDate(d);
    setTime(expense.time || new Date(expense.createdAt).toTimeString().slice(0, 5));
    const autoWk = currentBudget
      ? resolveExpenseWeekNumber(d, currentBudget)
      : getWeekNumberFromDate(d, undefined, undefined, paydayStartDay);
    setWeekNumber(expense.weekNumber || autoWk);
    setPaymentSource(
      expense.paymentSource === 'cih' || expense.paymentSource === 'attijari' || expense.paymentSource === 'especes'
        ? expense.paymentSource
        : 'especes'
    );
    setError(null);
  }, [isOpen, expense, budgetItems, paydayStartDay, currentBudget]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  if (!isOpen || !expense) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAmount = parseExpenseAmountInput(amount, Boolean(expense.isAdjustment));
    const isInvalid =
      parsedAmount === null ||
      (expense.isAdjustment
        ? !Number.isFinite(parsedAmount) || parsedAmount === 0
        : !Number.isFinite(parsedAmount) || parsedAmount <= 0);
    if (isInvalid || parsedAmount === null) {
      setError(lang === 'ar' ? 'يرجى إدخال مبلغ صحيح' : 'Veuillez saisir un montant valide');
      return;
    }

    const targetItem = itemId ? budgetItems.find((it) => it.id === itemId) : undefined;
    const finalDesc =
      description.trim() ||
      (targetItem ? targetItem.name : lang === 'ar' ? 'مصروف معدل' : 'Dépense');

    onSave(expense.id, {
      amount: parsedAmount,
      description: finalDesc,
      itemId: itemId || '',
      expenseNature,
      customNatureLabel: customNatureLabel.trim() || undefined,
      date,
      time: time || '12:00',
      paymentSource,
      weekNumber:
        weekNumber ||
        (currentBudget
          ? resolveExpenseWeekNumber(date, currentBudget)
          : getWeekNumberFromDate(date, undefined, undefined, paydayStartDay)),
    });

    onCloseRef.current();
  };

  const selectedItem = itemId ? budgetItems.find((it) => it.id === itemId) : undefined;
  const isFood = expenseNature === 'food' || Boolean(selectedItem?.isWeeklyFood);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="wallet-modal-unfold bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200 dark:border-neutral-800 shadow-2xl w-full max-w-lg overflow-hidden flex flex-col max-h-[92vh]"
        dir={lang === 'ar' ? 'rtl' : 'ltr'}
      >
        {/* Header */}
        <div className="p-5 border-b border-neutral-100 dark:border-neutral-800 flex items-center justify-between bg-neutral-50/60 dark:bg-neutral-800/40">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center border border-amber-500/30">
              <Tag className="w-5 h-5 stroke-[2.2]" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-neutral-900 dark:text-white">
                {lang === 'ar' ? 'تعديل المصروف المسجل' : 'Modifier la dépense enregistrée'}
              </h2>
              <p className="text-xs text-neutral-400">
                {lang === 'ar'
                  ? 'تعديل الحساب، الظرف (اختياري)، التوجيه، المبلغ والتوقيت'
                  : 'Compte, enveloppe (optionnelle), destination, montant ou heure'}
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label={lang === 'ar' ? 'إغلاق' : 'Fermer'}
            onClick={onClose}
            className="w-9 h-9 rounded-xl flex items-center justify-center text-neutral-400 hover:text-neutral-700 dark:hover:text-white hover:bg-neutral-200/50 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4 overflow-y-auto flex-1">
          {error && (
            <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 rounded-xl flex items-center gap-2 text-xs text-red-600 dark:text-red-400">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Amount input */}
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300">
              {lang === 'ar' ? 'المبلغ بالدرهم (MAD)*' : 'Montant en Dirhams (MAD)*'}
            </label>
            <div className="relative">
              <input
                type="number"
                step="any"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="w-full text-2xl font-bold font-mono ps-4 pe-16 py-3 rounded-2xl bg-neutral-50 dark:bg-neutral-800/80 border-2 border-neutral-200 focus:border-amber-500 dark:border-neutral-700 dark:focus:border-amber-400 text-neutral-900 dark:text-white outline-none transition-colors"
                autoFocus
              />
              <span className="absolute inset-y-0 end-4 flex items-center text-xs font-mono font-bold text-neutral-400 pointer-events-none">
                MAD
              </span>
            </div>
          </div>

          {/* Payment Account Selector */}
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300">
              {lang === 'ar' ? 'حساب الدفع (Espèces / CIH / التجاري)' : 'Compte débité'}
            </label>
            <div className="grid grid-cols-3 gap-2">
              {PAYMENT_ACCOUNT_ORDER.map((src) => {
                const meta = PAYMENT_ACCOUNT_META[src];
                const isSelected = paymentSource === src;
                return (
                  <button
                    key={src}
                    type="button"
                    onClick={() => setPaymentSource(src)}
                    className={`py-2 px-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-amber-500 text-white border-amber-500 shadow-xs'
                        : 'bg-neutral-50 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 border-neutral-200 dark:border-neutral-700'
                    }`}
                  >
                    <span className={`w-2 h-2 rounded-full shrink-0 ${meta.dotClass}`} />
                    <span className="truncate">{lang === 'ar' ? meta.shortAr : meta.shortFr}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Target Envelope Item (Optional) */}
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-amber-500" />
              <span>{lang === 'ar' ? 'الظرف المالي (اختياري)' : 'Enveloppe source (optionnel)'}</span>
            </label>
            <select
              value={itemId}
              onChange={(e) => setItemId(e.target.value)}
              className="w-full h-11 px-3.5 rounded-2xl bg-neutral-50 dark:bg-neutral-800/80 border border-neutral-200 focus:border-amber-500 dark:border-neutral-700 dark:focus:border-amber-400 text-neutral-900 dark:text-white text-xs font-medium outline-none transition-colors"
            >
              <option value="">
                {lang === 'ar'
                  ? '🔓 بدون سحب من أي ظرف (صرف مباشر من الرصيد فقط)'
                  : '🔓 Sans enveloppe (débit direct du compte)'}
              </option>
              {budgetItems.map((it) => (
                <option key={it.id} value={it.id}>
                  {it.name} - ({lang === 'ar' ? 'المخصص' : 'Alloué'}: {formatMAD(it.allocatedAmount, lang)})
                </option>
              ))}
            </select>
            {selectedItem ? (
              <p className="text-[11px] text-neutral-400 px-1">
                {lang === 'ar' ? 'المبلغ المخصص لهذا الظرف شهرياً: ' : 'Allocation mensuelle de cette enveloppe : '}
                <span className="font-bold text-neutral-700 dark:text-neutral-200 font-mono">
                  {formatMAD(selectedItem.allocatedAmount, lang)}
                </span>
              </p>
            ) : (
              <p className="text-[11px] text-neutral-400 px-1">
                {lang === 'ar'
                  ? 'مباشر بدون ظرف: لا يتأثر رصيد أي ظرف.'
                  : 'Direct sans enveloppe : aucune enveloppe impactée.'}
              </p>
            )}
          </div>

          {/* Open Destination / Classification */}
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 flex items-center gap-1.5">
              <Compass className="w-3.5 h-3.5 text-emerald-500" />
              <span>
                {lang === 'ar' ? 'توجيه المصروف وتصنيفه المفتوح' : 'Destination / classification ouverte'}
              </span>
            </label>
            <div className="flex flex-wrap gap-1.5">
              {OPEN_EXPENSE_NATURE_ORDER.map((key) => {
                const m = OPEN_EXPENSE_NATURES[key];
                const active = expenseNature === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      setExpenseNature(key);
                      if (key !== 'divers') setCustomNatureLabel('');
                    }}
                    className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                      active
                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs'
                        : 'bg-neutral-50 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 border-neutral-200 dark:border-neutral-700'
                    }`}
                  >
                    <span>{m.emoji}</span>
                    <span>{lang === 'ar' ? m.shortAr : m.shortFr}</span>
                  </button>
                );
              })}
              {customOpenCategories.map((cat) => {
                const catKey = cat.key || cat.id;
                const active = expenseNature === catKey;
                return (
                  <button
                    key={catKey}
                    type="button"
                    onClick={() => {
                      setExpenseNature(catKey);
                      setCustomNatureLabel('');
                    }}
                    className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                      active
                        ? 'bg-teal-600 text-white border-teal-600 shadow-2xs'
                        : 'bg-neutral-50 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 border-neutral-200 dark:border-neutral-700'
                    }`}
                  >
                    <span>📁</span>
                    <span>{lang === 'ar' ? cat.titleAr || cat.title : cat.titleFr || cat.title}</span>
                  </button>
                );
              })}
            </div>
            {expenseNature === 'divers' && (
              <input
                type="text"
                value={customNatureLabel}
                onChange={(e) => setCustomNatureLabel(e.target.value)}
                placeholder={lang === 'ar' ? 'وسم فرعي (اختياري)...' : 'Sous-étiquette divers (optionnel)...'}
                className="w-full px-3.5 py-2 rounded-xl bg-neutral-50 dark:bg-neutral-800/80 border border-neutral-200 dark:border-neutral-700 text-neutral-900 dark:text-white text-xs outline-none focus:border-amber-500"
              />
            )}
          </div>

          {/* Description */}
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300">
              {lang === 'ar' ? 'بيان / وصف المصروف' : 'Description de la dépense'}
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={lang === 'ar' ? 'مثال: تقضية خضار، طاكسي، بنزين...' : 'Ex: Déjeuner, taxi, courses...'}
              className="w-full px-3.5 py-2.5 rounded-2xl bg-neutral-50 dark:bg-neutral-800/80 border border-neutral-200 focus:border-amber-500 dark:border-neutral-700 dark:focus:border-amber-400 text-neutral-900 dark:text-white text-xs outline-none transition-colors"
            />
          </div>

          {/* Date & Time */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-neutral-400" />
                <span>{lang === 'ar' ? 'تاريخ المصروف' : 'Date de la dépense'}</span>
              </label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => {
                  const newDate = e.target.value;
                  setDate(newDate);
                  setWeekNumber(
                    currentBudget
                      ? resolveExpenseWeekNumber(newDate, currentBudget)
                      : getWeekNumberFromDate(newDate, undefined, undefined, paydayStartDay)
                  );
                }}
                className="w-full px-3.5 py-2.5 rounded-xl bg-neutral-50 dark:bg-neutral-800/80 border border-neutral-200 dark:border-neutral-700 text-neutral-900 dark:text-white text-xs font-mono outline-none focus:border-amber-500"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-neutral-400" />
                <span>{lang === 'ar' ? 'توقيت التسجيل' : 'Heure de saisie'}</span>
              </label>
              <input
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-neutral-50 dark:bg-neutral-800/80 border border-neutral-200 dark:border-neutral-700 text-neutral-900 dark:text-white text-xs font-mono outline-none focus:border-amber-500"
              />
            </div>
          </div>

          {/* Financial Week Selection for ALL expenses */}
          <div className="space-y-1.5 pt-1">
            <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300">
              {isFood
                ? lang === 'ar'
                  ? 'أسبوع التغذية التابع له'
                  : 'Semaine d’alimentation'
                : lang === 'ar'
                ? 'الأسبوع المالي المسجل فيه المصروف'
                : 'Semaine financière associée'}
            </label>
            <div className="grid grid-cols-4 gap-2">
              {[1, 2, 3, 4].map((wk) => (
                <button
                  type="button"
                  key={wk}
                  onClick={() => {
                    playTapSound();
                    setWeekNumber(wk);
                  }}
                  className={`tactile-touch py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                    weekNumber === wk
                      ? 'bg-amber-500 text-white border-amber-500 shadow-xs'
                      : 'bg-neutral-50 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 border-neutral-200 dark:border-neutral-700 hover:bg-neutral-100'
                  }`}
                >
                  {lang === 'ar' ? `الأسبوع ${wk}` : `Sem. ${wk}`}
                </button>
              ))}
            </div>
          </div>

          {/* Reconciliation indicator if it was a solde reconciliation entry */}
          {expense.isAdjustment && (
            <div className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-xl text-xs text-amber-800 dark:text-amber-300 flex items-center gap-2">
              <span className="text-base">⚖️</span>
              <span>
                {lang === 'ar'
                  ? 'هذا المصروف نتج عن عملية تسوية رصيد الجيب (Régularisation du solde).'
                  : 'Cette dépense provient d’une opération de régularisation du solde.'}
              </span>
            </div>
          )}

          {/* Footer Actions */}
          <div className="pt-4 flex items-center justify-end gap-2.5 border-t border-neutral-100 dark:border-neutral-800">
            <button
              type="button"
              onClick={() => {
                playTapSound();
                onClose();
              }}
              className="tactile-touch px-4 py-2.5 rounded-xl border border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300 text-xs font-bold hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              className="tactile-touch px-5 py-2.5 bg-amber-500 hover:bg-amber-600 active:scale-95 text-white text-xs font-bold rounded-xl transition-all shadow-md shadow-amber-500/20 flex items-center gap-1.5 cursor-pointer"
            >
              <Check className="w-4 h-4 stroke-[2.5]" />
              <span>{lang === 'ar' ? 'حفظ التعديلات' : 'Enregistrer les modifications'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

