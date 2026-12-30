import { MonthBudget } from '../types/budget';
import { Language } from '../i18n/translations';
import {
  calculateTotalSpent,
  formatMAD,
  getFinancialCountdown,
  getBudgetTotalResources,
  getBudgetRemainingBalance,
} from './budgetUtils';

export type FinancialHealthTier =
  | 'prosperous'
  | 'balanced'
  | 'moderate'
  | 'caution'
  | 'critical';

export type FinancialFaceMood =
  | 'ecstatic'
  | 'happy'
  | 'thoughtful'
  | 'worried'
  | 'stressed';

export interface FinancialThemeState {
  tier: FinancialHealthTier;
  faceMood: FinancialFaceMood;
  healthScore: number; // Continuous 0..100 score
  remainingPct: number; // Raw percentage (can be negative on deficit)
  clampedRemainingPct: number; // 0..100 for gauge rings
  remainingAmount: number;
  daysRemainingInMonth: number;
  labelAr: string;
  labelFr: string;
  shortLabelAr: string;
  shortLabelFr: string;
  expressiveTitleAr: string;
  expressiveTitleFr: string;
  expressiveMessageAr: string;
  expressiveMessageFr: string;
  motionDurationMs: number;
  motionAmpPx: number;
  motionTiltDeg: number;
  // Continuous WCAG-safe brand & accent colors
  primaryHex: string;
  primaryHoverHex: string;
  accentHex: string;
  accentSoftHex: string;
  gradientFrom: string;
  gradientVia: string;
  gradientTo: string;
  // Light & Dark surface tints
  canvasBgLight: string;
  canvasBgDark: string;
  headerBgLight: string;
  headerBgDark: string;
  borderLight: string;
  borderDark: string;
  softSurfaceLight: string;
  softSurfaceDark: string;
  ringLight: string;
  ringDark: string;
  textAccentLight: string;
  textAccentDark: string;
  // Icon-specific rich palette
  iconVaultFrom: string;
  iconVaultMid: string;
  iconVaultTo: string;
  iconCardFrom: string;
  iconCardTo: string;
  iconSealFrom: string;
  iconSealTo: string;
  iconRingStroke: string;
}

