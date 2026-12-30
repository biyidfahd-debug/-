import React, { useState, useEffect } from 'react';
import {
  X,
  Calendar,
  Plus,
  Trash2,
  Edit3,
  CheckCircle2,
  AlertTriangle,
  Copy,
  Layers,
  Sparkles,
  ArrowRight,
  Check,
  FolderPlus,
  Landmark,
} from 'lucide-react';
import { MonthBudget } from '../types/budget';
import { Language, TRANSLATIONS } from '../i18n/translations';
import {
  getMonthId,
  parseMonthId,
  getMonthLabel,
  getBudgetCycleRangeLabel,
  formatMAD,
  calculateTotalSpent,
  parseExpenseAmountInput,
  getBudgetRemainingBalance,
  getBudgetExtraIncome,
} from '../utils/budgetUtils';
import { playTapSound, playSuccessSound, playDeleteSound } from '../services/audioService';

interface MonthManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  months: Record<string, MonthBudget>;
  activeMonthId: string;
  onSelectMonth: (year: number, month: number) => void;
  onCreateMonth: (
    year: number,
    month: number,
    salary: number,
    templateMode: 'clone_active' | 'blank' | 'rule_50_30_20',
    paydayDay: number,
    notes?: string,
    paydayCycleDirection?: 'starts_on_payday' | 'ends_on_payday',
    customCycleStartDate?: string,
    customCycleEndDate?: string
  ) => void;
  onUpdateMonth: (
    monthId: string,
    updatedData: {
      salary: number;
      notes?: string;
      paydayStartDay?: number;
      paydayCycleDirection?: 'starts_on_payday' | 'ends_on_payday';
      customCycleStartDate?: string;
      customCycleEndDate?: string;
    }
  ) => void;
  onDeleteMonth: (monthId: string) => void;
  onOpenPaydayArrival?: (targetMonthId: string) => void;
  lang: Language;
}

