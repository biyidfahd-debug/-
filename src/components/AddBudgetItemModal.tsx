import React, { useState, useEffect } from 'react';
import { X, Check, FolderPlus, Edit3, Clock, Layers } from 'lucide-react';
import { BudgetItem, EnvelopeCategory, ExpenseType, CategoryMeta, ENVELOPE_ICON_OPTIONS } from '../types/budget';
import { formatMAD, splitTotalEvenlyInto4 } from '../utils/budgetUtils';
import { Language, TRANSLATIONS } from '../i18n/translations';

interface AddBudgetItemModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultCategory?: EnvelopeCategory;
  defaultExpenseType?: ExpenseType;
  editingItem?: BudgetItem | null;
  onSaveItem: (item: Omit<BudgetItem, 'id'>, existingId?: string) => void;
  categoriesMeta: CategoryMeta[];
  salary: number;
  lang: Language;
}

export const AddBudgetItemModal: React.FC<AddBudgetItemModalProps> = ({
  isOpen,
  onClose,
  defaultCategory = 'essentials',
  defaultExpenseType = 'fixed',
  editingItem,
  onSaveItem,
  categoriesMeta,
  salary,
  lang,
}) => {
  const t = TRANSLATIONS[lang];

  const [name, setName] = useState('');
  const [category, setCategory] = useState<EnvelopeCategory>(defaultCategory);
  const [inputMode, setInputMode] = useState<'amount' | 'percentage'>('amount');
  const [allocatedAmount, setAllocatedAmount] = useState('');
  const [percentageStr, setPercentageStr] = useState('');
  const [expenseType, setExpenseType] = useState<ExpenseType>('fixed');
  const [notes, setNotes] = useState('');
  const [isWeeklyFood, setIsWeeklyFood] = useState(false);
  const [weeklySplitMode, setWeeklySplitMode] = useState<'auto' | 'manual'>('auto');
  const [customWeeksAlloc, setCustomWeeksAlloc] = useState<number[]>([0, 0, 0, 0]);
  const [hasDueDay, setHasDueDay] = useState(false);
  const [dueDay, setDueDay] = useState<string>('');
  const [selectedIcon, setSelectedIcon] = useState<string>('');

  useEffect(() => {
    if (editingItem) {
      setName(editingItem.name);
      setCategory(editingItem.category);
      setAllocatedAmount(editingItem.allocatedAmount.toString());
      const pct = salary > 0 ? ((editingItem.allocatedAmount / salary) * 100).toFixed(2) : '0';
      setPercentageStr(editingItem.percentage ? editingItem.percentage.toString() : pct);
      setExpenseType(editingItem.expenseType || (editingItem.dueDay ? 'fixed' : 'variable'));
      setNotes(editingItem.notes || '');
      setIsWeeklyFood(!!editingItem.isWeeklyFood);
      if (editingItem.weeklyAllocation && editingItem.weeklyAllocation.length === 4) {
        const alloc = editingItem.weeklyAllocation.map((v) => Math.max(0, Number(v) || 0));
        setCustomWeeksAlloc(alloc);
        const allEqual = alloc.every((v) => Math.abs(v - alloc[0]) < 0.01);
        setWeeklySplitMode(allEqual ? 'auto' : 'manual');
      } else {
        setCustomWeeksAlloc(splitTotalEvenlyInto4(editingItem.allocatedAmount));
        setWeeklySplitMode('auto');
      }
      setHasDueDay(!!editingItem.dueDay);
      setDueDay(editingItem.dueDay ? editingItem.dueDay.toString() : '');
      setSelectedIcon(editingItem.icon || '');
      setInputMode('amount');
    } else {
      setName('');
      setCategory(defaultCategory);
      setAllocatedAmount('');
      setPercentageStr('');
      setExpenseType(defaultExpenseType);
      setNotes('');
      setIsWeeklyFood(false);
      setWeeklySplitMode('auto');
      setCustomWeeksAlloc([0, 0, 0, 0]);
      setHasDueDay(false);
      setDueDay('');
      setSelectedIcon('');
      setInputMode('amount');
    }
  }, [editingItem, defaultCategory, defaultExpenseType, isOpen, salary]);

  if (!isOpen) return null;

  // Handlers for synchronizing Amount and Percentage
  const handleAmountChange = (val: string) => {
    setAllocatedAmount(val);
    const num = parseFloat(val.trim().replace(/,/g, '.'));
    if (Number.isFinite(num) && salary > 0) {
      setPercentageStr(((num / salary) * 100).toFixed(2));
    } else {
      setPercentageStr('');
    }
  };

  const handlePercentageChange = (val: string) => {
    setPercentageStr(val);
    const num = parseFloat(val.trim().replace(/,/g, '.'));
    if (Number.isFinite(num) && salary > 0) {
      setAllocatedAmount(((num / 100) * salary).toFixed(2));
    } else {
      setAllocatedAmount('');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    let amount = parseFloat(allocatedAmount.trim().replace(/,/g, '.'));
    if (!name.trim()) return;

    let weeklyAllocation: number[] | undefined = undefined;
    if (isWeeklyFood) {
      if (weeklySplitMode === 'manual') {
        weeklyAllocation = customWeeksAlloc.map((v) => Math.max(0, Number(v) || 0));
        amount = weeklyAllocation.reduce((s, n) => s + n, 0);
      } else {
        if (!Number.isFinite(amount) || amount < 0) return;
        weeklyAllocation = splitTotalEvenlyInto4(amount);
      }
    }
    if (!Number.isFinite(amount) || amount < 0) return;

    const parsedDueDay = hasDueDay && parseInt(dueDay, 10)
      ? Math.min(31, Math.max(1, parseInt(dueDay, 10)))
      : undefined;

    const parsedPct = parseFloat(percentageStr.trim().replace(/,/g, '.'));
    const finalPct = Number.isFinite(parsedPct) && parsedPct > 0
      ? parsedPct
      : salary > 0
      ? Number(((amount / salary) * 100).toFixed(2))
      : undefined;

    onSaveItem(
      {
        name: name.trim(),
        category,
        allocatedAmount: amount,
        percentage: finalPct,
        expenseType,
        isWeeklyFood,
        weeklyAllocation,
        dueDay: parsedDueDay,
        notes: notes.trim(),
        icon: selectedIcon || undefined,
      },
      editingItem?.id
    );

    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
      <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200 dark:border-neutral-800 w-full max-w-lg shadow-xl overflow-hidden max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="p-4 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 flex items-center justify-center">
              {editingItem ? <Edit3 className="w-4 h-4" /> : <FolderPlus className="w-4 h-4" />}
            </div>
            <h3 className="font-bold text-base text-neutral-900 dark:text-white">
              {editingItem ? t.editBudgetItem : t.addNewBudgetItem}
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body - scrollable */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto flex-1">
          {/* Name */}
          <div>
            <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">
              {t.itemName}
            </label>
            <input
              type="text"
              required
              autoFocus
              placeholder={lang === 'ar' ? 'مثال: الكراء، التغذية، اشتراك الإنترنت...' : 'Ex: Loyer, alimentation, abonnement...'}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg text-neutral-900 dark:text-white focus:outline-emerald-500"
            />
          </div>

          {/* Envelope Category Select */}
          <div>
            <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">
              {t.belongingEnvelope}
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg text-neutral-900 dark:text-white focus:outline-emerald-500 font-medium"
            >
              {categoriesMeta.map((cat) => (
                <option key={cat.id} value={cat.id} className="dark:bg-neutral-800">
                  {cat.title}
                </option>
              ))}
            </select>
          </div>

          {/* Classification: Fixed vs Variable */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
              {t.expenseTypeLabel}
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setExpenseType('fixed')}
                className={`py-2 px-3 text-xs font-semibold rounded-xl border flex items-center justify-center gap-1.5 transition-all ${
                  expenseType === 'fixed'
                    ? 'bg-purple-50 dark:bg-purple-950/50 border-purple-300 dark:border-purple-700 text-purple-900 dark:text-purple-200 font-bold'
                    : 'bg-neutral-50 dark:bg-neutral-800 border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-400'
                }`}
              >
                <Clock className="w-3.5 h-3.5 text-purple-600" />
                <span>{t.fixedType} ({lang === 'ar' ? 'إجباري/فاتورة' : 'Obligatoire'})</span>
              </button>

              <button
                type="button"
                onClick={() => setExpenseType('variable')}
                className={`py-2 px-3 text-xs font-semibold rounded-xl border flex items-center justify-center gap-1.5 transition-all ${
                  expenseType === 'variable'
                    ? 'bg-teal-50 dark:bg-teal-950/50 border-teal-300 dark:border-teal-700 text-teal-900 dark:text-teal-200 font-bold'
                    : 'bg-neutral-50 dark:bg-neutral-800 border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-400'
                }`}
              >
                <Layers className="w-3.5 h-3.5 text-teal-600" />
                <span>{t.variableType} ({lang === 'ar' ? 'يومي/مرن' : 'Flexible'})</span>
              </button>
            </div>
          </div>

          {/* Amount / Percentage Mode Toggle */}
          <div className="p-3 bg-neutral-50 dark:bg-neutral-800/60 rounded-xl border border-neutral-200 dark:border-neutral-700 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                {t.amountOrPercentage}:
              </span>
              <div className="flex items-center gap-1 bg-white dark:bg-neutral-800 p-0.5 rounded-lg border border-neutral-200 dark:border-neutral-700 text-xs">
                <button
                  type="button"
                  onClick={() => setInputMode('amount')}
                  className={`px-2.5 py-1 rounded font-medium transition-colors ${
                    inputMode === 'amount'
                      ? 'bg-emerald-600 text-white'
                      : 'text-neutral-600 dark:text-neutral-300 hover:text-neutral-900'
                  }`}
                >
                  {t.byAmount}
                </button>
                <button
                  type="button"
                  onClick={() => setInputMode('percentage')}
                  className={`px-2.5 py-1 rounded font-medium transition-colors ${
                    inputMode === 'percentage'
                      ? 'bg-emerald-600 text-white'
                      : 'text-neutral-600 dark:text-neutral-300 hover:text-neutral-900'
                  }`}
                >
                  {t.byPercentage}
                </button>
              </div>
            </div>

            {/* Inputs grid */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-neutral-500 mb-1">
                  {t.amountInMAD}
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  placeholder="Ex: 500.00"
                  value={allocatedAmount}
                  onChange={(e) => handleAmountChange(e.target.value)}
                  className="w-full px-3 py-1.5 text-base font-bold font-mono bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg text-neutral-900 dark:text-white focus:outline-emerald-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-neutral-500 mb-1">
                  {t.percentageOfSalary}
                </label>
                <div className="relative">
                  <input
                    type="number"
                    step="0.01"
                    placeholder="Ex: 10%"
                    value={percentageStr}
                    onChange={(e) => handlePercentageChange(e.target.value)}
                    className="w-full px-3 pr-7 rtl:pr-3 rtl:pl-7 py-1.5 text-base font-bold font-mono bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg text-neutral-900 dark:text-white focus:outline-emerald-500"
                  />
                  <span className="absolute right-2.5 rtl:right-auto rtl:left-2.5 top-2 text-neutral-400 font-mono text-xs pointer-events-none">
                    %
                  </span>
                </div>
              </div>
            </div>

            {salary > 0 && allocatedAmount && (
              <div className="text-[11px] text-neutral-500 font-mono flex justify-between pt-0.5">
                <span>{t.computedAmountNotice} {formatMAD(parseFloat(allocatedAmount.trim().replace(/,/g, '.')) || 0, lang)}</span>
                <span>{percentageStr || '0'}% {t.ofSalary}</span>
              </div>
            )}
          </div>

          {/* Weekly food toggle + Auto/Manual per-week split */}
          {(category === 'essentials' || isWeeklyFood) && (
            <div className="p-3 bg-neutral-50 dark:bg-neutral-800/60 rounded-xl border border-neutral-200 dark:border-neutral-700 space-y-2.5">
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="isWeeklyFood"
                  checked={isWeeklyFood}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setIsWeeklyFood(checked);
                    if (checked) {
                      const parsedAmt = parseFloat(allocatedAmount.trim().replace(/,/g, '.'));
                      const amt = Number.isFinite(parsedAmt) ? parsedAmt : 0;
                      if (customWeeksAlloc.every((v) => v === 0) && amt > 0) {
                        setCustomWeeksAlloc(splitTotalEvenlyInto4(amt));
                      }
                    }
                  }}
                  className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500"
                />
                <label htmlFor="isWeeklyFood" className="text-xs font-semibold text-neutral-700 dark:text-neutral-300 cursor-pointer">
                  {t.splitInto4Weeks}
                </label>
              </div>

              {isWeeklyFood && (
                <div className="pt-2 border-t border-neutral-200 dark:border-neutral-700 space-y-2.5">
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setWeeklySplitMode('auto');
                        const parsedAmt = parseFloat(allocatedAmount.trim().replace(/,/g, '.'));
                        const amt = Number.isFinite(parsedAmt) ? parsedAmt : 0;
                        setCustomWeeksAlloc(splitTotalEvenlyInto4(amt));
                      }}
                      className={`py-1.5 px-2.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                        weeklySplitMode === 'auto'
                          ? 'bg-emerald-600 border-emerald-600 text-white'
                          : 'bg-white dark:bg-neutral-900 border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300'
                      }`}
                    >
                      {lang === 'ar' ? 'تقسيم تلقائي (25% × 4)' : 'Répartition auto (25% × 4)'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setWeeklySplitMode('manual');
                        if (customWeeksAlloc.every((v) => v === 0)) {
                          const parsedAmt = parseFloat(allocatedAmount.trim().replace(/,/g, '.'));
                          const amt = Number.isFinite(parsedAmt) ? parsedAmt : 0;
                          setCustomWeeksAlloc(splitTotalEvenlyInto4(amt));
                        }
                      }}
                      className={`py-1.5 px-2.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                        weeklySplitMode === 'manual'
                          ? 'bg-teal-700 border-teal-700 text-white'
                          : 'bg-white dark:bg-neutral-900 border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300'
                      }`}
                    >
                      {lang === 'ar' ? 'تحديد يدوي لكل أسبوع' : 'Manuel par semaine'}
                    </button>
                  </div>

                  {weeklySplitMode === 'manual' && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {[0, 1, 2, 3].map((idx) => (
                        <div key={idx}>
                          <label className="block text-[10.5px] font-bold text-neutral-500 dark:text-neutral-400 mb-1">
                            {lang === 'ar' ? `الأسبوع ${idx + 1}` : `Semaine ${idx + 1}`}
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={customWeeksAlloc[idx] ?? 0}
                            onChange={(e) => {
                              const parsedNext = parseFloat(e.target.value.trim().replace(/,/g, '.'));
                              const nextVal = e.target.value === '' ? 0 : Math.max(0, Number.isFinite(parsedNext) ? parsedNext : 0);
                              const nextArr = [...customWeeksAlloc];
                              nextArr[idx] = nextVal;
                              setCustomWeeksAlloc(nextArr);
                              const newSum = nextArr.reduce((s, n) => s + n, 0);
                              handleAmountChange(String(newSum));
                            }}
                            className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums font-bold bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 rounded-lg text-neutral-900 dark:text-white focus:outline-emerald-500"
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Fixed Bill Due Date Toggle */}
          <div className="p-3 bg-neutral-50 dark:bg-neutral-800/60 rounded-xl border border-neutral-200 dark:border-neutral-700 space-y-2">
            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="hasDueDay"
                checked={hasDueDay}
                onChange={(e) => setHasDueDay(e.target.checked)}
                className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500"
              />
              <label htmlFor="hasDueDay" className="text-xs font-semibold text-neutral-700 dark:text-neutral-300 cursor-pointer">
                {t.fixedBillToggle}
              </label>
            </div>

            {hasDueDay && (
              <div className="pt-1">
                <label className="block text-[11px] font-medium text-neutral-600 dark:text-neutral-400 mb-1">
                  {t.dueDayLabel}
                </label>
                <input
                  type="number"
                  min={1}
                  max={31}
                  placeholder={t.dueDayPlaceholder}
                  value={dueDay}
                  onChange={(e) => setDueDay(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg text-neutral-900 dark:text-white font-mono focus:outline-emerald-500"
                />
              </div>
            )}
          </div>

          {/* Envelope Icon Selector */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                {lang === 'ar' ? 'أيقونة الظرف البصرية' : 'Icône de l’enveloppe'}
              </label>
              <button
                type="button"
                onClick={() => setSelectedIcon('')}
                className={`px-2 py-0.5 rounded-lg text-[10.5px] font-bold border transition-colors cursor-pointer ${
                  selectedIcon === ''
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-white dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 border-neutral-200 dark:border-neutral-700'
                }`}
              >
                {lang === 'ar' ? '✨ تلقائي حسب الاسم' : '✨ Auto selon le nom'}
              </button>
            </div>
            <div className="grid grid-cols-6 sm:grid-cols-9 gap-1.5 max-h-36 overflow-y-auto p-1 bg-neutral-50 dark:bg-neutral-800/80 rounded-xl border border-neutral-200 dark:border-neutral-700">
              {ENVELOPE_ICON_OPTIONS.map((opt) => {
                const isSelected = selectedIcon === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    title={lang === 'ar' ? opt.labelAr : opt.labelFr}
                    onClick={() => setSelectedIcon(opt.id)}
                    className={`p-2 rounded-xl flex flex-col items-center justify-center transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-emerald-600 text-white shadow-sm ring-2 ring-emerald-400'
                        : 'bg-white dark:bg-neutral-900 text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 border border-neutral-200 dark:border-neutral-700'
                    }`}
                  >
                    <span className="text-lg leading-none">{opt.symbol}</span>
                    <span className="text-[9px] font-medium truncate max-w-full mt-1">
                      {lang === 'ar' ? opt.labelAr.split('/')[0] : opt.labelFr}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Notes */}
          <div>
            <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">
              {t.notesOrDetails}
            </label>
            <input
              type="text"
              placeholder={lang === 'ar' ? 'مثال: أداء في الأسبوع الأول...' : 'Ex: À payer le 10 du mois...'}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg text-neutral-900 dark:text-white focus:outline-emerald-500"
            />
          </div>

          {/* Actions */}
          <div className="pt-2 flex items-center justify-end gap-2 border-t border-neutral-100 dark:border-neutral-800 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-lg transition-colors"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors flex items-center gap-1.5 shadow-xs"
            >
              <Check className="w-4 h-4" />
              <span>{editingItem ? t.saveChanges : t.saveItem}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
