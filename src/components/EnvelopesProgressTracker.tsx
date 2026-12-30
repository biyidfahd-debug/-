import React, { useMemo, useState } from 'react';
import {
  Activity,
  ChevronDown,
  ChevronUp,
  Plus,
  Edit2,
  ArrowLeftRight,
  ArrowDownRight,
  AlertTriangle,
  CheckCircle2,
  SlidersHorizontal,
} from 'lucide-react';
import {
  BudgetItem,
  CategoryMeta,
  DailyExpense,
  ENVELOPE_ICON_OPTIONS,
} from '../types/budget';
import {
  formatMAD,
  calculateItemSpent,
  getEnvelopeSpendingProgress,
} from '../utils/budgetUtils';
import { Language } from '../i18n/translations';
import { playTapSound } from '../services/audioService';

export interface EnvelopesProgressTrackerProps {
  items: BudgetItem[];
  expenses: DailyExpense[];
  categoriesMeta: CategoryMeta[];
  lang: Language;
  collapsible?: boolean;
  defaultExpanded?: boolean;
  onOpenAddExpenseForItem: (itemId: string) => void;
  onOpenEditItem: (item: BudgetItem) => void;
  onOpenTransferForItem?: (itemId: string) => void;
  onFocusEnvelopeCard?: (itemId: string) => void;
}

type SortMode = 'default' | 'highest_pct' | 'highest_allocated' | 'highest_spent';

function resolveEnvelopeSymbol(item: BudgetItem): string {
  const matched = item.icon
    ? ENVELOPE_ICON_OPTIONS.find((opt) => opt.id === item.icon)
    : undefined;
  if (matched) return matched.symbol;

  const lower = (item.name || '').toLowerCase();
  if (item.isWeeklyFood || lower.includes('تغذية') || lower.includes('أكل') || lower.includes('aliment')) {
    return '🛒';
  }
  if (lower.includes('كراء') || lower.includes('سكن') || lower.includes('loyer')) return '🏠';
  if (lower.includes('والد') || lower.includes('أسرة') || lower.includes('famille')) return '❤️';
  if (lower.includes('ماء') || lower.includes('كهرباء')) return '⚡';
  if (lower.includes('انترنت') || lower.includes('wifi') || lower.includes('هاتف')) return '📶';
  if (lower.includes('وقود') || lower.includes('بنزين') || lower.includes('سيارة')) return '⛽';
  if (lower.includes('دين') || lower.includes('سلف') || lower.includes('قرض')) return '🏦';
  if (lower.includes('ادخار') || lower.includes('توفير') || lower.includes('شياطة')) return '🪙';
  if (lower.includes('قهوة') || lower.includes('خروج') || lower.includes('ترفيه')) return '☕';
  return '📁';
}