export const MonthManagerModal: React.FC<MonthManagerModalProps> = ({
  isOpen,
  onClose,
  months,
  activeMonthId,
  onSelectMonth,
  onCreateMonth,
  onUpdateMonth,
  onDeleteMonth,
  onOpenPaydayArrival,
  lang,
}) => {
  const t = TRANSLATIONS[lang];

  // Active view tab: 'list' (عرض ومسح وتعديل) | 'create' (إنشاء ميزانية شهر جديدة)
  const [activeTab, setActiveTab] = useState<'list' | 'create'>('list');

  // Creation form state
  const initialParsed = parseMonthId(activeMonthId);
  const initialNextMonth = initialParsed.month === 12 ? 1 : initialParsed.month + 1;
  const initialNextYear = initialParsed.month === 12 ? initialParsed.year + 1 : initialParsed.year;
  const [createYear, setCreateYear] = useState<number>(initialNextYear);
  const [createMonth, setCreateMonth] = useState<number>(initialNextMonth);
  const [createSalary, setCreateSalary] = useState<string>(
    String(months[activeMonthId]?.salary ?? 7139.29)
  );
  const [createTemplate, setCreateTemplate] = useState<'clone_active' | 'blank' | 'rule_50_30_20'>('clone_active');
  const [createPayday, setCreatePayday] = useState<number>(months[activeMonthId]?.paydayStartDay || 1);
  const [createDirection, setCreateDirection] = useState<'starts_on_payday' | 'ends_on_payday'>(
    months[activeMonthId]?.paydayCycleDirection || 'starts_on_payday'
  );
  const [createUseCustomPeriod, setCreateUseCustomPeriod] = useState<boolean>(false);
  const [createCustomStart, setCreateCustomStart] = useState<string>('');
  const [createCustomEnd, setCreateCustomEnd] = useState<string>('');
  const [createNotes, setCreateNotes] = useState<string>('');
  const [formError, setFormError] = useState<string>('');

  // Editing single month state
  const [editingMonthId, setEditingMonthId] = useState<string | null>(null);
  const [editSalary, setEditSalary] = useState<string>('');
  const [editPayday, setEditPayday] = useState<number>(28);
  const [editDirection, setEditDirection] = useState<'starts_on_payday' | 'ends_on_payday'>('starts_on_payday');
  const [editUseCustomPeriod, setEditUseCustomPeriod] = useState<boolean>(false);
  const [editCustomStart, setEditCustomStart] = useState<string>('');
  const [editCustomEnd, setEditCustomEnd] = useState<string>('');
  const [editNotes, setEditNotes] = useState<string>('');

  // Deletion confirmation state
  const [deletingMonthId, setDeletingMonthId] = useState<string | null>(null);
  const [listNotice, setListNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setEditingMonthId(null);
    setDeletingMonthId(null);
    setFormError('');
    setListNotice(null);

    const parsed = parseMonthId(activeMonthId);
    let ny = parsed.year;
    let nm = parsed.month;
    for (let i = 0; i < 24; i++) {
      nm += 1;
      if (nm > 12) {
        nm = 1;
        ny += 1;
      }
      if (!months[getMonthId(ny, nm)]) break;
    }
    setCreateYear(ny);
    setCreateMonth(nm);
    if (months[activeMonthId]) {
      setCreateSalary(String(months[activeMonthId].salary));
      setCreatePayday(months[activeMonthId].paydayStartDay || 1);
      setCreateDirection(months[activeMonthId].paydayCycleDirection || 'starts_on_payday');
    }

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose, activeMonthId, months]);

  if (!isOpen) return null;

  const monthKeys = Object.keys(months).sort();

  const handleStartEdit = (b: MonthBudget) => {
    playTapSound();
    setEditingMonthId(b.id);
    setEditSalary(String(b.salary));
    setEditPayday(b.paydayStartDay || 1);
    setEditDirection(b.paydayCycleDirection || 'starts_on_payday');
    const hasCustom = Boolean(b.customCycleStartDate && b.customCycleEndDate);
    setEditUseCustomPeriod(hasCustom);
    setEditCustomStart(b.customCycleStartDate || '');
    setEditCustomEnd(b.customCycleEndDate || '');
    setEditNotes(b.notes || '');
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMonthId) return;
    const numSalary = parseExpenseAmountInput(editSalary);
    if (numSalary === null || !Number.isFinite(numSalary) || numSalary <= 0) return;

    const validCustom =
      editUseCustomPeriod &&
      editCustomStart &&
      editCustomEnd &&
      editCustomStart <= editCustomEnd;

    playSuccessSound();
    onUpdateMonth(editingMonthId, {
      salary: numSalary,
      paydayStartDay: editPayday,
      paydayCycleDirection: editPayday === 1 ? 'starts_on_payday' : editDirection,
      customCycleStartDate: validCustom ? editCustomStart : undefined,
      customCycleEndDate: validCustom ? editCustomEnd : undefined,
      notes: editNotes.trim(),
    });
    setEditingMonthId(null);
  };

  const handleConfirmDelete = () => {
    if (!deletingMonthId) return;
    if (monthKeys.length <= 1) {
      setListNotice(lang === 'ar' ? 'لا يمكن حذف الميزانية الوحيدة المتبقية في التطبيق.' : 'Impossible de supprimer l’unique mois restant.');
      setDeletingMonthId(null);
      return;
    }
    setListNotice(null);
    playDeleteSound();
    onDeleteMonth(deletingMonthId);
    setDeletingMonthId(null);
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const targetId = getMonthId(createYear, createMonth);
    if (months[targetId]) {
      setFormError(
        lang === 'ar'
          ? `ميزانية شهر ${getMonthLabel(createYear, createMonth, lang)} موجودة بالفعل في التطبيق!`
          : `Le budget de ${getMonthLabel(createYear, createMonth, lang)} existe déjà !`
      );
      return;
    }

    const numSalary = parseExpenseAmountInput(createSalary);
    if (numSalary === null || !Number.isFinite(numSalary) || numSalary <= 0) {
      setFormError(lang === 'ar' ? 'يرجى إدخال مبلغ صالير صحيح.' : 'Veuillez saisir un montant de salaire valide.');
      return;
    }

    const validCustom =
      createUseCustomPeriod &&
      createCustomStart &&
      createCustomEnd &&
      createCustomStart <= createCustomEnd;

    playSuccessSound();
    onCreateMonth(
      createYear,
      createMonth,
      numSalary,
      createTemplate,
      createPayday,
      createNotes.trim(),
      createPayday === 1 ? 'starts_on_payday' : createDirection,
      validCustom ? createCustomStart : undefined,
      validCustom ? createCustomEnd : undefined
    );

    setActiveTab('list');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-2xl bg-white dark:bg-neutral-900 rounded-3xl shadow-2xl border border-neutral-200 dark:border-neutral-800 flex flex-col max-h-[92vh] overflow-hidden"
        dir={lang === 'ar' ? 'rtl' : 'ltr'}
      >
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-neutral-200 dark:border-neutral-800 bg-gradient-to-r from-emerald-900 via-teal-900 to-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 flex items-center justify-center font-bold text-lg">
              🗓️
            </div>
            <div>
              <h2 className="font-extrabold text-base sm:text-lg text-white">
                {lang === 'ar' ? 'إدارة ميزانيات الشهور (إنشاء / تعديل / مسح)' : 'Gestion des Budgets Mensuels'}
              </h2>
              <p className="text-xs text-emerald-200/80">
                {lang === 'ar'
                  ? 'التحكم الكامل في شهور السنة المالية وإضافة شهور جديدة وحذف غير المرغوب فيها'
                  : 'Créer, modifier ou supprimer des mensualités en toute flexibilité'}
              </p>
            </div>
          </div>

          <button
            onClick={() => {
              playTapSound();
              onClose();
            }}
            className="p-2 rounded-xl text-neutral-300 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab switcher: List & Manage vs Create New */}
        <div className="flex border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 px-4 pt-3 gap-2 shrink-0">
          <button
            onClick={() => {
              playTapSound();
              setActiveTab('list');
              setEditingMonthId(null);
            }}
            className={`pb-3 px-4 text-xs font-bold transition-all border-b-2 flex items-center gap-2 ${
              activeTab === 'list'
                ? 'border-emerald-600 text-emerald-700 dark:text-emerald-400'
                : 'border-transparent text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200'
            }`}
          >
            <Calendar className="w-4 h-4" />
            <span>{lang === 'ar' ? `شهور الميزانية الحالية (${monthKeys.length})` : `Budgets existants (${monthKeys.length})`}</span>
          </button>

          <button
            onClick={() => {
              playTapSound();
              setActiveTab('create');
              setEditingMonthId(null);
            }}
            className={`pb-3 px-4 text-xs font-bold transition-all border-b-2 flex items-center gap-2 ${
              activeTab === 'create'
                ? 'border-emerald-600 text-emerald-700 dark:text-emerald-400'
                : 'border-transparent text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200'
            }`}
          >
            <FolderPlus className="w-4 h-4 text-emerald-600" />
            <span>{lang === 'ar' ? '➕ إنشاء ميزانية شهر جديدة' : '➕ Créer un nouveau mois'}</span>
          </button>
        </div>

        {/* Body Container */}
        <div className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-4">
          {/* TAB 1: List and Manage Months */}
          {activeTab === 'list' && (
            <div className="space-y-3">
              {listNotice && (
                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-xs font-bold flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{listNotice}</span>
                  </div>
                  <button type="button" onClick={() => setListNotice(null)} className="text-xs font-bold underline">
                    {lang === 'ar' ? 'إغلاق' : 'Fermer'}
                  </button>
                </div>
              )}

              {/* Deletion confirmation banner if triggered */}
              {deletingMonthId && (
                <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 text-rose-900 dark:text-rose-200 space-y-2 animate-in zoom-in-95 duration-150">
                  <div className="flex items-center gap-2 font-bold text-sm">
                    <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
                    <span>
                      {lang === 'ar'
                        ? `تأكيد مسح ميزانية شهر ${getMonthLabel(months[deletingMonthId]?.year, months[deletingMonthId]?.month, lang)}؟`
                        : `Confirmer la suppression du mois ${deletingMonthId} ?`}
                    </span>
                  </div>
                  <p className="text-xs text-rose-700 dark:text-rose-300">
                    {lang === 'ar'
                      ? 'سيتم حذف كافة الأظرفة والمصاريف المسجلة في هذا الشهر نهائياً من التطبيق. هذا الإجراء لا يمكن التراجع عنه.'
                      : 'Toutes les dépenses et enveloppes de ce mois seront définitivement effacées.'}
                  </p>
                  <div className="flex items-center gap-2 pt-1 justify-end">
                    <button
                      onClick={() => setDeletingMonthId(null)}
                      className="px-3 py-1.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-xs font-bold text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100"
                    >
                      {lang === 'ar' ? 'إلغاء' : 'Annuler'}
                    </button>
                    <button
                      onClick={handleConfirmDelete}
                      className="px-4 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-xs flex items-center gap-1.5"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{lang === 'ar' ? 'نعم، مسح الميزانية' : 'Oui, supprimer'}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Editing single month inline modal */}
              {editingMonthId && months[editingMonthId] && (
                <form
                  onSubmit={handleSaveEdit}
                  className="p-4 rounded-2xl bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-300 dark:border-emerald-800 space-y-3 animate-in fade-in duration-200"
                >
                  <div className="flex items-center justify-between border-b border-emerald-200 dark:border-emerald-800 pb-2">
                    <div className="flex items-center gap-2">
                      <Edit3 className="w-4 h-4 text-emerald-600" />
                      <h3 className="font-extrabold text-sm text-neutral-900 dark:text-white">
                        {lang === 'ar'
                          ? `تعديل ميزانية شهر ${getMonthLabel(months[editingMonthId].year, months[editingMonthId].month, lang)}`
                          : `Modifier le budget de ${editingMonthId}`}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setEditingMonthId(null)}
                      className="text-xs text-neutral-500 hover:text-neutral-800"
                    >
                      ✕
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div>
                      <label className="block font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                        {lang === 'ar' ? 'الصالير (مبلغ الأجرة بالدرهم):' : 'Salaire mensuel (MAD) :'}
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={editSalary}
                        onChange={(e) => setEditSalary(e.target.value)}
                        className="w-full h-10 px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-800 font-bold font-mono text-neutral-900 dark:text-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                        {lang === 'ar' ? 'يوم صب الأجرة (بداية الدورة):' : 'Jour de paie :'}
                      </label>
                      <input
                        type="number"
                        min="1"
                        max="31"
                        value={editPayday}
                        onChange={(e) => {
                          const v = parseInt(e.target.value, 10);
                          setEditPayday(Number.isFinite(v) ? Math.max(1, Math.min(31, v)) : 1);
                        }}
                        className="w-full h-10 px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-800 font-bold font-mono text-neutral-900 dark:text-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  {editPayday > 1 && (
                    <div className="grid grid-cols-2 gap-2 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setEditDirection('starts_on_payday')}
                        className={`min-h-[38px] px-2.5 py-1.5 rounded-xl border font-bold cursor-pointer ${
                          editDirection === 'starts_on_payday'
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-white dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 border-neutral-300 dark:border-neutral-700'
                        }`}
                      >
                        {lang === 'ar' ? `يبدأ من يوم ${editPayday}` : `Démarre le ${editPayday}`}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditDirection('ends_on_payday')}
                        className={`min-h-[38px] px-2.5 py-1.5 rounded-xl border font-bold cursor-pointer ${
                          editDirection === 'ends_on_payday'
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-white dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 border-neutral-300 dark:border-neutral-700'
                        }`}
                      >
                        {lang === 'ar' ? `ينتهي قبل يوم ${editPayday}` : `Finit avant le ${editPayday}`}
                      </button>
                    </div>
                  )}

                  <div className="space-y-2 pt-1">
                    <label className="inline-flex items-center gap-2 text-xs font-bold text-neutral-700 dark:text-neutral-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editUseCustomPeriod}
                        onChange={(e) => setEditUseCustomPeriod(e.target.checked)}
                        className="w-4 h-4 rounded accent-emerald-600"
                      />
                      <span>
                        {lang === 'ar'
                          ? 'تواريخ محددة لهذه الفترة المالية'
                          : 'Dates exactes pour cette période'}
                      </span>
                    </label>
                    {editUseCustomPeriod && (
                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <input
                          type="date"
                          value={editCustomStart}
                          onChange={(e) => setEditCustomStart(e.target.value)}
                          className="h-9 px-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-800 font-mono text-neutral-900 dark:text-white"
                        />
                        <input
                          type="date"
                          value={editCustomEnd}
                          onChange={(e) => setEditCustomEnd(e.target.value)}
                          className="h-9 px-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-800 font-mono text-neutral-900 dark:text-white"
                        />
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block font-bold text-neutral-700 dark:text-neutral-300 mb-1 text-xs">
                      {lang === 'ar' ? 'ملاحظات الشهر:' : 'Notes :'}
                    </label>
                    <input
                      type="text"
                      value={editNotes}
                      onChange={(e) => setEditNotes(e.target.value)}
                      placeholder={lang === 'ar' ? 'مثال: ميزانية موزونة بعد سداد الديون...' : 'Notes du mois...'}
                      className="w-full h-9 px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-xs text-neutral-900 dark:text-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                    />
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setEditingMonthId(null)}
                      className="px-3 py-1.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-xs font-bold text-neutral-700 dark:text-neutral-300"
                    >
                      {lang === 'ar' ? 'إلغاء' : 'Annuler'}
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs flex items-center gap-1.5"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{lang === 'ar' ? 'حفظ التعديلات' : 'Enregistrer'}</span>
                    </button>
                  </div>
                </form>
              )}

              {/* Month Cards Grid */}
              <div className="space-y-2.5">
                {monthKeys.map((mId) => {
                  const b = months[mId];
                  const isActive = mId === activeMonthId;
                  const totalSpent = calculateTotalSpent(b.expenses);
                  const extraIncome = getBudgetExtraIncome(b);
                  const remainingSolde = getBudgetRemainingBalance(b);

                  return (
                    <div
                      key={mId}
                      className={`p-4 rounded-2xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        isActive
                          ? 'bg-gradient-to-r from-emerald-50 via-teal-50 to-white dark:from-emerald-950/40 dark:via-teal-950/30 dark:to-neutral-900 border-emerald-400 dark:border-emerald-600 shadow-sm'
                          : 'bg-white dark:bg-neutral-900 border-neutral-200 dark:border-neutral-800 hover:border-neutral-300'
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="font-extrabold text-sm text-neutral-900 dark:text-white flex items-center gap-1.5">
                            <Calendar className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                            <span>{getMonthLabel(b.year, b.month, lang)}</span>
                          </h4>
                          {isActive && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-600 text-white flex items-center gap-1 shadow-2xs">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>{lang === 'ar' ? 'الشهر النشط حالياً' : 'Actif'}</span>
                            </span>
                          )}
                          <span className="text-[10px] font-mono px-2 py-0.5 rounded-lg bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 border border-neutral-200 dark:border-neutral-700">
                            {lang === 'ar' ? `يوم الصب: ${b.paydayStartDay || 1}` : `Paie: ${b.paydayStartDay || 1}`} · {getBudgetCycleRangeLabel(b, lang)}
                          </span>
                        </div>

                        {/* Financial Snapshot */}
                        <div className="flex items-center gap-3 text-xs text-neutral-600 dark:text-neutral-400 flex-wrap pt-0.5">
                          <span>
                            {lang === 'ar' ? 'الأجرة المعتمدة: ' : 'Salaire : '}
                            <strong className="text-neutral-900 dark:text-white font-mono">{formatMAD(b.salary, lang)}</strong>
                            {extraIncome > 0 && (
                              <span className="text-emerald-600 dark:text-emerald-400 font-mono font-bold ms-1">
                                (+{formatMAD(extraIncome, lang)})
                              </span>
                            )}
                          </span>
                          <span>•</span>
                          <span>
                            {lang === 'ar' ? 'المصروف: ' : 'Dépensé : '}
                            <strong className="text-amber-600 dark:text-amber-400 font-mono">{formatMAD(totalSpent, lang)}</strong>
                          </span>
                          <span>•</span>
                          <span>
                            {lang === 'ar' ? 'الرصيد المتبقي: ' : 'Solde : '}
                            <strong className={`font-mono font-bold ${remainingSolde >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600'}`}>
                              {formatMAD(remainingSolde, lang)}
                            </strong>
                          </span>
                          <span>•</span>
                          <span className="text-[11px] text-neutral-400">
                            {b.items.length} {lang === 'ar' ? 'أظرفة' : 'enveloppes'} ({b.expenses.length} {lang === 'ar' ? 'مصروف' : 'dépenses'})
                          </span>
                        </div>

                        {b.notes && (
                          <p className="text-[11px] text-neutral-500 dark:text-neutral-400 italic pt-0.5">
                            "{b.notes}"
                          </p>
                        )}
                      </div>

                      {/* Action buttons */}
                      <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                        {onOpenPaydayArrival && (
                          <button
                            type="button"
                            onClick={() => {
                              playTapSound();
                              onClose();
                              onOpenPaydayArrival(b.id);
                            }}
                            className="p-2 rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/30 hover:bg-emerald-100 text-emerald-700 dark:text-emerald-300 transition-colors cursor-pointer"
                            title={lang === 'ar' ? 'دخول الأجرة في التجاري لهذا الشهر' : 'Valider arrivée du salaire'}
                          >
                            <Landmark className="w-4 h-4" />
                          </button>
                        )}

                        {!isActive ? (
                          <button
                            type="button"
                            onClick={() => {
                              playSuccessSound();
                              onSelectMonth(b.year, b.month);
                              onClose();
                            }}
                            className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs flex items-center gap-1 transition-all"
                            title={lang === 'ar' ? 'فتح وتفعيل هذا الشهر' : 'Activer'}
                          >
                            <span>{lang === 'ar' ? 'فتح الميزانية' : 'Ouvrir'}</span>
                            <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
                          </button>
                        ) : (
                          <span className="px-2.5 py-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-100/60 dark:bg-emerald-900/40 rounded-xl border border-emerald-300 dark:border-emerald-800">
                            {lang === 'ar' ? 'مفتوح الآن ✓' : 'En cours'}
                          </span>
                        )}

                        <button
                          type="button"
                          onClick={() => handleStartEdit(b)}
                          className="p-2 rounded-xl border border-neutral-200 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-300 transition-colors"
                          title={lang === 'ar' ? 'تعديل الصالير ويوم الصب' : 'Modifier'}
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>

                        <button
                          type="button"
                          onClick={() => setDeletingMonthId(b.id)}
                          disabled={monthKeys.length <= 1}
                          className="p-2 rounded-xl border border-rose-200 dark:border-rose-900/50 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-600 dark:text-rose-400 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                          title={lang === 'ar' ? 'مسح ميزانية هذا الشهر' : 'Supprimer'}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 2: Create New Month Form */}
          {activeTab === 'create' && (
            <form onSubmit={handleCreateSubmit} className="space-y-4">
              {formError && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              {/* Year & Month Selection */}
              <div className="p-4 rounded-2xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700 space-y-3">
                <h3 className="font-extrabold text-xs text-neutral-800 dark:text-neutral-200 uppercase tracking-wide">
                  {lang === 'ar' ? '1. تاريخ وشهر الميزانية' : '1. Période & Calendrier'}
                </h3>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                      {lang === 'ar' ? 'الشهر المستهدف:' : 'Mois :'}
                    </label>
                    <select
                      value={createMonth}
                      onChange={(e) => setCreateMonth(parseInt(e.target.value, 10))}
                      className="w-full h-11 px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-xs font-bold text-neutral-900 dark:text-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                    >
                      {t.monthsList.map((mName, idx) => (
                        <option key={idx + 1} value={idx + 1}>
                          {idx + 1} - {mName}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                      {lang === 'ar' ? 'السنة:' : 'Année :'}
                    </label>
                    <select
                      value={createYear}
                      onChange={(e) => setCreateYear(parseInt(e.target.value, 10))}
                      className="w-full h-11 px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-xs font-bold font-mono text-neutral-900 dark:text-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                    >
                      {[2025, 2026, 2027, 2028, 2029, 2030].map((y) => (
                        <option key={y} value={y}>
                          {y}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Salary & Payday */}
              <div className="p-4 rounded-2xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700 space-y-3">
                <h3 className="font-extrabold text-xs text-neutral-800 dark:text-neutral-200 uppercase tracking-wide">
                  {lang === 'ar' ? '2. الأجرة وموعد الصب' : '2. Salaire & Paie'}
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                      {lang === 'ar' ? 'مبلغ صالير هذا الشهر (درهم):' : 'Salaire du mois (MAD) :'}
                    </label>
                    <div className="relative">
                      <input
                        type="text"
                        inputMode="decimal"
                        value={createSalary}
                        onChange={(e) => setCreateSalary(e.target.value)}
                        className="w-full h-11 px-3 pr-12 rtl:pr-3 rtl:pl-12 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-sm font-bold font-mono text-neutral-900 dark:text-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                      />
                      <span className="absolute right-3 rtl:right-auto rtl:left-3 top-3 text-xs font-bold text-neutral-400 pointer-events-none">
                        {lang === 'ar' ? 'د.م' : 'MAD'}
                      </span>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                      {lang === 'ar' ? 'يوم صب الأجرة (بداية الدورة):' : 'Jour de versement :'}
                    </label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min="1"
                        max="31"
                        value={createPayday}
                        onChange={(e) => {
                          const v = parseInt(e.target.value, 10);
                          setCreatePayday(Number.isFinite(v) ? Math.max(1, Math.min(31, v)) : 1);
                        }}
                        className="w-20 h-11 px-3 text-center rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-sm font-bold font-mono text-neutral-900 dark:text-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                      />
                      <div className="flex gap-1">
                        {[28, 26, 25, 1].map((d) => (
                          <button
                            key={d}
                            type="button"
                            onClick={() => setCreatePayday(d)}
                            className={`px-2 py-1.5 text-xs rounded-lg font-mono font-bold transition-colors ${
                              createPayday === d
                                ? 'bg-emerald-600 text-white'
                                : 'bg-neutral-200 dark:bg-neutral-700 text-neutral-700 dark:text-neutral-300'
                            }`}
                          >
                            {d}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {createPayday > 1 && (
                  <div className="grid grid-cols-2 gap-2 text-[11px] pt-1">
                    <button
                      type="button"
                      onClick={() => setCreateDirection('starts_on_payday')}
                      className={`min-h-[38px] px-2.5 py-1.5 rounded-xl border font-bold cursor-pointer ${
                        createDirection === 'starts_on_payday'
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-white dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 border-neutral-300 dark:border-neutral-700'
                      }`}
                    >
                      {lang === 'ar' ? `يبدأ من يوم ${createPayday}` : `Démarre le ${createPayday}`}
                    </button>
                    <button
                      type="button"
                      onClick={() => setCreateDirection('ends_on_payday')}
                      className={`min-h-[38px] px-2.5 py-1.5 rounded-xl border font-bold cursor-pointer ${
                        createDirection === 'ends_on_payday'
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-white dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 border-neutral-300 dark:border-neutral-700'
                      }`}
                    >
                      {lang === 'ar' ? `ينتهي قبل يوم ${createPayday}` : `Finit avant le ${createPayday}`}
                    </button>
                  </div>
                )}

                <div className="space-y-2 pt-1">
                  <label className="inline-flex items-center gap-2 text-xs font-bold text-neutral-700 dark:text-neutral-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={createUseCustomPeriod}
                      onChange={(e) => setCreateUseCustomPeriod(e.target.checked)}
                      className="w-4 h-4 rounded accent-emerald-600"
                    />
                    <span>
                      {lang === 'ar'
                        ? 'تحديد تواريخ مخصصة لهذه الفترة المالية'
                        : 'Définir des dates exactes pour cette période'}
                    </span>
                  </label>
                  {createUseCustomPeriod && (
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <input
                        type="date"
                        value={createCustomStart}
                        onChange={(e) => setCreateCustomStart(e.target.value)}
                        className="h-9 px-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-800 font-mono text-neutral-900 dark:text-white"
                      />
                      <input
                        type="date"
                        value={createCustomEnd}
                        onChange={(e) => setCreateCustomEnd(e.target.value)}
                        className="h-9 px-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-800 font-mono text-neutral-900 dark:text-white"
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* Template Mode Selection */}
              <div className="p-4 rounded-2xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700 space-y-3">
                <h3 className="font-extrabold text-xs text-neutral-800 dark:text-neutral-200 uppercase tracking-wide">
                  {lang === 'ar' ? '3. نموذج الأظرفة والبدء' : '3. Modèle d’enveloppes'}
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setCreateTemplate('clone_active')}
                    className={`p-3 rounded-xl border text-xs font-bold transition-all text-start flex flex-col justify-between gap-1.5 ${
                      createTemplate === 'clone_active'
                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                        : 'bg-white dark:bg-neutral-800 border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300 hover:border-neutral-300'
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      <Copy className="w-4 h-4" />
                      <span>{lang === 'ar' ? 'استنساخ الشهر الحالي' : 'Cloner mois actif'}</span>
                    </div>
                    <span className="text-[10px] font-normal opacity-90 leading-tight">
                      {lang === 'ar' ? 'نسخ أظرفة ومصاريف الشهر الحالي مسبقاً' : 'Reprendre les enveloppes habituelles'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setCreateTemplate('rule_50_30_20')}
                    className={`p-3 rounded-xl border text-xs font-bold transition-all text-start flex flex-col justify-between gap-1.5 ${
                      createTemplate === 'rule_50_30_20'
                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                        : 'bg-white dark:bg-neutral-800 border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300 hover:border-neutral-300'
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4" />
                      <span>{lang === 'ar' ? 'نموذج 50/30/20' : 'Règle 50/30/20'}</span>
                    </div>
                    <span className="text-[10px] font-normal opacity-90 leading-tight">
                      {lang === 'ar' ? 'تقسيم الصالير: 50% ضروريات، 30% كماليات، 20% ادخار' : 'Répartition standard équilibrée'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setCreateTemplate('blank')}
                    className={`p-3 rounded-xl border text-xs font-bold transition-all text-start flex flex-col justify-between gap-1.5 ${
                      createTemplate === 'blank'
                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                        : 'bg-white dark:bg-neutral-800 border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300 hover:border-neutral-300'
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      <Layers className="w-4 h-4" />
                      <span>{lang === 'ar' ? 'ميزانية فارغة' : 'Vierge'}</span>
                    </div>
                    <span className="text-[10px] font-normal opacity-90 leading-tight">
                      {lang === 'ar' ? 'البدء بأظرفة فارغة وإضافتها يدوياً' : 'Créer toutes les enveloppes de zéro'}
                    </span>
                  </button>
                </div>
              </div>

              {/* Notes */}
              <div>
                <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                  {lang === 'ar' ? 'ملاحظات أو عنوان للميزانية (اختياري):' : 'Notes ou objectif du mois (optionnel) :'}
                </label>
                <input
                  type="text"
                  value={createNotes}
                  onChange={(e) => setCreateNotes(e.target.value)}
                  placeholder={lang === 'ar' ? 'مثال: ميزانية شهر رمضان، ميزانية العطلة...' : 'Ex: Budget de fin d’année...'}
                  className="w-full h-10 px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-xs text-neutral-900 dark:text-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>

              {/* Submit Button */}
              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('list')}
                  className="px-4 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-xs font-bold text-neutral-700 dark:text-neutral-300"
                >
                  {lang === 'ar' ? 'رجوع للقائمة' : 'Retour'}
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white text-xs font-bold shadow-md flex items-center gap-2"
                >
                  <Plus className="w-4 h-4" />
                  <span>{lang === 'ar' ? 'إنشاء وتفعيل ميزانية الشهر الآن' : 'Créer et activer la mensualité'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
