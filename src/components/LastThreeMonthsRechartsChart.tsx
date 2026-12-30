import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  AreaChart,
  Area,
  BarChart as RechartsBarChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  ReferenceLine,
  Cell,
} from 'recharts';
import {
  TrendingUp,
  TrendingDown,
  Minus,
  BarChart3,
  Activity,
  CalendarRange,
  ArrowUpRight,
  Wallet,
} from 'lucide-react';
import { MonthBudget } from '../types/budget';
import {
  formatMAD,
  calculateTotalSpent,
  calculateTotalAllocated,
  getMonthId,
  getMonthLabel,
  getBudgetCycleRangeLabel,
  parseMonthId,
  getBudgetTotalResources,
  getBudgetRemainingBalance,
} from '../utils/budgetUtils';
import { resolvePeriodTitle } from '../utils/periodIdentity';
import { Language } from '../i18n/translations';
import { playTapSound } from '../services/audioService';

export interface LastThreeMonthsRechartsChartProps {
  months: Record<string, MonthBudget>;
  anchorBudget?: MonthBudget;
  lang: Language;
  onNavigateToMonth?: (year: number, month: number) => void;
  className?: string;
}

interface ThreeMonthPoint {
  monthId: string;
  year: number;
  month: number;
  label: string;
  shortLabel: string;
  cycleRange: string;
  hasData: boolean;
  isCurrent: boolean;
  totalSpent: number;
  salary: number;
  totalAllocated: number;
  fromEnvelopesSpent: number;
  directSpent: number;
  remaining: number;
  spentPct: number;
  txCount: number;
  deltaFromPrev: number | null;
  deltaPctFromPrev: number | null;
  barColor: string;
}

type ChartMode = 'composed' | 'area' | 'compare';

function stepMonthBack(year: number, month: number, stepsBack: number): { year: number; month: number } {
  const totalMonths = year * 12 + (month - 1) - stepsBack;
  const nextYear = Math.floor(totalMonths / 12);
  const nextMonth = ((totalMonths % 12) + 12) % 12 + 1;
  return { year: nextYear, month: nextMonth };
}

