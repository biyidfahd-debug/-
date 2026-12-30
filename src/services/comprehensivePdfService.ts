import {
  MonthBudget,
  CategoryMeta,
  PostponedItem,
  FinancialGoal,
  AutoPdfReportSettings,
  AutoPdfReportSections,
  AutoPdfReportScope,
  DEFAULT_AUTO_PDF_SECTIONS,
  OPEN_EXPENSE_NATURE_ORDER,
} from '../types/budget';
import { PersonalLoan, STORAGE_KEYS_NEW, loadStored } from '../types/newFeatures';
import {
  formatMAD,
  formatDateLatin,
  formatToDateStr,
  getMonthLabel,
  calculateTotalAllocated,
  calculateTotalSpent,
  calculateFixedAllocated,
  calculateVariableAllocated,
  calculateFixedSpent,
  calculateVariableSpent,
  calculateItemSpent,
  calculateOpenClassificationTotals,
  getSoldeBreakdown,
  getFinancialCycleRange,
  getFinancialWeeks,
  getFinancialCountdown,
  getPaymentSourceLabel,
  getExpenseNatureMeta,
  resolveExpenseNature,
  PAYMENT_ACCOUNT_ORDER,
  PAYMENT_ACCOUNT_META,
  toWesternDigits,
  calculateSavingsBufferRemaining,
  getBudgetTotalResources,
  getBudgetRemainingBalance,
  getVariableSafeDailyMetrics,
} from '../utils/budgetUtils';
import { computeFinancialTheme, FinancialThemeState } from '../utils/financialTheme';
import { Language } from '../i18n/translations';
import { parseTimeToMinutes } from '../utils/themeMode';

// A4 canvas at ~150 DPI (210mm x 297mm -> 1240 x 1754 px)
const PAGE_W = 1240;
const PAGE_H = 1754;
const MARGIN_X = 64;
const CONTENT_W = PAGE_W - MARGIN_X * 2;
const FOOTER_Y = PAGE_H - 56;
const MAX_BODY_Y = PAGE_H - 96;

export interface ComprehensivePdfParams {
  currentBudget: MonthBudget;
  allMonths: Record<string, MonthBudget>;
  categoriesMeta: CategoryMeta[];
  postponedItems: PostponedItem[];
  goals: FinancialGoal[];
  lang: Language;
  scope?: AutoPdfReportScope;
  sections?: Partial<AutoPdfReportSections>;
  trigger?: 'auto' | 'manual';
  financialTheme?: FinancialThemeState;
}

export interface ComprehensivePdfResult {
  fileName: string;
  pageCount: number;
  totalSpent: number;
  netBalance: number;
}

const FONT_SANS = '"Alexandria", "Inter", system-ui, -apple-system, sans-serif';
const FONT_MONO = '"JetBrains Mono", ui-monospace, SFMono-Regular, monospace';

function cleanStr(s: string | undefined | null): string {
  return toWesternDigits(String(s ?? '')).trim();
}

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  const safe = cleanStr(text);
  if (ctx.measureText(safe).width <= maxWidth) return safe;
  let out = safe;
  while (out.length > 2 && ctx.measureText(out + '…').width > maxWidth) {
    out = out.slice(0, -1);
  }
  return out + '…';
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

interface PageSurface {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
}

class PdfCanvasBuilder {
  pages: PageSurface[] = [];
  current!: PageSurface;
  y = 0;
  isAr: boolean;
  accentHex: string;
  accentDarkHex: string;
  headerSubtitle: string;
  generatedLabel: string;

  constructor(
    isAr: boolean,
    accentHex: string,
    accentDarkHex: string,
    headerSubtitle: string,
    generatedLabel: string
  ) {
    this.isAr = isAr;
    this.accentHex = accentHex;
    this.accentDarkHex = accentDarkHex;
    this.headerSubtitle = headerSubtitle;
    this.generatedLabel = generatedLabel;
    this.addPage(true);
  }

  addPage(isFirstPage = false) {
    const canvas = document.createElement('canvas');
    canvas.width = PAGE_W;
    canvas.height = PAGE_H;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, PAGE_W, PAGE_H);
    ctx.direction = this.isAr ? 'rtl' : 'ltr';
    ctx.textBaseline = 'middle';
    this.current = { canvas, ctx };
    this.pages.push(this.current);

    if (!isFirstPage) {
      // Compact continuation header
      ctx.fillStyle = this.accentDarkHex;
      ctx.fillRect(0, 0, PAGE_W, 12);
      ctx.fillStyle = '#F8FAFC';
      ctx.fillRect(0, 12, PAGE_W, 56);
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, 68);
      ctx.lineTo(PAGE_W, 68);
      ctx.stroke();

      ctx.fillStyle = '#0F172A';
      ctx.font = `700 20px ${FONT_SANS}`;
      this.drawAlignedText(
        this.isAr ? 'ميزانيتي — التقرير المالي الشامل' : 'Mon Budget — Rapport Financier Complet',
        MARGIN_X,
        40,
        CONTENT_W * 0.55,
        'start'
      );

      ctx.fillStyle = '#64748B';
      ctx.font = `600 16px ${FONT_MONO}`;
      this.drawAlignedText(this.headerSubtitle, MARGIN_X, 40, CONTENT_W, 'end');
      this.y = 96;
    } else {
      this.y = 0;
    }
  }

  ensureSpace(neededHeight: number) {
    if (this.y + neededHeight > MAX_BODY_Y) {
      this.addPage(false);
    }
  }

  /**
   * Draws text cleanly aligned for RTL or LTR inside [x, x + width].
   */
  drawAlignedText(
    text: string,
    x: number,
    y: number,
    width: number,
    align: 'start' | 'end' | 'center' = 'start'
  ) {
    const { ctx } = this.current;
    const safe = truncateText(ctx, text, Math.max(20, width));
    if (align === 'center') {
      ctx.textAlign = 'center';
      ctx.fillText(safe, x + width / 2, y);
      return;
    }
    if (this.isAr) {
      if (align === 'start') {
        ctx.textAlign = 'right';
        ctx.fillText(safe, x + width, y);
      } else {
        ctx.textAlign = 'left';
        ctx.fillText(safe, x, y);
      }
    } else {
      if (align === 'start') {
        ctx.textAlign = 'left';
        ctx.fillText(safe, x, y);
      } else {
        ctx.textAlign = 'right';
        ctx.fillText(safe, x + width, y);
      }
    }
  }

  drawSectionTitle(title: string, subtitle?: string) {
    this.ensureSpace(64);
    const { ctx } = this.current;
    const barW = 8;
    const barX = this.isAr ? MARGIN_X + CONTENT_W - barW : MARGIN_X;
    drawRoundedRect(ctx, barX, this.y + 4, barW, 28, 4);
    ctx.fillStyle = this.accentHex;
    ctx.fill();

    ctx.fillStyle = '#0F172A';
    ctx.font = `800 24px ${FONT_SANS}`;
    const textX = this.isAr ? MARGIN_X : MARGIN_X + 20;
    this.drawAlignedText(title, textX, this.y + 18, CONTENT_W - 22, 'start');

    if (subtitle) {
      ctx.fillStyle = '#64748B';
      ctx.font = `500 16px ${FONT_SANS}`;
      this.drawAlignedText(subtitle, MARGIN_X, this.y + 18, CONTENT_W, 'end');
    }

    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(MARGIN_X, this.y + 44);
    ctx.lineTo(MARGIN_X + CONTENT_W, this.y + 44);
    ctx.stroke();

    this.y += 58;
  }

  finalizeFooters() {
    const total = this.pages.length;
    this.pages.forEach((p, idx) => {
      const { ctx } = p;
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(MARGIN_X, FOOTER_Y - 22);
      ctx.lineTo(MARGIN_X + CONTENT_W, FOOTER_Y - 22);
      ctx.stroke();

      ctx.fillStyle = '#64748B';
      ctx.font = `500 15px ${FONT_SANS}`;
      ctx.direction = this.isAr ? 'rtl' : 'ltr';
      const footerLeft = this.isAr
        ? `تطبيق ميزانيتي · تقرير مالي شامل ومحفوظ محلياً · ${this.generatedLabel}`
        : `Mon Budget · Rapport financier complet · ${this.generatedLabel}`;
      if (this.isAr) {
        ctx.textAlign = 'right';
        ctx.fillText(cleanStr(footerLeft), MARGIN_X + CONTENT_W, FOOTER_Y);
        ctx.textAlign = 'left';
        ctx.font = `700 15px ${FONT_MONO}`;
        ctx.fillText(`${idx + 1} / ${total}`, MARGIN_X, FOOTER_Y);
      } else {
        ctx.textAlign = 'left';
        ctx.fillText(cleanStr(footerLeft), MARGIN_X, FOOTER_Y);
        ctx.textAlign = 'right';
        ctx.font = `700 15px ${FONT_MONO}`;
        ctx.fillText(`Page ${idx + 1} / ${total}`, MARGIN_X + CONTENT_W, FOOTER_Y);
      }
    });
  }
}

