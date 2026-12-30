import React, { useState } from 'react';
import {
  X,
  Printer,
  FileText,
  PieChart,
  BarChart3,
  TrendingDown,
  ShieldCheck,
  Zap,
  Pin,
  CheckCircle2,
  Presentation,
  FileDown,
  CalendarClock,
  Loader2,
} from 'lucide-react';
import {
  MonthBudget,
  CategoryMeta,
  PostponedItem,
  FinancialGoal,
  AutoPdfReportSettings,
  AutoPdfReportScope,
  OPEN_EXPENSE_NATURE_ORDER,
  PaymentAccountSource,
} from '../types/budget';
import { PersonalLoan, STORAGE_KEYS_NEW, loadStored } from '../types/newFeatures';
import { AutoPdfSchedulePanel } from './AutoPdfSchedulePanel';
import {
  formatMAD,
  formatDateLatin,
  getMonthLabel,
  calculateTotalAllocated,
  calculateTotalSpent,
  calculateFixedAllocated,
  getFinancialCycleRange,
  calculateItemSpent,
  calculateCategoryAllocated,
  calculateCategorySpent,
  calculateOpenClassificationTotals,
  PAYMENT_ACCOUNT_ORDER,
  PAYMENT_ACCOUNT_META,
} from '../utils/budgetUtils';
import { Language, TRANSLATIONS } from '../i18n/translations';

interface MonthlyPdfModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentBudget: MonthBudget;
  categoriesMeta: CategoryMeta[];
  postponedItems: PostponedItem[];
  goals?: FinancialGoal[];
  autoPdfSettings?: AutoPdfReportSettings;
  onChangeAutoPdfSettings?: (next: AutoPdfReportSettings) => void;
  onExportComprehensivePdf?: (scope?: AutoPdfReportScope) => Promise<void> | void;
  onOpenPptModal?: () => void;
  lang: Language;
}

interface CategoryPdfStat {
  id: string;
  title: string;
  subtitle: string;
  hex: string;
  bgHex: string;
  borderHex: string;
  allocated: number;
  spent: number;
  remaining: number;
  percentOfTotalSpent: number;
  consumptionRate: number;
  itemsCount: number;
}