export const EnvelopesProgressTracker: React.FC<EnvelopesProgressTrackerProps> = ({
  items,
  expenses,
  categoriesMeta,
  lang,
  collapsible = true,
  defaultExpanded = true,
  onOpenAddExpenseForItem,
  onOpenEditItem,
  onOpenTransferForItem,
  onFocusEnvelopeCard,
}) => {
  const isAr = lang === 'ar';
  const [isExpanded, setIsExpanded] = useState(defaultExpanded);
  const [sortMode, setSortMode] = useState<SortMode>('highest_pct');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const categoryTitles = useMemo(() => {
    const map: Record<string, string> = {};
    categoriesMeta.forEach((meta) => {
      const k = meta.key || meta.id;
      map[k] = isAr ? meta.titleAr || meta.title : meta.titleFr || meta.title;
    });
    return map;
  }, [categoriesMeta, isAr]);

  const rows = useMemo(() => {
    const mapped = items.map((item, idx) => {
      const allocated = Math.max(0, Number(item.allocatedAmount) || 0);
      const spent = Math.max(0, calculateItemSpent(item.id, expenses));
      const remaining = Number((allocated - spent).toFixed(2));
      const exactPct =
        allocated > 0
          ? Number(((spent / allocated) * 100).toFixed(1))
          : spent > 0
          ? 100
          : 0;
      const progress = getEnvelopeSpendingProgress(spent, allocated, lang);
      const txCount = expenses.filter((e) => e.itemId === item.id).length;

      return {
        item,
        orderIndex: idx,
        allocated,
        spent,
        remaining,
        exactPct,
        progress,
        txCount,
        symbol: resolveEnvelopeSymbol(item),
        categoryTitle: categoryTitles[item.category] || item.category,
      };
    });

    if (sortMode === 'highest_pct') {
      return [...mapped].sort((a, b) => b.exactPct - a.exactPct || b.spent - a.spent);
    }
    if (sortMode === 'highest_allocated') {
      return [...mapped].sort((a, b) => b.allocated - a.allocated);
    }
    if (sortMode === 'highest_spent') {
      return [...mapped].sort((a, b) => b.spent - a.spent);
    }
    return mapped;
  }, [items, expenses, lang, sortMode, categoryTitles]);

  const totals = useMemo(() => {
    const allocated = rows.reduce((s, r) => s + r.allocated, 0);
    const spent = rows.reduce((s, r) => s + r.spent, 0);
    const remaining = Number((allocated - spent).toFixed(2));
    const exactPct = allocated > 0 ? Number(((spent / allocated) * 100).toFixed(1)) : spent > 0 ? 100 : 0;
    const progress = getEnvelopeSpendingProgress(spent, allocated, lang);
    const overCount = rows.filter((r) => r.spent > r.allocated && (r.allocated > 0 || r.spent > 0)).length;
    const nearCount = rows.filter((r) => r.exactPct >= 80 && r.spent <= r.allocated).length;
    return { allocated, spent, remaining, exactPct, progress, overCount, nearCount };
  }, [rows, lang]);

  if (items.length === 0) return null;

  return (
    <div className="bg-white dark:bg-[#111827] rounded-3xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 shadow-xs space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800/70 text-teal-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <Activity className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
                {isAr
                  ? 'شريط التقدم التفاعلي لاستهلاك الأظرفة'
                  : 'Progression interactive des enveloppes'}
              </h3>
              <span
                className={`px-2 py-0.5 rounded-lg border text-[10.5px] font-mono font-black tabular-nums ${totals.progress.badgeClass}`}
              >
                {totals.exactPct}%
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {isAr
                ? 'مرّر أو انقر على أي ظرف لعرض تفاصيل المصروف من المخصص وإدارة الرصيد فوراً'
                : 'Survolez ou cliquez sur une barre pour inspecter le ratio dépensé / alloué'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Sort Controls */}
          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 text-[11px] font-bold">
            <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400 mx-1 shrink-0" />
            {(
              [
                { id: 'highest_pct', label: isAr ? 'الأعلى نسبة %' : 'Plus consommé %' },
                { id: 'highest_spent', label: isAr ? 'الأكثر صرفاً' : 'Plus dépensé' },
                { id: 'highest_allocated', label: isAr ? 'الأكبر مخصصاً' : 'Plus alloué' },
                { id: 'default', label: isAr ? 'الترتيب' : 'Ordre' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  playTapSound();
                  setSortMode(opt.id);
                }}
                className={`px-2 py-1 rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  sortMode === opt.id
                    ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-emerald-300 shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {collapsible && (
            <button
              type="button"
              onClick={() => {
                playTapSound();
                setIsExpanded((v) => !v);
              }}
              aria-expanded={isExpanded}
              aria-label={isExpanded ? (isAr ? 'طي القسم' : 'Réduire') : (isAr ? 'توسيع القسم' : 'Déplier')}
              className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer transition-colors"
            >
              {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
          )}
        </div>
      </div>

      {/* Overall Summary Progress Bar */}
      <div className="p-3.5 rounded-2xl bg-slate-50/90 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums">
            <span className="font-sans font-extrabold text-slate-700 dark:text-slate-200">
              {isAr ? 'الإجمالي العام للأظرفة:' : 'Total enveloppes :'}
            </span>
            <strong className="text-amber-600 dark:text-amber-400">
              {formatMAD(totals.spent, lang)}
            </strong>
            <span className="text-slate-400">/</span>
            <strong className="text-slate-900 dark:text-white">
              {formatMAD(totals.allocated, lang)}
            </strong>
          </div>

          <div className="flex items-center gap-2 text-[11px] font-bold">
            {totals.overCount > 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
                <AlertTriangle className="w-3 h-3" />
                <span>
                  {totals.overCount} {isAr ? 'متجاوز' : 'dépassée(s)'}
                </span>
              </span>
            )}
            {totals.nearCount > 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                <span>
                  {totals.nearCount} {isAr ? 'قارب السقف' : 'proche limite'}
                </span>
              </span>
            )}
            {totals.overCount === 0 && totals.nearCount === 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                <CheckCircle2 className="w-3 h-3" />
                <span>{isAr ? 'كل الأظرفة ضمن السقف' : 'Tout sous contrôle'}</span>
              </span>
            )}
          </div>
        </div>

        <div
          role="progressbar"
          aria-valuenow={Math.min(100, Math.round(totals.exactPct))}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={isAr ? 'نسبة استهلاك إجمالي الأظرفة' : 'Progression totale des enveloppes'}
          className="relative w-full h-3 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden p-0.5"
        >
          <div
            className={`h-full rounded-full transition-all duration-500 ${totals.progress.barBgClass}`}
            style={{ width: `${totals.progress.fillWidthPct}%` }}
          />
          <span
            className="absolute inset-y-0 start-1/2 w-[1.5px] bg-slate-500/35 dark:bg-white/25 pointer-events-none"
            aria-hidden="true"
          />
          <span
            className="absolute inset-y-0 start-[80%] w-[1.5px] bg-slate-500/45 dark:bg-white/30 pointer-events-none"
            aria-hidden="true"
          />
        </div>
      </div>

      {/* Per-Envelope Interactive Progress List */}
      {isExpanded && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {rows.map((row) => {
            const isSelected = selectedId === row.item.id;
            const isActive = isSelected || hoveredId === row.item.id;
            const isOverspent = row.spent > row.allocated && (row.allocated > 0 || row.spent > 0);
            const overflowAmount = isOverspent ? Number((row.spent - row.allocated).toFixed(2)) : 0;
            const threshold50 = Number((row.allocated * 0.5).toFixed(2));
            const threshold80 = Number((row.allocated * 0.8).toFixed(2));

            return (
              <div
                key={row.item.id}
                onMouseEnter={() => setHoveredId(row.item.id)}
                onMouseLeave={() => setHoveredId((prev) => (prev === row.item.id ? null : prev))}
                className={`rounded-2xl border p-3 transition-all ${
                  isSelected
                    ? 'bg-teal-50/70 dark:bg-teal-950/35 border-teal-400 dark:border-teal-700 shadow-sm'
                    : isActive
                    ? 'bg-slate-50 dark:bg-slate-900/80 border-slate-300 dark:border-slate-700'
                    : 'bg-slate-50/50 dark:bg-slate-900/40 border-slate-200/80 dark:border-slate-800/80'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    playTapSound();
                    setSelectedId((prev) => (prev === row.item.id ? null : row.item.id));
                  }}
                  aria-expanded={isSelected}
                  className="w-full text-start space-y-2 cursor-pointer focus-visible:outline-none"
                >
                  {/* Top Info Row */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-7 h-7 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-sm shrink-0">
                        {row.symbol}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs sm:text-[13px] font-extrabold text-slate-900 dark:text-white truncate">
                            {row.item.name}
                          </span>
                          {row.item.isPaid && (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[9.5px] font-black shrink-0">
                              ✓
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400 truncate block">
                          {row.categoryTitle}
                        </span>
                      </div>
                    </div>

                    <div className="text-end shrink-0">
                      <div className="flex items-center justify-end gap-1.5">
                        <span
                          className={`px-1.5 py-0.5 rounded-md border text-[10.5px] font-mono font-black tabular-nums ${row.progress.badgeClass}`}
                        >
                          {row.exactPct}%
                        </span>
                        <span
                          className={`text-xs font-black font-mono tabular-nums ${
                            row.remaining >= 0
                              ? 'text-slate-900 dark:text-white'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {formatMAD(row.spent, lang)}
                        </span>
                      </div>
                      <span className="text-[10px] text-slate-400 font-mono tabular-nums block">
                        {isAr ? 'من أصل' : 'sur'} {formatMAD(row.allocated, lang)}
                      </span>
                    </div>
                  </div>

                  {/* Interactive Visual Progress Bar */}
                  <div
                    role="progressbar"
                    aria-valuenow={Math.min(100, Math.round(row.exactPct))}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label={`${row.item.name} (${row.exactPct}%)`}
                    className={`relative w-full h-3.5 rounded-full bg-slate-200/90 dark:bg-slate-800 overflow-hidden p-0.5 transition-transform duration-200 ${
                      isActive ? 'ring-2 ring-teal-500/30 scale-[1.01]' : ''
                    }`}
                  >
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${row.progress.barBgClass}`}
                      style={{ width: `${row.progress.fillWidthPct}%` }}
                    />
                    {/* 50% & 80% threshold markers */}
                    <span
                      title={isAr ? `حد 50%: ${formatMAD(threshold50, lang)}` : `Seuil 50% : ${formatMAD(threshold50, lang)}`}
                      className="absolute inset-y-0 start-1/2 w-[1.5px] bg-slate-600/35 dark:bg-white/25 pointer-events-none"
                      aria-hidden="true"
                    />
                    <span
                      title={isAr ? `حد التحذير 80%: ${formatMAD(threshold80, lang)}` : `Seuil alerte 80% : ${formatMAD(threshold80, lang)}`}
                      className="absolute inset-y-0 start-[80%] w-[1.5px] bg-slate-600/45 dark:bg-white/35 pointer-events-none"
                      aria-hidden="true"
                    />
                  </div>
                </button>

                {/* Expandable Interactive Details & Actions Drawer */}
                {isSelected && (
                  <div className="mt-3 pt-2.5 border-t border-teal-200/70 dark:border-teal-800/50 space-y-2.5 animate-in fade-in duration-150">
                    <div className="grid grid-cols-3 gap-2 text-center text-[10.5px]">
                      <div className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
                        <span className="text-slate-500 dark:text-slate-400 block">
                          {isOverspent
                            ? isAr ? 'تجاوز المخصص' : 'Dépassement'
                            : isAr ? 'المتبقي الآمن' : 'Reste sûr'}
                        </span>
                        <strong
                          className={`font-mono tabular-nums text-xs ${
                            isOverspent
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-emerald-700 dark:text-emerald-400'
                          }`}
                        >
                          {isOverspent
                            ? `+${formatMAD(overflowAmount, lang)}`
                            : formatMAD(row.remaining, lang)}
                        </strong>
                      </div>

                      <div className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
                        <span className="text-slate-500 dark:text-slate-400 block">
                          {isAr ? 'سقف التحذير (80%)' : 'Seuil 80%'}
                        </span>
                        <strong className="font-mono tabular-nums text-xs text-amber-600 dark:text-amber-400">
                          {formatMAD(threshold80, lang)}
                        </strong>
                      </div>

                      <div className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
                        <span className="text-slate-500 dark:text-slate-400 block">
                          {isAr ? 'العمليات' : 'Opérations'}
                        </span>
                        <strong className="font-mono tabular-nums text-xs text-slate-900 dark:text-white">
                          {row.txCount}
                        </strong>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            playTapSound();
                            onOpenAddExpenseForItem(row.item.id);
                          }}
                          className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
                        >
                          <Plus className="w-3 h-3" />
                          <span>{isAr ? 'مصروف' : 'Dépense'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            playTapSound();
                            onOpenEditItem(row.item);
                          }}
                          className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-teal-500 text-slate-700 dark:text-slate-200 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
                        >
                          <Edit2 className="w-3 h-3" />
                          <span>{isAr ? 'تعديل المخصص' : 'Ajuster'}</span>
                        </button>

                        {onOpenTransferForItem && (
                          <button
                            type="button"
                            onClick={() => {
                              playTapSound();
                              onOpenTransferForItem(row.item.id);
                            }}
                            className="px-2.5 py-1.5 rounded-xl bg-amber-100 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
                          >
                            <ArrowLeftRight className="w-3 h-3" />
                            <span>{isAr ? 'نقل' : 'Transférer'}</span>
                          </button>
                        )}
                      </div>

                      {onFocusEnvelopeCard && (
                        <button
                          type="button"
                          onClick={() => {
                            playTapSound();
                            onFocusEnvelopeCard(row.item.id);
                          }}
                          className="px-2.5 py-1.5 rounded-xl text-teal-700 dark:text-emerald-400 hover:bg-teal-100/70 dark:hover:bg-teal-900/40 text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer transition-colors"
                        >
                          <span>{isAr ? 'فتح الظرف' : 'Voir enveloppe'}</span>
                          <ArrowDownRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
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
