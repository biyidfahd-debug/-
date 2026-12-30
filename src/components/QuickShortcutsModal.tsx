import React, { useState, useEffect } from 'react';
import {
  X,
  Plus,
  Trash2,
  Sparkles,
  ShoppingBag,
  Coffee,
  Fuel,
  Tag,
  Receipt,
  Utensils,
  Car,
  Pill,
} from 'lucide-react';
import {
  QuickExpenseShortcut,
  BudgetItem,
  ExpenseNatureCategory,
  OPEN_EXPENSE_NATURES,
  OPEN_EXPENSE_NATURE_ORDER,
} from '../types/budget';
import { Language } from '../i18n/translations';
import { formatMAD, suggestNatureForEnvelope, getExpenseNatureMeta } from '../utils/budgetUtils';

interface QuickShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
  shortcuts: QuickExpenseShortcut[];
  budgetItems: BudgetItem[];
  onAddShortcut: (shortcut: Omit<QuickExpenseShortcut, 'id'>) => void;
  onDeleteShortcut: (id: string) => void;
  lang: Language;
}

const AVAILABLE_ICONS = [
  { name: 'ShoppingBag', labelAr: 'تقضية وسوق', icon: <ShoppingBag className="w-4 h-4 text-emerald-600" /> },
  { name: 'Coffee', labelAr: 'قهوة وسناك', icon: <Coffee className="w-4 h-4 text-amber-600" /> },
  { name: 'Fuel', labelAr: 'بنزين / إيسانص', icon: <Fuel className="w-4 h-4 text-blue-600" /> },
  { name: 'Tag', labelAr: 'طاكسي وتنقل', icon: <Car className="w-4 h-4 text-purple-600" /> },
  { name: 'Utensils', labelAr: 'مطعم وغداء', icon: <Utensils className="w-4 h-4 text-orange-600" /> },
  { name: 'Receipt', labelAr: 'فواتير ومحل', icon: <Receipt className="w-4 h-4 text-teal-600" /> },
  { name: 'Pill', labelAr: 'صيدلية وصحة', icon: <Pill className="w-4 h-4 text-rose-600" /> },
];

