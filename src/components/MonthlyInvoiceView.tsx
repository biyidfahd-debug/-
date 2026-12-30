import React, { useState, useMemo } from 'react';
import {
  FileSpreadsheet,
  Printer,
  Search,
  Plus,
  Calendar,
  Pin,
  Zap,
  CheckCircle2,
  ArrowUpDown,
  X,
  RotateCcw,
  Presentation,
} from 'lucide-react';
import {
  MonthBudget,
  CategoryMeta,
  OPEN_EXPENSE_NATURES,
  OPEN_EXPENSE_NATURE_ORDER,
} from '../types/budget';
import {
  formatMAD,
  formatDateLatin,
  getMonthLabel,
  getFinancialCycleRange,
  calculateTotalSpent,
  calculateTotalAllocated,
  calculateCategoryAllocated,
  calculateCategorySpent,
  getFinancialWeeks,
  resolveExpenseWeekNumber,
  getEnvelopesDeficitCoverage,
  exportExpensesToCsv,
  resolveExpenseNature,
  getExpenseNatureMeta,
  calculateOpenClassificationTotals,
  getPaymentSourceLabel,
} from '../utils/budgetUtils';
import { Language, TRANSLATIONS } from '../i18n/translations';
import { playTapSound } from '../services/audioService';

interface MonthlyInvoiceViewProps {
  currentBudget: MonthBudget;
  categoriesMeta: CategoryMeta[];
  onOpenAddExpense: () => void;
  onOpenPptModal?: () => void;
  lang: Language;
}

