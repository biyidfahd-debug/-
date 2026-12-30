import React, { useState, useEffect, useMemo } from 'react';
import {
  Home,
  PiggyBank,
  Plus,
  TrendingUp,
  FolderPlus,
  Folder,
  Gem,
  ArrowLeftRight,
  Eye,
  EyeOff,
  ShieldCheck,
  Search,
  X,
  PieChart,
  Activity,
} from 'lucide-react';
import {
  BudgetItem,
  EnvelopeCategory,
  MonthBudget,
  CategoryMeta,
  BudgetDistributionMode,
} from '../types/budget';
import {
  formatMAD,
  calculateItemSpent,
  calculateCategoryAllocated,
  calculateCategorySpent,
  calculateTotalAllocated,
  getEnvelopesDeficitCoverage,
  calculateOpenClassificationTotals,
  mapEnvelopeCategoryTo503020Pillar,
  calculate503020Summary,
  getEnvelopeSpendingProgress,
  computeEnvelopeDepletionForecasts,
  EnvelopeDepletionForecast,
} from '../utils/budgetUtils';
import { Language, TRANSLATIONS } from '../i18n/translations';
import { SmartBillReminders } from './SmartBillReminders';
import { BudgetModeSwitch } from './BudgetModeSwitch';
import { RealisticEnvelopeCard } from './RealisticEnvelopeCard';
import { PredictiveDepletionAlerts } from './PredictiveDepletionAlerts';
import { CurrentMonthEnvelopesRechartsChart } from './CurrentMonthEnvelopesRechartsChart';
import { EnvelopesProgressTracker } from './EnvelopesProgressTracker';
import { playTapSound } from '../services/audioService';

interface EnvelopeListViewProps {
  currentBudget: MonthBudget;
  distributionMode: BudgetDistributionMode;
  onDistributionModeChange: (mode: BudgetDistributionMode) => void;
  categoriesMeta: CategoryMeta[];
  onOpenAddCustomEnvelope: () => void;
  onToggleItemPaid: (itemId: string) => void;
  onOpenAddItem: (category: EnvelopeCategory) => void;
  onOpenEditItem: (item: BudgetItem) => void;
  onDeleteItem: (itemId: string) => void;
  onOpenAddExpenseForItem: (itemId: string) => void;
  onOpenTransferForItem?: (itemId: string) => void;
  onOpenTransferForTarget?: (itemId: string) => void;
  onTransferBetweenEnvelopes?: (
    sourceItemId: string,
    targetItemId: string,
    amount: number,
    reason: string
  ) => void;
  onAdvanceWeeklyFoodBudget?: (
    fromWeekNumber: number,
    toWeekNumber: number,
    amount: number
  ) => void;
  onOpenWeeklyFoodView: () => void;
  onAutoBalanceBuffer: () => void;
  onOpenPaydayDistribution?: () => void;
  lang: Language;
  currentDay: number;
  onCurrentDayChange?: (day: number) => void;
  viewMode?: 'desktop' | 'mobile';
}