/**
 * Generates and downloads a real multi-page A4 comprehensive PDF report with full Arabic RTL / French support.
 */
export async function generateComprehensivePdfReport(
  params: ComprehensivePdfParams
): Promise<ComprehensivePdfResult> {
  const {
    currentBudget,
    allMonths,
    categoriesMeta,
    postponedItems,
    goals,
    lang,
    scope = 'current_month',
    trigger = 'manual',
  } = params;

  const sections: AutoPdfReportSections = {
    ...DEFAULT_AUTO_PDF_SECTIONS,
    ...(params.sections || {}),
  };

  // Ensure web fonts (Alexandria + JetBrains Mono) are ready before painting canvas
  try {
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      await Promise.race([
        document.fonts.ready,
        new Promise((resolve) => setTimeout(resolve, 600)),
      ]);
    }
  } catch {}

  const isAr = lang === 'ar';
  const now = new Date();
  const todayStr = formatToDateStr(now);

  // Filter expenses based on chosen report scope
  const rawExpenses = Array.isArray(currentBudget.expenses) ? currentBudget.expenses : [];
  const sevenDaysAgo = new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000);
  const sevenDaysAgoStr = formatToDateStr(sevenDaysAgo);

  const scopedExpenses =
    scope === 'last_7_days'
      ? rawExpenses.filter((e) => (e.date || '') >= sevenDaysAgoStr)
      : rawExpenses;

  const salary = getBudgetTotalResources(currentBudget);
  const totalAllocated = calculateTotalAllocated(currentBudget.items);
  const totalSpent = calculateTotalSpent(rawExpenses);
  const scopedSpent = calculateTotalSpent(scopedExpenses);
  const netBalance = getBudgetRemainingBalance(currentBudget);
  const savingsRate = salary > 0 ? Math.max(0, (netBalance / salary) * 100) : 0;

  const fixedAllocated = calculateFixedAllocated(currentBudget.items);
  const variableAllocated = calculateVariableAllocated(currentBudget.items);
  const fixedSpent = calculateFixedSpent(currentBudget.items, rawExpenses);
  const variableSpent = calculateVariableSpent(currentBudget.items, rawExpenses);

  const countdown = getFinancialCountdown(currentBudget, lang, now);
  const daysRemaining = Math.max(0, countdown.daysRemainingInMonth);
  const dailyMetrics = getVariableSafeDailyMetrics(currentBudget, lang, now);
  const safeDailyBudget = Math.max(0, Math.round(dailyMetrics.effectiveDailyCap));

  const theme =
    params.financialTheme || computeFinancialTheme(currentBudget, lang);

  const cycleRange = getFinancialCycleRange(
    currentBudget.year,
    currentBudget.month,
    currentBudget.paydayStartDay || 1,
    lang,
    currentBudget.paydayCycleDirection || 'starts_on_payday'
  );
  const monthLabel = getMonthLabel(currentBudget.year, currentBudget.month, lang);

  const scopeBadgeText =
    scope === 'last_7_days'
      ? isAr
        ? `تقرير أسبوعي (آخر 7 أيام: ${sevenDaysAgoStr} ← ${todayStr})`
        : `Rapport Hebdomadaire (7 jours : ${sevenDaysAgoStr} → ${todayStr})`
      : scope === 'all_months_summary'
      ? isAr
        ? `تقرير شامل (${monthLabel} + مقارنة الأشهر)`
        : `Rapport Global (${monthLabel} + Comparatif mensuel)`
      : isAr
      ? `تقرير الشهر المالي: ${monthLabel} (${cycleRange})`
      : `Rapport Mensuel : ${monthLabel} (${cycleRange})`;

  const generatedLabel = formatDateLatin(now, lang, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const builder = new PdfCanvasBuilder(
    isAr,
    theme.primaryHex || '#0F766E',
    theme.iconVaultFrom || '#0B1F2E',
    `${monthLabel} · ${todayStr}`,
    generatedLabel
  );

  // =========================================================================
  // PAGE 1: HERO EXECUTIVE HEADER
  // =========================================================================
  {
    const { ctx } = builder.current;
    const grad = ctx.createLinearGradient(0, 0, PAGE_W, 210);
    grad.addColorStop(0, theme.iconVaultFrom || '#0B1F2E');
    grad.addColorStop(0.55, theme.gradientVia || '#0F4C4C');
    grad.addColorStop(1, theme.gradientTo || '#059669');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, PAGE_W, 206);

    // Subtle geometric accent strip
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(0, 198, PAGE_W, 8);

    // Main title
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `800 36px ${FONT_SANS}`;
    builder.drawAlignedText(
      isAr ? 'التقرير المالي الشامل — تطبيق ميزانيتي' : 'Rapport Financier Complet — Mon Budget',
      MARGIN_X,
      62,
      CONTENT_W * 0.72,
      'start'
    );

    // Subtitle / Scope
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.font = `600 19px ${FONT_SANS}`;
    builder.drawAlignedText(scopeBadgeText, MARGIN_X, 114, CONTENT_W * 0.75, 'start');

    // Trigger & Financial health status line
    const triggerTag =
      trigger === 'auto'
        ? isAr
          ? 'تصدير تلقائي مجدول'
          : 'Export automatique planifié'
        : isAr
        ? 'تصدير شامل فوري'
        : 'Export complet immédiat';
    const healthTag = isAr
      ? `${theme.labelAr} (${Math.round(theme.clampedRemainingPct)}%)`
      : `${theme.labelFr} (${Math.round(theme.clampedRemainingPct)}%)`;
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.font = `600 16px ${FONT_SANS}`;
    builder.drawAlignedText(`${triggerTag}  ·  ${healthTag}`, MARGIN_X, 158, CONTENT_W * 0.75, 'start');

    // Right / End Summary Box inside Hero
    const boxW = 280;
    const boxX = isAr ? MARGIN_X : MARGIN_X + CONTENT_W - boxW;
    drawRoundedRect(ctx, boxX, 36, boxW, 134, 16);
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = `600 16px ${FONT_SANS}`;
    builder.drawAlignedText(
      isAr ? 'الرصيد الصافي المتاح' : 'Solde Net Disponible',
      boxX + 16,
      68,
      boxW - 32,
      'center'
    );
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `800 30px ${FONT_MONO}`;
    builder.drawAlignedText(formatMAD(netBalance, lang), boxX + 16, 110, boxW - 32, 'center');
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = `600 15px ${FONT_MONO}`;
    builder.drawAlignedText(
      isAr
        ? `نسبة التوفير: ${savingsRate.toFixed(1)}%`
        : `Épargne : ${savingsRate.toFixed(1)}%`,
      boxX + 16,
      146,
      boxW - 32,
      'center'
    );

    builder.y = 236;
  }

  // =========================================================================
  // SECTION 1: EXECUTIVE KPIs & 3 ACCOUNTS LIQUIDITY
  // =========================================================================
  if (sections.summaryAndAccounts) {
    builder.drawSectionTitle(
      isAr ? '1. الملخص التنفيذي وأرصدة الحسابات' : '1. Synthèse Exécutive & Liquidités',
      isAr ? `${rawExpenses.length} عملية مسجلة` : `${rawExpenses.length} opérations`
    );

    // 4 KPI Cards
    const kpiCards = [
      {
        label: isAr ? 'الأجرة / الدخل الشهري' : 'Salaire / Revenu',
        value: formatMAD(salary, lang),
        sub: isAr ? `موزع: ${formatMAD(totalAllocated, lang)}` : `Alloué : ${formatMAD(totalAllocated, lang)}`,
        bg: '#F8FAFC',
        border: '#CBD5E1',
        accent: '#0F172A',
      },
      {
        label:
          scope === 'last_7_days'
            ? isAr
              ? 'مصاريف آخر 7 أيام'
              : 'Dépenses (7 jours)'
            : isAr
            ? 'إجمالي المصاريف'
            : 'Total Dépensé',
        value: formatMAD(scope === 'last_7_days' ? scopedSpent : totalSpent, lang),
        sub: isAr
          ? `${salary > 0 ? ((totalSpent / salary) * 100).toFixed(1) : '0.0'}% من الأجرة`
          : `${salary > 0 ? ((totalSpent / salary) * 100).toFixed(1) : '0.0'}% du salaire`,
        bg: '#FFFBEB',
        border: '#FDE68A',
        accent: '#B45309',
      },
      {
        label: isAr ? 'المتبقي الفعلي' : 'Reste Disponible',
        value: formatMAD(netBalance, lang),
        sub: isAr ? `${daysRemaining} يوم متبقي` : `${daysRemaining} j. restants`,
        bg: netBalance < 0 ? '#FFF1F2' : '#ECFDF5',
        border: netBalance < 0 ? '#FECDD3' : '#A7F3D0',
        accent: netBalance < 0 ? '#BE123C' : '#047857',
      },
      {
        label: isAr ? 'السقف اليومي الآمن' : 'Plafond Jour Sûr',
        value: formatMAD(safeDailyBudget, lang),
        sub: isAr ? 'لليوم الواحد المتبقي' : 'par jour restant',
        bg: '#F0F9FF',
        border: '#BAE6FD',
        accent: '#0369A1',
      },
    ];

    const gap = 18;
    const cardW = (CONTENT_W - gap * 3) / 4;
    const cardH = 122;
    const { ctx } = builder.current;

    kpiCards.forEach((card, i) => {
      const idx = isAr ? 3 - i : i;
      const x = MARGIN_X + idx * (cardW + gap);
      drawRoundedRect(ctx, x, builder.y, cardW, cardH, 14);
      ctx.fillStyle = card.bg;
      ctx.fill();
      ctx.strokeStyle = card.border;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = '#475569';
      ctx.font = `700 15px ${FONT_SANS}`;
      builder.drawAlignedText(card.label, x + 14, builder.y + 28, cardW - 28, 'start');

      ctx.fillStyle = card.accent;
      ctx.font = `800 24px ${FONT_MONO}`;
      builder.drawAlignedText(card.value, x + 14, builder.y + 68, cardW - 28, 'start');

      ctx.fillStyle = '#64748B';
      ctx.font = `500 14px ${FONT_SANS}`;
      builder.drawAlignedText(card.sub, x + 14, builder.y + 100, cardW - 28, 'start');
    });

    builder.y += cardH + 22;

    // 3 Accounts Breakdown Row (Espèces, CIH, Attijari)
    const breakdown = getSoldeBreakdown(currentBudget, netBalance);
    const spentByAcc: Record<'especes' | 'cih' | 'attijari', number> = {
      especes: 0,
      cih: 0,
      attijari: 0,
    };
    rawExpenses.forEach((e) => {
      const src =
        e.paymentSource === 'cih' || e.paymentSource === 'attijari' || e.paymentSource === 'especes'
          ? e.paymentSource
          : 'especes';
      spentByAcc[src] += e.amount || 0;
    });

    const accColors: Record<string, string> = {
      especes: '#059669',
      cih: '#0284C7',
      attijari: '#D97706',
    };
    const accCardW = (CONTENT_W - gap * 2) / 3;
    const accH = 96;
    builder.ensureSpace(accH + 24);

    PAYMENT_ACCOUNT_ORDER.forEach((accKey, i) => {
      const idx = isAr ? 2 - i : i;
      const x = MARGIN_X + idx * (accCardW + gap);
      const meta = PAYMENT_ACCOUNT_META[accKey];
      const bal = breakdown[accKey] || 0;
      const accSpent = spentByAcc[accKey] || 0;
      const { ctx: c } = builder.current;

      drawRoundedRect(c, x, builder.y, accCardW, accH, 12);
      c.fillStyle = '#FFFFFF';
      c.fill();
      c.strokeStyle = '#E2E8F0';
      c.lineWidth = 1.5;
      c.stroke();

      // Top color accent line
      c.fillStyle = accColors[accKey] || '#0F766E';
      drawRoundedRect(c, x, builder.y, accCardW, 6, 3);
      c.fill();

      c.fillStyle = '#334155';
      c.font = `700 16px ${FONT_SANS}`;
      builder.drawAlignedText(
        isAr ? meta.titleAr : meta.titleFr,
        x + 16,
        builder.y + 30,
        accCardW - 32,
        'start'
      );

      c.fillStyle = bal < 0 ? '#BE123C' : '#0F172A';
      c.font = `800 22px ${FONT_MONO}`;
      builder.drawAlignedText(formatMAD(bal, lang), x + 16, builder.y + 62, accCardW - 32, 'start');

      c.fillStyle = '#64748B';
      c.font = `600 13px ${FONT_SANS}`;
      builder.drawAlignedText(
        isAr ? `صُرف: ${formatMAD(accSpent, lang)}` : `Dépensé : ${formatMAD(accSpent, lang)}`,
        x + 16,
        builder.y + 62,
        accCardW - 32,
        'end'
      );
    });

    builder.y += accH + 28;

    // Open Classification Visual Bar Chart
    const openTotals = calculateOpenClassificationTotals(currentBudget, categoriesMeta, lang);
    const natureEntries = OPEN_EXPENSE_NATURE_ORDER.map((k) => ({
      key: k,
      ...openTotals.byNature[k],
    })).filter((e) => e && e.amount > 0);

    if (natureEntries.length > 0) {
      const boxH = 54 + natureEntries.length * 42 + 16;
      builder.ensureSpace(boxH + 20);
      const { ctx: c } = builder.current;

      drawRoundedRect(c, MARGIN_X, builder.y, CONTENT_W, boxH, 14);
      c.fillStyle = '#F8FAFC';
      c.fill();
      c.strokeStyle = '#E2E8F0';
      c.lineWidth = 1.5;
      c.stroke();

      c.fillStyle = '#0F172A';
      c.font = `800 18px ${FONT_SANS}`;
      builder.drawAlignedText(
        isAr ? 'توزيع المصاريف حسب التصنيف المفتوح (100%)' : 'Répartition par Nature Ouverte (100%)',
        MARGIN_X + 20,
        builder.y + 28,
        CONTENT_W - 40,
        'start'
      );

      const natureHex: Record<string, string> = {
        food: '#0D9488',
        essentials: '#0284C7',
        occasions_luxuries: '#D97706',
        debts_savings: '#4F46E5',
        divers: '#7C3AED',
      };

      let rowY = builder.y + 60;
      natureEntries.forEach((entry) => {
        const pct = totalSpent > 0 ? (entry.amount / totalSpent) * 100 : 0;
        const barTotalW = CONTENT_W - 420;
        const barX = isAr ? MARGIN_X + 200 : MARGIN_X + 220;

        c.fillStyle = '#1E293B';
        c.font = `700 15px ${FONT_SANS}`;
        builder.drawAlignedText(
          entry.label,
          isAr ? MARGIN_X + CONTENT_W - 210 : MARGIN_X + 20,
          rowY + 10,
          190,
          'start'
        );

        // Background track
        drawRoundedRect(c, barX, rowY + 2, barTotalW, 18, 9);
        c.fillStyle = '#E2E8F0';
        c.fill();

        // Filled bar
        const fillW = Math.max(10, (Math.min(100, pct) / 100) * barTotalW);
        const fillX = isAr ? barX + barTotalW - fillW : barX;
        drawRoundedRect(c, fillX, rowY + 2, fillW, 18, 9);
        c.fillStyle = natureHex[entry.key] || '#0F766E';
        c.fill();

        // Amount + pct
        c.fillStyle = '#0F172A';
        c.font = `700 15px ${FONT_MONO}`;
        builder.drawAlignedText(
          `${formatMAD(entry.amount, lang)} (${pct.toFixed(1)}%)`,
          isAr ? MARGIN_X + 20 : MARGIN_X + CONTENT_W - 190,
          rowY + 10,
          170,
          'end'
        );

        rowY += 42;
      });

      builder.y += boxH + 26;
    }
  }

  // =========================================================================
  // SECTION 2: FIXED VS VARIABLE + ALL ENVELOPES TABLE
  // =========================================================================
  if (sections.fixedAndVariable) {
    builder.drawSectionTitle(
      isAr ? '2. توازن المصاريف الثابتة مقابل المتغيرة' : '2. Équilibre Charges Fixes vs Variables'
    );

    builder.ensureSpace(106);
    const { ctx } = builder.current;
    const halfW = (CONTENT_W - 18) / 2;
    const cards = [
      {
        title: isAr ? 'المصاريف الثابتة والفواتير' : 'Charges Fixes & Factures',
        alloc: fixedAllocated,
        spent: fixedSpent,
        color: '#0F766E',
        bg: '#F0FDFA',
        border: '#99F6E4',
      },
      {
        title: isAr ? 'المصاريف المتغيرة واليومية' : 'Dépenses Variables',
        alloc: variableAllocated,
        spent: variableSpent,
        color: '#D97706',
        bg: '#FFFBEB',
        border: '#FDE68A',
      },
    ];

    cards.forEach((cd, i) => {
      const idx = isAr ? 1 - i : i;
      const x = MARGIN_X + idx * (halfW + 18);
      drawRoundedRect(ctx, x, builder.y, halfW, 92, 12);
      ctx.fillStyle = cd.bg;
      ctx.fill();
      ctx.strokeStyle = cd.border;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = '#0F172A';
      ctx.font = `800 17px ${FONT_SANS}`;
      builder.drawAlignedText(cd.title, x + 18, builder.y + 26, halfW - 36, 'start');

      const pct = cd.alloc > 0 ? Math.min(100, (cd.spent / cd.alloc) * 100) : 0;
      ctx.fillStyle = cd.color;
      ctx.font = `800 19px ${FONT_MONO}`;
      builder.drawAlignedText(
        `${formatMAD(cd.spent, lang)} / ${formatMAD(cd.alloc, lang)}`,
        x + 18,
        builder.y + 56,
        halfW - 36,
        'start'
      );

      // Bar
      drawRoundedRect(ctx, x + 18, builder.y + 74, halfW - 36, 8, 4);
      ctx.fillStyle = '#E2E8F0';
      ctx.fill();
      const fw = Math.max(4, (pct / 100) * (halfW - 36));
      drawRoundedRect(ctx, isAr ? x + halfW - 18 - fw : x + 18, builder.y + 74, fw, 8, 4);
      ctx.fillStyle = cd.color;
      ctx.fill();
    });

    builder.y += 116;
  }

  if (sections.envelopes) {
    builder.drawSectionTitle(
      isAr ? '3. جدول الأظرفة والمخصصات الشهرية' : '3. Détail des Enveloppes & Allocations',
      isAr ? `${currentBudget.items.length} ظرف` : `${currentBudget.items.length} enveloppes`
    );

    const colWidths = [320, 175, 115, 165, 165, 172]; // sum = 1112 = CONTENT_W
    const headers = isAr
      ? ['اسم الظرف', 'التصنيف', 'النوع', 'المخصص', 'المصروف', 'المتبقي / النسبة']
      : ['Enveloppe', 'Catégorie', 'Type', 'Alloué', 'Dépensé', 'Reste / %'];

    const drawEnvHeader = () => {
      builder.ensureSpace(44);
      const { ctx } = builder.current;
      drawRoundedRect(ctx, MARGIN_X, builder.y, CONTENT_W, 38, 8);
      ctx.fillStyle = '#0F172A';
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `700 15px ${FONT_SANS}`;

      let cursor = isAr ? MARGIN_X + CONTENT_W : MARGIN_X;
      headers.forEach((h, i) => {
        const w = colWidths[i];
        const colX = isAr ? cursor - w : cursor;
        builder.drawAlignedText(h, colX + 8, builder.y + 19, w - 16, i >= 3 ? 'center' : 'start');
        cursor = isAr ? cursor - w : cursor + w;
      });
      builder.y += 42;
    };

    drawEnvHeader();

    currentBudget.items.forEach((item, idx) => {
      if (builder.y + 38 > MAX_BODY_Y) {
        builder.addPage(false);
        drawEnvHeader();
      }
      const { ctx } = builder.current;
      const spent = calculateItemSpent(item.id, rawExpenses);
      const rem = item.allocatedAmount - spent;
      const pct = item.allocatedAmount > 0 ? Math.round((spent / item.allocatedAmount) * 100) : 0;
      const cat = categoriesMeta.find((c) => c.id === item.category);
      const catLabel = cat
        ? isAr
          ? cat.titleAr || cat.title
          : cat.titleFr || cat.title
        : item.category;
      const typeLabel =
        item.expenseType === 'fixed'
          ? isAr
            ? 'ثابت'
            : 'Fixe'
          : isAr
          ? 'متغير'
          : 'Variable';

      ctx.fillStyle = idx % 2 === 0 ? '#FFFFFF' : '#F8FAFC';
      ctx.fillRect(MARGIN_X, builder.y, CONTENT_W, 36);
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(MARGIN_X, builder.y + 36);
      ctx.lineTo(MARGIN_X + CONTENT_W, builder.y + 36);
      ctx.stroke();

      const cells = [
        `${item.isPaid ? '✓ ' : ''}${item.name}`,
        catLabel,
        typeLabel,
        formatMAD(item.allocatedAmount, lang),
        formatMAD(spent, lang),
        `${formatMAD(rem, lang)} (${pct}%)`,
      ];

      let cursor = isAr ? MARGIN_X + CONTENT_W : MARGIN_X;
      cells.forEach((val, ci) => {
        const w = colWidths[ci];
        const colX = isAr ? cursor - w : cursor;
        if (ci === 5) {
          ctx.fillStyle = rem < 0 ? '#BE123C' : '#047857';
          ctx.font = `700 14px ${FONT_MONO}`;
        } else if (ci >= 3) {
          ctx.fillStyle = ci === 4 ? '#B45309' : '#0F172A';
          ctx.font = `700 14px ${FONT_MONO}`;
        } else {
          ctx.fillStyle = ci === 0 ? '#0F172A' : '#475569';
          ctx.font = ci === 0 ? `700 15px ${FONT_SANS}` : `500 14px ${FONT_SANS}`;
        }
        builder.drawAlignedText(val, colX + 8, builder.y + 18, w - 16, ci >= 3 ? 'center' : 'start');
        cursor = isAr ? cursor - w : cursor + w;
      });
      builder.y += 36;
    });

    builder.y += 24;
  }

  // =========================================================================
  // SECTION 4: WEEKLY FOOD BREAKDOWN (4 WEEKS)
  // =========================================================================
  if (sections.weeklyFood) {
    const foodItem = currentBudget.items.find((i) => i.isWeeklyFood);
    if (foodItem) {
      builder.drawSectionTitle(
        isAr ? '4. توزيع ميزانية التغذية الأسبوعية (4 أسابيع)' : '4. Budget Alimentaire Hebdomadaire (4 Semaines)',
        formatMAD(foodItem.allocatedAmount, lang)
      );

      const weeks = getFinancialWeeks(
        currentBudget.year,
        currentBudget.month,
        currentBudget.paydayStartDay || 1,
        lang,
        currentBudget.customWeeks,
        currentBudget.paydayCycleDirection || 'starts_on_payday',
        now
      );
      const allocs =
        Array.isArray(foodItem.weeklyAllocation) && foodItem.weeklyAllocation.length === 4
          ? foodItem.weeklyAllocation
          : [
              foodItem.allocatedAmount / 4,
              foodItem.allocatedAmount / 4,
              foodItem.allocatedAmount / 4,
              foodItem.allocatedAmount / 4,
            ];

      builder.ensureSpace(124);
      const gap = 16;
      const wCard = (CONTENT_W - gap * 3) / 4;
      const { ctx } = builder.current;

      weeks.slice(0, 4).forEach((wk, i) => {
        const idx = isAr ? 3 - i : i;
        const x = MARGIN_X + idx * (wCard + gap);
        const wAlloc = allocs[i] || 0;
        const wSpent = rawExpenses
          .filter((e) => e.itemId === foodItem.id && e.weekNumber === wk.weekNumber)
          .reduce((s, e) => s + (e.amount || 0), 0);
        const wRem = wAlloc - wSpent;
        const pct = wAlloc > 0 ? Math.min(100, (wSpent / wAlloc) * 100) : 0;

        drawRoundedRect(ctx, x, builder.y, wCard, 110, 12);
        ctx.fillStyle = wRem < 0 ? '#FFF1F2' : '#F8FAFC';
        ctx.fill();
        ctx.strokeStyle = wRem < 0 ? '#FECDD3' : '#CBD5E1';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.fillStyle = '#0F172A';
        ctx.font = `800 16px ${FONT_SANS}`;
        builder.drawAlignedText(
          isAr ? `الأسبوع ${wk.weekNumber}` : `Semaine ${wk.weekNumber}`,
          x + 14,
          builder.y + 24,
          wCard - 28,
          'start'
        );

        ctx.fillStyle = '#64748B';
        ctx.font = `500 13px ${FONT_MONO}`;
        builder.drawAlignedText(
          wk.label || `${wk.startDate} → ${wk.endDate}`,
          x + 14,
          builder.y + 46,
          wCard - 28,
          'start'
        );

        ctx.fillStyle = wRem < 0 ? '#BE123C' : '#047857';
        ctx.font = `800 16px ${FONT_MONO}`;
        builder.drawAlignedText(
          `${formatMAD(wSpent, lang)} / ${formatMAD(wAlloc, lang)}`,
          x + 14,
          builder.y + 72,
          wCard - 28,
          'start'
        );

        drawRoundedRect(ctx, x + 14, builder.y + 92, wCard - 28, 7, 3.5);
        ctx.fillStyle = '#E2E8F0';
        ctx.fill();
        const fw = Math.max(4, (pct / 100) * (wCard - 28));
        drawRoundedRect(ctx, isAr ? x + wCard - 14 - fw : x + 14, builder.y + 92, fw, 7, 3.5);
        ctx.fillStyle = wRem < 0 ? '#E11D48' : '#0D9488';
        ctx.fill();
      });

      builder.y += 134;
    }
  }

  // =========================================================================
  // SECTION 5: LOANS, EMERGENCIES, GOALS & POSTPONED
  // =========================================================================
  if (sections.loansAndEmergencies) {
    const personalLoans = loadStored<PersonalLoan[]>(STORAGE_KEYS_NEW.loans, []);
    const activeLoans = personalLoans.filter((l) => !l.settled);
    const runwayReserve = loadStored<number>(STORAGE_KEYS_NEW.runwayReserve, 0);
    const bufferRemaining = calculateSavingsBufferRemaining(currentBudget.items, rawExpenses);

    const owedToMe = activeLoans
      .filter((l) => l.direction === 'lent')
      .reduce((s, l) => s + Math.max(0, l.amount - (l.paidAmount || 0)), 0);
    const iOwe = activeLoans
      .filter((l) => l.direction === 'borrowed')
      .reduce((s, l) => s + Math.max(0, l.amount - (l.paidAmount || 0)), 0);

    builder.drawSectionTitle(
      isAr ? '5. القروض الشخصية وصندوق الطوارئ' : '5. Prêts Personnels & Fonds d’Urgence'
    );

    builder.ensureSpace(108);
    const gap = 16;
    const cW = (CONTENT_W - gap * 2) / 3;
    const { ctx } = builder.current;

    const summaryBoxes = [
      {
        title: isAr ? 'احتياطي الطوارئ والأمان' : 'Réserve & Fonds d’Urgence',
        val: formatMAD(runwayReserve + Math.max(0, bufferRemaining), lang),
        sub: isAr
          ? `صندوق خاص: ${formatMAD(runwayReserve, lang)} · ظرف الشهر: ${formatMAD(Math.max(0, bufferRemaining), lang)}`
          : `Fonds : ${formatMAD(runwayReserve, lang)} · Mois : ${formatMAD(Math.max(0, bufferRemaining), lang)}`,
        color: '#0F766E',
      },
      {
        title: isAr ? 'سلف لي عند الآخرين' : 'Prêts à récupérer',
        val: formatMAD(owedToMe, lang),
        sub: isAr
          ? `${activeLoans.filter((l) => l.direction === 'lent').length} ملفات نشطة`
          : `${activeLoans.filter((l) => l.direction === 'lent').length} actifs`,
        color: '#0284C7',
      },
      {
        title: isAr ? 'سلف وديون عليّ' : 'Dettes à rembourser',
        val: formatMAD(iOwe, lang),
        sub: isAr
          ? `${activeLoans.filter((l) => l.direction === 'borrowed').length} ملفات نشطة`
          : `${activeLoans.filter((l) => l.direction === 'borrowed').length} actifs`,
        color: iOwe > 0 ? '#BE123C' : '#059669',
      },
    ];

    summaryBoxes.forEach((b, i) => {
      const idx = isAr ? 2 - i : i;
      const x = MARGIN_X + idx * (cW + gap);
      drawRoundedRect(ctx, x, builder.y, cW, 96, 12);
      ctx.fillStyle = '#F8FAFC';
      ctx.fill();
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = '#475569';
      ctx.font = `700 15px ${FONT_SANS}`;
      builder.drawAlignedText(b.title, x + 16, builder.y + 24, cW - 32, 'start');

      ctx.fillStyle = b.color;
      ctx.font = `800 22px ${FONT_MONO}`;
      builder.drawAlignedText(b.val, x + 16, builder.y + 56, cW - 32, 'start');

      ctx.fillStyle = '#64748B';
      ctx.font = `500 13px ${FONT_SANS}`;
      builder.drawAlignedText(b.sub, x + 16, builder.y + 82, cW - 32, 'start');
    });

    builder.y += 118;

    // List active loans if any
    if (activeLoans.length > 0) {
      activeLoans.slice(0, 8).forEach((loan) => {
        builder.ensureSpace(34);
        const { ctx: c } = builder.current;
        const rem = Math.max(0, loan.amount - (loan.paidAmount || 0));
        drawRoundedRect(c, MARGIN_X, builder.y, CONTENT_W, 30, 6);
        c.fillStyle = '#FFFFFF';
        c.fill();
        c.strokeStyle = '#E2E8F0';
        c.lineWidth = 1;
        c.stroke();

        const dirLabel =
          loan.direction === 'lent'
            ? isAr
              ? 'لي عنده'
              : 'Prêté'
            : isAr
            ? 'عليّ له'
            : 'Emprunté';
        c.fillStyle = '#0F172A';
        c.font = `700 14px ${FONT_SANS}`;
        builder.drawAlignedText(
          `${loan.personName} (${dirLabel})${loan.dueDate ? ` · ${loan.dueDate}` : ''}`,
          MARGIN_X + 14,
          builder.y + 15,
          CONTENT_W * 0.65,
          'start'
        );

        c.fillStyle = loan.direction === 'borrowed' ? '#BE123C' : '#0284C7';
        c.font = `700 14px ${FONT_MONO}`;
        builder.drawAlignedText(
          `${formatMAD(rem, lang)} / ${formatMAD(loan.amount, lang)}`,
          MARGIN_X + 14,
          builder.y + 15,
          CONTENT_W - 28,
          'end'
        );
        builder.y += 36;
      });
      builder.y += 12;
    }
  }

  if (sections.goalsAndPostponed && (goals.length > 0 || postponedItems.length > 0)) {
    builder.drawSectionTitle(
      isAr ? '6. الأهداف الادخارية والالتزامات المؤجلة' : '6. Objectifs d’Épargne & Engagements Différés'
    );

    if (goals.length > 0) {
      goals.slice(0, 8).forEach((g) => {
        builder.ensureSpace(44);
        const { ctx } = builder.current;
        const pct = g.targetAmount > 0 ? Math.min(100, Math.round((g.currentAmount / g.targetAmount) * 100)) : 0;
        drawRoundedRect(ctx, MARGIN_X, builder.y, CONTENT_W, 38, 8);
        ctx.fillStyle = '#F8FAFC';
        ctx.fill();
        ctx.strokeStyle = '#E2E8F0';
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.fillStyle = '#0F172A';
        ctx.font = `700 15px ${FONT_SANS}`;
        builder.drawAlignedText(g.title, MARGIN_X + 16, builder.y + 19, CONTENT_W * 0.48, 'start');

        ctx.fillStyle = '#047857';
        ctx.font = `700 14px ${FONT_MONO}`;
        builder.drawAlignedText(
          `${formatMAD(g.currentAmount, lang)} / ${formatMAD(g.targetAmount, lang)} (${pct}%)`,
          MARGIN_X + 16,
          builder.y + 19,
          CONTENT_W - 32,
          'end'
        );
        builder.y += 44;
      });
    }

    if (postponedItems.length > 0) {
      builder.ensureSpace(34);
      const { ctx } = builder.current;
      ctx.fillStyle = '#B45309';
      ctx.font = `700 15px ${FONT_SANS}`;
      builder.drawAlignedText(
        isAr
          ? `الالتزامات المؤجلة (${postponedItems.length}):`
          : `Engagements différés (${postponedItems.length}) :`,
        MARGIN_X,
        builder.y + 12,
        CONTENT_W,
        'start'
      );
      builder.y += 28;

      postponedItems.slice(0, 6).forEach((p) => {
        builder.ensureSpace(34);
        const { ctx: c } = builder.current;
        drawRoundedRect(c, MARGIN_X, builder.y, CONTENT_W, 30, 6);
        c.fillStyle = '#FFFBEB';
        c.fill();
        c.strokeStyle = '#FDE68A';
        c.lineWidth = 1;
        c.stroke();

        c.fillStyle = '#78350F';
        c.font = `700 14px ${FONT_SANS}`;
        builder.drawAlignedText(
          `${p.title} (${p.targetMonth})`,
          MARGIN_X + 14,
          builder.y + 15,
          CONTENT_W * 0.65,
          'start'
        );
        c.font = `700 14px ${FONT_MONO}`;
        builder.drawAlignedText(formatMAD(p.amount, lang), MARGIN_X + 14, builder.y + 15, CONTENT_W - 28, 'end');
        builder.y += 36;
      });
    }
    builder.y += 16;
  }

  // =========================================================================
  // SECTION 7: FORECASTS & MULTI-MONTH COMPARISON (if all_months_summary)
  // =========================================================================
  if (sections.forecasts) {
    const totalCycleDays = Math.max(1, countdown.totalDaysInMonth);
    const elapsedDays = Math.max(1, totalCycleDays - daysRemaining);
    const dailyPace = totalSpent / elapsedDays;
    const projectedEndSpent = dailyPace * totalCycleDays;
    const projectedEndBalance = salary - projectedEndSpent;

    builder.drawSectionTitle(
      isAr ? '7. توقعات نهاية الشهر ومقارنة الأشهر' : '7. Prévisions Fin de Mois & Comparatif'
    );

    builder.ensureSpace(98);
    const { ctx } = builder.current;
    drawRoundedRect(ctx, MARGIN_X, builder.y, CONTENT_W, 84, 12);
    ctx.fillStyle = projectedEndBalance < 0 ? '#FFF1F2' : '#F0FDF4';
    ctx.fill();
    ctx.strokeStyle = projectedEndBalance < 0 ? '#FECDD3' : '#BBF7D0';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#0F172A';
    ctx.font = `800 17px ${FONT_SANS}`;
    builder.drawAlignedText(
      isAr
        ? `وتيرة الصرف الحالية: ${formatMAD(dailyPace, lang)} / يوم  ·  الصرف المتوقع نهاية الشهر: ${formatMAD(projectedEndSpent, lang)}`
        : `Rythme actuel : ${formatMAD(dailyPace, lang)} / jour  ·  Projection fin de mois : ${formatMAD(projectedEndSpent, lang)}`,
      MARGIN_X + 20,
      builder.y + 28,
      CONTENT_W - 40,
      'start'
    );

    ctx.fillStyle = projectedEndBalance < 0 ? '#BE123C' : '#047857';
    ctx.font = `800 18px ${FONT_SANS}`;
    builder.drawAlignedText(
      isAr
        ? `الرصيد المتوقع عند نهاية الدورة: ${formatMAD(projectedEndBalance, lang)}`
        : `Solde projeté en fin de cycle : ${formatMAD(projectedEndBalance, lang)}`,
      MARGIN_X + 20,
      builder.y + 60,
      CONTENT_W - 40,
      'start'
    );
    builder.y += 104;

    if (scope === 'all_months_summary') {
      const monthEntries = Object.values(allMonths || {})
        .sort((a, b) => (a.year !== b.year ? b.year - a.year : b.month - a.month))
        .slice(0, 6);

      if (monthEntries.length > 1) {
        monthEntries.forEach((m) => {
          builder.ensureSpace(34);
          const { ctx: c } = builder.current;
          const mSpent = calculateTotalSpent(m.expenses || []);
          const mRes = getBudgetTotalResources(m);
          const mBal = getBudgetRemainingBalance(m);
          drawRoundedRect(c, MARGIN_X, builder.y, CONTENT_W, 30, 6);
          c.fillStyle = '#F8FAFC';
          c.fill();
          c.strokeStyle = '#E2E8F0';
          c.lineWidth = 1;
          c.stroke();

          c.fillStyle = '#0F172A';
          c.font = `700 14px ${FONT_SANS}`;
          builder.drawAlignedText(
            getMonthLabel(m.year, m.month, lang),
            MARGIN_X + 14,
            builder.y + 15,
            260,
            'start'
          );

          c.fillStyle = '#475569';
          c.font = `600 14px ${FONT_MONO}`;
          builder.drawAlignedText(
            isAr
              ? `الدخل: ${formatMAD(mRes, lang)} · الصرف: ${formatMAD(mSpent, lang)} · الصافي: ${formatMAD(mBal, lang)}`
              : `Revenu: ${formatMAD(mRes, lang)} · Dépensé: ${formatMAD(mSpent, lang)} · Net: ${formatMAD(mBal, lang)}`,
            MARGIN_X + 14,
            builder.y + 15,
            CONTENT_W - 28,
            'end'
          );
          builder.y += 36;
        });
        builder.y += 12;
      }
    }
  }

  // =========================================================================
  // SECTION 8: CHRONOLOGICAL FINANCIAL JOURNAL LEDGER (Paginated)
  // =========================================================================
  if (sections.fullTransactionsLog && scopedExpenses.length > 0) {
    const sorted = [...scopedExpenses].sort((a, b) => {
      const cmp = (b.date || '').localeCompare(a.date || '');
      if (cmp !== 0) return cmp;
      return (b.createdAt || 0) - (a.createdAt || 0);
    });

    builder.drawSectionTitle(
      isAr ? '8. السجل التفصيلي للعمليات المالية' : '8. Journal Chronologique des Opérations',
      isAr
        ? `${sorted.length} عملية · إجمالي ${formatMAD(scopedSpent, lang)}`
        : `${sorted.length} op. · Total ${formatMAD(scopedSpent, lang)}`
    );

    const txCols = [135, 330, 215, 140, 142, 150]; // sum = 1112
    const txHeaders = isAr
      ? ['التاريخ', 'البيان / الوصف', 'الظرف / الطبيعة', 'الحساب', 'الوقت', 'المبلغ']
      : ['Date', 'Libellé', 'Enveloppe / Nature', 'Compte', 'Heure', 'Montant'];

    const drawTxHeader = () => {
      builder.ensureSpace(44);
      const { ctx } = builder.current;
      drawRoundedRect(ctx, MARGIN_X, builder.y, CONTENT_W, 36, 8);
      ctx.fillStyle = '#0F172A';
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `700 14px ${FONT_SANS}`;
      let cursor = isAr ? MARGIN_X + CONTENT_W : MARGIN_X;
      txHeaders.forEach((h, i) => {
        const w = txCols[i];
        const colX = isAr ? cursor - w : cursor;
        builder.drawAlignedText(h, colX + 8, builder.y + 18, w - 16, i === 5 ? 'end' : 'start');
        cursor = isAr ? cursor - w : cursor + w;
      });
      builder.y += 40;
    };

    drawTxHeader();

    const itemById = new Map(currentBudget.items.map((it) => [it.id, it]));
    const maxRows = 160; // Generous cap (~5-6 ledger pages max) to keep PDF fast & responsive

    sorted.slice(0, maxRows).forEach((exp, idx) => {
      if (builder.y + 34 > MAX_BODY_Y) {
        builder.addPage(false);
        drawTxHeader();
      }
      const { ctx } = builder.current;
      const linkedItem = exp.itemId ? itemById.get(exp.itemId) : undefined;
      const nat = resolveExpenseNature(exp, currentBudget.items);
      const natMeta = getExpenseNatureMeta(nat, categoriesMeta, lang, exp.customNatureLabel);
      const envOrNat = linkedItem ? linkedItem.name : natMeta.label;
      const accLabel = getPaymentSourceLabel(exp.paymentSource || 'especes', lang);
      const timeStr = exp.createdAt
        ? formatDateLatin(new Date(exp.createdAt), lang, { hour: '2-digit', minute: '2-digit' })
        : '—';

      ctx.fillStyle = idx % 2 === 0 ? '#FFFFFF' : '#F8FAFC';
      ctx.fillRect(MARGIN_X, builder.y, CONTENT_W, 32);
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(MARGIN_X, builder.y + 32);
      ctx.lineTo(MARGIN_X + CONTENT_W, builder.y + 32);
      ctx.stroke();

      const vals = [
        exp.date || todayStr,
        exp.description || envOrNat,
        envOrNat,
        accLabel,
        timeStr,
        formatMAD(exp.amount || 0, lang),
      ];

      let cursor = isAr ? MARGIN_X + CONTENT_W : MARGIN_X;
      vals.forEach((v, ci) => {
        const w = txCols[ci];
        const colX = isAr ? cursor - w : cursor;
        if (ci === 5) {
          ctx.fillStyle = (exp.amount || 0) < 0 ? '#047857' : '#B45309';
          ctx.font = `700 14px ${FONT_MONO}`;
        } else if (ci === 0 || ci === 4) {
          ctx.fillStyle = '#475569';
          ctx.font = `600 13px ${FONT_MONO}`;
        } else {
          ctx.fillStyle = ci === 1 ? '#0F172A' : '#334155';
          ctx.font = ci === 1 ? `700 14px ${FONT_SANS}` : `500 13px ${FONT_SANS}`;
        }
        builder.drawAlignedText(v, colX + 8, builder.y + 16, w - 16, ci === 5 ? 'end' : 'start');
        cursor = isAr ? cursor - w : cursor + w;
      });
      builder.y += 32;
    });

    if (sorted.length > maxRows) {
      builder.ensureSpace(34);
      const { ctx } = builder.current;
      ctx.fillStyle = '#64748B';
      ctx.font = `600 14px ${FONT_SANS}`;
      builder.drawAlignedText(
        isAr
          ? `+ ${sorted.length - maxRows} عمليات أقدم محفوظة في أرشيف التطبيق.`
          : `+ ${sorted.length - maxRows} opérations plus anciennes archivées dans l’application.`,
        MARGIN_X,
        builder.y + 18,
        CONTENT_W,
        'center'
      );
    }
  }

  // Paint page numbers & footers
  builder.finalizeFooters();

  // Dynamically load jsPDF to keep initial app bundle lightweight
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  builder.pages.forEach((page, i) => {
    if (i > 0) doc.addPage();
    const imgData = page.canvas.toDataURL('image/jpeg', 0.91);
    doc.addImage(imgData, 'JPEG', 0, 0, 210, 297, undefined, 'FAST');
  });

  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const scopeSlug =
    scope === 'last_7_days' ? 'weekly' : scope === 'all_months_summary' ? 'global' : 'monthly';
  const fileName = `mizaniyati-report-${scopeSlug}-${todayStr}-${hh}${mm}.pdf`;

  doc.save(fileName);

  return {
    fileName,
    pageCount: builder.pages.length,
    totalSpent,
    netBalance,
  };
}

