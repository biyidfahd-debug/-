import React, { useState, useEffect } from 'react';
import {
  Calendar,
  TrendingUp,
  BarChart3,
  CheckCircle2,
  ShieldCheck,
  Layers,
  ShoppingBag,
  Gauge,
  Flame,
  Zap,
  Scale,
  Landmark,
  Clock,
  Activity,
  ArrowRightLeft,
  Presentation,
  PiggyBank,
} from 'lucide-react';
import {
  MonthBudget,
  CategoryMeta,
  PaymentAccountSource,
  OPEN_EXPENSE_NATURES,
  OPEN_EXPENSE_NATURE_ORDER,
} from '../types/budget';
import {
  formatMAD,
  calculateCategoryAllocated,
  calculateTotalAllocated,
  calculateTotalSpent,
  getMonthId,
  resolveExpenseWeekNumber,
  getActiveFinancialWeek,
  getFinancialWeeks,
  getMonthLabel,
  getSoldeBreakdown,
  getFinancialCountdown,
  PAYMENT_ACCOUNT_ORDER,
  PAYMENT_ACCOUNT_META,
  parseDateStrLocal,
  computeWhiteDaysAndStreak,
  getMonthCycleBounds,
  formatToDateStr,
  isFoodExpense,
  resolveExpenseNature,
  calculateOpenClassificationTotals,
  getPreviousExistingMonthBudget,
  getBudgetTotalResources,
  getBudgetRemainingBalance,
} from '../utils/budgetUtils';
import { Language, TRANSLATIONS } from '../i18n/translations';
import { MonthlyExpensesCalendar } from './MonthlyExpensesCalendar';
import { playTapSound, playCoinChime } from '../services/audioService';
import { STORAGE_KEYS_NEW, loadStored, saveStored } from '../types/newFeatures';
import { SavingsSimulatorTool } from './tools/SavingsSimulatorTool';
import { AnnualCategoryRechartsCard } from './AnnualCategoryRechartsCard';
import { EnvelopesMonthComparisonTable } from './EnvelopesMonthComparisonTable';
import { CurrentMonthEnvelopesRechartsChart } from './CurrentMonthEnvelopesRechartsChart';
import { LastThreeMonthsRechartsChart } from './LastThreeMonthsRechartsChart';

interface AnnualAnalyticsViewProps {
  months: Record<string, MonthBudget>;
  currentBudget?: MonthBudget;
  categoriesMeta?: CategoryMeta[];
  currentYear: number;
  onSelectYear: (year: number) => void;
  onNavigateToMonth: (year: number, month: number) => void;
  onOpenPptReport?: () => void;
  lang: Language;
  onOpenAccountsModal?: () => void;
}

