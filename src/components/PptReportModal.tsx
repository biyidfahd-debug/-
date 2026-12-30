import React, { useState, useMemo, useEffect } from 'react';
import {
  X,
  Presentation,
  Calendar,
  CalendarRange,
  CalendarDays,
  Download,
  CheckCircle2,
  BarChart3,
  FileSpreadsheet,
  Target,
  Loader2,
  Layers,
} from 'lucide-react';
import {
  MonthBudget,
  CategoryMeta,
  FinancialGoal,
  PostponedItem,
  DailyExpense,
} from '../types/budget';
import {
  formatMAD,
  getMonthLabel,
  calculateTotalSpent,
  getActiveFinancialWeek,
  formatToDateStr,
} from '../utils/budgetUtils';
import { Language } from '../i18n/translations';
import {
  generateBudgetPptReport,
  PptReportPeriodType,
} from '../services/pptReportService';
import { playTapSound, playSuccessSound } from '../services/audioService';

interface PptReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentBudget: MonthBudget;
  allMonths: Record<string, MonthBudget>;
  categoriesMeta: CategoryMeta[];
  goals: FinancialGoal[];
  postponedItems: PostponedItem[];
  lang: Language;
  initialPeriodType?: PptReportPeriodType;
}

export const PptReportModal: React.FC<PptReportModalProps> = ({
  isOpen,
  onClose,
  currentBudget,
  allMonths,
  categoriesMeta,
  goals,
  postponedItems,
  lang,
  initialPeriodType = 'monthly',
}) => {
  const isAr = lang === 'ar';
  const todayStr = formatToDateStr(new Date());

  const [reportType, setReportType] = useState<PptReportPeriodType>(initialPeriodType);
  const [targetDate, setTargetDate] = useState<string>(todayStr);
  const [selectedMonthId, setSelectedMonthId] = useState<string>(currentBudget.id);
  const [startDate, setStartDate] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() - 7);
    return formatToDateStr(d);
  });
  const [endDate, setEndDate] = useState<string>(todayStr);

  useEffect(() => {
    setSelectedMonthId(currentBudget.id);
  }, [currentBudget.id]);

  const [includeCharts, setIncludeCharts] = useState(true);
  const [includeInvoiceTable, setIncludeInvoiceTable] = useState(true);
  const [includeGoalsAndAdvice, setIncludeGoalsAndAdvice] = useState(true);

  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedFileName, setGeneratedFileName] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setGeneratedFileName(null);
    setErrorMsg(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const targetMonthBudget = allMonths[selectedMonthId] || currentBudget;

  // Compute live preview stats based on selected reportType
  const previewStats = useMemo(() => {
    const allBudgets = Object.values(allMonths);
    const seen = new Set<string>();
    const allExpenses: DailyExpense[] = [];
    [...allBudgets, currentBudget].forEach((b) => {
      b.expenses.forEach((exp) => {
        if (!seen.has(exp.id)) {
          seen.add(exp.id);
          allExpenses.push(exp);
        }
      });
    });

    if (reportType === 'daily') {
      const dayExps = allExpenses.filter((e) => e.date === targetDate);
      const total = dayExps.reduce((s, e) => s + e.amount, 0);
      return {
        count: dayExps.length,
        total,
        periodLabel: targetDate,
        slidesEstimate: includeInvoiceTable ? Math.max(2, 1 + Math.ceil(Math.max(1, dayExps.length) / 10)) : 1,
      };
    }

    if (reportType === 'monthly') {
      const total = calculateTotalSpent(targetMonthBudget.expenses);
      const txSlides = includeInvoiceTable
        ? Math.ceil(targetMonthBudget.expenses.length / 11)
        : 0;
      return {
        count: targetMonthBudget.expenses.length,
        total,
        periodLabel: getMonthLabel(targetMonthBudget.year, targetMonthBudget.month, lang),
        slidesEstimate: 2 + txSlides + (includeGoalsAndAdvice ? 1 : 0),
      };
    }

    // periodic (normalize reversed date ranges cleanly)
    const [effStart, effEnd] = startDate <= endDate ? [startDate, endDate] : [endDate, startDate];
    const pExps = allExpenses.filter((e) => e.date >= effStart && e.date <= effEnd);
    const total = pExps.reduce((s, e) => s + e.amount, 0);
    const txSlides = includeInvoiceTable ? Math.ceil(pExps.length / 11) : 0;
    return {
      count: pExps.length,
      total,
      periodLabel: `${effStart} → ${effEnd}`,
      slidesEstimate: 1 + txSlides,
    };
  }, [
    reportType,
    targetDate,
    startDate,
    endDate,
    targetMonthBudget,
    allMonths,
    currentBudget,
    includeInvoiceTable,
    includeGoalsAndAdvice,
    lang,
  ]);

  if (!isOpen) return null;

  const applyPeriodicPreset = (preset: 'this_week' | 'last_7' | 'last_15' | 'this_month') => {
    playTapSound();
    const now = new Date();
    const today = formatToDateStr(now);

    if (preset === 'this_week') {
      const { activeWeek } = getActiveFinancialWeek(currentBudget, lang);
      setStartDate(activeWeek.startDate);
      setEndDate(activeWeek.endDate);
    } else if (preset === 'last_7') {
      const d = new Date(now);
      d.setDate(d.getDate() - 6);
      setStartDate(formatToDateStr(d));
      setEndDate(today);
    } else if (preset === 'last_15') {
      const d = new Date(now);
      d.setDate(d.getDate() - 14);
      setStartDate(formatToDateStr(d));
      setEndDate(today);
    } else {
      const y = currentBudget.year;
      const m = String(currentBudget.month).padStart(2, '0');
      const lastDay = new Date(y, currentBudget.month, 0).getDate();
      setStartDate(`${y}-${m}-01`);
      setEndDate(`${y}-${m}-${String(lastDay).padStart(2, '0')}`);
    }
  };

  const handleGenerate = async () => {
    playTapSound();
    setIsGenerating(true);
    setErrorMsg(null);
    setGeneratedFileName(null);

    const [effStart, effEnd] = startDate <= endDate ? [startDate, endDate] : [endDate, startDate];

    try {
      const fileName = await generateBudgetPptReport({
        reportType,
        lang,
        currentBudget: targetMonthBudget,
        allMonths,
        categoriesMeta,
        goals,
        postponedItems,
        targetDate,
        startDate: effStart,
        endDate: effEnd,
        includeCharts,
        includeInvoiceTable,
        includeGoalsAndAdvice,
      });
      playSuccessSound();
      setGeneratedFileName(fileName);
    } catch (err: any) {
      console.error('PPT Export Error:', err);
      setErrorMsg(
        isAr
          ? 'تعذر توليد ملف العرض التقديمي. يرجى المحاولة مرة أخرى.'
          : 'Impossible de générer la présentation PowerPoint.'
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const sortedMonthEntries = Object.values(allMonths).sort((a, b) => b.id.localeCompare(a.id));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 rounded-2xl border border-neutral-200 dark:border-neutral-800 w-full max-w-2xl max-h-[92vh] shadow-2xl flex flex-col overflow-hidden"
        dir={isAr ? 'rtl' : 'ltr'}
      >
        {/* Modal Header */}
        <div className="p-4 sm:p-5 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between bg-neutral-50 dark:bg-neutral-900">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-600 text-white flex items-center justify-center shrink-0">
              <Presentation className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-bold text-base text-neutral-900 dark:text-white">
                {isAr
                  ? 'مركز تصدير تقارير PowerPoint (.pptx)'
                  : 'Centre d’Export PowerPoint (.pptx)'}
              </h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                {isAr
                  ? 'استصدار تقارير يومية وشهرية ودورية مع رسوم بيانية وفواتير مفصلة'
                  : 'Générez des présentations journalières, mensuelles ou périodiques'}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 rounded-lg hover:bg-neutral-200/70 dark:hover:bg-neutral-800 transition-colors"
            aria-label={isAr ? 'إغلاق' : 'Fermer'}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-5 flex-1">
          {/* 1. Segmented Period Selector */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300">
              {isAr ? 'اختر نوع التقرير المطلوب استصداره:' : 'Choisissez la périodicité du rapport :'}
            </label>
            <div className="grid grid-cols-3 gap-2 p-1 bg-neutral-100 dark:bg-neutral-800 rounded-xl">
              <button
                type="button"
                onClick={() => {
                  playTapSound();
                  setReportType('daily');
                  setGeneratedFileName(null);
                }}
                className={`py-2.5 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 whitespace-nowrap ${
                  reportType === 'daily'
                    ? 'bg-white dark:bg-neutral-900 text-emerald-700 dark:text-emerald-300 shadow-xs'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
                }`}
              >
                <CalendarDays className="w-4 h-4" />
                <span>{isAr ? 'تقرير يومي' : 'Journalier'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  playTapSound();
                  setReportType('monthly');
                  setGeneratedFileName(null);
                }}
                className={`py-2.5 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 whitespace-nowrap ${
                  reportType === 'monthly'
                    ? 'bg-white dark:bg-neutral-900 text-emerald-700 dark:text-emerald-300 shadow-xs'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
                }`}
              >
                <Calendar className="w-4 h-4" />
                <span>{isAr ? 'تقرير شهري' : 'Mensuel'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  playTapSound();
                  setReportType('periodic');
                  setGeneratedFileName(null);
                }}
                className={`py-2.5 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 whitespace-nowrap ${
                  reportType === 'periodic'
                    ? 'bg-white dark:bg-neutral-900 text-emerald-700 dark:text-emerald-300 shadow-xs'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
                }`}
              >
                <CalendarRange className="w-4 h-4" />
                <span>{isAr ? 'تقرير دوري' : 'Périodique'}</span>
              </button>
            </div>
          </div>

          {/* 2. Period Input Configuration */}
          <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-800/40 space-y-3">
            {reportType === 'daily' && (
              <div className="space-y-2">
                <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300">
                  {isAr ? 'تاريخ التقرير اليومي:' : 'Date du rapport journalier :'}
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="date"
                    value={targetDate}
                    onChange={(e) => setTargetDate(e.target.value)}
                    className="px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs font-mono text-neutral-900 dark:text-white focus:outline-emerald-500"
                  />
                  <button
                    type="button"
                    onClick={() => setTargetDate(todayStr)}
                    className="px-3 py-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-xs font-bold"
                  >
                    {isAr ? 'اليوم' : 'Aujourd’hui'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const d = new Date();
                      d.setDate(d.getDate() - 1);
                      setTargetDate(formatToDateStr(d));
                    }}
                    className="px-3 py-2 rounded-lg bg-white dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 border border-neutral-200 dark:border-neutral-700 text-xs font-bold"
                  >
                    {isAr ? 'أمس' : 'Hier'}
                  </button>
                </div>
              </div>
            )}

            {reportType === 'monthly' && (
              <div className="space-y-2">
                <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300">
                  {isAr ? 'اختر الشهر المالي:' : 'Sélectionner le mois budgétaire :'}
                </label>
                <select
                  value={selectedMonthId}
                  onChange={(e) => setSelectedMonthId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs font-bold text-neutral-900 dark:text-white focus:outline-emerald-500"
                >
                  {sortedMonthEntries.map((m) => (
                    <option key={m.id} value={m.id}>
                      {getMonthLabel(m.year, m.month, lang)} — ({m.expenses.length}{' '}
                      {isAr ? 'عملية' : 'opérations'})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {reportType === 'periodic' && (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                      {isAr ? 'من تاريخ:' : 'Date de début :'}
                    </label>
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs font-mono text-neutral-900 dark:text-white focus:outline-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                      {isAr ? 'إلى تاريخ:' : 'Date de fin :'}
                    </label>
                    <input
                      type="date"
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs font-mono text-neutral-900 dark:text-white focus:outline-emerald-500"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => applyPeriodicPreset('this_week')}
                    className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-[11px] font-bold hover:border-emerald-500 transition-colors"
                  >
                    {isAr ? 'الأسبوع المالي الحالي' : 'Semaine en cours'}
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPeriodicPreset('last_7')}
                    className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-[11px] font-bold hover:border-emerald-500 transition-colors"
                  >
                    {isAr ? 'آخر 7 أيام' : '7 derniers jours'}
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPeriodicPreset('last_15')}
                    className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-[11px] font-bold hover:border-emerald-500 transition-colors"
                  >
                    {isAr ? 'آخر 15 يوماً' : '15 derniers jours'}
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPeriodicPreset('this_month')}
                    className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-[11px] font-bold hover:border-emerald-500 transition-colors"
                  >
                    {isAr ? 'كامل الشهر' : 'Tout le mois'}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* 3. Live Preview Strip */}
          <div className="grid grid-cols-3 gap-3 p-3.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900">
            <div>
              <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                {isAr ? 'إجمالي المصاريف المشمولة' : 'Total couvert'}
              </div>
              <div className="text-sm sm:text-base font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400 mt-0.5">
                {formatMAD(previewStats.total, lang)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                {isAr ? 'عدد العمليات' : 'Opérations'}
              </div>
              <div className="text-sm sm:text-base font-bold font-mono tabular-nums text-neutral-900 dark:text-white mt-0.5">
                {previewStats.count}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                {isAr ? 'عدد الشرائح المقدرة' : 'Diapositives'}
              </div>
              <div className="text-sm sm:text-base font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-0.5 flex items-center gap-1">
                <Layers className="w-3.5 h-3.5" />
                <span>{previewStats.slidesEstimate}</span>
              </div>
            </div>
          </div>

          {/* 4. Slide Content Options */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300">
              {isAr ? 'محتويات العرض التقديمي (Slides):' : 'Sections incluses dans le PowerPoint :'}
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setIncludeCharts(!includeCharts)}
                className={`p-3 rounded-xl border text-xs font-bold flex items-center gap-2 transition-colors ${
                  includeCharts
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-400 dark:border-emerald-700 text-emerald-900 dark:text-emerald-200'
                    : 'bg-neutral-50 dark:bg-neutral-800 border-neutral-200 dark:border-neutral-700 text-neutral-500'
                }`}
              >
                <BarChart3 className="w-4 h-4 shrink-0" />
                <span>{isAr ? 'الرسوم البيانية' : 'Graphiques natifs'}</span>
              </button>

              <button
                type="button"
                onClick={() => setIncludeInvoiceTable(!includeInvoiceTable)}
                className={`p-3 rounded-xl border text-xs font-bold flex items-center gap-2 transition-colors ${
                  includeInvoiceTable
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-400 dark:border-emerald-700 text-emerald-900 dark:text-emerald-200'
                    : 'bg-neutral-50 dark:bg-neutral-800 border-neutral-200 dark:border-neutral-700 text-neutral-500'
                }`}
              >
                <FileSpreadsheet className="w-4 h-4 shrink-0" />
                <span>{isAr ? 'جدول الفاتورة المفصلة' : 'Décompte détaillé'}</span>
              </button>

              <button
                type="button"
                onClick={() => setIncludeGoalsAndAdvice(!includeGoalsAndAdvice)}
                className={`p-3 rounded-xl border text-xs font-bold flex items-center gap-2 transition-colors ${
                  includeGoalsAndAdvice
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-400 dark:border-emerald-700 text-emerald-900 dark:text-emerald-200'
                    : 'bg-neutral-50 dark:bg-neutral-800 border-neutral-200 dark:border-neutral-700 text-neutral-500'
                }`}
              >
                <Target className="w-4 h-4 shrink-0" />
                <span>{isAr ? 'الأهداف والتوصيات' : 'Objectifs & Conseils'}</span>
              </button>
            </div>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-medium">
              {errorMsg}
            </div>
          )}

          {generatedFileName && (
            <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-200 text-xs flex items-center gap-2.5">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              <div>
                <div className="font-bold">
                  {isAr ? 'تم إنشاء وتحميل ملف PowerPoint بنجاح!' : 'Présentation PowerPoint téléchargée !'}
                </div>
                <div className="font-mono text-[11px] opacity-80 mt-0.5">{generatedFileName}</div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 flex items-center justify-between gap-3">
          <span className="text-[11px] text-neutral-500 hidden sm:inline">
            {isAr
              ? 'ملف .pptx متوافق مع PowerPoint و Google Slides'
              : 'Fichier .pptx compatible PowerPoint & Google Slides'}
          </span>

          <div className="flex items-center gap-2 ml-auto rtl:ml-0 rtl:mr-auto">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-bold text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200/70 dark:hover:bg-neutral-800 transition-colors"
            >
              {isAr ? 'إغلاق' : 'Fermer'}
            </button>
            <button
              type="button"
              disabled={isGenerating}
              onClick={handleGenerate}
              className="px-5 py-2.5 rounded-xl text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 disabled:opacity-60 transition-colors flex items-center gap-2 shadow-xs cursor-pointer"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{isAr ? 'جاري التجهيز...' : 'Génération...'}</span>
                </>
              ) : (
                <>
                  <Download className="w-4 h-4" />
                  <span>{isAr ? 'تحميل التقرير PowerPoint (.pptx)' : 'Télécharger le rapport (.pptx)'}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