export const EnvelopeListView: React.FC<EnvelopeListViewProps> = ({
  currentBudget,
  distributionMode,
  onDistributionModeChange,
  categoriesMeta,
  onOpenAddCustomEnvelope,
  onToggleItemPaid,
  onOpenAddItem,
  onOpenEditItem,
  onDeleteItem,
  onOpenAddExpenseForItem,
  onOpenTransferForItem,
  onOpenTransferForTarget,
  onTransferBetweenEnvelopes,
  onAdvanceWeeklyFoodBudget,
  onOpenWeeklyFoodView,
  onAutoBalanceBuffer,
  onOpenPaydayDistribution,
  lang,
  currentDay,
  onCurrentDayChange,
  viewMode = 'desktop',
}) => {
  const t = TRANSLATIONS[lang];
  const { items, expenses, salary } = currentBudget;

  const totalAllocated = calculateTotalAllocated(items);
  const diff = Number((salary - totalAllocated).toFixed(2));
  const isBalanced = Math.abs(diff) < 0.01;

  // Automatic Deficit Protection from Savings Envelope (User Request)
  const deficitReport = getEnvelopesDeficitCoverage(currentBudget);
  const openTotals = calculateOpenClassificationTotals(currentBudget, categoriesMeta, lang);
  const summary503020 = calculate503020Summary(currentBudget, categoriesMeta, lang);

  const depletionReport = useMemo(
    () => computeEnvelopeDepletionForecasts(currentBudget, lang),
    [currentBudget, lang]
  );
  const depletionByItemId = useMemo(() => {
    const map: Record<string, EnvelopeDepletionForecast> = {};
    depletionReport.forecasts.forEach((f) => {
      map[f.item.id] = f;
    });
    return map;
  }, [depletionReport]);

  const [envelopeFilter, setEnvelopeFilter] = useState<'all' | 'unpaid' | 'near_limit' | 'over'>('all');
  const [envelopeSearch, setEnvelopeSearch] = useState('');
  const [showRechartsDistribution, setShowRechartsDistribution] = useState(true);
  const [showProgressTracker, setShowProgressTracker] = useState(true);

  // Track which realistic envelopes are opened
  const [openEnvelopes, setOpenEnvelopes] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    items.slice(0, 4).forEach((it) => {
      initial[it.id] = true;
    });
    return initial;
  });

  useEffect(() => {
    setOpenEnvelopes((prev) => {
      const hasAnyActiveMonthOpen = items.some((it) => prev[it.id]);
      if (hasAnyActiveMonthOpen) return prev;
      const next: Record<string, boolean> = { ...prev };
      items.slice(0, 4).forEach((it) => {
        next[it.id] = true;
      });
      return next;
    });
  }, [currentBudget.id, items]);

  const itemMatchesFilter = useMemo(() => {
    const q = envelopeSearch.trim().toLowerCase();
    return (item: BudgetItem) => {
      if (q && !item.name.toLowerCase().includes(q)) return false;
      if (envelopeFilter === 'all') return true;
      const spent = calculateItemSpent(item.id, expenses);
      const ratio = item.allocatedAmount > 0 ? (spent / item.allocatedAmount) * 100 : spent > 0 ? 100 : 0;
      if (envelopeFilter === 'unpaid') return !item.isPaid;
      if (envelopeFilter === 'near_limit') return ratio >= 80 && ratio <= 100;
      if (envelopeFilter === 'over') return ratio > 100 || spent > item.allocatedAmount;
      return true;
    };
  }, [envelopeFilter, envelopeSearch, expenses]);

  const toggleEnvelopeOpen = (id: string) => {
    setOpenEnvelopes((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleOpenAll = () => {
    playTapSound();
    const allOpen: Record<string, boolean> = {};
    items.forEach((it) => {
      allOpen[it.id] = true;
    });
    setOpenEnvelopes(allOpen);
  };

  const handleCloseAll = () => {
    playTapSound();
    setOpenEnvelopes({});
  };

  const visibleFilteredItems = useMemo(
    () => items.filter(itemMatchesFilter),
    [items, itemMatchesFilter]
  );

  const handleFocusEnvelopeCard = (itemId: string) => {
    setOpenEnvelopes((prev) => ({ ...prev, [itemId]: true }));
    window.setTimeout(() => {
      const el = document.getElementById(`envelope-card-${itemId}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 60);
  };

  const getCategoryDetails = (meta: CategoryMeta) => {
    const catId = meta.key || meta.id;
    if (catId === 'essentials') {
      return {
        title: t.catEssentialsTitle,
        subtitle: t.catEssentialsSubtitle,
        icon: <Home className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />,
        badgeBg: 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800/60',
      };
    }
    if (catId === 'occasions_luxuries') {
      return {
        title: t.catOccasionsTitle,
        subtitle: t.catOccasionsSubtitle,
        icon: <Gem className="w-5 h-5 text-amber-600 dark:text-amber-400" />,
        badgeBg: 'bg-amber-50 dark:bg-amber-950/60 border-amber-200 dark:border-amber-800/60',
      };
    }
    if (catId === 'debts_savings') {
      return {
        title: t.catDebtsTitle,
        subtitle: t.catDebtsSubtitle,
        icon: <PiggyBank className="w-5 h-5 text-blue-600 dark:text-blue-400" />,
        badgeBg: 'bg-blue-50 dark:bg-blue-950/60 border-blue-200 dark:border-blue-800/60',
      };
    }
    return {
      title: lang === 'ar' ? (meta.titleAr || meta.title) : (meta.titleFr || meta.title),
      subtitle: lang === 'ar' ? (meta.descriptionAr || meta.subtitle) : (meta.descriptionFr || meta.subtitle),
      icon: <Folder className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />,
      badgeBg: 'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-200 dark:border-indigo-800/60',
    };
  };

  return (
    <div className="space-y-6">
      {/* Smart Bill Reminders Section */}
      <SmartBillReminders
        currentBudget={currentBudget}
        onToggleItemPaid={onToggleItemPaid}
        lang={lang}
        currentDay={currentDay}
        onCurrentDayChange={onCurrentDayChange}
      />

      {/* Predictive Early Depletion Alerts */}
      <PredictiveDepletionAlerts
        currentBudget={currentBudget}
        lang={lang}
        showHealthyBanner
        onTransferBetweenEnvelopes={onTransferBetweenEnvelopes}
        onAdvanceWeeklyFoodBudget={onAdvanceWeeklyFoodBudget}
        onOpenTransferModal={onOpenTransferForTarget || onOpenTransferForItem}
        onOpenPaydayDistribution={onOpenPaydayDistribution}
      />

      {/* Budget Distribution & 50/30/20 Switcher */}
      <BudgetModeSwitch
        currentBudget={currentBudget}
        categoriesMeta={categoriesMeta}
        mode={distributionMode}
        onModeChange={onDistributionModeChange}
        onToggleItemPaid={onToggleItemPaid}
        onOpenEditItem={onOpenEditItem}
        onDeleteItem={onDeleteItem}
        onOpenPaydayDistribution={onOpenPaydayDistribution}
        lang={lang}
        currentDay={currentDay}
      />

      {/* Zero-based Budget Adjustment Notification if not balanced */}
      {!isBalanced && (
        <div className="p-4 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/40 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm shadow-2xs">
          <div className="flex items-start gap-2.5">
            <TrendingUp className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold text-amber-900 dark:text-amber-200">
                {diff > 0
                  ? t.surplusAlert.replace('{amount}', formatMAD(diff, lang))
                  : t.deficitAlert.replace('{amount}', formatMAD(Math.abs(diff), lang))}
              </div>
              <div className="text-xs text-amber-700 dark:text-amber-300 mt-0.5">
                {t.zeroBasedAdvice}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onOpenPaydayDistribution && (
              <button
                type="button"
                onClick={onOpenPaydayDistribution}
                className="px-3.5 py-1.5 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
              >
                {lang === 'ar' ? 'موازنة ذكية 50/30/20' : 'Équilibrer 50/30/20'}
              </button>
            )}
            {diff > 0 && (
              <button
                type="button"
                onClick={onAutoBalanceBuffer}
                className="px-3.5 py-1.5 text-xs font-semibold text-amber-900 dark:text-amber-100 bg-amber-200/70 hover:bg-amber-300 dark:bg-amber-800/60 dark:hover:bg-amber-800 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
              >
                {t.autoBalanceButton}
              </button>
            )}
          </div>
        </div>
      )}

      {/* User Request: عندما يستنفذ مبلغ ظرف معين يتم خصم المصاريف الزائدة من ظرف التوفير مباشرة */}
      {deficitReport.totalDeficitCoveredFromSavings > 0 && (
        <div className="p-4 bg-gradient-to-r from-emerald-950 via-teal-950 to-slate-900 border-2 border-emerald-500/70 text-white rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-md animate-in fade-in">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="font-extrabold text-emerald-200 text-sm flex items-center gap-1.5">
                <span>{lang === 'ar' ? 'درع الأمان التلقائي: تغطية العجز من ظرف التوفير' : 'Bouclier de Sécurité : Déficit Couvert'}</span>
                <span className="text-[10px] bg-emerald-500/30 text-emerald-200 px-2 py-0.5 rounded-full border border-emerald-400/40">
                  {lang === 'ar' ? 'خصم تلقائي نشط' : 'Actif'}
                </span>
              </div>
              <p className="text-xs text-neutral-300 mt-0.5">
                {lang === 'ar'
                  ? `تم استيعاب وخصم ما مجموعه ${formatMAD(deficitReport.totalDeficitCoveredFromSavings, lang)} تلقائياً من ظرف التوفير (شياطة الاحتياط) لحماية توازن ميزانية الأخ فهد وتغطية عجز الأظرفة المستنفذة.`
                  : `Un total de ${formatMAD(deficitReport.totalDeficitCoveredFromSavings, lang)} a été prélevé sur l’épargne pour couvrir les enveloppes épuisées.`}
              </p>
            </div>
          </div>
          {deficitReport.savingsItem && (
            <div className="bg-white/10 px-3.5 py-2 rounded-xl text-end shrink-0 border border-white/10">
              <span className="text-[10px] text-neutral-400 block">{lang === 'ar' ? 'الرصيد الفعلي المتبقي للتوفير' : 'Épargne effective'}</span>
              <span className="font-mono font-black text-emerald-300 text-sm">
                {formatMAD(deficitReport.effectiveSavingsRemaining, lang)}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Direct Unlinked Expenses & Envelope Isolation Callout */}
      <div className="p-3.5 sm:p-4 rounded-2xl bg-sky-50/80 dark:bg-sky-950/25 border border-sky-200 dark:border-sky-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
        <div className="flex items-start gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-sky-100 dark:bg-sky-900/50 border border-sky-200 dark:border-sky-800 flex items-center justify-center shrink-0 text-sky-700 dark:text-sky-300">
            <ArrowLeftRight className="w-4 h-4" />
          </div>
          <div>
            <div className="font-bold text-sky-900 dark:text-sky-200">
              {lang === 'ar'
                ? 'استقلالية الأظرفة: لا يُقتطع أي ظرف إلا عند اختياره كمصدر للتمويل'
                : 'Enveloppes indépendantes : débitées uniquement si sélectionnées comme source'}
            </div>
            <p className="text-[11px] text-sky-700 dark:text-sky-300/90 mt-0.5">
              {openTotals.directUnlinkedCount > 0
                ? lang === 'ar'
                  ? `يوجد ${openTotals.directUnlinkedCount} مصاريف مباشرة من الحسابات بدون ظرف بقيمة ${formatMAD(openTotals.directUnlinkedSpent, lang)} دون المساس بالأظرفة.`
                  : `${openTotals.directUnlinkedCount} dépenses directes (${formatMAD(openTotals.directUnlinkedSpent, lang)}) enregistrées sans débiter d’enveloppe.`
                : lang === 'ar'
                ? 'يمكنك تسجيل أي مصروف مباشر من الحساب وتصنيفه بحرية (تغذية، أساسيات، كماليات، توفير، divers) دون إجبارية سحبه من ظرف.'
                : 'Vous pouvez enregistrer des dépenses directes par compte et nature libre sans toucher aux enveloppes.'}
            </p>
          </div>
        </div>
        {openTotals.directUnlinkedCount > 0 && (
          <div className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-sky-200 dark:border-sky-800 font-mono font-extrabold text-sky-700 dark:text-sky-300 shrink-0 tabular-nums">
            {formatMAD(openTotals.directUnlinkedSpent, lang)}
          </div>
        )}
      </div>

      {/* Envelope Categories Header & Realistic Controls */}
      <div className="bg-white dark:bg-[#111827] p-4 sm:p-5 rounded-3xl border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
            {t.envelopes}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {categoriesMeta.length}{' '}
            {lang === 'ar'
              ? 'أقسام ميزانية رئيسية · انقر على أي ظرف لفتحه أو طيه'
              : 'catégories · Cliquez sur une enveloppe pour l’ouvrir'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleOpenAll}
            className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5 text-teal-600 dark:text-emerald-400" />
            <span>{lang === 'ar' ? 'فتح الكل' : 'Ouvrir tout'}</span>
          </button>

          <button
            type="button"
            onClick={handleCloseAll}
            className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <EyeOff className="w-3.5 h-3.5 text-slate-500" />
            <span>{lang === 'ar' ? 'طي الكل' : 'Fermer tout'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              playTapSound();
              setShowProgressTracker((prev) => !prev);
            }}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer ${
              showProgressTracker
                ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200'
            }`}
          >
            <Activity className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>{lang === 'ar' ? 'شريط التقدم التفاعلي' : 'Barres de progression'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              playTapSound();
              setShowRechartsDistribution((prev) => !prev);
            }}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer ${
              showRechartsDistribution
                ? 'bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800'
                : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200'
            }`}
          >
            <PieChart className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
            <span>{lang === 'ar' ? 'مبيان الأظرفة (Recharts)' : 'Graphique Recharts'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenAddCustomEnvelope}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 rounded-xl border border-emerald-200 dark:border-emerald-800/40 transition-colors cursor-pointer"
          >
            <FolderPlus className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>{t.addCustomEnvelope}</span>
          </button>
        </div>
      </div>

      {/* Quick Envelope Filter & Search Bar */}
      <div className="bg-white dark:bg-[#111827] p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="relative flex-1 max-w-xs">
          <Search className={`w-3.5 h-3.5 text-slate-400 absolute top-2.5 ${lang === 'ar' ? 'right-3' : 'left-3'}`} />
          <input
            type="text"
            value={envelopeSearch}
            onChange={(e) => setEnvelopeSearch(e.target.value)}
            placeholder={lang === 'ar' ? 'ابحث عن ظرف...' : 'Filtrer les enveloppes...'}
            className={`w-full h-9 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-teal-500 ${
              lang === 'ar' ? 'pr-8 pl-8' : 'pl-8 pr-8'
            }`}
          />
          {envelopeSearch && (
            <button
              type="button"
              onClick={() => setEnvelopeSearch('')}
              aria-label={lang === 'ar' ? 'مسح البحث' : 'Effacer'}
              className={`absolute top-2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 p-0.5 cursor-pointer ${
                lang === 'ar' ? 'left-2.5' : 'right-2.5'
              }`}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {(
            [
              { id: 'all', label: lang === 'ar' ? 'الكل' : 'Tous' },
              { id: 'unpaid', label: lang === 'ar' ? 'غير مؤداة' : 'Non payées' },
              { id: 'near_limit', label: lang === 'ar' ? 'قاربت النفاد (≥80%)' : 'Proche limite' },
              { id: 'over', label: lang === 'ar' ? 'متجاوزة السقف' : 'Dépassées' },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setEnvelopeFilter(f.id)}
              className={`min-h-[34px] px-3 py-1 rounded-xl text-[11px] font-bold whitespace-nowrap cursor-pointer transition-colors ${
                envelopeFilter === f.id
                  ? 'bg-[#0F766E] text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Interactive Envelope Progress Bars Tracker (Spent vs AllocatedAmount) */}
      {showProgressTracker && (
        <EnvelopesProgressTracker
          items={visibleFilteredItems}
          expenses={expenses}
          categoriesMeta={categoriesMeta}
          lang={lang}
          onOpenAddExpenseForItem={onOpenAddExpenseForItem}
          onOpenEditItem={onOpenEditItem}
          onOpenTransferForItem={onOpenTransferForItem || onOpenAddExpenseForItem}
          onFocusEnvelopeCard={handleFocusEnvelopeCard}
        />
      )}

      {/* Recharts Envelope Expenses Distribution Chart */}
      {showRechartsDistribution && (
        <CurrentMonthEnvelopesRechartsChart
          budget={currentBudget}
          categoriesMeta={categoriesMeta}
          lang={lang}
          collapsible
          defaultExpanded
        />
      )}

      {/* Spending Indicator Legend (<50% Green, 50-80% Orange, >80% Red) */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 text-[11px]">
        <span className="font-bold text-slate-600 dark:text-slate-300">
          {lang === 'ar' ? 'مؤشر الإنفاق:' : 'Indicateur de dépense :'}
        </span>
        <div className="flex flex-wrap items-center gap-3 font-semibold">
          <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 dark:bg-emerald-500 shrink-0" />
            <span>{lang === 'ar' ? 'تحت 50% (آمن)' : '< 50% (Sûr)'}</span>
          </span>
          <span className="inline-flex items-center gap-1.5 text-orange-700 dark:text-orange-400">
            <span className="w-2.5 h-2.5 rounded-full bg-orange-500 dark:bg-orange-400 shrink-0" />
            <span>{lang === 'ar' ? '50–80% (متوسط)' : '50–80% (Modéré)'}</span>
          </span>
          <span className="inline-flex items-center gap-1.5 text-rose-700 dark:text-rose-400">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-600 dark:bg-rose-500 shrink-0" />
            <span>{lang === 'ar' ? 'فوق 80% (مرتفع / تجاوز)' : '> 80% (Critique)'}</span>
          </span>
        </div>
      </div>

      {/* Categories & Realistic Envelopes */}
      <div className="space-y-8">
        {(envelopeFilter !== 'all' || envelopeSearch.trim()) &&
          items.filter(itemMatchesFilter).length === 0 && (
            <div className="bg-white dark:bg-[#111827] rounded-3xl border border-slate-200 dark:border-slate-800 p-8 text-center space-y-3">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400">
                <Search className="w-5 h-5" />
              </div>
              <p className="text-sm font-bold text-slate-900 dark:text-white">
                {lang === 'ar' ? 'لا توجد أظرفة مطابقة لهذا البحث أو الفلتر' : 'Aucune enveloppe ne correspond à ce filtre'}
              </p>
              <button
                type="button"
                onClick={() => {
                  setEnvelopeFilter('all');
                  setEnvelopeSearch('');
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F766E] hover:bg-[#0D625B] text-white text-xs font-bold transition-colors cursor-pointer"
              >
                {lang === 'ar' ? 'إعادة ضبط الفلتر' : 'Réinitialiser les filtres'}
              </button>
            </div>
          )}

        {categoriesMeta.map((meta) => {
          const catKey = meta.key || meta.id;
          const details = getCategoryDetails(meta);
          const allCatItems = items.filter((item) => item.category === catKey);
          const catItems = allCatItems.filter(itemMatchesFilter);
          if ((envelopeFilter !== 'all' || envelopeSearch.trim()) && catItems.length === 0) {
            return null;
          }
          const allocated = calculateCategoryAllocated(items, catKey);
          const spent = calculateCategorySpent(items, expenses, catKey);
          const remaining = allocated - spent;
          const catProgress = getEnvelopeSpendingProgress(spent, allocated, lang);
          const pillarKey = mapEnvelopeCategoryTo503020Pillar(catKey);
          const pillarMetrics = summary503020.pillars[pillarKey];
          const catAllocatedPct = salary > 0 ? Math.round((allocated / salary) * 100) : 0;

          return (
            <section
              key={catKey}
              className="bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200 dark:border-neutral-800 overflow-hidden shadow-sm"
            >
              {/* Category Header */}
              <div className={`p-4 sm:p-5 border-b border-neutral-200 dark:border-neutral-800 ${meta.bgColor}`}>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className={`w-11 h-11 rounded-2xl flex items-center justify-center border shadow-xs ${details.badgeBg}`}>
                      {details.icon}
                    </div>
                    <div>
                      <h2 className="text-base sm:text-lg font-black text-neutral-900 dark:text-white flex flex-wrap items-center gap-2">
                        <span>{details.title}</span>
                        <span className="text-[11px] font-bold font-mono tabular-nums px-2 py-0.5 rounded-lg bg-white/80 dark:bg-neutral-800/80 border border-neutral-200/80 dark:border-neutral-700 text-neutral-700 dark:text-neutral-200">
                          {lang === 'ar'
                            ? `${catAllocatedPct}% من الأجرة / هدف ${pillarMetrics.targetPct}%`
                            : `${catAllocatedPct}% salaire / cible ${pillarMetrics.targetPct}%`}
                        </span>
                      </h2>
                      <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                        {details.subtitle}
                      </p>
                    </div>
                  </div>

                  {/* Envelope Financial Totals */}
                  <div className="flex items-center gap-4 text-left sm:text-right">
                    <div>
                      <div className="text-[11px] text-neutral-500 dark:text-neutral-400">{t.allocatedToEnvelopes}</div>
                      <div className="text-sm sm:text-base font-bold font-mono tabular-nums text-neutral-900 dark:text-white">
                        {formatMAD(allocated, lang)}
                      </div>
                    </div>
                    <div className="h-7 w-px bg-neutral-200 dark:bg-neutral-700" />
                    <div>
                      <div className="text-[11px] text-neutral-500 dark:text-neutral-400">{t.actualSpent}</div>
                      <div className="text-sm sm:text-base font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400">
                        {formatMAD(spent, lang)}
                      </div>
                    </div>
                    <div className="h-7 w-px bg-neutral-200 dark:bg-neutral-700" />
                    <div>
                      <div className="text-[11px] text-neutral-500 dark:text-neutral-400">{t.remainingInEnvelope}</div>
                      <div
                        className={`text-sm sm:text-base font-bold font-mono tabular-nums ${
                          remaining >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
                        }`}
                      >
                        {formatMAD(remaining, lang)}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Dynamic Category Spending Progress Bar */}
                <div className="mt-3.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <div className="flex items-center gap-1.5">
                      <span className={`font-mono font-black tabular-nums ${catProgress.textClass}`}>
                        {t.consumptionRate}: {catProgress.displayPct}%
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded-md border text-[10px] font-bold leading-none ${catProgress.badgeClass}`}
                      >
                        {catProgress.statusLabel}
                      </span>
                    </div>
                    <span className="font-mono tabular-nums text-neutral-600 dark:text-neutral-300">
                      {t.remainingInEnvelope}: {formatMAD(remaining, lang)}
                    </span>
                  </div>
                  <div
                    role="progressbar"
                    aria-valuenow={Math.min(100, catProgress.displayPct)}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label={details.title}
                    className="relative w-full h-2.5 bg-neutral-200 dark:bg-neutral-800 rounded-full overflow-hidden p-0.5"
                  >
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${catProgress.barBgClass}`}
                      style={{ width: `${catProgress.fillWidthPct}%` }}
                    />
                    <span
                      className="absolute inset-y-0 start-1/2 w-[1.5px] bg-neutral-500/35 dark:bg-white/25 pointer-events-none"
                      aria-hidden="true"
                    />
                    <span
                      className="absolute inset-y-0 start-[80%] w-[1.5px] bg-neutral-500/45 dark:bg-white/30 pointer-events-none"
                      aria-hidden="true"
                    />
                  </div>
                </div>
              </div>

              {/* Realistic Envelopes Grid in this category */}
              <div className="p-4 sm:p-5">
                {catItems.length === 0 ? (
                  <div className="p-8 text-center text-neutral-400 text-xs italic">
                    {t.noItemsInEnvelope}
                  </div>
                ) : (
                  <div className={`grid grid-cols-1 ${viewMode === 'desktop' ? 'md:grid-cols-2 xl:grid-cols-2' : ''} gap-4`}>
                    {catItems.map((item) => (
                      <RealisticEnvelopeCard
                        key={item.id}
                        item={item}
                        currentBudget={currentBudget}
                        isOpen={!!openEnvelopes[item.id]}
                        onToggleOpen={() => toggleEnvelopeOpen(item.id)}
                        onToggleItemPaid={onToggleItemPaid}
                        onOpenEditItem={onOpenEditItem}
                        onDeleteItem={onDeleteItem}
                        onOpenAddExpenseForItem={onOpenAddExpenseForItem}
                        onOpenTransferForItem={onOpenTransferForItem || onOpenAddExpenseForItem}
                        onOpenCoverDeficitForItem={onOpenTransferForTarget || onOpenTransferForItem}
                        onOpenWeeklyFoodView={onOpenWeeklyFoodView}
                        depletionForecast={depletionByItemId[item.id]}
                        lang={lang}
                        currentDay={currentDay}
                      />
                    ))}
                  </div>
                )}
              </div>

              {/* Category Footer: Add item button */}
              <div className="p-3.5 bg-neutral-50/70 dark:bg-neutral-900/50 border-t border-neutral-100 dark:border-neutral-800 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => onOpenAddItem(catKey)}
                  className="flex items-center gap-1.5 text-xs font-bold text-neutral-700 dark:text-neutral-300 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors py-1 px-3 rounded-xl hover:bg-neutral-100 dark:hover:bg-neutral-800"
                >
                  <Plus className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>{t.addNewItem} {details.title}</span>
                </button>
                <span className="text-[11px] text-neutral-400 font-mono">
                  {catItems.length} {t.itemsCount}
                </span>
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
};
