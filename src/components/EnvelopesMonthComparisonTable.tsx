import React, { useState, useMemo } from 'react';
import {
  ArrowLeftRight,
  TrendingDown,
  TrendingUp,
  Minus,
  Search,
  ArrowUpRight,
  ArrowDownRight,
} from 'lucide-react';
import { MonthBudget, CategoryMeta, ENVELOPE_ICON_OPTIONS } from '../types/budget';
import {
  formatMAD,
  calculateItemSpent,
  calculateTotalSpent,
  getMonthLabel,
  getBudgetCycleRangeLabel,
} from '../utils/budgetUtils';
import { Language } from '../i18n/translations';

export interface EnvelopesMonthComparisonTableProps {
  currentBudget: MonthBudget;
  previousBudget: MonthBudget | null;
  categoriesMeta?: CategoryMeta[];
  lang: Language;
  onNavigateToMonth?: (year: number, month: number) => void;
  className?: string;
}

export interface EnvelopeComparisonRow {
  id: string;
  name: string;
  category: string;
  icon?: string;
  symbol: string;
  currAllocated: number;
  currSpent: number;
  currSharePct: number;
  prevAllocated: number;
  prevSpent: number;
  prevSharePct: number;
  diffMAD: number; // currSpent - prevSpent
  pctChange: number; // % change
  trend: 'up' | 'down' | 'stable';
  isNew: boolean;
  isRemoved: boolean;
}

