import React, { useEffect, useState } from 'react';
import { Shield, AlertTriangle, Trophy, ThumbsUp, Volume2, VolumeX } from 'lucide-react';
import { Language } from '../i18n/translations';
import { speakText, stopSpeaking, playTapSound } from '../services/audioService';

interface FinancialStatusMascotProps {
  salary: number;
  totalSpent: number;
  remainingCash: number;
  daysRemaining?: number;
  onOpenForecast?: () => void;
  lang: Language;
}

export const FinancialStatusMascot: React.FC<FinancialStatusMascotProps> = ({
  salary,
  remainingCash,
  daysRemaining = 10,
  onOpenForecast,
  lang,
}) => {
  const [isSpeakingStatus, setIsSpeakingStatus] = useState(false);

  useEffect(() => {
    return () => {
      stopSpeaking();
    };
  }, []);

  const soldeRatio = salary > 0 ? (remainingCash / salary) * 100 : 0;

  // Determine financial mood
  type FinancialMood = 'champion' | 'balanced' | 'cautious' | 'alert';

  let mood: FinancialMood = 'champion';
  if (remainingCash <= 0 || soldeRatio < 5) {
    mood = 'alert';
  } else if (soldeRatio < 18) {
    mood = 'cautious';
  } else if (soldeRatio < 40) {
    mood = 'balanced';
  } else {
    mood = 'champion';
  }

  // Mascot visual & textual configurations
  const moodConfig = {
    champion: {
      titleAr: 'ما شاء الله! وضعية مالية ذهبية وفائض ممتاز 👑',
      titleFr: 'Excellente maîtrise financière & surplus préservé 👑',
      speechAr: 'تبارك الله عليك أخي فهد! الرصيد في أمان تام، ونسبة التوفير محمية. استمر بهاد الانضباط الملكي!',
      speechFr: 'Bravo Fahd ! Vos enveloppes sont parfaitement équilibrées et votre réserve d’épargne est intacte !',
      badgeColor: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-400/40',
      bgColor: 'from-emerald-500/10 via-teal-500/5 to-transparent',
      borderColor: 'border-emerald-300 dark:border-emerald-800/60',
      statusLabelAr: 'ممتاز وآمن',
      statusLabelFr: 'Optimal',
      icon: <Trophy className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
      accentColor: '#10b981',
    },
    balanced: {
      titleAr: 'وتيرة متوازنة وصرف منضبط 🌟',
      titleFr: 'Rythme régulier et dépenses sous contrôle 🌟',
      speechAr: 'كلشي غادي مزيان يا فهد! المصاريف متوازنة مع الأيام، حافظ على هذا الإيقاع حتى نهاية الشهر.',
      speechFr: 'Très bon rythme Fahd ! Vos dépenses restent fidèles à vos prévisions mensuelles.',
      badgeColor: 'bg-teal-500/15 text-teal-700 dark:text-teal-300 border-teal-400/40',
      bgColor: 'from-teal-500/10 via-emerald-500/5 to-transparent',
      borderColor: 'border-teal-300 dark:border-teal-800/60',
      statusLabelAr: 'متوازن ومطمئن',
      statusLabelFr: 'Équilibré',
      icon: <ThumbsUp className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
      accentColor: '#14b8a6',
    },
    cautious: {
      titleAr: 'اقتراب من سقف الشهر.. خفف الوتيرة 🧐',
      titleFr: 'Vigilance de fin de mois : modérez les extras 🧐',
      speechAr: 'رد البال أخي فهد! باقي شوية لأيام الصالير، ركز على الأساسيات فقط وخفف من كماليات القهوة والخرجات.',
      speechFr: 'Attention Fahd ! Fin de mois en vue : donnez la priorité stricte à vos enveloppes de base.',
      badgeColor: 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-400/40',
      bgColor: 'from-amber-500/10 via-orange-500/5 to-transparent',
      borderColor: 'border-amber-300 dark:border-amber-800/60',
      statusLabelAr: 'تنبيه يقظة',
      statusLabelFr: 'Vigilance',
      icon: <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />,
      accentColor: '#f59e0b',
    },
    alert: {
      titleAr: 'ضغط على الميزانية.. الحل بيدك وسهل 💪',
      titleFr: 'Tension sur le solde : plan d’action immédiat 💪',
      speechAr: 'ما تخلعش يا فهد! الحل بسيط: جمد نفقات الرفاهية فوراً ودير تسوية للأظرفة وغادي تدوز بسلام.',
      speechFr: 'Pas d’inquiétude Fahd ! Gel immédiat des loisirs et régularisation des enveloppes pour sécuriser le mois.',
      badgeColor: 'bg-rose-500/15 text-rose-800 dark:text-rose-300 border-rose-400/40',
      bgColor: 'from-rose-500/10 via-red-500/5 to-transparent',
      borderColor: 'border-rose-300 dark:border-rose-800/60',
      statusLabelAr: 'تجميد الكماليات',
      statusLabelFr: 'Plan d’urgence',
      icon: <Shield className="w-4 h-4 text-rose-600 dark:text-rose-400" />,
      accentColor: '#f43f5e',
    },
  }[mood];

  return (
    <div
      onClick={onOpenForecast}
      className={`relative overflow-hidden rounded-3xl p-4 sm:p-5 border bg-gradient-to-r ${moodConfig.bgColor} ${moodConfig.borderColor} bg-white dark:bg-neutral-900 shadow-sm transition-all hover:shadow-md cursor-pointer group`}
      title={lang === 'ar' ? 'اضغط لعرض الميزانية المتوقعة والخيارات الذكية' : 'Cliquez pour ouvrir le prévisionnel budgétaire'}
    >
      <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4 sm:gap-5">
        {/* Animated Custom Character Illustration (Fahd Smart Mascot) */}
        <div className="relative shrink-0 flex items-center justify-center">
          <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-3xl bg-neutral-100 dark:bg-neutral-800/80 p-2 flex items-center justify-center border border-neutral-200 dark:border-neutral-700 shadow-inner group-hover:scale-105 transition-transform duration-300">
            {/* SVG Illustration that responds to financial status */}
            <svg
              viewBox="0 0 120 120"
              className="w-full h-full drop-shadow-sm select-none"
              xmlns="http://www.w3.org/2000/svg"
            >
              {/* Soft background aura */}
              <circle cx="60" cy="60" r="50" fill={moodConfig.accentColor} opacity="0.15" />

              {/* Character Torso with Royal Blazer/Shirt */}
              <path
                d="M30 115 C30 90, 42 82, 60 82 C78 82, 90 90, 90 115 Z"
                fill={mood === 'alert' ? '#475569' : '#0f766e'}
              />
              {/* Collar / Tie */}
              <polygon points="60,83 54,95 60,110 66,95" fill="#f59e0b" />
              <polygon points="56,83 60,88 64,83" fill="#ffffff" />

              {/* Head / Face */}
              <circle cx="60" cy="54" r="26" fill="#fed7aa" />

              {/* Hair */}
              <path
                d="M36 48 C36 32, 50 24, 60 24 C70 24, 84 32, 84 48 C84 40, 78 30, 60 30 C42 30, 36 40, 36 48 Z"
                fill="#1e293b"
              />

              {/* Crown / Cap depending on status */}
              {mood === 'champion' && (
                <g>
                  <polygon
                    points="45,24 50,12 60,20 70,12 75,24"
                    fill="#fbbf24"
                    stroke="#d97706"
                    strokeWidth="1.5"
                  />
                  <circle cx="50" cy="12" r="2" fill="#ef4444" />
                  <circle cx="60" cy="20" r="2" fill="#10b981" />
                  <circle cx="70" cy="12" r="2" fill="#3b82f6" />
                </g>
              )}

              {/* Eyes & Eyebrows depending on mood */}
              {mood === 'champion' && (
                <g>
                  {/* Winking happy eyes */}
                  <path d="M46 50 Q51 46 56 50" stroke="#1e293b" strokeWidth="2.5" fill="none" strokeLinecap="round" />
                  <circle cx="68" cy="50" r="3.5" fill="#1e293b" />
                  <circle cx="69.5" cy="48.5" r="1.2" fill="#ffffff" />
                  {/* Eyebrows */}
                  <path d="M45 44 Q51 41 57 44" stroke="#1e293b" strokeWidth="2" fill="none" strokeLinecap="round" />
                  <path d="M63 43 Q69 40 75 43" stroke="#1e293b" strokeWidth="2" fill="none" strokeLinecap="round" />
                  {/* Cheerful wide smile */}
                  <path d="M48 64 Q60 76 72 64" stroke="#1e293b" strokeWidth="2.5" fill="#ef4444" />
                  {/* Rosy cheeks */}
                  <circle cx="43" cy="58" r="4" fill="#fb7185" opacity="0.5" />
                  <circle cx="77" cy="58" r="4" fill="#fb7185" opacity="0.5" />
                </g>
              )}

              {mood === 'balanced' && (
                <g>
                  {/* Friendly smiling eyes */}
                  <circle cx="51" cy="50" r="3.5" fill="#1e293b" />
                  <circle cx="69" cy="50" r="3.5" fill="#1e293b" />
                  <circle cx="52.5" cy="48.5" r="1.2" fill="#ffffff" />
                  <circle cx="70.5" cy="48.5" r="1.2" fill="#ffffff" />
                  {/* Smile */}
                  <path d="M51 64 Q60 72 69 64" stroke="#1e293b" strokeWidth="2.5" fill="none" strokeLinecap="round" />
                  {/* Cheeks */}
                  <circle cx="44" cy="57" r="3.5" fill="#fb7185" opacity="0.4" />
                  <circle cx="76" cy="57" r="3.5" fill="#fb7185" opacity="0.4" />
                </g>
              )}

              {mood === 'cautious' && (
                <g>
                  {/* Inquisitive raised eyebrow & calculating look */}
                  <ellipse cx="51" cy="51" rx="3.5" ry="4" fill="#1e293b" />
                  <ellipse cx="69" cy="51" rx="3.5" ry="4" fill="#1e293b" />
                  {/* Raised one eyebrow, flat other */}
                  <path d="M46 44 L56 46" stroke="#1e293b" strokeWidth="2" strokeLinecap="round" />
                  <path d="M64 42 Q70 38 76 43" stroke="#1e293b" strokeWidth="2" fill="none" strokeLinecap="round" />
                  {/* Thoughtful wavy mouth */}
                  <path d="M52 65 Q58 63 64 66" stroke="#1e293b" strokeWidth="2.5" fill="none" strokeLinecap="round" />
                </g>
              )}

              {mood === 'alert' && (
                <g>
                  {/* Determined & focused eyes */}
                  <circle cx="51" cy="52" r="3.5" fill="#1e293b" />
                  <circle cx="69" cy="52" r="3.5" fill="#1e293b" />
                  {/* Determined eyebrows */}
                  <path d="M46 46 L56 49" stroke="#1e293b" strokeWidth="2.5" strokeLinecap="round" />
                  <path d="M74 46 L64 49" stroke="#1e293b" strokeWidth="2.5" strokeLinecap="round" />
                  {/* Firm straight mouth with grit */}
                  <line x1="51" y1="66" x2="69" y2="66" stroke="#1e293b" strokeWidth="2.5" strokeLinecap="round" />
                  {/* Little sweat drop */}
                  <path d="M78 40 Q80 43 78 46 Q76 43 78 40" fill="#38bdf8" />
                </g>
              )}

              {/* Hand Gestures (Thumbs up or holding shield/coin) */}
              {mood === 'champion' && (
                <g transform="translate(85, 75)">
                  {/* Hand giving big Thumbs Up */}
                  <circle cx="8" cy="12" r="7" fill="#fed7aa" />
                  <path d="M8 7 L8 0 A3 3 0 0 1 14 0 L14 7 Z" fill="#fed7aa" />
                  {/* Sparkle icon */}
                  <polygon points="18,0 20,4 24,5 20,7 18,12 16,7 12,5 16,4" fill="#fbbf24" />
                </g>
              )}

              {mood === 'alert' && (
                <g transform="translate(10, 75)">
                  {/* Protective Shield */}
                  <path
                    d="M12 2 L22 6 L22 16 C22 22 12 26 12 26 C12 26 2 22 2 16 L2 6 Z"
                    fill="#f43f5e"
                    stroke="#ffffff"
                    strokeWidth="1.5"
                  />
                  <line x1="12" y1="8" x2="12" y2="18" stroke="#ffffff" strokeWidth="1.5" strokeLinecap="round" />
                </g>
              )}
            </svg>
          </div>

          {/* Quick status badge below avatar */}
          <span className="absolute -bottom-2 px-2.5 py-0.5 rounded-xl text-[10px] font-black tracking-wide font-mono shadow-xs border bg-white dark:bg-neutral-800 flex items-center gap-1">
            <span>{lang === 'ar' ? moodConfig.statusLabelAr : moodConfig.statusLabelFr}</span>
          </span>
        </div>

        {/* Speech Bubble & Financial Assessment */}
        <div className="flex-1 text-right rtl:text-right ltr:text-left">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
            <div className="flex items-center gap-2">
              <span className="text-xs sm:text-sm font-black text-neutral-900 dark:text-white flex items-center gap-1.5">
                <span>{moodConfig.icon}</span>
                <span>{lang === 'ar' ? moodConfig.titleAr : moodConfig.titleFr}</span>
              </span>
            </div>

            <span className="text-[11px] font-mono tabular-nums font-bold bg-white/70 dark:bg-neutral-800 px-2 py-0.5 rounded-md border border-neutral-200 dark:border-neutral-700 text-neutral-800 dark:text-neutral-200">
              {remainingCash < 0
                ? lang === 'ar'
                  ? 'عجز مالي'
                  : 'Déficit'
                : `${Math.max(0, Math.min(100, soldeRatio)).toFixed(0)}% ${
                    lang === 'ar' ? 'رصيد متبقي' : 'restant'
                  }`}
            </span>
          </div>

          {/* Dialog Bubble */}
          <div className="mt-2 p-3 sm:p-3.5 rounded-2xl bg-white/80 dark:bg-neutral-800/90 border border-neutral-200/80 dark:border-neutral-700/80 shadow-2xs relative">
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs sm:text-[13px] text-neutral-700 dark:text-neutral-200 font-medium leading-relaxed flex-1">
                «{lang === 'ar' ? moodConfig.speechAr : moodConfig.speechFr}»
              </p>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  playTapSound();
                  if (isSpeakingStatus) {
                    stopSpeaking();
                    setIsSpeakingStatus(false);
                  } else {
                    setIsSpeakingStatus(true);
                    const speechText = lang === 'ar'
                      ? `${moodConfig.titleAr}. ${moodConfig.speechAr}`
                      : `${moodConfig.titleFr}. ${moodConfig.speechFr}`;
                    speakText(speechText, lang, () => setIsSpeakingStatus(false));
                  }
                }}
                className={`p-1.5 rounded-xl border transition-all shrink-0 cursor-pointer ${
                  isSpeakingStatus
                    ? 'bg-rose-600 text-white border-rose-600'
                    : 'bg-white dark:bg-neutral-800 text-neutral-500 hover:text-neutral-900 dark:hover:text-white border-neutral-200 dark:border-neutral-700 shadow-2xs'
                }`}
                title={isSpeakingStatus ? (lang === 'ar' ? 'إيقاف الصوت' : 'Arrêter') : (lang === 'ar' ? 'استمع صوتياً' : 'Écouter')}
              >
                {isSpeakingStatus ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
            </div>

            <div className="mt-2.5 pt-2 border-t border-neutral-100 dark:border-neutral-700/60 flex items-center justify-between text-[11px] text-neutral-500">
              <span className="flex items-center gap-1">
                <span>🔮</span>
                <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                  {lang === 'ar'
                    ? `ميزانية الأيام المتبقية (${daysRemaining} يوم): اضغط لفتح التوقع الذكي`
                    : `Budget prévisionnel (${daysRemaining}j) : Cliquez pour analyser`}
                </span>
              </span>

              <span className="text-[10px] text-neutral-400 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors font-bold">
                {lang === 'ar' ? 'التفاصيل والخيارات ⬅' : 'Détails ➔'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