export const AnnualAnalyticsView: React.FC<AnnualAnalyticsViewProps> = ({
  months,
  currentBudget,
  categoriesMeta = [],
  currentYear,
  onSelectYear,
  onNavigateToMonth,
  onOpenPptReport,
  lang,
  onOpenAccountsModal,
}) => {
  const t = TRANSLATIONS[lang];
  const burnGradId = `burnAreaGrad-${React.useId().replace(/:/g, '')}`;
  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [hoveredMonth, setHoveredMonth] = useState<number | null>(null);
  const [activeChartTab, setActiveChartTab] = useState<
    | 'all'
    | 'last_3_months'
    | 'envelope_comparison'
    | 'curves_insights'
    | 'monthly_accounts'
    | 'advanced_kpis'
    | 'calendar'
    | 'donut'
    | 'bars'
    | 'weekly_total'
    | 'weekly'
    | 'health'
    | 'simulator'
  >('all');
  const [weeklyChartMonthId, setWeeklyChartMonthId] = useState<string>(currentBudget?.id || '');
  const [selectedWeekHover, setSelectedWeekHover] = useState<number | null>(null);
  const [selectedCurveDayIdx, setSelectedCurveDayIdx] = useState<number | null>(null);
  const [targetSavingsRate, setTargetSavingsRate] = useState<number>(() =>
    loadStored<number>(STORAGE_KEYS_NEW.targetSavingsRate, 20)
  );

  useEffect(() => {
    setSelectedYear(currentYear);
  }, [currentYear]);

  useEffect(() => {
    if (currentBudget?.id) {
      setWeeklyChartMonthId(currentBudget.id);
    }
  }, [currentBudget?.id]);

  // Build data for all 12 months of the selected year using 3-axis open classification logic
  const yearMonthsData = Array.from({ length: 12 }, (_, i) => {
    const monthNum = i + 1;
    const monthId = getMonthId(selectedYear, monthNum);
    const budget = months[monthId];

    if (!budget) {
      return {
        monthNum,
        monthName: t.monthsList[i],
        hasData: false,
        salary: 0,
        essentialsAllocated: 0,
        occasionsAllocated: 0,
        debtsAllocated: 0,
        foodSpent: 0,
        essentialsOnlySpent: 0,
        essentialsSpent: 0,
        occasionsOnlySpent: 0,
        diversSpent: 0,
        customOpenSpent: 0,
        occasionsSpent: 0,
        debtsSpent: 0,
        fromEnvelopesSpent: 0,
        directUnlinkedSpent: 0,
        byAccount: { especes: 0, cih: 0, attijari: 0 } as Record<PaymentAccountSource, number>,
        totalAllocated: 0,
        totalSpent: 0,
        savingsBuffer: 0,
        surplusActual: 0,
        isZeroBased: false,
        savingsRate: 0,
        variance: 0,
        daysInMonth: 30,
        dailyBurnRate: 0,
        safeDailyCeiling: 0,
      };
    }

    const essentialsAllocated = calculateCategoryAllocated(budget.items, 'essentials');
    const occasionsAllocated = calculateCategoryAllocated(budget.items, 'occasions_luxuries');
    const debtsAllocated = calculateCategoryAllocated(budget.items, 'debts_savings');

    const openTotals = calculateOpenClassificationTotals(budget, categoriesMeta, lang);
    const foodSpent = openTotals.byNature.food?.amount || 0;
    const essentialsOnlySpent = openTotals.byNature.essentials?.amount || 0;
    const essentialsSpent = foodSpent + essentialsOnlySpent;
    const occasionsOnlySpent = openTotals.byNature.occasions_luxuries?.amount || 0;
    const diversSpent = openTotals.byNature.divers?.amount || 0;
    const customOpenSpent = Object.entries(openTotals.byNature)
      .filter(([k]) => !(OPEN_EXPENSE_NATURE_ORDER as readonly string[]).includes(k))
      .reduce((s, [, v]) => s + v.amount, 0);
    const occasionsSpent = occasionsOnlySpent + diversSpent + customOpenSpent;
    const debtsSpent = openTotals.byNature.debts_savings?.amount || 0;

    const byAccount: Record<PaymentAccountSource, number> = { especes: 0, cih: 0, attijari: 0 };
    budget.expenses.forEach((exp) => {
      const src: PaymentAccountSource =
        exp.paymentSource === 'cih' || exp.paymentSource === 'attijari' || exp.paymentSource === 'especes'
          ? exp.paymentSource
          : 'especes';
      byAccount[src] += Number(exp.amount) || 0;
    });

    const totalAllocated = calculateTotalAllocated(budget.items);
    const totalSpent = calculateTotalSpent(budget.expenses);

    const totalResources = getBudgetTotalResources(budget);
    const savingsItem = budget.items.find(
      (it) => it.name.includes('شياطة') || it.name.includes('ادخار') || it.name.toLowerCase().includes('épargne')
    );
    const savingsBuffer = savingsItem ? savingsItem.allocatedAmount : Math.max(0, totalResources - totalAllocated);
    const surplusActual = Math.max(0, totalResources - totalSpent);
    const isZeroBased = Math.abs(totalResources - totalAllocated) < 0.05;

    const savingsRate = totalResources > 0 ? Math.max(0, Math.round(((totalResources - totalSpent) / totalResources) * 100)) : 0;
    const variance = Number((totalResources - totalSpent).toFixed(2));
    const daysInMonth = new Date(selectedYear, monthNum, 0).getDate();
    const dailyBurnRate = Math.round(totalSpent / Math.max(1, daysInMonth));
    const safeDailyCeiling = Math.round(totalResources / Math.max(1, daysInMonth));

    return {
      monthNum,
      monthName: t.monthsList[i],
      hasData: true,
      salary: totalResources,
      essentialsAllocated,
      occasionsAllocated,
      debtsAllocated,
      foodSpent,
      essentialsOnlySpent,
      essentialsSpent,
      occasionsOnlySpent,
      diversSpent,
      customOpenSpent,
      occasionsSpent,
      debtsSpent,
      fromEnvelopesSpent: openTotals.fromEnvelopesSpent,
      directUnlinkedSpent: openTotals.directUnlinkedSpent,
      byAccount,
      totalAllocated,
      totalSpent,
      savingsBuffer,
      surplusActual,
      isZeroBased,
      savingsRate,
      variance,
      daysInMonth,
      dailyBurnRate,
      safeDailyCeiling,
    };
  });

  const activeMonths = yearMonthsData.filter((m) => m.hasData);
  const totalAnnualSalary = activeMonths.reduce((sum, m) => sum + m.salary, 0);
  const totalAnnualAllocated = activeMonths.reduce((sum, m) => sum + m.totalAllocated, 0);
  const totalAnnualSpent = activeMonths.reduce((sum, m) => sum + m.totalSpent, 0);
  const totalAnnualSavings = activeMonths.reduce((sum, m) => sum + m.savingsBuffer, 0);
  const totalCumulativeSurplus = activeMonths.reduce((sum, m) => sum + m.variance, 0);

  const totalAnnualFoodSpent = activeMonths.reduce((sum, m) => sum + m.foodSpent, 0);
  const totalAnnualEssentialsOnlySpent = activeMonths.reduce((sum, m) => sum + m.essentialsOnlySpent, 0);
  const totalAnnualOccasionsOnlySpent = activeMonths.reduce((sum, m) => sum + m.occasionsOnlySpent, 0);
  const totalAnnualDiversSpent = activeMonths.reduce((sum, m) => sum + m.diversSpent, 0);
  const totalAnnualCustomSpent = activeMonths.reduce((sum, m) => sum + m.customOpenSpent, 0);
  const totalAnnualFromEnvelopes = activeMonths.reduce((sum, m) => sum + m.fromEnvelopesSpent, 0);

  const averageSavingsRate = activeMonths.length > 0
    ? Math.round(activeMonths.reduce((sum, m) => sum + m.savingsRate, 0) / activeMonths.length)
    : 0;

  const averageDailyBurn = activeMonths.length > 0
    ? Math.round(activeMonths.reduce((sum, m) => sum + m.dailyBurnRate, 0) / activeMonths.length)
    : 0;

  const avgMonthlyEssentials = activeMonths.length > 0
    ? Math.round(
        activeMonths.reduce(
          (sum, m) => sum + (m.totalSpent > 0 ? m.essentialsSpent : m.essentialsAllocated),
          0
        ) / activeMonths.length
      )
    : 3000;

  const runwayMonths = avgMonthlyEssentials > 0 ? Number((totalAnnualSavings / avgMonthlyEssentials).toFixed(1)) : 0;
  const runwayDays = Math.round(runwayMonths * 30);

  const totalEssentials = activeMonths.reduce((sum, m) => sum + m.essentialsAllocated, 0);
  const totalOccasions = activeMonths.reduce((sum, m) => sum + m.occasionsAllocated, 0);

  const essentialsRatio = totalAnnualAllocated > 0 ? Math.round((totalEssentials / totalAnnualAllocated) * 100) : 0;
  const occasionsRatio = totalAnnualAllocated > 0 ? Math.round((totalOccasions / totalAnnualAllocated) * 100) : 0;
  const debtsRatio = totalAnnualAllocated > 0 ? Math.max(0, 100 - essentialsRatio - occasionsRatio) : 0;

  // Actual Open 50/30/20 Ratios (Food+Essentials vs Luxuries+Divers vs Debts+Savings)
  const totalAnnualNeedsSpent = totalAnnualFoodSpent + totalAnnualEssentialsOnlySpent;
  const totalAnnualWantsSpent = totalAnnualOccasionsOnlySpent + totalAnnualDiversSpent + totalAnnualCustomSpent;
  const actualNeedsRatio =
    totalAnnualSpent > 0 ? Math.round((totalAnnualNeedsSpent / totalAnnualSpent) * 100) : essentialsRatio;
  const actualWantsRatio =
    totalAnnualSpent > 0 ? Math.round((totalAnnualWantsSpent / totalAnnualSpent) * 100) : occasionsRatio;
  const actualSavingsRatio =
    totalAnnualSpent > 0 ? Math.max(0, 100 - actualNeedsRatio - actualWantsRatio) : debtsRatio;

  // Max salary for chart scale
  const maxMonthSalary = Math.max(...activeMonths.map((m) => Math.max(m.salary, m.totalSpent)), 6000);

  // Target budget for weekly & monthly charts (defaults to active currentBudget, or selected month in year)
  const fallbackYearBudget = activeMonths.length > 0 ? months[getMonthId(selectedYear, activeMonths[0].monthNum)] : undefined;
  const currentCalMonth = new Date().getMonth() + 1;
  const targetBudget =
    currentBudget ||
    months[getMonthId(selectedYear, currentCalMonth)] ||
    fallbackYearBudget;
  const selectedWeeklyCandidate = weeklyChartMonthId ? months[weeklyChartMonthId] : undefined;
  const weeklyChartBudget =
    (selectedWeeklyCandidate && selectedWeeklyCandidate.year === selectedYear ? selectedWeeklyCandidate : undefined) ||
    (targetBudget && targetBudget.year === selectedYear ? targetBudget : undefined) ||
    fallbackYearBudget ||
    targetBudget;

  const weeklyFoodItem = weeklyChartBudget?.items.find((i) => i.isWeeklyFood || i.name.includes('التغذية') || i.name.toLowerCase().includes('alimentation'));
  const weeklyFoodAllocation = weeklyFoodItem?.weeklyAllocation || [500, 500, 500, 500];

  const weeklyExpenses = [1, 2, 3, 4].map((wk) => {
    if (!weeklyChartBudget) return { weekNum: wk, allocated: 500, spent: 0, ratio: 0 };
    const spent = weeklyChartBudget.expenses
      .filter((e) => {
        if (!isFoodExpense(e, weeklyFoodItem, weeklyChartBudget.items)) return false;
        const resolvedWk = e.weekNumber || resolveExpenseWeekNumber(e.date, weeklyChartBudget);
        return resolvedWk === wk;
      })
      .reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
    const allocated = weeklyFoodAllocation[wk - 1] || 500;
    const ratio = allocated > 0 ? Math.round((spent / allocated) * 100) : 0;
    return { weekNum: wk, allocated, spent, ratio };
  });

  // Total Expenses across ALL categories grouped by Financial Weeks (S1 - S4)
  const weeklyActiveInfo = weeklyChartBudget ? getActiveFinancialWeek(weeklyChartBudget, lang) : null;
  const weeklyFinancialRanges = weeklyChartBudget
    ? getFinancialWeeks(
        weeklyChartBudget.year,
        weeklyChartBudget.month,
        weeklyChartBudget.paydayStartDay || 1,
        lang,
        weeklyChartBudget.customWeeks,
        weeklyChartBudget.paydayCycleDirection
      )
    : [];
  const weeklyMonthTotalSpent = weeklyChartBudget ? calculateTotalSpent(weeklyChartBudget.expenses) : 0;
  const weeklyBenchmarkCeiling = weeklyChartBudget ? Math.round(getBudgetTotalResources(weeklyChartBudget) / 4) : 1250;

  const weeklyTotalData = [1, 2, 3, 4].map((wk) => {
    const rangeInfo = weeklyFinancialRanges.find((r) => r.weekNumber === wk);
    const isActiveWeek = weeklyActiveInfo?.activeWeek.weekNumber === wk;
    if (!weeklyChartBudget) {
      return {
        weekNum: wk,
        label: lang === 'ar' ? `الأسبوع ${wk}` : `Semaine ${wk}`,
        daysCount: 7,
        isActiveWeek,
        totalSpent: 0,
        foodSpent: 0,
        essentialsOnlySpent: 0,
        essentialsSpent: 0,
        occasionsSpent: 0,
        debtsSpent: 0,
        otherSpent: 0,
        fromEnvelopesSpent: 0,
        directSpent: 0,
        fixedSpent: 0,
        variableSpent: 0,
        count: 0,
        sharePercent: 0,
        dailyAverage: 0,
        vsBenchmarkDiff: 0,
      };
    }

    const wkExpenses = weeklyChartBudget.expenses.filter((e) => {
      const resolvedWk = e.weekNumber || resolveExpenseWeekNumber(e.date, weeklyChartBudget);
      return resolvedWk === wk;
    });

    let totalSpent = 0;
    let foodSpent = 0;
    let essentialsOnlySpent = 0;
    let occasionsSpent = 0;
    let debtsSpent = 0;
    let otherSpent = 0;
    let fromEnvelopesSpent = 0;
    let directSpent = 0;
    let fixedSpent = 0;
    let variableSpent = 0;

    wkExpenses.forEach((e) => {
      const amt = e.amount || 0;
      totalSpent += amt;
      if (e.itemId && e.itemId.trim() !== '') fromEnvelopesSpent += amt;
      else directSpent += amt;

      const item = weeklyChartBudget.items.find((it) => it.id === e.itemId);
      if (item?.expenseType === 'fixed') {
        fixedSpent += amt;
      } else {
        variableSpent += amt;
      }
      const nature = resolveExpenseNature(e, weeklyChartBudget.items);
      if (nature === 'food') {
        foodSpent += amt;
      } else if (nature === 'essentials') {
        essentialsOnlySpent += amt;
      } else if (nature === 'occasions_luxuries') {
        occasionsSpent += amt;
      } else if (nature === 'debts_savings') {
        debtsSpent += amt;
      } else {
        otherSpent += amt;
      }
    });

    const essentialsSpent = foodSpent + essentialsOnlySpent;
    const daysCount = rangeInfo?.daysCount || 7;
    const sharePercent = weeklyMonthTotalSpent > 0 ? Math.round((totalSpent / weeklyMonthTotalSpent) * 100) : 0;
    const dailyAverage = Math.round(totalSpent / Math.max(1, daysCount));
    const vsBenchmarkDiff = totalSpent - weeklyBenchmarkCeiling;

    return {
      weekNum: wk,
      label: rangeInfo?.label || (lang === 'ar' ? `الأسبوع ${wk}` : `Semaine ${wk}`),
      daysCount,
      isActiveWeek,
      totalSpent,
      foodSpent,
      essentialsOnlySpent,
      essentialsSpent,
      occasionsSpent,
      debtsSpent,
      otherSpent,
      fromEnvelopesSpent,
      directSpent,
      fixedSpent,
      variableSpent,
      count: wkExpenses.length,
      sharePercent,
      dailyAverage,
      vsBenchmarkDiff,
    };
  });

  const maxWeeklyTotalAmount = Math.max(
    ...weeklyTotalData.map((w) => w.totalSpent),
    weeklyBenchmarkCeiling,
    500
  );
  const peakWeekData = [...weeklyTotalData].sort((a, b) => b.totalSpent - a.totalSpent)[0];
  const lightestWeekData = [...weeklyTotalData].sort((a, b) => a.totalSpent - b.totalSpent)[0];

  // Calculate Health Index (0 - 100) using actual open ratios when spending exists
  const calculateHealthScore = () => {
    if (activeMonths.length === 0) return 0;
    let score = 50;
    const savingsRatio = totalAnnualSalary > 0 ? (totalAnnualSavings / totalAnnualSalary) * 100 : 0;
    const effectiveNeedsPct = totalAnnualSpent > 0 ? actualNeedsRatio : essentialsRatio;
    if (savingsRatio >= 15 || averageSavingsRate >= 15) score += 20;
    else if (savingsRatio >= 10 || averageSavingsRate >= 10) score += 15;
    else score += 5;

    if (effectiveNeedsPct <= 55) score += 15;
    else if (effectiveNeedsPct <= 65) score += 10;

    if (totalAnnualSpent <= totalAnnualSalary) score += 15;

    return Math.min(100, Math.max(0, score));
  };

  const healthScore = calculateHealthScore();

  const yearsSet = new Set<number>([
    2025,
    2026,
    2027,
    2028,
    2029,
    2030,
    currentYear,
    selectedYear,
    ...Object.values(months).map((m) => m.year),
  ]);
  const yearsList = Array.from(yearsSet).sort((a, b) => a - b);

  // Active month & accounts analytics payload
  const analysisBudget = weeklyChartBudget || currentBudget;
  const comparisonCurrentBudget = currentBudget || analysisBudget;
  const comparisonPreviousBudget = comparisonCurrentBudget
    ? getPreviousExistingMonthBudget(months, comparisonCurrentBudget.id)
    : null;
  const analysisCountdown = analysisBudget ? getFinancialCountdown(analysisBudget, lang) : null;
  const analysisMonthSpent = analysisBudget ? calculateTotalSpent(analysisBudget.expenses) : 0;
  const analysisTotalResources = analysisBudget ? getBudgetTotalResources(analysisBudget) : 0;
  const analysisMonthSolde = analysisBudget ? getBudgetRemainingBalance(analysisBudget) : 0;
  const analysisBreakdown = analysisBudget ? getSoldeBreakdown(analysisBudget, analysisMonthSolde) : null;
  const totalAccountsPositive = analysisBreakdown
    ? PAYMENT_ACCOUNT_ORDER.reduce((s, acc) => s + Math.max(0, analysisBreakdown[acc] || 0), 0)
    : 0;

  const accountStatsMap = (() => {
    const map: Record<PaymentAccountSource, { total: number; count: number }> = {
      especes: { total: 0, count: 0 },
      cih: { total: 0, count: 0 },
      attijari: { total: 0, count: 0 },
    };
    if (analysisBudget) {
      analysisBudget.expenses.forEach((exp) => {
        const src: PaymentAccountSource =
          exp.paymentSource === 'cih' || exp.paymentSource === 'attijari' || exp.paymentSource === 'especes'
            ? exp.paymentSource
            : 'especes';
        map[src].total += exp.amount || 0;
        map[src].count += 1;
      });
    }
    return map;
  })();

  const envelopeRanking = analysisBudget
    ? analysisBudget.items
        .map((item) => {
          const spent = analysisBudget.expenses
            .filter((e) => e.itemId === item.id)
            .reduce((s, e) => s + (e.amount || 0), 0);
          const ratio = item.allocatedAmount > 0 ? Math.round((spent / item.allocatedAmount) * 100) : spent > 0 ? 100 : 0;
          return {
            item,
            spent,
            remaining: item.allocatedAmount - spent,
            ratio,
          };
        })
        .filter((r) => r.item.allocatedAmount > 0 || r.spent > 0)
        .sort((a, b) => b.ratio - a.ratio || b.spent - a.spent)
    : [];

  const smartForecastStats = (() => {
    if (!analysisBudget || !analysisCountdown) return null;
    const totalDays = Math.max(1, analysisCountdown.totalDaysInMonth);
    const remainingDays = analysisCountdown.isPastMonth ? 0 : analysisCountdown.daysRemainingInMonth;
    const elapsedDays = analysisCountdown.isPastMonth
      ? totalDays
      : analysisCountdown.isFutureMonth
      ? 1
      : Math.max(1, totalDays - remainingDays);
    const actualDailyBurn = analysisMonthSpent / elapsedDays;
    const safeRemainingDaily = remainingDays > 0 ? analysisMonthSolde / remainingDays : analysisMonthSolde;
    const projectedEndSpend = analysisCountdown.isPastMonth ? analysisMonthSpent : actualDailyBurn * totalDays;
    const projectedVariance = analysisTotalResources - projectedEndSpend;

    let weekdaySpent = 0;
    let weekendSpent = 0;
    const dayTotals = [0, 0, 0, 0, 0, 0, 0];
    const dayCounts = [0, 0, 0, 0, 0, 0, 0];
    let fixedTotal = 0;
    let variableTotal = 0;
    let luxurySpent = 0;
    let topExpense = analysisBudget.expenses[0] || null;

    analysisBudget.expenses.forEach((exp) => {
      const amt = Number(exp.amount) || 0;
      if (!topExpense || amt > (Number(topExpense.amount) || 0)) topExpense = exp;
      const d = parseDateStrLocal(exp.date);
      const dow = Number.isFinite(d.getTime()) ? d.getDay() : 1;
      dayTotals[dow] += amt;
      dayCounts[dow] += 1;
      if (dow === 0 || dow === 6) weekendSpent += amt;
      else weekdaySpent += amt;

      const linkedItem = analysisBudget.items.find((it) => it.id === exp.itemId);
      if (linkedItem?.expenseType === 'fixed') fixedTotal += amt;
      else variableTotal += amt;
      if (resolveExpenseNature(exp, analysisBudget.items) === 'occasions_luxuries') luxurySpent += amt;
    });

    const peakDow = dayTotals.reduce((bestIdx, val, idx, arr) => (val > arr[bestIdx] ? idx : bestIdx), 0);
    const dayNamesAr = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
    const dayNamesFr = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
    const dayShortAr = ['أحد', 'اثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'];
    const dayShortFr = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];

    // Build Cumulative Daily Burn vs Ideal Linear Budget Pace over current cycle
    const cycleBounds = getMonthCycleBounds(analysisBudget);
    const cycleStart = parseDateStrLocal(cycleBounds.startDate);
    const cycleEnd = parseDateStrLocal(cycleBounds.endDate);
    const dailyMap: Record<string, number> = {};
    analysisBudget.expenses.forEach((exp) => {
      const ds = exp.date;
      if (ds) dailyMap[ds] = (dailyMap[ds] || 0) + (Number(exp.amount) || 0);
    });

    const cycleSeries: Array<{
      idx: number;
      dateStr: string;
      dayNum: number;
      daySpent: number;
      cumulativeActual: number;
      idealPace: number;
    }> = [];
    const cursor = new Date(cycleStart);
    let runningSum = 0;
    const estTotalCycleDays = Math.max(
      1,
      Math.round((cycleEnd.getTime() - cycleStart.getTime()) / 86400000) + 1
    );
    let idxCounter = 0;
    while (cursor <= cycleEnd && cycleSeries.length < 35) {
      const ds = formatToDateStr(cursor);
      const daySpent = dailyMap[ds] || 0;
      runningSum += daySpent;
      idxCounter += 1;
      const idealPace = (analysisTotalResources / estTotalCycleDays) * idxCounter;
      cycleSeries.push({
        idx: idxCounter,
        dateStr: ds,
        dayNum: cursor.getDate(),
        daySpent,
        cumulativeActual: runningSum,
        idealPace,
      });
      cursor.setDate(cursor.getDate() + 1);
    }

    const txCount = analysisBudget.expenses.length;
    const avgTicket = txCount > 0 ? analysisMonthSpent / txCount : 0;

    return {
      elapsedDays,
      remainingDays,
      actualDailyBurn,
      safeRemainingDaily,
      projectedEndSpend,
      projectedVariance,
      weekdaySpent,
      weekendSpent,
      dayTotals,
      dayCounts,
      dayNamesAr,
      dayNamesFr,
      dayShortAr,
      dayShortFr,
      peakDayName: lang === 'ar' ? dayNamesAr[peakDow] : dayNamesFr[peakDow],
      peakDayAmount: dayTotals[peakDow],
      fixedTotal,
      variableTotal,
      luxurySpent,
      avgTicket,
      txCount,
      cycleSeries,
      topExpense,
    };
  })();

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12 animate-in fade-in duration-300">
      {/* Annual Header & Year Selector */}
      <div className="bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200/90 dark:border-neutral-800 p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold px-2.5 py-0.5 rounded-md bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-emerald-300 border border-teal-200 dark:border-teal-800">
                {lang === 'ar' ? 'التحليلات والمبيانات البيانية' : 'Analyses & Graphiques'}
              </span>
              <span className="text-xs text-neutral-400 font-mono">
                {activeMonths.length} {t.recordedMonths}
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-neutral-900 dark:text-white mt-1 flex items-center gap-2">
              <TrendingUp className="w-6 h-6 text-emerald-600" />
              <span>{lang === 'ar' ? `المبيانات التحليلية لسنة ${selectedYear}` : `Graphiques Analytiques ${selectedYear}`}</span>
            </h1>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
              {lang === 'ar'
                ? 'رؤية بصرية شاملة لتوزيع الأظرفة، تطور المصاريف الشهرية، ونسبة التوفير للأخ فهد'
                : 'Vue d’ensemble visuelle de la répartition des enveloppes et de l’épargne'}
            </p>
          </div>

          {/* Year selector pills */}
          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            <div className="flex items-center gap-1.5 p-1 bg-neutral-100 dark:bg-neutral-800 rounded-2xl border border-neutral-200/80 dark:border-neutral-700/80">
              {yearsList.map((yr) => (
                <button
                  type="button"
                  key={yr}
                  onClick={() => {
                    setSelectedYear(yr);
                    onSelectYear(yr);
                  }}
                  className={`px-3 py-1.5 text-xs font-mono font-bold rounded-xl transition-all cursor-pointer ${
                    selectedYear === yr
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                  }`}
                >
                  {yr}
                </button>
              ))}
            </div>
            {onOpenPptReport && (
              <button
                type="button"
                onClick={() => {
                  playTapSound();
                  onOpenPptReport();
                }}
                className="px-3.5 py-2 rounded-2xl bg-orange-50 dark:bg-orange-950/50 border border-orange-200 dark:border-orange-800 hover:bg-orange-100 text-orange-800 dark:text-orange-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Presentation className="w-4 h-4" />
                <span>{lang === 'ar' ? 'عرض PowerPoint' : 'Export PPT'}</span>
              </button>
            )}
          </div>
        </div>

        {/* 4 Annual KPI Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-6 pt-5 border-t border-neutral-100 dark:border-neutral-800">
          <div className="p-3.5 bg-neutral-50 dark:bg-neutral-800/60 rounded-2xl border border-neutral-200/80 dark:border-neutral-700/60">
            <div className="text-xs text-neutral-500 dark:text-neutral-400 font-medium">{t.annualIncome} {selectedYear}</div>
            <div className="text-base sm:text-lg font-black font-mono tabular-nums text-neutral-900 dark:text-white mt-1">
              {formatMAD(totalAnnualSalary, lang)}
            </div>
            <div className="text-[11px] text-neutral-400 mt-0.5">{activeMonths.length} {t.recordedMonths}</div>
          </div>

          <div className="p-3.5 bg-emerald-50/70 dark:bg-emerald-950/20 rounded-2xl border border-emerald-200 dark:border-emerald-800/50">
            <div className="text-xs text-emerald-800 dark:text-emerald-300 font-medium">{t.annualAllocated}</div>
            <div className="text-base sm:text-lg font-black font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">
              {formatMAD(totalAnnualAllocated, lang)}
            </div>
            <div className="text-[11px] text-emerald-600/80 dark:text-emerald-400/80 mt-0.5">{t.allocatedEnvelopeSystem}</div>
          </div>

          <div className="p-3.5 bg-amber-50/70 dark:bg-amber-950/20 rounded-2xl border border-amber-200 dark:border-amber-800/50">
            <div className="text-xs text-amber-800 dark:text-amber-300 font-medium">{t.annualSpent}</div>
            <div className="text-base sm:text-lg font-black font-mono tabular-nums text-amber-600 dark:text-amber-400 mt-1">
              {formatMAD(totalAnnualSpent, lang)}
            </div>
            <div className="text-[11px] text-amber-600/80 dark:text-amber-400/80 mt-0.5">{t.totalBillsAndGroceries}</div>
          </div>

          <div className="p-3.5 bg-teal-50/70 dark:bg-teal-950/20 rounded-2xl border border-teal-200 dark:border-teal-800/50">
            <div className="text-xs text-teal-800 dark:text-teal-300 font-medium">{t.annualSavings}</div>
            <div className="text-base sm:text-lg font-black font-mono tabular-nums text-teal-700 dark:text-teal-400 mt-1">
              {formatMAD(totalAnnualSavings, lang)}
            </div>
            <div className="text-[11px] text-teal-600/80 dark:text-teal-400/80 mt-0.5">{t.surplusAccumulation}</div>
          </div>
        </div>
      </div>

      {/* Navigation Filter Tabs for Charts */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        <button
          type="button"
          onClick={() => setActiveChartTab('all')}
          className={`px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
            activeChartTab === 'all'
              ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 shadow-xs'
              : 'bg-white dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 border border-neutral-200 dark:border-neutral-700'
          }`}
        >
          {lang === 'ar' ? 'جميع التحليلات والتقويم' : 'Toutes les analyses'}
        </button>
        <button
          type="button"
          onClick={() => setActiveChartTab('simulator')}
          className={`px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-all flex items-center gap-1.5 cursor-pointer ${
            activeChartTab === 'simulator'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
          }`}
        >
          <PiggyBank className="w-3.5 h-3.5" />
          <span>{lang === 'ar' ? 'محاكي المدخرات السنوية' : 'Simulateur d’épargne'}</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveChartTab('curves_insights')}
          className={`px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-all flex items-center gap-1.5 cursor-pointer ${
            activeChartTab === 'curves_insights'
              ? 'bg-teal-700 text-white shadow-xs'
              : 'bg-white dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 border border-neutral-200 dark:border-neutral-700'
          }`}
        >
          <TrendingUp className="w-3.5 h-3.5" />
          <span>{lang === 'ar' ? '📈 المنحنيات ومؤشرات الذروة' : '📈 Courbes & Habitudes'}</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveChartTab('monthly_accounts')}
          className={`px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-all flex items-center gap-1.5 cursor-pointer ${
            activeChartTab === 'monthly_accounts'
              ? 'bg-teal-700 text-white shadow-xs'
              : 'bg-white dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 border border-neutral-200 dark:border-neutral-700'
          }`}
        >
          <Activity className="w-3.5 h-3.5" />
          <span>{lang === 'ar' ? 'التحليل الذكي والحسابات' : 'Comptes & Diagnostic'}</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveChartTab('advanced_kpis')}
          className={`px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-all flex items-center gap-1.5 cursor-pointer ${
            activeChartTab === 'advanced_kpis'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'bg-white dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 border border-neutral-200 dark:border-neutral-700'
          }`}
        >
          <Gauge className="w-3.5 h-3.5" />
          <span>{lang === 'ar' ? '⚡ المؤشرات البيانية الجديدة' : '⚡ Nouveaux Indicateurs'}</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveChartTab('calendar')}
          className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
            activeChartTab === 'calendar'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'bg-white dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 border border-neutral-200 dark:border-neutral-700'
          }`}
        >
          <Calendar className="w-3.5 h-3.5" />
          <span>{lang === 'ar' ? '📅 تقويم المصاريف اليومية' : '📅 Calendrier Quotidien'}</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveChartTab('last_3_months')}
          className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
            activeChartTab === 'last_3_months'
              ? 'bg-sky-600 text-white shadow-xs'
              : 'bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800'
          }`}
        >
          <TrendingUp className="w-3.5 h-3.5" />
          <span>{lang === 'ar' ? '📈 تطور آخر 3 أشهر (Recharts)' : '📈 Évolution 3 derniers mois'}</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveChartTab('envelope_comparison')}
          className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
            activeChartTab === 'envelope_comparison'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          <span>{lang === 'ar' ? '📋 مقارنة الأظرفة (الشهر الحالي vs السابق)' : '📋 Comparatif Enveloppes (M vs M-1)'}</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveChartTab('donut')}
          className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeChartTab === 'donut'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'bg-white dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 border border-neutral-200 dark:border-neutral-700'
          }`}
        >
          {lang === 'ar' ? '1. توزيع المصاريف حسب الفئات' : '1. Répartition par Catégories'}
        </button>
        <button
          type="button"
          onClick={() => setActiveChartTab('bars')}
          className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeChartTab === 'bars'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'bg-white dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 border border-neutral-200 dark:border-neutral-700'
          }`}
        >
          {lang === 'ar' ? '2. مبيان المقارنة الشهري' : '2. Comparaison Mensuelle'}
        </button>
        <button
          type="button"
          onClick={() => setActiveChartTab('weekly_total')}
          className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
            activeChartTab === 'weekly_total'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'bg-white dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 border border-neutral-200 dark:border-neutral-700'
          }`}
        >
          <BarChart3 className="w-3.5 h-3.5" />
          <span>{lang === 'ar' ? '📊 مبيان المصاريف الكلية حسب الأسابيع' : '📊 Total Dépenses / Semaine'}</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveChartTab('weekly')}
          className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
            activeChartTab === 'weekly'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'bg-white dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 border border-neutral-200 dark:border-neutral-700'
          }`}
        >
          {lang === 'ar' ? '3. مبيان أسابيع التغذية' : '3. Alimentation Hebdo'}
        </button>
        <button
          type="button"
          onClick={() => setActiveChartTab('health')}
          className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
            activeChartTab === 'health'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'bg-white dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 border border-neutral-200 dark:border-neutral-700'
          }`}
        >
          {lang === 'ar' ? '4. مؤشر الصحة المالية' : '4. Score Santé'}
        </button>
      </div>

      {/* ========================================================================= */}
      {/* INTERACTIVE YEAR-END SAVINGS SIMULATOR SECTION                            */}
      {/* ========================================================================= */}
      {(activeChartTab === 'simulator' || activeChartTab === 'all') && analysisBudget && (
        <SavingsSimulatorTool
          currentBudget={analysisBudget}
          allMonths={months}
          categoriesMeta={categoriesMeta}
          lang={lang}
          onNotify={() => {
            setTargetSavingsRate(loadStored<number>(STORAGE_KEYS_NEW.targetSavingsRate, 20));
          }}
        />
      )}

      {/* ========================================================================= */}
      {/* NEW SECTION: CUMULATIVE BURN CURVE, WEEKDAY HEAT BAR CHART & STRUCTURE KPIs */}
      {/* ========================================================================= */}
      {(activeChartTab === 'all' || activeChartTab === 'curves_insights') && analysisBudget && smartForecastStats && (
        <div className="bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200/90 dark:border-neutral-800 p-5 sm:p-7 shadow-sm space-y-6 animate-in fade-in">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-neutral-100 dark:border-neutral-800 pb-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-teal-700 to-emerald-500 text-white flex items-center justify-center shrink-0">
                <TrendingUp className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base sm:text-lg font-black text-neutral-900 dark:text-white">
                  {lang === 'ar'
                    ? 'منحنى الاستهلاك التراكمي وأنماط الأسبوع والمؤشرات الهيكلية'
                    : 'Courbe de Dépense Cumulée, Profil Hebdo & Indicateurs'}
                </h3>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                  {getMonthLabel(analysisBudget.year, analysisBudget.month, lang)} ·{' '}
                  {lang === 'ar'
                    ? 'مقارنة الصرف الفعلي يومياً بالمسار المثالي وتوزيع أيام الأسبوع ونسبة الثابت مقابل المتغير'
                    : 'Comparaison trajectoire réelle vs idéale, profil hebdomadaire et structure'}
                </p>
              </div>
            </div>

            {/* Configurable Target Savings Rate Quick Selector */}
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-neutral-500 dark:text-neutral-400 font-bold">
                {lang === 'ar' ? 'هدف الادخار:' : 'Cible épargne :'}
              </span>
              {[10, 15, 20, 25, 30].map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() => {
                    playCoinChime();
                    setTargetSavingsRate(pct);
                    saveStored(STORAGE_KEYS_NEW.targetSavingsRate, pct);
                  }}
                  className={`px-2.5 py-1 rounded-lg font-mono tabular-nums font-bold cursor-pointer border transition-colors ${
                    targetSavingsRate === pct
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-neutral-50 dark:bg-neutral-800 border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300'
                  }`}
                >
                  {pct}%
                </button>
              ))}
            </div>
          </div>

          {/* 1. SVG Cumulative Spend vs Ideal Linear Budget Pace Chart */}
          {(() => {
            const series = smartForecastStats.cycleSeries;
            const maxY = Math.max(
              analysisTotalResources,
              ...series.map((p) => p.cumulativeActual),
              1000
            );
            const svgW = 680;
            const svgH = 220;
            const padL = 52;
            const padR = 16;
            const padT = 18;
            const padB = 28;
            const plotW = svgW - padL - padR;
            const plotH = svgH - padT - padB;
            const count = Math.max(1, series.length - 1);

            const toX = (i: number) => padL + (series.length <= 1 ? plotW / 2 : (i / count) * plotW);
            const toY = (val: number) => padT + plotH - Math.min(1, Math.max(0, val / maxY)) * plotH;

            const idealPath = series
              .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(i).toFixed(1)} ${toY(p.idealPace).toFixed(1)}`)
              .join(' ');
            const actualPath = series
              .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(i).toFixed(1)} ${toY(p.cumulativeActual).toFixed(1)}`)
              .join(' ');
            const actualAreaPath =
              series.length > 0
                ? `${actualPath} L ${toX(series.length - 1).toFixed(1)} ${(padT + plotH).toFixed(1)} L ${toX(0).toFixed(1)} ${(padT + plotH).toFixed(1)} Z`
                : '';

            const elapsedPtIdx = Math.min(series.length - 1, Math.max(0, smartForecastStats.elapsedDays - 1));
            const inspectedIdx =
              selectedCurveDayIdx !== null && series[selectedCurveDayIdx] ? selectedCurveDayIdx : elapsedPtIdx;
            const inspectedPoint = series[inspectedIdx];
            const paceDiff = inspectedPoint ? inspectedPoint.idealPace - inspectedPoint.cumulativeActual : 0;
            const isAheadOfPace = paceDiff >= 0;

            return (
              <div className="p-4 sm:p-5 rounded-2xl bg-neutral-50 dark:bg-neutral-800/40 border border-neutral-200/80 dark:border-neutral-700/80 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs sm:text-sm font-extrabold text-neutral-900 dark:text-white flex items-center gap-2">
                      <Activity className="w-4 h-4 text-teal-600 dark:text-emerald-400" />
                      <span>
                        {lang === 'ar'
                          ? 'منحنى الصرف التراكمي مقابل المسار المثالي للشهر'
                          : 'Courbe cumulée réelle vs trajectoire idéale'}
                      </span>
                    </h4>
                    {inspectedPoint && (
                      <p className="text-[11px] font-mono tabular-nums text-neutral-600 dark:text-neutral-300 mt-0.5">
                        {inspectedPoint.dateStr} · {lang === 'ar' ? 'التراكمي:' : 'Cumulé :'}{' '}
                        <strong>{formatMAD(inspectedPoint.cumulativeActual, lang)}</strong> ·{' '}
                        {lang === 'ar' ? 'المثالي:' : 'Idéal :'}{' '}
                        <strong>{formatMAD(inspectedPoint.idealPace, lang)}</strong>
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono tabular-nums">
                    <span className="inline-flex items-center gap-1.5 text-neutral-700 dark:text-neutral-300">
                      <span className="w-3 h-0.5 bg-teal-600 inline-block" />
                      <span>{lang === 'ar' ? 'الفعلي' : 'Réel'}</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-neutral-500 dark:text-neutral-400">
                      <span className="w-3 h-0.5 border-t-2 border-dashed border-amber-500 inline-block" />
                      <span>{lang === 'ar' ? 'المسار المثالي' : 'Idéal'}</span>
                    </span>
                    <span
                      className={`font-bold ${
                        isAheadOfPace ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {isAheadOfPace
                        ? lang === 'ar'
                          ? `هامش أمان +${formatMAD(paceDiff, lang)}`
                          : `Marge +${formatMAD(paceDiff, lang)}`
                        : lang === 'ar'
                        ? `تجاوز ${formatMAD(Math.abs(paceDiff), lang)}`
                        : `Dépassement ${formatMAD(Math.abs(paceDiff), lang)}`}
                    </span>
                  </div>
                </div>

                <div className="w-full overflow-x-auto">
                  <svg
                    viewBox={`0 0 ${svgW} ${svgH}`}
                    className="w-full min-w-[480px] h-52 select-none"
                    role="img"
                    aria-label={lang === 'ar' ? 'مبيان المسار التراكمي للمصاريف' : 'Graphique trajectoire cumulée'}
                  >
                    <defs>
                      <linearGradient id={burnGradId} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#0D9488" stopOpacity="0.28" />
                        <stop offset="100%" stopColor="#0D9488" stopOpacity="0.02" />
                      </linearGradient>
                    </defs>

                    {/* Horizontal Grid Lines */}
                    {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
                      const yPos = padT + plotH * (1 - frac);
                      const labelVal = Math.round(maxY * frac);
                      return (
                        <g key={frac}>
                          <line
                            x1={padL}
                            y1={yPos}
                            x2={svgW - padR}
                            y2={yPos}
                            stroke="currentColor"
                            className="text-neutral-200 dark:text-neutral-700/70"
                            strokeWidth="1"
                          />
                          <text
                            x={padL - 6}
                            y={yPos + 3}
                            textAnchor="end"
                            className="fill-neutral-400 text-[9.5px] font-mono"
                          >
                            {labelVal}
                          </text>
                        </g>
                      );
                    })}

                    {/* Salary Ceiling Line */}
                    <line
                      x1={padL}
                      y1={toY(analysisTotalResources)}
                      x2={svgW - padR}
                      y2={toY(analysisTotalResources)}
                      stroke="#10B981"
                      strokeOpacity="0.45"
                      strokeDasharray="3 3"
                      strokeWidth="1.2"
                    />

                    {/* Actual Area Fill */}
                    {actualAreaPath && <path d={actualAreaPath} fill={`url(#${burnGradId})`} />}

                    {/* Ideal Linear Pace Dashed Line */}
                    {idealPath && (
                      <path
                        d={idealPath}
                        fill="none"
                        stroke="#F59E0B"
                        strokeWidth="2"
                        strokeDasharray="5 4"
                      />
                    )}

                    {/* Actual Cumulative Line */}
                    {actualPath && (
                      <path
                        d={actualPath}
                        fill="none"
                        stroke={isAheadOfPace ? '#0D9488' : '#E11D48'}
                        strokeWidth="2.6"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    )}

                    {/* Interactive Point Markers */}
                    {series.map((p, i) => {
                      const cx = toX(i);
                      const cy = toY(p.cumulativeActual);
                      const isActive = i === inspectedIdx;
                      return (
                        <g
                          key={p.dateStr}
                          onMouseEnter={() => setSelectedCurveDayIdx(i)}
                          onClick={() => setSelectedCurveDayIdx(i)}
                          className="cursor-pointer"
                        >
                          <circle cx={cx} cy={cy} r={8} fill="transparent" />
                          {(isActive || p.daySpent > 0) && (
                            <circle
                              cx={cx}
                              cy={cy}
                              r={isActive ? 5 : 2.8}
                              fill={isActive ? '#0F766E' : '#14B8A6'}
                              stroke="#ffffff"
                              strokeWidth={isActive ? 2 : 1}
                            />
                          )}
                          {(i === 0 || i === series.length - 1 || i % 5 === 0) && (
                            <text
                              x={cx}
                              y={svgH - 8}
                              textAnchor="middle"
                              className="fill-neutral-500 dark:fill-neutral-400 text-[9.5px] font-mono"
                            >
                              {p.dayNum}
                            </text>
                          )}
                        </g>
                      );
                    })}
                  </svg>
                </div>
              </div>
            );
          })()}

          {/* 2. Two-Column: Weekday Spending Distribution + Structural Indicators */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* Day-of-Week Bar Chart */}
            {(() => {
              const maxDow = Math.max(...smartForecastStats.dayTotals, 100);
              const peakIdx = smartForecastStats.dayTotals.reduce(
                (best, v, i, arr) => (v > arr[best] ? i : best),
                0
              );
              // Order Monday -> Sunday (1..6, 0)
              const order = [1, 2, 3, 4, 5, 6, 0];

              return (
                <div className="lg:col-span-6 p-4 sm:p-5 rounded-2xl bg-neutral-50 dark:bg-neutral-800/40 border border-neutral-200/80 dark:border-neutral-700/80 flex flex-col justify-between space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs sm:text-sm font-extrabold text-neutral-900 dark:text-white flex items-center gap-2">
                      <BarChart3 className="w-4 h-4 text-amber-500" />
                      <span>
                        {lang === 'ar'
                          ? 'توزيع المصاريف حسب أيام الأسبوع'
                          : 'Dépenses par jour de la semaine'}
                      </span>
                    </h4>
                    <span className="text-[11px] font-mono tabular-nums text-amber-700 dark:text-amber-300 font-bold">
                      {lang === 'ar' ? 'الذروة:' : 'Pic :'}{' '}
                      {smartForecastStats.peakDayAmount > 0 ? smartForecastStats.peakDayName : '—'}
                    </span>
                  </div>

                  <div className="h-40 grid grid-cols-7 gap-2 items-end pt-4 border-b border-neutral-200 dark:border-neutral-700 pb-2">
                    {order.map((dowIdx) => {
                      const val = smartForecastStats.dayTotals[dowIdx] || 0;
                      const cnt = smartForecastStats.dayCounts[dowIdx] || 0;
                      const hPct = maxDow > 0 ? (val / maxDow) * 100 : 0;
                      const isPeak = dowIdx === peakIdx && val > 0;
                      const label =
                        lang === 'ar'
                          ? smartForecastStats.dayShortAr[dowIdx]
                          : smartForecastStats.dayShortFr[dowIdx];
                      return (
                        <div
                          key={dowIdx}
                          className="h-full flex flex-col items-center justify-end gap-1"
                          title={`${
                            lang === 'ar'
                              ? smartForecastStats.dayNamesAr[dowIdx]
                              : smartForecastStats.dayNamesFr[dowIdx]
                          }: ${formatMAD(val, lang)} (${cnt})`}
                        >
                          <span className="text-[9.5px] font-mono tabular-nums text-neutral-600 dark:text-neutral-300 font-bold">
                            {val > 0 ? Math.round(val) : '0'}
                          </span>
                          <div className="w-full flex-1 flex items-end justify-center">
                            <div
                              style={{ height: `${Math.max(val > 0 ? 10 : 3, hPct)}%` }}
                              className={`w-full max-w-[30px] rounded-t-lg transition-all duration-500 ${
                                isPeak
                                  ? 'bg-amber-500'
                                  : val > 0
                                  ? 'bg-teal-600 dark:bg-emerald-500'
                                  : 'bg-neutral-200 dark:bg-neutral-700'
                              }`}
                            />
                          </div>
                          <span className="text-[10px] font-bold text-neutral-700 dark:text-neutral-300 truncate">
                            {label}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-[11px] font-mono tabular-nums text-center">
                    <div className="p-2 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200/70 dark:border-neutral-800">
                      <span className="text-[10px] text-neutral-500 block font-sans">
                        {lang === 'ar' ? 'عدد العمليات' : 'Opérations'}
                      </span>
                      <strong className="text-neutral-900 dark:text-white">{smartForecastStats.txCount}</strong>
                    </div>
                    <div className="p-2 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200/70 dark:border-neutral-800">
                      <span className="text-[10px] text-neutral-500 block font-sans">
                        {lang === 'ar' ? 'متوسط العملية' : 'Ticket moyen'}
                      </span>
                      <strong className="text-neutral-900 dark:text-white">
                        {formatMAD(smartForecastStats.avgTicket, lang)}
                      </strong>
                    </div>
                    <div className="p-2 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200/70 dark:border-neutral-800">
                      <span className="text-[10px] text-neutral-500 block font-sans">
                        {lang === 'ar' ? 'أيام نهاية الأسبوع' : 'Part Week-end'}
                      </span>
                      <strong className="text-amber-600 dark:text-amber-400">
                        {analysisMonthSpent > 0
                          ? Math.round((smartForecastStats.weekendSpent / analysisMonthSpent) * 100)
                          : 0}
                        %
                      </strong>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Structural & Discipline Indicators */}
            {(() => {
              const fixedPct =
                analysisMonthSpent > 0
                  ? Math.round((smartForecastStats.fixedTotal / analysisMonthSpent) * 100)
                  : 0;
              const varPct = analysisMonthSpent > 0 ? Math.max(0, 100 - fixedPct) : 0;
              const luxuryPct =
                analysisMonthSpent > 0
                  ? Math.round((smartForecastStats.luxurySpent / analysisMonthSpent) * 100)
                  : 0;
              const targetSavingsMAD = (analysisTotalResources * targetSavingsRate) / 100;
              const currentSavingsProjection = Math.max(0, smartForecastStats.projectedVariance);
              const targetGap = currentSavingsProjection - targetSavingsMAD;
              const whiteStats = computeWhiteDaysAndStreak(analysisBudget);
              const whiteRate =
                whiteStats.totalCycleDaysElapsed > 0
                  ? Math.round((whiteStats.whiteDaysCount / whiteStats.totalCycleDaysElapsed) * 100)
                  : 0;

              return (
                <div className="lg:col-span-6 p-4 sm:p-5 rounded-2xl bg-neutral-50 dark:bg-neutral-800/40 border border-neutral-200/80 dark:border-neutral-700/80 space-y-3.5">
                  <h4 className="text-xs sm:text-sm font-extrabold text-neutral-900 dark:text-white flex items-center gap-2">
                    <Gauge className="w-4 h-4 text-teal-600 dark:text-emerald-400" />
                    <span>
                      {lang === 'ar'
                        ? 'مؤشرات البنية والالتزام المالي'
                        : 'Indicateurs Structurels & Discipline'}
                    </span>
                  </h4>

                  {/* Fixed vs Variable Meter */}
                  <div className="p-3 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                      <span className="font-sans font-bold text-neutral-700 dark:text-neutral-200">
                        {lang === 'ar' ? 'المصاريف الثابتة مقابل المتغيرة' : 'Fixes vs Variables'}
                      </span>
                      <span className="text-neutral-500">
                        {fixedPct}% / {varPct}%
                      </span>
                    </div>
                    <div className="w-full h-2.5 rounded-full bg-neutral-200 dark:bg-neutral-800 overflow-hidden flex">
                      {analysisMonthSpent > 0 && (
                        <>
                          <div style={{ width: `${fixedPct}%` }} className="h-full bg-indigo-600" />
                          <div style={{ width: `${varPct}%` }} className="h-full bg-amber-500" />
                        </>
                      )}
                    </div>
                    <div className="flex justify-between text-[10.5px] font-mono tabular-nums text-neutral-500 dark:text-neutral-400">
                      <span>
                        {lang === 'ar' ? 'ثابتة:' : 'Fixes :'} {formatMAD(smartForecastStats.fixedTotal, lang)}
                      </span>
                      <span>
                        {lang === 'ar' ? 'متغيرة:' : 'Variables :'} {formatMAD(smartForecastStats.variableTotal, lang)}
                      </span>
                    </div>
                  </div>

                  {/* Target Savings Progress */}
                  <div className="p-3 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-neutral-700 dark:text-neutral-200">
                        {lang === 'ar'
                          ? `الهدف الشهري للادخار (${targetSavingsRate}%)`
                          : `Objectif épargne (${targetSavingsRate}%)`}
                      </span>
                      <span
                        className={`font-mono tabular-nums font-bold ${
                          targetGap >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {targetGap >= 0 ? '+' : ''}
                        {formatMAD(targetGap, lang)}
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-neutral-200 dark:bg-neutral-800 overflow-hidden">
                      <div
                        style={{
                          width: `${Math.min(
                            100,
                            targetSavingsMAD > 0 ? (currentSavingsProjection / targetSavingsMAD) * 100 : 0
                          )}%`,
                        }}
                        className={`h-full rounded-full transition-all duration-500 ${
                          targetGap >= 0 ? 'bg-emerald-600' : 'bg-amber-500'
                        }`}
                      />
                    </div>
                    <div className="flex justify-between text-[10.5px] font-mono tabular-nums text-neutral-500 dark:text-neutral-400">
                      <span>
                        {lang === 'ar' ? 'الادخار المتوقع:' : 'Projeté :'} {formatMAD(currentSavingsProjection, lang)}
                      </span>
                      <span>
                        {lang === 'ar' ? 'المستهدف:' : 'Cible :'} {formatMAD(targetSavingsMAD, lang)}
                      </span>
                    </div>
                  </div>

                  {/* Mini KPI 2-grid: Luxury Pressure + White Day Rate */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="p-3 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800">
                      <span className="text-[10.5px] text-neutral-500 dark:text-neutral-400 block">
                        {lang === 'ar' ? 'مؤشر الكماليات والترفيه' : 'Part Loisirs / Extras'}
                      </span>
                      <strong
                        className={`text-base font-black font-mono tabular-nums mt-0.5 block ${
                          luxuryPct > 30 ? 'text-rose-600 dark:text-rose-400' : 'text-teal-700 dark:text-emerald-400'
                        }`}
                      >
                        {luxuryPct}%
                      </strong>
                      <span className="text-[10px] text-neutral-400 font-mono tabular-nums">
                        {formatMAD(smartForecastStats.luxurySpent, lang)}
                      </span>
                    </div>

                    <div className="p-3 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800">
                      <span className="text-[10.5px] text-neutral-500 dark:text-neutral-400 block">
                        {lang === 'ar' ? 'نسبة الأيام البيضاء' : 'Taux jours 0 MAD'}
                      </span>
                      <strong className="text-base font-black font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-0.5 block">
                        {whiteRate}%
                      </strong>
                      <span className="text-[10px] text-neutral-400 font-mono tabular-nums">
                        {whiteStats.whiteDaysCount} / {whiteStats.totalCycleDaysElapsed}{' '}
                        {lang === 'ar' ? 'يوم' : 'j'}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>

          {/* 3. Open 5-Axis Spending & Payment Account Bars (3-Axis App Logic) */}
          {(() => {
            const monthOpen = calculateOpenClassificationTotals(analysisBudget, categoriesMeta, lang);
            const openKeys = [
              ...OPEN_EXPENSE_NATURE_ORDER,
              ...Object.keys(monthOpen.byNature).filter(
                (k) => !(OPEN_EXPENSE_NATURE_ORDER as readonly string[]).includes(k)
              ),
            ];
            const totalS = Math.max(1, monthOpen.totalSpent);
            const envPct = monthOpen.totalSpent > 0 ? Math.round((monthOpen.fromEnvelopesSpent / totalS) * 100) : 0;
            const dirPct = monthOpen.totalSpent > 0 ? Math.max(0, 100 - envPct) : 0;
            const maxAccSpend = Math.max(...PAYMENT_ACCOUNT_ORDER.map((a) => accountStatsMap[a]?.total || 0), 1);

            return (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
                {/* Left: 5-Axis Open Classification Bar Chart */}
                <div className="lg:col-span-7 p-4 sm:p-5 rounded-2xl bg-neutral-50 dark:bg-neutral-800/40 border border-neutral-200/80 dark:border-neutral-700/80 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-xs sm:text-sm font-extrabold text-neutral-900 dark:text-white flex items-center gap-2">
                      <span>🧭</span>
                      <span>
                        {lang === 'ar'
                          ? 'مبيان التصنيف المفتوح للمصاريف (الأظرفة + المباشر)'
                          : 'Graphique de Classification Ouverte (Enveloppes + Direct)'}
                      </span>
                    </h4>
                    <span className="text-[11px] font-mono tabular-nums text-neutral-500">
                      {lang === 'ar' ? `من الأظرفة ${envPct}% · مباشر ${dirPct}%` : `Env ${envPct}% · Direct ${dirPct}%`}
                    </span>
                  </div>

                  <div className="space-y-2.5">
                    {openKeys.map((natKey) => {
                      const entry = monthOpen.byNature[natKey];
                      if (!entry) return null;
                      if (
                        !(OPEN_EXPENSE_NATURE_ORDER as readonly string[]).includes(natKey) &&
                        entry.amount <= 0
                      ) {
                        return null;
                      }
                      const pct = monthOpen.totalSpent > 0 ? Math.round((entry.amount / totalS) * 100) : 0;
                      return (
                        <div key={natKey} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-bold text-neutral-800 dark:text-neutral-200 flex items-center gap-1.5">
                              <span>{entry.emoji}</span>
                              <span>{entry.label}</span>
                              <span className="text-[10px] font-mono text-neutral-400">({entry.count})</span>
                            </span>
                            <span className="font-mono tabular-nums font-bold text-neutral-900 dark:text-white">
                              {formatMAD(entry.amount, lang)}{' '}
                              <span className="text-[10px] text-neutral-400">({pct}%)</span>
                            </span>
                          </div>
                          <div className="w-full h-2.5 rounded-full bg-neutral-200 dark:bg-neutral-700 overflow-hidden">
                            <div
                              style={{ width: `${entry.amount > 0 ? Math.max(3, pct) : 0}%` }}
                              className={`h-full rounded-full transition-all duration-500 ${entry.barClass}`}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Right: Payment Accounts Spend Comparison Bar Chart */}
                <div className="lg:col-span-5 p-4 sm:p-5 rounded-2xl bg-neutral-50 dark:bg-neutral-800/40 border border-neutral-200/80 dark:border-neutral-700/80 flex flex-col justify-between space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs sm:text-sm font-extrabold text-neutral-900 dark:text-white flex items-center gap-2">
                      <Landmark className="w-4 h-4 text-teal-700 dark:text-emerald-400" />
                      <span>
                        {lang === 'ar'
                          ? 'مقارنة السحب حسب الحسابات البنكية'
                          : 'Dépenses par Compte Source'}
                      </span>
                    </h4>
                  </div>

                  <div className="space-y-3">
                    {PAYMENT_ACCOUNT_ORDER.map((acc) => {
                      const meta = PAYMENT_ACCOUNT_META[acc];
                      const stats = accountStatsMap[acc];
                      const sharePct = monthOpen.totalSpent > 0 ? Math.round((stats.total / totalS) * 100) : 0;
                      const relPct = stats.total > 0 ? Math.round((stats.total / maxAccSpend) * 100) : 0;
                      return (
                        <div key={acc} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-bold text-neutral-800 dark:text-neutral-200 flex items-center gap-1.5">
                              <span className={`w-2.5 h-2.5 rounded-full ${meta.dotClass}`} />
                              <span>{lang === 'ar' ? meta.titleAr : meta.titleFr}</span>
                            </span>
                            <span className="font-mono tabular-nums font-bold text-neutral-900 dark:text-white">
                              {formatMAD(stats.total, lang)} ({sharePct}%)
                            </span>
                          </div>
                          <div className="w-full h-2.5 rounded-full bg-neutral-200 dark:bg-neutral-700 overflow-hidden">
                            <div
                              style={{ width: `${stats.total > 0 ? Math.max(4, relPct) : 0}%` }}
                              className={`h-full rounded-full transition-all duration-500 ${meta.barClass}`}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="pt-2 border-t border-neutral-200/80 dark:border-neutral-700/80 flex items-center justify-between text-[11px] font-mono tabular-nums">
                    <span className="text-emerald-700 dark:text-emerald-400 font-bold">
                      ✉️ {lang === 'ar' ? 'من الأظرفة:' : 'Enveloppes :'} {formatMAD(monthOpen.fromEnvelopesSpent, lang)}
                    </span>
                    <span className="text-sky-700 dark:text-sky-400 font-bold">
                      🔓 {lang === 'ar' ? 'مباشر:' : 'Direct :'} {formatMAD(monthOpen.directUnlinkedSpent, lang)}
                    </span>
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* ========================================================================= */}
      {/* MONTHLY, ACCOUNTS & SMART DIAGNOSTICS ANALYTICS SECTION                   */}
      {/* ========================================================================= */}
      {(activeChartTab === 'all' || activeChartTab === 'monthly_accounts') && (
        <div className="bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200/90 dark:border-neutral-800 p-5 sm:p-7 shadow-sm space-y-6 animate-in fade-in">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-neutral-100 dark:border-neutral-800 pb-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-[#0B1F2E] via-teal-700 to-emerald-600 text-white flex items-center justify-center shadow-sm shrink-0">
                <Activity className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base sm:text-lg font-black text-neutral-900 dark:text-white flex flex-wrap items-center gap-2">
                  <span>
                    {lang === 'ar'
                      ? 'التحليل الذكي للشهر والحسابات البنكية'
                      : 'Analyse Intelligente & Comptes Bancaires'}
                  </span>
                  {analysisBudget && (
                    <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-lg bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-emerald-300 border border-teal-200 dark:border-teal-800">
                      {getMonthLabel(analysisBudget.year, analysisBudget.month, lang)}
                    </span>
                  )}
                </h3>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                  {lang === 'ar'
                    ? 'تفصيل السيولة والمصاريف عبر نقدي (Espèces) و CIH Bank والتجاري وفا بنك، مع ترتيب الأظرفة وتوقعات الصرف'
                    : 'Répartition par compte (Espèces, CIH, Attijari), classement des enveloppes et prévisions'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {activeMonths.length > 0 && (
                <select
                  value={analysisBudget?.id || ''}
                  onChange={(e) => setWeeklyChartMonthId(e.target.value)}
                  className="px-3 py-1.5 text-xs font-bold rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200 focus:outline-teal-600"
                >
                  {activeMonths.map((am) => {
                    const mId = getMonthId(selectedYear, am.monthNum);
                    return (
                      <option key={mId} value={mId}>
                        {am.monthName} {selectedYear}
                      </option>
                    );
                  })}
                </select>
              )}

              {onOpenAccountsModal && (
                <button
                  type="button"
                  onClick={() => {
                    playTapSound();
                    onOpenAccountsModal();
                  }}
                  className="px-3.5 py-1.5 rounded-xl bg-teal-700 hover:bg-teal-600 text-white text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <ArrowRightLeft className="w-3.5 h-3.5" />
                  <span>{lang === 'ar' ? 'إدارة وتحويل الأرصدة' : 'Gérer / Transférer'}</span>
                </button>
              )}
            </div>
          </div>

          {!analysisBudget || !analysisBreakdown ? (
            <div className="py-10 text-center text-xs text-neutral-400">
              {lang === 'ar'
                ? 'لا توجد بيانات شهرية مسجلة في هذه السنة لعرض التحليل الذكي.'
                : 'Aucune donnée mensuelle enregistrée pour cette année.'}
            </div>
          ) : (
            <div className="space-y-6">
              {/* A. Accounts Balance & Spend Analytics (Espèces / CIH Bank / Attijariwafa Bank) */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs sm:text-sm font-extrabold text-neutral-900 dark:text-white flex items-center gap-2">
                    <Landmark className="w-4 h-4 text-teal-700 dark:text-emerald-400" />
                    <span>
                      {lang === 'ar'
                        ? 'توزيع الأرصدة والمصاريف حسب الحساب'
                        : 'Soldes et Dépenses par Compte'}
                    </span>
                  </h4>
                  <span className="text-xs font-mono tabular-nums text-neutral-500 dark:text-neutral-400">
                    {lang === 'ar' ? 'المصروف الشهري:' : 'Total dépensé :'}{' '}
                    <strong className="text-neutral-900 dark:text-white">
                      {formatMAD(analysisMonthSpent, lang)}
                    </strong>
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                  {PAYMENT_ACCOUNT_ORDER.map((accKey) => {
                    const meta = PAYMENT_ACCOUNT_META[accKey];
                    const balance = analysisBreakdown[accKey] || 0;
                    const balanceSharePct =
                      totalAccountsPositive > 0
                        ? Math.max(0, Math.round((Math.max(0, balance) / totalAccountsPositive) * 100))
                        : 0;
                    const stats = accountStatsMap[accKey];
                    const spendSharePct =
                      analysisMonthSpent > 0 ? Math.round((stats.total / analysisMonthSpent) * 100) : 0;
                    const avgTx = stats.count > 0 ? stats.total / stats.count : 0;

                    return (
                      <div
                        key={accKey}
                        className={`p-4 rounded-2xl border ${meta.bgSoftClass} ${meta.borderClass} space-y-3`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${meta.dotClass}`} />
                            <span className="text-xs font-extrabold text-neutral-900 dark:text-white truncate">
                              {lang === 'ar' ? meta.titleAr : meta.titleFr}
                            </span>
                          </div>
                          <span className={`text-[11px] font-mono tabular-nums font-bold ${meta.textClass}`}>
                            {balanceSharePct}% {lang === 'ar' ? 'سيولة' : 'part'}
                          </span>
                        </div>

                        <div>
                          <span className="text-[10px] text-neutral-500 dark:text-neutral-400 block">
                            {lang === 'ar' ? 'الرصيد المتاح حالياً' : 'Solde actuel'}
                          </span>
                          <p
                            className={`text-lg font-black font-mono tabular-nums mt-0.5 ${
                              balance < 0
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-neutral-900 dark:text-white'
                            }`}
                          >
                            {formatMAD(balance, lang)}
                          </p>
                        </div>

                        <div className="w-full h-1.5 rounded-full bg-white/70 dark:bg-neutral-800 overflow-hidden">
                          <div
                            style={{ width: `${Math.min(100, balanceSharePct)}%` }}
                            className={`h-full rounded-full transition-all duration-500 ${meta.barClass}`}
                          />
                        </div>

                        <div className="pt-2 border-t border-neutral-200/70 dark:border-neutral-700/60 grid grid-cols-3 gap-2 text-[10.5px]">
                          <div>
                            <span className="text-neutral-500 dark:text-neutral-400 block">
                              {lang === 'ar' ? 'المصروف' : 'Dépensé'}
                            </span>
                            <strong className="font-mono tabular-nums text-neutral-900 dark:text-white">
                              {formatMAD(stats.total, lang)}
                            </strong>
                          </div>
                          <div>
                            <span className="text-neutral-500 dark:text-neutral-400 block">
                              {lang === 'ar' ? 'العمليات' : 'Opérations'}
                            </span>
                            <strong className="font-mono tabular-nums text-neutral-900 dark:text-white">
                              {stats.count} ({spendSharePct}%)
                            </strong>
                          </div>
                          <div className="text-end">
                            <span className="text-neutral-500 dark:text-neutral-400 block">
                              {lang === 'ar' ? 'المتوسط' : 'Moyenne'}
                            </span>
                            <strong className="font-mono tabular-nums text-neutral-900 dark:text-white">
                              {formatMAD(avgTx, lang)}
                            </strong>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* B. Two-Column Analytics: Top Envelopes Burn Ranking + Smart Forecast & Weekday Habits */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* Envelope Burn Ranking */}
                <div className="lg:col-span-6 p-4 sm:p-5 rounded-2xl bg-neutral-50 dark:bg-neutral-800/40 border border-neutral-200/80 dark:border-neutral-700/80 space-y-3.5">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs sm:text-sm font-extrabold text-neutral-900 dark:text-white flex items-center gap-2">
                      <Layers className="w-4 h-4 text-teal-700 dark:text-emerald-400" />
                      <span>
                        {lang === 'ar'
                          ? 'ترتيب الأظرفة الأكثر استهلاكاً هذا الشهر'
                          : 'Classement de consommation des enveloppes'}
                      </span>
                    </h4>
                    <span className="text-[11px] font-mono tabular-nums text-neutral-500">
                      {envelopeRanking.length} {lang === 'ar' ? 'ظرف' : 'env.'}
                    </span>
                  </div>

                  {envelopeRanking.length === 0 ? (
                    <p className="text-xs text-neutral-400 py-6 text-center">
                      {lang === 'ar' ? 'لا توجد أظرفة مخصصة بعد.' : 'Aucune enveloppe configurée.'}
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {envelopeRanking.slice(0, 6).map(({ item, spent, remaining, ratio }) => {
                        const isOver = ratio > 100 || remaining < 0;
                        const isWarning = !isOver && ratio >= 85;
                        return (
                          <div key={item.id} className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="font-bold text-neutral-900 dark:text-white truncate">
                                  {item.name}
                                </span>
                                {isOver && (
                                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 shrink-0">
                                    {lang === 'ar' ? 'تجاوز' : 'Dépassé'}
                                  </span>
                                )}
                                {isWarning && (
                                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 shrink-0">
                                    {lang === 'ar' ? 'تنبيه' : 'Alerte'}
                                  </span>
                                )}
                              </div>
                              <span className="font-mono tabular-nums text-[11px] text-neutral-500 dark:text-neutral-400 shrink-0">
                                <strong
                                  className={
                                    isOver
                                      ? 'text-rose-600 dark:text-rose-400'
                                      : isWarning
                                      ? 'text-amber-600 dark:text-amber-400'
                                      : 'text-neutral-900 dark:text-white'
                                  }
                                >
                                  {formatMAD(spent, lang)}
                                </strong>{' '}
                                / {formatMAD(item.allocatedAmount, lang)} ({ratio}%)
                              </span>
                            </div>
                            <div className="w-full h-2 rounded-full bg-neutral-200 dark:bg-neutral-700 overflow-hidden">
                              <div
                                style={{ width: `${Math.min(100, Math.max(3, ratio))}%` }}
                                className={`h-full rounded-full transition-all duration-500 ${
                                  isOver
                                    ? 'bg-rose-600'
                                    : isWarning
                                    ? 'bg-amber-500'
                                    : 'bg-teal-600 dark:bg-emerald-500'
                                }`}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Smart Burn Rate, Safe Daily Allowance & Weekday Diagnostics */}
                {smartForecastStats && (
                  <div className="lg:col-span-6 p-4 sm:p-5 rounded-2xl bg-neutral-50 dark:bg-neutral-800/40 border border-neutral-200/80 dark:border-neutral-700/80 space-y-4">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs sm:text-sm font-extrabold text-neutral-900 dark:text-white flex items-center gap-2">
                        <Clock className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                        <span>
                          {lang === 'ar'
                            ? 'توقعات نهاية الشهر وعادات الصرف'
                            : 'Prévisions & Habitudes de dépense'}
                        </span>
                      </h4>
                      <span className="text-[11px] font-mono tabular-nums text-teal-700 dark:text-emerald-400 font-bold">
                        {analysisCountdown?.monthCountdownLabel}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div className="p-3 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800">
                        <span className="text-[10.5px] text-neutral-500 dark:text-neutral-400 block">
                          {lang === 'ar' ? 'المعدل اليومي الفعلي' : 'Rythme journalier réel'}
                        </span>
                        <strong className="text-base font-black font-mono tabular-nums text-neutral-900 dark:text-white mt-0.5 block">
                          {formatMAD(smartForecastStats.actualDailyBurn, lang)}
                        </strong>
                        <span className="text-[10px] text-neutral-400 font-mono tabular-nums">
                          {lang === 'ar'
                            ? `خلال ${smartForecastStats.elapsedDays} يوم`
                            : `Sur ${smartForecastStats.elapsedDays} j`}
                        </span>
                      </div>

                      <div className="p-3 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800">
                        <span className="text-[10.5px] text-neutral-500 dark:text-neutral-400 block">
                          {lang === 'ar' ? 'السقف اليومي الآمن المتبقي' : 'Plafond sûr restant / j'}
                        </span>
                        <strong
                          className={`text-base font-black font-mono tabular-nums mt-0.5 block ${
                            smartForecastStats.safeRemainingDaily < 0
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-emerald-700 dark:text-emerald-400'
                          }`}
                        >
                          {formatMAD(smartForecastStats.safeRemainingDaily, lang)}
                        </strong>
                        <span className="text-[10px] text-neutral-400 font-mono tabular-nums">
                          {lang === 'ar'
                            ? `متبقي ${smartForecastStats.remainingDays} يوم`
                            : `${smartForecastStats.remainingDays} j restants`}
                        </span>
                      </div>

                      <div className="p-3 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800">
                        <span className="text-[10.5px] text-neutral-500 dark:text-neutral-400 block">
                          {lang === 'ar' ? 'الفائض/العجز المتوقع' : 'Solde projeté fin mois'}
                        </span>
                        <strong
                          className={`text-base font-black font-mono tabular-nums mt-0.5 block ${
                            smartForecastStats.projectedVariance >= 0
                              ? 'text-teal-700 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {smartForecastStats.projectedVariance >= 0 ? '+' : ''}
                          {formatMAD(smartForecastStats.projectedVariance, lang)}
                        </strong>
                        <span className="text-[10px] text-neutral-400">
                          {smartForecastStats.projectedVariance >= 0
                            ? lang === 'ar'
                              ? 'مسار آمن متوقع'
                              : 'Trajectoire positive'
                            : lang === 'ar'
                            ? 'يتطلب خفض وتيرة الصرف'
                            : 'Réduire la cadence'}
                        </span>
                      </div>

                      <div className="p-3 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800">
                        <span className="text-[10.5px] text-neutral-500 dark:text-neutral-400 block">
                          {lang === 'ar' ? 'أعلى يوم صرف في الأسبوع' : 'Pic hebdomadaire'}
                        </span>
                        <strong className="text-base font-black text-neutral-900 dark:text-white mt-0.5 block">
                          {smartForecastStats.peakDayAmount > 0 ? smartForecastStats.peakDayName : '—'}
                        </strong>
                        <span className="text-[10px] text-neutral-400 font-mono tabular-nums">
                          {smartForecastStats.peakDayAmount > 0
                            ? formatMAD(smartForecastStats.peakDayAmount, lang)
                            : lang === 'ar'
                            ? 'لا مصاريف'
                            : 'Aucune dépense'}
                        </span>
                      </div>
                    </div>

                    {/* Weekday vs Weekend Bar + Largest Expense Highlight */}
                    <div className="p-3.5 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 space-y-2.5 text-xs">
                      <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                        <span className="text-neutral-600 dark:text-neutral-300">
                          {lang === 'ar' ? 'أيام العمل:' : 'Semaine :'}{' '}
                          <strong className="text-teal-700 dark:text-emerald-400">
                            {formatMAD(smartForecastStats.weekdaySpent, lang)}
                          </strong>
                        </span>
                        <span className="text-neutral-600 dark:text-neutral-300">
                          {lang === 'ar' ? 'نهاية الأسبوع:' : 'Week-end :'}{' '}
                          <strong className="text-amber-600 dark:text-amber-400">
                            {formatMAD(smartForecastStats.weekendSpent, lang)}
                          </strong>
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-neutral-200 dark:bg-neutral-800 overflow-hidden flex">
                        {analysisMonthSpent > 0 && (
                          <>
                            <div
                              style={{ width: `${(smartForecastStats.weekdaySpent / analysisMonthSpent) * 100}%` }}
                              className="h-full bg-teal-600"
                            />
                            <div
                              style={{ width: `${(smartForecastStats.weekendSpent / analysisMonthSpent) * 100}%` }}
                              className="h-full bg-amber-500"
                            />
                          </>
                        )}
                      </div>

                      {smartForecastStats.topExpense && (
                        <div className="pt-2 border-t border-neutral-100 dark:border-neutral-800 flex items-center justify-between gap-2 text-[11px]">
                          <span className="text-neutral-500 dark:text-neutral-400 truncate">
                            {lang === 'ar' ? 'أكبر مصروف مسجل:' : 'Plus grosse dépense :'}{' '}
                            <strong className="text-neutral-900 dark:text-white">
                              {smartForecastStats.topExpense.description}
                            </strong>
                          </span>
                          <span className="font-mono tabular-nums font-black text-rose-600 dark:text-rose-400 shrink-0">
                            {formatMAD(smartForecastStats.topExpense.amount, lang)}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* C. White Days (No-Spend Discipline Heatmap) & Month-over-Month Category Comparison */}
              {(() => {
                const whiteStats = computeWhiteDaysAndStreak(analysisBudget);
                const bounds = getMonthCycleBounds(analysisBudget);
                const startD = parseDateStrLocal(bounds.startDate);
                const endD = parseDateStrLocal(bounds.endDate);
                const cycleDays: Array<{ dateStr: string; dayNum: number; spent: number }> = [];
                const cur = new Date(startD);
                while (cur <= endD && cycleDays.length < 35) {
                  const ds = formatToDateStr(cur);
                  cycleDays.push({
                    dateStr: ds,
                    dayNum: cur.getDate(),
                    spent: whiteStats.dailyTotals[ds] || 0,
                  });
                  cur.setDate(cur.getDate() + 1);
                }

                const prevM = analysisBudget.month === 1 ? 12 : analysisBudget.month - 1;
                const prevY = analysisBudget.month === 1 ? analysisBudget.year - 1 : analysisBudget.year;
                const prevBudget = months[getMonthId(prevY, prevM)];
                const curOpen = calculateOpenClassificationTotals(analysisBudget, categoriesMeta, lang);
                const prevOpen = prevBudget ? calculateOpenClassificationTotals(prevBudget, categoriesMeta, lang) : null;

                return (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                    {/* No-Spend Discipline Heatmap */}
                    <div className="lg:col-span-6 p-4 sm:p-5 rounded-2xl bg-neutral-50 dark:bg-neutral-800/40 border border-neutral-200/80 dark:border-neutral-700/80 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="text-xs sm:text-sm font-extrabold text-neutral-900 dark:text-white flex items-center gap-2">
                          <span>🌿</span>
                          <span>
                            {lang === 'ar'
                              ? 'خريطة الانضباط والأيام البيضاء (0 د.م)'
                              : 'Carte des Jours Sans Dépense'}
                          </span>
                        </h4>
                        <span className="text-[11px] font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-300">
                          {whiteStats.whiteDaysCount}/{whiteStats.totalCycleDaysElapsed} {lang === 'ar' ? 'أبيض' : 'blancs'}
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-2 text-center">
                        <div className="p-2 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200/70 dark:border-neutral-800">
                          <span className="text-[10px] text-neutral-500 block">{lang === 'ar' ? 'الأيام البيضاء' : 'Jours 0 MAD'}</span>
                          <strong className="text-sm font-black font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                            {whiteStats.whiteDaysCount}
                          </strong>
                        </div>
                        <div className="p-2 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200/70 dark:border-neutral-800">
                          <span className="text-[10px] text-neutral-500 block">{lang === 'ar' ? 'السلسلة الحالية' : 'Série actuelle'}</span>
                          <strong className="text-sm font-black font-mono tabular-nums text-teal-700 dark:text-teal-300">
                            {whiteStats.currentStreak}
                          </strong>
                        </div>
                        <div className="p-2 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200/70 dark:border-neutral-800">
                          <span className="text-[10px] text-neutral-500 block">{lang === 'ar' ? 'أطول سلسلة' : 'Meilleure série'}</span>
                          <strong className="text-sm font-black font-mono tabular-nums text-amber-600 dark:text-amber-400">
                            {whiteStats.bestStreak}
                          </strong>
                        </div>
                      </div>

                      <div className="grid grid-cols-7 gap-1.5 pt-1">
                        {cycleDays.map((d) => {
                          const cls =
                            d.spent === 0
                              ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-800 dark:text-emerald-200'
                              : d.spent < 100
                              ? 'bg-teal-500/25 border-teal-400/50 text-teal-900 dark:text-teal-100'
                              : d.spent < 300
                              ? 'bg-amber-500/25 border-amber-400/60 text-amber-900 dark:text-amber-200'
                              : 'bg-rose-500/30 border-rose-400/60 text-rose-900 dark:text-rose-200';
                          return (
                            <div
                              key={d.dateStr}
                              title={`${d.dateStr}: ${formatMAD(d.spent, lang)}`}
                              className={`h-8 rounded-lg border flex flex-col items-center justify-center text-[10px] font-mono tabular-nums font-bold ${cls}`}
                            >
                              {d.dayNum}
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Month-over-Month Open Classification Comparison */}
                    <div className="lg:col-span-6 p-4 sm:p-5 rounded-2xl bg-neutral-50 dark:bg-neutral-800/40 border border-neutral-200/80 dark:border-neutral-700/80 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="text-xs sm:text-sm font-extrabold text-neutral-900 dark:text-white flex items-center gap-2">
                          <TrendingUp className="w-4 h-4 text-teal-700 dark:text-emerald-400" />
                          <span>
                            {lang === 'ar' ? 'مقارنة التصنيف المفتوح بالشهر السابق (Δ)' : 'Comparaison Ouverte vs Mois Précédent'}
                          </span>
                        </h4>
                        <span className="text-[11px] text-neutral-500 font-mono">
                          {prevBudget ? getMonthLabel(prevBudget.year, prevBudget.month, lang) : '—'}
                        </span>
                      </div>

                      {!prevOpen ? (
                        <p className="text-xs text-neutral-400 py-8 text-center">
                          {lang === 'ar'
                            ? 'أضف بيانات الشهر السابق لعرض نسبة التغير لكل فئة مفتوحة.'
                            : 'Ajoutez le mois précédent pour comparer les catégories.'}
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {OPEN_EXPENSE_NATURE_ORDER.map((natKey) => {
                            const curEntry = curOpen.byNature[natKey];
                            const prevEntry = prevOpen.byNature[natKey];
                            const curVal = curEntry?.amount || 0;
                            const prevVal = prevEntry?.amount || 0;
                            const delta = curVal - prevVal;
                            const pct = prevVal > 0 ? Math.round((delta / prevVal) * 100) : curVal > 0 ? 100 : 0;
                            const isDown = delta <= 0;
                            return (
                              <div
                                key={natKey}
                                className="p-2.5 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 flex items-center justify-between gap-3"
                              >
                                <div className="min-w-0">
                                  <p className="text-xs font-extrabold text-neutral-900 dark:text-white truncate">
                                    {curEntry?.emoji} {curEntry?.label}
                                  </p>
                                  <p className="text-[10.5px] text-neutral-500 font-mono tabular-nums mt-0.5">
                                    {formatMAD(prevVal, lang)} ← <strong className="text-neutral-800 dark:text-neutral-200">{formatMAD(curVal, lang)}</strong>
                                  </p>
                                </div>
                                <span
                                  className={`px-2 py-0.5 rounded-lg text-[11px] font-black font-mono tabular-nums shrink-0 ${
                                    isDown
                                      ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                                      : 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300'
                                  }`}
                                >
                                  {delta > 0 ? '+' : ''}
                                  {pct}%
                                </span>
                              </div>
                            );
                          })}

                          {/* Direct Unlinked Spend Delta Row */}
                          {(curOpen.directUnlinkedSpent > 0 || prevOpen.directUnlinkedSpent > 0) && (() => {
                            const curD = curOpen.directUnlinkedSpent;
                            const prevD = prevOpen.directUnlinkedSpent;
                            const deltaD = curD - prevD;
                            const pctD = prevD > 0 ? Math.round((deltaD / prevD) * 100) : curD > 0 ? 100 : 0;
                            return (
                              <div className="p-2.5 rounded-xl bg-sky-50/70 dark:bg-sky-950/20 border border-sky-200/80 dark:border-sky-800/60 flex items-center justify-between gap-3">
                                <div className="min-w-0">
                                  <p className="text-xs font-extrabold text-sky-900 dark:text-sky-200 truncate">
                                    🔓 {lang === 'ar' ? 'الصرف المباشر بدون ظرف' : 'Direct sans enveloppe'}
                                  </p>
                                  <p className="text-[10.5px] text-sky-700/80 dark:text-sky-300/80 font-mono tabular-nums mt-0.5">
                                    {formatMAD(prevD, lang)} ← <strong>{formatMAD(curD, lang)}</strong>
                                  </p>
                                </div>
                                <span
                                  className={`px-2 py-0.5 rounded-lg text-[11px] font-black font-mono tabular-nums shrink-0 ${
                                    deltaD <= 0
                                      ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                                      : 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300'
                                  }`}
                                >
                                  {deltaD > 0 ? '+' : ''}
                                  {pctD}%
                                </span>
                              </div>
                            );
                          })()}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* CALENDAR VIEW: تقويم المصاريف الشهري التفاعلي لرصد أيام الذروة والأيام البيضاء */}
      {/* ========================================================================= */}
      {(activeChartTab === 'all' || activeChartTab === 'calendar') && (
        <MonthlyExpensesCalendar
          months={months}
          selectedYear={selectedYear}
          initialMonth={currentBudget?.month || (new Date().getMonth() + 1)}
          lang={lang}
        />
      )}

      {/* ========================================================================= */}
      {/* NEW INDICATORS SECTION: مؤشرات الأداء البيانية المتقدمة ورادار التوفير والوتيرة */}
      {/* ========================================================================= */}
      {(activeChartTab === 'all' || activeChartTab === 'advanced_kpis') && (
        <div className="bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200/90 dark:border-neutral-800 p-5 sm:p-7 shadow-sm space-y-6 animate-in fade-in">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-neutral-100 dark:border-neutral-800 pb-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-emerald-600 to-teal-500 text-white flex items-center justify-center font-bold shadow-md shadow-emerald-500/20">
                <Gauge className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base sm:text-lg font-black text-neutral-900 dark:text-white flex items-center gap-2">
                  <span>{lang === 'ar' ? 'المؤشرات البيانية المتقدمة ومعدل وتيرة الصرف' : 'Nouveaux Indicateurs & Vélocité Budgétaire'}</span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700">
                    {lang === 'ar' ? 'تحليلات تنفيذية حية' : 'KPIs Exécutifs'}
                  </span>
                </h3>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                  {lang === 'ar'
                    ? 'رصد دقيق لمعدل الادخار، وتيرة الحرق اليومي (Burn Rate)، انحراف الميزانية، وأيام الأمان المالي للأخ فهد 👑'
                    : 'Taux d’épargne effectif, vélocité journalière et jours d’indépendance financière'}
                </p>
              </div>
            </div>
          </div>

          {/* 4 Advanced Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {/* Card 1: Savings Rate vs User Target */}
            <div className="p-4 rounded-2xl bg-gradient-to-br from-emerald-50/70 to-teal-50/30 dark:from-emerald-950/30 dark:to-teal-950/10 border border-emerald-200 dark:border-emerald-800/60 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between text-xs text-emerald-800 dark:text-emerald-300 font-bold mb-1">
                  <span>{lang === 'ar' ? 'معدل الادخار السنوي' : 'Taux d’Épargne'}</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-900 text-emerald-800 dark:text-emerald-200 font-mono tabular-nums">
                    {lang === 'ar' ? `الهدف: ${targetSavingsRate}%` : `Cible: ${targetSavingsRate}%`}
                  </span>
                </div>
                <div className="flex items-baseline gap-2 mt-2">
                  <span className="text-2xl sm:text-3xl font-black font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                    {averageSavingsRate}%
                  </span>
                  <span className="text-[11px] font-bold text-neutral-500">
                    {averageSavingsRate >= targetSavingsRate
                      ? (lang === 'ar' ? 'مطابق للهدف 🏆' : 'Objectif atteint 🏆')
                      : (lang === 'ar' ? 'قابل للتحسين' : 'À optimiser')}
                  </span>
                </div>
              </div>

              {/* Progress bar */}
              <div className="mt-3 space-y-1">
                <div className="w-full h-2 bg-neutral-200 dark:bg-neutral-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-emerald-500 to-teal-400 rounded-full transition-all duration-700"
                    style={{ width: `${Math.min(100, targetSavingsRate > 0 ? (averageSavingsRate / targetSavingsRate) * 100 : 0)}%` }}
                  />
                </div>
                <div className="flex justify-between text-[10px] text-neutral-400 font-mono tabular-nums">
                  <span>0%</span>
                  <span>{Math.round(targetSavingsRate / 2)}%</span>
                  <span>{targetSavingsRate}%</span>
                </div>
              </div>
            </div>

            {/* Card 2: Daily Burn Rate (MAD/day) */}
            <div className="p-4 rounded-2xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200/80 dark:border-neutral-700/80 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between text-xs text-neutral-700 dark:text-neutral-300 font-bold mb-1">
                  <span>{lang === 'ar' ? 'وتيرة الصرف اليومية (Burn Rate)' : 'Vélocité Journalière'}</span>
                  <Flame className="w-3.5 h-3.5 text-amber-500" />
                </div>
                <div className="flex items-baseline gap-2 mt-2">
                  <span className="text-2xl sm:text-3xl font-black font-mono text-neutral-900 dark:text-white">
                    {averageDailyBurn}
                  </span>
                  <span className="text-xs text-neutral-500 font-medium">{lang === 'ar' ? 'د.م / يوم' : 'MAD / j'}</span>
                </div>
              </div>

              <div className="mt-2 text-[11px] text-neutral-500 dark:text-neutral-400 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                <span>
                  {averageDailyBurn <= 200
                    ? (lang === 'ar' ? 'وتيرة هادئة ومتحكم بها' : 'Rythme modéré et maîtrisé')
                    : (lang === 'ar' ? 'وتيرة نشطة تتطلب مراقبة الكماليات' : 'Rythme soutenu')}
                </span>
              </div>
            </div>

            {/* Card 3: Net Cumulative Variance (Surplus / Deficit) */}
            <div className="p-4 rounded-2xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200/80 dark:border-neutral-700/80 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between text-xs text-neutral-700 dark:text-neutral-300 font-bold mb-1">
                  <span>{lang === 'ar' ? 'انحراف الميزانية الفعلي' : 'Écart Budgétaire Cumulé'}</span>
                  <Scale className="w-3.5 h-3.5 text-teal-600" />
                </div>
                <div className="flex items-baseline gap-2 mt-2">
                  <span className={`text-2xl sm:text-3xl font-black font-mono ${
                    totalCumulativeSurplus >= 0 ? 'text-teal-700 dark:text-teal-400' : 'text-rose-600 dark:text-rose-400'
                  }`}>
                    {totalCumulativeSurplus >= 0 ? '+' : ''}{formatMAD(totalCumulativeSurplus, lang)}
                  </span>
                </div>
              </div>

              <div className="mt-2 text-[11px] text-teal-700 dark:text-teal-300 font-medium">
                {totalCumulativeSurplus >= 0
                  ? (lang === 'ar' ? '✓ فائض نقدي متاح لشياطة الاحتياط' : '✓ Surplus net disponible')
                  : (lang === 'ar' ? '⚠️ عجز متراكم تم امتصاصه تلقائياً' : '⚠️ Déficit absorbé')}
              </div>
            </div>

            {/* Card 4: Financial Runway (Days of Survival) */}
            <div className="p-4 rounded-2xl bg-gradient-to-br from-amber-50/70 to-amber-100/40 dark:from-amber-950/40 dark:to-neutral-900 border border-amber-200 dark:border-amber-800/60 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between text-xs text-amber-900 dark:text-amber-200 font-bold mb-1">
                  <span>{lang === 'ar' ? 'أيام الأمان المالي (Runway)' : 'Jours d’Indépendance'}</span>
                  <ShieldCheck className="w-3.5 h-3.5 text-amber-600" />
                </div>
                <div className="flex items-baseline gap-2 mt-2">
                  <span className="text-2xl sm:text-3xl font-black font-mono text-amber-700 dark:text-amber-400">
                    {runwayDays}
                  </span>
                  <span className="text-xs text-neutral-600 dark:text-neutral-400 font-medium">
                    {lang === 'ar' ? `يوم (${runwayMonths} شهر)` : `jours (${runwayMonths} mois)`}
                  </span>
                </div>
              </div>

              <div className="mt-2 text-[10px] text-amber-800 dark:text-amber-300 leading-tight font-medium">
                {lang === 'ar'
                  ? 'تغطية نقدية كاملة لكافة مصاريف الكراء والفواتير الأساسية من المدخرات الحالية.'
                  : 'Couverture complète des charges fixes en cas d’imprévu.'}
              </div>
            </div>
          </div>

          {/* Open 5-Axis Classification Breakdown & Envelope vs Direct Comparison */}
          {analysisBudget && (() => {
            const openTotals = calculateOpenClassificationTotals(analysisBudget, categoriesMeta, lang);
            const totalS = Math.max(1, openTotals.totalSpent);
            const envPct = openTotals.totalSpent > 0 ? Math.round((openTotals.fromEnvelopesSpent / totalS) * 100) : 0;
            const dirPct = openTotals.totalSpent > 0 ? Math.max(0, 100 - envPct) : 0;
            const extraCustomKeys = Object.keys(openTotals.byNature).filter(
              (k) => !(OPEN_EXPENSE_NATURE_ORDER as readonly string[]).includes(k) && openTotals.byNature[k].amount > 0
            );
            return (
              <div className="p-4 sm:p-5 bg-neutral-50 dark:bg-neutral-800/40 rounded-2xl border border-neutral-200/80 dark:border-neutral-700/80 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs sm:text-sm font-extrabold text-neutral-900 dark:text-white flex items-center gap-2">
                      <span>🧭</span>
                      <span>
                        {lang === 'ar'
                          ? `التوزيع المفتوح لمصاريف ${getMonthLabel(analysisBudget.year, analysisBudget.month, lang)} (الأظرفة vs المباشر)`
                          : `Classification Ouverte (${getMonthLabel(analysisBudget.year, analysisBudget.month, lang)})`}
                      </span>
                    </h4>
                    <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
                      {lang === 'ar'
                        ? 'يشمل المصاريف المسحوبة من الأظرفة والمصاريف المباشرة من الحسابات دون التأثير على الأظرفة'
                        : 'Inclut les dépenses sur enveloppes et les dépenses directes sans enveloppe'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono tabular-nums">
                    <span className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 font-bold">
                      ✉️ {lang === 'ar' ? 'من الأظرفة:' : 'Enveloppes :'} {formatMAD(openTotals.fromEnvelopesSpent, lang)} ({envPct}%)
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800 font-bold">
                      🔓 {lang === 'ar' ? 'مباشر بدون ظرف:' : 'Direct :'} {formatMAD(openTotals.directUnlinkedSpent, lang)} ({dirPct}%)
                    </span>
                  </div>
                </div>

                {/* Split Meter */}
                <div className="w-full h-2.5 rounded-full bg-neutral-200 dark:bg-neutral-800 overflow-hidden flex">
                  {openTotals.totalSpent > 0 && (
                    <>
                      <div style={{ width: `${envPct}%` }} className="h-full bg-emerald-600 transition-all duration-500" />
                      <div style={{ width: `${dirPct}%` }} className="h-full bg-sky-500 transition-all duration-500" />
                    </>
                  )}
                </div>

                {/* 5 Open Axes + Custom Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                  {OPEN_EXPENSE_NATURE_ORDER.map((natKey) => {
                    const entry = openTotals.byNature[natKey];
                    const meta = OPEN_EXPENSE_NATURES[natKey];
                    const amt = entry?.amount || 0;
                    const pct = openTotals.totalSpent > 0 ? Math.round((amt / totalS) * 100) : 0;
                    return (
                      <div
                        key={natKey}
                        className="p-3 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 space-y-1.5"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-neutral-800 dark:text-neutral-200 truncate">
                            {meta.emoji} {lang === 'ar' ? meta.shortAr : meta.shortFr}
                          </span>
                          <span className="text-[10px] font-mono text-neutral-400">{pct}%</span>
                        </div>
                        <div className={`text-sm font-black font-mono tabular-nums ${meta.textClass}`}>
                          {formatMAD(amt, lang)}
                        </div>
                        <div className="w-full h-1.5 bg-neutral-100 dark:bg-neutral-800 rounded-full overflow-hidden">
                          <div style={{ width: `${Math.min(100, pct)}%` }} className={`h-full rounded-full ${meta.barClass}`} />
                        </div>
                        <div className="text-[10px] text-neutral-400 font-mono">
                          {entry?.count || 0} {lang === 'ar' ? 'عملية' : 'op.'}
                        </div>
                      </div>
                    );
                  })}
                  {extraCustomKeys.map((natKey) => {
                    const entry = openTotals.byNature[natKey];
                    const pct = openTotals.totalSpent > 0 ? Math.round((entry.amount / totalS) * 100) : 0;
                    return (
                      <div
                        key={natKey}
                        className="p-3 rounded-xl bg-white dark:bg-neutral-900 border border-purple-200/80 dark:border-purple-800/50 space-y-1.5"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-neutral-800 dark:text-neutral-200 truncate">
                            {entry.emoji} {entry.label}
                          </span>
                          <span className="text-[10px] font-mono text-neutral-400">{pct}%</span>
                        </div>
                        <div className={`text-sm font-black font-mono tabular-nums ${entry.textClass}`}>
                          {formatMAD(entry.amount, lang)}
                        </div>
                        <div className="w-full h-1.5 bg-neutral-100 dark:bg-neutral-800 rounded-full overflow-hidden">
                          <div style={{ width: `${Math.min(100, pct)}%` }} className={`h-full rounded-full ${entry.barClass}`} />
                        </div>
                        <div className="text-[10px] text-neutral-400 font-mono">
                          {entry.count} {lang === 'ar' ? 'عملية' : 'op.'}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          {/* Monthly Variance & Savings Rate Chart Comparison */}
          <div className="p-4 sm:p-5 bg-neutral-50 dark:bg-neutral-800/40 rounded-2xl border border-neutral-200/80 dark:border-neutral-700/80 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h4 className="text-xs sm:text-sm font-extrabold text-neutral-900 dark:text-white flex items-center gap-2">
                <span>📈</span>
                <span>{lang === 'ar' ? 'منحنى معدل الادخار وانحراف الميزانية عبر شهور السنة:' : 'Évolution du Taux d’Épargne et Écarts Mensuels :'}</span>
              </h4>
              <div className="flex items-center gap-3 text-[11px] text-neutral-500 font-medium">
                <span className="flex items-center gap-1">
                  <span className="w-3 h-3 rounded-md bg-emerald-500" />
                  <span>{lang === 'ar' ? 'فائض (+) / ادخار' : 'Surplus'}</span>
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-3 h-3 rounded-md bg-rose-500" />
                  <span>{lang === 'ar' ? 'تجاوز (-) / عجز' : 'Dépassement'}</span>
                </span>
              </div>
            </div>

            {/* Monthly KPI Bars Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
              {yearMonthsData.map((m) => {
                if (!m.hasData) {
                  return (
                    <div
                      key={m.monthNum}
                      className="p-2.5 rounded-xl border border-dashed border-neutral-200 dark:border-neutral-700/60 bg-white/40 dark:bg-neutral-900/40 text-center text-[11px] text-neutral-400"
                    >
                      <span className="font-bold block text-neutral-500 dark:text-neutral-400">{m.monthName}</span>
                      <span className="text-[10px] mt-1 block">—</span>
                    </div>
                  );
                }

                const isSurplus = m.variance >= 0;
                return (
                  <div
                    key={m.monthNum}
                    className={`p-3 rounded-2xl border transition-all ${
                      isSurplus
                        ? 'bg-white dark:bg-neutral-900 border-emerald-200 dark:border-emerald-800/60 hover:shadow-sm'
                        : 'bg-white dark:bg-neutral-900 border-rose-200 dark:border-rose-800/60 hover:shadow-sm'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-bold mb-1">
                      <span className="text-neutral-900 dark:text-white">{m.monthName}</span>
                      <span className={`text-[10px] px-1.5 py-0.5 rounded-md font-mono ${
                        m.savingsRate >= 20
                          ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300'
                          : 'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300'
                      }`}>
                        {m.savingsRate}%
                      </span>
                    </div>

                    {/* Progress Bar of Savings */}
                    <div className="w-full h-1.5 bg-neutral-100 dark:bg-neutral-700 rounded-full overflow-hidden my-2">
                      <div
                        className={`h-full rounded-full ${m.savingsRate >= 20 ? 'bg-emerald-500' : 'bg-amber-500'}`}
                        style={{ width: `${Math.min(100, (m.savingsRate / 30) * 100)}%` }}
                      />
                    </div>

                    <div className="flex items-center justify-between text-[10px] text-neutral-500 dark:text-neutral-400 font-mono pt-1 border-t border-neutral-100 dark:border-neutral-800">
                      <span>{lang === 'ar' ? 'الفارق:' : 'Écart:'}</span>
                      <span className={`font-bold ${isSurplus ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600'}`}>
                        {isSurplus ? '+' : ''}{formatMAD(m.variance, lang)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-[10px] text-neutral-400 font-mono mt-0.5">
                      <span>{lang === 'ar' ? 'الوتيرة:' : 'Rythme:'}</span>
                      <span className="text-neutral-700 dark:text-neutral-300 font-bold">
                        {m.dailyBurnRate} {lang === 'ar' ? 'د.م/ي' : 'MAD/j'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 50/30/20 Compliance Matrix Card (Actual Open Spending vs Planned Envelopes) */}
          <div className="p-4 sm:p-5 bg-gradient-to-r from-emerald-950 via-teal-950 to-slate-900 text-white rounded-2xl border border-emerald-500/40 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h4 className="text-xs sm:text-sm font-extrabold text-amber-300 flex items-center gap-2">
                <span>🎯</span>
                <span>{lang === 'ar' ? 'مصفوفة مطابقة قاعدة 50/30/20 (الصرف المفتوح الفعلي vs المخطط):' : 'Matrice de Conformité 50/30/20 (Réel vs Planifié) :'}</span>
              </h4>
              <span className="text-[11px] font-mono text-emerald-200">
                {totalAnnualSpent > 0
                  ? (lang === 'ar' ? `صرف فعلي: ${formatMAD(totalAnnualSpent, lang)}` : `Réel : ${formatMAD(totalAnnualSpent, lang)}`)
                  : (lang === 'ar' ? 'تقييم شامل على مدار السنة' : 'Bilan Annuel Global')}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
              <div className="p-3 bg-white/5 rounded-xl border border-white/10">
                <div className="flex justify-between text-xs text-neutral-300">
                  <span>{lang === 'ar' ? 'التغذية والأساسيات' : 'Alimentation & Besoins'}</span>
                  <span className="font-mono font-bold text-emerald-300">{actualNeedsRatio}% / 50%</span>
                </div>
                <div className="w-full h-1.5 bg-white/10 rounded-full mt-2 overflow-hidden">
                  <div className="h-full bg-emerald-400" style={{ width: `${Math.min(100, (actualNeedsRatio / 50) * 100)}%` }} />
                </div>
                <span className="text-[10px] text-neutral-400 mt-1 block font-mono">
                  {lang === 'ar' ? `مخطط الأظرفة: ${essentialsRatio}%` : `Enveloppes : ${essentialsRatio}%`} ·{' '}
                  {actualNeedsRatio <= 55
                    ? lang === 'ar' ? '✓ ضمن الحدود' : '✓ Maîtrisé'
                    : lang === 'ar' ? '⚠️ فوق السقف' : '⚠️ Élevé'}
                </span>
              </div>

              <div className="p-3 bg-white/5 rounded-xl border border-white/10">
                <div className="flex justify-between text-xs text-neutral-300">
                  <span>{lang === 'ar' ? 'الكماليات وDivers' : 'Loisirs & Divers'}</span>
                  <span className="font-mono font-bold text-amber-300">{actualWantsRatio}% / 30%</span>
                </div>
                <div className="w-full h-1.5 bg-white/10 rounded-full mt-2 overflow-hidden">
                  <div className="h-full bg-amber-400" style={{ width: `${Math.min(100, (actualWantsRatio / 30) * 100)}%` }} />
                </div>
                <span className="text-[10px] text-neutral-400 mt-1 block font-mono">
                  {lang === 'ar' ? `مخطط الأظرفة: ${occasionsRatio}%` : `Enveloppes : ${occasionsRatio}%`} ·{' '}
                  {actualWantsRatio <= 30
                    ? lang === 'ar' ? '✓ تحكم ممتاز' : '✓ Excellent'
                    : lang === 'ar' ? '⚠️ قرب السقف' : '⚠️ Proche plafond'}
                </span>
              </div>

              <div className="p-3 bg-white/5 rounded-xl border border-white/10">
                <div className="flex justify-between text-xs text-neutral-300">
                  <span>{lang === 'ar' ? 'التوفير والديون' : 'Épargne & Dettes'}</span>
                  <span className="font-mono font-bold text-teal-300">{actualSavingsRatio}% / 20%</span>
                </div>
                <div className="w-full h-1.5 bg-white/10 rounded-full mt-2 overflow-hidden">
                  <div className="h-full bg-teal-400" style={{ width: `${Math.min(100, (actualSavingsRatio / 20) * 100)}%` }} />
                </div>
                <span className="text-[10px] text-neutral-400 mt-1 block font-mono">
                  {lang === 'ar' ? `مخطط الأظرفة: ${debtsRatio}%` : `Enveloppes : ${debtsRatio}%`} ·{' '}
                  {Math.max(actualSavingsRatio, debtsRatio) >= 15
                    ? lang === 'ar' ? '✓ ادخار نشط' : '✓ Actif'
                    : lang === 'ar' ? '⚠️ تعزيز التوفير' : '⚠️ À renforcer'}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* LAST 3 MONTHS TOTAL EXPENSES EVOLUTION (Recharts)                         */}
      {/* ========================================================================= */}
      {(activeChartTab === 'all' || activeChartTab === 'last_3_months') && (
        <LastThreeMonthsRechartsChart
          months={months}
          anchorBudget={comparisonCurrentBudget || analysisBudget}
          lang={lang}
          onNavigateToMonth={onNavigateToMonth}
        />
      )}

      {/* ========================================================================= */}
      {/* ENVELOPES COMPARISON & RECHARTS DISTRIBUTION (User Request)               */}
      {/* ========================================================================= */}
      {(activeChartTab === 'all' || activeChartTab === 'envelope_comparison') && comparisonCurrentBudget && (
        <div className="space-y-6">
          {/* Recharts chart showing distribution among envelopes in current financial month */}
          <CurrentMonthEnvelopesRechartsChart
            budget={comparisonCurrentBudget}
            categoriesMeta={categoriesMeta}
            lang={lang}
          />

          {/* Table comparing current financial month vs previous financial month per envelope */}
          <EnvelopesMonthComparisonTable
            currentBudget={comparisonCurrentBudget}
            previousBudget={comparisonPreviousBudget}
            categoriesMeta={categoriesMeta}
            lang={lang}
            onNavigateToMonth={onNavigateToMonth}
          />
        </div>
      )}

      {/* ========================================================================= */}
      {/* CHART 1: توزيع المصاريف التفاعلي حسب الفئات (Recharts)                     */}
      {/* ========================================================================= */}
      {(activeChartTab === 'all' || activeChartTab === 'donut') && (
        <AnnualCategoryRechartsCard
          months={months}
          selectedYear={selectedYear}
          analysisBudget={analysisBudget}
          categoriesMeta={categoriesMeta}
          lang={lang}
          onNavigateToMonth={onNavigateToMonth}
        />
      )}

      {/* ========================================================================= */}
      {/* CHART 2: مبيان المقارنة الشهري: الراتب مقابل المصروف (الأظرفة + المباشر)   */}
      {/* ========================================================================= */}
      {(activeChartTab === 'all' || activeChartTab === 'bars') && (
        <div className="bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200/90 dark:border-neutral-800 p-5 sm:p-7 shadow-sm space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-neutral-100 dark:border-neutral-800 pb-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center font-bold">
                <BarChart3 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-neutral-900 dark:text-white flex items-center gap-2">
                  <span>{lang === 'ar' ? 'المبيان الثاني: الدخل مقابل المصاريف (الأظرفة + المباشر) والفائض' : 'Graphique 2 : Revenus vs Dépenses (Env. + Direct) vs Épargne'}</span>
                </h3>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  {lang === 'ar' ? 'تتبع فارق السيولة مع تفكيك المصروف إلى مسحوب من الأظرفة وصرف مباشر من الحسابات' : 'Évolution mensuelle des rentrées, enveloppes et dépenses directes'}
                </p>
              </div>
            </div>

            {/* Quick legend */}
            <div className="flex flex-wrap items-center gap-3 text-xs font-semibold">
              <div className="flex items-center gap-1.5">
                <div className="w-3 h-3 rounded bg-emerald-600" />
                <span>{lang === 'ar' ? 'الراتب' : 'Salaire'}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <div className="w-3 h-3 rounded bg-amber-500" />
                <span>{lang === 'ar' ? 'من الأظرفة' : 'Enveloppes'}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <div className="w-3 h-3 rounded bg-sky-500" />
                <span>{lang === 'ar' ? 'مباشر' : 'Direct'}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <div className="w-3 h-3 rounded bg-teal-500" />
                <span>{lang === 'ar' ? 'الفائض / الشياطة' : 'Surplus'}</span>
              </div>
            </div>
          </div>

          {/* Multi-Bar Chart with Stacked Spent Bar (From Envelopes + Direct Unlinked) */}
          <div className="p-4 bg-neutral-50 dark:bg-neutral-800/40 rounded-2xl border border-neutral-200/80 dark:border-neutral-700/80">
            <div className="h-64 sm:h-72 w-full flex items-end gap-2 sm:gap-4 pt-6 pb-2 px-2 overflow-x-auto">
              {yearMonthsData.map((m) => {
                const isHovered = hoveredMonth === m.monthNum;
                const salaryHeight = m.hasData && maxMonthSalary > 0 ? (m.salary / maxMonthSalary) * 100 : 0;
                const spentHeight = m.hasData && maxMonthSalary > 0 ? (m.totalSpent / maxMonthSalary) * 100 : 0;
                const surplusHeight = m.hasData && maxMonthSalary > 0 ? (m.surplusActual / maxMonthSalary) * 100 : 0;
                const envSharePct = m.totalSpent > 0 ? (m.fromEnvelopesSpent / m.totalSpent) * 100 : 100;
                const dirSharePct = m.totalSpent > 0 ? (m.directUnlinkedSpent / m.totalSpent) * 100 : 0;

                return (
                  <div
                    key={m.monthNum}
                    onMouseEnter={() => setHoveredMonth(m.monthNum)}
                    onMouseLeave={() => setHoveredMonth(null)}
                    onClick={() => onNavigateToMonth(selectedYear, m.monthNum)}
                    className={`relative flex-1 min-w-[50px] sm:min-w-[65px] h-full flex flex-col justify-end items-center cursor-pointer group transition-all p-1 rounded-xl ${
                      isHovered ? 'bg-white dark:bg-neutral-800 shadow-md ring-2 ring-emerald-500' : 'hover:bg-white/60 dark:hover:bg-neutral-800/50'
                    }`}
                  >
                    {/* Tooltip on hover */}
                    {isHovered && m.hasData && (
                      <div className="absolute -top-10 bg-neutral-900 text-white text-[10px] font-mono py-1 px-2 rounded-lg shadow-lg z-20 whitespace-nowrap animate-in fade-in">
                        {m.monthName}: {formatMAD(m.totalSpent, lang)}
                        {m.directUnlinkedSpent > 0
                          ? ` (${lang === 'ar' ? 'مباشر' : 'direct'} ${Math.round(m.directUnlinkedSpent)})`
                          : ''}{' '}
                        / {formatMAD(m.salary, lang)}
                      </div>
                    )}

                    {/* Bars group */}
                    <div className="w-full flex items-end justify-center gap-1 h-[85%]">
                      {m.hasData ? (
                        <>
                          {/* Salary Bar */}
                          <div
                            style={{ height: `${Math.max(8, salaryHeight)}%` }}
                            className="w-3 sm:w-4 bg-emerald-600 rounded-t-md transition-all duration-500 hover:brightness-110"
                            title={`${lang === 'ar' ? 'الراتب' : 'Salaire'}: ${formatMAD(m.salary, lang)}`}
                          />
                          {/* Stacked Spent Bar (Envelopes + Direct Unlinked) */}
                          <div
                            style={{ height: `${Math.max(m.totalSpent > 0 ? 8 : 3, spentHeight)}%` }}
                            className="w-3 sm:w-4 rounded-t-md overflow-hidden flex flex-col-reverse transition-all duration-500 hover:brightness-110"
                            title={`${lang === 'ar' ? 'المصروف' : 'Dépensé'}: ${formatMAD(m.totalSpent, lang)} (${lang === 'ar' ? 'أظرفة' : 'Env'}: ${formatMAD(m.fromEnvelopesSpent, lang)} | ${lang === 'ar' ? 'مباشر' : 'Direct'}: ${formatMAD(m.directUnlinkedSpent, lang)})`}
                          >
                            {m.fromEnvelopesSpent > 0 && (
                              <div
                                style={{ height: `${envSharePct}%` }}
                                className={`w-full ${m.totalSpent > m.salary ? 'bg-rose-500' : 'bg-amber-500'}`}
                              />
                            )}
                            {m.directUnlinkedSpent > 0 && (
                              <div style={{ height: `${dirSharePct}%` }} className="w-full bg-sky-500" />
                            )}
                            {m.totalSpent === 0 && <div className="w-full h-full bg-neutral-300 dark:bg-neutral-600" />}
                          </div>
                          {/* Surplus Bar */}
                          <div
                            style={{ height: `${Math.max(4, surplusHeight)}%` }}
                            className="w-2.5 sm:w-3.5 bg-teal-500 rounded-t-md transition-all duration-500 hover:brightness-110"
                            title={`${lang === 'ar' ? 'الفائض' : 'Surplus'}: ${formatMAD(m.surplusActual, lang)}`}
                          />
                        </>
                      ) : (
                        <div className="w-full h-2 bg-neutral-200 dark:bg-neutral-700/60 rounded" />
                      )}
                    </div>

                    {/* Month Label */}
                    <span className="text-[11px] font-bold text-neutral-600 dark:text-neutral-400 mt-2 truncate w-full text-center">
                      {m.monthName.slice(0, 5)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Dynamic Financial Commentary Card for Bar Chart */}
          {(() => {
            const overspentMonths = activeMonths.filter((m) => m.totalSpent > m.salary);
            const envPctYear = totalAnnualSpent > 0 ? Math.round((totalAnnualFromEnvelopes / totalAnnualSpent) * 100) : 0;
            const dirPctYear = totalAnnualSpent > 0 ? Math.max(0, 100 - envPctYear) : 0;
            return (
              <div className="bg-neutral-50 dark:bg-neutral-800/60 rounded-2xl p-5 border border-neutral-200/80 dark:border-neutral-700/80 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-bold text-neutral-900 dark:text-white flex items-center gap-2">
                    <span>📊</span>
                    <span>{lang === 'ar' ? 'التحليل المالي لمنحنى الدخل والمصاريف:' : 'Analyse de la courbe Revenus / Dépenses :'}</span>
                  </h4>
                  <span className="text-xs font-mono tabular-nums font-bold text-teal-700 dark:text-teal-300 bg-teal-100 dark:bg-teal-950/60 px-2.5 py-0.5 rounded-lg">
                    {lang === 'ar'
                      ? `فائض تراكمي: ${totalAnnualSalary - totalAnnualSpent >= 0 ? '+' : ''}${formatMAD(totalAnnualSalary - totalAnnualSpent, lang)}`
                      : `Surplus cumulé : ${totalAnnualSalary - totalAnnualSpent >= 0 ? '+' : ''}${formatMAD(totalAnnualSalary - totalAnnualSpent, lang)}`}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs text-neutral-700 dark:text-neutral-300">
                  <div className="p-3 bg-white dark:bg-neutral-900 rounded-xl border border-neutral-200/70 dark:border-neutral-800 space-y-1">
                    <span className="font-bold text-emerald-800 dark:text-emerald-300 block">
                      {lang === 'ar' ? '🏆 وضعية السقف الشهري والسيولة:' : 'Stabilité des rentrées :'}
                    </span>
                    <p>
                      {overspentMonths.length === 0
                        ? lang === 'ar'
                          ? 'لم تتجاوز المصاريف الإجمالية (الأظرفة + المباشر) سقف الأجرة في أي من الأشهر المسجلة، ما يحافظ على توازن السيولة.'
                          : 'Les dépenses totales restent inférieures aux revenus sur tous les mois enregistrés.'
                        : lang === 'ar'
                        ? `تم تسجيل تجاوز لسقف الأجرة في ${overspentMonths.length} شهر (${overspentMonths.map((o) => o.monthName).join('، ')})؛ يُنصح بمراجعة المصاريف المباشرة والكماليات في هذه الفترات.`
                        : `Dépassement du revenu constaté sur ${overspentMonths.length} mois (${overspentMonths.map((o) => o.monthName).join(', ')}).`}
                    </p>
                  </div>

                  <div className="p-3 bg-white dark:bg-neutral-900 rounded-xl border border-neutral-200/70 dark:border-neutral-800 space-y-1">
                    <span className="font-bold text-teal-800 dark:text-teal-300 block">
                      {lang === 'ar' ? '🧭 توازن الأظرفة مقابل الصرف المباشر:' : 'Répartition Enveloppes vs Direct :'}
                    </span>
                    <p>
                      {lang === 'ar'
                        ? `من أصل ${formatMAD(totalAnnualSpent, lang)} مصاريف سنوية، مرّ ${envPctYear}% عبر الأظرفة و${dirPctYear}% كصرف مباشر من الحسابات البنكية/النقدية.`
                        : `Sur ${formatMAD(totalAnnualSpent, lang)} dépensés, ${envPctYear}% passent par les enveloppes et ${dirPctYear}% en dépenses directes.`}
                    </p>
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* ========================================================================= */}
      {/* CHART: مبيان المصاريف الكلية حسب الأسابيع (Total Expenses by Weeks S1-S4) */}
      {/* ========================================================================= */}
      {(activeChartTab === 'all' || activeChartTab === 'weekly_total') && (
        <div className="bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200/90 dark:border-neutral-800 p-5 sm:p-7 shadow-sm space-y-6 animate-in fade-in">
          {/* Header & Controls */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-neutral-100 dark:border-neutral-800 pb-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold shrink-0">
                <BarChart3 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-neutral-900 dark:text-white flex flex-wrap items-center gap-2">
                  <span>{lang === 'ar' ? 'مبيان المصاريف الكلية حسب الأسابيع (S1 – S4)' : 'Graphique des Dépenses Totales par Semaine (S1 – S4)'}</span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                    {lang === 'ar' ? 'جميع الفئات والأظرفة' : 'Toutes catégories'}
                  </span>
                </h3>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                  {weeklyChartBudget
                    ? lang === 'ar'
                      ? `تتبع حجم الإنفاق الشامل أسبوعاً بأسبوع خلال ${getMonthLabel(weeklyChartBudget.year, weeklyChartBudget.month, lang)} · إجمالي الشهر: ${formatMAD(weeklyMonthTotalSpent, lang)}`
                      : `Répartition hebdomadaire complète · ${getMonthLabel(weeklyChartBudget.year, weeklyChartBudget.month, lang)}`
                    : lang === 'ar'
                    ? 'توزيع المصاريف الكلية عبر الأسابيع الأربعة'
                    : 'Dépenses totales par semaine'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {weeklyActiveInfo && (
                <span className="text-[11px] font-bold px-2.5 py-1 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 flex items-center gap-1">
                  <Zap className="w-3.5 h-3.5 text-amber-500" />
                  <span>
                    {lang === 'ar'
                      ? `الأسبوع المفعل: الأسبوع ${weeklyActiveInfo.activeWeek.weekNumber}`
                      : `Semaine active : S${weeklyActiveInfo.activeWeek.weekNumber}`}
                  </span>
                </span>
              )}

              {activeMonths.length > 0 && (
                <select
                  value={weeklyChartBudget?.id || ''}
                  onChange={(e) => setWeeklyChartMonthId(e.target.value)}
                  className="px-3 py-1.5 text-xs font-bold rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200 focus:outline-emerald-500"
                >
                  {activeMonths.map((am) => {
                    const mId = getMonthId(selectedYear, am.monthNum);
                    return (
                      <option key={mId} value={mId}>
                        {am.monthName} {selectedYear}
                      </option>
                    );
                  })}
                </select>
              )}
            </div>
          </div>

          {/* Stacked Bar Chart + Benchmark Line */}
          <div className="p-4 sm:p-5 bg-neutral-50 dark:bg-neutral-800/40 rounded-2xl border border-neutral-200/80 dark:border-neutral-700/80 space-y-4">
            {/* Legend & Benchmark Info (5 Open Axes) */}
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-3 font-semibold">
                <div className="flex items-center gap-1.5">
                  <div className="w-3 h-3 rounded bg-teal-600" />
                  <span className="text-neutral-700 dark:text-neutral-300">{lang === 'ar' ? 'التغذية' : 'Alimentation'}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <div className="w-3 h-3 rounded bg-emerald-600" />
                  <span className="text-neutral-700 dark:text-neutral-300">{lang === 'ar' ? 'الأساسيات' : 'Essentiels'}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <div className="w-3 h-3 rounded bg-amber-500" />
                  <span className="text-neutral-700 dark:text-neutral-300">{lang === 'ar' ? 'الكماليات' : 'Loisirs'}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <div className="w-3 h-3 rounded bg-indigo-600" />
                  <span className="text-neutral-700 dark:text-neutral-300">{lang === 'ar' ? 'التوفير والديون' : 'Épargne/Dettes'}</span>
                </div>
                {weeklyTotalData.some((w) => w.otherSpent > 0) && (
                  <div className="flex items-center gap-1.5">
                    <div className="w-3 h-3 rounded bg-sky-500" />
                    <span className="text-neutral-700 dark:text-neutral-300">{lang === 'ar' ? 'Divers / مخصصة' : 'Divers'}</span>
                  </div>
                )}
              </div>

              <div className="text-[11px] font-mono font-bold text-neutral-600 dark:text-neutral-300 bg-white dark:bg-neutral-900 px-2.5 py-1 rounded-lg border border-neutral-200 dark:border-neutral-700">
                {lang === 'ar'
                  ? `الخط المرجعي الأسبوعي (الأجرة ÷ 4): ${formatMAD(weeklyBenchmarkCeiling, lang)}`
                  : `Référence hebdo (Salaire ÷ 4) : ${formatMAD(weeklyBenchmarkCeiling, lang)}`}
              </div>
            </div>

            {/* Aligned Stacked Bar Chart Canvas (Headers + Shared 0-100% Plot Area + Footer Labels) */}
            <div className="px-2 sm:px-6 pt-3 pb-1 space-y-2">
              {/* Top Value Row */}
              <div className="grid grid-cols-4 gap-3 sm:gap-6">
                {weeklyTotalData.map((wk) => (
                  <div key={`top-${wk.weekNum}`} className="text-center">
                    <div className="text-xs sm:text-sm font-black font-mono tabular-nums text-neutral-900 dark:text-white">
                      {formatMAD(wk.totalSpent, lang)}
                    </div>
                    <div className="text-[10px] font-mono font-bold text-neutral-500 dark:text-neutral-400">
                      {wk.sharePercent}% {lang === 'ar' ? 'من الشهر' : 'du mois'}
                    </div>
                  </div>
                ))}
              </div>

              {/* Plot Area: Bars & Benchmark Line share exact 0% - 100% vertical scale */}
              <div className="relative h-44 sm:h-52 grid grid-cols-4 gap-3 sm:gap-6 items-end border-b border-neutral-200 dark:border-neutral-700">
                {/* Dashed Weekly Benchmark Line aligned to exact Y percentage */}
                <div
                  style={{
                    bottom: `${Math.min(98, Math.max(2, (weeklyBenchmarkCeiling / maxWeeklyTotalAmount) * 100))}%`,
                  }}
                  className="absolute inset-x-0 border-t-2 border-dashed border-amber-500/75 pointer-events-none z-10 flex justify-end"
                >
                  <span className="-translate-y-full mb-0.5 text-[10px] font-mono font-bold text-amber-700 dark:text-amber-300 bg-amber-50/95 dark:bg-amber-950/90 px-1.5 py-0.5 rounded border border-amber-200 dark:border-amber-800">
                    {formatMAD(weeklyBenchmarkCeiling, lang)}
                  </span>
                </div>

                {weeklyTotalData.map((wk) => {
                  const totalHeightPct = maxWeeklyTotalAmount > 0 ? (wk.totalSpent / maxWeeklyTotalAmount) * 100 : 0;
                  const foodPct = wk.totalSpent > 0 ? (wk.foodSpent / wk.totalSpent) * 100 : 0;
                  const essOnlyPct = wk.totalSpent > 0 ? (wk.essentialsOnlySpent / wk.totalSpent) * 100 : 0;
                  const occPct = wk.totalSpent > 0 ? (wk.occasionsSpent / wk.totalSpent) * 100 : 0;
                  const debtPct = wk.totalSpent > 0 ? (wk.debtsSpent / wk.totalSpent) * 100 : 0;
                  const otherPct = wk.totalSpent > 0 ? (wk.otherSpent / wk.totalSpent) * 100 : 0;
                  const isSelected = selectedWeekHover === wk.weekNum;

                  return (
                    <div
                      key={`bar-${wk.weekNum}`}
                      onMouseEnter={() => setSelectedWeekHover(wk.weekNum)}
                      onMouseLeave={() => setSelectedWeekHover(null)}
                      onClick={() => setSelectedWeekHover(isSelected ? null : wk.weekNum)}
                      className={`h-full flex items-end justify-center cursor-pointer rounded-t-2xl px-1 transition-all relative z-20 ${
                        wk.isActiveWeek
                          ? 'bg-emerald-50/60 dark:bg-emerald-950/25 ring-2 ring-emerald-500/70'
                          : isSelected
                          ? 'bg-white/80 dark:bg-neutral-800/70 shadow-sm ring-1 ring-neutral-300 dark:ring-neutral-600'
                          : 'hover:bg-white/60 dark:hover:bg-neutral-800/40'
                      }`}
                    >
                      <div className="w-12 sm:w-16 h-full flex items-end justify-center bg-neutral-200/40 dark:bg-neutral-700/30 rounded-t-xl overflow-hidden">
                        {wk.totalSpent > 0 ? (
                          <div
                            style={{ height: `${Math.max(4, totalHeightPct)}%` }}
                            className="w-full flex flex-col-reverse rounded-t-xl overflow-hidden transition-all duration-500 shadow-xs"
                          >
                            {foodPct > 0 && (
                              <div
                                style={{ height: `${foodPct}%` }}
                                className="w-full bg-teal-600 hover:brightness-110 transition-all"
                                title={`${lang === 'ar' ? 'التغذية' : 'Alimentation'}: ${formatMAD(wk.foodSpent, lang)}`}
                              />
                            )}
                            {essOnlyPct > 0 && (
                              <div
                                style={{ height: `${essOnlyPct}%` }}
                                className="w-full bg-emerald-600 hover:brightness-110 transition-all"
                                title={`${lang === 'ar' ? 'الأساسيات' : 'Essentiels'}: ${formatMAD(wk.essentialsOnlySpent, lang)}`}
                              />
                            )}
                            {occPct > 0 && (
                              <div
                                style={{ height: `${occPct}%` }}
                                className="w-full bg-amber-500 hover:brightness-110 transition-all"
                                title={`${lang === 'ar' ? 'الكماليات' : 'Loisirs'}: ${formatMAD(wk.occasionsSpent, lang)}`}
                              />
                            )}
                            {debtPct > 0 && (
                              <div
                                style={{ height: `${debtPct}%` }}
                                className="w-full bg-indigo-600 hover:brightness-110 transition-all"
                                title={`${lang === 'ar' ? 'التوفير والديون' : 'Épargne/Dettes'}: ${formatMAD(wk.debtsSpent, lang)}`}
                              />
                            )}
                            {otherPct > 0 && (
                              <div
                                style={{ height: `${otherPct}%` }}
                                className="w-full bg-sky-500 hover:brightness-110 transition-all"
                                title={`${lang === 'ar' ? 'Divers / أخرى' : 'Divers'}: ${formatMAD(wk.otherSpent, lang)}`}
                              />
                            )}
                          </div>
                        ) : (
                          <div className="w-full h-1.5 bg-neutral-300 dark:bg-neutral-600 rounded-t" />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Bottom Week Labels Row */}
              <div className="grid grid-cols-4 gap-3 sm:gap-6 pt-1">
                {weeklyTotalData.map((wk) => (
                  <div key={`lbl-${wk.weekNum}`} className="text-center">
                    <div className="text-xs font-extrabold text-neutral-900 dark:text-white flex items-center justify-center gap-1">
                      <span>{lang === 'ar' ? `الأسبوع ${wk.weekNum}` : `Semaine ${wk.weekNum}`}</span>
                      {wk.isActiveWeek && (
                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-600 text-white font-bold">
                          ⚡
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-neutral-500 dark:text-neutral-400 font-mono truncate mx-auto max-w-[110px]">
                      {wk.label}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* 4 Detailed Weekly Summary Cards (S1 - S4) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {weeklyTotalData.map((wk) => (
              <div
                key={wk.weekNum}
                className={`p-4 rounded-2xl border space-y-2.5 transition-all ${
                  wk.isActiveWeek
                    ? 'bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-400 dark:border-emerald-700'
                    : 'bg-neutral-50 dark:bg-neutral-800/60 border-neutral-200/80 dark:border-neutral-700/80'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-extrabold text-neutral-900 dark:text-white flex items-center gap-1.5">
                      <span>{lang === 'ar' ? `الأسبوع ${wk.weekNum}` : `Semaine ${wk.weekNum}`}</span>
                      {wk.isActiveWeek && (
                        <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-md bg-emerald-600 text-white">
                          {lang === 'ar' ? 'المفعل ⚡' : 'Actif ⚡'}
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-neutral-500 font-mono mt-0.5">{wk.label}</div>
                  </div>
                  <span className="text-xs font-mono font-bold text-neutral-600 dark:text-neutral-300 bg-white dark:bg-neutral-900 px-2 py-0.5 rounded-lg border border-neutral-200 dark:border-neutral-700">
                    {wk.count} {lang === 'ar' ? 'عملية' : 'op.'}
                  </span>
                </div>

                <div className="flex items-baseline justify-between pt-1">
                  <span className="text-base font-black font-mono tabular-nums text-neutral-900 dark:text-white">
                    {formatMAD(wk.totalSpent, lang)}
                  </span>
                  <span className="text-[11px] font-mono font-bold text-emerald-700 dark:text-emerald-400">
                    {wk.sharePercent}%
                  </span>
                </div>

                {/* Mini Fixed vs Variable Split Bar */}
                <div className="space-y-1">
                  <div className="w-full h-2 bg-neutral-200 dark:bg-neutral-700 rounded-full overflow-hidden flex">
                    {wk.totalSpent > 0 && (
                      <>
                        <div
                          style={{ width: `${(wk.fixedSpent / wk.totalSpent) * 100}%` }}
                          className="h-full bg-indigo-600"
                          title={`${lang === 'ar' ? 'ثابتة' : 'Fixes'}: ${formatMAD(wk.fixedSpent, lang)}`}
                        />
                        <div
                          style={{ width: `${(wk.variableSpent / wk.totalSpent) * 100}%` }}
                          className="h-full bg-amber-500"
                          title={`${lang === 'ar' ? 'متغيرة' : 'Variables'}: ${formatMAD(wk.variableSpent, lang)}`}
                        />
                      </>
                    )}
                  </div>
                  <div className="flex items-center justify-between text-[10px] text-neutral-500 dark:text-neutral-400 font-mono">
                    <span>{lang === 'ar' ? `ثابت: ${formatMAD(wk.fixedSpent, lang)}` : `Fixe: ${formatMAD(wk.fixedSpent, lang)}`}</span>
                    <span>{lang === 'ar' ? `متغير: ${formatMAD(wk.variableSpent, lang)}` : `Var: ${formatMAD(wk.variableSpent, lang)}`}</span>
                  </div>
                  <div className="flex items-center justify-between text-[10px] font-mono">
                    <span className="text-emerald-700 dark:text-emerald-400">
                      ✉️ {Math.round(wk.fromEnvelopesSpent)}
                    </span>
                    <span className="text-sky-700 dark:text-sky-400">
                      🔓 {lang === 'ar' ? 'مباشر' : 'Direct'} {Math.round(wk.directSpent)}
                    </span>
                  </div>
                </div>

                <div className="pt-2 border-t border-neutral-200/70 dark:border-neutral-700/70 flex items-center justify-between text-[10px]">
                  <span className="text-neutral-500">{lang === 'ar' ? 'المعدل اليومي:' : 'Moy/jour :'}</span>
                  <span className="font-mono font-bold text-neutral-800 dark:text-neutral-200">
                    {formatMAD(wk.dailyAverage, lang)} / {lang === 'ar' ? 'يوم' : 'j'}
                  </span>
                </div>
              </div>
            ))}
          </div>

          {/* Analytical Insights Strip */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <div className="p-3.5 rounded-2xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200/80 dark:border-neutral-700/80">
              <div className="font-bold text-amber-700 dark:text-amber-300 mb-1">
                {lang === 'ar' ? '🔥 أعلى أسبوع في الصرف الكلي:' : '🔥 Semaine la plus chargée :'}
              </div>
              <p className="text-neutral-700 dark:text-neutral-300">
                {peakWeekData && peakWeekData.totalSpent > 0
                  ? lang === 'ar'
                    ? `الأسبوع ${peakWeekData.weekNum} (${peakWeekData.label}) بمجموع ${formatMAD(peakWeekData.totalSpent, lang)} (${peakWeekData.sharePercent}% من مصاريف الشهر).`
                    : `Semaine ${peakWeekData.weekNum} : ${formatMAD(peakWeekData.totalSpent, lang)} (${peakWeekData.sharePercent}%).`
                  : lang === 'ar' ? 'لا توجد مصاريف مسجلة بعد.' : 'Aucune dépense.'}
              </p>
            </div>

            <div className="p-3.5 rounded-2xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200/80 dark:border-neutral-700/80">
              <div className="font-bold text-emerald-700 dark:text-emerald-300 mb-1">
                {lang === 'ar' ? '🌿 أخف أسبوع في المصاريف:' : '🌿 Semaine la plus économe :'}
              </div>
              <p className="text-neutral-700 dark:text-neutral-300">
                {lightestWeekData
                  ? lang === 'ar'
                    ? `الأسبوع ${lightestWeekData.weekNum} (${lightestWeekData.label}) بمجموع ${formatMAD(lightestWeekData.totalSpent, lang)} فقط.`
                    : `Semaine ${lightestWeekData.weekNum} : ${formatMAD(lightestWeekData.totalSpent, lang)}.`
                  : '—'}
              </p>
            </div>

            <div className="p-3.5 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60">
              <div className="font-bold text-emerald-800 dark:text-emerald-300 mb-1">
                {lang === 'ar' ? '⚡ وضعية الأسبوع المالي المفعل:' : '⚡ État de la semaine active :'}
              </div>
              {(() => {
                const activeStats = weeklyTotalData.find((w) => w.isActiveWeek) || weeklyTotalData[0];
                return (
                  <p className="text-neutral-700 dark:text-neutral-300">
                    {lang === 'ar'
                      ? `الأسبوع ${activeStats.weekNum}: صرفت فيه ${formatMAD(activeStats.totalSpent, lang)} (معدل ${formatMAD(activeStats.dailyAverage, lang)}/يوم).`
                      : `Semaine ${activeStats.weekNum} : ${formatMAD(activeStats.totalSpent, lang)} dépensés.`}
                  </p>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* CHART 3: مبيان التوزيع الأسبوعي لمصروف التغذية (Weekly Food Breakdown) */}
      {/* ========================================================================= */}
      {(activeChartTab === 'all' || activeChartTab === 'weekly') && (
        <div className="bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200/90 dark:border-neutral-800 p-5 sm:p-7 shadow-sm space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-neutral-100 dark:border-neutral-800 pb-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center font-bold">
                <ShoppingBag className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-neutral-900 dark:text-white flex items-center gap-2">
                  <span>{lang === 'ar' ? 'المبيان الثالث: وتيرة استهلاك ظرف التغذية (4 أسابيع)' : 'Graphique 3 : Rythme de l’Enveloppe Alimentation (4 semaines)'}</span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                    {lang === 'ar' ? 'مبيان تقدم أسبوعي' : 'Weekly Progress'}
                  </span>
                </h3>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  {lang === 'ar' ? 'توزيع مصروف الأكل الأسبوعي وتفادي نفاذ ميزانية التغذية قبل نهاية الشهر' : 'Gestion hebdomadaire pour éviter d’épuiser le budget courses'}
                </p>
              </div>
            </div>
            <span className="text-xs font-mono font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 px-3 py-1 rounded-xl border border-emerald-200 dark:border-emerald-800">
              {(() => {
                const totalFoodAlloc = weeklyFoodAllocation.reduce((s, v) => s + (Number(v) || 0), 0);
                const avgFoodWeek = Math.round(totalFoodAlloc / 4);
                return lang === 'ar'
                  ? `المعدل: ${formatMAD(avgFoodWeek, lang)} / أسبوعياً (${formatMAD(totalFoodAlloc, lang)} شهرياً)`
                  : `Moy : ${formatMAD(avgFoodWeek, lang)} / sem. (${formatMAD(totalFoodAlloc, lang)} / mois)`;
              })()}
            </span>
          </div>

          {/* 4 Weekly Visual Gauge Bars (Envelope Food + Direct Food classified expenses) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {weeklyExpenses.map((wk) => {
              const remaining = wk.allocated - wk.spent;
              const isOver = wk.spent > wk.allocated;

              return (
                <div
                  key={wk.weekNum}
                  className="p-4 rounded-2xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200/80 dark:border-neutral-700/80 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-neutral-900 dark:text-white">
                      {lang === 'ar' ? `الأسبوع ${wk.weekNum}` : `Semaine ${wk.weekNum}`}
                    </span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        isOver
                          ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                          : wk.ratio > 80
                          ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                          : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                      }`}
                    >
                      {wk.ratio}% {lang === 'ar' ? 'مستهلك' : 'utilisé'}
                    </span>
                  </div>

                  {/* Progress bar */}
                  <div className="w-full h-3 bg-neutral-200 dark:bg-neutral-700 rounded-full overflow-hidden">
                    <div
                      style={{ width: `${Math.min(100, wk.ratio)}%` }}
                      className={`h-full transition-all duration-500 rounded-full ${
                        isOver
                          ? 'bg-rose-500'
                          : wk.ratio > 80
                          ? 'bg-amber-500'
                          : 'bg-emerald-600'
                      }`}
                    />
                  </div>

                  <div className="flex items-center justify-between text-xs pt-1">
                    <span className="text-neutral-500 font-mono">
                      {lang === 'ar' ? 'صُرف: ' : 'Dépensé: '}
                      <strong className="text-neutral-900 dark:text-white">{formatMAD(wk.spent, lang)}</strong>
                    </span>
                    <span
                      className={`font-mono font-bold ${
                        isOver ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      {isOver
                        ? `${lang === 'ar' ? 'تجاوز: ' : 'Excès: '}${formatMAD(Math.abs(remaining), lang)}`
                        : `${lang === 'ar' ? 'بقي: ' : 'Reste: '}${formatMAD(remaining, lang)}`}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Analytical Commentary on Weekly Food */}
          <div className="bg-neutral-50 dark:bg-neutral-800/60 rounded-2xl p-5 border border-neutral-200/80 dark:border-neutral-700/80 space-y-3 text-xs leading-relaxed text-neutral-700 dark:text-neutral-300">
            <h4 className="font-bold text-neutral-900 dark:text-white flex items-center gap-2">
              <span>🛒</span>
              <span>{lang === 'ar' ? 'تحليل وتوجيهات تدبير ظرف التغذية المغربي:' : 'Analyse du panier alimentaire marocain :'}</span>
            </h4>
            <p>
              {lang === 'ar'
                ? '• الأسبوع الأول عادة ما يشهد النسبة الأكبر من المصاريف بسبب "تقضية الهري" (الزيت، السكر، الشاي، القطاني، مواد التنظيف). هذه نفقات أساسية تغذي باقي الشهر.'
                : '• La 1ère semaine concentre souvent les achats de fond (épicerie, huile, farine), ce qui est normal et bénéfique pour le reste du mois.'}
            </p>
            <p>
              {lang === 'ar'
                ? '• الأسابيع 2 و 3 و 4 تتوزع بانتظام على الخضر والفواكه واللحوم من السويقة أو المارشي، والتحكم فيها بصرامة يمنع كسر ميزانية التغذية أو الاقتراض من ظرف الكراء.'
                : '• Les semaines suivantes sont dédiées aux produits frais (marché, légumes, boucherie).'}
            </p>
            <p className="text-emerald-700 dark:text-emerald-400 font-semibold italic bg-emerald-50 dark:bg-emerald-950/30 p-2.5 rounded-xl border border-emerald-200/60 dark:border-emerald-800/60">
              {lang === 'ar'
                ? '«الشياطة اللي بقات من الأسبوع الأول أو الثاني.. ردها لصندوق العيد أو الطوارئ ولا تخليها تضيع ف السناك!»'
                : '« Le surplus d’une semaine doit être transféré directement vers vos objectifs financiers. »'}
            </p>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* CHART 4: مؤشر صحة الميزانية ورادار الأمان المالي (Financial Health Radar) */}
      {/* ========================================================================= */}
      {(activeChartTab === 'all' || activeChartTab === 'health') && (
        <div className="bg-gradient-to-br from-slate-900 via-neutral-900 to-emerald-950 text-white rounded-3xl p-6 sm:p-7 shadow-xl border border-emerald-500/30 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-4">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-amber-400/20 border border-amber-400/40 text-amber-300 flex items-center justify-center font-bold text-xl">
                🛡️
              </div>
              <div>
                <h3 className="text-base sm:text-lg font-black text-white flex items-center gap-2">
                  <span>{lang === 'ar' ? 'المبيان الرابع: رادار ومؤشر الأمان المالي الشامل' : 'Graphique 4 : Score & Radar de Santé Budgétaire'}</span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                    {lang === 'ar' ? 'فهد 👑' : 'Fahd'}
                  </span>
                </h3>
                <p className="text-xs text-neutral-300">
                  {lang === 'ar' ? 'مؤشر تركيبي يقيس الانضباط، خلو العجز، والقدرة على الادخار' : 'Indice composite de solidité financière'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-3xl font-black font-mono tabular-nums text-emerald-400">
                {healthScore}/100
              </span>
              <span className="text-xs text-emerald-200 font-bold bg-emerald-950/80 border border-emerald-500/40 px-2.5 py-1 rounded-xl">
                {activeMonths.length === 0
                  ? (lang === 'ar' ? 'لا توجد بيانات' : 'Aucune donnée')
                  : healthScore >= 80
                  ? (lang === 'ar' ? 'درجة ممتازة 🏆' : 'Excellente 🏆')
                  : (lang === 'ar' ? 'درجة جيدة 👍' : 'Bonne 👍')}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            {/* Pillar 1 */}
            <div className="p-4 rounded-2xl bg-white/5 border border-white/10 flex flex-col justify-between">
              <div>
                <span className="text-xs text-neutral-400 font-medium">{lang === 'ar' ? 'انضباط الأساسيات والتغذية' : 'Discipline Vital & Fixes'}</span>
                <p className="text-lg font-bold font-mono tabular-nums text-white mt-1">
                  {activeMonths.length === 0 ? '—' : (totalAnnualSpent > 0 ? actualNeedsRatio : essentialsRatio) <= 55 ? '100%' : '85%'}
                </p>
              </div>
              <span className="text-[10px] text-emerald-300 mt-2">✓ {lang === 'ar' ? 'حماية التغذية والكراء والفواتير' : 'Alimentation & charges protégées'}</span>
            </div>

            {/* Pillar 2 */}
            <div className="p-4 rounded-2xl bg-white/5 border border-white/10 flex flex-col justify-between">
              <div>
                <span className="text-xs text-neutral-400 font-medium">{lang === 'ar' ? 'كبح الكماليات وDivers' : 'Maîtrise Loisirs & Divers'}</span>
                <p className="text-lg font-bold font-mono tabular-nums text-white mt-1">
                  {activeMonths.length === 0 ? '—' : (totalAnnualSpent > 0 ? actualWantsRatio : occasionsRatio) <= 30 ? '95%' : '75%'}
                </p>
              </div>
              <span className="text-[10px] text-emerald-300 mt-2">✓ {lang === 'ar' ? 'ترشيد المصاريف المتنوعة والخرجات' : 'Extras et divers mesurés'}</span>
            </div>

            {/* Pillar 3 */}
            <div className="p-4 rounded-2xl bg-white/5 border border-white/10 flex flex-col justify-between">
              <div>
                <span className="text-xs text-neutral-400 font-medium">{lang === 'ar' ? 'القدرة على الادخار' : 'Capacité d’épargne'}</span>
                <p className="text-lg font-bold font-mono tabular-nums text-white mt-1">
                  {activeMonths.length === 0 ? '—' : Math.max(averageSavingsRate, debtsRatio) >= 15 ? '92%' : '80%'}
                </p>
              </div>
              <span className="text-[10px] text-emerald-300 mt-2">✓ {lang === 'ar' ? 'تغذية شياطة الاحتياط' : 'Réserve active'}</span>
            </div>

            {/* Pillar 4 */}
            <div className="p-4 rounded-2xl bg-white/5 border border-white/10 flex flex-col justify-between">
              <div>
                <span className="text-xs text-neutral-400 font-medium">{lang === 'ar' ? 'الالتزام بالأجل والديون' : 'Respect Échéances'}</span>
                <p className="text-lg font-bold font-mono tabular-nums text-white mt-1">
                  {activeMonths.length === 0 ? '—' : totalAnnualSpent <= totalAnnualSalary ? '100%' : '78%'}
                </p>
              </div>
              <span className="text-[10px] text-emerald-300 mt-2">✓ {lang === 'ar' ? 'خلو الغرامات والتأخير' : 'Zéro pénalité'}</span>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-white/10 border border-white/10 text-xs text-neutral-200 leading-relaxed">
            <strong className="text-amber-300 font-bold block mb-1">
              {lang === 'ar' ? 'خلاصة التحليل الشامل للأخ فهد:' : 'Synthèse Globale pour Fahd :'}
            </strong>
            {lang === 'ar'
              ? 'مؤشراتك المالية تعكس حكمة بالغة في التدبير اليومي والشهري؛ نظام الأظرفة المغربي يحميك من أي مفاجآت في نهاية الشهر، وشياطة الاحتياط تشكل حصناً مالياً حقيقياً لأي طارئ. استمر بنفس هذا الانضباط!'
              : 'Vos indicateurs financiers témoignent d’une excellente rigueur. Vos enveloppes vous protègent durablement.'}
          </div>
        </div>
      )}

      {/* Detailed Monthly Table */}
      <div className="bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200/90 dark:border-neutral-800 overflow-hidden shadow-sm">
        <div className="p-5 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between">
          <h3 className="text-sm font-bold text-neutral-900 dark:text-white flex items-center gap-2">
            <Calendar className="w-4 h-4 text-emerald-600" />
            <span>{t.yearTableTitle} {selectedYear}</span>
          </h3>
          <span className="text-xs text-neutral-400">{t.yearTableTip}</span>
        </div>

        <div className="overflow-x-auto">
          <table className={`w-full text-xs ${lang === 'ar' ? 'text-right' : 'text-left'}`}>
            <thead>
              <tr className="bg-neutral-50 dark:bg-neutral-800/60 border-b border-neutral-200 dark:border-neutral-800 text-neutral-500 font-medium">
                <th className="py-3 px-4 font-semibold">{t.monthCol}</th>
                <th className="py-3 px-4 font-semibold font-mono">{t.salaryCol}</th>
                <th className="py-3 px-4 font-semibold font-mono">{t.essentialsCol}</th>
                <th className="py-3 px-4 font-semibold font-mono">{t.occasionsCol}</th>
                <th className="py-3 px-4 font-semibold font-mono">{t.debtsCol}</th>
                <th className="py-3 px-4 font-semibold font-mono">{t.actualSpentCol}</th>
                <th className="py-3 px-4 font-semibold">{t.budgetStatusCol}</th>
                <th className="py-3 px-4 text-center">{t.actionCol}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800 font-mono">
              {yearMonthsData.map((m) => (
                <tr
                  key={m.monthNum}
                  className="hover:bg-neutral-50/80 dark:hover:bg-neutral-800/40 transition-colors"
                >
                  <td className="py-3 px-4 font-sans font-medium text-neutral-900 dark:text-white">
                    {m.monthName}
                  </td>
                  <td className="py-3 px-4 text-neutral-900 dark:text-white tabular-nums font-bold">
                    {m.hasData ? formatMAD(m.salary, lang) : '—'}
                  </td>
                  <td className="py-3 px-4 text-emerald-700 dark:text-emerald-400 tabular-nums">
                    {m.hasData ? formatMAD(m.essentialsAllocated, lang) : '—'}
                  </td>
                  <td className="py-3 px-4 text-amber-600 dark:text-amber-400 tabular-nums">
                    {m.hasData ? formatMAD(m.occasionsAllocated, lang) : '—'}
                  </td>
                  <td className="py-3 px-4 text-blue-600 dark:text-blue-400 tabular-nums">
                    {m.hasData ? formatMAD(m.debtsAllocated, lang) : '—'}
                  </td>
                  <td className="py-3 px-4 text-neutral-700 dark:text-neutral-300 tabular-nums font-semibold">
                    {m.hasData ? (
                      <div>
                        <div>{formatMAD(m.totalSpent, lang)}</div>
                        {m.directUnlinkedSpent > 0 && (
                          <div className="text-[10px] text-sky-600 dark:text-sky-400 font-normal">
                            {lang === 'ar'
                              ? `مباشر: ${formatMAD(m.directUnlinkedSpent, lang)}`
                              : `Direct: ${formatMAD(m.directUnlinkedSpent, lang)}`}
                          </div>
                        )}
                      </div>
                    ) : '—'}
                  </td>
                  <td className="py-3 px-4 font-sans">
                    {m.hasData ? (
                      m.isZeroBased ? (
                        <span className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" />
                          <span>{t.balanced100}</span>
                        </span>
                      ) : (
                        <span className="text-[11px] text-amber-600 dark:text-amber-400 font-medium">
                          {formatMAD(m.salary - m.totalAllocated, lang)}
                        </span>
                      )
                    ) : (
                      <span className="text-[11px] text-neutral-400">{t.notCreatedYet}</span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-center font-sans">
                    <button
                      type="button"
                      onClick={() => onNavigateToMonth(selectedYear, m.monthNum)}
                      className="px-2.5 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 rounded-xl transition-colors cursor-pointer"
                    >
                      {m.hasData ? t.openBudget : t.createBudget}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