export const MonthlyPdfModal: React.FC<MonthlyPdfModalProps> = ({
  isOpen,
  onClose,
  currentBudget,
  categoriesMeta,
  postponedItems,
  goals = [],
  autoPdfSettings,
  onChangeAutoPdfSettings,
  onExportComprehensivePdf,
  onOpenPptModal,
  lang,
}) => {
  const t = TRANSLATIONS[lang];
  const [showCharts, setShowCharts] = useState(true);
  const [showAutoSchedule, setShowAutoSchedule] = useState(false);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);

  if (!isOpen) return null;

  const { year, month, salary, items, expenses, paydayStartDay = 1 } = currentBudget;
  const totalAllocated = calculateTotalAllocated(items);
  const totalSpent = calculateTotalSpent(expenses);
  const remainingCash = salary - totalSpent;
  const isZeroBased = Math.abs(salary - totalAllocated) < 0.05;

  const fixedAllocated = calculateFixedAllocated(items);
  const cycleRange = getFinancialCycleRange(
    year,
    month,
    paydayStartDay,
    lang,
    currentBudget.paydayCycleDirection || 'starts_on_payday'
  );
  const activeLoans = loadStored<PersonalLoan[]>(STORAGE_KEYS_NEW.loans, []).filter(
    (l) => !l.settled
  );
  const runwayReserve = loadStored<number>(STORAGE_KEYS_NEW.runwayReserve, 0);

  // Palette definitions for distinct visual categories
  const categoryPalette: Record<string, { hex: string; bgHex: string; borderHex: string }> = {
    essentials: { hex: '#059669', bgHex: '#ecfdf5', borderHex: '#a7f3d0' }, // emerald
    occasions_luxuries: { hex: '#d97706', bgHex: '#fffbeb', borderHex: '#fde68a' }, // amber
    debts_savings: { hex: '#4f46e5', bgHex: '#eef2ff', borderHex: '#c7d2fe' }, // indigo
    custom_1: { hex: '#0284c7', bgHex: '#f0f9ff', borderHex: '#bae6fd' }, // sky
    custom_2: { hex: '#9333ea', bgHex: '#faf5ff', borderHex: '#e9d5ff' }, // purple
    custom_3: { hex: '#e11d48', bgHex: '#fff1f2', borderHex: '#fecdd3' }, // rose
    default: { hex: '#0d9488', bgHex: '#f0fdfa', borderHex: '#99f6e4' }, // teal
  };

  // 1. Open Classification Totals (3-Axis: accounts, optional envelope, open nature)
  const openTotals = calculateOpenClassificationTotals(currentBudget, categoriesMeta, lang);

  const openNaturePalette: Record<string, string> = {
    food: '#0d9488',
    essentials: '#059669',
    occasions_luxuries: '#f59e0b',
    debts_savings: '#4f46e5',
    divers: '#0284c7',
  };
  const customColors = ['#9333ea', '#e11d48', '#0ea5e9'];
  let customColorIdx = 0;

  const openOrderedEntries = [
    ...OPEN_EXPENSE_NATURE_ORDER.map((k) => ({ key: k, ...openTotals.byNature[k] })),
    ...Object.entries(openTotals.byNature)
      .filter(([k]) => !(OPEN_EXPENSE_NATURE_ORDER as readonly string[]).includes(k))
      .map(([k, v]) => ({ key: k, ...v })),
  ].filter((e) => e && e.amount > 0);

  // Payment Account Breakdown
  const spentByAccount: Record<PaymentAccountSource, number> = {
    especes: 0,
    cih: 0,
    attijari: 0,
  };
  expenses.forEach((e) => {
    const src: PaymentAccountSource =
      e.paymentSource === 'cih' || e.paymentSource === 'attijari' || e.paymentSource === 'especes'
        ? e.paymentSource
        : 'especes';
    spentByAccount[src] += e.amount || 0;
  });

  // Category Stats for Envelope Utilization Cards
  const categoryStats: CategoryPdfStat[] = categoriesMeta.map((cat, idx) => {
    const allocated = calculateCategoryAllocated(items, cat.id);
    const spent = calculateCategorySpent(items, expenses, cat.id);
    const remaining = allocated - spent;
    const percentOfTotalSpent = totalSpent > 0 ? (spent / totalSpent) * 100 : 0;
    const consumptionRate = allocated > 0 ? (spent / allocated) * 100 : 0;
    const catItems = items.filter((i) => i.category === cat.id);

    const paletteKey = categoryPalette[cat.id]
      ? cat.id
      : `custom_${(idx % 3) + 1}`;
    const palette = categoryPalette[paletteKey] || categoryPalette.default;

    const title = lang === 'ar' ? cat.titleAr || cat.title : cat.titleFr || cat.title;
    const subtitle = lang === 'ar' ? cat.subtitle : cat.descriptionFr || cat.subtitle;

    return {
      id: cat.id,
      title,
      subtitle,
      hex: palette.hex,
      bgHex: palette.bgHex,
      borderHex: palette.borderHex,
      allocated,
      spent,
      remaining,
      percentOfTotalSpent,
      consumptionRate,
      itemsCount: catItems.length,
    };
  });

  // 2. Compute Open Classification Donut Chart Parameters (sums to 100% of totalSpent!)
  const donutRadius = 52;
  const donutCircumference = 2 * Math.PI * donutRadius;
  let accumulatedDonutOffset = 0;

  const donutSlices = openOrderedEntries.map((entry) => {
    const sliceLength = totalSpent > 0 ? (entry.amount / totalSpent) * donutCircumference : 0;
    const offset = accumulatedDonutOffset;
    accumulatedDonutOffset += sliceLength;
    const hex =
      openNaturePalette[entry.key] ||
      customColors[customColorIdx++ % customColors.length];
    return {
      id: entry.key,
      title: `${entry.emoji || ''} ${entry.label}`.trim(),
      spent: entry.amount,
      count: entry.count,
      hex,
      percentOfTotalSpent: totalSpent > 0 ? (entry.amount / totalSpent) * 100 : 0,
      sliceLength,
      offset,
      dashArray: `${sliceLength.toFixed(2)} ${(donutCircumference - sliceLength).toFixed(2)}`,
      dashOffset: (-offset).toFixed(2),
    };
  });

  // 3. Top 5 Spending Sources (Items + Direct Unlinked bucket if present)
  const itemEntries = items
    .map((item) => {
      const spent = calculateItemSpent(item.id, expenses);
      const cat = categoriesMeta.find((c) => c.id === item.category);
      const catPalette = categoryPalette[item.category] || categoryPalette.default;
      return {
        id: item.id,
        name: item.name,
        categoryTitle: cat ? (lang === 'ar' ? cat.titleAr || cat.title : cat.titleFr || cat.title) : item.category,
        categoryHex: catPalette.hex,
        expenseType: item.expenseType || 'variable',
        allocated: item.allocatedAmount,
        spent,
        percentOfTotal: totalSpent > 0 ? (spent / totalSpent) * 100 : 0,
      };
    });

  if (openTotals.directUnlinkedSpent > 0) {
    itemEntries.push({
      id: '__direct_unlinked__',
      name: lang === 'ar' ? 'مصاريف مباشرة بدون ظرف' : 'Dépenses directes sans enveloppe',
      categoryTitle: lang === 'ar' ? 'سحب مباشر من الحسابات' : 'Direct comptes',
      categoryHex: '#0284c7',
      expenseType: 'variable',
      allocated: 0,
      spent: openTotals.directUnlinkedSpent,
      percentOfTotal: totalSpent > 0 ? (openTotals.directUnlinkedSpent / totalSpent) * 100 : 0,
    });
  }

  const topExpenseItems = itemEntries
    .filter((item) => item.spent > 0)
    .sort((a, b) => b.spent - a.spent)
    .slice(0, 5);

  const maxTopSpent = topExpenseItems[0]?.spent || 1;

  // 4. Fixed vs Variable Breakdown
  const fixedItemIds = new Set(items.filter((i) => i.expenseType === 'fixed').map((i) => i.id));
  const fixedSpent = expenses
    .filter((e) => fixedItemIds.has(e.itemId))
    .reduce((s, e) => s + (e.amount || 0), 0);
  const variableSpent = Math.max(0, totalSpent - fixedSpent);
  const fixedPercent = totalSpent > 0 ? (fixedSpent / totalSpent) * 100 : 0;
  const variablePercent = totalSpent > 0 ? (variableSpent / totalSpent) * 100 : 0;

  // 5. Salary Retention & Savings Rate
  const savingsRate = salary > 0 ? Math.max(0, (remainingCash / salary) * 100) : 0;
  const spentRatio = salary > 0 ? (totalSpent / salary) * 100 : 0;

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPdfNow = async () => {
    if (!onExportComprehensivePdf || isDownloadingPdf) return;
    setIsDownloadingPdf(true);
    try {
      await onExportComprehensivePdf(autoPdfSettings?.scope || 'current_month');
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/60 backdrop-blur-xs">
      <div className="bg-white text-neutral-900 rounded-2xl w-full max-w-5xl max-h-[92vh] shadow-2xl flex flex-col overflow-hidden">
        {/* Header - No print */}
        <div className="p-3.5 sm:p-4 border-b border-neutral-200 flex flex-wrap items-center justify-between gap-2 no-print bg-neutral-50">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-sm sm:text-base text-neutral-900 truncate">
                {t.pdfMonthlyReport} — {getMonthLabel(year, month, lang)}
              </h3>
              <p className="text-[11px] text-neutral-500 truncate">
                {lang === 'ar'
                  ? 'تقرير مالي شامل جاهز للتنزيل المباشر .PDF أو التصدير التلقائي الدوري'
                  : 'Rapport complet prêt en téléchargement .PDF ou export périodique auto'}
              </p>
            </div>
          </div>

          <div className="flex items-center flex-wrap gap-1.5 sm:gap-2">
            {autoPdfSettings && onChangeAutoPdfSettings && (
              <button
                type="button"
                onClick={() => setShowAutoSchedule((v) => !v)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border flex items-center gap-1.5 transition-colors cursor-pointer ${
                  showAutoSchedule || autoPdfSettings.enabled
                    ? 'bg-rose-50 border-rose-300 text-rose-800'
                    : 'bg-white border-neutral-200 text-neutral-700 hover:bg-neutral-100'
                }`}
              >
                <CalendarClock className="w-3.5 h-3.5" />
                <span>
                  {lang === 'ar'
                    ? autoPdfSettings.enabled
                      ? 'الجدولة التلقائية (مفعّلة)'
                      : 'جدولة PDF تلقائية'
                    : autoPdfSettings.enabled
                    ? 'Auto PDF (Actif)'
                    : 'Planifier PDF'}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowCharts(!showCharts)}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1.5 transition-colors cursor-pointer ${
                showCharts
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-neutral-100 border-neutral-200 text-neutral-600'
              }`}
            >
              <PieChart className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{lang === 'ar' ? 'الرسوم البيانية' : 'Graphiques'}</span>
            </button>

            {onOpenPptModal && (
              <button
                type="button"
                onClick={onOpenPptModal}
                className="px-2.5 py-1.5 rounded-lg text-xs font-bold border bg-orange-50 border-orange-200 text-orange-800 hover:bg-orange-100 flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Presentation className="w-3.5 h-3.5" />
                <span>{lang === 'ar' ? 'PowerPoint' : 'PPT'}</span>
              </button>
            )}

            {onExportComprehensivePdf && (
              <button
                type="button"
                disabled={isDownloadingPdf}
                onClick={handleDownloadPdfNow}
                className="px-3.5 py-2 bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white font-bold rounded-lg text-xs flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
              >
                {isDownloadingPdf ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <FileDown className="w-4 h-4" />
                )}
                <span>
                  {isDownloadingPdf
                    ? lang === 'ar'
                      ? 'جاري الإنشاء...'
                      : 'Génération...'
                    : lang === 'ar'
                    ? 'تحميل PDF شامل'
                    : 'Télécharger PDF'}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={handlePrint}
              className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg text-xs flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span className="hidden sm:inline">{lang === 'ar' ? 'طباعة' : 'Imprimer'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-neutral-400 hover:text-neutral-700 rounded-lg hover:bg-neutral-200 transition-colors cursor-pointer"
              aria-label={lang === 'ar' ? 'إغلاق' : 'Fermer'}
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Inline Collapsible Auto-PDF Scheduler Drawer (No print) */}
        {showAutoSchedule && autoPdfSettings && onChangeAutoPdfSettings && onExportComprehensivePdf && (
          <div className="p-4 border-b border-neutral-200 bg-slate-50/90 max-h-[52vh] overflow-y-auto no-print">
            <AutoPdfSchedulePanel
              settings={autoPdfSettings}
              onChangeSettings={onChangeAutoPdfSettings}
              onExportNow={onExportComprehensivePdf}
              lang={lang}
              compact
            />
          </div>
        )}

        {/* Printable Document Body */}
        <div className="p-6 sm:p-8 overflow-y-auto space-y-6 text-xs bg-white text-neutral-900 font-sans print:p-0">
          {/* Document Header */}
          <div className="border-b-2 border-neutral-800 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="w-8 h-8 bg-emerald-700 text-white rounded-lg font-bold text-sm flex items-center justify-center shadow-xs">
                  م
                </span>
                <div>
                  <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-neutral-900">
                    {lang === 'ar' ? 'تقرير الميزانية الشهرية وتتبع الأظرفة' : 'Rapport Budgétaire Mensuel & Enveloppes'}
                  </h1>
                  <p className="text-neutral-500 font-mono text-[11px] mt-0.5">
                    {lang === 'ar' ? 'الفترة المالية:' : 'Période financière :'} {cycleRange} · {getMonthLabel(year, month, lang)}
                  </p>
                </div>
              </div>
            </div>

            <div className="text-left sm:text-right border border-neutral-200 p-3 rounded-xl bg-neutral-50/80">
              <div className="text-[11px] text-neutral-500 font-medium">{t.totalSalary}</div>
              <div className="text-lg font-bold font-mono tabular-nums text-neutral-900">
                {formatMAD(salary, lang)}
              </div>
              <div className="text-[10px] text-emerald-700 font-bold mt-0.5 flex items-center gap-1 sm:justify-end">
                {isZeroBased ? (
                  <>
                    <CheckCircle2 className="w-3 h-3 text-emerald-600 inline" />
                    <span>{t.balanced100}</span>
                  </>
                ) : (
                  <span>{t.deficitNotice}</span>
                )}
              </div>
            </div>
          </div>

          {/* Key Summary KPI Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 border border-neutral-200 rounded-xl bg-neutral-50/60">
              <div className="flex items-center justify-between text-neutral-500 text-[11px] mb-1">
                <span>{t.allocatedToEnvelopes}</span>
                <span className="text-[10px] font-mono">100%</span>
              </div>
              <div className="font-bold font-mono text-sm tabular-nums text-neutral-900">
                {formatMAD(totalAllocated, lang)}
              </div>
              <div className="text-[10px] text-neutral-500 mt-1">
                {lang === 'ar' ? 'المجموع المبرمج في الأظرفة' : 'Total budgétisé'}
              </div>
            </div>

            <div className="p-3 border border-neutral-200 rounded-xl bg-amber-50/40">
              <div className="flex items-center justify-between text-neutral-500 text-[11px] mb-1">
                <span>{t.actualSpent}</span>
                <span className="text-[10px] font-mono text-amber-700 font-bold">
                  {spentRatio.toFixed(1)}%
                </span>
              </div>
              <div className="font-bold font-mono text-sm tabular-nums text-amber-800">
                {formatMAD(totalSpent, lang)}
              </div>
              <div className="text-[10px] text-amber-700 mt-1">
                {lang === 'ar' ? 'مجموع ما خرج من الصالير' : 'Dépenses réelles'}
              </div>
            </div>

            <div className="p-3 border border-neutral-200 rounded-xl bg-emerald-50/40">
              <div className="flex items-center justify-between text-neutral-500 text-[11px] mb-1">
                <span>{t.remainingCash}</span>
                <span className="text-[10px] font-mono text-emerald-700 font-bold">
                  {savingsRate.toFixed(1)}%
                </span>
              </div>
              <div className="font-bold font-mono text-sm tabular-nums text-emerald-800">
                {formatMAD(remainingCash, lang)}
              </div>
              <div className="text-[10px] text-emerald-700 mt-1">
                {remainingCash >= 0
                  ? lang === 'ar' ? 'فائض متاح / شياطة الاحتياط' : 'Solde disponible'
                  : lang === 'ar' ? 'عجز يتطلب موازنة' : 'Déficit'}
              </div>
            </div>

            <div className="p-3 border border-neutral-200 rounded-xl bg-indigo-50/40">
              <div className="flex items-center justify-between text-neutral-500 text-[11px] mb-1">
                <span>{lang === 'ar' ? 'الالتزامات الثابتة' : 'Charges fixes'}</span>
                <Pin className="w-3 h-3 text-indigo-500" />
              </div>
              <div className="font-bold font-mono text-sm tabular-nums text-indigo-800">
                {formatMAD(fixedAllocated, lang)}
              </div>
              <div className="text-[10px] text-indigo-700 mt-1">
                {lang === 'ar' ? 'كراء وفواتير والتزامات دورية' : 'Loyer, abonnements & traites'}
              </div>
            </div>
          </div>

          {/* ============================================================== */}
          {/* NEW: GRAPHICAL SUMMARY & CHARTS SECTION                        */}
          {/* ============================================================== */}
          {showCharts && (
            <div className="space-y-4 pt-1">
              <div className="border-b border-neutral-200 pb-2 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 rounded-md bg-neutral-900 text-white flex items-center justify-center">
                    <PieChart className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <h2 className="font-bold text-sm text-neutral-900">
                      {lang === 'ar'
                        ? 'ملخص بياني لتوزيع المصاريف (أين تذهب الأموال)'
                        : 'Synthèse Graphique des Dépenses (Où va votre argent)'}
                    </h2>
                    <p className="text-[10px] text-neutral-500">
                      {lang === 'ar'
                        ? 'تحليل مرئي لحصص الأظرفة الرئيسية، كفاءة الاستهلاك، وتصنيف المصاريف الثابتة والمتغيرة'
                        : 'Visualisation claire des quotes-parts par enveloppe et analyse du comportement de dépenses'}
                    </p>
                  </div>
                </div>
                <div className="hidden sm:flex items-center gap-1.5 text-[11px] font-mono text-neutral-500 bg-neutral-100 px-2 py-0.5 rounded">
                  <BarChart3 className="w-3 h-3" />
                  <span>{lang === 'ar' ? 'تحليل رقمي دقيق' : 'Audit chiffré'}</span>
                </div>
              </div>

              {/* Graphical Grid: Open Classification Donut Chart + Envelope Category Cards */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
                {/* Donut Chart & Stacked Proportional Bar (Cols: 5) */}
                <div className="lg:col-span-5 p-4 border border-neutral-200 rounded-xl bg-neutral-50/70 flex flex-col justify-between space-y-3">
                  <div className="text-center sm:text-right">
                    <h3 className="font-bold text-xs text-neutral-800 flex items-center gap-1.5">
                      <PieChart className="w-3.5 h-3.5 text-neutral-600" />
                      <span>{lang === 'ar' ? 'التوزيع المفتوح الفعلي للمصاريف (100%)' : 'Répartition Ouverte Réelle (100%)'}</span>
                    </h3>
                    <p className="text-[10px] text-neutral-500">
                      {lang === 'ar'
                        ? 'تصنيف شامل لجميع المصاريف (من الأظرفة أو مباشرة) حسب التوجه'
                        : 'Inclut les dépenses sur enveloppes et les dépenses directes'}
                    </p>
                  </div>

                  {/* SVG Donut Chart */}
                  <div className="relative flex items-center justify-center my-2">
                    <svg
                      width="150"
                      height="150"
                      viewBox="0 0 160 160"
                      className="transform -rotate-90"
                      style={{ WebkitPrintColorAdjust: 'exact', printColorAdjust: 'exact' }}
                    >
                      {/* Background circle track */}
                      <circle
                        cx="80"
                        cy="80"
                        r={donutRadius}
                        fill="none"
                        stroke="#e5e7eb"
                        strokeWidth="20"
                      />

                      {/* Active open nature slices */}
                      {totalSpent > 0 ? (
                        donutSlices.map((slice) => (
                          <circle
                            key={slice.id}
                            cx="80"
                            cy="80"
                            r={donutRadius}
                            fill="none"
                            stroke={slice.hex}
                            strokeWidth="20"
                            strokeDasharray={slice.dashArray}
                            strokeDashoffset={slice.dashOffset}
                            className="transition-all duration-300"
                          />
                        ))
                      ) : (
                        <circle
                          cx="80"
                          cy="80"
                          r={donutRadius}
                          fill="none"
                          stroke="#cbd5e1"
                          strokeWidth="20"
                        />
                      )}
                    </svg>

                    {/* Donut Center Label */}
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-2">
                      <span className="text-[10px] text-neutral-500 font-medium leading-none">
                        {lang === 'ar' ? 'المصروف' : 'Dépensé'}
                      </span>
                      <span className="text-sm font-bold font-mono text-neutral-900 mt-1 tabular-nums">
                        {formatMAD(totalSpent, lang).replace(' د.م', '').replace(' MAD', '')}
                      </span>
                      <span className="text-[9px] text-neutral-400 font-mono mt-0.5">
                        {lang === 'ar' ? 'درهم مغربي' : 'MAD'}
                      </span>
                    </div>
                  </div>

                  {/* Stacked Proportional Bar with percentage labels */}
                  <div className="space-y-1.5 pt-2 border-t border-neutral-200">
                    <div className="flex justify-between items-center text-[10px] text-neutral-500 font-mono">
                      <span>{lang === 'ar' ? 'المخطط الشريطي المفتوح:' : 'Jauge proportionnelle :'}</span>
                      <span>100%</span>
                    </div>

                    <div
                      className="w-full h-3 rounded-full overflow-hidden flex bg-neutral-200 border border-neutral-300"
                      style={{ WebkitPrintColorAdjust: 'exact', printColorAdjust: 'exact' }}
                    >
                      {totalSpent > 0 ? (
                        donutSlices.map((seg) => (
                          <div
                            key={seg.id}
                            style={{
                              width: `${Math.max(1, seg.percentOfTotalSpent)}%`,
                              backgroundColor: seg.hex,
                              WebkitPrintColorAdjust: 'exact',
                              printColorAdjust: 'exact',
                            }}
                            className="h-full transition-all"
                            title={`${seg.title}: ${seg.percentOfTotalSpent.toFixed(1)}%`}
                          />
                        ))
                      ) : (
                        <div className="w-full h-full bg-neutral-200" />
                      )}
                    </div>

                    {/* Legend chips */}
                    <div className="flex flex-wrap gap-2 pt-1">
                      {donutSlices.map((c) => (
                        <div key={c.id} className="flex items-center gap-1 text-[10px] font-sans">
                          <span
                            className="w-2.5 h-2.5 rounded-xs shrink-0"
                            style={{
                              backgroundColor: c.hex,
                              WebkitPrintColorAdjust: 'exact',
                              printColorAdjust: 'exact',
                            }}
                          />
                          <span className="text-neutral-700 font-medium truncate max-w-[120px]">
                            {c.title}
                          </span>
                          <span className="font-mono text-neutral-500 text-[9px]">
                            ({c.percentOfTotalSpent.toFixed(0)}%)
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* 3-Axis Reconciliation Strip (Source & Payment Accounts) */}
                  <div className="pt-2 border-t border-neutral-200 space-y-1.5 text-[10px]">
                    <div className="flex items-center justify-between font-mono tabular-nums">
                      <span className="text-emerald-700 font-bold">
                        ✉️ {lang === 'ar' ? 'من الأظرفة:' : 'Enveloppes :'} {formatMAD(openTotals.fromEnvelopesSpent, lang)}
                      </span>
                      <span className="text-sky-700 font-bold">
                        🔓 {lang === 'ar' ? 'مباشر:' : 'Direct :'} {formatMAD(openTotals.directUnlinkedSpent, lang)}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-1 text-[9.5px] text-neutral-600 font-mono tabular-nums">
                      {PAYMENT_ACCOUNT_ORDER.map((acc) => (
                        <span key={acc}>
                          {lang === 'ar' ? PAYMENT_ACCOUNT_META[acc].shortAr : PAYMENT_ACCOUNT_META[acc].shortFr}:{' '}
                          <strong>{formatMAD(spentByAccount[acc], lang)}</strong>
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Category Cards with Progress Bars (Cols: 7) */}
                <div className="lg:col-span-7 flex flex-col justify-between space-y-2.5">
                  <div className="grid grid-cols-1 gap-2.5">
                    {categoryStats.map((cat) => {
                      const isOverBudget = cat.spent > cat.allocated && cat.allocated > 0;
                      const progressWidth = Math.min(100, cat.consumptionRate);

                      return (
                        <div
                          key={cat.id}
                          className="p-3 border rounded-xl bg-white shadow-2xs hover:border-neutral-400 transition-colors"
                          style={{
                            borderColor: cat.borderHex,
                            WebkitPrintColorAdjust: 'exact',
                            printColorAdjust: 'exact',
                          }}
                        >
                          <div className="flex items-start justify-between gap-2 mb-1.5">
                            <div className="flex items-center gap-2">
                              <span
                                className="w-3 h-3 rounded-full shrink-0"
                                style={{
                                  backgroundColor: cat.hex,
                                  WebkitPrintColorAdjust: 'exact',
                                  printColorAdjust: 'exact',
                                }}
                              />
                              <div>
                                <h4 className="font-bold text-xs text-neutral-900 leading-tight">
                                  {cat.title}
                                </h4>
                                <p className="text-[10px] text-neutral-500 truncate max-w-[220px]">
                                  {cat.subtitle}
                                </p>
                              </div>
                            </div>

                            <div className="text-right rtl:text-left ltr:text-right font-mono">
                              <div className="text-xs font-bold text-neutral-900">
                                {formatMAD(cat.spent, lang)}
                              </div>
                              <div className="text-[10px] text-neutral-500">
                                {cat.percentOfTotalSpent.toFixed(1)}% {lang === 'ar' ? 'من المصاريف' : 'du total'}
                              </div>
                            </div>
                          </div>

                          {/* Progress Gauge */}
                          <div className="space-y-1">
                            <div className="flex justify-between text-[10px] font-mono text-neutral-600">
                              <span>
                                {lang === 'ar' ? 'المخصص:' : 'Alloué :'} {formatMAD(cat.allocated, lang)}
                              </span>
                              <span
                                className={`font-bold ${
                                  isOverBudget
                                    ? 'text-rose-700'
                                    : cat.consumptionRate > 85
                                    ? 'text-amber-700'
                                    : 'text-emerald-700'
                                }`}
                              >
                                {cat.consumptionRate.toFixed(1)}% {lang === 'ar' ? 'مستهلك' : 'consommé'}
                              </span>
                            </div>

                            <div
                              className="w-full h-2 rounded-full overflow-hidden bg-neutral-100 border border-neutral-200"
                              style={{ WebkitPrintColorAdjust: 'exact', printColorAdjust: 'exact' }}
                            >
                              <div
                                style={{
                                  width: `${progressWidth}%`,
                                  backgroundColor: isOverBudget ? '#e11d48' : cat.hex,
                                  WebkitPrintColorAdjust: 'exact',
                                  printColorAdjust: 'exact',
                                }}
                                className="h-full rounded-full transition-all"
                              />
                            </div>

                            <div className="flex justify-between text-[9px] text-neutral-400 font-mono">
                              <span>
                                {cat.remaining >= 0
                                  ? `${lang === 'ar' ? 'متبقي في الظرف:' : 'Reste :'} ${formatMAD(cat.remaining, lang)}`
                                  : `${lang === 'ar' ? 'تجاوز بـ:' : 'Dépassement :'} ${formatMAD(Math.abs(cat.remaining), lang)}`}
                              </span>
                              <span>{cat.itemsCount} {lang === 'ar' ? 'بنود' : 'lignes'}</span>
                            </div>
                          </div>
                        </div>
                      );
                    })}

                    {openTotals.directUnlinkedSpent > 0 && (
                      <div className="p-2.5 border border-sky-200 rounded-xl bg-sky-50/70 flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-bold text-sky-900">
                          🔓 {lang === 'ar' ? 'مصاريف مباشرة بدون ظرف (لم تمس أي ظرف):' : 'Dépenses directes sans enveloppe :'}
                        </span>
                        <span className="font-mono font-bold text-sky-800 tabular-nums shrink-0">
                          {formatMAD(openTotals.directUnlinkedSpent, lang)} ({openTotals.directUnlinkedCount})
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Secondary Visual Analytics: Top 5 Expense Items & Fixed vs Variable Split */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                {/* 1. Top 5 Expense Items (Bar Chart Ranking) */}
                <div className="p-4 border border-neutral-200 rounded-xl bg-neutral-50/70 space-y-3">
                  <div className="flex items-center justify-between border-b border-neutral-200 pb-1.5">
                    <h3 className="font-bold text-xs text-neutral-900 flex items-center gap-1.5">
                      <TrendingDown className="w-3.5 h-3.5 text-rose-600" />
                      <span>
                        {lang === 'ar'
                          ? 'أعلى 5 مصاريف استهلاكاً للسيولة'
                          : 'Top 5 des postes les plus coûteux'}
                      </span>
                    </h3>
                    <span className="text-[10px] font-mono text-neutral-500">
                      {topExpenseItems.length} {lang === 'ar' ? 'بنود رئيسية' : 'postes'}
                    </span>
                  </div>

                  {topExpenseItems.length > 0 ? (
                    <div className="space-y-2.5">
                      {topExpenseItems.map((item, index) => {
                        const barWidth = (item.spent / maxTopSpent) * 100;
                        return (
                          <div key={item.id} className="space-y-1">
                            <div className="flex items-center justify-between text-[11px]">
                              <div className="flex items-center gap-1.5 truncate max-w-[200px]">
                                <span className="w-4 h-4 rounded-full bg-neutral-200 text-neutral-800 text-[10px] font-bold font-mono flex items-center justify-center shrink-0">
                                  {index + 1}
                                </span>
                                <span className="font-bold text-neutral-900 truncate">
                                  {item.name}
                                </span>
                                <span className="text-[9px] text-neutral-500 truncate">
                                  ({item.categoryTitle.split(':')[0]})
                                </span>
                              </div>

                              <div className="text-right rtl:text-left ltr:text-right font-mono font-bold text-neutral-900 shrink-0">
                                {formatMAD(item.spent, lang)}{' '}
                                <span className="text-[9px] text-neutral-500 font-normal">
                                  ({item.percentOfTotal.toFixed(1)}%)
                                </span>
                              </div>
                            </div>

                            {/* Proportional Bar */}
                            <div
                              className="w-full h-1.5 rounded-full overflow-hidden bg-neutral-200/80"
                              style={{ WebkitPrintColorAdjust: 'exact', printColorAdjust: 'exact' }}
                            >
                              <div
                                style={{
                                  width: `${barWidth}%`,
                                  backgroundColor: item.categoryHex,
                                  WebkitPrintColorAdjust: 'exact',
                                  printColorAdjust: 'exact',
                                }}
                                className="h-full rounded-full transition-all"
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="text-center py-4 text-neutral-400 text-xs">
                      {lang === 'ar' ? 'لا توجد مصاريف مسجلة حتى الآن' : 'Aucune dépense enregistrée'}
                    </div>
                  )}
                </div>

                {/* 2. Fixed vs Variable Spending Split & Budget Health */}
                <div className="p-4 border border-neutral-200 rounded-xl bg-neutral-50/70 flex flex-col justify-between space-y-3">
                  <div className="flex items-center justify-between border-b border-neutral-200 pb-1.5">
                    <h3 className="font-bold text-xs text-neutral-900 flex items-center gap-1.5">
                      <Zap className="w-3.5 h-3.5 text-amber-600" />
                      <span>
                        {lang === 'ar'
                          ? 'هيكلة المصاريف: الثابتة 📌 مقابل المتغيرة ⚡'
                          : 'Structure : Charges Fixes vs Variables'}
                      </span>
                    </h3>
                    <span className="text-[10px] font-mono text-neutral-500">
                      {lang === 'ar' ? 'مؤشر المرونة' : 'Flexibilité'}
                    </span>
                  </div>

                  {/* Dual Comparison Bars */}
                  <div className="space-y-3">
                    <div>
                      <div className="flex justify-between items-center text-[11px] mb-1">
                        <div className="flex items-center gap-1 text-neutral-700">
                          <Pin className="w-3 h-3 text-indigo-600" />
                          <span className="font-bold">
                            {lang === 'ar' ? 'مصاريف ثابتة إجبارية:' : 'Charges fixes :'}
                          </span>
                        </div>
                        <div className="font-mono font-bold text-indigo-900">
                          {formatMAD(fixedSpent, lang)}{' '}
                          <span className="text-[10px] text-neutral-500">({fixedPercent.toFixed(1)}%)</span>
                        </div>
                      </div>
                      <div
                        className="w-full h-2 rounded-full overflow-hidden bg-neutral-200"
                        style={{ WebkitPrintColorAdjust: 'exact', printColorAdjust: 'exact' }}
                      >
                        <div
                          style={{
                            width: `${fixedPercent}%`,
                            backgroundColor: '#4f46e5',
                            WebkitPrintColorAdjust: 'exact',
                            printColorAdjust: 'exact',
                          }}
                          className="h-full rounded-full"
                        />
                      </div>
                      <p className="text-[9px] text-neutral-400 mt-0.5">
                        {lang === 'ar'
                          ? 'الكراء، فواتير الماء والكهرباء، الإنترنت، والالتزامات غير القابلة للتأجيل'
                          : 'Loyer, factures, abonnements incompressibles'}
                      </p>
                    </div>

                    <div>
                      <div className="flex justify-between items-center text-[11px] mb-1">
                        <div className="flex items-center gap-1 text-neutral-700">
                          <Zap className="w-3 h-3 text-amber-600" />
                          <span className="font-bold">
                            {lang === 'ar' ? 'مصاريف متغيرة ويومية:' : 'Dépenses variables :'}
                          </span>
                        </div>
                        <div className="font-mono font-bold text-amber-900">
                          {formatMAD(variableSpent, lang)}{' '}
                          <span className="text-[10px] text-neutral-500">({variablePercent.toFixed(1)}%)</span>
                        </div>
                      </div>
                      <div
                        className="w-full h-2 rounded-full overflow-hidden bg-neutral-200"
                        style={{ WebkitPrintColorAdjust: 'exact', printColorAdjust: 'exact' }}
                      >
                        <div
                          style={{
                            width: `${variablePercent}%`,
                            backgroundColor: '#d97706',
                            WebkitPrintColorAdjust: 'exact',
                            printColorAdjust: 'exact',
                          }}
                          className="h-full rounded-full"
                        />
                      </div>
                      <p className="text-[9px] text-neutral-400 mt-0.5">
                        {lang === 'ar'
                          ? 'السوق الأسبوعي، قهوة، طاكسي، ومصروف الجيب الخاضع للترشيد والتحكم المباشر'
                          : 'Alimentation, loisirs, transport et dépenses maîtrisables'}
                      </p>
                    </div>
                  </div>

                  {/* Summary Efficiency Callout */}
                  <div className="p-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-[10px] flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>
                      {lang === 'ar'
                        ? `نسبة المرونة في ميزانيتك هي ${variablePercent.toFixed(0)}% وهي المساحة الأساسية للتوفير والادخار.`
                        : `Votre marge de manœuvre est de ${variablePercent.toFixed(0)}%, levier principal d'épargne.`}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* ENVELOPES DETAIL TABLE                                         */}
          {/* ============================================================== */}
          <div className="space-y-3 pt-2">
            <div className="border-b border-neutral-200 pb-1 flex items-center justify-between">
              <h2 className="font-bold text-sm text-neutral-900">
                {lang === 'ar' ? 'جدول تفصيل الأظرفة والمصاريف المبرمجة' : 'Détail des enveloppes et charges budgétisées'}
              </h2>
              <span className="text-[10px] text-neutral-500 font-mono">
                {items.length} {lang === 'ar' ? 'بنود مسجلة' : 'lignes enregistrées'}
              </span>
            </div>

            <table className="w-full text-right rtl:text-right ltr:text-left border-collapse border border-neutral-300">
              <thead>
                <tr className="bg-neutral-100 border-b border-neutral-300 text-neutral-700">
                  <th className="p-2 border-r border-neutral-300">البند / Charge</th>
                  <th className="p-2 border-r border-neutral-300">الظرف</th>
                  <th className="p-2 border-r border-neutral-300">النوع</th>
                  <th className="p-2 border-r border-neutral-300">الأجل</th>
                  <th className="p-2 border-r border-neutral-300 font-mono text-center">المخصص (MAD)</th>
                  <th className="p-2 border-r border-neutral-300 font-mono text-center">المصروف (MAD)</th>
                  <th className="p-2 font-mono text-center">المتبقي (MAD)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 font-mono">
                {items.map((item) => {
                  const spent = calculateItemSpent(item.id, expenses);
                  const rem = item.allocatedAmount - spent;
                  const cat = categoriesMeta.find((c) => c.id === item.category);

                  return (
                    <tr key={item.id} className="hover:bg-neutral-50">
                      <td className="p-2 font-sans font-medium text-neutral-900 border-r border-neutral-200">
                        {item.name} {item.isPaid ? '✓' : ''}
                      </td>
                      <td className="p-2 font-sans text-neutral-600 border-r border-neutral-200">
                        {cat ? (lang === 'ar' ? cat.titleAr || cat.title.split(':')[0] : cat.titleFr || cat.title.split(':')[0]) : item.category}
                      </td>
                      <td className="p-2 font-sans text-neutral-500 border-r border-neutral-200">
                        {item.expenseType === 'fixed' ? t.fixedType : t.variableType}
                      </td>
                      <td className="p-2 font-sans text-neutral-500 border-r border-neutral-200">
                        {item.dueDay ? `${t.dueDayLabel.split('(')[0]}: ${item.dueDay}` : '—'}
                      </td>
                      <td className="p-2 text-center font-bold border-r border-neutral-200">
                        {formatMAD(item.allocatedAmount, lang)}
                      </td>
                      <td className="p-2 text-center text-amber-700 border-r border-neutral-200 font-bold">
                        {formatMAD(spent, lang)}
                      </td>
                      <td
                        className={`p-2 text-center font-bold ${
                          rem < 0 ? 'text-rose-700' : 'text-emerald-700'
                        }`}
                      >
                        {formatMAD(rem, lang)}
                      </td>
                    </tr>
                  );
                })}
                {openTotals.directUnlinkedSpent > 0 && (
                  <tr className="bg-sky-50/70 font-medium">
                    <td className="p-2 font-sans font-bold text-sky-900 border-r border-neutral-200">
                      🔓 {lang === 'ar' ? 'مصاريف مباشرة بدون ظرف' : 'Dépenses directes sans enveloppe'}
                    </td>
                    <td className="p-2 font-sans text-sky-700 border-r border-neutral-200">
                      {lang === 'ar' ? 'الحسابات مباشرة' : 'Comptes directs'}
                    </td>
                    <td className="p-2 font-sans text-neutral-500 border-r border-neutral-200">
                      {openTotals.directUnlinkedCount} {lang === 'ar' ? 'عمليات' : 'op.'}
                    </td>
                    <td className="p-2 font-sans text-neutral-500 border-r border-neutral-200">—</td>
                    <td className="p-2 text-center font-bold border-r border-neutral-200">—</td>
                    <td className="p-2 text-center text-sky-800 border-r border-neutral-200 font-bold">
                      {formatMAD(openTotals.directUnlinkedSpent, lang)}
                    </td>
                    <td className="p-2 text-center font-bold text-neutral-500">—</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Comprehensive Extras: Goals, Active P2P Loans & Emergency Reserve */}
          {(goals.length > 0 || activeLoans.length > 0 || runwayReserve > 0) && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
              <div className="p-3 border border-neutral-200 rounded-xl bg-neutral-50">
                <div className="text-[11px] font-bold text-neutral-600">
                  {lang === 'ar' ? 'الأهداف الادخارية' : 'Objectifs d’épargne'}
                </div>
                <div className="text-base font-extrabold font-mono text-emerald-700 mt-1">
                  {formatMAD(
                    goals.reduce((s, g) => s + (g.currentAmount || 0), 0),
                    lang
                  )}
                </div>
                <div className="text-[10px] text-neutral-500 mt-0.5">
                  {lang === 'ar'
                    ? `${goals.length} أهداف نشطة`
                    : `${goals.length} objectif(s) actif(s)`}
                </div>
              </div>

              <div className="p-3 border border-neutral-200 rounded-xl bg-neutral-50">
                <div className="text-[11px] font-bold text-neutral-600">
                  {lang === 'ar' ? 'القروض الشخصية الجارية' : 'Prêts personnels en cours'}
                </div>
                <div className="text-base font-extrabold font-mono text-sky-700 mt-1">
                  {formatMAD(
                    activeLoans.reduce(
                      (s, l) => s + Math.max(0, l.amount - (l.paidAmount || 0)),
                      0
                    ),
                    lang
                  )}
                </div>
                <div className="text-[10px] text-neutral-500 mt-0.5">
                  {lang === 'ar'
                    ? `${activeLoans.length} ملفات مفتوحة`
                    : `${activeLoans.length} dossier(s) ouvert(s)`}
                </div>
              </div>

              <div className="p-3 border border-neutral-200 rounded-xl bg-neutral-50">
                <div className="text-[11px] font-bold text-neutral-600">
                  {lang === 'ar' ? 'احتياطي صندوق الطوارئ' : 'Fonds de sécurité / urgence'}
                </div>
                <div className="text-base font-extrabold font-mono text-teal-700 mt-1">
                  {formatMAD(runwayReserve, lang)}
                </div>
                <div className="text-[10px] text-neutral-500 mt-0.5">
                  {lang === 'ar' ? 'احتياطي أمان محفوظ' : 'Réserve de sécurité'}
                </div>
              </div>
            </div>
          )}

          {/* Postponed Obligations if any */}
          {postponedItems.length > 0 && (
            <div className="space-y-2 pt-2">
              <h2 className="font-bold text-sm text-neutral-900 border-b pb-1">
                {t.postponedTitle}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {postponedItems.map((p) => (
                  <div key={p.id} className="p-2.5 border rounded-lg flex justify-between items-center bg-neutral-50">
                    <div>
                      <div className="font-medium text-neutral-900">{p.title}</div>
                      <div className="text-[10px] text-neutral-500">{t.postponedToMonth}: {p.targetMonth}</div>
                    </div>
                    <div className="font-bold font-mono text-neutral-900">{formatMAD(p.amount, lang)}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Document Footer */}
          <div className="border-t pt-4 flex flex-col sm:flex-row items-center justify-between text-[10px] text-neutral-500 font-mono gap-2">
            <div>
              {lang === 'ar'
                ? `تم إصدار هذا الكشف المالي تلقائياً عبر تطبيق ميزانيتي · جميع البيانات محفوظة على جهازك.`
                : `Rapport généré automatiquement via Mon Budget · Données sécurisées localement.`}
            </div>
            <div className="text-neutral-400">
              {formatDateLatin(new Date(), lang, {
                year: 'numeric',
                month: 'long',
                day: 'numeric',
              })}
            </div>
          </div>
        </div>

        {/* Modal Footer - No print */}
        <div className="p-3 border-t bg-neutral-50 flex flex-wrap items-center justify-between gap-2 no-print">
          <div className="text-xs text-neutral-500 hidden md:block">
            {lang === 'ar'
              ? 'يمكنك تنزيل ملف PDF شامل مباشرة أو جدولة تصديره تلقائياً كل أسبوع أو شهر أو فترة مخصصة'
              : 'Téléchargez directement un fichier PDF complet ou planifiez son export automatique'}
          </div>

          <div className="flex items-center gap-2 ml-auto rtl:ml-0 rtl:mr-auto">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-xs text-neutral-600 hover:bg-neutral-200 rounded-lg transition-colors cursor-pointer"
            >
              {t.close}
            </button>
            {onExportComprehensivePdf && (
              <button
                type="button"
                disabled={isDownloadingPdf}
                onClick={handleDownloadPdfNow}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white font-bold rounded-lg text-xs flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
              >
                {isDownloadingPdf ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <FileDown className="w-4 h-4" />
                )}
                <span>{lang === 'ar' ? 'تحميل PDF شامل (.pdf)' : 'Télécharger PDF complet'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={handlePrint}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg text-xs flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>{lang === 'ar' ? 'طباعة' : 'Imprimer'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
