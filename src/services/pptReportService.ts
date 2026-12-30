import PptxGenJS from 'pptxgenjs';
import {
  MonthBudget,
  CategoryMeta,
  FinancialGoal,
  PostponedItem,
  DailyExpense,
  OPEN_EXPENSE_NATURE_ORDER,
  PaymentAccountSource,
} from '../types/budget';
import {
  formatMAD,
  formatDateLatin,
  getMonthLabel,
  calculateTotalAllocated,
  calculateTotalSpent,
  calculateItemSpent,
  getFinancialCycleRange,
  getEnvelopesDeficitCoverage,
  resolveExpenseWeekNumber,
  formatToDateStr,
  parseDateStrLocal,
  resolveExpenseNature,
  getExpenseNatureMeta,
  calculateOpenClassificationTotals,
  PAYMENT_ACCOUNT_ORDER,
  PAYMENT_ACCOUNT_META,
  getBudgetTotalResources,
  getBudgetExtraIncome,
  getBudgetRemainingBalance,
  getUnpaidFixedReserved,
  isFixedExpenseRecord,
} from '../utils/budgetUtils';
import { Language } from '../i18n/translations';

export type PptReportPeriodType = 'daily' | 'monthly' | 'periodic';

export interface PptExportOptions {
  reportType: PptReportPeriodType;
  lang: Language;
  currentBudget: MonthBudget;
  allMonths: Record<string, MonthBudget>;
  categoriesMeta: CategoryMeta[];
  goals: FinancialGoal[];
  postponedItems: PostponedItem[];
  targetDate?: string; // for 'daily' (YYYY-MM-DD)
  startDate?: string; // for 'periodic' (YYYY-MM-DD)
  endDate?: string; // for 'periodic' (YYYY-MM-DD)
  includeCharts?: boolean;
  includeInvoiceTable?: boolean;
  includeGoalsAndAdvice?: boolean;
}

const COLORS = {
  emeraldDark: '064E3B',
  emeraldMain: '059669',
  emeraldLight: 'ECFDF5',
  tealDark: '134E4A',
  amberMain: 'D97706',
  amberLight: 'FFFBEB',
  indigoMain: '4F46E5',
  indigoLight: 'EEF2FF',
  roseMain: 'E11D48',
  roseLight: 'FFF1F2',
  slateDark: '0F172A',
  slateText: '334155',
  slateMuted: '64748B',
  border: 'CBD5E1',
  surfaceLight: 'F8FAFC',
  white: 'FFFFFF',
};

function chunkArray<T>(arr: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < arr.length; i += size) {
    chunks.push(arr.slice(i, i + size));
  }
  return chunks;
}

function addSlideHeader(
  slide: PptxGenJS.Slide,
  pres: PptxGenJS,
  title: string,
  subtitle: string,
  isAr: boolean,
  pageBadge?: string
) {
  // Top deep emerald banner bar
  slide.addShape(pres.ShapeType.rect, {
    x: 0,
    y: 0,
    w: 10,
    h: 0.78,
    fill: { color: COLORS.emeraldDark },
    line: { color: COLORS.emeraldDark },
  });

  // Thin amber accent bottom line on header
  slide.addShape(pres.ShapeType.rect, {
    x: 0,
    y: 0.78,
    w: 10,
    h: 0.04,
    fill: { color: COLORS.amberMain },
    line: { color: COLORS.amberMain },
  });

  slide.addText(title, {
    x: isAr ? 1.8 : 0.4,
    y: 0.1,
    w: 7.8,
    h: 0.36,
    fontSize: 17,
    bold: true,
    color: COLORS.white,
    fontFace: 'Arial',
    align: isAr ? 'right' : 'left',
    rtlMode: isAr,
  });

  slide.addText(subtitle, {
    x: isAr ? 1.8 : 0.4,
    y: 0.44,
    w: 7.8,
    h: 0.28,
    fontSize: 10,
    color: 'A7F3D0',
    fontFace: 'Arial',
    align: isAr ? 'right' : 'left',
    rtlMode: isAr,
  });

  if (pageBadge) {
    slide.addText(pageBadge, {
      x: isAr ? 0.35 : 8.15,
      y: 0.2,
      w: 1.45,
      h: 0.36,
      fontSize: 9,
      bold: true,
      color: 'FDE68A',
      fontFace: 'Arial',
      align: isAr ? 'left' : 'right',
    });
  }
}

function addSlideFooter(
  slide: PptxGenJS.Slide,
  isAr: boolean,
  footerLabel: string
) {
  slide.addText(footerLabel, {
    x: 0.4,
    y: 5.3,
    w: 9.2,
    h: 0.24,
    fontSize: 8.5,
    color: COLORS.slateMuted,
    fontFace: 'Arial',
    align: isAr ? 'right' : 'left',
    rtlMode: isAr,
  });
}

function addKpiCard(
  slide: PptxGenJS.Slide,
  pres: PptxGenJS,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  value: string,
  subtext: string,
  accentHex: string,
  bgHex: string,
  isAr: boolean
) {
  slide.addShape(pres.ShapeType.roundRect, {
    x,
    y,
    w,
    h,
    rectRadius: 0.08,
    fill: { color: bgHex },
    line: { color: accentHex, pt: 1 },
  });

  slide.addText(label, {
    x: x + 0.12,
    y: y + 0.1,
    w: w - 0.24,
    h: 0.24,
    fontSize: 9.5,
    bold: true,
    color: COLORS.slateMuted,
    fontFace: 'Arial',
    align: isAr ? 'right' : 'left',
    rtlMode: isAr,
  });

  slide.addText(value, {
    x: x + 0.12,
    y: y + 0.36,
    w: w - 0.24,
    h: 0.36,
    fontSize: 15,
    bold: true,
    color: accentHex,
    fontFace: 'Arial',
    align: isAr ? 'right' : 'left',
    rtlMode: isAr,
  });

  slide.addText(subtext, {
    x: x + 0.12,
    y: y + 0.74,
    w: w - 0.24,
    h: 0.22,
    fontSize: 8.5,
    color: COLORS.slateText,
    fontFace: 'Arial',
    align: isAr ? 'right' : 'left',
    rtlMode: isAr,
  });
}