export const MonthlyInvoiceView: React.FC<MonthlyInvoiceViewProps> = ({
  currentBudget,
  categoriesMeta,
  onOpenAddExpense,
  onOpenPptModal,
  lang,
}) => {
  const isAr = lang === 'ar';
  const t = TRANSLATIONS[lang];
  const { year, month, salary, items, expenses, paydayStartDay = 1 } = currentBudget;

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedWeek, setSelectedWeek] = useState<string>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedType, setSelectedType] = useState<'all' | 'fixed' | 'variable'>('all');
  const [viewMode, setViewMode] = useState<'statement' | 'grouped_weeks'>('statement');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');

  const itemsMap = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  const monthLabel = getMonthLabel(year, month, lang);
  const cycleRange = getFinancialCycleRange(year, month, paydayStartDay, lang);
  const financialWeeks = useMemo(
    () =>
      getFinancialWeeks(
        year,
        month,
        paydayStartDay,
        lang,
        currentBudget.customWeeks,
        currentBudget.paydayCycleDirection
      ),
    [year, month, paydayStartDay, lang, currentBudget.customWeeks, currentBudget.paydayCycleDirection]
  );

  const totalSpent = calculateTotalSpent(expenses);
  const totalAllocated = calculateTotalAllocated(items);
  const soldeNet = salary - totalSpent;
  const spentPct = salary > 0 ? ((totalSpent / salary) * 100).toFixed(1) : '0.0';
  const deficitReport = getEnvelopesDeficitCoverage(currentBudget);

  // Build chronological running balance ledger from all month expenses first (sorted asc by date + time)
  const chronologicalLedger = useMemo(() => {
    const asc = [...expenses].sort((a, b) => {
      const dateCmp = a.date.localeCompare(b.date);
      if (dateCmp !== 0) return dateCmp;
      return (a.time || '00:00').localeCompare(b.time || '00:00');
    });

    let runningSolde = salary;
    return asc.map((exp, idx) => {
      runningSolde -= exp.amount || 0;
      const item = itemsMap.get(exp.itemId);
      const weekNum = exp.weekNumber || resolveExpenseWeekNumber(exp.date, currentBudget);
      return {
        lineNo: idx + 1,
        exp,
        item,
        weekNum,
        runningSoldeAfter: runningSolde,
      };
    });
  }, [expenses, salary, itemsMap, currentBudget]);

  // Apply filters & display sort order
  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = chronologicalLedger.filter((row) => {
      const matchesWeek = selectedWeek === 'all' || String(row.weekNum) === selectedWeek;
      const effNature = resolveExpenseNature(row.exp, items);
      const matchesCat =
        selectedCategory === 'all'
          ? true
          : selectedCategory === 'direct_only'
          ? !row.exp.itemId || !row.item
          : selectedCategory === 'envelope_only'
          ? Boolean(row.exp.itemId && row.item)
          : effNature === selectedCategory || (row.item && row.item.category === selectedCategory);
      const matchesType =
        selectedType === 'all' ||
        (selectedType === 'fixed' && row.item?.expenseType === 'fixed') ||
        (selectedType === 'variable' && row.item?.expenseType !== 'fixed');
      const matchesQuery =
        !q ||
        row.exp.description.toLowerCase().includes(q) ||
        (row.item && row.item.name.toLowerCase().includes(q)) ||
        String(row.exp.amount ?? '').includes(q) ||
        getPaymentSourceLabel(row.exp.paymentSource, lang, true).toLowerCase().includes(q);

      return matchesWeek && matchesCat && matchesType && matchesQuery;
    });

    return sortOrder === 'asc' ? filtered : [...filtered].reverse();
  }, [chronologicalLedger, selectedWeek, selectedCategory, selectedType, searchQuery, sortOrder, items, lang]);

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    selectedWeek !== 'all' ||
    selectedCategory !== 'all' ||
    selectedType !== 'all';

  const handleResetFilters = () => {
    setSearchQuery('');
    setSelectedWeek('all');
    setSelectedCategory('all');
    setSelectedType('all');
  };

  const filteredDebitTotal = useMemo(
    () => filteredRows.reduce((s, r) => s + (r.exp.amount || 0), 0),
    [filteredRows]
  );

  // Weekly sub-totals S1..S4
  const weeklySummaries = useMemo(() => {
    const raw = [1, 2, 3, 4].map((w) => {
      const rows = chronologicalLedger.filter((r) => r.weekNum === w);
      const sum = rows.reduce((s, r) => s + r.exp.amount, 0);
      const fw = financialWeeks.find((f) => f.weekNumber === w);
      return {
        weekNumber: w,
        label: fw?.label || (isAr ? `الأسبوع ${w}` : `Semaine ${w}`),
        count: rows.length,
        total: sum,
        percentOfMonth: totalSpent > 0 ? (sum / totalSpent) * 100 : 0,
        rows,
      };
    });
    const maxWk = Math.max(...raw.map((r) => r.total), 1);
    return raw.map((r) => ({ ...r, barWidthPercent: (r.total / maxWk) * 100 }));
  }, [chronologicalLedger, financialWeeks, totalSpent, isAr]);

  const getCategoryTitle = (catId: string) => {
    const meta = categoriesMeta.find((c) => c.id === catId || c.key === catId);
    if (!meta) return catId;
    return isAr ? meta.titleAr || meta.title : meta.titleFr || meta.title;
  };

  const invoiceRef = `DEC-${year}${String(month).padStart(2, '0')}-FAHD`;

  return (
    <div className="space-y-6" dir={isAr ? 'rtl' : 'ltr'}>
      {/* Toolbar (No Print) */}
      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 no-print">
        <div>
          <h2 className="text-lg font-extrabold text-neutral-900 dark:text-white flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5 text-emerald-600" />
            <span>
              {isAr
                ? 'فاتورة وكشف مصاريف الشهر المفصل (Décompte Détaillé)'
                : 'Facture & Décompte Détaillé du Mois'}
            </span>
          </h2>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
            {isAr
              ? `كشف حساب تسلسلي لجميع العمليات المسجلة خلال ${monthLabel} · ${cycleRange}`
              : `Relevé comptable détaillé de toutes les dépenses · ${monthLabel}`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              playTapSound();
              exportExpensesToCsv(currentBudget, lang, {
                essentials: t.catEssentialsTitle,
                occasions_luxuries: t.catOccasionsTitle,
                debts_savings: t.catDebtsTitle,
              });
            }}
            className="px-3.5 py-2 rounded-xl bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800 hover:bg-teal-100 dark:hover:bg-teal-900/60 text-teal-800 dark:text-emerald-300 text-xs font-bold transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>{isAr ? 'تصدير Excel (.csv)' : 'Export CSV'}</span>
          </button>

          {onOpenPptModal && (
            <button
              type="button"
              onClick={() => {
                playTapSound();
                onOpenPptModal();
              }}
              className="px-3.5 py-2 rounded-xl bg-orange-50 dark:bg-orange-950/50 border border-orange-200 dark:border-orange-800 hover:bg-orange-100 dark:hover:bg-orange-900/60 text-orange-800 dark:text-orange-300 text-xs font-bold transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Presentation className="w-4 h-4" />
              <span>{isAr ? 'عرض PowerPoint' : 'Export PPT'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              playTapSound();
              window.print();
            }}
            className="px-3.5 py-2 rounded-xl bg-neutral-900 hover:bg-black dark:bg-neutral-800 dark:hover:bg-neutral-700 text-white text-xs font-bold transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>{isAr ? 'طباعة الفاتورة / PDF' : 'Imprimer / PDF'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              playTapSound();
              onOpenAddExpense();
            }}
            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{t.recordExpense}</span>
          </button>
        </div>
      </div>

      {/* Main Invoice Document Container */}
      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl overflow-hidden print:border-0">
        {/* Official Invoice Header */}
        <div className="p-5 sm:p-6 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-800/30 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-mono text-neutral-500 dark:text-neutral-400">
              {isAr ? `مرجع الكشف: ${invoiceRef}` : `Référence : ${invoiceRef}`} · {cycleRange}
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-neutral-900 dark:text-white tracking-tight">
              {isAr ? `كشف الفاتورة الشهرية — ${monthLabel}` : `Décompte Détaillé — ${monthLabel}`}
            </h1>
            <div className="text-xs text-neutral-600 dark:text-neutral-300 flex flex-wrap items-center gap-2">
              <span>{isAr ? 'صاحب الحساب: الأخ فهد 👑' : 'Titulaire : Fahd 👑'}</span>
              <span aria-hidden="true">·</span>
              <span>
                {isAr
                  ? `تاريخ الإصدار: ${formatDateLatin(new Date(), 'ar')}`
                  : `Édité le ${formatDateLatin(new Date(), 'fr')}`}
              </span>
              <span aria-hidden="true">·</span>
              <span className={soldeNet >= 0 ? 'text-emerald-700 dark:text-emerald-400 font-bold' : 'text-rose-600 font-bold'}>
                {soldeNet >= 0
                  ? isAr ? 'وضعية الحساب: فائض متزن ✓' : 'Statut : Excédentaire ✓'
                  : isAr ? 'وضعية الحساب: عجز يتطلب تغطية ⚠️' : 'Statut : Déficitaire ⚠️'}
              </span>
            </div>
          </div>

          {/* Net Solde Highlight Box */}
          <div className="p-3.5 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 min-w-[210px]">
            <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
              {isAr ? 'الرصيد الصافي المتبقي (Solde Net)' : 'Solde Net Disponible'}
            </div>
            <div
              className={`text-xl font-black font-mono tabular-nums mt-0.5 ${
                soldeNet >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {formatMAD(soldeNet, lang)}
            </div>
            <div className="text-[10px] text-neutral-500 font-mono mt-0.5">
              {isAr ? `نسبة الصرف: ${spentPct}% من الأجرة` : `Exécution : ${spentPct}%`}
            </div>
          </div>
        </div>

        {/* 4-Column Accounting Totals Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x rtl:lg:divide-x-reverse divide-neutral-200 dark:divide-neutral-800 border-b border-neutral-200 dark:border-neutral-800">
          <div className="p-4">
            <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
              {isAr ? 'الدخل الشهري (Crédit / الأجرة)' : 'Crédit Mensuel (Salaire)'}
            </div>
            <div className="text-base sm:text-lg font-extrabold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">
              +{formatMAD(salary, lang)}
            </div>
          </div>

          <div className="p-4">
            <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
              {isAr ? 'إجمالي المصاريف (Débit Total)' : 'Débit Total Dépensé'}
            </div>
            <div className="text-base sm:text-lg font-extrabold font-mono tabular-nums text-amber-600 dark:text-amber-400 mt-1">
              -{formatMAD(totalSpent, lang)}
            </div>
          </div>

          <div className="p-4">
            <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
              {isAr ? 'المبرمج في الأظرفة (Budget Alloué)' : 'Budget Alloué'}
            </div>
            <div className="text-base sm:text-lg font-extrabold font-mono tabular-nums text-neutral-900 dark:text-white mt-1">
              {formatMAD(totalAllocated, lang)}
            </div>
          </div>

          <div className="p-4">
            <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
              {isAr ? 'عدد أسطر الفاتورة' : 'Lignes du décompte'}
            </div>
            <div className="text-base sm:text-lg font-extrabold font-mono tabular-nums text-neutral-900 dark:text-white mt-1">
              {expenses.length} {isAr ? 'عملية' : 'écritures'}
            </div>
          </div>
        </div>

        {/* Filter & View Switch Bar (No Print) */}
        <div className="p-4 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50/40 dark:bg-neutral-900 space-y-3 no-print">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Segmented Mode Toggle */}
            <div className="flex items-center gap-1 p-1 bg-neutral-100 dark:bg-neutral-800 rounded-xl">
              <button
                type="button"
                onClick={() => setViewMode('statement')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                  viewMode === 'statement'
                    ? 'bg-white dark:bg-neutral-900 text-emerald-700 dark:text-emerald-300 shadow-2xs'
                    : 'text-neutral-600 dark:text-neutral-400'
                }`}
              >
                {isAr ? 'جدول الفاتورة المتسلسل (Décompte)' : 'Décompte chronologique'}
              </button>
              <button
                type="button"
                onClick={() => setViewMode('grouped_weeks')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                  viewMode === 'grouped_weeks'
                    ? 'bg-white dark:bg-neutral-900 text-emerald-700 dark:text-emerald-300 shadow-2xs'
                    : 'text-neutral-600 dark:text-neutral-400'
                }`}
              >
                {isAr ? 'تفصيل حسب الأسابيع (S1 → S4)' : 'Groupé par semaine'}
              </button>
            </div>

            {/* Sort Order */}
            <button
              type="button"
              onClick={() => setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc')}
              className="px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-xs font-medium text-neutral-700 dark:text-neutral-300 flex items-center gap-1.5"
            >
              <ArrowUpDown className="w-3.5 h-3.5" />
              <span>
                {sortOrder === 'asc'
                  ? isAr ? 'من الأقدم للأحدث' : 'Chronologique (Asc)'
                  : isAr ? 'من الأحدث للأقدم' : 'Plus récent (Desc)'}
              </span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            <div className="relative">
              <Search className={`w-3.5 h-3.5 absolute top-2.5 text-neutral-400 ${isAr ? 'right-3' : 'left-3'}`} />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={isAr ? 'بحث في بنود الفاتورة...' : 'Rechercher une ligne...'}
                className={`w-full py-2 text-xs rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-neutral-900 dark:text-white focus:outline-emerald-500 ${
                  isAr ? 'pr-8 pl-8' : 'pl-8 pr-8'
                }`}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label={isAr ? 'مسح البحث' : 'Effacer'}
                  className={`absolute top-2 p-0.5 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 cursor-pointer ${
                    isAr ? 'left-2' : 'right-2'
                  }`}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <select
              value={selectedWeek}
              onChange={(e) => setSelectedWeek(e.target.value)}
              className="px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200 focus:outline-emerald-500"
            >
              <option value="all">{isAr ? 'كل الأسابيع (S1 - S4)' : 'Toutes les semaines'}</option>
              {[1, 2, 3, 4].map((w) => (
                <option key={w} value={String(w)}>
                  {isAr ? `الأسبوع ${w}` : `Semaine ${w}`}
                </option>
              ))}
            </select>

            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200 focus:outline-emerald-500"
            >
              <option value="all">{isAr ? 'كل التصنيفات والأظرفة' : 'Toutes catégories & modes'}</option>
              {OPEN_EXPENSE_NATURE_ORDER.map((natKey) => {
                const m = OPEN_EXPENSE_NATURES[natKey];
                return (
                  <option key={natKey} value={natKey}>
                    {m.emoji} {isAr ? m.titleAr : m.titleFr}
                  </option>
                );
              })}
              {categoriesMeta
                .filter((cat) => !OPEN_EXPENSE_NATURE_ORDER.includes((cat.key || cat.id) as any))
                .map((cat) => (
                  <option key={cat.id} value={cat.key || cat.id}>
                    {isAr ? cat.titleAr || cat.title : cat.titleFr || cat.title}
                  </option>
                ))}
              <option value="direct_only">🔓 {isAr ? 'مباشر بدون ظرف فقط' : 'Direct (sans env.)'}</option>
              <option value="envelope_only">✉️ {isAr ? 'من الأظرفة فقط' : 'Via enveloppe'}</option>
            </select>

            <select
              value={selectedType}
              onChange={(e) => setSelectedType(e.target.value as 'all' | 'fixed' | 'variable')}
              className="px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200 focus:outline-emerald-500"
            >
              <option value="all">{isAr ? 'كل الأنواع (ثابت + متغير)' : 'Tous types (Fixe + Variable)'}</option>
              <option value="fixed">{isAr ? 'الالتزامات الثابتة فقط' : 'Charges fixes uniquement'}</option>
              <option value="variable">{isAr ? 'المصاريف المتغيرة واليومية' : 'Dépenses variables'}</option>
            </select>
          </div>
        </div>

        {/* Invoice Content Area */}
        {viewMode === 'statement' ? (
          <div className="overflow-x-auto">
            {filteredRows.length === 0 ? (
              <div className="p-12 text-center text-neutral-500 text-xs space-y-3">
                <p className="font-semibold text-sm text-neutral-700 dark:text-neutral-300">
                  {isAr ? 'لا توجد عمليات تطابق الفلاتر المختارة' : 'Aucune opération trouvée'}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {expenses.length > 0 && hasActiveFilters && (
                    <button
                      type="button"
                      onClick={handleResetFilters}
                      className="px-4 py-2 rounded-lg bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 text-neutral-700 dark:text-neutral-200 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>{isAr ? 'إعادة ضبط الفلتر' : 'Réinitialiser les filtres'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onOpenAddExpense}
                    className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs cursor-pointer"
                  >
                    {t.recordExpense}
                  </button>
                </div>
              </div>
            ) : (
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-neutral-100 dark:bg-neutral-800/80 border-b border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300">
                    <th className="py-3 px-3 text-center font-mono w-10">#</th>
                    <th className="py-3 px-3 text-start">{isAr ? 'التاريخ والساعة' : 'Date & Heure'}</th>
                    <th className="py-3 px-3 text-center">{isAr ? 'الأسبوع' : 'Sem.'}</th>
                    <th className="py-3 px-3 text-start">{isAr ? 'البيان / تفاصيل العملية' : 'Désignation / Libellé'}</th>
                    <th className="py-3 px-3 text-start">{isAr ? 'الظرف المالي' : 'Enveloppe'}</th>
                    <th className="py-3 px-3 text-center">{isAr ? 'النوع' : 'Type'}</th>
                    <th className="py-3 px-3 text-end font-mono">{isAr ? 'المبلغ المخصوم' : 'Débit (MAD)'}</th>
                    <th className="py-3 px-3 text-end font-mono">{isAr ? 'الرصيد التراكمي' : 'Solde progressif'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                  {filteredRows.map((row) => {
                    const isFixed = row.item?.expenseType === 'fixed';
                    const natMeta = getExpenseNatureMeta(
                      resolveExpenseNature(row.exp, items),
                      categoriesMeta,
                      lang,
                      row.exp.customNatureLabel
                    );
                    return (
                      <tr
                        key={row.exp.id}
                        className="hover:bg-neutral-50 dark:hover:bg-neutral-800/40 transition-colors"
                      >
                        <td className="py-2.5 px-3 text-center font-mono text-neutral-400 tabular-nums">
                          {row.lineNo}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-neutral-700 dark:text-neutral-300 whitespace-nowrap tabular-nums">
                          <span>{row.exp.date}</span>
                          {row.exp.time && (
                            <span className="text-[10px] text-neutral-400 ms-1.5">{row.exp.time}</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-center font-mono font-bold text-emerald-700 dark:text-emerald-400">
                          S{row.weekNum}
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-neutral-900 dark:text-white">
                          <div>{row.exp.description}</div>
                          <div className="flex flex-wrap items-center gap-1.5 mt-0.5 font-normal">
                            <span className={`text-[10px] px-1.5 py-0.5 rounded border ${natMeta.bgSoftClass} ${natMeta.textClass} ${natMeta.borderClass}`}>
                              {natMeta.emoji} {natMeta.shortLabel}
                            </span>
                            <span className="text-[10px] text-neutral-500">
                              {getPaymentSourceLabel(row.exp.paymentSource, lang, true)}
                            </span>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-neutral-600 dark:text-neutral-300">
                          {row.item ? (
                            row.item.name
                          ) : !row.exp.itemId ? (
                            <span className="text-[11px] font-semibold text-sky-700 dark:text-sky-300">
                              🔓 {isAr ? 'مباشر بدون ظرف' : 'Direct (sans env.)'}
                            </span>
                          ) : (
                            <span className="text-[11px] italic text-rose-500 dark:text-rose-400">
                              {isAr ? 'بند محذوف' : 'Poste supprimé'}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-center text-neutral-500">
                          {isFixed ? (
                            <span className="inline-flex items-center gap-1 text-[11px] text-indigo-700 dark:text-indigo-300">
                              <Pin className="w-3 h-3" />
                              {isAr ? 'ثابت' : 'Fixe'}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] text-amber-700 dark:text-amber-300">
                              <Zap className="w-3 h-3" />
                              {isAr ? 'متغير' : 'Var.'}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-end font-mono font-bold text-amber-700 dark:text-amber-400 tabular-nums whitespace-nowrap">
                          -{formatMAD(row.exp.amount, lang)}
                        </td>
                        <td
                          className={`py-2.5 px-3 text-end font-mono font-bold tabular-nums whitespace-nowrap ${
                            row.runningSoldeAfter >= 0
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {formatMAD(row.runningSoldeAfter, lang)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="bg-neutral-100 dark:bg-neutral-800/80 border-t-2 border-neutral-300 dark:border-neutral-700 font-bold">
                    <td colSpan={6} className="py-3 px-4 text-start text-neutral-900 dark:text-white">
                      {isAr
                        ? `المجموع الفرعي للعمليات المعروضة (${filteredRows.length} عملية)`
                        : `Sous-total des écritures affichées (${filteredRows.length})`}
                    </td>
                    <td className="py-3 px-3 text-end font-mono tabular-nums text-amber-700 dark:text-amber-400">
                      -{formatMAD(filteredDebitTotal, lang)}
                    </td>
                    <td
                      className={`py-3 px-3 text-end font-mono tabular-nums ${
                        soldeNet >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600'
                      }`}
                    >
                      {formatMAD(soldeNet, lang)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            )}
          </div>
        ) : (
          /* Grouped by Weeks View */
          <div className="p-4 sm:p-6 space-y-6">
            {weeklySummaries.map((wk) => (
              <div
                key={wk.weekNumber}
                className="border border-neutral-200 dark:border-neutral-800 rounded-xl overflow-hidden"
              >
                <div className="p-3.5 bg-neutral-50 dark:bg-neutral-800/60 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-emerald-600" />
                    <span className="font-bold text-sm text-neutral-900 dark:text-white">
                      {isAr ? `الأسبوع ${wk.weekNumber}` : `Semaine ${wk.weekNumber}`}
                    </span>
                    <span className="text-xs text-neutral-500 font-mono">
                      · {wk.label} · {wk.count} {isAr ? 'عملية' : 'opérations'}
                    </span>
                  </div>
                  <div className="font-mono font-extrabold text-sm text-amber-600 dark:text-amber-400 tabular-nums">
                    {formatMAD(wk.total, lang)}{' '}
                    <span className="text-[11px] text-neutral-500 font-normal">
                      ({wk.percentOfMonth.toFixed(1)}%)
                    </span>
                  </div>
                </div>

                {wk.rows.length === 0 ? (
                  <div className="p-4 text-center text-xs text-neutral-400">
                    {isAr ? 'لا توجد مصاريف مسجلة في هذا الأسبوع' : 'Aucune dépense sur cette semaine'}
                  </div>
                ) : (
                  <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
                    {wk.rows.map((row) => (
                      <div
                        key={row.exp.id}
                        className="px-4 py-2.5 flex items-center justify-between text-xs hover:bg-neutral-50 dark:hover:bg-neutral-800/30"
                      >
                        <div className="min-w-0">
                          <span className="font-semibold text-neutral-900 dark:text-white">
                            {row.exp.description}
                          </span>
                          <div className="text-[11px] text-neutral-500 font-mono mt-0.5 flex flex-wrap items-center gap-1.5">
                            <span>
                              {row.exp.date} {row.exp.time ? `· ${row.exp.time}` : ''} ·{' '}
                              {row.item?.name || (!row.exp.itemId ? (isAr ? '🔓 مباشر بدون ظرف' : '🔓 Direct (sans env.)') : (isAr ? 'بند محذوف' : 'Poste supprimé'))}
                            </span>
                            <span>·</span>
                            <span>
                              {getExpenseNatureMeta(resolveExpenseNature(row.exp, items), categoriesMeta, lang, row.exp.customNatureLabel).emoji}{' '}
                              {getExpenseNatureMeta(resolveExpenseNature(row.exp, items), categoriesMeta, lang, row.exp.customNatureLabel).shortLabel}
                            </span>
                          </div>
                        </div>
                        <div className="font-mono font-bold text-amber-700 dark:text-amber-400 tabular-nums shrink-0">
                          -{formatMAD(row.exp.amount, lang)}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Bottom Invoice Breakdown: Weeks Summary + Envelopes Category Reconciliation */}
        <div className="p-5 sm:p-6 border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-900/50 grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Sub-total & Visual Chart by Week */}
          <div className="space-y-3">
            <h3 className="text-xs font-extrabold text-neutral-900 dark:text-white border-b border-neutral-200 dark:border-neutral-800 pb-2">
              {isAr ? 'مبيان وملخص الفاتورة حسب الأسابيع (S1 - S4)' : 'Graphique & Récapitulatif par Semaine (S1 - S4)'}
            </h3>
            <div className="space-y-3">
              {weeklySummaries.map((wk) => (
                <div
                  key={wk.weekNumber}
                  className="space-y-1.5 py-1.5 border-b border-neutral-100 dark:border-neutral-800/60"
                >
                  <div className="flex items-center justify-between text-xs">
                    <div>
                      <span className="font-bold text-neutral-800 dark:text-neutral-200">
                        {isAr ? `الأسبوع ${wk.weekNumber}` : `Semaine ${wk.weekNumber}`}
                      </span>
                      <span className="text-[11px] text-neutral-400 ms-2 font-mono">
                        ({wk.label}) · {wk.count}
                      </span>
                    </div>
                    <div className="font-mono font-bold text-neutral-900 dark:text-white tabular-nums">
                      {formatMAD(wk.total, lang)}{' '}
                      <span className="text-[10px] text-neutral-400 font-normal">
                        ({wk.percentOfMonth.toFixed(0)}%)
                      </span>
                    </div>
                  </div>
                  <div className="w-full h-2 bg-neutral-200/80 dark:bg-neutral-800 rounded-full overflow-hidden">
                    <div
                      style={{ width: `${wk.total > 0 ? Math.max(4, wk.barWidthPercent) : 0}%` }}
                      className="h-full bg-emerald-600 dark:bg-emerald-500 rounded-full transition-all duration-500"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Sub-total by Category & Open Classification */}
          <div className="space-y-3">
            <h3 className="text-xs font-extrabold text-neutral-900 dark:text-white border-b border-neutral-200 dark:border-neutral-800 pb-2">
              {isAr ? 'ملخص الفاتورة حسب فئات الأظرفة' : 'Récapitulatif par Catégorie d’Enveloppe'}
            </h3>
            <div className="space-y-2">
              {categoriesMeta.map((cat) => {
                const catKey = cat.key || cat.id;
                const alloc = calculateCategoryAllocated(items, catKey);
                const spent = calculateCategorySpent(items, expenses, catKey);
                const rem = alloc - spent;
                return (
                  <div
                    key={catKey}
                    className="flex items-center justify-between text-xs py-1.5 border-b border-neutral-100 dark:border-neutral-800/60"
                  >
                    <span className="font-bold text-neutral-800 dark:text-neutral-200 truncate max-w-[180px]">
                      {getCategoryTitle(catKey).split(':')[0]}
                    </span>
                    <div className="flex items-center gap-3 font-mono tabular-nums">
                      <span className="text-neutral-500">{formatMAD(alloc, lang)}</span>
                      <span className="font-bold text-amber-700 dark:text-amber-400">
                        -{formatMAD(spent, lang)}
                      </span>
                      <span
                        className={`font-bold ${
                          rem >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600'
                        }`}
                      >
                        ({formatMAD(rem, lang)})
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            {(() => {
              const openTotals = calculateOpenClassificationTotals(currentBudget, categoriesMeta, lang);
              return (
                <div className="pt-2 space-y-2 border-t border-neutral-200 dark:border-neutral-800">
                  <div className="flex items-center justify-between text-xs font-extrabold text-neutral-900 dark:text-white">
                    <span>{isAr ? 'التوزيع المفتوح الفعلي (شاملاً المباشر)' : 'Répartition Ouverte Réelle'}</span>
                    <span className="text-[10px] font-mono text-sky-700 dark:text-sky-300">
                      {isAr
                        ? `مباشر: ${formatMAD(openTotals.directUnlinkedSpent, lang)}`
                        : `Direct: ${formatMAD(openTotals.directUnlinkedSpent, lang)}`}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                    {OPEN_EXPENSE_NATURE_ORDER.map((natKey) => {
                      const entry = openTotals.byNature[natKey];
                      return (
                        <div
                          key={natKey}
                          className="p-2 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-[11px]"
                        >
                          <div className="font-bold text-neutral-700 dark:text-neutral-200 truncate">
                            {entry?.emoji} {entry?.label}
                          </div>
                          <div className="font-mono font-extrabold text-neutral-900 dark:text-white tabular-nums mt-0.5">
                            {formatMAD(entry?.amount || 0, lang)}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

            {deficitReport.totalDeficitCoveredFromSavings > 0 && (
              <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-[11px] text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  {isAr
                    ? `تم تغطية عجز الأظرفة تلقائياً من ظرف التوفير بمبلغ ${formatMAD(deficitReport.totalDeficitCoveredFromSavings, lang)}.`
                    : `${formatMAD(deficitReport.totalDeficitCoveredFromSavings, lang)} prélevés sur l'épargne pour couvrir le déficit.`}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