export const LastThreeMonthsRechartsChart: React.FC<LastThreeMonthsRechartsChartProps> = ({
  months,
  anchorBudget,
  lang,
  onNavigateToMonth,
  className = '',
}) => {
  const isAr = lang === 'ar';
  const [chartMode, setChartMode] = useState<ChartMode>('composed');
  const gradId = `last3AreaGrad-${React.useId().replace(/:/g, '')}`;

  // Resolve anchor financial month (current active budget or latest recorded month)
  const resolvedAnchor = useMemo(() => {
    if (anchorBudget) return { year: anchorBudget.year, month: anchorBudget.month };
    const sortedIds = Object.keys(months).sort();
    if (sortedIds.length > 0) {
      return parseMonthId(sortedIds[sortedIds.length - 1]);
    }
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() + 1 };
  }, [anchorBudget, months]);

  // Build chronological array of the last 3 financial months: [M-2, M-1, M]
  const threeMonthsData = useMemo<ThreeMonthPoint[]>(() => {
    const slots = [2, 1, 0].map((back) =>
      stepMonthBack(resolvedAnchor.year, resolvedAnchor.month, back)
    );

    const rawPoints = slots.map((slot, idx) => {
      const mId = getMonthId(slot.year, slot.month);
      const b = months[mId];
      const fullLabel = getMonthLabel(slot.year, slot.month, lang);
      const cycleRange = b ? getBudgetCycleRangeLabel(b, lang) : '';
      const totalSpent = b ? Number(calculateTotalSpent(b.expenses).toFixed(2)) : 0;
      const salary = b ? getBudgetTotalResources(b) : 0;
      const totalAllocated = b ? Number(calculateTotalAllocated(b.items).toFixed(2)) : 0;
      const fromEnvelopesSpent = b
        ? Number(
            b.expenses
              .filter((e) => Boolean(e.itemId))
              .reduce((s, e) => s + (Number(e.amount) || 0), 0)
              .toFixed(2)
          )
        : 0;
      const directSpent = Number(Math.max(0, totalSpent - fromEnvelopesSpent).toFixed(2));
      const remaining = b ? getBudgetRemainingBalance(b) : 0;
      const spentPct =
        salary > 0 ? Number(((totalSpent / salary) * 100).toFixed(1)) : totalSpent > 0 ? 100 : 0;

      const palette = ['#64748b', '#0284c7', '#0d9488'];

      const titleInfo = b ? resolvePeriodTitle(b, lang) : null;

      return {
        monthId: mId,
        year: slot.year,
        month: slot.month,
        label: fullLabel,
        shortLabel: titleInfo?.hasCustomName ? titleInfo.periodName : fullLabel,
        cycleRange,
        hasData: Boolean(b),
        isCurrent: idx === 2,
        totalSpent,
        salary,
        totalAllocated,
        fromEnvelopesSpent,
        directSpent,
        remaining,
        spentPct,
        txCount: b ? b.expenses.length : 0,
        barColor: palette[idx],
      };
    });

    return rawPoints.map((pt, idx) => {
      if (idx === 0) {
        return { ...pt, deltaFromPrev: null, deltaPctFromPrev: null };
      }
      const prev = rawPoints[idx - 1];
      if (!prev.hasData && !pt.hasData) {
        return { ...pt, deltaFromPrev: null, deltaPctFromPrev: null };
      }
      const diff = Number((pt.totalSpent - prev.totalSpent).toFixed(2));
      const pct =
        prev.totalSpent > 0
          ? Number(((diff / prev.totalSpent) * 100).toFixed(1))
          : pt.totalSpent > 0
          ? 100
          : 0;
      return {
        ...pt,
        deltaFromPrev: diff,
        deltaPctFromPrev: pct,
      };
    });
  }, [resolvedAnchor, months, lang]);

  const activeWithData = threeMonthsData.filter((m) => m.hasData);
  const averageSpent = useMemo(() => {
    const divisor = activeWithData.length > 0 ? activeWithData.length : 3;
    const sum = threeMonthsData.reduce((s, m) => s + m.totalSpent, 0);
    return Number((sum / divisor).toFixed(2));
  }, [threeMonthsData, activeWithData.length]);

  const firstPoint = threeMonthsData[0];
  const prevPoint = threeMonthsData[1];
  const latestPoint = threeMonthsData[2];

  const overallChange =
    firstPoint.totalSpent > 0 || latestPoint.totalSpent > 0
      ? Number((latestPoint.totalSpent - firstPoint.totalSpent).toFixed(2))
      : 0;
  const overallChangePct =
    firstPoint.totalSpent > 0
      ? Number(((overallChange / firstPoint.totalSpent) * 100).toFixed(1))
      : latestPoint.totalSpent > 0
      ? 100
      : 0;

  const hasAnyExpenses = threeMonthsData.some((m) => m.totalSpent > 0);

  const renderTooltip = ({ active, payload }: any) => {
    if (!active || !payload || !payload.length) return null;
    const pt: ThreeMonthPoint | undefined = payload[0]?.payload;
    if (!pt) return null;

    return (
      <div
        dir={isAr ? 'rtl' : 'ltr'}
        className="bg-neutral-900/95 text-white p-3.5 rounded-2xl shadow-xl border border-neutral-700/80 backdrop-blur-md text-xs min-w-[215px] space-y-2 pointer-events-none"
      >
        <div className="border-b border-neutral-700/80 pb-1.5">
          <div className="font-extrabold text-white flex items-center justify-between gap-2">
            <span>{pt.shortLabel}</span>
            {pt.isCurrent && (
              <span className="px-1.5 py-0.5 rounded bg-teal-500/25 text-teal-300 text-[10px] font-bold">
                {isAr ? 'الحالي' : 'Actuel'}
              </span>
            )}
          </div>
          {pt.cycleRange && (
            <p className="text-[10px] text-neutral-400 font-mono mt-0.5">{pt.cycleRange}</p>
          )}
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between gap-3">
            <span className="text-neutral-300">{isAr ? 'المصاريف الإجمالية:' : 'Dépenses totales :'}</span>
            <span className="font-mono font-black text-amber-400 tabular-nums">
              {formatMAD(pt.totalSpent, lang)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-neutral-400">{isAr ? 'من الأظرفة:' : 'Enveloppes :'}</span>
            <span className="font-mono font-bold text-teal-300 tabular-nums">
              {formatMAD(pt.fromEnvelopesSpent, lang)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-neutral-400">{isAr ? 'مباشر خارج الأظرفة:' : 'Direct :'}</span>
            <span className="font-mono font-bold text-sky-300 tabular-nums">
              {formatMAD(pt.directSpent, lang)}
            </span>
          </div>
          {pt.salary > 0 && (
            <div className="flex items-center justify-between gap-3 pt-1 border-t border-neutral-800">
              <span className="text-neutral-300">{isAr ? 'المداخيل / الميزانية:' : 'Ressources :'}</span>
              <span className="font-mono font-bold text-emerald-400 tabular-nums">
                {formatMAD(pt.salary, lang)} ({pt.spentPct}%)
              </span>
            </div>
          )}
          {pt.deltaFromPrev !== null && (
            <div className="flex items-center justify-between gap-3 pt-1 border-t border-neutral-800">
              <span className="text-neutral-400">{isAr ? 'مقارنة بالشهر السابق:' : 'Vs mois précédent :'}</span>
              <span
                className={`font-mono font-bold tabular-nums ${
                  pt.deltaFromPrev > 0
                    ? 'text-rose-400'
                    : pt.deltaFromPrev < 0
                    ? 'text-emerald-400'
                    : 'text-neutral-300'
                }`}
              >
                {pt.deltaFromPrev > 0 ? '+' : ''}
                {formatMAD(pt.deltaFromPrev, lang)} ({pt.deltaPctFromPrev !== null && pt.deltaPctFromPrev > 0 ? '+' : ''}
                {pt.deltaPctFromPrev ?? 0}%)
              </span>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div
      className={`bg-white dark:bg-[#111827] rounded-3xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-sm space-y-5 ${className}`}
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800/80">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-2xl bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-400 flex items-center justify-center shrink-0 border border-sky-200/70 dark:border-sky-800/60">
            <TrendingUp className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
                {isAr
                  ? 'تطور المصاريف الإجمالية للأشهر الثلاثة الأخيرة (Recharts)'
                  : 'Évolution des dépenses totales sur les 3 derniers mois (Recharts)'}
              </h3>
              <span className="px-2 py-0.5 rounded-lg bg-sky-100/80 dark:bg-sky-900/50 text-sky-800 dark:text-sky-300 text-[10px] font-bold border border-sky-200 dark:border-sky-800">
                {isAr ? 'مقارنة 3 أشهر مالية' : 'Comparatif 3 mois'}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {isAr
                ? `مقارنة تطور إجمالي المصاريف عبر الفترات المالية: ${firstPoint.shortLabel} → ${prevPoint.shortLabel} → ${latestPoint.shortLabel}`
                : `Comparaison mensuelle de l’évolution des dépenses : ${firstPoint.shortLabel} → ${prevPoint.shortLabel} → ${latestPoint.shortLabel}`}
            </p>
          </div>
        </div>

        {/* Chart Mode Switcher */}
        <div className="flex items-center p-0.5 bg-slate-100 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold self-start sm:self-center shrink-0">
          <button
            type="button"
            onClick={() => {
              playTapSound();
              setChartMode('composed');
            }}
            className={`px-2.5 py-1.5 rounded-lg flex items-center gap-1.5 transition-all cursor-pointer ${
              chartMode === 'composed'
                ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>{isAr ? 'أعمدة + خط' : 'Barres + Ligne'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              playTapSound();
              setChartMode('area');
            }}
            className={`px-2.5 py-1.5 rounded-lg flex items-center gap-1.5 transition-all cursor-pointer ${
              chartMode === 'area'
                ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            <span>{isAr ? 'منحنى التطور' : 'Courbe'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              playTapSound();
              setChartMode('compare');
            }}
            className={`px-2.5 py-1.5 rounded-lg flex items-center gap-1.5 transition-all cursor-pointer ${
              chartMode === 'compare'
                ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            <CalendarRange className="w-3.5 h-3.5" />
            <span>{isAr ? 'مقابل الأجرة' : 'Vs Salaire'}</span>
          </button>
        </div>
      </div>

      {/* Top 3-Month KPI Summary Bar */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800">
          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block">
            {isAr ? 'متوسط الصرف (3 أشهر)' : 'Moyenne 3 mois'}
          </span>
          <span className="text-base font-black font-mono tabular-nums text-slate-900 dark:text-white">
            {formatMAD(averageSpent, lang)}
          </span>
        </div>

        <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800">
          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block">
            {isAr ? 'مصروف الشهر الحالي' : 'Mois actuel'}
          </span>
          <span className="text-base font-black font-mono tabular-nums text-teal-700 dark:text-emerald-400">
            {formatMAD(latestPoint.totalSpent, lang)}
          </span>
        </div>

        <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800">
          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block">
            {isAr ? 'التغير عن الشهر السابق' : 'Variation M vs M-1'}
          </span>
          <span
            className={`text-sm sm:text-base font-black font-mono tabular-nums inline-flex items-center gap-1 ${
              (latestPoint.deltaFromPrev ?? 0) > 0
                ? 'text-rose-600 dark:text-rose-400'
                : (latestPoint.deltaFromPrev ?? 0) < 0
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-slate-700 dark:text-slate-300'
            }`}
          >
            {(latestPoint.deltaFromPrev ?? 0) > 0 ? (
              <TrendingUp className="w-3.5 h-3.5 shrink-0" />
            ) : (latestPoint.deltaFromPrev ?? 0) < 0 ? (
              <TrendingDown className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <Minus className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>
              {latestPoint.deltaPctFromPrev !== null
                ? `${latestPoint.deltaPctFromPrev > 0 ? '+' : ''}${latestPoint.deltaPctFromPrev}%`
                : '—'}
            </span>
          </span>
        </div>

        <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800">
          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block">
            {isAr ? 'الاتجاه خلال 3 أشهر' : 'Tendance sur 3 mois'}
          </span>
          <span
            className={`text-sm sm:text-base font-black font-mono tabular-nums inline-flex items-center gap-1 ${
              overallChange > 0
                ? 'text-rose-600 dark:text-rose-400'
                : overallChange < 0
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-slate-700 dark:text-slate-300'
            }`}
          >
            {overallChange > 0 ? (
              <TrendingUp className="w-3.5 h-3.5 shrink-0" />
            ) : overallChange < 0 ? (
              <TrendingDown className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <Minus className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>
              {overallChange > 0 ? '+' : ''}
              {overallChangePct}%
            </span>
          </span>
        </div>
      </div>

      {/* Recharts Canvas */}
      {!hasAnyExpenses && activeWithData.length === 0 ? (
        <div className="p-10 rounded-2xl bg-slate-50 dark:bg-slate-900/40 border border-dashed border-slate-200 dark:border-slate-800 text-center space-y-2">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 flex items-center justify-center">
            <Wallet className="w-6 h-6" />
          </div>
          <h4 className="font-bold text-sm text-slate-900 dark:text-white">
            {isAr
              ? 'لا توجد بيانات مصاريف مسجلة للأشهر الثلاثة الأخيرة'
              : 'Aucune dépense enregistrée sur les 3 derniers mois'}
          </h4>
        </div>
      ) : (
        <div className="w-full h-[290px] sm:h-[320px] pt-2" dir="ltr">
          <ResponsiveContainer width="100%" height="100%" minWidth={100} minHeight={260}>
            {chartMode === 'composed' ? (
              <ComposedChart
                data={threeMonthsData}
                margin={{ top: 18, right: 20, left: 8, bottom: 8 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="#64748b"
                  strokeOpacity={0.18}
                />
                <XAxis
                  dataKey="shortLabel"
                  tick={{ fill: '#64748b', fontSize: 11, fontWeight: 700 }}
                  axisLine={{ stroke: '#cbd5e1', strokeOpacity: 0.4 }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: '#64748b', fontSize: 10 }}
                  tickFormatter={(v) => `${Math.round(Number(v) || 0)} DH`}
                  axisLine={false}
                  tickLine={false}
                  width={72}
                />
                <RechartsTooltip content={renderTooltip} />
                {averageSpent > 0 && (
                  <ReferenceLine
                    y={averageSpent}
                    stroke="#f59e0b"
                    strokeDasharray="5 5"
                    strokeWidth={1.5}
                    label={{
                      value: isAr ? `المتوسط: ${Math.round(averageSpent)}` : `Moy: ${Math.round(averageSpent)}`,
                      position: 'insideTopRight',
                      fill: '#d97706',
                      fontSize: 10,
                      fontWeight: 700,
                    }}
                  />
                )}
                <Bar
                  dataKey="totalSpent"
                  name={isAr ? 'إجمالي المصاريف' : 'Dépenses totales'}
                  barSize={52}
                  radius={[12, 12, 0, 0]}
                  className="cursor-pointer"
                  onClick={(entry: any) => {
                    const pt = entry?.payload || entry;
                    if (pt?.year && pt?.month && onNavigateToMonth) {
                      playTapSound();
                      onNavigateToMonth(pt.year, pt.month);
                    }
                  }}
                >
                  {threeMonthsData.map((entry) => (
                    <Cell key={`m3-bar-${entry.monthId}`} fill={entry.barColor} fillOpacity={0.88} />
                  ))}
                </Bar>
                <Line
                  type="monotone"
                  dataKey="totalSpent"
                  name={isAr ? 'منحنى التطور' : 'Tendance'}
                  stroke="#f59e0b"
                  strokeWidth={3}
                  dot={{ r: 5.5, fill: '#f59e0b', stroke: '#ffffff', strokeWidth: 2 }}
                  activeDot={{ r: 7.5, fill: '#0d9488', stroke: '#ffffff', strokeWidth: 2 }}
                />
              </ComposedChart>
            ) : chartMode === 'area' ? (
              <AreaChart
                data={threeMonthsData}
                margin={{ top: 18, right: 20, left: 8, bottom: 8 }}
              >
                <defs>
                  <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0d9488" stopOpacity={0.45} />
                    <stop offset="95%" stopColor="#0d9488" stopOpacity={0.03} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="#64748b"
                  strokeOpacity={0.18}
                />
                <XAxis
                  dataKey="shortLabel"
                  tick={{ fill: '#64748b', fontSize: 11, fontWeight: 700 }}
                  axisLine={{ stroke: '#cbd5e1', strokeOpacity: 0.4 }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: '#64748b', fontSize: 10 }}
                  tickFormatter={(v) => `${Math.round(Number(v) || 0)} DH`}
                  axisLine={false}
                  tickLine={false}
                  width={72}
                />
                <RechartsTooltip content={renderTooltip} />
                {averageSpent > 0 && (
                  <ReferenceLine
                    y={averageSpent}
                    stroke="#f59e0b"
                    strokeDasharray="5 5"
                    strokeWidth={1.5}
                  />
                )}
                <Area
                  type="monotone"
                  dataKey="totalSpent"
                  name={isAr ? 'إجمالي المصاريف' : 'Dépenses totales'}
                  stroke="#0d9488"
                  strokeWidth={3}
                  fill={`url(#${gradId})`}
                  dot={{ r: 5.5, fill: '#0d9488', stroke: '#ffffff', strokeWidth: 2 }}
                  activeDot={{ r: 7.5, fill: '#f59e0b', stroke: '#ffffff', strokeWidth: 2 }}
                />
              </AreaChart>
            ) : (
              <RechartsBarChart
                data={threeMonthsData}
                margin={{ top: 18, right: 20, left: 8, bottom: 8 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="#64748b"
                  strokeOpacity={0.18}
                />
                <XAxis
                  dataKey="shortLabel"
                  tick={{ fill: '#64748b', fontSize: 11, fontWeight: 700 }}
                  axisLine={{ stroke: '#cbd5e1', strokeOpacity: 0.4 }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: '#64748b', fontSize: 10 }}
                  tickFormatter={(v) => `${Math.round(Number(v) || 0)} DH`}
                  axisLine={false}
                  tickLine={false}
                  width={72}
                />
                <RechartsTooltip content={renderTooltip} />
                <Bar
                  dataKey="salary"
                  name={isAr ? 'الأجرة / الميزانية' : 'Salaire'}
                  fill="#10b981"
                  fillOpacity={0.75}
                  barSize={32}
                  radius={[10, 10, 0, 0]}
                />
                <Bar
                  dataKey="totalSpent"
                  name={isAr ? 'المصاريف الإجمالية' : 'Dépenses totales'}
                  fill="#f59e0b"
                  barSize={32}
                  radius={[10, 10, 0, 0]}
                />
              </RechartsBarChart>
            )}
          </ResponsiveContainer>
        </div>
      )}

      {/* 3 Financial Month Comparison Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
        {threeMonthsData.map((pt, idx) => {
          const isUp = (pt.deltaFromPrev ?? 0) > 0;
          const isDown = (pt.deltaFromPrev ?? 0) < 0;
          return (
            <button
              key={pt.monthId}
              type="button"
              onClick={() => {
                playTapSound();
                onNavigateToMonth?.(pt.year, pt.month);
              }}
              className={`text-start p-3.5 rounded-2xl border transition-all cursor-pointer group ${
                pt.isCurrent
                  ? 'bg-teal-50/70 dark:bg-teal-950/30 border-teal-200 dark:border-teal-800 hover:border-teal-500'
                  : 'bg-slate-50/80 dark:bg-slate-900/50 border-slate-200/80 dark:border-slate-800 hover:border-sky-400'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                  {pt.shortLabel}
                </span>
                <div className="flex items-center gap-1 shrink-0">
                  <span
                    className={`px-2 py-0.5 rounded-lg text-[10px] font-bold ${
                      pt.isCurrent
                        ? 'bg-teal-600 text-white'
                        : 'bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {idx === 0
                      ? isAr ? 'قبل شهرين' : 'M-2'
                      : idx === 1
                      ? isAr ? 'الشهر السابق' : 'M-1'
                      : isAr ? 'الشهر الحالي' : 'Actuel'}
                  </span>
                  {onNavigateToMonth && (
                    <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-teal-600 transition-colors" />
                  )}
                </div>
              </div>

              {pt.cycleRange && (
                <p className="text-[10px] text-slate-500 dark:text-slate-400 font-mono mt-0.5 truncate">
                  {pt.cycleRange}
                </p>
              )}

              <div className="mt-2.5 flex items-baseline justify-between gap-2">
                <strong className="text-base sm:text-lg font-black font-mono tabular-nums text-slate-900 dark:text-white">
                  {formatMAD(pt.totalSpent, lang)}
                </strong>
                {pt.deltaFromPrev !== null && (
                  <span
                    className={`text-[11px] font-mono font-bold tabular-nums inline-flex items-center gap-0.5 ${
                      isUp
                        ? 'text-rose-600 dark:text-rose-400'
                        : isDown
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {isUp ? '+' : ''}
                    {pt.deltaPctFromPrev ?? 0}%
                  </span>
                )}
              </div>

              <div className="mt-1.5 flex items-center justify-between text-[10.5px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                <span>
                  {pt.hasData
                    ? isAr
                      ? `${pt.txCount} عملية`
                      : `${pt.txCount} op.`
                    : isAr
                    ? 'غير مسجل بعد'
                    : 'Non créé'}
                </span>
                {pt.salary > 0 && (
                  <span>
                    {pt.spentPct}% {isAr ? 'من المداخيل' : 'des ressources'}
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