export const EnvelopesMonthComparisonTable: React.FC<EnvelopesMonthComparisonTableProps> = ({
  currentBudget,
  previousBudget,
  categoriesMeta = [],
  lang,
  className = '',
}) => {
  const isAr = lang === 'ar';
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'diff_desc' | 'diff_asc' | 'curr_spent' | 'name'>('curr_spent');

  const currTotalSpent = calculateTotalSpent(currentBudget.expenses);
  const prevTotalSpent = previousBudget ? calculateTotalSpent(previousBudget.expenses) : 0;
  const totalNetDiff = currTotalSpent - prevTotalSpent;
  const totalPctChange = prevTotalSpent > 0
    ? Number((((currTotalSpent - prevTotalSpent) / prevTotalSpent) * 100).toFixed(1))
    : 0;

  const currentLabel = `${getMonthLabel(currentBudget.year, currentBudget.month, lang)} (${getBudgetCycleRangeLabel(currentBudget, lang)})`;
  const previousLabel = previousBudget
    ? `${getMonthLabel(previousBudget.year, previousBudget.month, lang)} (${getBudgetCycleRangeLabel(previousBudget, lang)})`
    : isAr ? 'لا يوجد شهر سابق مسجل' : 'Aucun mois précédent';

  // Build unified comparison rows
  const comparisonRows = useMemo<EnvelopeComparisonRow[]>(() => {
    const map = new Map<string, EnvelopeComparisonRow>();

    // Helper for symbols
    const getSymbol = (name: string, isWeeklyFood?: boolean, icon?: string) => {
      if (icon) {
        const opt = ENVELOPE_ICON_OPTIONS.find((o) => o.id === icon);
        if (opt) return opt.symbol;
      }
      const n = (name || '').toLowerCase();
      if (isWeeklyFood || n.includes('تغذية') || n.includes('أكل') || n.includes('سوق')) return '🛒';
      if (n.includes('كراء') || n.includes('سكن')) return '🏠';
      if (n.includes('والد') || n.includes('أسرة')) return '❤️';
      if (n.includes('ماء') || n.includes('كهرباء')) return '⚡';
      if (n.includes('انترنت') || n.includes('wifi')) return '📶';
      if (n.includes('وقود') || n.includes('بنزين') || n.includes('موتور')) return '⛽';
      if (n.includes('دين') || n.includes('سلف')) return '🏦';
      if (n.includes('ادخار') || n.includes('شياطة')) return '🪙';
      if (n.includes('قهوة') || n.includes('خروج')) return '☕';
      return '📁';
    };

    // 1. Process current budget items
    currentBudget.items.forEach((item) => {
      const currSpent = calculateItemSpent(item.id, currentBudget.expenses);
      const currSharePct = currTotalSpent > 0 ? Number(((currSpent / currTotalSpent) * 100).toFixed(1)) : 0;

      // Find matching item in previous budget by name or ID
      const prevItem = previousBudget?.items.find(
        (p) => p.id === item.id || p.name.trim().toLowerCase() === item.name.trim().toLowerCase()
      );

      const prevSpent = prevItem && previousBudget ? calculateItemSpent(prevItem.id, previousBudget.expenses) : 0;
      const prevAllocated = prevItem ? prevItem.allocatedAmount : 0;
      const prevSharePct = prevTotalSpent > 0 ? Number(((prevSpent / prevTotalSpent) * 100).toFixed(1)) : 0;

      const diffMAD = Number((currSpent - prevSpent).toFixed(2));
      let pctChange = 0;
      if (prevSpent > 0) {
        pctChange = Number((((currSpent - prevSpent) / prevSpent) * 100).toFixed(1));
      } else if (currSpent > 0) {
        pctChange = 100;
      }

      let trend: 'up' | 'down' | 'stable' = 'stable';
      if (diffMAD > 10) trend = 'up';
      else if (diffMAD < -10) trend = 'down';

      map.set(item.name.trim().toLowerCase(), {
        id: item.id,
        name: item.name,
        category: item.category,
        icon: item.icon,
        symbol: getSymbol(item.name, item.isWeeklyFood, item.icon),
        currAllocated: item.allocatedAmount,
        currSpent,
        currSharePct,
        prevAllocated,
        prevSpent,
        prevSharePct,
        diffMAD,
        pctChange,
        trend,
        isNew: !prevItem,
        isRemoved: false,
      });
    });

    // 2. Look for items in previous budget that do not exist in current
    if (previousBudget) {
      previousBudget.items.forEach((prevItem) => {
        const key = prevItem.name.trim().toLowerCase();
        if (!map.has(key)) {
          const prevSpent = calculateItemSpent(prevItem.id, previousBudget.expenses);
          const prevSharePct = prevTotalSpent > 0 ? Number(((prevSpent / prevTotalSpent) * 100).toFixed(1)) : 0;
          const diffMAD = -prevSpent;
          const pctChange = prevSpent > 0 ? -100 : 0;

          map.set(key, {
            id: prevItem.id,
            name: prevItem.name,
            category: prevItem.category,
            icon: prevItem.icon,
            symbol: getSymbol(prevItem.name, prevItem.isWeeklyFood, prevItem.icon),
            currAllocated: 0,
            currSpent: 0,
            currSharePct: 0,
            prevAllocated: prevItem.allocatedAmount,
            prevSpent,
            prevSharePct,
            diffMAD,
            pctChange,
            trend: prevSpent > 0 ? 'down' : 'stable',
            isNew: false,
            isRemoved: true,
          });
        }
      });
    }

    return Array.from(map.values());
  }, [currentBudget, previousBudget, currTotalSpent, prevTotalSpent]);

  // Filtered and Sorted rows
  const filteredRows = useMemo(() => {
    let list = comparisonRows;

    // Search query
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      list = list.filter((r) => r.name.toLowerCase().includes(q));
    }

    // Category filter
    if (selectedCategory !== 'all') {
      list = list.filter((r) => r.category === selectedCategory);
    }

    // Sorting (copy array to avoid mutating memoized comparisonRows)
    return [...list].sort((a, b) => {
      if (sortBy === 'diff_desc') return b.diffMAD - a.diffMAD;
      if (sortBy === 'diff_asc') return a.diffMAD - b.diffMAD;
      if (sortBy === 'curr_spent') return b.currSpent - a.currSpent;
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      return 0;
    });
  }, [comparisonRows, searchQuery, selectedCategory, sortBy]);

  const filteredCurrAllocated = filteredRows.reduce((s, r) => s + r.currAllocated, 0);
  const filteredCurrSpent = filteredRows.reduce((s, r) => s + r.currSpent, 0);
  const filteredPrevSpent = filteredRows.reduce((s, r) => s + r.prevSpent, 0);
  const filteredNetDiff = Number((filteredCurrSpent - filteredPrevSpent).toFixed(2));
  const filteredPctChange =
    filteredPrevSpent > 0
      ? Number((((filteredCurrSpent - filteredPrevSpent) / filteredPrevSpent) * 100).toFixed(1))
      : filteredCurrSpent > 0
      ? 100
      : 0;

  const getCategoryTitle = (catId: string) => {
    const found = categoriesMeta.find((c) => c.id === catId || c.key === catId);
    if (found) return isAr ? found.titleAr || found.title : found.titleFr || found.title;
    if (catId === 'essentials') return isAr ? 'الأساسيات والالتزامات الثابتة' : 'Essentiels & Charges';
    if (catId === 'occasions_luxuries') return isAr ? 'المناسبات والكماليات' : 'Occasions & Loisirs';
    if (catId === 'debts_savings') return isAr ? 'الديون والادخار' : 'Dettes & Épargne';
    return catId;
  };

  // Top Insights
  const topIncreasedEnvelope = useMemo(() => {
    const list = [...comparisonRows].filter((r) => r.diffMAD > 0);
    list.sort((a, b) => b.diffMAD - a.diffMAD);
    return list.length > 0 ? list[0] : null;
  }, [comparisonRows]);

  const topDecreasedEnvelope = useMemo(() => {
    const list = [...comparisonRows].filter((r) => r.diffMAD < 0);
    list.sort((a, b) => a.diffMAD - b.diffMAD);
    return list.length > 0 ? list[0] : null;
  }, [comparisonRows]);

  return (
    <div className={`bg-white dark:bg-[#111827] rounded-3xl border border-slate-200 dark:border-slate-800 p-5 sm:p-7 shadow-sm space-y-6 ${className}`}>
      {/* Table Header & Overview */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-400 flex items-center justify-center shrink-0 border border-indigo-200/60 dark:border-indigo-800/60 shadow-xs">
            <ArrowLeftRight className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
              <span>{isAr ? 'جدول مقارنة مصاريف الأظرفة: الشهر الحالي مقابل السابق' : 'Tableau comparatif des enveloppes : Mois actuel vs précédent'}</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {isAr
                ? 'مقارنة دقيقة لمستوى الصرف ونسب التوزيع لكل ظرف رئيسي بين فترتين ماليتين متتاليتين'
                : 'Comparaison détaillée des dépenses et parts de chaque enveloppe principale'}
            </p>
          </div>
        </div>

        {/* Legend / Month Badges */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="px-3 py-1.5 rounded-xl bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-300 border border-teal-200 dark:border-teal-800 font-bold flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-teal-600 animate-pulse" />
            <span className="truncate max-w-[180px]">{currentLabel}</span>
          </div>
          {previousBudget && (
            <div className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 font-bold flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-slate-400" />
              <span className="truncate max-w-[180px]">{previousLabel}</span>
            </div>
          )}
        </div>
      </div>

      {/* KPI Comparison Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {/* Total Spent Current */}
        <div className="p-3.5 bg-slate-50 dark:bg-slate-900/60 rounded-2xl border border-slate-200/80 dark:border-slate-800">
          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block">
            {isAr ? 'مصاريف الشهر الحالي' : 'Dépenses mois actuel'}
          </span>
          <div className="flex items-baseline gap-2 mt-0.5">
            <span className="text-base sm:text-lg font-black font-mono text-slate-900 dark:text-white">
              {formatMAD(currTotalSpent, lang)}
            </span>
            <span className="text-[10px] font-bold text-teal-600 dark:text-teal-400 font-mono">
              {comparisonRows.filter((r) => r.currSpent > 0).length} {isAr ? 'أظرفة' : 'env.'}
            </span>
          </div>
        </div>

        {/* Total Spent Previous */}
        <div className="p-3.5 bg-slate-50 dark:bg-slate-900/60 rounded-2xl border border-slate-200/80 dark:border-slate-800">
          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block">
            {isAr ? 'مصاريف الشهر السابق' : 'Dépenses mois précédent'}
          </span>
          <div className="flex items-baseline gap-2 mt-0.5">
            <span className="text-base sm:text-lg font-black font-mono text-slate-700 dark:text-slate-300">
              {previousBudget ? formatMAD(prevTotalSpent, lang) : '-'}
            </span>
          </div>
        </div>

        {/* Total Net Difference */}
        <div className="p-3.5 bg-slate-50 dark:bg-slate-900/60 rounded-2xl border border-slate-200/80 dark:border-slate-800">
          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block">
            {isAr ? 'الفارق الإجمالي والتطور' : 'Évolution nette globale'}
          </span>
          <div className="flex items-center gap-2 mt-0.5">
            <span
              className={`text-base sm:text-lg font-black font-mono ${
                totalNetDiff > 0
                  ? 'text-rose-600 dark:text-rose-400'
                  : totalNetDiff < 0
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-slate-700 dark:text-slate-300'
              }`}
            >
              {totalNetDiff > 0 ? `+${formatMAD(totalNetDiff, lang)}` : formatMAD(totalNetDiff, lang)}
            </span>
            {previousBudget && prevTotalSpent > 0 && (
              <span
                className={`px-1.5 py-0.5 rounded-md text-[10px] font-extrabold font-mono flex items-center gap-0.5 ${
                  totalNetDiff > 0
                    ? 'bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300'
                    : 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                }`}
              >
                {totalNetDiff > 0 ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                <span>{totalPctChange > 0 ? `+${totalPctChange}%` : `${totalPctChange}%`}</span>
              </span>
            )}
          </div>
        </div>

        {/* Top Growth / Savings Spotlight */}
        <div className="p-3.5 bg-slate-50 dark:bg-slate-900/60 rounded-2xl border border-slate-200/80 dark:border-slate-800">
          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block truncate">
            {topIncreasedEnvelope
              ? isAr ? 'أعلى زيادة في الصرف' : 'Plus forte hausse'
              : isAr ? 'الأكثر توفيراً' : 'Plus forte baisse'}
          </span>
          <div className="flex items-center justify-between gap-1 mt-0.5">
            {topIncreasedEnvelope ? (
              <>
                <span className="text-xs sm:text-sm font-black text-rose-600 dark:text-rose-400 truncate">
                  {topIncreasedEnvelope.symbol} {topIncreasedEnvelope.name}
                </span>
                <span className="text-xs font-mono font-bold text-rose-600 dark:text-rose-400 shrink-0">
                  +{formatMAD(topIncreasedEnvelope.diffMAD, lang)}
                </span>
              </>
            ) : topDecreasedEnvelope ? (
              <>
                <span className="text-xs sm:text-sm font-black text-emerald-700 dark:text-emerald-400 truncate">
                  {topDecreasedEnvelope.symbol} {topDecreasedEnvelope.name}
                </span>
                <span className="text-xs font-mono font-bold text-emerald-700 dark:text-emerald-400 shrink-0">
                  {formatMAD(topDecreasedEnvelope.diffMAD, lang)}
                </span>
              </>
            ) : (
              <span className="text-xs text-slate-400">{isAr ? 'مصاريف متقاربة' : 'Dépenses stables'}</span>
            )}
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/70 dark:bg-slate-900/50 p-3 rounded-2xl border border-slate-200/70 dark:border-slate-800">
        {/* Search */}
        <div className="relative flex-1 max-w-xs">
          <Search className={`w-3.5 h-3.5 text-slate-400 absolute top-2.5 ${isAr ? 'right-3' : 'left-3'}`} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={isAr ? 'بحث في الأظرفة...' : 'Chercher une enveloppe...'}
            className={`w-full h-8 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-teal-500 ${
              isAr ? 'pr-8 pl-3' : 'pl-8 pr-3'
            }`}
          />
        </div>

        {/* Categories Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            className={`px-2.5 py-1 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
              selectedCategory === 'all'
                ? 'bg-teal-700 text-white shadow-xs'
                : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700'
            }`}
          >
            {isAr ? 'جميع الأظرفة' : 'Toutes'}
          </button>
          {categoriesMeta.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(cat.id)}
              className={`px-2.5 py-1 rounded-xl text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                selectedCategory === cat.id
                  ? 'bg-teal-700 text-white shadow-xs'
                  : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700'
              }`}
            >
              {cat.title}
            </button>
          ))}
        </div>

        {/* Sort selector */}
        <div className="flex items-center gap-1.5 text-xs">
          <span className="text-slate-500 dark:text-slate-400 font-semibold">{isAr ? 'ترتيب:' : 'Trier :'}</span>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as any)}
            className="h-8 px-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white outline-none"
          >
            <option value="curr_spent">{isAr ? 'الأعلى صرفاً حالياً' : 'Dépense actuelle'}</option>
            <option value="diff_desc">{isAr ? 'الأعلى زيادة (+)' : 'Plus forte hausse'}</option>
            <option value="diff_asc">{isAr ? 'الأعلى توفيراً (-)' : 'Plus forte baisse'}</option>
            <option value="name">{isAr ? 'الاسم أبجدياً' : 'Nom'}</option>
          </select>
        </div>
      </div>

      {/* Main Comparative Table */}
      <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xs">
        <table className="w-full text-xs text-start">
          <thead className="bg-slate-100/80 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 font-bold border-b border-slate-200 dark:border-slate-700">
            <tr>
              <th className="py-3 px-3.5 text-start">{isAr ? 'الظرف المالي' : 'Enveloppe'}</th>
              <th className="py-3 px-3 text-center">{isAr ? 'مخصص الحالي' : 'Alloué act.'}</th>
              <th className="py-3 px-3 text-center">{isAr ? 'صرف الشهر الحالي' : 'Dépensé act.'}</th>
              <th className="py-3 px-3 text-center">{isAr ? 'حصة الحالي' : 'Part act.'}</th>
              <th className="py-3 px-3 text-center border-s border-slate-200 dark:border-slate-700">
                {isAr ? 'صرف الشهر السابق' : 'Dépensé préc.'}
              </th>
              <th className="py-3 px-3 text-center">{isAr ? 'حصة السابق' : 'Part préc.'}</th>
              <th className="py-3 px-3.5 text-center border-s border-slate-200 dark:border-slate-700">
                {isAr ? 'الفارق (د.م)' : 'Différence'}
              </th>
              <th className="py-3 px-3.5 text-center">{isAr ? 'التطور' : 'Tendance'}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {filteredRows.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-8 text-center text-slate-400 italic">
                  {isAr ? 'لا توجد أظرفة مطابقة لمعايير البحث' : 'Aucune enveloppe trouvée'}
                </td>
              </tr>
            ) : (
              filteredRows.map((row) => {
                return (
                  <tr
                    key={row.id}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors group"
                  >
                    {/* Envelope Name & Icon */}
                    <td className="py-3 px-3.5">
                      <div className="flex items-center gap-2.5">
                        <span className="text-lg leading-none">{row.symbol}</span>
                        <div className="min-w-0">
                          <div className="font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                            <span className="truncate">{row.name}</span>
                            {row.isNew && (
                              <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300">
                                {isAr ? 'جديد' : 'Nouveau'}
                              </span>
                            )}
                            {row.isRemoved && (
                              <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                                {isAr ? 'سابق فقط' : 'Ancien'}
                              </span>
                            )}
                          </div>
                          <span className="text-[10px] text-slate-400 truncate block">
                            {getCategoryTitle(row.category)}
                          </span>
                        </div>
                      </div>
                    </td>

                    {/* Current Allocated */}
                    <td className="py-3 px-3 text-center font-mono font-semibold text-slate-600 dark:text-slate-400 tabular-nums">
                      {row.currAllocated > 0 ? formatMAD(row.currAllocated, lang) : '-'}
                    </td>

                    {/* Current Spent */}
                    <td className="py-3 px-3 text-center font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                      {formatMAD(row.currSpent, lang)}
                    </td>

                    {/* Current Share % */}
                    <td className="py-3 px-3 text-center font-mono text-teal-700 dark:text-teal-300 font-bold tabular-nums">
                      {row.currSharePct}%
                    </td>

                    {/* Previous Spent */}
                    <td className="py-3 px-3 text-center font-mono font-medium text-slate-600 dark:text-slate-400 border-s border-slate-100 dark:border-slate-800 tabular-nums">
                      {previousBudget ? formatMAD(row.prevSpent, lang) : '-'}
                    </td>

                    {/* Previous Share % */}
                    <td className="py-3 px-3 text-center font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                      {previousBudget ? `${row.prevSharePct}%` : '-'}
                    </td>

                    {/* MAD Difference */}
                    <td className="py-3 px-3.5 text-center font-mono font-black border-s border-slate-100 dark:border-slate-800 tabular-nums">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-lg text-xs ${
                          row.diffMAD > 0
                            ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                            : row.diffMAD < 0
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                            : 'text-slate-500'
                        }`}
                      >
                        {row.diffMAD > 0 ? `+${formatMAD(row.diffMAD, lang)}` : formatMAD(row.diffMAD, lang)}
                      </span>
                    </td>

                    {/* Evolution / Trend Indicator */}
                    <td className="py-3 px-3.5 text-center">
                      <div className="flex items-center justify-center gap-1 font-mono text-[11px] font-bold">
                        {row.trend === 'up' && (
                          <span className="flex items-center gap-0.5 text-rose-600 dark:text-rose-400">
                            <ArrowUpRight className="w-3.5 h-3.5" />
                            <span>+{row.pctChange}%</span>
                          </span>
                        )}
                        {row.trend === 'down' && (
                          <span className="flex items-center gap-0.5 text-emerald-700 dark:text-emerald-400">
                            <ArrowDownRight className="w-3.5 h-3.5" />
                            <span>{row.pctChange}%</span>
                          </span>
                        )}
                        {row.trend === 'stable' && (
                          <span className="flex items-center gap-0.5 text-slate-400">
                            <Minus className="w-3.5 h-3.5" />
                            <span>0%</span>
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>

          {/* Table Footer Totals */}
          <tfoot className="bg-slate-100/90 dark:bg-slate-800/90 font-bold border-t-2 border-slate-200 dark:border-slate-700">
            <tr>
              <td className="py-3.5 px-3.5 text-slate-900 dark:text-white">
                {isAr ? 'الإجمالي العام لمصاريف الأظرفة' : 'Total général des enveloppes'}
              </td>
              <td className="py-3.5 px-3 text-center font-mono font-bold text-slate-700 dark:text-slate-300">
                {formatMAD(filteredCurrAllocated, lang)}
              </td>
              <td className="py-3.5 px-3 text-center font-mono font-black text-slate-900 dark:text-white">
                {formatMAD(filteredCurrSpent, lang)}
              </td>
              <td className="py-3.5 px-3 text-center font-mono text-teal-700 dark:text-teal-300 font-black">
                {currTotalSpent > 0 ? `${Number(((filteredCurrSpent / currTotalSpent) * 100).toFixed(1))}%` : '0%'}
              </td>
              <td className="py-3.5 px-3 text-center font-mono font-bold text-slate-600 dark:text-slate-300 border-s border-slate-200 dark:border-slate-700">
                {previousBudget ? formatMAD(filteredPrevSpent, lang) : '-'}
              </td>
              <td className="py-3.5 px-3 text-center font-mono text-slate-500">
                {previousBudget
                  ? prevTotalSpent > 0
                    ? `${Number(((filteredPrevSpent / prevTotalSpent) * 100).toFixed(1))}%`
                    : '0%'
                  : '-'}
              </td>
              <td className="py-3.5 px-3.5 text-center font-mono font-black border-s border-slate-200 dark:border-slate-700">
                <span
                  className={
                    filteredNetDiff > 0
                      ? 'text-rose-600 dark:text-rose-400'
                      : filteredNetDiff < 0
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-slate-600'
                  }
                >
                  {filteredNetDiff > 0 ? `+${formatMAD(filteredNetDiff, lang)}` : formatMAD(filteredNetDiff, lang)}
                </span>
              </td>
              <td className="py-3.5 px-3.5 text-center font-mono font-black">
                {previousBudget && (filteredPrevSpent > 0 || filteredCurrSpent > 0) ? (
                  <span
                    className={
                      filteredNetDiff > 0
                        ? 'text-rose-600 dark:text-rose-400'
                        : filteredNetDiff < 0
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-slate-500'
                    }
                  >
                    {filteredPctChange > 0 ? `+${filteredPctChange}%` : `${filteredPctChange}%`}
                  </span>
                ) : (
                  '-'
                )}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
};
