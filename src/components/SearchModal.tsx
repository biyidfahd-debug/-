import React, { useState, useMemo, useEffect } from 'react';
import { X, Search, CornerDownLeft } from 'lucide-react';
import { MonthBudget, PostponedItem, CategoryMeta } from '../types/budget';
import {
  formatMAD,
  getMonthLabel,
  resolveExpenseNature,
  getExpenseNatureMeta,
  getPaymentSourceLabel,
} from '../utils/budgetUtils';
import { Language, TRANSLATIONS } from '../i18n/translations';

interface SearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentBudget: MonthBudget;
  allMonths: Record<string, MonthBudget>;
  postponedItems: PostponedItem[];
  categoriesMeta: CategoryMeta[];
  onNavigateToTab: (tabId: string) => void;
  onSelectMonthAndTab?: (year: number, month: number, tabId: string) => void;
  lang: Language;
}

export const SearchModal: React.FC<SearchModalProps> = ({
  isOpen,
  onClose,
  currentBudget,
  allMonths,
  postponedItems,
  categoriesMeta,
  onNavigateToTab,
  onSelectMonthAndTab,
  lang,
}) => {
  const t = TRANSLATIONS[lang];
  const [query, setQuery] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'items' | 'expenses' | 'postponed'>('all');
  const [searchScope, setSearchScope] = useState<'current' | 'all'>('all');

  useEffect(() => {
    if (!isOpen) {
      setQuery('');
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const getCategoryTitle = (catKey: string) => {
    const meta = categoriesMeta.find((c) => (c.key || c.id) === catKey);
    if (!meta) return catKey;
    return lang === 'ar' ? meta.titleAr || meta.title : meta.titleFr || meta.title;
  };

  // Compile search results across current month or all months
  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];

    const budgetsToSearch: MonthBudget[] =
      searchScope === 'current'
        ? [currentBudget]
        : [
            currentBudget,
            ...Object.values(allMonths)
              .filter((m) => m.id !== currentBudget.id)
              .sort((a, b) => (b.year !== a.year ? b.year - a.year : b.month - a.month)),
          ];

    const results: Array<{
      id: string;
      type: 'item' | 'expense' | 'postponed';
      title: string;
      subtitle: string;
      amount: number;
      badge: string;
      tabTarget: string;
      year?: number;
      month?: number;
      isOtherMonth?: boolean;
      meta?: string;
    }> = [];

    budgetsToSearch.forEach((budget) => {
      const isOtherMonth = budget.id !== currentBudget.id;
      const monthPrefix = isOtherMonth ? `[${getMonthLabel(budget.year, budget.month, lang)}] ` : '';

      // 1. Budget items (envelopes)
      if (filterType === 'all' || filterType === 'items') {
        budget.items.forEach((item) => {
          const matchesName = (item.name || '').toLowerCase().includes(q);
          const matchesNotes = (item.notes || '').toLowerCase().includes(q);
          const matchesAmount = String(item.allocatedAmount ?? '').includes(q);
          const matchesDue = item.dueDay?.toString() === q;
          const matchesType =
            (item.expenseType === 'fixed' && (q === 'ثابت' || q === 'fixe')) ||
            (item.expenseType === 'variable' && (q === 'متغير' || q === 'variable'));

          if (matchesName || matchesNotes || matchesAmount || matchesDue || matchesType) {
            results.push({
              id: `item-${budget.id}-${item.id}`,
              type: 'item',
              title: item.name,
              subtitle: `${monthPrefix}${getCategoryTitle(item.category)}${
                item.dueDay ? ` · ${t.dueDayLabel.split('(')[0]}: ${item.dueDay}` : ''
              }`,
              amount: item.allocatedAmount,
              badge: item.expenseType === 'fixed' ? t.fixedType : t.variableType,
              tabTarget: 'envelopes',
              year: budget.year,
              month: budget.month,
              isOtherMonth,
              meta: item.notes,
            });
          }
        });
      }

      // 2. Daily expenses
      if (filterType === 'all' || filterType === 'expenses') {
        budget.expenses.forEach((exp) => {
          const matchesDesc = (exp.description || '').toLowerCase().includes(q);
          const matchesAmount = String(exp.amount ?? '').includes(q);
          const matchesDate = (exp.date || '').includes(q);
          const relatedItem = budget.items.find((i) => i.id === exp.itemId);
          const natMeta = getExpenseNatureMeta(
            resolveExpenseNature(exp, budget.items),
            categoriesMeta,
            lang,
            exp.customNatureLabel
          );
          const sourceLabel = getPaymentSourceLabel(exp.paymentSource, lang, true).toLowerCase();
          const directWords = !exp.itemId || !relatedItem ? (lang === 'ar' ? 'مباشر بدون ظرف' : 'direct sans enveloppe') : '';

          if (
            matchesDesc ||
            matchesAmount ||
            matchesDate ||
            (relatedItem?.name || '').toLowerCase().includes(q) ||
            natMeta.label.toLowerCase().includes(q) ||
            (exp.customNatureLabel || '').toLowerCase().includes(q) ||
            sourceLabel.includes(q) ||
            (exp.paymentSource || '').toLowerCase().includes(q) ||
            directWords.includes(q)
          ) {
            results.push({
              id: `exp-${budget.id}-${exp.id}`,
              type: 'expense',
              title: exp.description || (relatedItem ? relatedItem.name : t.dailyExpenses),
              subtitle: `${monthPrefix}${exp.date} · ${natMeta.emoji} ${natMeta.shortLabel} · ${
                relatedItem ? relatedItem.name : lang === 'ar' ? '🔓 مباشر بدون ظرف' : '🔓 Direct'
              }${exp.weekNumber ? ` · S${exp.weekNumber}` : ''}`,
              amount: exp.amount,
              badge: t.dailyExpenses,
              tabTarget: 'daily',
              year: budget.year,
              month: budget.month,
              isOtherMonth,
            });
          }
        });
      }
    });

    // 3. Postponed items (global list)
    if (filterType === 'all' || filterType === 'postponed') {
      postponedItems.forEach((p) => {
        const matchesTitle = (p.title || '').toLowerCase().includes(q);
        const matchesNotes = (p.notes || '').toLowerCase().includes(q);
        const matchesAmount = String(p.amount ?? '').includes(q);
        const matchesMonth = (p.targetMonth || '').includes(q);

        if (matchesTitle || matchesNotes || matchesAmount || matchesMonth) {
          results.push({
            id: `post-${p.id}`,
            type: 'postponed',
            title: p.title,
            subtitle: `${t.postponed} · ${p.targetMonth}`,
            amount: p.amount,
            badge: p.isResolved
              ? lang === 'ar'
                ? 'تم سداده'
                : 'Réglé'
              : lang === 'ar'
              ? 'مؤجل'
              : 'Reporté',
            tabTarget: 'postponed',
            meta: p.notes,
          });
        }
      });
    }

    return results;
  }, [query, filterType, searchScope, currentBudget, allMonths, postponedItems, categoriesMeta, lang]);

  if (!isOpen) return null;

  const handleSelectResult = (res: (typeof searchResults)[number]) => {
    if (res.isOtherMonth && res.year && res.month && onSelectMonthAndTab) {
      onSelectMonthAndTab(res.year, res.month, res.tabTarget);
    } else {
      onNavigateToTab(res.tabTarget);
    }
    onClose();
  };

  const quickTags =
    lang === 'ar'
      ? ['كراء', 'فواتير', 'التغذية', 'إيسانص', 'الوالدين', 'CIH']
      : ['Loyer', 'Factures', 'Alimentation', 'Essence', 'Parents', 'CIH'];

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center p-4 sm:pt-16 bg-black/50 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white dark:bg-[#111827] rounded-2xl border border-slate-200 dark:border-slate-800 w-full max-w-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
        {/* Search Input Bar */}
        <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center gap-3">
          <Search className="w-5 h-5 text-emerald-600 shrink-0" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.globalSearchPlaceholder}
            className="flex-1 bg-transparent text-sm sm:text-base text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
          />
          {query && (
            <button
              type="button"
              aria-label={lang === 'ar' ? 'مسح البحث' : 'Effacer'}
              onClick={() => setQuery('')}
              className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-xs cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="px-2 py-1 text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white rounded bg-slate-100 dark:bg-slate-800 cursor-pointer"
          >
            ESC
          </button>
        </div>

        {/* Filter & Scope Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-xs">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setFilterType('all')}
              className={`px-3 py-1 rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                filterType === 'all'
                  ? 'bg-emerald-600 text-white font-semibold'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {lang === 'ar' ? 'الكل' : 'Tout'}
            </button>
            <button
              type="button"
              onClick={() => setFilterType('items')}
              className={`px-3 py-1 rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                filterType === 'items'
                  ? 'bg-emerald-600 text-white font-semibold'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {t.searchInEnvelopes}
            </button>
            <button
              type="button"
              onClick={() => setFilterType('expenses')}
              className={`px-3 py-1 rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                filterType === 'expenses'
                  ? 'bg-emerald-600 text-white font-semibold'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {t.searchInExpenses}
            </button>
            <button
              type="button"
              onClick={() => setFilterType('postponed')}
              className={`px-3 py-1 rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                filterType === 'postponed'
                  ? 'bg-emerald-600 text-white font-semibold'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {t.searchInPostponed}
            </button>
          </div>

          <div className="flex items-center gap-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => setSearchScope('all')}
              className={`px-2 py-0.5 rounded font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                searchScope === 'all'
                  ? 'bg-teal-700 text-white'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {lang === 'ar' ? 'كل الأشهر' : 'Tous les mois'}
            </button>
            <button
              type="button"
              onClick={() => setSearchScope('current')}
              className={`px-2 py-0.5 rounded font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                searchScope === 'current'
                  ? 'bg-teal-700 text-white'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {lang === 'ar' ? 'الشهر الحالي' : 'Mois actif'}
            </button>
          </div>
        </div>

        {/* Results Container */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          {!query ? (
            <div className="text-center py-12 text-slate-400 text-xs space-y-2">
              <Search className="w-8 h-8 mx-auto opacity-30" />
              <p>{t.searchHint}</p>
              <div className="flex flex-wrap justify-center gap-1.5 pt-2">
                {quickTags.map((tag) => (
                  <button
                    type="button"
                    key={tag}
                    onClick={() => setQuery(tag)}
                    className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-slate-600 dark:text-slate-300 rounded-md text-[11px] transition-colors cursor-pointer"
                  >
                    {tag}
                  </button>
                ))}
              </div>
            </div>
          ) : searchResults.length === 0 ? (
            <div className="text-center py-12 text-slate-400 text-xs">
              <p className="font-semibold text-slate-600 dark:text-slate-300">
                {t.noSearchResults}
              </p>
              <p className="text-[11px] text-slate-400 mt-1">"{query}"</p>
            </div>
          ) : (
            <>
              <div className="text-[11px] text-slate-400 px-1 mb-2 font-mono">
                {t.totalFound.replace('{count}', searchResults.length.toString())}
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {searchResults.map((res) => (
                  <button
                    type="button"
                    key={res.id}
                    onClick={() => handleSelectResult(res)}
                    className="w-full text-start p-3 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer flex items-center justify-between gap-3 transition-colors group"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-sm text-slate-900 dark:text-white group-hover:text-emerald-600 transition-colors">
                          {res.title}
                        </span>
                        <span className="text-[10px] px-2 py-0.5 rounded font-mono bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                          {res.badge}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                        {res.subtitle}
                      </p>
                    </div>

                    <div className="text-end shrink-0 flex items-center gap-3">
                      <span className="font-mono tabular-nums font-bold text-sm text-slate-900 dark:text-white">
                        {formatMAD(res.amount, lang)}
                      </span>
                      <CornerDownLeft className="w-3.5 h-3.5 text-slate-300 group-hover:text-emerald-600 transition-colors" />
                    </div>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

