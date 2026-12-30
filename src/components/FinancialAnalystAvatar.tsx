import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Mic, BrainCircuit, Volume2, VolumeX, MessageCircle, Radio } from 'lucide-react';
import { Language } from '../i18n/translations';
import { formatMAD } from '../utils/budgetUtils';
import { playTapSound, playSelectSound, playSuccessSound } from '../services/audioService';

export type AnalystAvatarState =
  | 'idle'
  | 'listening'
  | 'analyzing'
  | 'speaking'
  | 'alert'
  | 'celebrating';

interface FinancialAnalystAvatarProps {
  state: AnalystAvatarState;
  caption?: string;
  spokenChunk?: string;
  speechPulse?: number;
  remainingBalance: number;
  salary: number;
  lang: Language;
  isSpeaking?: boolean;
  autoSpeakEnabled?: boolean;
  voiceHint?: string | null;
  onQuickPrompt?: (promptText: string) => void;
  onToggleSpeak?: () => void;
  onToggleAutoSpeak?: () => void;
}

export const FinancialAnalystAvatar: React.FC<FinancialAnalystAvatarProps> = ({
  state,
  caption,
  spokenChunk,
  speechPulse = 0,
  remainingBalance,
  salary,
  lang,
  isSpeaking = false,
  autoSpeakEnabled = true,
  voiceHint,
  onQuickPrompt,
  onToggleSpeak,
  onToggleAutoSpeak,
}) => {
  const isAr = lang === 'ar';
  const [gesture, setGesture] = useState<'none' | 'nod' | 'celebrate' | 'crouch' | 'rub'>('none');
  const [gestureKey, setGestureKey] = useState<number>(0);
  const [localCaption, setLocalCaption] = useState<string | null>(null);
  const [pupilOffset, setPupilOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isPressed, setIsPressed] = useState(false);
  const [lipTick, setLipTick] = useState(0);

  const orbRef = useRef<HTMLDivElement>(null);
  const startRef = useRef<{ x: number; y: number; time: number; movedDist: number } | null>(null);
  const lastTapRef = useRef<number>(0);
  const longPressTimerRef = useRef<number | null>(null);
  const singleTapTimerRef = useRef<number | null>(null);
  const longPressFiredRef = useRef<boolean>(false);
  const resetTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (longPressTimerRef.current) window.clearTimeout(longPressTimerRef.current);
      if (singleTapTimerRef.current) window.clearTimeout(singleTapTimerRef.current);
      if (resetTimerRef.current) window.clearTimeout(resetTimerRef.current);
    };
  }, []);

  // Multi-frame conversational lip-sync timer while actively speaking (paired with external onboundary pulses)
  useEffect(() => {
    if (state !== 'speaking' && !isSpeaking) {
      setLipTick(0);
      return;
    }
    const id = window.setInterval(() => {
      setLipTick((prev) => (prev + 1) % 4);
    }, 155);
    return () => window.clearInterval(id);
  }, [state, isSpeaking]);

  const spentRatio = salary > 0 ? Math.max(0, Math.round(((salary - remainingBalance) / salary) * 100)) : 0;

  const fireTouchReaction = useCallback(
    (kind: 'tap' | 'double_tap' | 'long_press' | 'swipe_left' | 'swipe_right' | 'rub') => {
      if (resetTimerRef.current) window.clearTimeout(resetTimerRef.current);

      let reactionCaption = '';

      if (kind === 'double_tap') {
        playSuccessSound();
        setGesture('celebrate');
        reactionCaption = isAr
          ? `نسبة الاستهلاك الآن ${spentRatio}% والرصيد ${formatMAD(remainingBalance, lang)}، جاهز لتوجيهك خطوة بخطوة.`
          : `Consommation à ${spentRatio}%, solde ${formatMAD(remainingBalance, lang)}.`;
      } else if (kind === 'long_press') {
        playSelectSound();
        setGesture('nod');
        reactionCaption = isAr
          ? 'أفحص أظرفتك الآن: يمكنك طرح سؤال مفتوح أو اختيار اختبار QCM للحصول على تقرير تواصلي ومالي مفصل.'
          : 'Analyse prête : posez une question ouverte ou lancez le questionnaire QCM.';
      } else if (kind === 'swipe_left' || kind === 'swipe_right') {
        playSelectSound();
        setGesture('nod');
        reactionCaption = isAr
          ? 'أنا هنا معك خطوة بخطوة: جرب الضغط على أحد الاقتراحات أو حدثني مباشرة.'
          : 'Je suis à votre écoute : choisissez une piste ou écrivez-moi directement.';
      } else if (kind === 'rub') {
        playTapSound();
        setGesture('rub');
        reactionCaption = isAr
          ? 'يسعدني مرافقتك لتحقيق أفضل توازن مالي هذا الشهر.'
          : 'Ravi de vous accompagner pour optimiser votre mois financier.';
      } else {
        playTapSound();
        setGesture('nod');
        reactionCaption = isAr
          ? `الرصيد المتبقي الآن ${formatMAD(remainingBalance, lang)}. بماذا نبدأ التحليل؟`
          : `Solde restant : ${formatMAD(remainingBalance, lang)}. Par quoi commençons-nous ?`;
      }

      setLocalCaption(reactionCaption);
      setGestureKey((k) => k + 1);

      resetTimerRef.current = window.setTimeout(() => {
        setGesture('none');
        setLocalCaption(null);
      }, 4200);
    },
    [isAr, lang, remainingBalance, spentRatio]
  );

  const trackPupils = (clientX: number, clientY: number) => {
    const el = orbRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const dx = (clientX - (rect.left + rect.width / 2)) / Math.max(24, rect.width / 2);
    const dy = (clientY - (rect.top + rect.height / 2)) / Math.max(24, rect.height / 2);
    setPupilOffset({
      x: Math.max(-2.8, Math.min(2.8, dx * 2.8)),
      y: Math.max(-2.2, Math.min(2.2, dy * 2.2)),
    });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    setIsPressed(true);
    longPressFiredRef.current = false;
    startRef.current = { x: e.clientX, y: e.clientY, time: Date.now(), movedDist: 0 };
    trackPupils(e.clientX, e.clientY);

    if (longPressTimerRef.current) window.clearTimeout(longPressTimerRef.current);
    longPressTimerRef.current = window.setTimeout(() => {
      if (startRef.current && startRef.current.movedDist < 12) {
        longPressFiredRef.current = true;
        fireTouchReaction('long_press');
      }
    }, 450);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    trackPupils(e.clientX, e.clientY);
    if (!isPressed || !startRef.current) return;
    const dist = Math.hypot(e.clientX - startRef.current.x, e.clientY - startRef.current.y);
    startRef.current.movedDist = Math.max(startRef.current.movedDist, dist);
    if (dist > 12 && longPressTimerRef.current) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {}
    setIsPressed(false);
    if (longPressTimerRef.current) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    const start = startRef.current;
    startRef.current = null;
    if (!start || longPressFiredRef.current) return;

    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    const elapsed = Date.now() - start.time;

    if (Math.max(Math.abs(dx), Math.abs(dy)) >= 22 && elapsed < 520) {
      fireTouchReaction(dx >= 0 ? 'swipe_right' : 'swipe_left');
      return;
    }
    if (start.movedDist >= 16) {
      fireTouchReaction('rub');
      return;
    }
    const now = Date.now();
    if (now - lastTapRef.current < 260) {
      if (singleTapTimerRef.current) {
        window.clearTimeout(singleTapTimerRef.current);
        singleTapTimerRef.current = null;
      }
      lastTapRef.current = 0;
      fireTouchReaction('double_tap');
    } else {
      lastTapRef.current = now;
      singleTapTimerRef.current = window.setTimeout(() => {
        fireTouchReaction('tap');
      }, 265);
    }
  };

  const handlePointerLeave = () => {
    if (isPressed) return;
    setPupilOffset({ x: 0, y: 0 });
  };

  const handlePointerCancel = () => {
    setIsPressed(false);
    startRef.current = null;
    if (longPressTimerRef.current) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    setPupilOffset({ x: 0, y: 0 });
  };

  const activelySpeaking = state === 'speaking' || isSpeaking;
  const mouthFrame = (speechPulse + lipTick) % 4;

  const effectiveCaption =
    (activelySpeaking && spokenChunk) ||
    localCaption ||
    caption ||
    (state === 'analyzing'
      ? isAr
        ? 'أدقق الآن في أظرفة ميزانيتك وأحسب البدائل الأنسب بالدرهم...'
        : 'J’examine vos enveloppes et je calcule les meilleures options...'
      : state === 'listening'
      ? isAr
        ? 'أصغي إليك باهتمام — أكمل سؤالك أو اختيارك المالي.'
        : 'Je vous écoute attentivement — poursuivez votre question ou choix.'
      : activelySpeaking
      ? isAr
        ? 'أتحدث إليك الآن بالصوت والصورة حول قراءتي التحليلية المباشرة لأرقامك.'
        : 'Voici mon analyse parlée en direct basée sur vos chiffres réels.'
      : state === 'alert'
      ? isAr
        ? 'رصدت ضغطاً في بعض الأظرفة — دعنا نضع خطة حماية متزنة معاً.'
        : 'J’ai repéré une tension sur certaines enveloppes — sécurisons cela ensemble.'
      : isAr
      ? `تحليل مباشر: رصيدك المتاح حالياً ${formatMAD(remainingBalance, lang)}.`
      : `Analyse en direct : solde disponible ${formatMAD(remainingBalance, lang)}.`);

  const stateMetaMap = {
    idle: {
      labelAr: 'محلل مالي متفرغ لك',
      labelFr: 'Analyste disponible',
      Icon: MessageCircle,
      ringColor: '#14B8A6',
    },
    listening: {
      labelAr: 'يستمع لسؤالك',
      labelFr: 'À l’écoute',
      Icon: Mic,
      ringColor: '#0EA5E9',
    },
    analyzing: {
      labelAr: 'يحلل البيانات',
      labelFr: 'Analyse en cours',
      Icon: BrainCircuit,
      ringColor: '#F59E0B',
    },
    speaking: {
      labelAr: 'يتحدث بالصوت والصورة',
      labelFr: 'Parle en direct',
      Icon: Radio,
      ringColor: '#10B981',
    },
    alert: {
      labelAr: 'تنبيه مالي وقائي',
      labelFr: 'Vigilance',
      Icon: BrainCircuit,
      ringColor: '#F43F5E',
    },
    celebrating: {
      labelAr: 'مؤشر إيجابي',
      labelFr: 'Tendance positive',
      Icon: BrainCircuit,
      ringColor: '#10B981',
    },
  };
  const stateMeta = stateMetaMap[activelySpeaking ? 'speaking' : state] || stateMetaMap.idle;

  const StateIcon = stateMeta.Icon;

  const animClass =
    gesture === 'nod'
      ? 'avatar-gesture-nod'
      : gesture === 'celebrate'
      ? 'avatar-gesture-celebrate'
      : gesture === 'crouch'
      ? 'avatar-gesture-crouch'
      : gesture === 'rub'
      ? 'avatar-gesture-rub'
      : '';

  return (
    <div className="px-4 py-3 bg-slate-900/95 border-b border-slate-800 text-white flex flex-col sm:flex-row sm:items-center gap-3.5 shrink-0">
      {/* Interactive Audio-Visual Senior Financial Analyst Studio Portrait */}
      <div className="flex items-center gap-3.5 flex-1 min-w-0">
        <div
          ref={orbRef}
          role="button"
          tabIndex={0}
          aria-label={isAr ? 'المحلل المالي التفاعلي — المس للتفاعل والتحدث' : 'Analyste financier interactif'}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerCancel}
          onPointerLeave={handlePointerLeave}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              fireTouchReaction('tap');
            }
          }}
          className={`relative w-20 h-20 sm:w-24 sm:h-24 rounded-2xl shrink-0 touch-none select-none cursor-grab active:cursor-grabbing border-2 transition-transform duration-150 bg-gradient-to-b from-[#0F2A36] to-[#08151E] overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
            isPressed ? 'scale-95' : 'hover:scale-[1.03]'
          }`}
          style={{ borderColor: stateMeta.ringColor }}
        >
          {/* Animated Studio Sound Halo while talking */}
          {activelySpeaking && (
            <div
              className="absolute inset-1 rounded-xl border border-emerald-400/50 pointer-events-none avatar-audio-halo"
              aria-hidden="true"
            />
          )}

          <div key={gestureKey} className={`w-full h-full ${animClass}`}>
            <svg viewBox="0 0 120 120" className="w-full h-full pointer-events-none" xmlns="http://www.w3.org/2000/svg">
              {/* Subtle Executive Studio Backdrop */}
              <circle cx="60" cy="58" r="49" fill={stateMeta.ringColor} opacity={activelySpeaking ? '0.2' : '0.13'} />

              {/* Executive Navy/Teal Blazer + Crisp Shirt + Emerald Tie */}
              <path d="M20 120 C20 88, 38 78, 60 78 C82 78, 100 88, 100 120 Z" fill="#0B2D39" />
              <polygon points="53,80 60,96 67,80" fill="#F8FAFC" />
              <polygon points="60,84 55.5,99 60,115 64.5,99" fill="#10B981" />
              {/* Gold Lapel Pin */}
              <circle cx="43" cy="96" r="2.2" fill="#FBBF24" />

              {/* Gesturing Analyst Presenter Hand when talking */}
              <g className={activelySpeaking ? 'avatar-speak-hand' : ''}>
                <path
                  d="M84 114 C86 105, 92 98, 97 101 C100 103, 98 112, 92 118 Z"
                  fill={activelySpeaking ? '#F3C396' : '#0E3947'}
                  opacity={activelySpeaking ? '0.96' : '0.4'}
                />
                {activelySpeaking && (
                  <path
                    d="M90 105 L95 97"
                    stroke="#F3C396"
                    strokeWidth="3.2"
                    strokeLinecap="round"
                  />
                )}
              </g>

              {/* Head Group (subtle presenter head nod & sway while speaking) */}
              <g className={activelySpeaking ? 'avatar-speak-head' : ''}>
                {/* Neck */}
                <rect x="53.5" y="70" width="13" height="12" rx="4" fill="#F3C396" />

                {/* Face */}
                <circle cx="60" cy="52" r="23" fill="#FADAB8" />

                {/* Ears */}
                <circle cx="37" cy="53" r="3.4" fill="#F3C396" />
                <circle cx="83" cy="53" r="3.4" fill="#F3C396" />

                {/* Distinguished Hair with neat silver-slate temples */}
                <path
                  d="M37 48 C37 29, 49 22, 60 22 C71 22, 83 29, 83 48 C80 38, 73 30, 60 30 C47 30, 40 38, 37 48 Z"
                  fill="#1E293B"
                />

                {/* Jaw + Beard Group (subtle articulation while talking) */}
                <g className={activelySpeaking ? 'avatar-speaking-jaw' : ''}>
                  <path
                    d="M42 57 Q60 79 78 57 Q74 73 60 75 Q46 73 42 57 Z"
                    fill="#1E293B"
                    opacity="0.2"
                  />

                  {/* Multi-Shape Dynamic Mouth: Real Syllable Lip-Sync */}
                  {activelySpeaking ? (
                    mouthFrame === 0 ? (
                      <g>
                        <ellipse cx="60" cy="63.8" rx="5.5" ry="4.1" fill="#4C1D24" />
                        <path d="M56 61.5 Q60 62.6 64 61.5" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" fill="none" />
                        <ellipse cx="60" cy="66.2" rx="3" ry="1.4" fill="#FB7185" />
                      </g>
                    ) : mouthFrame === 1 ? (
                      <g>
                        <ellipse cx="60" cy="63.5" rx="6.4" ry="2.2" fill="#4C1D24" />
                        <line x1="55.5" y1="62.7" x2="64.5" y2="62.7" stroke="#FFFFFF" strokeWidth="1.2" strokeLinecap="round" />
                      </g>
                    ) : mouthFrame === 2 ? (
                      <g>
                        <ellipse cx="60" cy="64" rx="3.9" ry="3.4" fill="#4C1D24" />
                        <ellipse cx="60" cy="65.7" rx="2.1" ry="1.1" fill="#FB7185" />
                      </g>
                    ) : (
                      <path d="M54.5 63.5 Q60 65.2 65.5 63.5" stroke="#0F172A" strokeWidth="2.2" fill="none" strokeLinecap="round" />
                    )
                  ) : state === 'listening' ? (
                    <path d="M54 63 Q60 65.5 66 63" stroke="#0F172A" strokeWidth="2.2" fill="none" strokeLinecap="round" />
                  ) : state === 'analyzing' ? (
                    <line x1="54" y1="63.5" x2="66" y2="63" stroke="#0F172A" strokeWidth="2.2" strokeLinecap="round" />
                  ) : (
                    <path d="M53 62 Q60 67.5 67 62" stroke="#0F172A" strokeWidth="2.3" fill="none" strokeLinecap="round" />
                  )}
                </g>

                {/* Analyst Headset Microphone Boom */}
                <path d="M36 47 C34 54, 36 62, 44 64 L52 65" fill="none" stroke="#38BDF8" strokeWidth="2.1" strokeLinecap="round" />
                <rect x="33.5" y="44" width="4.5" height="9" rx="2" fill="#0F172A" stroke="#38BDF8" strokeWidth="1.2" />
                <circle cx="53" cy="65" r="2.2" fill={activelySpeaking ? '#34D399' : '#10B981'} />

                {/* Smart Rectangular Analyst Glasses */}
                <g stroke="#CBD5E1" strokeWidth="1.8" fill="rgba(56,189,248,0.12)">
                  <rect x="43" y="43.5" width="14" height="10" rx="2.8" />
                  <rect x="63" y="43.5" width="14" height="10" rx="2.8" />
                  <line x1="57" y1="48" x2="63" y2="48" stroke="#CBD5E1" />
                </g>

                {/* Expressive Eyes with Pupil Tracking + Blink */}
                <g className="avatar-eye-blink">
                  <circle cx={50 + pupilOffset.x} cy={48.5 + pupilOffset.y} r="2.5" fill="#0F172A" />
                  <circle cx={70 + pupilOffset.x} cy={48.5 + pupilOffset.y} r="2.5" fill="#0F172A" />
                  <circle cx={50.9 + pupilOffset.x} cy={47.6 + pupilOffset.y} r="0.9" fill="#FFFFFF" />
                  <circle cx={70.9 + pupilOffset.x} cy={47.6 + pupilOffset.y} r="0.9" fill="#FFFFFF" />
                </g>

                {/* Eyebrows responding cleanly to state & speech emphasis */}
                {state === 'analyzing' ? (
                  <g stroke="#1E293B" strokeWidth="2" strokeLinecap="round">
                    <path d="M44 40.5 L55 42" />
                    <path d="M65 42 L76 40.5" />
                  </g>
                ) : state === 'alert' && !activelySpeaking ? (
                  <g stroke="#1E293B" strokeWidth="2.1" strokeLinecap="round">
                    <path d="M44 42 L55 39.5" />
                    <path d="M76 42 L65 39.5" />
                  </g>
                ) : activelySpeaking && mouthFrame === 0 ? (
                  <g stroke="#1E293B" strokeWidth="2" strokeLinecap="round">
                    <path d="M44 39 Q50 36 55 39" fill="none" />
                    <path d="M65 39 Q70 36 76 39" fill="none" />
                  </g>
                ) : (
                  <g stroke="#1E293B" strokeWidth="2" strokeLinecap="round">
                    <path d="M44 40 Q50 37.5 55 40" fill="none" />
                    <path d="M65 40 Q70 37.5 76 40" fill="none" />
                  </g>
                )}
              </g>
            </svg>
          </div>
        </div>

        {/* Live Audio-Visual Analyst Subtitle Caption */}
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
            <StateIcon className="w-3.5 h-3.5 shrink-0" style={{ color: stateMeta.ringColor }} />
            <span style={{ color: stateMeta.ringColor }}>
              {isAr ? stateMeta.labelAr : stateMeta.labelFr}
            </span>
            {(activelySpeaking || state === 'listening') && (
              <span className="inline-flex items-end gap-0.5 h-3 ms-1" aria-hidden="true">
                <span className="w-0.5 h-2 bg-emerald-400 rounded-full analyst-wave-bar" />
                <span className="w-0.5 h-3 bg-sky-400 rounded-full analyst-wave-bar" style={{ animationDelay: '0.12s' }} />
                <span className="w-0.5 h-2.5 bg-teal-300 rounded-full analyst-wave-bar" style={{ animationDelay: '0.24s' }} />
                <span className="w-0.5 h-3 bg-emerald-400 rounded-full analyst-wave-bar" style={{ animationDelay: '0.36s' }} />
              </span>
            )}
          </div>

          <p
            className={`text-xs sm:text-[13px] leading-snug line-clamp-2 ${
              activelySpeaking ? 'text-emerald-100 font-semibold' : 'text-slate-100'
            }`}
          >
            {activelySpeaking ? `« ${effectiveCaption} »` : effectiveCaption}
          </p>

          {voiceHint && (
            <p className="text-[10px] text-amber-300 font-medium leading-tight">
              {voiceHint}
            </p>
          )}
        </div>
      </div>

      {/* Direct Audio + Advisor Action Controls */}
      <div className="flex flex-wrap items-center gap-1.5 shrink-0 self-start sm:self-center">
        {onToggleSpeak && (
          <button
            type="button"
            onClick={() => {
              playTapSound();
              onToggleSpeak();
            }}
            className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold whitespace-nowrap inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              activelySpeaking
                ? 'bg-rose-500/20 hover:bg-rose-500/30 border-rose-400/50 text-rose-200'
                : 'bg-emerald-500/20 hover:bg-emerald-500/30 border-emerald-400/50 text-emerald-200'
            }`}
          >
            {activelySpeaking ? <VolumeX className="w-3.5 h-3.5 shrink-0" /> : <Volume2 className="w-3.5 h-3.5 shrink-0" />}
            <span>
              {activelySpeaking
                ? isAr
                  ? 'إيقاف الصوت'
                  : 'Arrêter'
                : isAr
                ? 'تحدث بالصوت'
                : 'Parler'}
            </span>
          </button>
        )}

        {onToggleAutoSpeak && (
          <button
            type="button"
            onClick={() => {
              playTapSound();
              onToggleAutoSpeak();
            }}
            title={
              isAr
                ? 'تفعيل أو كتم القراءة الصوتية التلقائية عند كل رد'
                : 'Activer ou couper la voix automatique'
            }
            className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-bold whitespace-nowrap inline-flex items-center gap-1 cursor-pointer transition-colors ${
              autoSpeakEnabled
                ? 'bg-teal-500/20 hover:bg-teal-500/30 border-teal-400/40 text-teal-200'
                : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-400'
            }`}
          >
            {autoSpeakEnabled ? <Volume2 className="w-3 h-3 shrink-0" /> : <VolumeX className="w-3 h-3 shrink-0" />}
            <span>
              {autoSpeakEnabled
                ? isAr
                  ? 'صوت تلقائي'
                  : 'Voix auto'
                : isAr
                ? 'صامت'
                : 'Muet'}
            </span>
          </button>
        )}

        {onQuickPrompt && (
          <button
            type="button"
            onClick={() => {
              playTapSound();
              onQuickPrompt(
                isAr
                  ? 'أخي المحلل، قيّم لي وضعي المالي اليومي واقترح أهم أولوية الآن.'
                  : 'Évaluez ma situation financière du jour et donnez-moi la priorité immédiate.'
              );
            }}
            className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/18 border border-white/15 text-xs font-bold text-emerald-300 whitespace-nowrap cursor-pointer transition-colors"
          >
            {isAr ? 'استشارة فورية' : 'Avis immédiat'}
          </button>
        )}
      </div>
    </div>
  );
};
