import React, { useState, useMemo } from 'react';
import {
  ResponsiveContainer,
  PieChart as RechartsPieChart,
  Pie,
  Cell,
  Tooltip as RechartsTooltip,
  BarChart as RechartsBarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
} from 'recharts';
import {
  PieChart as PieIcon,
  BarChart3,
  Wallet,
  ChevronDown,
  ChevronUp,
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
import { playTapSound } from '../services/audioService';

export interface CurrentMonthEnvelopesRechartsChartProps {
  budget: MonthBudget;
  categoriesMeta?: CategoryMeta[];
  lang: Language;
  title?: string;
  subtitle?: string;
  className?: string;
  collapsible?: boolean;
  defaultExpanded?: boolean;
  onSelectEnvelope?: (itemId: string) => void;
}

interface EnvelopeChartSlice {
  id: string;
  name: string;
  category: string;
  allocated: number;
  spent: number;
  remaining: number;
  sharePct: number;
  consumptionPct: number;
  color: string;
  symbol: string;
  isDirectUnlinked?: boolean;
}

const PALETTE = [
  '#0d9488', // Teal
  '#059669', // Emerald
  '#2563eb', // Blue
  '#d97706', // Amber
  '#7c3aed', // Purple
  '#e11d48', // Rose
  '#0891b2', // Cyan
  '#4f46e5', // Indigo
  '#ca8a04', // Yellow
  '#db2777', // Pink
  '#16a34a', // Green
  '#9333ea', // Violet
  '#ea580c', // Orange
  '#475569', // Slate
];

export const CurrentMonthEnvelopesRechartsChart: React.FC<CurrentMonthEnvelopesRechartsChartProps> = ({
  budget,
  lang,
  title,
  subtitle,
  className = '',
  collapsible = false,
  defaultExpanded = true,
  onSelectEnvelope,
}) => {
  const isAr = lang === 'ar';
  const [isExpanded, setIsExpanded] = useState(defaultExpanded);
  const [chartMode, setChartMode] = useState<'donut' | 'bars'>('donut');
  const [onlySpent, setOnlySpent] = useState<boolean>(true);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const { items, expenses } = budget;
  const totalSpent = calculateTotalSpent(expenses);

  // Prepare data slices for envelopes
  const slicesData = useMemo<EnvelopeChartSlice[]>(() => {
    const list: EnvelopeChartSlice[] = [];

    // 1. Envelopes items
    items.forEach((item, index) => {
      const spent = calculateItemSpent(item.id, expenses);
      const allocated = item.allocatedAmount;
      const remaining = Math.max(0, allocated - spent);
      const sharePct = totalSpent > 0 ? Number(((spent / totalSpent) * 100).toFixed(1)) : 0;
      const consumptionPct = allocated > 0 ? Number(((spent / allocated) * 100).toFixed(1)) : spent > 0 ? 100 : 0;

      const matchedOpt = item.icon ? ENVELOPE_ICON_OPTIONS.find((o) => o.id === item.icon) : undefined;
      let symbol = matchedOpt ? matchedOpt.symbol : '📁';
      if (!matchedOpt) {
        const nameLower = (item.name || '').toLowerCase();
        if (item.isWeeklyFood || nameLower.includes('تغذية') || nameLower.includes('أكل')) symbol = '🛒';
        else if (nameLower.includes('كراء') || nameLower.includes('سكن')) symbol = '🏠';
        else if (nameLower.includes('والد') || nameLower.includes('أسرة')) symbol = '❤️';
        else if (nameLower.includes('ماء') || nameLower.includes('كهرباء')) symbol = '⚡';
        else if (nameLower.includes('انترنت') || nameLower.includes('wifi')) symbol = '📶';
        else if (nameLower.includes('وقود') || nameLower.includes('بنزين') || nameLower.includes('موتور')) symbol = '⛽';
        else if (nameLower.includes('دين') || nameLower.includes('سلف')) symbol = '🏦';
        else if (nameLower.includes('ادخار') || nameLower.includes('شياطة')) symbol = '🪙';
        else if (nameLower.includes('قهوة') || nameLower.includes('خروج')) symbol = '☕';
      }

      list.push({
        id: item.id,
        name: item.name,
        category: item.category,
        allocated,
        spent,
        remaining,
        sharePct,
        consumptionPct,
        color: PALETTE[index % PALETTE.length],
        symbol,
        isDirectUnlinked: false,
      });
    });

    // 2. Direct unlinked expenses (outside envelopes)
    const directExpenses = expenses.filter((e) => !e.itemId);
    if (directExpenses.length > 0) {
      const directSpent = directExpenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);
      if (directSpent > 0) {
        const sharePct = totalSpent > 0 ? Number(((directSpent / totalSpent) * 100).toFixed(1)) : 0;
        list.push({
          id: 'direct-unlinked',
          name: isAr ? 'مصاريف مباشرة خارج الأظرفة' : 'Dépenses directes hors enveloppes',
          category: 'divers',
          allocated: 0,
          spent: directSpent,
          remaining: 0,
          sharePct,
          consumptionPct: 100,
          color: '#64748b',
          symbol: '📦',
          isDirectUnlinked: true,
        });
      }
    }

    // Sort descending by spent amount
    return list.sort((a, b) => b.spent - a.spent);
  }, [items, expenses, totalSpent, isAr]);

  // Filtered dataset based on user toggle
  const activeSlices = useMemo(() => {
    if (onlySpent) {
      const filtered = slicesData.filter((s) => s.spent > 0);
      return filtered.length > 0 ? filtered : slicesData;
    }
    return slicesData;
  }, [slicesData, onlySpent]);

  // Top spending envelope
  const topSpentEnvelope = slicesData.length > 0 && slicesData[0].spent > 0 ? slicesData[0] : null;

  // Selected or hovered slice
  const activeFocusSlice = useMemo(() => {
    const targetId = hoveredId || selectedId;
    if (!targetId) return null;
    return slicesData.find((s) => s.id === targetId) || null;
  }, [hoveredId, selectedId, slicesData]);

  // Cycle range label
  const cycleLabel = getBudgetCycleRangeLabel(budget, lang);
  const monthTitle = getMonthLabel(budget.year, budget.month, lang);

  const displayTitle = title || (isAr ? 'توزيع المصاريف بين الأظرفة (Recharts)' : 'Répartition des dépenses par enveloppe (Recharts)');
  const displaySubtitle = subtitle || (isAr
    ? `تحليل بياني لحصة كل ظرف مالي من إجمالي المصاريف خلال ${cycleLabel}`
    : `Analyse graphique des dépenses par enveloppe pour la période ${cycleLabel}`);

  // Custom Donut Tooltip
  const renderDonutTooltip = ({ active, payload }: any) => {
    if (!active || !payload || !payload.length) return null;
    const slice: EnvelopeChartSlice = payload[0].payload;
    if (!slice) return null;

    return (
      <div className="bg-neutral-900/95 text-white p-3 rounded-2xl shadow-xl border border-neutral-700/80 backdrop-blur-md text-xs min-w-[180px] pointer-events-none">
        <div className="flex items-center gap-2 font-bold border-b border-neutral-700 pb-1.5 mb-2">
          <span className="text-base">{slice.symbol}</span>
          <span className="truncate">{slice.name}</span>
        </div>
        <div className="space-y-1">
          <div className="flex justify-between items-center text-neutral-300">
            <span>{isAr ? 'المصروف الفعلي:' : 'Dépensé :'}</span>
            <span className="font-mono font-bold text-amber-400">{formatMAD(slice.spent, lang)}</span>
          </div>
          <div className="flex justify-between items-center text-neutral-300">
            <span>{isAr ? 'الحصة من المجموع:' : 'Part du total :'}</span>
            <span className="font-mono font-bold text-teal-300">{slice.sharePct}%</span>
          </div>
          {slice.allocated > 0 && (
            <>
              <div className="flex justify-between items-center text-neutral-300">
                <span>{isAr ? 'مخصص الظرف:' : 'Alloué :'}</span>
                <span className="font-mono font-bold text-neutral-200">{formatMAD(slice.allocated, lang)}</span>
              </div>
              <div className="flex justify-between items-center text-neutral-300">
                <span>{isAr ? 'نسبة الاستهلاك:' : 'Consommation :'}</span>
                <span
                  className={`font-mono font-bold ${
                    slice.consumptionPct > 100
                      ? 'text-rose-400'
                      : slice.consumptionPct >= 80
                      ? 'text-amber-400'
                      : 'text-emerald-400'
                  }`}
                >
                  {slice.consumptionPct}%
                </span>
              </div>
            </>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className={`bg-white dark:bg-[#111827] rounded-3xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-sm space-y-5 ${className}`}>
      {/* Header with Title and View Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800/80">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-2xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0 border border-teal-200/60 dark:border-teal-800/60 shadow-xs">
            {chartMode === 'donut' ? <PieIcon className="w-5 h-5" /> : <BarChart3 className="w-5 h-5" />}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
                {displayTitle}
              </h3>
              <span className="px-2 py-0.5 rounded-lg bg-teal-100/70 dark:bg-teal-900/50 text-teal-800 dark:text-teal-300 text-[10px] font-bold border border-teal-200 dark:border-teal-800">
                {monthTitle}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {displaySubtitle}
            </p>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Mode Switcher: Donut vs Bars */}
          <div className="flex items-center p-0.5 bg-slate-100 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold">
            <button
              type="button"
              onClick={() => {
                playTapSound();
                setChartMode('donut');
              }}
              className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-all cursor-pointer ${
                chartMode === 'donut'
                  ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              <PieIcon className="w-3.5 h-3.5" />
              <span>{isAr ? 'دائري' : 'Donut'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                playTapSound();
                setChartMode('bars');
              }}
              className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-all cursor-pointer ${
                chartMode === 'bars'
                  ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>{isAr ? 'أعمدة' : 'Barres'}</span>
            </button>
          </div>

          {/* Spent Only vs All Envelopes Filter */}
          <button
            type="button"
            onClick={() => {
              playTapSound();
              setOnlySpent(!onlySpent);
            }}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
              onlySpent
                ? 'bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 border-teal-200 dark:border-teal-800'
                : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
            }`}
          >
            {onlySpent
              ? isAr ? 'المصروفة فقط' : 'Dépensées seulement'
              : isAr ? 'جميع الأظرفة' : 'Toutes les enveloppes'}
          </button>

          {/* Collapsible toggle if requested */}
          {collapsible && (
            <button
              type="button"
              onClick={() => setIsExpanded(!isExpanded)}
              className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
          )}
        </div>
      </div>

      {isExpanded && (
        <>
          {/* Quick Metrics Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="p-3 bg-slate-50 dark:bg-slate-900/60 rounded-2xl border border-slate-200/80 dark:border-slate-800">
              <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block">
                {isAr ? 'إجمالي المصاريف المسجلة' : 'Total dépenses'}
              </span>
              <span className="text-base sm:text-lg font-black font-mono text-slate-900 dark:text-white">
                {formatMAD(totalSpent, lang)}
              </span>
            </div>

            <div className="p-3 bg-slate-50 dark:bg-slate-900/60 rounded-2xl border border-slate-200/80 dark:border-slate-800">
              <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block">
                {isAr ? 'عدد الأظرفة النشطة' : 'Enveloppes actives'}
              </span>
              <span className="text-base sm:text-lg font-black font-mono text-teal-600 dark:text-teal-400">
                {activeSlices.filter((s) => s.spent > 0).length} / {items.length}
              </span>
            </div>

            <div className="p-3 bg-slate-50 dark:bg-slate-900/60 rounded-2xl border border-slate-200/80 dark:border-slate-800">
              <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block truncate">
                {isAr ? 'الظرف الأكثر استهلاكاً' : 'Enveloppe max'}
              </span>
              <span className="text-sm font-black text-amber-600 dark:text-amber-400 truncate block">
                {topSpentEnvelope ? `${topSpentEnvelope.symbol} ${topSpentEnvelope.name}` : '-'}
              </span>
            </div>

            <div className="p-3 bg-slate-50 dark:bg-slate-900/60 rounded-2xl border border-slate-200/80 dark:border-slate-800">
              <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block">
                {isAr ? 'حصة الظرف الأعلى' : 'Part du max'}
              </span>
              <span className="text-base sm:text-lg font-black font-mono text-amber-600 dark:text-amber-400">
                {topSpentEnvelope ? `${topSpentEnvelope.sharePct}%` : '0%'}
              </span>
            </div>
          </div>

          {/* Main Chart Area */}
          {totalSpent === 0 ? (
            <div className="p-10 rounded-2xl bg-slate-50 dark:bg-slate-900/40 border border-dashed border-slate-200 dark:border-slate-800 text-center space-y-2">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-teal-50 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400 flex items-center justify-center">
                <Wallet className="w-6 h-6" />
              </div>
              <h4 className="font-bold text-sm text-slate-900 dark:text-white">
                {isAr ? 'لا توجد مصاريف مسجلة في هذا الشهر المالي حتى الآن' : 'Aucune dépense enregistrée pour le moment'}
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                {isAr
                  ? 'بمجرد تسجيل مصاريف وسحبها من الأظرفة، سيظهر هنا رسم بياني تفاعلي يوضح حصة كل ظرف ونسب التوزيع بدقة.'
                  : 'Dès que vous enregistrez des dépenses, le graphique Recharts affichera automatiquement la part de chaque enveloppe.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
              {/* Interactive Recharts Canvas */}
              <div className="lg:col-span-7 flex flex-col items-center">
                <div className="relative w-full h-[280px] sm:h-[320px]" dir="ltr">
                  {chartMode === 'donut' ? (
                    <>
                      <ResponsiveContainer width="100%" height="100%" minWidth={100} minHeight={250}>
                        <RechartsPieChart>
                          <Pie
                            data={activeSlices}
                            dataKey="spent"
                            nameKey="name"
                            cx="50%"
                            cy="50%"
                            innerRadius="58%"
                            outerRadius="86%"
                            paddingAngle={2.5}
                            stroke="transparent"
                            onMouseEnter={(_, idx) => {
                              const sl = activeSlices[idx];
                              if (sl) setHoveredId(sl.id);
                            }}
                            onMouseLeave={() => setHoveredId(null)}
                            onClick={(_, idx) => {
                              const sl = activeSlices[idx];
                              if (sl) {
                                setSelectedId(selectedId === sl.id ? null : sl.id);
                                if (onSelectEnvelope && !sl.isDirectUnlinked) {
                                  onSelectEnvelope(sl.id);
                                }
                              }
                            }}
                          >
                            {activeSlices.map((slice) => {
                              const isFocused = (hoveredId || selectedId) === slice.id;
                              const isDimmed = Boolean((hoveredId || selectedId) && !isFocused);
                              return (
                                <Cell
                                  key={slice.id}
                                  fill={slice.color}
                                  fillOpacity={isDimmed ? 0.35 : 1}
                                  stroke={isFocused ? '#ffffff' : 'transparent'}
                                  strokeWidth={isFocused ? 3 : 0}
                                  className="cursor-pointer transition-opacity duration-200 outline-none"
                                />
                              );
                            })}
                          </Pie>
                          <RechartsTooltip content={renderDonutTooltip} />
                        </RechartsPieChart>
                      </ResponsiveContainer>

                      {/* Center Readout in Donut */}
                      <div
                        dir={isAr ? 'rtl' : 'ltr'}
                        className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none px-12 text-center"
                      >
                        <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 truncate max-w-[150px]">
                          {activeFocusSlice
                            ? `${activeFocusSlice.symbol} ${activeFocusSlice.name}`
                            : isAr
                            ? 'مجموع المصاريف'
                            : 'Total Dépensé'}
                        </span>
                        <span className="text-xl sm:text-2xl font-black font-mono tabular-nums text-slate-900 dark:text-white leading-tight mt-0.5">
                          {activeFocusSlice
                            ? formatMAD(activeFocusSlice.spent, lang)
                            : formatMAD(totalSpent, lang)}
                        </span>
                        <span className="text-[11px] font-mono font-bold text-teal-600 dark:text-teal-400 mt-0.5">
                          {activeFocusSlice ? `${activeFocusSlice.sharePct}%` : '100%'}
                        </span>
                      </div>
                    </>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%" minWidth={100} minHeight={250}>
                      <RechartsBarChart
                        data={activeSlices.slice(0, 8)}
                        layout="vertical"
                        margin={{ top: 10, right: 20, left: 10, bottom: 5 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#334155" strokeOpacity={0.15} />
                        <XAxis
                          type="number"
                          tickFormatter={(v) => `${v} DH`}
                          tick={{ fill: '#64748b', fontSize: 10 }}
                        />
                        <YAxis
                          type="category"
                          dataKey="name"
                          width={95}
                          tick={{ fill: '#64748b', fontSize: 10 }}
                          tickFormatter={(name) => (name.length > 12 ? `${name.slice(0, 10)}...` : name)}
                        />
                        <RechartsTooltip content={renderDonutTooltip} />
                        <Bar
                          dataKey="spent"
                          name={isAr ? 'المصروف' : 'Dépensé'}
                          radius={[0, 8, 8, 0]}
                        >
                          {activeSlices.slice(0, 8).map((entry) => (
                            <Cell key={`bar-${entry.id}`} fill={entry.color} />
                          ))}
                        </Bar>
                      </RechartsBarChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </div>

              {/* Side Breakdown List / Legend */}
              <div className="lg:col-span-5 space-y-2 max-h-[320px] overflow-y-auto pe-1">
                <div className="flex items-center justify-between text-xs font-bold text-slate-500 dark:text-slate-400 px-1 pb-1 border-b border-slate-100 dark:border-slate-800">
                  <span>{isAr ? 'الظرف ونسبة الحصة' : 'Enveloppe & Part'}</span>
                  <span>{isAr ? 'المبلغ المصروف' : 'Montant'}</span>
                </div>

                {activeSlices.map((slice) => {
                  const isFocused = (hoveredId || selectedId) === slice.id;
                  return (
                    <div
                      key={slice.id}
                      onMouseEnter={() => setHoveredId(slice.id)}
                      onMouseLeave={() => setHoveredId(null)}
                      onClick={() => {
                        setSelectedId(selectedId === slice.id ? null : slice.id);
                        if (onSelectEnvelope && !slice.isDirectUnlinked) {
                          onSelectEnvelope(slice.id);
                        }
                      }}
                      className={`p-2.5 rounded-2xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${
                        isFocused
                          ? 'bg-teal-50 dark:bg-teal-950/50 border-teal-300 dark:border-teal-700 shadow-sm'
                          : 'bg-slate-50/70 dark:bg-slate-900/50 border-slate-200/70 dark:border-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className="w-3.5 h-3.5 rounded-full shrink-0"
                          style={{ backgroundColor: slice.color }}
                        />
                        <span className="text-base leading-none">{slice.symbol}</span>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {slice.name}
                          </p>
                          <div className="flex items-center gap-1.5 text-[10px] text-slate-500 dark:text-slate-400 font-mono">
                            <span>{slice.sharePct}% {isAr ? 'من المصاريف' : 'du total'}</span>
                            {slice.allocated > 0 && (
                              <span>• {isAr ? 'استهلاك:' : 'conso:'} {slice.consumptionPct}%</span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="text-end shrink-0 font-mono">
                        <div className="text-xs font-black text-slate-900 dark:text-white tabular-nums">
                          {formatMAD(slice.spent, lang)}
                        </div>
                        {slice.allocated > 0 && (
                          <div className="text-[10px] text-slate-400">
                            {isAr ? 'من أصل ' : 'sur '}{formatMAD(slice.allocated, lang)}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
