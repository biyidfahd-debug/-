import React, { useEffect, useState, useMemo } from 'react';
import { ShieldCheck, Check, Wallet, Layers } from 'lucide-react';
import { Language } from '../i18n/translations';
import { formatMAD } from '../utils/budgetUtils';
import { FinancialThemeState } from '../utils/financialTheme';
import { DynamicBrandIcon } from './DynamicBrandIcon';

export type LaunchAnimationVariant =
  | 'orbital_vault'
  | 'envelope_cascade'
  | 'prism_unfold'
  | 'horizon_sweep'
  | 'folio_flip';

const LAUNCH_VARIANTS: Array<{
  id: LaunchAnimationVariant;
  labelAr: string;
  labelFr: string;
  accentGradient: string;
  ringColor: string;
}> = [
  {
    id: 'orbital_vault',
    labelAr: 'خاتم التحقق المداري',
    labelFr: 'Orbite vérifiée',
    accentGradient: 'from-[#0B1F2E] via-[#0F4C4C] to-[#065F46]',
    ringColor: '#10B981',
  },
  {
    id: 'envelope_cascade',
    labelAr: 'توازن الأظرفة الأربعة',
    labelFr: 'Équilibre des enveloppes',
    accentGradient: 'from-[#0F172A] via-[#0F766E] to-[#047857]',
    ringColor: '#14B8A6',
  },
  {
    id: 'prism_unfold',
    labelAr: 'الانتشار الهندسي المالي',
    labelFr: 'Déploiement géométrique',
    accentGradient: 'from-[#09202D] via-[#115E59] to-[#0D9488]',
    ringColor: '#34D399',
  },
  {
    id: 'horizon_sweep',
    labelAr: 'مسح الرصيد والتحقق',
    labelFr: 'Contrôle du solde',
    accentGradient: 'from-[#0A2533] via-[#065F46] to-[#059669]',
    ringColor: '#0EA5E9',
  },
  {
    id: 'folio_flip',
    labelAr: 'فتح سجل الميزانية',
    labelFr: 'Ouverture du registre',
    accentGradient: 'from-[#111827] via-[#0F4C4C] to-[#064E3B]',
    ringColor: '#10B981',
  },
];

const LAUNCH_VARIANT_STORAGE_KEY = 'mizaniyati_launch_anim_variant_v1';

function pickNextVariantIndex(): number {
  try {
    const raw = localStorage.getItem(LAUNCH_VARIANT_STORAGE_KEY);
    const prev = raw !== null ? parseInt(raw, 10) : -1;
    const next = Number.isFinite(prev) && prev >= 0 ? (prev + 1) % LAUNCH_VARIANTS.length : 0;
    localStorage.setItem(LAUNCH_VARIANT_STORAGE_KEY, String(next));
    return next;
  } catch {
    return Math.floor(Date.now() / 1000) % LAUNCH_VARIANTS.length;
  }
}

interface AppLaunchAnimationProps {
  isVisible: boolean;
  launchKey: number;
  monthLabel: string;
  envelopesCount: number;
  remainingBalance: number;
  financialTheme?: FinancialThemeState;
  lang: Language;
  onComplete: () => void;
}