/**
 * Single source of truth for evaluating whether a scheduled automatic PDF report is due.
 */
export function isAutoPdfReportDue(
  settings: AutoPdfReportSettings,
  now: Date = new Date()
): boolean {
  if (!settings.enabled) return false;

  const todayStr = formatToDateStr(now);
  const currentMin = now.getHours() * 60 + now.getMinutes();
  const scheduledMin = parseTimeToMinutes(settings.scheduledTime || '21:00', 21 * 60);

  const lastExportDate = settings.lastExportAt ? new Date(settings.lastExportAt) : null;
  const lastExportDateStr = lastExportDate ? formatToDateStr(lastExportDate) : null;

  // Never trigger more than once on the same calendar day
  if (lastExportDateStr === todayStr) return false;

  const anchorMs = lastExportDate
    ? lastExportDate.getTime()
    : settings.activatedAt
    ? new Date(settings.activatedAt).getTime()
    : now.getTime();
  const elapsedDays = (now.getTime() - anchorMs) / (24 * 60 * 60 * 1000);

  if (settings.frequency === 'weekly') {
    const targetDow = Math.max(0, Math.min(6, Math.floor(settings.dayOfWeek ?? 0)));
    if (now.getDay() === targetDow && currentMin >= scheduledMin) return true;
    // Catch-up if >= 7 days elapsed since last export and scheduled time reached
    if (lastExportDate && elapsedDays >= 7 && currentMin >= scheduledMin) return true;
    return false;
  }

  if (settings.frequency === 'biweekly') {
    return elapsedDays >= 14 && currentMin >= scheduledMin;
  }

  if (settings.frequency === 'monthly') {
    const targetDom = Math.max(1, Math.min(28, Math.floor(settings.dayOfMonth ?? 1)));
    const currentMonthKey = `${now.getFullYear()}-${now.getMonth() + 1}`;
    const lastMonthKey = lastExportDate
      ? `${lastExportDate.getFullYear()}-${lastExportDate.getMonth() + 1}`
      : null;

    if (lastMonthKey !== currentMonthKey && now.getDate() >= targetDom && currentMin >= scheduledMin) {
      return true;
    }
    return false;
  }

  // 'periodic' — every N days
  const intervalDays = Math.max(1, Math.min(365, Math.floor(settings.customIntervalDays || 10)));
  return elapsedDays >= intervalDays && currentMin >= scheduledMin;
}

