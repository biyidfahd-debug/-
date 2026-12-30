import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  Volume2,
  Square,
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
  Compass,
  Clock,
  CalendarRange,
  TrendingUp,
  Lightbulb,
  Wrench,
  Settings,
  ArrowRight,
  Sparkles,
  PowerOff,
} from 'lucide-react';
import { Language } from '../i18n/translations';
import { DailyExpense } from '../types/budget';
import { formatMAD } from '../utils/budgetUtils';
import {
  AdvisorQuickActionType,
  ExpenseAdvisorInsight,
} from '../utils/expenseAdvisorTracker';
import {
  playSelectSound,
  playSuccessSound,
  playTapSound,
  playWarningChime,
  speakText,
  stopSpeaking,
} from '../services/audioService';

interface ExpenseTrackerAdvisorModalProps {
  insight: ExpenseAdvisorInsight | null;
  lang: Language;
  onClose: () => void;
  onExecuteAction: (actionType: AdvisorQuickActionType, expense: DailyExpense) => void;
  onOpenSettings: () => void;
  onDisableAdvisor: () => void;
}

type ManualGesture = 'none' | 'nod' | 'celebrate' | 'crouch';

export const ExpenseTrackerAdvisorModal: React.FC<ExpenseTrackerAdvisorModalProps> = ({
  insight,
  lang,
  onClose,
  onExecuteAction,
  onOpenSettings,
  onDisableAdvisor,
}) => {
  const isAr = lang === 'ar';
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [manualGesture, setManualGesture] = useState<ManualGesture>('none');
  const [interactiveCaption, setInteractiveCaption] = useState<string | null>(null);
  const [eyeOffset, setEyeOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const stageRef = useRef<HTMLDivElement | null>(null);
  const gestureTimerRef = useRef<number | null>(null);
  const lastTapRef = useRef<number>(0);

  useEffect(() => {
    setIsSpeaking(false);
    setManualGesture('none');
    setInteractiveCaption(null);
    stopSpeaking();
    return () => {
      if (gestureTimerRef.current) window.clearTimeout(gestureTimerRef.current);
      stopSpeaking();
    };
  }, [insight?.id]);

  useEffect(() => {
    if (!insight) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        stopSpeaking();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [insight, onClose]);

  if (!insight || !insight.shouldAppear) return null;

  const isGood = insight.verdict === 'good';
  const isBad = insight.verdict === 'bad';

  const palette = isGood
    ? {
        border: 'border-emerald-300 dark:border-emerald-700/70',
        headerBg:
          'bg-gradient-to-br from-emerald-50 via-teal-50/70 to-white dark:from-[#08221B] dark:via-[#0D2923] dark:to-[#0F172A]',
        badgeBg:
          'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/80 dark:text-emerald-300 dark:border-emerald-700',
        trackBg:
          'bg-emerald-600 text-white',
        suitHex: '#0F766E',
        collarHex: '#A7F3D0',
        accentHex: '#10B981',
        ctaClass:
          'bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-600/20',
      }
    : isBad
    ? {
        border: 'border-rose-300 dark:border-rose-700/80',
        headerBg:
          'bg-gradient-to-br from-rose-50 via-amber-50/50 to-white dark:from-[#260D15] dark:via-[#1F1218] dark:to-[#0F172A]',
        badgeBg:
          'bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950/80 dark:text-rose-300 dark:border-rose-700',
        trackBg:
          'bg-rose-600 text-white',
        suitHex: '#9F1239',
        collarHex: '#FECDD3',
        accentHex: '#F43F5E',
        ctaClass:
          'bg-rose-600 hover:bg-rose-700 text-white shadow-rose-600/20',
      }
    : {
        border: 'border-amber-300 dark:border-amber-700/80',
        headerBg:
          'bg-gradient-to-br from-amber-50 via-orange-50/40 to-white dark:from-[#221709] dark:via-[#1B1610] dark:to-[#0F172A]',
        badgeBg:
          'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/80 dark:text-amber-300 dark:border-amber-700',
        trackBg:
          'bg-amber-500 text-slate-950',
        suitHex: '#B45309',
        collarHex: '#FDE68A',
        accentHex: '#F59E0B',
        ctaClass:
          'bg-amber-500 hover:bg-amber-600 text-slate-950 shadow-amber-500/20',
      };

  const triggerManualGesture = (next: ManualGesture, caption: string) => {
    setManualGesture(next);
    setInteractiveCaption(caption);
    if (gestureTimerRef.current) window.clearTimeout(gestureTimerRef.current);
    gestureTimerRef.current = window.setTimeout(() => {
      setManualGesture('none');
      setInteractiveCaption(null);
    }, 2200);
  };

  const handleAvatarStageClick = () => {
    const now = Date.now();
    if (now - lastTapRef.current < 320) {
      lastTapRef.current = 0;
      if (isGood) {
        playSuccessSound();
      } else {
        playWarningChime(false);
      }
      triggerManualGesture(
        isGood ? 'celebrate' : 'crouch',
        isGood
          ? isAr
            ? 'أحسنت! واصل هذا الانضباط الرائع 🎯'
            : 'Bravo ! Gardez cette belle maîtrise 🎯'
          : isAr
          ? 'تذكّر: التوقف الآن يحمي باقي الشهر 🛡️'
          : 'Rappel : freiner maintenant protège la fin du mois 🛡️'
      );
      return;
    }
    lastTapRef.current = now;
    playTapSound();
    triggerManualGesture(
      'nod',
      insight.immediateAction
    );
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) return;
    const dx = ((e.clientX - (rect.left + rect.width / 2)) / (rect.width / 2)) * 2.4;
    const dy = ((e.clientY - (rect.top + rect.height / 2)) / (rect.height / 2)) * 2.2;
    setEyeOffset({
      x: Math.max(-2.4, Math.min(2.4, dx)),
      y: Math.max(-2.2, Math.min(2.2, dy)),
    });
  };

  const handleToggleVoice = () => {
    if (isSpeaking) {
      stopSpeaking();
      setIsSpeaking(false);
      return;
    }
    playSelectSound();
    setIsSpeaking(true);
    speakText(insight.speakScript, lang, () => setIsSpeaking(false), true);
  };

  const avatarAnimClass =
    manualGesture === 'celebrate'
      ? 'avatar-gesture-celebrate'
      : manualGesture === 'nod'
      ? 'avatar-gesture-nod'
      : manualGesture === 'crouch'
      ? 'avatar-gesture-crouch'
      : insight.gestureMood === 'celebrate'
      ? 'avatar-gesture-celebrate'
      : insight.gestureMood === 'nod'
      ? 'avatar-mood-balanced'
      : insight.gestureMood === 'think'
      ? 'avatar-mood-cautious'
      : insight.gestureMood === 'alert_shake'
      ? 'avatar-mood-alert-shake'
      : 'avatar-mood-alert';

  const handleCloseCleanly = () => {
    stopSpeaking();
    onClose();
  };

  return (
    <div
      dir={isAr ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-[75] flex items-end sm:items-center justify-center p-2.5 sm:p-4 bg-slate-950/55 backdrop-blur-xs"
      onClick={handleCloseCleanly}
      role="dialog"
      aria-modal="true"
      aria-label={isAr ? 'المستشار المتتبع للمصاريف' : 'Conseiller comportemental des dépenses'}
    >
      <div
        className={`wallet-modal-unfold w-full max-w-lg max-h-[90dvh] flex flex-col rounded-3xl bg-white dark:bg-slate-900 border-2 ${palette.border} shadow-2xl overflow-hidden`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Expressive Character & Verdict Header */}
        <div className={`px-4 pt-4 pb-3.5 border-b border-slate-200/80 dark:border-slate-800 ${palette.headerBg}`}>
          <div className="flex items-start justify-between gap-2 mb-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-[11px] font-black ${palette.badgeBg}`}
              >
                {isGood ? (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                ) : isBad ? (
                  <ShieldAlert className="w-3.5 h-3.5" />
                ) : (
                  <AlertTriangle className="w-3.5 h-3.5" />
                )}
                <span>
                  {isGood
                    ? isAr
                      ? 'سلوك جيد ✓'
                      : 'Bon comportement ✓'
                    : isBad
                    ? isAr
                      ? 'سلوك سيء / خطر ⛔'
                      : 'Comportement risqué ⛔'
                    : isAr
                    ? 'سلوك يحتاج ضبط ⚠'
                    : 'Vigilance requise ⚠'}
                </span>
              </span>

              <span
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-extrabold ${palette.trackBg}`}
              >
                <Compass className="w-3 h-3" />
                <span>
                  {insight.onTrack
                    ? isAr
                      ? 'على الطريق الصحيح'
                      : 'Sur la bonne voie'
                    : isAr
                    ? 'خارج المسار الصحيح'
                    : 'Hors trajectoire'}
                </span>
              </span>
            </div>

            <button
              type="button"
              onClick={handleCloseCleanly}
              aria-label={isAr ? 'إغلاق المستشار' : 'Fermer'}
              className="w-8 h-8 rounded-xl bg-white/85 dark:bg-slate-800/85 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center gap-3.5">
            {/* Expressive Interactive SVG Advisor Character */}
            <div
              ref={stageRef}
              onPointerMove={handlePointerMove}
              onPointerLeave={() => setEyeOffset({ x: 0, y: 0 })}
              onClick={handleAvatarStageClick}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  handleAvatarStageClick();
                }
              }}
              title={isAr ? 'انقر للتفاعل مع المستشار' : 'Cliquer pour interagir'}
              className="relative w-24 h-24 shrink-0 rounded-2xl bg-white/90 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-center cursor-pointer select-none overflow-hidden shadow-xs"
            >
              <svg viewBox="0 0 140 140" className={`w-[95%] h-[95%] ${avatarAnimClass}`} aria-hidden="true">
                {/* Ambient Halo Ring */}
                <circle
                  cx="70"
                  cy="70"
                  r="56"
                  fill={palette.accentHex}
                  opacity="0.11"
                  className={isSpeaking ? 'avatar-audio-halo' : ''}
                />

                {/* Mood Floating Expressive Props */}
                {isGood && (
                  <g className="avatar-mood-coin">
                    <circle cx="112" cy="30" r="10" fill="#FBBF24" stroke="#B45309" strokeWidth="1.5" />
                    <text x="112" y="34" textAnchor="middle" fontSize="11" fontWeight="bold" fill="#78350F">
                      ✓
                    </text>
                    <path d="M26 28 L29 22 L32 28 L38 31 L32 34 L29 40 L26 34 L20 31 Z" fill="#10B981" opacity="0.85" />
                  </g>
                )}

                {!isGood && isBad && (
                  <g className="avatar-mood-shield">
                    <path
                      d="M24 22 L36 18 L36 30 C36 37 30 42 24 44 C18 42 12 37 12 30 L12 18 Z"
                      fill="#F43F5E"
                      opacity="0.22"
                      stroke="#E11D48"
                      strokeWidth="1.8"
                    />
                    <text x="24" y="34" textAnchor="middle" fontSize="13" fontWeight="bold" fill="#E11D48">
                      !
                    </text>
                    <circle cx="114" cy="32" r="9" fill="#FEE2E2" stroke="#E11D48" strokeWidth="1.6" />
                    <path d="M110 28 L118 36 M118 28 L110 36" stroke="#E11D48" strokeWidth="2" strokeLinecap="round" />
                  </g>
                )}

                {!isGood && !isBad && (
                  <g className="avatar-mood-coin">
                    <circle cx="113" cy="30" r="10" fill="#FEF3C7" stroke="#D97706" strokeWidth="1.6" />
                    <text x="113" y="34" textAnchor="middle" fontSize="12" fontWeight="bold" fill="#B45309">
                      ؟
                    </text>
                  </g>
                )}

                {/* Suit / Torso */}
                <path d="M36 130 C38 98 50 88 70 88 C90 88 102 98 104 130 Z" fill={palette.suitHex} />
                <path d="M58 89 L70 112 L82 89 Z" fill="#F8FAFC" />
                <path d="M66.5 92 L73.5 92 L72 118 L70 123 L68 118 Z" fill={palette.accentHex} />

                {/* Head Group (bobs when speaking) */}
                <g className={isSpeaking ? 'avatar-speak-head' : ''}>
                  <circle cx="70" cy="60" r="24" fill="#FDBA74" />
                  {/* Hair */}
                  <path
                    d="M46 53 C47 34 59 30 71 31 C84 32 93 39 94 53 C86 45 54 45 46 53 Z"
                    fill="#0F172A"
                  />
                  {/* Advisor Smart Glasses */}
                  <rect x="52" y="53" width="14" height="10" rx="3" fill="none" stroke="#0F172A" strokeWidth="1.9" />
                  <rect x="74" y="53" width="14" height="10" rx="3" fill="none" stroke="#0F172A" strokeWidth="1.9" />
                  <line x1="66" y1="58" x2="74" y2="58" stroke="#0F172A" strokeWidth="1.9" />

                  {/* Eyes with pointer tracking + blinking */}
                  <g className="avatar-eye-blink">
                    <circle cx="59" cy="58" r="4.1" fill="#FFFFFF" />
                    <circle cx="81" cy="58" r="4.1" fill="#FFFFFF" />
                    <circle cx={59 + eyeOffset.x} cy={58 + eyeOffset.y} r="2.3" fill="#0F172A" />
                    <circle cx={81 + eyeOffset.x} cy={58 + eyeOffset.y} r="2.3" fill="#0F172A" />
                  </g>

                  {/* Expressive Eyebrows & Mouth */}
                  {isBad ? (
                    <>
                      <path d="M52 49 L64 52.5" stroke="#0F172A" strokeWidth="2.4" strokeLinecap="round" />
                      <path d="M88 49 L76 52.5" stroke="#0F172A" strokeWidth="2.4" strokeLinecap="round" />
                      <path
                        d="M59 74 Q70 66 81 74"
                        stroke="#0F172A"
                        strokeWidth="2.5"
                        fill="none"
                        strokeLinecap="round"
                        className={isSpeaking ? 'avatar-mouth-speak' : ''}
                      />
                    </>
                  ) : !isGood ? (
                    <>
                      <path d="M53 50 Q59 48 64 50" stroke="#0F172A" strokeWidth="2.1" fill="none" strokeLinecap="round" />
                      <path d="M76 51.5 Q82 47 87 49.5" stroke="#0F172A" strokeWidth="2.1" fill="none" strokeLinecap="round" />
                      <path
                        d="M60 72 Q70 70.5 80 72.5"
                        stroke="#0F172A"
                        strokeWidth="2.4"
                        fill="none"
                        strokeLinecap="round"
                        className={isSpeaking ? 'avatar-mouth-speak' : ''}
                      />
                    </>
                  ) : (
                    <>
                      <circle cx="52" cy="66" r="3" fill="#FB7185" opacity="0.38" />
                      <circle cx="88" cy="66" r="3" fill="#FB7185" opacity="0.38" />
                      <path
                        d="M58 68 Q70 79 82 68"
                        stroke="#0F172A"
                        strokeWidth="2.5"
                        fill="#FFFFFF"
                        strokeLinecap="round"
                        className={isSpeaking ? 'avatar-mouth-speak' : ''}
                      />
                    </>
                  )}
                </g>

                {/* Expressive Gesture Hand (Stop / Celebrate / Guide) */}
                <g className={isSpeaking || isBad || isGood ? 'avatar-speak-hand' : ''}>
                  {isBad ? (
                    /* Stop / Guard Raised Hand */
                    <g>
                      <rect x="18" y="68" width="14" height="17" rx="6" fill="#FDBA74" stroke={palette.collarHex} strokeWidth="2" />
                      <line x1="22" y1="68" x2="22" y2="75" stroke="#C2410C" strokeWidth="1" />
                      <line x1="25" y1="68" x2="25" y2="75" stroke="#C2410C" strokeWidth="1" />
                      <line x1="28" y1="68" x2="28" y2="75" stroke="#C2410C" strokeWidth="1" />
                    </g>
                  ) : (
                    /* Friendly Guidance Wave Hand */
                    <circle cx="27" cy="84" r="8.5" fill="#FDBA74" stroke={palette.collarHex} strokeWidth="2" />
                  )}
                </g>
              </svg>
            </div>

            <div className="flex-1 min-w-0">
              <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1">
                <Sparkles className="w-3 h-3 shrink-0" />
                <span className="truncate">{insight.triggerBadge}</span>
              </p>
              <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white leading-snug mt-0.5">
                {insight.headline}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed mt-1">
                {interactiveCaption || insight.behaviorReason}
              </p>
            </div>
          </div>

          {/* Numeric Snapshot Strip */}
          <div className="grid grid-cols-3 gap-2 mt-3">
            <div className="px-2.5 py-1.5 rounded-xl bg-white/80 dark:bg-slate-800/75 border border-slate-200/70 dark:border-slate-700/70 text-center">
              <p className="text-[10px] text-slate-500 dark:text-slate-400 font-bold">
                {isAr ? 'العملية المسجلة' : 'Montant'}
              </p>
              <p className="text-xs font-black font-mono tabular-nums text-slate-900 dark:text-white">
                {formatMAD(insight.metrics.amount, lang)}
              </p>
            </div>

            <div className="px-2.5 py-1.5 rounded-xl bg-white/80 dark:bg-slate-800/75 border border-slate-200/70 dark:border-slate-700/70 text-center">
              <p className="text-[10px] text-slate-500 dark:text-slate-400 font-bold">
                {insight.metrics.isFixedExpense
                  ? isAr
                    ? 'سداد الالتزام الثابت'
                    : 'Charge fixe'
                  : insight.metrics.envelopePctAfter !== null
                  ? isAr
                    ? 'استهلاك الظرف'
                    : 'Enveloppe'
                  : isAr
                  ? 'صرف اليوم المتغير'
                  : 'Var. du jour'}
              </p>
              <p className="text-xs font-black font-mono tabular-nums text-slate-900 dark:text-white">
                {insight.metrics.envelopePctAfter !== null
                  ? `${insight.metrics.envelopePctAfter}%`
                  : `${formatMAD(insight.metrics.todaySpentAfter, lang)}`}
              </p>
            </div>

            <div className="px-2.5 py-1.5 rounded-xl bg-white/80 dark:bg-slate-800/75 border border-slate-200/70 dark:border-slate-700/70 text-center">
              <p className="text-[10px] text-slate-500 dark:text-slate-400 font-bold">
                {isAr ? 'متبقي الشهر' : 'Reste mois'}
              </p>
              <p
                className={`text-xs font-black font-mono tabular-nums ${
                  insight.metrics.remainingMonthAfter < 0
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                {formatMAD(insight.metrics.remainingMonthAfter, lang)}
              </p>
            </div>
          </div>
        </div>

        {/* Scrollable Multi-Horizon Action Plan & Course Correction */}
        <div className="flex-1 overflow-y-auto px-4 py-3.5 space-y-3">
          {/* 3 Horizons */}
          <div className="space-y-2">
            <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/70 flex items-start gap-2.5">
              <div className="w-7 h-7 rounded-xl bg-rose-100 dark:bg-rose-950/70 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0 mt-0.5">
                <Clock className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-black text-slate-900 dark:text-white">
                  {isAr ? 'في نفس اللحظة (الآن)' : 'Immédiatement (Maintenant)'}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed mt-0.5">
                  {insight.immediateAction}
                </p>
              </div>
            </div>

            <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/70 flex items-start gap-2.5">
              <div className="w-7 h-7 rounded-xl bg-sky-100 dark:bg-sky-950/70 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0 mt-0.5">
                <CalendarRange className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-black text-slate-900 dark:text-white">
                  {isAr ? 'على المدى المتوسط (هذا الأسبوع وبقية الشهر)' : 'À moyen terme (Cette semaine / Fin de mois)'}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed mt-0.5">
                  {insight.mediumTermAction}
                </p>
              </div>
            </div>

            <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/70 flex items-start gap-2.5">
              <div className="w-7 h-7 rounded-xl bg-emerald-100 dark:bg-emerald-950/70 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0 mt-0.5">
                <TrendingUp className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-black text-slate-900 dark:text-white">
                  {isAr ? 'على المدى البعيد (الدورات المالية القادمة)' : 'À long terme (Cycles suivants)'}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed mt-0.5">
                  {insight.longTermAction}
                </p>
              </div>
            </div>
          </div>

          {/* Course Correction Steps */}
          <div className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5">
            <p className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5">
              <Wrench className="w-3.5 h-3.5 text-teal-600 dark:text-emerald-400" />
              <span>{isAr ? 'كيف تصحح المسار؟' : 'Comment corriger la trajectoire ?'}</span>
            </p>
            <ul className="space-y-1">
              {insight.correctionSteps.map((step, idx) => (
                <li
                  key={idx}
                  className="text-xs text-slate-600 dark:text-slate-300 flex items-start gap-2 leading-relaxed"
                >
                  <span className="text-teal-600 dark:text-emerald-400 font-black mt-0.5">•</span>
                  <span>{step}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Smart Suggestions & Ideas */}
          <div className="p-3 rounded-2xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200/80 dark:border-amber-800/50 space-y-1.5">
            <p className="text-xs font-black text-amber-900 dark:text-amber-300 flex items-center gap-1.5">
              <Lightbulb className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span>{isAr ? 'مقترحات وأفكار ذكية' : 'Suggestions & idées pratiques'}</span>
            </p>
            <ul className="space-y-1">
              {insight.ideas.map((idea, idx) => (
                <li
                  key={idx}
                  className="text-xs text-amber-950/85 dark:text-amber-200/90 flex items-start gap-2 leading-relaxed"
                >
                  <span className="font-black">✦</span>
                  <span>{idea}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-950/60 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                stopSpeaking();
                onExecuteAction(insight.suggestedActionType, insight.expense);
              }}
              className={`flex-1 min-w-[165px] min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-black inline-flex items-center justify-center gap-1.5 shadow-sm transition-colors cursor-pointer ${palette.ctaClass}`}
            >
              <span>{insight.suggestedActionLabel}</span>
              <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
            </button>

            <button
              type="button"
              onClick={handleToggleVoice}
              className={`min-h-[42px] px-3 py-2 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                isSpeaking
                  ? 'bg-rose-600 border-rose-600 text-white'
                  : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
              }`}
            >
              {isSpeaking ? <Square className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              <span>{isSpeaking ? (isAr ? 'إيقاف' : 'Stop') : isAr ? 'استماع' : 'Écouter'}</span>
            </button>

            <button
              type="button"
              onClick={handleCloseCleanly}
              className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
            >
              {isAr ? 'فهمت' : 'Compris'}
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400 pt-0.5">
            <button
              type="button"
              onClick={() => {
                stopSpeaking();
                onOpenSettings();
              }}
              className="inline-flex items-center gap-1 hover:text-slate-800 dark:hover:text-slate-200 font-semibold cursor-pointer"
            >
              <Settings className="w-3 h-3" />
              <span>{isAr ? 'ضبط من الإعدادات' : 'Paramètres'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                stopSpeaking();
                onDisableAdvisor();
              }}
              className="inline-flex items-center gap-1 hover:text-rose-600 dark:hover:text-rose-400 font-semibold cursor-pointer"
            >
              <PowerOff className="w-3 h-3" />
              <span>{isAr ? 'إيقاف المستشار المتتبع' : 'Désactiver le conseiller'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