export async function generateBudgetPptReport(options: PptExportOptions): Promise<string> {
  const {
    reportType,
    lang,
    currentBudget,
    allMonths,
    categoriesMeta,
    goals,
    postponedItems,
    targetDate = formatToDateStr(new Date()),
    startDate,
    endDate,
    includeCharts = true,
    includeInvoiceTable = true,
    includeGoalsAndAdvice = true,
  } = options;

  const isAr = lang === 'ar';
  const pres = new PptxGenJS();
  pres.layout = 'LAYOUT_16x9';
  pres.rtlMode = isAr;
  pres.author = 'فهد - ميزانيتي';
  pres.company = 'ميزانيتي - الأظرفة الذكية المغربية';
  pres.subject =
    reportType === 'daily'
      ? isAr ? `التقرير اليومي - ${targetDate}` : `Rapport Journalier - ${targetDate}`
      : reportType === 'monthly'
      ? isAr ? `التقرير الشهري - ${getMonthLabel(currentBudget.year, currentBudget.month, lang)}` : `Rapport Mensuel`
      : isAr ? `التقرير الدوري - ${startDate} إلى ${endDate}` : `Rapport Périodique`;

  const issueDateStr = formatDateLatin(new Date(), lang, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const footerText = isAr
    ? `تطبيق ميزانيتي للأخ فهد 👑 · صدر بتاريخ ${issueDateStr} · جميع المبالغ بالدرهم المغربي (MAD)`
    : `Mon Budget Fahd 👑 · Édité le ${issueDateStr} · Montants en MAD`;

  const itemsMap = new Map(currentBudget.items.map((it) => [it.id, it]));

  // =========================================================================
  // 1. DAILY PPT REPORT
  // =========================================================================
  if (reportType === 'daily') {
    // Collect expenses for targetDate across all months (to be 100% accurate even across month boundary)
    const allBudgetsList = Object.values(allMonths);
    const mergedItemsMap = new Map(itemsMap);
    allBudgetsList.forEach((b) => b.items.forEach((it) => mergedItemsMap.set(it.id, it)));

    const dayExpenses: { exp: DailyExpense; budget: MonthBudget }[] = [];
    const seenIds = new Set<string>();
    allBudgetsList.forEach((b) => {
      b.expenses.forEach((exp) => {
        if (exp.date === targetDate && !seenIds.has(exp.id)) {
          seenIds.add(exp.id);
          dayExpenses.push({ exp, budget: b });
        }
      });
    });
    // Ensure currentBudget expenses are checked even if not yet synced
    currentBudget.expenses.forEach((exp) => {
      if (exp.date === targetDate && !seenIds.has(exp.id)) {
        seenIds.add(exp.id);
        dayExpenses.push({ exp, budget: currentBudget });
      }
    });

    dayExpenses.sort((a, b) => (a.exp.time || '').localeCompare(b.exp.time || ''));

    const dayTotal = dayExpenses.reduce((s, d) => s + (d.exp.amount || 0), 0);
    const dayVariableTotal = dayExpenses.reduce(
      (s, d) => (isFixedExpenseRecord(d.exp, d.budget.items) ? s : s + (d.exp.amount || 0)),
      0
    );
    const monthSolde = getBudgetRemainingBalance(currentBudget);
    const unpaidFixedReserved = getUnpaidFixedReserved(currentBudget);
    const now = new Date();
    const daysInMonth = new Date(currentBudget.year, currentBudget.month, 0).getDate();
    const remainingDays = Math.max(1, daysInMonth - now.getDate() + 1);
    const safeDailyCeiling = Math.max(
      0,
      Math.round((monthSolde - unpaidFixedReserved) / remainingDays)
    );
    const dayWeek = resolveExpenseWeekNumber(targetDate, currentBudget);

    // Slide 1: Daily Cover & KPIs
    const s1 = pres.addSlide();
    s1.background = { color: COLORS.surfaceLight };
    addSlideHeader(
      s1,
      pres,
      isAr ? `التقرير المالي اليومي للأخ فهد 👑` : `Rapport Financier Journalier — Fahd 👑`,
      isAr
        ? `تاريخ التقرير: ${targetDate} · الأسبوع المالي ${dayWeek} · ${getMonthLabel(currentBudget.year, currentBudget.month, lang)}`
        : `Date : ${targetDate} · Semaine financière ${dayWeek}`,
      isAr,
      targetDate
    );

    const kpis = [
      {
        label: isAr ? 'صرف اليوم المتغير (ثابت مستثنى)' : 'Var. du jour (fixes exclus)',
        value: formatMAD(dayVariableTotal, lang),
        sub:
          dayTotal !== dayVariableTotal
            ? isAr
              ? `إجمالي اليوم مع الثابت: ${formatMAD(dayTotal, lang)}`
              : `Total avec fixes : ${formatMAD(dayTotal, lang)}`
            : isAr
            ? `${dayExpenses.length} عملية مسجلة`
            : `${dayExpenses.length} opérations`,
        accent: dayVariableTotal > safeDailyCeiling ? COLORS.roseMain : COLORS.amberMain,
        bg: dayVariableTotal > safeDailyCeiling ? COLORS.roseLight : COLORS.amberLight,
      },
      {
        label: isAr ? 'سقف الأمان اليومي المسموح' : 'Plafond journalier sûr',
        value: formatMAD(safeDailyCeiling, lang),
        sub: isAr ? `بعد حجز الثوابت (${remainingDays} ي)` : `Hors charges fixes (${remainingDays} j)`,
        accent: COLORS.emeraldMain,
        bg: COLORS.emeraldLight,
      },
      {
        label: isAr ? 'الفارق عن السقف اليومي' : 'Écart vs plafond',
        value: formatMAD(safeDailyCeiling - dayVariableTotal, lang),
        sub:
          safeDailyCeiling - dayVariableTotal >= 0
            ? isAr ? 'ضمن النطاق الآمن ✓' : 'Sous contrôle ✓'
            : isAr ? 'تجاوز السقف اليومي ⚠️' : 'Dépassement ⚠️',
        accent: safeDailyCeiling - dayVariableTotal >= 0 ? COLORS.emeraldDark : COLORS.roseMain,
        bg: COLORS.white,
      },
      {
        label: isAr ? 'الرصيد الشهري المتبقي' : 'Solde mensuel restant',
        value: formatMAD(monthSolde, lang),
        sub: isAr ? `الأسبوع المالي الحالي: S${dayWeek}` : `Semaine active : S${dayWeek}`,
        accent: COLORS.indigoMain,
        bg: COLORS.indigoLight,
      },
    ];

    kpis.forEach((k, i) => {
      addKpiCard(s1, pres, 0.4 + i * 2.34, 1.05, 2.2, 1.05, k.label, k.value, k.sub, k.accent, k.bg, isAr);
    });

    // Category / Open nature distribution on that day
    const catSpendMap: Record<string, number> = {};
    dayExpenses.forEach(({ exp, budget }) => {
      const nat = resolveExpenseNature(exp, budget.items);
      const natLabel = getExpenseNatureMeta(nat, categoriesMeta, lang, exp.customNatureLabel).shortLabel;
      catSpendMap[natLabel] = (catSpendMap[natLabel] || 0) + exp.amount;
    });

    const catEntries = Object.entries(catSpendMap).sort((a, b) => b[1] - a[1]);

    if (includeCharts && catEntries.length > 0) {
      s1.addChart(
        pres.ChartType.bar,
        [
          {
            name: isAr ? 'المصروف (MAD)' : 'Dépensé (MAD)',
            labels: catEntries.map((e) => e[0]),
            values: catEntries.map((e) => Math.round(e[1] * 100) / 100),
          },
        ],
        {
          x: 0.4,
          y: 2.3,
          w: 5.5,
          h: 2.8,
          barDir: 'bar',
          showTitle: true,
          title: isAr ? 'توزيع مصاريف اليوم حسب الظرف' : 'Répartition par catégorie',
          titleFontSize: 11,
          titleColor: COLORS.slateDark,
          chartColors: [COLORS.emeraldMain],
          showValue: true,
          valAxisHidden: false,
        }
      );
    }

    // Advice Box on Slide 1
    const adviceX = includeCharts && catEntries.length > 0 ? 6.1 : 0.4;
    const adviceW = includeCharts && catEntries.length > 0 ? 3.5 : 9.2;

    s1.addShape(pres.ShapeType.roundRect, {
      x: adviceX,
      y: 2.3,
      w: adviceW,
      h: 2.8,
      rectRadius: 0.08,
      fill: { color: COLORS.white },
      line: { color: COLORS.border, pt: 1 },
    });

    s1.addText(isAr ? '📌 خلاصة وتوجيهات اليوم:' : '📌 Synthèse du jour :', {
      x: adviceX + 0.15,
      y: 2.42,
      w: adviceW - 0.3,
      h: 0.3,
      fontSize: 12,
      bold: true,
      color: COLORS.emeraldDark,
      fontFace: 'Arial',
      align: isAr ? 'right' : 'left',
      rtlMode: isAr,
    });

    const dayAdviceLines = [
      dayTotal === 0
        ? isAr
          ? '• يوم أبيض بدون مصاريف (0 د.م)! حافظت على كامل سقفك اليومي لصالح شياطة الاحتياط.'
          : '• Journée blanche (0 MAD) : votre réserve d’épargne est pleinement préservée.'
        : dayTotal <= safeDailyCeiling
        ? isAr
          ? `• وتيرة صرف متزنة: أنفقت ${formatMAD(dayTotal, lang)} وهو أقل من سقف الأمان اليومي (${formatMAD(safeDailyCeiling, lang)}).`
          : `• Rythme équilibré : ${formatMAD(dayTotal, lang)} dépensés sous votre plafond de ${formatMAD(safeDailyCeiling, lang)}.`
        : isAr
        ? `• تنبيه تجاوز السقف اليومي بـ ${formatMAD(dayTotal - safeDailyCeiling, lang)}، يُنصح بتخفيف وتيرة الغد لتعويض الفارق.`
        : `• Dépassement du plafond de ${formatMAD(dayTotal - safeDailyCeiling, lang)}. Modérez les dépenses demain.`,
      isAr
        ? `• تم ربط جميع عمليات اليوم تلقائياً بالأسبوع المالي رقم ${dayWeek}.`
        : `• Toutes les opérations du jour ont été imputées à la Semaine ${dayWeek}.`,
      isAr
        ? `• الرصيد المتبقي للشهر يضمن لك ${safeDailyCeiling} درهم/يوم خلال باقي الدورة.`
        : `• Solde mensuel offrant ${safeDailyCeiling} MAD/jour pour le reste du cycle.`,
    ].join('\n\n');

    s1.addText(dayAdviceLines, {
      x: adviceX + 0.15,
      y: 2.8,
      w: adviceW - 0.3,
      h: 2.15,
      fontSize: 10.5,
      color: COLORS.slateText,
      fontFace: 'Arial',
      align: isAr ? 'right' : 'left',
      rtlMode: isAr,
      valign: 'top',
    });

    addSlideFooter(s1, isAr, footerText);

    // Slide 2+: Daily Operations Table (if included or any operations)
    if (includeInvoiceTable) {
      const chunks = dayExpenses.length > 0 ? chunkArray(dayExpenses, 10) : [[]];
      chunks.forEach((chunk, chunkIdx) => {
        const sd = pres.addSlide();
        sd.background = { color: COLORS.surfaceLight };
        addSlideHeader(
          sd,
          pres,
          isAr ? `تفاصيل عمليات يوم ${targetDate}` : `Détail des opérations du ${targetDate}`,
          isAr
            ? `إجمالي العمليات: ${dayExpenses.length} · المجموع: ${formatMAD(dayTotal, lang)}`
            : `${dayExpenses.length} opérations · Total : ${formatMAD(dayTotal, lang)}`,
          isAr,
          `${chunkIdx + 1}/${chunks.length}`
        );

        if (chunk.length === 0) {
          sd.addText(
            isAr
              ? '🏆 لم تسجل أي مصاريف في هذا التاريخ — يوم توفير بامتياز (0.00 د.م)'
              : '🏆 Aucune dépense enregistrée à cette date (0.00 MAD)',
            {
              x: 0.8,
              y: 2.3,
              w: 8.4,
              h: 1,
              fontSize: 14,
              bold: true,
              color: COLORS.emeraldDark,
              align: 'center',
              rtlMode: isAr,
            }
          );
        } else {
          const headerRow: PptxGenJS.TableRow = isAr
            ? [
                { text: 'المبلغ (MAD)', options: { bold: true, fill: { color: COLORS.emeraldDark }, color: COLORS.white, align: 'center' } },
                { text: 'الأسبوع', options: { bold: true, fill: { color: COLORS.emeraldDark }, color: COLORS.white, align: 'center' } },
                { text: 'الظرف المالي', options: { bold: true, fill: { color: COLORS.emeraldDark }, color: COLORS.white, align: 'right' } },
                { text: 'الوصف / البيان', options: { bold: true, fill: { color: COLORS.emeraldDark }, color: COLORS.white, align: 'right' } },
                { text: 'الساعة', options: { bold: true, fill: { color: COLORS.emeraldDark }, color: COLORS.white, align: 'center' } },
              ]
            : [
                { text: 'Heure', options: { bold: true, fill: { color: COLORS.emeraldDark }, color: COLORS.white, align: 'center' } },
                { text: 'Description', options: { bold: true, fill: { color: COLORS.emeraldDark }, color: COLORS.white, align: 'left' } },
                { text: 'Enveloppe', options: { bold: true, fill: { color: COLORS.emeraldDark }, color: COLORS.white, align: 'left' } },
                { text: 'Semaine', options: { bold: true, fill: { color: COLORS.emeraldDark }, color: COLORS.white, align: 'center' } },
                { text: 'Montant (MAD)', options: { bold: true, fill: { color: COLORS.emeraldDark }, color: COLORS.white, align: 'center' } },
              ];

          const dataRows: PptxGenJS.TableRow[] = chunk.map(({ exp, budget }, rIdx) => {
            const it = mergedItemsMap.get(exp.itemId);
            const wk = exp.weekNumber || resolveExpenseWeekNumber(exp.date, budget);
            const rowBg = rIdx % 2 === 0 ? COLORS.white : 'F1F5F9';
            const sourceLabel = it?.name || (!exp.itemId ? (isAr ? 'مباشر بدون ظرف' : 'Direct (sans env.)') : (isAr ? 'بند محذوف' : 'Poste supprimé'));
            return isAr
              ? [
                  { text: formatMAD(exp.amount, lang), options: { bold: true, fill: { color: rowBg }, color: COLORS.amberMain, align: 'center' } },
                  { text: `أسبوع ${wk}`, options: { fill: { color: rowBg }, color: COLORS.emeraldDark, align: 'center' } },
                  { text: sourceLabel, options: { fill: { color: rowBg }, color: COLORS.slateText, align: 'right' } },
                  { text: exp.description, options: { bold: true, fill: { color: rowBg }, color: COLORS.slateDark, align: 'right' } },
                  { text: exp.time || '—', options: { fill: { color: rowBg }, color: COLORS.slateMuted, align: 'center' } },
                ]
              : [
                  { text: exp.time || '—', options: { fill: { color: rowBg }, color: COLORS.slateMuted, align: 'center' } },
                  { text: exp.description, options: { bold: true, fill: { color: rowBg }, color: COLORS.slateDark, align: 'left' } },
                  { text: sourceLabel, options: { fill: { color: rowBg }, color: COLORS.slateText, align: 'left' } },
                  { text: `S${wk}`, options: { fill: { color: rowBg }, color: COLORS.emeraldDark, align: 'center' } },
                  { text: formatMAD(exp.amount, lang), options: { bold: true, fill: { color: rowBg }, color: COLORS.amberMain, align: 'center' } },
                ];
          });

          sd.addTable([headerRow, ...dataRows], {
            x: 0.4,
            y: 1.05,
            w: 9.2,
            colW: isAr ? [1.6, 1.1, 2.2, 3.2, 1.1] : [1.1, 3.2, 2.2, 1.1, 1.6],
            fontSize: 10,
            fontFace: 'Arial',
            border: { type: 'solid', pt: 0.5, color: COLORS.border },
            rowH: 0.36,
          });
        }

        addSlideFooter(sd, isAr, footerText);
      });
    }

    const fileName = `Rapport_Journalier_Mizaniti_${targetDate}.pptx`;
    await pres.writeFile({ fileName });
    return fileName;
  }

  // =========================================================================
  // 2. MONTHLY PPT REPORT
  // =========================================================================
  if (reportType === 'monthly') {
    const monthLabel = getMonthLabel(currentBudget.year, currentBudget.month, lang);
    const cycleRange = getFinancialCycleRange(
      currentBudget.year,
      currentBudget.month,
      currentBudget.paydayStartDay || 1,
      lang,
      currentBudget.paydayCycleDirection || 'starts_on_payday'
    );
    const totalAllocated = calculateTotalAllocated(currentBudget.items);
    const totalSpent = calculateTotalSpent(currentBudget.expenses);
    const totalResources = getBudgetTotalResources(currentBudget);
    const extraIncome = getBudgetExtraIncome(currentBudget);
    const solde = getBudgetRemainingBalance(currentBudget);
    const deficitReport = getEnvelopesDeficitCoverage(currentBudget);
    const openTotals = calculateOpenClassificationTotals(currentBudget, categoriesMeta, lang);
    const accountTotals: Record<PaymentAccountSource, number> = { especes: 0, cih: 0, attijari: 0 };
    currentBudget.expenses.forEach((e) => {
      const acc: PaymentAccountSource =
        e.paymentSource === 'cih' || e.paymentSource === 'attijari' || e.paymentSource === 'especes'
          ? e.paymentSource
          : 'especes';
      accountTotals[acc] += e.amount || 0;
    });

    // Slide 1: Monthly Executive Summary
    const s1 = pres.addSlide();
    s1.background = { color: COLORS.surfaceLight };
    addSlideHeader(
      s1,
      pres,
      isAr ? `التقرير المالي الشهري — ${monthLabel}` : `Rapport Financier Mensuel — ${monthLabel}`,
      isAr
        ? `الأخ فهد 👑 · الدورة المالية: ${cycleRange} · نظام الأظرفة والتصنيف المفتوح`
        : `Fahd 👑 · Période : ${cycleRange}`,
      isAr,
      `${currentBudget.year}-${String(currentBudget.month).padStart(2, '0')}`
    );

    const monthKpis = [
      {
        label: isAr
          ? extraIncome > 0
            ? 'إجمالي الموارد (الأجرة + تحويلات)'
            : 'الأجرة / الدخل الشهري'
          : extraIncome > 0
          ? 'Ressources (Sal. + Virements)'
          : 'Salaire Mensuel',
        value: formatMAD(totalResources, lang),
        sub:
          extraIncome > 0
            ? isAr
              ? `أجرة: ${formatMAD(currentBudget.salary, lang)} + تحويلات: ${formatMAD(extraIncome, lang)}`
              : `Sal: ${formatMAD(currentBudget.salary, lang)} + Hors sal: ${formatMAD(extraIncome, lang)}`
            : isAr
            ? `المخصص للأظرفة: ${formatMAD(totalAllocated, lang)}`
            : `Alloué : ${formatMAD(totalAllocated, lang)}`,
        accent: COLORS.emeraldDark,
        bg: COLORS.emeraldLight,
      },
      {
        label: isAr ? 'إجمالي المصاريف المصروفة' : 'Total Dépensé',
        value: formatMAD(totalSpent, lang),
        sub: isAr
          ? `أظرفة: ${Math.round(openTotals.fromEnvelopesSpent)} | مباشر: ${Math.round(openTotals.directUnlinkedSpent)} د.م`
          : `Env: ${Math.round(openTotals.fromEnvelopesSpent)} | Direct: ${Math.round(openTotals.directUnlinkedSpent)}`,
        accent: COLORS.amberMain,
        bg: COLORS.amberLight,
      },
      {
        label: isAr ? 'الرصيد الصافي المتبقي (Solde)' : 'Solde Net Restant',
        value: formatMAD(solde, lang),
        sub: solde >= 0 ? (isAr ? 'فائض إيجابي متاح ✓' : 'Solde positif ✓') : (isAr ? 'عجز شهري ⚠️' : 'Déficit ⚠️'),
        accent: solde >= 0 ? COLORS.emeraldMain : COLORS.roseMain,
        bg: solde >= 0 ? COLORS.white : COLORS.roseLight,
      },
      {
        label: isAr ? 'الرصيد الفعلي للتوفير (الاحتياط)' : 'Épargne Effective',
        value: formatMAD(deficitReport.effectiveSavingsRemaining, lang),
        sub:
          deficitReport.totalDeficitCoveredFromSavings > 0
            ? isAr
              ? `غطّى عجزاً بقيمة ${formatMAD(deficitReport.totalDeficitCoveredFromSavings, lang)}`
              : `Déficit couvert : ${formatMAD(deficitReport.totalDeficitCoveredFromSavings, lang)}`
            : isAr
            ? 'سليم 100% بدون اقتطاع'
            : 'Intact 100%',
        accent: COLORS.indigoMain,
        bg: COLORS.indigoLight,
      },
    ];

    monthKpis.forEach((k, i) => {
      addKpiCard(s1, pres, 0.4 + i * 2.34, 1.05, 2.2, 1.05, k.label, k.value, k.sub, k.accent, k.bg, isAr);
    });

    // Open Classification 5-Axis + Custom Actual Spend Chart on Slide 1
    const openChartEntries = [
      ...OPEN_EXPENSE_NATURE_ORDER.map((k) => openTotals.byNature[k]).filter(Boolean),
      ...Object.entries(openTotals.byNature)
        .filter(([k, v]) => !(OPEN_EXPENSE_NATURE_ORDER as readonly string[]).includes(k) && v.amount > 0)
        .map(([, v]) => v),
    ];

    if (includeCharts && openChartEntries.length > 0) {
      s1.addChart(
        pres.ChartType.bar,
        [
          {
            name: isAr ? 'المصروف الفعلي (د.م)' : 'Dépensé réel (MAD)',
            labels: openChartEntries.map((e) => e.label),
            values: openChartEntries.map((e) => Math.round(e.amount)),
          },
        ],
        {
          x: 0.4,
          y: 2.22,
          w: 5.7,
          h: 2.65,
          barDir: 'col',
          showTitle: true,
          title: isAr ? 'التصنيف المفتوح الفعلي للمصاريف (100%)' : 'Classification Ouverte Réelle (100%)',
          titleFontSize: 11,
          titleColor: COLORS.slateDark,
          chartColors: [COLORS.emeraldMain],
          showLegend: false,
        }
      );
    }

    // Weekly breakdown chart/summary next to Open Classification chart
    const weekTotals = [1, 2, 3, 4].map((w) => {
      const exps = currentBudget.expenses.filter(
        (e) => (e.weekNumber || resolveExpenseWeekNumber(e.date, currentBudget)) === w
      );
      return {
        week: w,
        label: isAr ? `الأسبوع ${w}` : `Semaine ${w}`,
        count: exps.length,
        total: exps.reduce((s, e) => s + e.amount, 0),
      };
    });

    if (includeCharts) {
      s1.addChart(
        pres.ChartType.doughnut,
        [
          {
            name: isAr ? 'مصاريف الأسابيع' : 'Dépenses par semaine',
            labels: weekTotals.map((w) => w.label),
            values: weekTotals.map((w) => Math.max(0.01, Math.round(w.total))),
          },
        ],
        {
          x: 6.25,
          y: 2.22,
          w: 3.35,
          h: 2.65,
          showTitle: true,
          title: isAr ? 'توزيع المصاريف على الأسابيع 4' : 'Répartition Hebdomadaire (S1-S4)',
          titleFontSize: 11,
          titleColor: COLORS.slateDark,
          chartColors: [COLORS.emeraldMain, COLORS.indigoMain, COLORS.amberMain, COLORS.roseMain],
          showLegend: true,
          legendPos: 'b',
          showPercent: true,
        }
      );
    }

    // Source & Payment Account Reconciliation Bar on Slide 1
    const accSummaryText = PAYMENT_ACCOUNT_ORDER.map(
      (acc) => `${isAr ? PAYMENT_ACCOUNT_META[acc].shortAr : PAYMENT_ACCOUNT_META[acc].shortFr}: ${Math.round(accountTotals[acc])} MAD`
    ).join('  |  ');
    s1.addText(
      isAr
        ? `توزيع الحسابات ← ${accSummaryText}   •   المصروف من الأظرفة: ${Math.round(openTotals.fromEnvelopesSpent)} د.م  |  مباشر بدون ظرف: ${Math.round(openTotals.directUnlinkedSpent)} د.م`
        : `Comptes : ${accSummaryText}  •  Enveloppes : ${Math.round(openTotals.fromEnvelopesSpent)} | Direct : ${Math.round(openTotals.directUnlinkedSpent)}`,
      {
        x: 0.4,
        y: 4.92,
        w: 9.2,
        h: 0.28,
        fontSize: 8.5,
        bold: true,
        color: COLORS.emeraldDark,
        fill: { color: COLORS.emeraldLight },
        align: isAr ? 'right' : 'left',
        rtlMode: isAr,
        fontFace: 'Arial',
      }
    );

    addSlideFooter(s1, isAr, footerText);

    // Slide 2: Envelopes Table & Weekly Subtotals
    const s2 = pres.addSlide();
    s2.background = { color: COLORS.surfaceLight };
    addSlideHeader(
      s2,
      pres,
      isAr ? `جدول تفصيل الأظرفة والأسابيع — ${monthLabel}` : `Détail des Enveloppes & Semaines — ${monthLabel}`,
      isAr ? 'متابعة الاستهلاك، الأداءات الثابتة والمتغيرة، وحصيلة كل أسبوع' : 'Suivi des enveloppes et bilan hebdomadaire',
      isAr
    );

    const envChunks = chunkArray(currentBudget.items, 10);
    const firstItemsChunk = envChunks[0] || [];

    const envHeader: PptxGenJS.TableRow = isAr
      ? [
          { text: 'المتبقي', options: { bold: true, fill: { color: COLORS.emeraldDark }, color: COLORS.white, align: 'center' } },
          { text: 'المصروف', options: { bold: true, fill: { color: COLORS.emeraldDark }, color: COLORS.white, align: 'center' } },
          { text: 'المخصص', options: { bold: true, fill: { color: COLORS.emeraldDark }, color: COLORS.white, align: 'center' } },
          { text: 'النسبة', options: { bold: true, fill: { color: COLORS.emeraldDark }, color: COLORS.white, align: 'center' } },
          { text: 'الظرف / البند', options: { bold: true, fill: { color: COLORS.emeraldDark }, color: COLORS.white, align: 'right' } },
        ]
      : [
          { text: 'Enveloppe', options: { bold: true, fill: { color: COLORS.emeraldDark }, color: COLORS.white, align: 'left' } },
          { text: '%', options: { bold: true, fill: { color: COLORS.emeraldDark }, color: COLORS.white, align: 'center' } },
          { text: 'Alloué', options: { bold: true, fill: { color: COLORS.emeraldDark }, color: COLORS.white, align: 'center' } },
          { text: 'Dépensé', options: { bold: true, fill: { color: COLORS.emeraldDark }, color: COLORS.white, align: 'center' } },
          { text: 'Reste', options: { bold: true, fill: { color: COLORS.emeraldDark }, color: COLORS.white, align: 'center' } },
        ];

    const envRows: PptxGenJS.TableRow[] = firstItemsChunk.slice(0, openTotals.directUnlinkedSpent > 0 ? 9 : 10).map((it, idx) => {
      const sp = calculateItemSpent(it.id, currentBudget.expenses);
      const rem = it.allocatedAmount - sp;
      const pct = it.allocatedAmount > 0 ? Math.round((sp / it.allocatedAmount) * 100) : 0;
      const bg = idx % 2 === 0 ? COLORS.white : 'F1F5F9';
      return isAr
        ? [
            { text: formatMAD(rem, lang), options: { bold: true, fill: { color: bg }, color: rem < 0 ? COLORS.roseMain : COLORS.emeraldDark, align: 'center' } },
            { text: formatMAD(sp, lang), options: { fill: { color: bg }, color: COLORS.amberMain, align: 'center' } },
            { text: formatMAD(it.allocatedAmount, lang), options: { fill: { color: bg }, color: COLORS.slateText, align: 'center' } },
            { text: `${pct}%`, options: { fill: { color: bg }, color: pct > 100 ? COLORS.roseMain : COLORS.slateMuted, align: 'center' } },
            { text: it.name, options: { bold: true, fill: { color: bg }, color: COLORS.slateDark, align: 'right' } },
          ]
        : [
            { text: it.name, options: { bold: true, fill: { color: bg }, color: COLORS.slateDark, align: 'left' } },
            { text: `${pct}%`, options: { fill: { color: bg }, color: pct > 100 ? COLORS.roseMain : COLORS.slateMuted, align: 'center' } },
            { text: formatMAD(it.allocatedAmount, lang), options: { fill: { color: bg }, color: COLORS.slateText, align: 'center' } },
            { text: formatMAD(sp, lang), options: { fill: { color: bg }, color: COLORS.amberMain, align: 'center' } },
            { text: formatMAD(rem, lang), options: { bold: true, fill: { color: bg }, color: rem < 0 ? COLORS.roseMain : COLORS.emeraldDark, align: 'center' } },
          ];
    });

    if (openTotals.directUnlinkedSpent > 0) {
      envRows.push(
        isAr
          ? [
              { text: '—', options: { fill: { color: 'EFF6FF' }, color: COLORS.slateMuted, align: 'center' } },
              { text: formatMAD(openTotals.directUnlinkedSpent, lang), options: { bold: true, fill: { color: 'EFF6FF' }, color: COLORS.indigoMain, align: 'center' } },
              { text: '—', options: { fill: { color: 'EFF6FF' }, color: COLORS.slateMuted, align: 'center' } },
              { text: `${totalSpent > 0 ? Math.round((openTotals.directUnlinkedSpent / totalSpent) * 100) : 0}%`, options: { fill: { color: 'EFF6FF' }, color: COLORS.indigoMain, align: 'center' } },
              { text: `مباشر بدون ظرف (${openTotals.directUnlinkedCount} عمليات)`, options: { bold: true, fill: { color: 'EFF6FF' }, color: COLORS.indigoMain, align: 'right' } },
            ]
          : [
              { text: `Direct sans enveloppe (${openTotals.directUnlinkedCount} op.)`, options: { bold: true, fill: { color: 'EFF6FF' }, color: COLORS.indigoMain, align: 'left' } },
              { text: `${totalSpent > 0 ? Math.round((openTotals.directUnlinkedSpent / totalSpent) * 100) : 0}%`, options: { fill: { color: 'EFF6FF' }, color: COLORS.indigoMain, align: 'center' } },
              { text: '—', options: { fill: { color: 'EFF6FF' }, color: COLORS.slateMuted, align: 'center' } },
              { text: formatMAD(openTotals.directUnlinkedSpent, lang), options: { bold: true, fill: { color: 'EFF6FF' }, color: COLORS.indigoMain, align: 'center' } },
              { text: '—', options: { fill: { color: 'EFF6FF' }, color: COLORS.slateMuted, align: 'center' } },
            ]
      );
    }

    s2.addTable([envHeader, ...envRows], {
      x: 0.4,
      y: 1.0,
      w: 9.2,
      colW: isAr ? [1.7, 1.7, 1.7, 0.9, 3.2] : [3.2, 0.9, 1.7, 1.7, 1.7],
      fontSize: 9.5,
      fontFace: 'Arial',
      border: { type: 'solid', pt: 0.5, color: COLORS.border },
      rowH: 0.34,
    });

    addSlideFooter(s2, isAr, footerText);

    // Slide 3+: Detailed Invoice / Décompte Détaillé Table (if requested)
    if (includeInvoiceTable && currentBudget.expenses.length > 0) {
      const sortedAsc = [...currentBudget.expenses].sort((a, b) => a.date.localeCompare(b.date));
      let runningSolde = totalResources;
      const ledgerRows = sortedAsc.map((exp, idx) => {
        runningSolde -= exp.amount;
        return {
          idx: idx + 1,
          exp,
          wk: exp.weekNumber || resolveExpenseWeekNumber(exp.date, currentBudget),
          itemName:
            itemsMap.get(exp.itemId)?.name ||
            (!exp.itemId ? (isAr ? 'مباشر بدون ظرف' : 'Direct (sans env.)') : (isAr ? 'بند محذوف' : 'Poste supprimé')),
          soldeAfter: runningSolde,
        };
      });

      const txChunks = chunkArray(ledgerRows, 11);
      txChunks.forEach((chunk, cIdx) => {
        const st = pres.addSlide();
        st.background = { color: COLORS.surfaceLight };
        addSlideHeader(
          st,
          pres,
          isAr ? `فاتورة الشهر المفصلة (Décompte Détaillé) — ${monthLabel}` : `Décompte Détaillé — ${monthLabel}`,
          isAr
            ? `سجل تسلسلي للعمليات مع الرصيد التراكمي المتبقي (صفحة ${cIdx + 1} من ${txChunks.length})`
            : `Relevé chronologique avec solde progressif (${cIdx + 1}/${txChunks.length})`,
          isAr,
          `${cIdx + 1}/${txChunks.length}`
        );

        const txHead: PptxGenJS.TableRow = isAr
          ? [
              { text: 'الرصيد المتبقي', options: { bold: true, fill: { color: COLORS.emeraldDark }, color: COLORS.white, align: 'center' } },
              { text: 'المبلغ المخصوم', options: { bold: true, fill: { color: COLORS.emeraldDark }, color: COLORS.white, align: 'center' } },
              { text: 'الظرف', options: { bold: true, fill: { color: COLORS.emeraldDark }, color: COLORS.white, align: 'right' } },
              { text: 'البيان / الوصف', options: { bold: true, fill: { color: COLORS.emeraldDark }, color: COLORS.white, align: 'right' } },
              { text: 'الأسبوع', options: { bold: true, fill: { color: COLORS.emeraldDark }, color: COLORS.white, align: 'center' } },
              { text: 'التاريخ', options: { bold: true, fill: { color: COLORS.emeraldDark }, color: COLORS.white, align: 'center' } },
            ]
          : [
              { text: 'Date', options: { bold: true, fill: { color: COLORS.emeraldDark }, color: COLORS.white, align: 'center' } },
              { text: 'Sem.', options: { bold: true, fill: { color: COLORS.emeraldDark }, color: COLORS.white, align: 'center' } },
              { text: 'Libellé', options: { bold: true, fill: { color: COLORS.emeraldDark }, color: COLORS.white, align: 'left' } },
              { text: 'Enveloppe', options: { bold: true, fill: { color: COLORS.emeraldDark }, color: COLORS.white, align: 'left' } },
              { text: 'Débit', options: { bold: true, fill: { color: COLORS.emeraldDark }, color: COLORS.white, align: 'center' } },
              { text: 'Solde', options: { bold: true, fill: { color: COLORS.emeraldDark }, color: COLORS.white, align: 'center' } },
            ];

        const txBody: PptxGenJS.TableRow[] = chunk.map((row, rIdx) => {
          const bg = rIdx % 2 === 0 ? COLORS.white : 'F1F5F9';
          return isAr
            ? [
                { text: formatMAD(row.soldeAfter, lang), options: { bold: true, fill: { color: bg }, color: row.soldeAfter >= 0 ? COLORS.emeraldDark : COLORS.roseMain, align: 'center' } },
                { text: `-${formatMAD(row.exp.amount, lang)}`, options: { bold: true, fill: { color: bg }, color: COLORS.amberMain, align: 'center' } },
                { text: row.itemName, options: { fill: { color: bg }, color: COLORS.slateText, align: 'right' } },
                { text: row.exp.description, options: { bold: true, fill: { color: bg }, color: COLORS.slateDark, align: 'right' } },
                { text: `S${row.wk}`, options: { fill: { color: bg }, color: COLORS.indigoMain, align: 'center' } },
                { text: row.exp.date, options: { fill: { color: bg }, color: COLORS.slateMuted, align: 'center' } },
              ]
            : [
                { text: row.exp.date, options: { fill: { color: bg }, color: COLORS.slateMuted, align: 'center' } },
                { text: `S${row.wk}`, options: { fill: { color: bg }, color: COLORS.indigoMain, align: 'center' } },
                { text: row.exp.description, options: { bold: true, fill: { color: bg }, color: COLORS.slateDark, align: 'left' } },
                { text: row.itemName, options: { fill: { color: bg }, color: COLORS.slateText, align: 'left' } },
                { text: `-${formatMAD(row.exp.amount, lang)}`, options: { bold: true, fill: { color: bg }, color: COLORS.amberMain, align: 'center' } },
                { text: formatMAD(row.soldeAfter, lang), options: { bold: true, fill: { color: bg }, color: row.soldeAfter >= 0 ? COLORS.emeraldDark : COLORS.roseMain, align: 'center' } },
              ];
        });

        st.addTable([txHead, ...txBody], {
          x: 0.4,
          y: 1.0,
          w: 9.2,
          colW: isAr ? [1.65, 1.45, 1.9, 2.3, 0.7, 1.2] : [1.2, 0.7, 2.3, 1.9, 1.45, 1.65],
          fontSize: 9,
          fontFace: 'Arial',
          border: { type: 'solid', pt: 0.5, color: COLORS.border },
          rowH: 0.33,
        });

        addSlideFooter(st, isAr, footerText);
      });
    }

    // Final Slide: Goals, Postponed & Recommendations
    if (includeGoalsAndAdvice) {
      const sg = pres.addSlide();
      sg.background = { color: COLORS.surfaceLight };
      addSlideHeader(
        sg,
        pres,
        isAr ? 'الأهداف المالية، المؤجلات، وخلاصة الأداء' : 'Objectifs, Engagements & Recommandations',
        isAr ? `الوضعية الشاملة لصناديق الأخ فهد وتوصيات الشهر المقبل` : `Bilan stratégique de fin de mois`,
        isAr
      );

      // Left/Right boxes: Goals vs Postponed & Recommendations
      sg.addShape(pres.ShapeType.roundRect, {
        x: 0.4,
        y: 1.05,
        w: 4.45,
        h: 3.9,
        rectRadius: 0.08,
        fill: { color: COLORS.white },
        line: { color: COLORS.border, pt: 1 },
      });

      sg.addText(isAr ? '🎯 صناديق الأهداف والادخار:' : '🎯 Objectifs Financiers :', {
        x: 0.55,
        y: 1.18,
        w: 4.15,
        h: 0.3,
        fontSize: 12,
        bold: true,
        color: COLORS.emeraldDark,
        fontFace: 'Arial',
        align: isAr ? 'right' : 'left',
        rtlMode: isAr,
      });

      const goalsLines =
        goals.length > 0
          ? goals
              .slice(0, 6)
              .map((g) => {
                const pct = g.targetAmount > 0 ? Math.round((g.currentAmount / g.targetAmount) * 100) : 0;
                return `• ${g.title}: ${formatMAD(g.currentAmount, lang)} / ${formatMAD(g.targetAmount, lang)} (${pct}%)`;
              })
              .join('\n\n')
          : isAr
          ? 'لم تتم إضافة صناديق أهداف بعد.'
          : 'Aucun objectif défini.';

      sg.addText(goalsLines, {
        x: 0.55,
        y: 1.55,
        w: 4.15,
        h: 3.25,
        fontSize: 10,
        color: COLORS.slateText,
        fontFace: 'Arial',
        align: isAr ? 'right' : 'left',
        rtlMode: isAr,
        valign: 'top',
      });

      sg.addShape(pres.ShapeType.roundRect, {
        x: 5.15,
        y: 1.05,
        w: 4.45,
        h: 3.9,
        rectRadius: 0.08,
        fill: { color: COLORS.white },
        line: { color: COLORS.border, pt: 1 },
      });

      sg.addText(isAr ? '💡 توصيات استراتيجية للأخ فهد:' : '💡 Recommandations Stratégiques :', {
        x: 5.3,
        y: 1.18,
        w: 4.15,
        h: 0.3,
        fontSize: 12,
        bold: true,
        color: COLORS.indigoMain,
        fontFace: 'Arial',
        align: isAr ? 'right' : 'left',
        rtlMode: isAr,
      });

      const recLines = [
        isAr
          ? `• نسبة التوفير المتوقعة هذا الشهر: ${totalResources > 0 ? Math.max(0, Math.round((solde / totalResources) * 100)) : 0}% من الموارد.`
          : `• Taux d’épargne projeté : ${totalResources > 0 ? Math.max(0, Math.round((solde / totalResources) * 100)) : 0}%.`,
        isAr
          ? `• مصدر الصرف: ${formatMAD(openTotals.fromEnvelopesSpent, lang)} عبر الأظرفة و${formatMAD(openTotals.directUnlinkedSpent, lang)} مباشر بدون ظرف.`
          : `• Source : ${formatMAD(openTotals.fromEnvelopesSpent, lang)} sur enveloppes et ${formatMAD(openTotals.directUnlinkedSpent, lang)} direct.`,
        isAr
          ? `• الالتزامات المؤجلة المسجلة: ${postponedItems.length} التزام بقيمة ${formatMAD(postponedItems.reduce((s, p) => s + p.amount, 0), lang)}.`
          : `• Engagements reportés : ${postponedItems.length}.`,
        isAr
          ? `• توزيع الأسابيع: ${weekTotals.map((w) => `S${w.week}: ${Math.round(w.total)} د.م`).join(' | ')}.`
          : `• Répartition S1-S4 : ${weekTotals.map((w) => `S${w.week}: ${Math.round(w.total)}`).join(' | ')}.`,
        deficitReport.totalDeficitCoveredFromSavings > 0
          ? isAr
            ? `• تنبيه: غطى ظرف التوفير عجزاً بقيمة ${formatMAD(deficitReport.totalDeficitCoveredFromSavings, lang)} تلقائياً، راجع الأظرفة المستنفذة.`
            : `• Alerte : ${formatMAD(deficitReport.totalDeficitCoveredFromSavings, lang)} prélevés sur l'épargne pour couvrir les déficits.`
          : isAr
          ? '• ممتاز: كافة الأظرفة داخل السقف المخطط دون استهلاك من شياطة الاحتياط.'
          : '• Excellent : toutes les enveloppes respectent les plafonds prévus.',
      ].join('\n\n');

      sg.addText(recLines, {
        x: 5.3,
        y: 1.55,
        w: 4.15,
        h: 3.25,
        fontSize: 10,
        color: COLORS.slateText,
        fontFace: 'Arial',
        align: isAr ? 'right' : 'left',
        rtlMode: isAr,
        valign: 'top',
      });

      addSlideFooter(sg, isAr, footerText);
    }

    const fileName = `Rapport_Mensuel_Mizaniti_${currentBudget.year}_${String(currentBudget.month).padStart(2, '0')}.pptx`;
    await pres.writeFile({ fileName });
    return fileName;
  }

  // =========================================================================
  // 3. PERIODIC PPT REPORT (CUSTOM DATE RANGE)
  // =========================================================================
  const pStart = startDate || `${currentBudget.year}-${String(currentBudget.month).padStart(2, '0')}-01`;
  const pEnd = endDate || formatToDateStr(new Date());

  const allBudgets = Object.values(allMonths);
  const mergedItemsMap = new Map(itemsMap);
  allBudgets.forEach((b) => b.items.forEach((it) => mergedItemsMap.set(it.id, it)));

  const periodExpenses: { exp: DailyExpense; budget: MonthBudget }[] = [];
  const seenPeriodIds = new Set<string>();
  [...allBudgets, currentBudget].forEach((b) => {
    b.expenses.forEach((exp) => {
      if (!seenPeriodIds.has(exp.id) && exp.date >= pStart && exp.date <= pEnd) {
        seenPeriodIds.add(exp.id);
        periodExpenses.push({ exp, budget: b });
      }
    });
  });

  periodExpenses.sort((a, b) => a.exp.date.localeCompare(b.exp.date));

  const periodTotal = periodExpenses.reduce((s, p) => s + p.exp.amount, 0);
  const d1 = parseDateStrLocal(pStart);
  const d2 = parseDateStrLocal(pEnd);
  const periodDays = Math.max(1, Math.round(Math.abs(d2.getTime() - d1.getTime()) / 86400000) + 1);
  const periodDailyAvg = Math.round(periodTotal / periodDays);

  // Group by date & by open nature
  const byDateMap: Record<string, number> = {};
  const byCatMap: Record<string, number> = {};
  periodExpenses.forEach(({ exp, budget }) => {
    byDateMap[exp.date] = (byDateMap[exp.date] || 0) + exp.amount;
    const nat = resolveExpenseNature(exp, budget.items);
    const catTitle = getExpenseNatureMeta(nat, categoriesMeta, lang, exp.customNatureLabel).shortLabel;
    byCatMap[catTitle] = (byCatMap[catTitle] || 0) + exp.amount;
  });

  const sortedDayEntries = Object.entries(byDateMap).sort((a, b) => a[0].localeCompare(b[0]));
  const sortedCatEntries = Object.entries(byCatMap).sort((a, b) => b[1] - a[1]);
  const peakDay = sortedDayEntries.reduce(
    (max, cur) => (cur[1] > max[1] ? cur : max),
    ['—', 0] as [string, number]
  );

  // Slide 1: Periodic Overview & Charts
  const sp1 = pres.addSlide();
  sp1.background = { color: COLORS.surfaceLight };
  addSlideHeader(
    sp1,
    pres,
    isAr ? `التقرير الدوري للمصاريف والأظرفة — فهد 👑` : `Rapport Périodique des Dépenses — Fahd 👑`,
    isAr ? `الفترة من ${pStart} إلى ${pEnd} (${periodDays} يوماً)` : `Période du ${pStart} au ${pEnd} (${periodDays} jours)`,
    isAr,
    `${periodDays} J`
  );

  const periodicKpis = [
    {
      label: isAr ? 'إجمالي مصاريف الفترة' : 'Total de la période',
      value: formatMAD(periodTotal, lang),
      sub: isAr ? `${periodExpenses.length} عملية مسجلة` : `${periodExpenses.length} opérations`,
      accent: COLORS.amberMain,
      bg: COLORS.amberLight,
    },
    {
      label: isAr ? 'المعدل اليومي خلال الفترة' : 'Moyenne quotidienne',
      value: formatMAD(periodDailyAvg, lang),
      sub: isAr ? `على مدى ${periodDays} يوماً` : `Sur ${periodDays} jours`,
      accent: COLORS.emeraldMain,
      bg: COLORS.emeraldLight,
    },
    {
      label: isAr ? 'أعلى يوم استهلاكاً' : 'Jour pic de dépenses',
      value: formatMAD(peakDay[1], lang),
      sub: peakDay[0] !== '—' ? `${peakDay[0]}` : '—',
      accent: COLORS.roseMain,
      bg: COLORS.roseLight,
    },
    {
      label: isAr ? 'أعلى فئة استهلاكاً' : 'Catégorie principale',
      value: sortedCatEntries[0] ? formatMAD(sortedCatEntries[0][1], lang) : '0.00',
      sub: sortedCatEntries[0] ? sortedCatEntries[0][0] : '—',
      accent: COLORS.indigoMain,
      bg: COLORS.indigoLight,
    },
  ];

  periodicKpis.forEach((k, i) => {
    addKpiCard(sp1, pres, 0.4 + i * 2.34, 1.05, 2.2, 1.05, k.label, k.value, k.sub, k.accent, k.bg, isAr);
  });

  if (includeCharts && sortedDayEntries.length > 0) {
    sp1.addChart(
      pres.ChartType.bar,
      [
        {
          name: isAr ? 'المصروف اليومي (MAD)' : 'Dépense par jour (MAD)',
          labels: sortedDayEntries.slice(-14).map((e) => e[0].slice(5)),
          values: sortedDayEntries.slice(-14).map((e) => Math.round(e[1])),
        },
      ],
      {
        x: 0.4,
        y: 2.3,
        w: 5.5,
        h: 2.85,
        barDir: 'col',
        showTitle: true,
        title: isAr ? 'تطور المصاريف اليومية في الفترة' : 'Évolution quotidienne sur la période',
        titleFontSize: 11,
        titleColor: COLORS.slateDark,
        chartColors: [COLORS.emeraldMain],
      }
    );
  }

  if (includeCharts && sortedCatEntries.length > 0) {
    sp1.addChart(
      pres.ChartType.doughnut,
      [
        {
          name: isAr ? 'التوزيع حسب الفئة' : 'Par catégorie',
          labels: sortedCatEntries.map((c) => c[0]),
          values: sortedCatEntries.map((c) => Math.round(c[1])),
        },
      ],
      {
        x: 6.1,
        y: 2.3,
        w: 3.5,
        h: 2.85,
        showTitle: true,
        title: isAr ? 'حصص الفئات خلال الفترة' : 'Répartition par catégorie',
        titleFontSize: 11,
        titleColor: COLORS.slateDark,
        chartColors: [COLORS.emeraldMain, COLORS.amberMain, COLORS.indigoMain, COLORS.roseMain, '0284C7'],
        showLegend: true,
        legendPos: 'b',
        showPercent: true,
      }
    );
  }

  addSlideFooter(sp1, isAr, footerText);

  // Slide 2+: Periodic Detailed Ledger
  if (includeInvoiceTable && periodExpenses.length > 0) {
    const pChunks = chunkArray(periodExpenses, 11);
    pChunks.forEach((chunk, pIdx) => {
      const spTable = pres.addSlide();
      spTable.background = { color: COLORS.surfaceLight };
      addSlideHeader(
        spTable,
        pres,
        isAr ? `كشف العمليات الدورية (${pStart} → ${pEnd})` : `Relevé Périodique (${pStart} → ${pEnd})`,
        isAr
          ? `صفحة ${pIdx + 1} من ${pChunks.length} · إجمالي الفترة: ${formatMAD(periodTotal, lang)}`
          : `Page ${pIdx + 1}/${pChunks.length} · Total : ${formatMAD(periodTotal, lang)}`,
        isAr,
        `${pIdx + 1}/${pChunks.length}`
      );

      const pHead: PptxGenJS.TableRow = isAr
        ? [
            { text: 'المبلغ (MAD)', options: { bold: true, fill: { color: COLORS.emeraldDark }, color: COLORS.white, align: 'center' } },
            { text: 'الأسبوع', options: { bold: true, fill: { color: COLORS.emeraldDark }, color: COLORS.white, align: 'center' } },
            { text: 'الظرف المالي', options: { bold: true, fill: { color: COLORS.emeraldDark }, color: COLORS.white, align: 'right' } },
            { text: 'البيان / الوصف', options: { bold: true, fill: { color: COLORS.emeraldDark }, color: COLORS.white, align: 'right' } },
            { text: 'التاريخ', options: { bold: true, fill: { color: COLORS.emeraldDark }, color: COLORS.white, align: 'center' } },
          ]
        : [
            { text: 'Date', options: { bold: true, fill: { color: COLORS.emeraldDark }, color: COLORS.white, align: 'center' } },
            { text: 'Libellé', options: { bold: true, fill: { color: COLORS.emeraldDark }, color: COLORS.white, align: 'left' } },
            { text: 'Enveloppe', options: { bold: true, fill: { color: COLORS.emeraldDark }, color: COLORS.white, align: 'left' } },
            { text: 'Semaine', options: { bold: true, fill: { color: COLORS.emeraldDark }, color: COLORS.white, align: 'center' } },
            { text: 'Montant (MAD)', options: { bold: true, fill: { color: COLORS.emeraldDark }, color: COLORS.white, align: 'center' } },
          ];

      const pBody: PptxGenJS.TableRow[] = chunk.map(({ exp, budget }, rIdx) => {
        const it = mergedItemsMap.get(exp.itemId);
        const wk = exp.weekNumber || resolveExpenseWeekNumber(exp.date, budget);
        const bg = rIdx % 2 === 0 ? COLORS.white : 'F1F5F9';
        const sourceLabel = it?.name || (!exp.itemId ? (isAr ? 'مباشر بدون ظرف' : 'Direct (sans env.)') : (isAr ? 'بند محذوف' : 'Poste supprimé'));
        return isAr
          ? [
              { text: formatMAD(exp.amount, lang), options: { bold: true, fill: { color: bg }, color: COLORS.amberMain, align: 'center' } },
              { text: `أسبوع ${wk}`, options: { fill: { color: bg }, color: COLORS.emeraldDark, align: 'center' } },
              { text: sourceLabel, options: { fill: { color: bg }, color: COLORS.slateText, align: 'right' } },
              { text: exp.description, options: { bold: true, fill: { color: bg }, color: COLORS.slateDark, align: 'right' } },
              { text: exp.date, options: { fill: { color: bg }, color: COLORS.slateMuted, align: 'center' } },
            ]
          : [
              { text: exp.date, options: { fill: { color: bg }, color: COLORS.slateMuted, align: 'center' } },
              { text: exp.description, options: { bold: true, fill: { color: bg }, color: COLORS.slateDark, align: 'left' } },
              { text: sourceLabel, options: { fill: { color: bg }, color: COLORS.slateText, align: 'left' } },
              { text: `S${wk}`, options: { fill: { color: bg }, color: COLORS.emeraldDark, align: 'center' } },
              { text: formatMAD(exp.amount, lang), options: { bold: true, fill: { color: bg }, color: COLORS.amberMain, align: 'center' } },
            ];
      });

      spTable.addTable([pHead, ...pBody], {
        x: 0.4,
        y: 1.0,
        w: 9.2,
        colW: isAr ? [1.65, 1.0, 2.1, 3.15, 1.3] : [1.3, 3.15, 2.1, 1.0, 1.65],
        fontSize: 9.5,
        fontFace: 'Arial',
        border: { type: 'solid', pt: 0.5, color: COLORS.border },
        rowH: 0.34,
      });

      addSlideFooter(spTable, isAr, footerText);
    });
  }

  const fileName = `Rapport_Periodique_Mizaniti_${pStart}_au_${pEnd}.pptx`;
  await pres.writeFile({ fileName });
  return fileName;
}