interface HslColor {
  h: number;
  s: number;
  l: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpHue(h1: number, h2: number, t: number): number {
  const diff = ((h2 - h1 + 540) % 360) - 180;
  return (h1 + diff * t + 360) % 360;
}

function hslToRgb(h: number, s: number, l: number): { r: number; g: number; b: number } {
  const sNorm = clamp(s, 0, 100) / 100;
  const lNorm = clamp(l, 0, 100) / 100;
  const c = (1 - Math.abs(2 * lNorm - 1)) * sNorm;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = lNorm - c / 2;

  let r = 0;
  let g = 0;
  let b = 0;

  if (h < 60) {
    r = c;
    g = x;
  } else if (h < 120) {
    r = x;
    g = c;
  } else if (h < 180) {
    g = c;
    b = x;
  } else if (h < 240) {
    g = x;
    b = c;
  } else if (h < 300) {
    r = x;
    b = c;
  } else {
    r = c;
    b = x;
  }

  return {
    r: clamp((r + m) * 255, 0, 255),
    g: clamp((g + m) * 255, 0, 255),
    b: clamp((b + m) * 255, 0, 255),
  };
}

function rgbToHsl(r255: number, g255: number, b255: number): HslColor {
  const r = clamp(r255, 0, 255) / 255;
  const g = clamp(g255, 0, 255) / 255;
  const b = clamp(b255, 0, 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  const l = (max + min) / 2;
  let s = 0;
  let h = 215;

  if (d > 0.0001) {
    s = d / (1 - Math.abs(2 * l - 1));
    if (max === r) {
      h = 60 * (((g - b) / d) % 6);
    } else if (max === g) {
      h = 60 * ((b - r) / d + 2);
    } else {
      h = 60 * ((r - g) / d + 4);
    }
    if (h < 0) h += 360;
  }

  const sPct = s * 100;
  return {
    h: sPct < 14 ? 215 : h,
    s: sPct,
    l: l * 100,
  };
}

function hslToHex(h: number, s: number, l: number): string {
  const { r, g, b } = hslToRgb(h, s, l);
  const toHex = (val: number) =>
    Math.round(clamp(val, 0, 255))
      .toString(16)
      .padStart(2, '0');

  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function hslToRgba(h: number, s: number, l: number, alpha: number): string {
  const { r, g, b } = hslToRgb(h, s, l);
  return `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${alpha})`;
}

// 5 continuous HSL anchors across the 0..100 health spectrum:
//   0   -> Crimson Alert (#BE123C)
//   20  -> Burnished Amber Caution (#B45309)
//   42  -> Royal Sapphire Watchful (#1D4ED8)
//   66  -> Moroccan Teal Balanced (#0F766E)
//   100 -> Deep Emerald Prosperous (#047857)
const SPECTRUM_STOPS: Array<{ score: number; hsl: HslColor }> = [
  { score: 0, hsl: { h: 347, s: 82, l: 40 } },
  { score: 20, hsl: { h: 32, s: 86, l: 37 } },
  { score: 42, hsl: { h: 217, s: 76, l: 42 } },
  { score: 66, hsl: { h: 175, s: 78, l: 27 } },
  { score: 100, hsl: { h: 158, s: 82, l: 29 } },
];

function sampleSpectrumHsl(score: number): HslColor {
  const s = clamp(score, 0, 100);
  for (let i = 0; i < SPECTRUM_STOPS.length - 1; i++) {
    const a = SPECTRUM_STOPS[i];
    const b = SPECTRUM_STOPS[i + 1];
    if (s >= a.score && s <= b.score) {
      const t = (s - a.score) / Math.max(1, b.score - a.score);
      if (a.score === 20 && b.score === 42) {
        const rgbA = hslToRgb(a.hsl.h, a.hsl.s, a.hsl.l);
        const rgbB = hslToRgb(b.hsl.h, b.hsl.s, b.hsl.l);
        const mixed = rgbToHsl(
          lerp(rgbA.r, rgbB.r, t),
          lerp(rgbA.g, rgbB.g, t),
          lerp(rgbA.b, rgbB.b, t)
        );
        return {
          h: mixed.h,
          s: clamp(mixed.s, 22, 86),
          l: clamp(mixed.l, 33, 44),
        };
      }
      return {
        h: lerpHue(a.hsl.h, b.hsl.h, t),
        s: lerp(a.hsl.s, b.hsl.s, t),
        l: lerp(a.hsl.l, b.hsl.l, t),
      };
    }
  }
  return SPECTRUM_STOPS[SPECTRUM_STOPS.length - 1].hsl;
}

export function computeFinancialTheme(
  budget: MonthBudget,
  lang: Language = 'ar'
): FinancialThemeState {
  const salary = getBudgetTotalResources(budget);
  const totalSpent = calculateTotalSpent(budget?.expenses || []);
  const remainingAmount = getBudgetRemainingBalance(budget);
  const remainingPct =
    salary > 0
      ? (remainingAmount / salary) * 100
      : totalSpent > 0
      ? 0
      : 100;
  const clampedRemainingPct = clamp(remainingPct, 0, 100);

  // Also factor spending pace vs remaining cycle days so the theme reacts intelligently
  const countdown = getFinancialCountdown(budget, lang);
  const totalCycleDays = Math.max(1, countdown.totalDaysInMonth || 30);
  const daysRemainingInMonth = Math.max(0, countdown.daysRemainingInMonth || 0);
  const expectedRemainingPct = clamp(
    (daysRemainingInMonth / totalCycleDays) * 100,
    5,
    95
  );
  const paceBonus = clamp((clampedRemainingPct - expectedRemainingPct) * 0.22, -12, 12);

  let healthScore: number;
  if (remainingAmount <= 0 && salary > 0) {
    healthScore = 0;
  } else {
    healthScore = Math.round(clamp(clampedRemainingPct + paceBonus, 0, 100));
  }

  let tier: FinancialHealthTier;
  if (remainingAmount <= 0 || remainingPct < 8 || healthScore < 12) {
    tier = 'critical';
  } else if (remainingPct < 20 || healthScore < 28) {
    tier = 'caution';
  } else if (remainingPct < 36 || healthScore < 50) {
    tier = 'moderate';
  } else if (remainingPct < 56 || healthScore < 72) {
    tier = 'balanced';
  } else {
    tier = 'prosperous';
  }

  const faceMoodByTier: Record<FinancialHealthTier, FinancialFaceMood> = {
    prosperous: 'ecstatic',
    balanced: 'happy',
    moderate: 'thoughtful',
    caution: 'worried',
    critical: 'stressed',
  };
  const faceMood = faceMoodByTier[tier];

  // Variable expressive motion parameters driven by current health
  const motionByTier: Record<
    FinancialHealthTier,
    { motionDurationMs: number; motionAmpPx: number; motionTiltDeg: number }
  > = {
    prosperous: { motionDurationMs: 2600, motionAmpPx: 3.5, motionTiltDeg: 3.2 },
    balanced: { motionDurationMs: 3600, motionAmpPx: 2.2, motionTiltDeg: 1.6 },
    moderate: { motionDurationMs: 3200, motionAmpPx: 1.8, motionTiltDeg: 3.8 },
    caution: { motionDurationMs: 2200, motionAmpPx: 2.4, motionTiltDeg: 4.5 },
    critical: { motionDurationMs: 1450, motionAmpPx: 2.8, motionTiltDeg: 5.5 },
  };

  const base = sampleSpectrumHsl(healthScore);
  const surfaceSat = clamp(base.s * 0.44, 14, 36);
  const primaryHex = hslToHex(base.h, base.s, clamp(base.l, 27, 42));
  const primaryHoverHex = hslToHex(base.h, base.s, clamp(base.l - 5, 22, 36));
  const accentHex = hslToHex((base.h + 8) % 360, clamp(base.s + 4, 34, 92), 48);
  const accentSoftHex = hslToHex((base.h + 6) % 360, clamp(base.s, 30, 88), 72);

  const gradientFrom = hslToHex((base.h + 352) % 360, clamp(base.s, 32, 88), clamp(base.l - 4, 22, 36));
  const gradientVia = primaryHex;
  const gradientTo = hslToHex((base.h + 12) % 360, clamp(base.s, 34, 90), clamp(base.l + 6, 32, 46));

  const canvasBgLight = hslToHex(base.h, surfaceSat, 96.5);
  const canvasBgDark = hslToHex(base.h, surfaceSat, 6.8);
  const headerBgLight = hslToRgba(base.h, clamp(surfaceSat + 4, 16, 40), 99, 0.94);
  const headerBgDark = hslToRgba(base.h, surfaceSat, 9, 0.94);
  const borderLight = hslToHex(base.h, clamp(surfaceSat, 14, 34), 86);
  const borderDark = hslToHex(base.h, clamp(surfaceSat, 16, 34), 18);
  const softSurfaceLight = hslToHex(base.h, clamp(surfaceSat + 10, 18, 48), 93.5);
  const softSurfaceDark = hslToHex(base.h, clamp(surfaceSat + 6, 18, 42), 13.5);
  const ringLight = hslToRgba(base.h, clamp(base.s, 36, 70), 42, 0.14);
  const ringDark = hslToRgba(base.h, clamp(base.s, 38, 72), 58, 0.16);
  const textAccentLight = hslToHex(base.h, clamp(base.s, 36, 86), 28);
  const textAccentDark = hslToHex((base.h + 6) % 360, clamp(base.s, 38, 92), 68);

  const iconVaultFrom = hslToHex((base.h + 350) % 360, clamp(base.s * 0.7, 24, 56), 13);
  const iconVaultMid = hslToHex(base.h, clamp(base.s * 0.78, 28, 62), 18);
  const iconVaultTo = hslToHex((base.h + 10) % 360, clamp(base.s * 0.72, 26, 58), 14);
  const iconCardFrom = hslToHex((base.h + 10) % 360, clamp(base.s, 40, 90), 56);
  const iconCardTo = primaryHex;
  const iconSealFrom =
    tier === 'critical'
      ? '#FB7185'
      : tier === 'caution'
      ? '#FBBF24'
      : tier === 'moderate'
      ? '#60A5FA'
      : tier === 'balanced'
      ? '#2DD4BF'
      : '#34D399';
  const iconSealTo =
    tier === 'critical'
      ? '#BE123C'
      : tier === 'caution'
      ? '#D97706'
      : tier === 'moderate'
      ? '#2563EB'
      : tier === 'balanced'
      ? '#0F766E'
      : '#059669';
  const iconRingStroke = iconSealFrom;

  const pctRounded = Math.round(clampedRemainingPct);
  const remAr = formatMAD(remainingAmount, 'ar');
  const remFr = formatMAD(remainingAmount, 'fr');
  const daysSuffixAr =
    daysRemainingInMonth > 0 ? `لباقي ${daysRemainingInMonth} يوم` : 'لنهاية الدورة';
  const daysSuffixFr =
    daysRemainingInMonth > 0 ? `pour ${daysRemainingInMonth} j` : 'fin de cycle';

  const copyByTier: Record<
    FinancialHealthTier,
    {
      labelAr: string;
      labelFr: string;
      shortLabelAr: string;
      shortLabelFr: string;
      expressiveTitleAr: string;
      expressiveTitleFr: string;
      expressiveMessageAr: string;
      expressiveMessageFr: string;
    }
  > = {
    prosperous: {
      labelAr: 'وضع مالي ممتاز وفائض آمن',
      labelFr: 'Situation optimale · Surplus solide',
      shortLabelAr: 'ممتاز',
      shortLabelFr: 'Optimal',
      expressiveTitleAr: 'ظرف مبتهج · فائض مالي مريح',
      expressiveTitleFr: 'Enveloppe radieuse · Surplus solide',
      expressiveMessageAr: `رصيدك قوي جداً (${remAr} · ${pctRounded}%)! استمر على هذا الإيقاع الذهبي وادخر الفائض بأمان.`,
      expressiveMessageFr: `Solde très confortable (${remFr} · ${pctRounded}%) ! Rythme idéal pour sécuriser votre épargne.`,
    },
    balanced: {
      labelAr: 'وضع مالي متوازن ومسار سليم',
      labelFr: 'Situation équilibrée · Rythme sûr',
      shortLabelAr: 'متوازن',
      shortLabelFr: 'Équilibré',
      expressiveTitleAr: 'ظرف متوازن · ابتسامة مطمئنة',
      expressiveTitleFr: 'Enveloppe sereine · Équilibre sain',
      expressiveMessageAr: `كل شيء متوازن! متاح ${remAr} (${pctRounded}%) ${daysSuffixAr} — حافظ على وتيرة الصرف المعتدلة.`,
      expressiveMessageFr: `Tout est sous contrôle : ${remFr} (${pctRounded}%) disponibles ${daysSuffixFr}.`,
    },
    moderate: {
      labelAr: 'وضع متوسط · يُنصح بالمتابعة',
      labelFr: 'Situation modérée · À surveiller',
      shortLabelAr: 'متوسط',
      shortLabelFr: 'Modéré',
      expressiveTitleAr: 'ظرف متأمّل · انتباه للوتيرة',
      expressiveTitleFr: 'Enveloppe attentive · Rythme à suivre',
      expressiveMessageAr: `المتبقي ${remAr} (${pctRounded}%) ${daysSuffixAr} — راقب الكماليات لتفادي أي ضغط قادم.`,
      expressiveMessageFr: `Il reste ${remFr} (${pctRounded}%) ${daysSuffixFr} — surveillez les extras.`,
    },
    caution: {
      labelAr: 'تنبيه يقظة · اقتراب من سقف الميزانية',
      labelFr: 'Vigilance · Proche du plafond',
      shortLabelAr: 'يقظة',
      shortLabelFr: 'Vigilance',
      expressiveTitleAr: 'ظرف قلق وحذر · اقتراب من السقف',
      expressiveTitleFr: 'Enveloppe vigilante · Plafond proche',
      expressiveMessageAr: `تنبيه: تبقى ${remAr} فقط (${pctRounded}%) ${daysSuffixAr}! ركّز على الضروريات وأجّل المشتريات الثانوية.`,
      expressiveMessageFr: `Vigilance : plus que ${remFr} (${pctRounded}%) ${daysSuffixFr}. Priorité stricte aux essentiels.`,
    },
    critical: {
      labelAr: 'ضغط مالي حرج · حماية فورية للرصيد',
      labelFr: 'Tension critique · Protection requise',
      shortLabelAr: 'حرج',
      shortLabelFr: 'Critique',
      expressiveTitleAr: 'ظرف في حالة حماية · إنذار عاجل',
      expressiveTitleFr: 'Enveloppe en alerte · Protection solde',
      expressiveMessageAr:
        remainingAmount <= 0
          ? `تم تجاوز السقف (${remAr})! جمّد الكماليات فوراً وفعّل خطة الحماية المالية.`
          : `السيولة حرجة (${remAr} · ${pctRounded}%)! أوقف أي مصروف غير ضروري لحماية الشهر.`,
      expressiveMessageFr:
        remainingAmount <= 0
          ? `Plafond dépassé (${remFr}) ! Gel immédiat des extras et plan d'urgence.`
          : `Liquidité critique (${remFr} · ${pctRounded}%) ! Bloquez toute dépense non essentielle.`,
    },
  };

  return {
    tier,
    faceMood,
    healthScore,
    remainingPct,
    clampedRemainingPct,
    remainingAmount,
    daysRemainingInMonth,
    ...copyByTier[tier],
    ...motionByTier[tier],
    primaryHex,
    primaryHoverHex,
    accentHex,
    accentSoftHex,
    gradientFrom,
    gradientVia,
    gradientTo,
    canvasBgLight,
    canvasBgDark,
    headerBgLight,
    headerBgDark,
    borderLight,
    borderDark,
    softSurfaceLight,
    softSurfaceDark,
    ringLight,
    ringDark,
    textAccentLight,
    textAccentDark,
    iconVaultFrom,
    iconVaultMid,
    iconVaultTo,
    iconCardFrom,
    iconCardTo,
    iconSealFrom,
    iconSealTo,
    iconRingStroke,
  };
}

/**
 * Reconstructs a visual FinancialThemeState preset from compact URL query parameters
 * so server-side PWA icon/manifest endpoints generate the exact same live artwork as the client.
 */
export function buildFinancialThemePreset(
  tierRaw?: string,
  scoreRaw?: number,
  pctRaw?: number,
  lang: Language = 'ar'
): FinancialThemeState {
  const validTiers: FinancialHealthTier[] = [
    'prosperous',
    'balanced',
    'moderate',
    'caution',
    'critical',
  ];
  const tier: FinancialHealthTier = validTiers.includes(tierRaw as FinancialHealthTier)
    ? (tierRaw as FinancialHealthTier)
    : 'balanced';

  const defaultScoreByTier: Record<FinancialHealthTier, number> = {
    prosperous: 86,
    balanced: 62,
    moderate: 40,
    caution: 20,
    critical: 6,
  };
  const healthScore =
    typeof scoreRaw === 'number' && Number.isFinite(scoreRaw)
      ? Math.round(clamp(scoreRaw, 0, 100))
      : defaultScoreByTier[tier];
  const clampedRemainingPct =
    typeof pctRaw === 'number' && Number.isFinite(pctRaw)
      ? Math.round(clamp(pctRaw, 0, 100))
      : healthScore;

  const fakeBudget: MonthBudget = {
    id: 'preset',
    year: 2026,
    month: 1,
    salary: 10000,
    items: [],
    expenses:
      clampedRemainingPct >= 100
        ? []
        : [
            {
              id: 'p1',
              date: '2026-01-15',
              amount: Math.max(0, 10000 - clampedRemainingPct * 100),
              description: 'preset',
              paymentSource: 'especes',
              itemId: '',
              createdAt: 1768435200000,
            },
          ],
  };

  const baseTheme = computeFinancialTheme(fakeBudget, lang);
  const faceMoodByTier: Record<FinancialHealthTier, FinancialFaceMood> = {
    prosperous: 'ecstatic',
    balanced: 'happy',
    moderate: 'thoughtful',
    caution: 'worried',
    critical: 'stressed',
  };
  const base = sampleSpectrumHsl(healthScore);
  const surfaceSat = clamp(base.s * 0.44, 14, 36);
  const primaryHex = hslToHex(base.h, base.s, clamp(base.l, 27, 42));
  const iconVaultFrom = hslToHex((base.h + 350) % 360, clamp(base.s * 0.7, 24, 56), 13);
  const iconVaultMid = hslToHex(base.h, clamp(base.s * 0.78, 28, 62), 18);
  const iconVaultTo = hslToHex((base.h + 10) % 360, clamp(base.s * 0.72, 26, 58), 14);
  const iconCardFrom = hslToHex((base.h + 10) % 360, clamp(base.s, 40, 90), 56);
  const iconCardTo = primaryHex;
  const iconSealFrom =
    tier === 'critical'
      ? '#FB7185'
      : tier === 'caution'
      ? '#FBBF24'
      : tier === 'moderate'
      ? '#60A5FA'
      : tier === 'balanced'
      ? '#2DD4BF'
      : '#34D399';
  const iconSealTo =
    tier === 'critical'
      ? '#BE123C'
      : tier === 'caution'
      ? '#D97706'
      : tier === 'moderate'
      ? '#2563EB'
      : tier === 'balanced'
      ? '#0F766E'
      : '#059669';

  return {
    ...baseTheme,
    tier,
    faceMood: faceMoodByTier[tier],
    healthScore,
    clampedRemainingPct,
    primaryHex,
    canvasBgLight: hslToHex(base.h, surfaceSat, 96.5),
    canvasBgDark: hslToHex(base.h, surfaceSat, 6.8),
    iconVaultFrom,
    iconVaultMid,
    iconVaultTo,
    iconCardFrom,
    iconCardTo,
    iconSealFrom,
    iconSealTo,
    iconRingStroke: iconSealFrom,
  };
}

/**
 * Generates a crisp standalone SVG string of an expressive, animated budget-envelope character icon
 * whose colors, peeking balance bars/coin, live health ring gauge, facial expression, and SMIL
 * animations reflect both the app's envelope-budgeting principle and the current financial status.
 */
export function buildDynamicAppIconSvg(
  theme: FinancialThemeState,
  options?: { animated?: boolean; maskable?: boolean }
): string {
  const animated = options?.animated ?? true;
  const maskable = options?.maskable ?? false;
  const pct = clamp(theme.clampedRemainingPct, 4, 100);
  const ringCircumference = 2 * Math.PI * 214;
  const dashOffset = Number((ringCircumference * (1 - pct / 100)).toFixed(1));

  // Financial card + 3 bars + coin height reflect current balance strength
  const barScale = clamp(theme.healthScore / 100, 0.16, 1);
  const cardTopY = Math.round(lerp(154, 98, barScale));
  const barBaseY = cardTopY + 106;
  const bar1H = Math.round(18 + 30 * barScale);
  const bar2H = Math.round(24 + 46 * barScale);
  const bar3H = Math.round(16 + 64 * barScale);

  const envTopColor =
    theme.tier === 'critical'
      ? '#FFF1F2'
      : theme.tier === 'caution'
      ? '#FFFBEB'
      : theme.tier === 'moderate'
      ? '#F0F9FF'
      : '#FFFFFF';
  const envBottomColor =
    theme.tier === 'critical'
      ? '#FECDD3'
      : theme.tier === 'caution'
      ? '#FDE68A'
      : theme.tier === 'moderate'
      ? '#DBEAFE'
      : '#E2E8F0';

  let eyebrowsSvg = '';
  let eyesSvg = '';
  let mouthSvg = '';
  let cardSealSvg = '';
  let accentsSvg = '';
  let characterMotionSvg = '';

  if (theme.tier === 'prosperous') {
    eyebrowsSvg = `
      <path d="M180 262 Q204 242 226 258" fill="none" stroke="#0F172A" stroke-width="10" stroke-linecap="round" />
      <path d="M286 258 Q308 242 332 262" fill="none" stroke="#0F172A" stroke-width="10" stroke-linecap="round" />
    `;
    eyesSvg = `
      <path d="M184 296 Q205 270 226 296" fill="none" stroke="#0F172A" stroke-width="13" stroke-linecap="round" />
      <path d="M286 296 Q307 270 328 296" fill="none" stroke="#0F172A" stroke-width="13" stroke-linecap="round" />
      <ellipse cx="168" cy="318" rx="18" ry="10" fill="#FB7185" opacity="0.58" />
      <ellipse cx="344" cy="318" rx="18" ry="10" fill="#FB7185" opacity="0.58" />
    `;
    mouthSvg = `
      <path d="M206 332 Q256 382 306 332 Z" fill="#FFFFFF" stroke="#0F172A" stroke-width="10" stroke-linejoin="round" />
      <path d="M222 350 Q256 368 290 350" fill="#FB7185" />
    `;
    cardSealSvg = `
      <g>
        <circle cx="342" cy="${cardTopY + 34}" r="26" fill="#F59E0B" stroke="#FFFFFF" stroke-width="5" />
        <circle cx="342" cy="${cardTopY + 34}" r="14" fill="none" stroke="#FEF3C7" stroke-width="4" />
      </g>
    `;
    accentsSvg = `
      <g>
        <polygon points="108,140 115,157 132,164 115,171 108,188 101,171 84,164 101,157" fill="#FBBF24" />
        <polygon points="402,136 408,150 422,156 408,162 402,176 396,162 382,156 396,150" fill="#34D399" />
        ${
          animated
            ? '<animateTransform attributeName="transform" type="translate" values="0,0; 0,-8; 0,0" dur="1.9s" repeatCount="indefinite" />'
            : ''
        }
      </g>
    `;
    if (animated) {
      characterMotionSvg =
        '<animateTransform attributeName="transform" type="translate" values="0,0; 0,-11; 0,0" dur="2.3s" repeatCount="indefinite" />';
    }
  } else if (theme.tier === 'balanced') {
    eyebrowsSvg = `
      <path d="M180 264 Q203 252 226 262" fill="none" stroke="#0F172A" stroke-width="9.5" stroke-linecap="round" />
      <path d="M286 262 Q309 252 332 264" fill="none" stroke="#0F172A" stroke-width="9.5" stroke-linecap="round" />
    `;
    eyesSvg = `
      <ellipse cx="205" cy="296" rx="14.5" ry="18" fill="#0F172A">
        ${animated ? '<animate attributeName="ry" values="18;18;3;18;18" keyTimes="0;0.84;0.9;0.96;1" dur="3.6s" repeatCount="indefinite" />' : ''}
      </ellipse>
      <ellipse cx="307" cy="296" rx="14.5" ry="18" fill="#0F172A">
        ${animated ? '<animate attributeName="ry" values="18;18;3;18;18" keyTimes="0;0.84;0.9;0.96;1" dur="3.6s" repeatCount="indefinite" />' : ''}
      </ellipse>
      <circle cx="211" cy="288" r="5.5" fill="#FFFFFF" />
      <circle cx="313" cy="288" r="5.5" fill="#FFFFFF" />
      <ellipse cx="170" cy="320" rx="16" ry="9" fill="#FB7185" opacity="0.42" />
      <ellipse cx="342" cy="320" rx="16" ry="9" fill="#FB7185" opacity="0.42" />
    `;
    mouthSvg = `
      <path d="M210 338 Q256 374 302 338" fill="none" stroke="#0F172A" stroke-width="12" stroke-linecap="round" />
    `;
    cardSealSvg = `
      <circle cx="342" cy="${cardTopY + 34}" r="22" fill="url(#seal)" stroke="#FFFFFF" stroke-width="4" />
      <path d="M332 ${cardTopY + 34} L339 ${cardTopY + 41} L353 ${cardTopY + 26}" fill="none" stroke="#FFFFFF" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round" />
    `;
    if (animated) {
      characterMotionSvg =
        '<animateTransform attributeName="transform" type="translate" values="0,0; 0,-6; 0,0" dur="3.3s" repeatCount="indefinite" />';
    }
  } else if (theme.tier === 'moderate') {
    eyebrowsSvg = `
      <path d="M178 266 L228 270" fill="none" stroke="#0F172A" stroke-width="10" stroke-linecap="round" />
      <path d="M284 256 Q309 240 334 258" fill="none" stroke="#0F172A" stroke-width="10" stroke-linecap="round" />
    `;
    eyesSvg = `
      <ellipse cx="205" cy="298" rx="14.5" ry="17" fill="#0F172A">
        ${animated ? '<animate attributeName="cx" values="205;212;198;205" dur="3.4s" repeatCount="indefinite" />' : ''}
      </ellipse>
      <ellipse cx="307" cy="298" rx="14.5" ry="17" fill="#0F172A">
        ${animated ? '<animate attributeName="cx" values="307;314;300;307" dur="3.4s" repeatCount="indefinite" />' : ''}
      </ellipse>
      <circle cx="210" cy="291" r="5" fill="#FFFFFF" />
      <circle cx="312" cy="291" r="5" fill="#FFFFFF" />
    `;
    mouthSvg = `
      <path d="M214 344 Q238 332 258 344 T300 342" fill="none" stroke="#0F172A" stroke-width="11" stroke-linecap="round" />
    `;
    cardSealSvg = `
      <circle cx="342" cy="${cardTopY + 34}" r="20" fill="url(#seal)" stroke="#FFFFFF" stroke-width="4" />
      <path d="M332 ${cardTopY + 34} Q338 ${cardTopY + 27} 343 ${cardTopY + 34} T352 ${cardTopY + 34}" fill="none" stroke="#FFFFFF" stroke-width="4.5" stroke-linecap="round" />
    `;
    if (animated) {
      characterMotionSvg =
        '<animateTransform attributeName="transform" type="rotate" values="0 256 290; -3.5 256 290; 3 256 290; 0 256 290" dur="3.2s" repeatCount="indefinite" />';
    }
  } else if (theme.tier === 'caution') {
    eyebrowsSvg = `
      <path d="M178 270 L228 254" fill="none" stroke="#0F172A" stroke-width="11" stroke-linecap="round" />
      <path d="M334 270 L284 254" fill="none" stroke="#0F172A" stroke-width="11" stroke-linecap="round" />
    `;
    eyesSvg = `
      <circle cx="205" cy="298" r="17" fill="#FFFFFF" stroke="#0F172A" stroke-width="6.5" />
      <circle cx="307" cy="298" r="17" fill="#FFFFFF" stroke="#0F172A" stroke-width="6.5" />
      <circle cx="205" cy="298" r="8" fill="#0F172A">
        ${animated ? '<animate attributeName="cx" values="205;211;199;205" dur="2.1s" repeatCount="indefinite" />' : ''}
      </circle>
      <circle cx="307" cy="298" r="8" fill="#0F172A">
        ${animated ? '<animate attributeName="cx" values="307;313;301;307" dur="2.1s" repeatCount="indefinite" />' : ''}
      </circle>
    `;
    mouthSvg = `
      <path d="M210 350 Q234 334 256 348 Q278 362 302 346" fill="none" stroke="#0F172A" stroke-width="11" stroke-linecap="round" />
    `;
    accentsSvg = `
      <path d="M378 228 Q390 250 378 266 Q366 250 378 228 Z" fill="#38BDF8" stroke="#0284C7" stroke-width="3.5">
        ${animated ? '<animateTransform attributeName="transform" type="translate" values="0,-6; 0,14; 0,-6" dur="1.7s" repeatCount="indefinite" />' : ''}
      </path>
    `;
    if (animated) {
      characterMotionSvg =
        '<animateTransform attributeName="transform" type="rotate" values="-3 256 290; 3 256 290; -3 256 290" dur="1.9s" repeatCount="indefinite" />';
    }
  } else {
    // critical
    eyebrowsSvg = `
      <path d="M176 254 L230 272" fill="none" stroke="#0F172A" stroke-width="12" stroke-linecap="round" />
      <path d="M336 254 L282 272" fill="none" stroke="#0F172A" stroke-width="12" stroke-linecap="round" />
    `;
    eyesSvg = `
      <circle cx="205" cy="300" r="18" fill="#FFFFFF" stroke="#0F172A" stroke-width="6.5" />
      <circle cx="307" cy="300" r="18" fill="#FFFFFF" stroke="#0F172A" stroke-width="6.5" />
      <circle cx="205" cy="300" r="7.5" fill="#0F172A" />
      <circle cx="307" cy="300" r="7.5" fill="#0F172A" />
    `;
    mouthSvg = `
      <path d="M208 360 Q256 326 304 360" fill="none" stroke="#0F172A" stroke-width="12" stroke-linecap="round" />
    `;
    accentsSvg = `
      <path d="M378 226 Q390 248 378 264 Q366 248 378 226 Z" fill="#38BDF8" stroke="#0284C7" stroke-width="3.5">
        ${animated ? '<animateTransform attributeName="transform" type="translate" values="0,-6; 0,16; 0,-6" dur="1.2s" repeatCount="indefinite" />' : ''}
      </path>
      <circle cx="134" cy="176" r="24" fill="#FB7185" stroke="#FFFFFF" stroke-width="4">
        ${animated ? '<animate attributeName="opacity" values="1;0.4;1" dur="0.95s" repeatCount="indefinite" />' : ''}
      </circle>
      <line x1="134" y1="164" x2="134" y2="180" stroke="#FFFFFF" stroke-width="6" stroke-linecap="round" />
      <circle cx="134" cy="189" r="3.5" fill="#FFFFFF" />
    `;
    if (animated) {
      characterMotionSvg =
        '<animateTransform attributeName="transform" type="translate" values="0,0; -7,0; 7,0; -5,0; 5,0; 0,0" dur="1.25s" repeatCount="indefinite" />';
    }
  }

  const maskableOpen = maskable ? '<g transform="translate(56 56) scale(0.78125)">' : '';
  const maskableClose = maskable ? '</g>' : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${theme.iconVaultFrom}" />
      <stop offset="52%" stop-color="${theme.iconVaultMid}" />
      <stop offset="100%" stop-color="${theme.iconVaultTo}" />
    </linearGradient>
    <linearGradient id="card" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${theme.iconCardFrom}" />
      <stop offset="100%" stop-color="${theme.iconCardTo}" />
    </linearGradient>
    <linearGradient id="env" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="${envTopColor}" />
      <stop offset="100%" stop-color="${envBottomColor}" />
    </linearGradient>
    <linearGradient id="seal" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${theme.iconSealFrom}" />
      <stop offset="100%" stop-color="${theme.iconSealTo}" />
    </linearGradient>
  </defs>
  <rect width="512" height="512" rx="${maskable ? '0' : '116'}" fill="url(#bg)" />
  ${maskableOpen}
  <circle cx="256" cy="256" r="214" fill="none" stroke="#FFFFFF" stroke-opacity="0.16" stroke-width="14" />
  <circle cx="256" cy="256" r="214" fill="none" stroke="${theme.iconRingStroke}" stroke-width="16" stroke-linecap="round" stroke-dasharray="${ringCircumference.toFixed(1)}" stroke-dashoffset="${dashOffset}" transform="rotate(-90 256 256)" />
  <g>
    ${characterMotionSvg}
    <rect x="128" y="${cardTopY}" width="256" height="162" rx="28" fill="url(#card)" stroke="#FFFFFF" stroke-opacity="0.32" stroke-width="4" />
    <rect x="164" y="${barBaseY - bar1H}" width="26" height="${bar1H}" rx="8" fill="#FFFFFF" fill-opacity="0.82" />
    <rect x="204" y="${barBaseY - bar2H}" width="26" height="${bar2H}" rx="8" fill="#FFFFFF" fill-opacity="0.92" />
    <rect x="244" y="${barBaseY - bar3H}" width="26" height="${bar3H}" rx="8" fill="#FFFFFF" />
    ${cardSealSvg}
    <rect x="96" y="196" width="320" height="206" rx="40" fill="url(#env)" stroke="#FFFFFF" stroke-width="6" />
    <path d="M112 212 L256 266 L400 212" fill="none" stroke="${theme.primaryHex}" stroke-opacity="0.28" stroke-width="10" stroke-linecap="round" stroke-linejoin="round" />
    ${eyebrowsSvg}
    ${eyesSvg}
    ${mouthSvg}
    ${accentsSvg}
  </g>
  ${maskableClose}
</svg>`;
}

function syncAppBadge(badgeCount: number): void {
  if (typeof navigator === 'undefined') return;
  const nav = navigator as Navigator & {
    setAppBadge?: (count?: number) => Promise<void>;
    clearAppBadge?: () => Promise<void>;
  };
  try {
    if (badgeCount > 0 && typeof nav.setAppBadge === 'function') {
      nav.setAppBadge(Math.min(99, Math.round(badgeCount))).catch(() => {});
    } else if (badgeCount <= 0 && typeof nav.clearAppBadge === 'function') {
      nav.clearAppBadge().catch(() => {});
    }
  } catch {}
}

/**
 * Applies the continuous live financial theme to the HTML document:
 * CSS custom properties, variable motion parameters, data-financial-tier attribute,
 * animated expressive SVG browser tab favicon, and optional App Badge.
 * Home-screen manifest/apple-touch-icon links remain fixed to standard app icons.
 */
export function applyDynamicFinancialThemeToDocument(
  theme: FinancialThemeState,
  darkMode: boolean,
  badgeCount = 0
): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const s = root.style;

  root.dataset.financialTier = theme.tier;
  root.dataset.financialMood = theme.faceMood;
  s.setProperty('--fin-primary', theme.primaryHex);
  s.setProperty('--fin-primary-hover', theme.primaryHoverHex);
  s.setProperty('--fin-accent', theme.accentHex);
  s.setProperty('--fin-accent-soft', theme.accentSoftHex);
  s.setProperty('--fin-gradient-from', theme.gradientFrom);
  s.setProperty('--fin-gradient-via', theme.gradientVia);
  s.setProperty('--fin-gradient-to', theme.gradientTo);

  s.setProperty('--fin-canvas-bg', darkMode ? theme.canvasBgDark : theme.canvasBgLight);
  s.setProperty('--fin-header-bg', darkMode ? theme.headerBgDark : theme.headerBgLight);
  s.setProperty('--fin-border', darkMode ? theme.borderDark : theme.borderLight);
  s.setProperty('--fin-soft-surface', darkMode ? theme.softSurfaceDark : theme.softSurfaceLight);
  s.setProperty('--fin-ring', darkMode ? theme.ringDark : theme.ringLight);
  s.setProperty('--fin-text-accent', darkMode ? theme.textAccentDark : theme.textAccentLight);
  s.setProperty('--fin-health-pct', `${theme.healthScore}%`);

  // Variable expressive animation parameters for CSS animations
  s.setProperty('--fin-face-duration', `${theme.motionDurationMs}ms`);
  s.setProperty('--fin-face-amp', `${theme.motionAmpPx}px`);
  s.setProperty('--fin-face-tilt', `${theme.motionTiltDeg}deg`);

  const themeMeta =
    document.getElementById('dynamic-theme-color') ||
    document.querySelector('meta[name="theme-color"]');
  if (themeMeta) {
    themeMeta.setAttribute('content', darkMode ? theme.canvasBgDark : theme.primaryHex);
  }

  // Update live browser tab favicon SVG dynamically with expressive animated face
  const svgMarkup = buildDynamicAppIconSvg(theme, { animated: true });
  const dataUri = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgMarkup)}`;
  let faviconLink = document.getElementById('dynamic-app-favicon') as HTMLLinkElement | null;
  if (!faviconLink) {
    faviconLink = document.querySelector('link[rel="icon"]') as HTMLLinkElement | null;
  }
  if (!faviconLink) {
    faviconLink = document.createElement('link');
    faviconLink.id = 'dynamic-app-favicon';
    faviconLink.rel = 'icon';
    faviconLink.type = 'image/svg+xml';
    document.head.appendChild(faviconLink);
  }
  if (faviconLink.getAttribute('href') !== dataUri) {
    faviconLink.setAttribute('href', dataUri);
  }

  syncAppBadge(badgeCount);
}

