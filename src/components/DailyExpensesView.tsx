import React, { useState, useMemo } from 'react';
import {
  Calendar,
  Search,
  Filter,
  Plus,
  Trash2,
  Receipt,
  ArrowUpDown,
  Pencil,
  Wallet,
  FileSpreadsheet,
  X,
  RotateCcw,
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
  formatMAD,
  resolveExpenseWeekNumber,
  PAYMENT_ACCOUNT_META,
  PAYMENT_ACCOUNT_ORDER,
  getPaymentSourceLabel,
  exportExpensesToCsv,
  resolveExpenseNature,
  getExpenseNatureMeta,
} from '../utils/budgetUtils';
import { Language, TRANSLATIONS } from '../i18n/translations';

interface DailyExpensesViewProps {
  currentBudget: MonthBudget;
  categoriesMeta?: CategoryMeta[];
  onOpenAddExpense: () => void;
  onDeleteExpense: (expenseId: string) => void;
  onEditExpense?: (expense: DailyExpense) => void;
  lang: Language;
}

export const DailyExpensesView: React.FC<DailyExpensesViewProps> = ({
  currentBudget,
  categoriesMeta = [],
  onOpenAddExpense,
  onDeleteExpense,
  onEditExpense,
  lang,
}) => {
  const t = TRANSLATIONS[lang];
  const { expenses, items } = currentBudget;

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedWeek, setSelectedWeek] = useState<string>('all');
  const [selectedSource, setSelectedSource] = useState<string>('all');
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');

  const itemsMap = useMemo(() => {
    return new Map(items.map((i) => [i.id, i]));
  }, [items]);

  const customNatureOptions = useMemo(() => {
    const seen = new Set<string>();
    const opts: Array<{ value: string; label: string }> = [];
    categoriesMeta.forEach((cat) => {
      const key = cat.key || cat.id;
      if (!OPEN_EXPENSE_NATURE_ORDER.includes(key as any) && !seen.has(key)) {
        seen.add(key);
        opts.push({
          value: key,
          label: lang === 'ar' ? cat.titleAr || cat.title : cat.titleFr || cat.title,
        });
      }
    });
    return opts;
  }, [categoriesMeta, lang]);

  const hasActiveFilters =
    searchTerm.trim() !== '' ||
    selectedCategory !== 'all' ||
    selectedWeek !== 'all' ||
    selectedSource !== 'all';

  const handleResetFilters = () => {
    setSearchTerm('');
    setSelectedCategory('all');
    setSelectedWeek('all');
    setSelectedSource('all');
  };

  const filteredExpenses = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return expenses
      .filter((exp) => {
        const item = itemsMap.get(exp.itemId);
        const effNature = resolveExpenseNature(exp, items);
        const matchesCategory =
          selectedCategory === 'all'
            ? true
            : selectedCategory === 'direct_only'
            ? !exp.itemId || !item
            : selectedCategory === 'envelope_only'
            ? Boolean(exp.itemId && item)
            : effNature === selectedCategory || (item && item.category === selectedCategory);
        const effWeek = exp.weekNumber || resolveExpenseWeekNumber(exp.date, currentBudget);
        const matchesWeek = selectedWeek === 'all' || String(effWeek) === selectedWeek;
        const effSource: PaymentAccountSource =
          exp.paymentSource === 'cih' || exp.paymentSource === 'attijari' || exp.paymentSource === 'especes'
            ? exp.paymentSource
            : 'especes';
        const matchesSource = selectedSource === 'all' || effSource === selectedSource;

        let matchesSearch = true;
        if (q) {
          const natMeta = getExpenseNatureMeta(effNature, categoriesMeta, lang, exp.customNatureLabel);
          const sourceLabel = getPaymentSourceLabel(effSource, lang, true).toLowerCase();
          const directLabel = !exp.itemId || !item ? (lang === 'ar' ? 'مباشر بدون ظرف' : 'direct sans enveloppe') : '';
          matchesSearch =
            (exp.description || '').toLowerCase().includes(q) ||
            (item ? item.name.toLowerCase().includes(q) : false) ||
            String(exp.amount ?? '').includes(q) ||
            natMeta.label.toLowerCase().includes(q) ||
            (exp.customNatureLabel || '').toLowerCase().includes(q) ||
            sourceLabel.includes(q) ||
            effSource.includes(q) ||
            directLabel.includes(q);
        }

        return matchesCategory && matchesWeek && matchesSource && matchesSearch;
      })
      .sort((a, b) => {
        const dateCmp = (a.date || '').localeCompare(b.date || '');
        if (dateCmp !== 0) return sortOrder === 'desc' ? -dateCmp : dateCmp;
        const timeCmp = (a.time || '').localeCompare(b.time || '');
        if (timeCmp !== 0) return sortOrder === 'desc' ? -timeCmp : timeCmp;
        const createdCmp = (a.createdAt || 0) - (b.createdAt || 0);
        return sortOrder === 'desc' ? -createdCmp : createdCmp;
      });
  }, [
    expenses,
    items,
    itemsMap,
    categoriesMeta,
    lang,
    selectedCategory,
    selectedWeek,
    selectedSource,
    searchTerm,
    sortOrder,
    currentBudget,
  ]);

  const groupedByDate = useMemo(() => {
    const groups: Record<string, DailyExpense[]> = {};
    filteredExpenses.forEach((exp) => {
      if (!groups[exp.date]) {
        groups[exp.date] = [];
      }
      groups[exp.date].push(exp);
    });
    return groups;
  }, [filteredExpenses]);

  const totalFilteredSpent = filteredExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);

  const getCategoryTitle = (cat: string) => {
    if (cat === 'essentials') return t.catEssentialsTitle;
    if (cat === 'occasions_luxuries') return t.catOccasionsTitle;
    if (cat === 'debts_savings') return t.catDebtsTitle;
    const custom = categoriesMeta.find((c) => (c.key || c.id) === cat);
    if (custom) return lang === 'ar' ? custom.titleAr || custom.title : custom.titleFr || custom.title;
    return '';
  };

  return (
    <div className="space-y-6">
      {/* Header & Filter Controls */}
      <div className="bg-white dark:bg-[#111827] rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Receipt className="w-5 h-5 text-emerald-600" />
              <span>{t.dailyLogTitle}</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {t.dailyLogSubtitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <div className="text-start sm:text-end">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">{t.displayedSpentTotal}</div>
              <div className="text-base font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400">
                {formatMAD(totalFilteredSpent, lang)}
              </div>
            </div>

            <button
              type="button"
              onClick={() =>
                exportExpensesToCsv(currentBudget, lang, {
                  essentials: t.catEssentialsTitle,
                  occasions_luxuries: t.catOccasionsTitle,
                  debts_savings: t.catDebtsTitle,
                })
              }
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-teal-800 dark:text-emerald-300 bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800 hover:bg-teal-100 dark:hover:bg-teal-900/60 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>{lang === 'ar' ? 'تصدير Excel (.csv)' : 'Export CSV'}</span>
            </button>

            <button
              type="button"
              onClick={onOpenAddExpense}
              className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors whitespace-nowrap shadow-xs cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{t.recordExpense}</span>
            </button>
          </div>
        </div>

        {/* Filter bar */}
        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
          {/* Search */}
          <div className="relative">
            <Search className={`w-4 h-4 absolute top-2.5 text-slate-400 ${lang === 'ar' ? 'right-3' : 'left-3'}`} />
            <input
              type="text"
              placeholder={t.searchPlaceholder}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className={`w-full py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-emerald-500 ${
                lang === 'ar' ? 'pr-9 pl-8' : 'pl-9 pr-8'
              }`}
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                aria-label={lang === 'ar' ? 'مسح البحث' : 'Effacer la recherche'}
                className={`absolute top-2 p-0.5 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer ${
                  lang === 'ar' ? 'left-2.5' : 'right-2.5'
                }`}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Classification / Envelope Category Filter */}
          <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1">
            <Filter className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="w-full bg-transparent text-xs text-slate-800 dark:text-slate-200 focus:outline-none"
            >
              <option value="all" className="dark:bg-slate-800">
                {lang === 'ar' ? 'كل التصنيفات والأظرفة' : 'Toutes catégories & modes'}
              </option>
              {OPEN_EXPENSE_NATURE_ORDER.map((natKey) => {
                const m = OPEN_EXPENSE_NATURES[natKey];
                return (
                  <option key={natKey} value={natKey} className="dark:bg-slate-800">
                    {m.emoji} {lang === 'ar' ? m.titleAr : m.titleFr}
                  </option>
                );
              })}
              {customNatureOptions.map((opt) => (
                <option key={opt.value} value={opt.value} className="dark:bg-slate-800">
                  🏷️ {opt.label}
                </option>
              ))}
              <option value="direct_only" className="dark:bg-slate-800">
                🔓 {lang === 'ar' ? 'مباشر بدون ظرف فقط' : 'Direct (sans enveloppe)'}
              </option>
              <option value="envelope_only" className="dark:bg-slate-800">
                ✉️ {lang === 'ar' ? 'من الأظرفة فقط' : 'Via enveloppe uniquement'}
              </option>
            </select>
          </div>

          {/* Account Source Filter */}
          <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1">
            <Wallet className="w-3.5 h-3.5 text-sky-500 shrink-0" />
            <select
              value={selectedSource}
              onChange={(e) => setSelectedSource(e.target.value)}
              className="w-full bg-transparent text-xs text-slate-800 dark:text-slate-200 focus:outline-none"
            >
              <option value="all" className="dark:bg-slate-800">
                {lang === 'ar' ? 'كل الحسابات (نقدي/CIH/التجاري)' : 'Tous les comptes'}
              </option>
              {PAYMENT_ACCOUNT_ORDER.map((src) => (
                <option key={src} value={src} className="dark:bg-slate-800">
                  {lang === 'ar' ? PAYMENT_ACCOUNT_META[src].titleAr : PAYMENT_ACCOUNT_META[src].titleFr}
                </option>
              ))}
            </select>
          </div>

          {/* Week Filter */}
          <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1">
            <Calendar className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
            <select
              value={selectedWeek}
              onChange={(e) => setSelectedWeek(e.target.value)}
              className="w-full bg-transparent text-xs text-slate-800 dark:text-slate-200 focus:outline-none"
            >
              <option value="all" className="dark:bg-slate-800">{lang === 'ar' ? 'كل الأسابيع (S1-S4)' : 'Toutes les semaines'}</option>
              {[1, 2, 3, 4].map((w) => (
                <option key={w} value={String(w)} className="dark:bg-slate-800">
                  {t.weekLabel} {w}
                </option>
              ))}
            </select>
          </div>

          {/* Sort order & optional filter reset */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSortOrder(sortOrder === 'desc' ? 'asc' : 'desc')}
              className="flex-1 flex items-center justify-between px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-1.5">
                <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
                <span>{sortOrder === 'desc' ? t.sortDesc : t.sortAsc}</span>
              </span>
            </button>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                title={lang === 'ar' ? 'إعادة ضبط الفلتر' : 'Réinitialiser les filtres'}
                aria-label={lang === 'ar' ? 'إعادة ضبط الفلتر' : 'Réinitialiser les filtres'}
                className="p-2 text-xs bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/60 rounded-lg transition-colors cursor-pointer shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Daily Grouped List */}
      <div className="space-y-4">
        {Object.keys(groupedByDate).length === 0 ? (
          <div className="p-10 sm:p-12 text-center bg-white dark:bg-[#111827] rounded-2xl border border-slate-200 dark:border-slate-800">
            <Receipt className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
              {t.noExpensesFound}
            </p>
            <p className="text-xs text-slate-400 mt-1">
              {expenses.length > 0 && hasActiveFilters
                ? lang === 'ar'
                  ? 'لا توجد عمليات تطابق الفلاتر الحالية — يمكنك إعادة الضبط لعرض كافة العمليات.'
                  : 'Aucune dépense ne correspond aux filtres actuels.'
                : t.noExpensesAdvice}
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              {expenses.length > 0 && hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-lg text-xs font-semibold transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{lang === 'ar' ? 'إعادة ضبط الفلتر' : 'Réinitialiser les filtres'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={onOpenAddExpense}
                className="px-4 py-2 bg-emerald-600 text-white rounded-lg text-xs font-semibold hover:bg-emerald-700 transition-colors cursor-pointer"
              >
                {expenses.length === 0 ? t.recordFirstExpense : t.recordExpense}
              </button>
            </div>
          </div>
        ) : (
          Object.entries(groupedByDate).map(([dateStr, dateExpenses]) => {
            const dayTotal = dateExpenses.reduce((sum, e) => sum + e.amount, 0);

            return (
              <div
                key={dateStr}
                className="bg-white dark:bg-[#111827] rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs"
              >
                {/* Date header */}
                <div className="bg-slate-50 dark:bg-slate-800/60 px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <Calendar className="w-3.5 h-3.5 text-emerald-600" />
                    <span className="font-bold text-slate-900 dark:text-white font-mono">{dateStr}</span>
                    <span className="text-slate-400">· {dateExpenses.length} {t.operations}</span>
                  </div>
                  <div className="font-mono tabular-nums font-bold text-slate-800 dark:text-slate-200">
                    {t.dayTotal} <span className="text-amber-600 dark:text-amber-400">{formatMAD(dayTotal, lang)}</span>
                  </div>
                </div>

                {/* Operations */}
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {dateExpenses.map((exp) => {
                    const item = itemsMap.get(exp.itemId);
                    const natMeta = getExpenseNatureMeta(
                      resolveExpenseNature(exp, items),
                      categoriesMeta,
                      lang,
                      exp.customNatureLabel
                    );

                    return (
                      <div
                        key={exp.id}
                        className="p-3.5 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors flex items-center justify-between gap-4 text-xs"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-slate-900 dark:text-white text-sm">
                              {exp.description}
                            </span>
                            <span
                              className={`text-[11px] font-bold px-2 py-0.5 rounded border ${natMeta.bgSoftClass} ${natMeta.textClass} ${natMeta.borderClass}`}
                            >
                              {natMeta.emoji} {natMeta.label}
                            </span>
                            {item ? (
                              <span className="text-[11px] text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded">
                                {t.envelopeLabel} {item.name}
                              </span>
                            ) : !exp.itemId ? (
                              <span className="text-[11px] text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800/50 px-2 py-0.5 rounded font-semibold">
                                🔓 {lang === 'ar' ? 'مباشر بدون ظرف' : 'Direct (sans enveloppe)'}
                              </span>
                            ) : (
                              <span className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 rounded">
                                {lang === 'ar' ? 'بند محذوف' : 'Poste supprimé'}
                              </span>
                            )}
                            <span className="text-[11px] text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded">
                              {t.weekLabel} {exp.weekNumber || resolveExpenseWeekNumber(exp.date, currentBudget)}
                            </span>
                            {exp.isAdjustment && (
                              <span className="text-[11px] font-bold text-amber-700 dark:text-amber-300 bg-amber-100 dark:bg-amber-950/60 px-2 py-0.5 rounded flex items-center gap-1 border border-amber-300/40">
                                <span>⚖️</span>
                                <span>{lang === 'ar' ? 'تسوية رصيد الجيب' : 'Régularisation'}</span>
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-400 mt-1 flex items-center gap-1.5 flex-wrap">
                            {item && (
                              <>
                                <span>{getCategoryTitle(item.category)}</span>
                                <span aria-hidden="true">·</span>
                              </>
                            )}
                            <span
                              className={`font-bold ${
                                PAYMENT_ACCOUNT_META[
                                  exp.paymentSource === 'cih' ||
                                  exp.paymentSource === 'attijari' ||
                                  exp.paymentSource === 'especes'
                                    ? exp.paymentSource
                                    : 'especes'
                                ].textClass
                              }`}
                            >
                              {getPaymentSourceLabel(exp.paymentSource, lang, true)}
                            </span>
                            {exp.time && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono">{exp.time}</span>
                              </>
                            )}
                          </div>
                        </div>

                        {/* Amount, Edit & Delete */}
                        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                          <div className="font-bold font-mono tabular-nums text-sm sm:text-base text-slate-900 dark:text-white">
                            {formatMAD(exp.amount, lang)}
                          </div>
                          {onEditExpense && (
                            <button
                              type="button"
                              aria-label={lang === 'ar' ? 'تعديل المصروف' : 'Modifier la dépense'}
                              onClick={() => onEditExpense(exp)}
                              title={lang === 'ar' ? 'تعديل المصروف' : 'Modifier la dépense'}
                              className="p-2 text-slate-400 hover:text-amber-500 rounded-lg hover:bg-amber-50 dark:hover:bg-amber-950/40 transition-colors cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            aria-label={t.deleteItem}
                            onClick={() => onDeleteExpense(exp.id)}
                            title={t.deleteItem}
                            className="p-2 text-slate-300 dark:text-slate-500 hover:text-red-500 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