export const QuickShortcutsModal: React.FC<QuickShortcutsModalProps> = ({
  isOpen,
  onClose,
  shortcuts,
  budgetItems,
  onAddShortcut,
  onDeleteShortcut,
  lang,
}) => {
  const [label, setLabel] = useState('');
  const [amount, setAmount] = useState('');
  const [selectedItemId, setSelectedItemId] = useState('');
  const [expenseNature, setExpenseNature] = useState<ExpenseNatureCategory>('essentials');
  const [selectedIcon, setSelectedIcon] = useState('ShoppingBag');

  useEffect(() => {
    if (!isOpen) return;
    if (selectedItemId && !budgetItems.some((it) => it.id === selectedItemId)) {
      setSelectedItemId('');
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose, budgetItems, selectedItemId]);

  if (!isOpen) return null;

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAmount = parseFloat(amount.trim().replace(/,/g, '.'));
    if (!label.trim() || !Number.isFinite(parsedAmount) || parsedAmount <= 0) return;

    onAddShortcut({
      label: label.trim(),
      amount: parsedAmount,
      itemId: selectedItemId || '',
      expenseNature,
      iconName: selectedIcon,
      isAutoDetected: false,
    });

    setLabel('');
    setAmount('');
  };

  const manualShortcuts = shortcuts.filter((s) => !s.isAutoDetected);
  const autoShortcuts = shortcuts.filter((s) => s.isAutoDetected);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200 dark:border-neutral-800 shadow-2xl w-full max-w-lg overflow-hidden flex flex-col max-h-[92vh]"
        dir={lang === 'ar' ? 'rtl' : 'ltr'}
      >
        {/* Header */}
        <div className="p-5 border-b border-neutral-100 dark:border-neutral-800 flex items-center justify-between bg-neutral-50/60 dark:bg-neutral-800/40">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center border border-emerald-500/30">
              <Sparkles className="w-5 h-5 stroke-[2.2]" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-neutral-900 dark:text-white">
                {lang === 'ar' ? 'إدارة الاختصارات السريعة' : 'Gestion des raccourcis rapides'}
              </h2>
              <p className="text-xs text-neutral-400">
                {lang === 'ar' ? 'اختصارات بضغطة واحدة لتسجيل مصاريفك المتكررة' : 'Raccourcis en 1-clic pour vos dépenses courantes'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={lang === 'ar' ? 'إغلاق' : 'Fermer'}
            className="w-10 h-10 rounded-xl flex items-center justify-center text-neutral-400 hover:text-neutral-700 dark:hover:text-white hover:bg-neutral-200/50 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-5 sm:p-6 space-y-5 overflow-y-auto flex-1">
          {/* Add Shortcut Form */}
          <form onSubmit={handleAdd} className="p-4 bg-neutral-50 dark:bg-neutral-800/50 rounded-2xl border border-neutral-200/80 dark:border-neutral-700/80 space-y-3">
            <h3 className="text-xs font-bold text-neutral-800 dark:text-neutral-200 flex items-center gap-1.5">
              <Plus className="w-3.5 h-3.5 text-emerald-600" />
              <span>{lang === 'ar' ? 'إضافة اختصار جديد يدوياً' : 'Ajouter un nouveau raccourci manuel'}</span>
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-neutral-500 mb-1">
                  {lang === 'ar' ? 'اسم المصروف / التسمية' : 'Nom du raccourci'}
                </label>
                <input
                  type="text"
                  required
                  placeholder={lang === 'ar' ? 'مثال: قهوة الصباح، غداء...' : 'Ex: Café du matin'}
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-neutral-900 dark:text-white outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-neutral-500 mb-1">
                  {lang === 'ar' ? 'المبلغ بالدرهم (MAD)' : 'Montant en MAD'}
                </label>
                <input
                  type="number"
                  step="any"
                  required
                  placeholder="0.00"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono font-bold rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-neutral-900 dark:text-white outline-none focus:border-emerald-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-neutral-500 mb-1">
                  {lang === 'ar' ? 'مصدر الظرف (اختياري)' : 'Enveloppe source (optionnel)'}
                </label>
                <select
                  value={selectedItemId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setSelectedItemId(nextId);
                    if (nextId) {
                      const it = budgetItems.find((i) => i.id === nextId);
                      if (it) setExpenseNature(suggestNatureForEnvelope(it));
                    }
                  }}
                  className="w-full h-9 px-2.5 text-xs rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-neutral-900 dark:text-white outline-none focus:border-emerald-500"
                >
                  <option value="">
                    {lang === 'ar' ? '🔓 بدون ظرف (مباشر من الحساب)' : '🔓 Sans enveloppe (direct)'}
                  </option>
                  {budgetItems.map((it) => (
                    <option key={it.id} value={it.id}>
                      {it.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-neutral-500 mb-1">
                  {lang === 'ar' ? 'التوجيه المفتوح' : 'Destination ouverte'}
                </label>
                <select
                  value={expenseNature}
                  onChange={(e) => setExpenseNature(e.target.value as ExpenseNatureCategory)}
                  className="w-full h-9 px-2.5 text-xs rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-neutral-900 dark:text-white outline-none focus:border-emerald-500"
                >
                  {OPEN_EXPENSE_NATURE_ORDER.map((k) => {
                    const m = OPEN_EXPENSE_NATURES[k];
                    return (
                      <option key={k} value={k}>
                        {m.emoji} {lang === 'ar' ? m.shortAr : m.shortFr}
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-neutral-500 mb-1">
                {lang === 'ar' ? 'الأيقونة' : 'Icône'}
              </label>
              <div className="flex items-center gap-1.5 overflow-x-auto py-0.5">
                {AVAILABLE_ICONS.map((ic) => (
                  <button
                    type="button"
                    key={ic.name}
                    onClick={() => setSelectedIcon(ic.name)}
                    className={`p-2 rounded-xl border transition-all ${
                      selectedIcon === ic.name
                        ? 'bg-emerald-100 dark:bg-emerald-950/60 border-emerald-500 shadow-2xs scale-105'
                        : 'bg-white dark:bg-neutral-900 border-neutral-200 dark:border-neutral-700 hover:bg-neutral-100'
                    }`}
                  >
                    {ic.icon}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl transition-all flex items-center justify-center gap-1.5 shadow-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{lang === 'ar' ? 'حفظ هذا الاختصار' : 'Enregistrer le raccourci'}</span>
            </button>
          </form>

          {/* Auto-detected list */}
          {autoShortcuts.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-amber-700 dark:text-amber-400">
                <Sparkles className="w-3.5 h-3.5" />
                <span>{lang === 'ar' ? 'اختصارات تم اكتشافها تلقائياً من مصاريفك المتكررة' : 'Raccourcis auto-détectés (récurrents)'}</span>
              </div>
              <div className="space-y-2">
                {autoShortcuts.map((sc) => (
                  <div
                    key={sc.id}
                    className="p-3 bg-amber-50/60 dark:bg-amber-950/30 rounded-2xl border border-amber-200/80 dark:border-amber-800/60 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-xl bg-amber-100 dark:bg-amber-900/50 flex items-center justify-center">
                        <Sparkles className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                      </div>
                      <div>
                        <div className="font-bold text-neutral-900 dark:text-white flex items-center gap-1.5">
                          <span>{sc.label}</span>
                          <span className="text-[10px] font-semibold bg-amber-200/80 dark:bg-amber-800/80 text-amber-900 dark:text-amber-200 px-1.5 py-0.5 rounded-full">
                            {lang === 'ar' ? `تكرر ${sc.frequencyCount || 2} مرات` : `${sc.frequencyCount || 2}x récurrent`}
                          </span>
                        </div>
                        <div className="text-[11px] text-neutral-500 font-mono">
                          {formatMAD(sc.amount, lang)}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteShortcut(sc.id)}
                      aria-label={lang === 'ar' ? 'حذف الاختصار' : 'Supprimer'}
                      className="w-9 h-9 flex items-center justify-center text-neutral-400 hover:text-red-500 rounded-lg hover:bg-white dark:hover:bg-neutral-800 transition-colors cursor-pointer"
                      title={lang === 'ar' ? 'إخفاء أو حذف' : 'Supprimer'}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Manual Shortcuts List */}
          <div className="space-y-2">
            <h4 className="text-xs font-bold text-neutral-700 dark:text-neutral-300">
              {lang === 'ar' ? 'الاختصارات اليدوية الثابتة' : 'Raccourcis manuels enregistrés'}
            </h4>
            {manualShortcuts.length === 0 ? (
              <p className="text-xs text-neutral-400 italic">
                {lang === 'ar' ? 'لا توجد اختصارات يدوية بعد.' : 'Aucun raccourci manuel pour le moment.'}
              </p>
            ) : (
              <div className="divide-y divide-neutral-100 dark:divide-neutral-800 bg-neutral-50/50 dark:bg-neutral-800/30 rounded-2xl border border-neutral-200/60 dark:border-neutral-700/60 overflow-hidden">
                {manualShortcuts.map((sc) => {
                  const natureMeta = sc.expenseNature
                    ? getExpenseNatureMeta(sc.expenseNature, [], lang)
                    : null;
                  const linkedEnv = sc.itemId
                    ? budgetItems.find((i) => i.id === sc.itemId)
                    : null;
                  return (
                    <div
                      key={sc.id}
                      className="p-3 flex items-center justify-between gap-3 text-xs hover:bg-neutral-100/50 dark:hover:bg-neutral-800/50 transition-colors"
                    >
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
                          <Tag className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="font-bold text-neutral-900 dark:text-white flex items-center gap-1.5 flex-wrap">
                            <span>{sc.label}</span>
                            {natureMeta && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-semibold">
                                {natureMeta.emoji} {natureMeta.shortLabel}
                              </span>
                            )}
                            <span className="text-[10px] text-neutral-400 font-normal">
                              {linkedEnv
                                ? linkedEnv.name
                                : lang === 'ar'
                                ? 'مباشر بدون ظرف'
                                : 'Direct'}
                            </span>
                          </div>
                          <div className="text-[11px] text-neutral-500 font-mono">
                            {formatMAD(sc.amount, lang)}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteShortcut(sc.id)}
                        aria-label={lang === 'ar' ? 'حذف الاختصار' : 'Supprimer'}
                        className="w-9 h-9 flex items-center justify-center text-neutral-400 hover:text-red-500 rounded-lg hover:bg-white dark:hover:bg-neutral-800 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-neutral-100 dark:border-neutral-800 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-5 py-2 bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-900 text-xs font-bold rounded-xl hover:opacity-90 transition-opacity cursor-pointer"
          >
            {lang === 'ar' ? 'تم / إغلاق' : 'Fermer'}
          </button>
        </div>
      </div>
    </div>
  );
};