/**
 * Human-readable cadence summary for SettingsModal & MonthlyPdfModal.
 */
export function getAutoPdfCadenceLabel(settings: AutoPdfReportSettings, lang: Language): string {
  const daysAr = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  const daysFr = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
  const dow = Math.max(0, Math.min(6, Math.floor(settings.dayOfWeek ?? 0)));
  const dom = Math.max(1, Math.min(28, Math.floor(settings.dayOfMonth ?? 1)));
  const interval = Math.max(1, Math.min(365, Math.floor(settings.customIntervalDays || 10)));
  const time = settings.scheduledTime || '21:00';

  if (settings.frequency === 'weekly') {
    return lang === 'ar'
      ? `أسبوعياً كل يوم ${daysAr[dow]} الساعة ${time}`
      : `Hebdomadaire · chaque ${daysFr[dow]} à ${time}`;
  }
  if (settings.frequency === 'biweekly') {
    return lang === 'ar'
      ? `كل أسبوعين (14 يوماً) الساعة ${time}`
      : `Bimensuel (tous les 14 jours) à ${time}`;
  }
  if (settings.frequency === 'monthly') {
    return lang === 'ar'
      ? `شهرياً يوم ${dom} من كل شهر الساعة ${time}`
      : `Mensuel · le ${dom} de chaque mois à ${time}`;
  }
  return lang === 'ar'
    ? `دورياً كل ${interval} أيام الساعة ${time}`
    : `Périodique · tous les ${interval} jours à ${time}`;
}