export const AppLaunchAnimation: React.FC<AppLaunchAnimationProps> = ({
  isVisible,
  launchKey,
  monthLabel,
  envelopesCount,
  remainingBalance,
  financialTheme,
  lang,
  onComplete,
}) => {
  const [variantIndex, setVariantIndex] = useState<number>(0);
  const [phase, setPhase] = useState<'animate' | 'checking' | 'verified' | 'exit'>('animate');
  const onCompleteRef = React.useRef(onComplete);
  const pickedLaunchSessionRef = React.useRef<string | null>(null);
  const completedSessionRef = React.useRef<boolean>(false);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  const finishOnce = React.useCallback(() => {
    if (completedSessionRef.current) return;
    completedSessionRef.current = true;
    onCompleteRef.current();
  }, []);

  useEffect(() => {
    if (!isVisible) {
      pickedLaunchSessionRef.current = null;
      completedSessionRef.current = false;
      return;
    }

    const sessionId = `launch-${launchKey}`;
    if (pickedLaunchSessionRef.current !== sessionId) {
      pickedLaunchSessionRef.current = sessionId;
      completedSessionRef.current = false;
      setVariantIndex(pickNextVariantIndex());
    }

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion) {
      setPhase('verified');
      const doneTimer = window.setTimeout(() => {
        finishOnce();
      }, 950);
      return () => window.clearTimeout(doneTimer);
    }

    setPhase('animate');

    const checkTimer = window.setTimeout(() => {
      setPhase('checking');
    }, 1400);

    const verifyTimer = window.setTimeout(() => {
      setPhase('verified');
    }, 2650);

    const exitTimer = window.setTimeout(() => {
      setPhase('exit');
    }, 4100);

    const doneTimer = window.setTimeout(() => {
      finishOnce();
    }, 4550);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        finishOnce();
      }
    };
    window.addEventListener('keydown', onKey);

    return () => {
      window.clearTimeout(checkTimer);
      window.clearTimeout(verifyTimer);
      window.clearTimeout(exitTimer);
      window.clearTimeout(doneTimer);
      window.removeEventListener('keydown', onKey);
    };
  }, [isVisible, launchKey, finishOnce]);

  const variant = useMemo(
    () => LAUNCH_VARIANTS[variantIndex % LAUNCH_VARIANTS.length],
    [variantIndex]
  );

  if (!isVisible) return null;

  const isAr = lang === 'ar';
  const isVerified = phase === 'verified' || phase === 'exit';

  const statusText =
    phase === 'animate'
      ? isAr
        ? 'جاري تهيئة الأظرفة والتحقق من المعطيات...'
        : 'Initialisation des enveloppes et données...'
      : phase === 'checking'
      ? isAr
        ? 'فحص الرصيد المتبقي وحسابات السيولة...'
        : 'Contrôle du solde et des comptes...'
      : isAr
      ? 'تم التحقق من سلامة الميزانية والأظرفة'
      : 'Budget vérifié et prêt';

  return (
    <div
      role="status"
      aria-live="polite"
      onClick={finishOnce}
      dir={isAr ? 'rtl' : 'ltr'}
      style={
        financialTheme
          ? {
              backgroundImage: `linear-gradient(135deg, ${financialTheme.iconVaultFrom}, ${financialTheme.gradientVia}, ${financialTheme.iconVaultTo})`,
            }
          : undefined
      }
      className={`fixed inset-0 z-[70] flex items-center justify-center p-4 ${
        financialTheme ? '' : `bg-gradient-to-br ${variant.accentGradient}`
      } text-white select-none cursor-pointer transition-all duration-[450ms] ease-out ${
        phase === 'exit' ? 'opacity-0 scale-[1.02] pointer-events-none' : 'opacity-100 scale-100'
      }`}
    >
      {/* Subtle geometric background rings */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden flex items-center justify-center" aria-hidden="true">
        <div className="w-[340px] h-[340px] sm:w-[460px] sm:h-[460px] rounded-full border border-white/10 launch-anim-breathe" />
        <div className="absolute w-[220px] h-[220px] sm:w-[300px] sm:h-[300px] rounded-full border border-emerald-300/15 launch-anim-spin-slow" />
      </div>

      {/* Main Centered Verified Stage */}
      <div
        key={`${launchKey}-${variant.id}`}
        className="relative z-10 w-full max-w-sm flex flex-col items-center text-center space-y-5 px-4"
      >
        {/* Variable Centerpiece Visual */}
        <div className="relative w-28 h-28 flex items-center justify-center">
          {variant.id === 'orbital_vault' && (
            <>
              <svg viewBox="0 0 112 112" className="absolute inset-0 w-full h-full launch-anim-spin-fast" aria-hidden="true">
                <circle
                  cx="56"
                  cy="56"
                  r="50"
                  fill="none"
                  stroke="rgba(255,255,255,0.16)"
                  strokeWidth="2.5"
                />
                <circle
                  cx="56"
                  cy="56"
                  r="50"
                  fill="none"
                  stroke={variant.ringColor}
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeDasharray="110 205"
                />
              </svg>
              <svg viewBox="0 0 112 112" className="absolute inset-2 w-24 h-24 launch-anim-spin-reverse" aria-hidden="true">
                <circle
                  cx="56"
                  cy="56"
                  r="42"
                  fill="none"
                  stroke="rgba(255,255,255,0.35)"
                  strokeWidth="2"
                  strokeDasharray="65 180"
                  strokeLinecap="round"
                />
              </svg>
            </>
          )}

          {variant.id === 'envelope_cascade' && (
            <div className="absolute inset-0 flex items-end justify-center gap-2 pb-3 px-4" aria-hidden="true">
              {[0.55, 0.78, 0.92, 0.68].map((h, idx) => (
                <div
                  key={idx}
                  style={{
                    height: `${Math.round(h * 74)}px`,
                    animationDelay: `${idx * 140}ms`,
                  }}
                  className="w-3.5 rounded-t-md bg-gradient-to-t from-emerald-500/40 to-emerald-300/85 origin-bottom launch-anim-bar-rise"
                />
              ))}
            </div>
          )}

          {variant.id === 'prism_unfold' && (
            <div className="absolute inset-0 flex items-center justify-center" aria-hidden="true">
              <div className="w-24 h-24 rounded-3xl border border-emerald-300/40 bg-white/5 launch-anim-prism-a" />
              <div className="absolute w-24 h-24 rounded-3xl border border-sky-300/35 bg-white/5 launch-anim-prism-b" />
            </div>
          )}

          {variant.id === 'horizon_sweep' && (
            <svg viewBox="0 0 112 112" className="absolute inset-0 w-full h-full -rotate-90" aria-hidden="true">
              <circle
                cx="56"
                cy="56"
                r="48"
                fill="none"
                stroke="rgba(255,255,255,0.14)"
                strokeWidth="4"
              />
              <circle
                cx="56"
                cy="56"
                r="48"
                fill="none"
                stroke={variant.ringColor}
                strokeWidth="4"
                strokeLinecap="round"
                strokeDasharray="302"
                className="launch-anim-gauge-fill"
              />
            </svg>
          )}

          {variant.id === 'folio_flip' && (
            <div className="absolute inset-0 flex items-center justify-center" aria-hidden="true">
              <div className="w-20 h-24 rounded-2xl bg-white/10 border border-white/20 launch-anim-folio-left" />
              <div className="absolute w-20 h-24 rounded-2xl bg-emerald-400/15 border border-emerald-300/30 launch-anim-folio-right" />
            </div>
          )}

          {/* Core Emblem & Verified SVG Checkmark */}
          <div
            className={`relative z-10 w-16 h-16 rounded-2xl bg-white/15 backdrop-blur-md border flex items-center justify-center transition-all duration-300 ${
              isVerified
                ? 'border-emerald-300/80 bg-emerald-500/25 scale-105 shadow-lg shadow-emerald-950/40'
                : 'border-white/25 scale-95'
            }`}
          >
            {financialTheme ? (
              <DynamicBrandIcon theme={financialTheme} size={48} className="rounded-xl" />
            ) : isVerified ? (
              <svg
                viewBox="0 0 36 36"
                className="w-9 h-9 text-emerald-300"
                fill="none"
                stroke="currentColor"
                strokeWidth="3.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M8 18.5 L15 25.5 L28.5 11" className="launch-anim-check-draw" />
              </svg>
            ) : (
              <img
                src="/icon.svg?v=5"
                alt={isAr ? 'ميزانيتي' : 'Mon Budget'}
                className="w-10 h-10 rounded-xl"
              />
            )}
          </div>
        </div>

        {/* Brand & Verified Status */}
        <div className="space-y-1.5 w-full">
          <h1 className="text-xl sm:text-2xl font-black tracking-tight text-white">
            {isAr ? 'ميزانيتي' : 'Mon Budget'}
          </h1>

          <div className="flex items-center justify-center gap-1.5 text-xs font-bold text-emerald-200 transition-opacity duration-300 min-h-[18px]">
            <ShieldCheck className="w-4 h-4 text-emerald-300 shrink-0" />
            <span>
              {isVerified && financialTheme
                ? isAr
                  ? financialTheme.expressiveTitleAr
                  : financialTheme.expressiveTitleFr
                : statusText}
            </span>
          </div>

          {financialTheme && (
            <p className="text-[11.5px] text-white/90 font-medium leading-relaxed px-2">
              {isAr ? financialTheme.expressiveMessageAr : financialTheme.expressiveMessageFr}
            </p>
          )}

          <p className="text-[11px] text-slate-300/90 font-medium">
            {monthLabel}
            <span className="mx-1.5" aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{envelopesCount}</span>{' '}
            {isAr ? 'ظرف' : 'enveloppes'}
            <span className="mx-1.5" aria-hidden="true">·</span>
            <span>{isAr ? variant.labelAr : variant.labelFr}</span>
          </p>

          {/* Compositor Progress Bar */}
          <div className="w-48 h-1 rounded-full bg-white/15 overflow-hidden mx-auto mt-2">
            <div className="w-full h-full rounded-full bg-emerald-300 launch-anim-progress" />
          </div>
        </div>

        {/* Verified Compact Balance Snapshot */}
        <div className="w-full rounded-2xl bg-white/10 backdrop-blur-sm border border-white/15 px-4 py-3 flex items-center justify-between text-xs">
          <div className="flex items-center gap-2 text-slate-200">
            <Wallet className="w-4 h-4 text-emerald-300 shrink-0" />
            <span className="font-semibold">
              {isAr ? 'الرصيد المتاح' : 'Solde disponible'}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <span
              className={`font-mono font-black text-sm tabular-nums ${
                remainingBalance >= 0 ? 'text-emerald-300' : 'text-rose-300'
              }`}
            >
              {formatMAD(remainingBalance, lang)}
            </span>
            {isVerified && <Check className="w-3.5 h-3.5 text-emerald-300 shrink-0" />}
          </div>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            finishOnce();
          }}
          className="min-h-[36px] px-4 py-1.5 rounded-xl text-[11px] font-bold text-slate-200/80 hover:text-white hover:bg-white/10 transition-colors inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Layers className="w-3.5 h-3.5" />
          <span>{isAr ? 'دخول مباشر' : 'Entrer'}</span>
        </button>
      </div>
    </div>
  );
};
