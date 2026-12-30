import React, { useState } from 'react';
import { Volume2 } from 'lucide-react';
import { MonthBudget } from '../types/budget';
import { Language } from '../i18n/translations';
import { formatMAD, calculateTotalSpent, getBudgetTotalResources } from '../utils/budgetUtils';
import { playTapSound, speakText } from '../services/audioService';

interface LiteFinancialAvatarProps {
  currentBudget: MonthBudget;
  lang: Language;
}

export const LiteFinancialAvatar: React.FC<LiteFinancialAvatarProps> = ({ currentBudget, lang }) => {
  const salary = getBudgetTotalResources(currentBudget) || 1;
  const totalSpent = calculateTotalSpent(currentBudget.expenses);
  const solde = salary - totalSpent;
  const ratio = Math.round((totalSpent / salary) * 100);

  const [tipIndex, setTipIndex] = useState(0);

  // Determine avatar mood & persona
  let mood: 'thriving' | 'balanced' | 'warning' = 'thriving';
  let emoji = '👑';
  let titleAr = 'فهد المرتاح الرابح';
  let titleFr = 'Fahd Épanoui & Gagnant';
  let badgeColor = 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700';
  let avatarGradient = 'from-emerald-500 via-teal-600 to-emerald-700';
  let avatarFace = '😊';

  if (solde < 0 || ratio > 95) {
    mood = 'warning';
    emoji = '🚨';
    avatarFace = '🧐';
    titleAr = 'فهد الحازم المتيقظ';
    titleFr = 'Fahd Vigilant & Stratège';
    badgeColor = 'bg-rose-500/20 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-700';
    avatarGradient = 'from-rose-500 via-amber-600 to-rose-700';
  } else if (ratio > 75 || solde < salary * 0.2) {
    mood = 'balanced';
    emoji = '⚖️';
    avatarFace = '🤓';
    titleAr = 'فهد المحاسب الذكي';
    titleFr = 'Fahd Gestionnaire Précis';
    badgeColor = 'bg-amber-500/20 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-700';
    avatarGradient = 'from-amber-500 via-teal-600 to-emerald-600';
  }

  const tipsAr = {
    thriving: [
      `تبارك الله عليك أخي فهد! رصيدك المتبقي ممتاز (${formatMAD(solde, 'ar')}). استمر في ضبط مصاريفك وخصص جزءاً لشياطة الأهداف.`,
      `وضعية مالية ممتازة يا فهد! نفقاتك تحت السيطرة، وكل درهم توفره اليوم هو أمان لغدك.`,
      `أنت في الطريق الصحيح لتحقيق فائض واعد هذا الشهر إن شاء الله يا أخي فهد!`,
    ],
    balanced: [
      `أخي فهد، صرفت ${ratio}% من الميزانية. الرصيد المتبقي ${formatMAD(solde, 'ar')}. حافظ على وتيرة متزنة لتصل لآخر الشهر بارتياح.`,
      `فهد العزيز، ركز هذا الأسبوع على التغذية الضرورية وأجل أي شراء كمالي لضمان توازن الرصيد.`,
      `حساباتك مضبوطة يا فهد، درهم الوقاية خير من قنطار دين!`,
    ],
    warning: [
      `انتبه أخي فهد! تم استهلاك ${ratio}% من الأجرة. جمد الكماليات فوراً وركز فقط على الأكل والفواتير الأساسية.`,
      `يا فهد، الرصيد المتاح يحتاج حماية عاجلة. استخدم خيار تسوية الرصيد ووزع ما تبقى بحكمة شديدة.`,
      `لا تقلق يا فهد، بالانضباط وحصر الصرف اليومي سنتجاوز ضغط نهاية الشهر بسلام!`,
    ],
  };

  const tipsFr = {
    thriving: [
      `Bravo frère Fahd ! Ton solde restant est excellent (${formatMAD(solde, 'fr')}). Continue comme ça !`,
      `Situation financière au top Fahd ! Chaque dirham économisé aujourd'hui renforce ton avenir.`,
    ],
    balanced: [
      `Fahd, tu as consommé ${ratio}% du budget. Reste vigilant sur les dépenses quotidiennes pour finir le mois à l'aise.`,
      `Garde ce rythme équilibré, priorise l'essentiel cette semaine.`,
    ],
    warning: [
      `Attention frère Fahd ! Le budget est sous tension (${ratio}% consommé). Gèle les extras et concentre-toi sur l'essentiel.`,
      `Protège le reste en poche et régularise tes enveloppes avec sagesse.`,
    ],
  };

  const currentTipList = lang === 'ar' ? tipsAr[mood] : tipsFr[mood];
  const activeMessage = currentTipList[tipIndex % currentTipList.length];

  const handleNextTip = () => {
    playTapSound();
    setTipIndex((prev) => prev + 1);
  };

  const handleSpeak = (e: React.MouseEvent) => {
    e.stopPropagation();
    playTapSound();
    speakText(activeMessage, lang);
  };

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={handleNextTip}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleNextTip();
        }
      }}
      className="bg-white dark:bg-[#111827] rounded-2xl p-3 sm:p-3.5 border border-slate-200 dark:border-slate-800 shadow-xs cursor-pointer hover:border-emerald-300 dark:hover:border-emerald-700 transition-all select-none"
    >
      <div className="flex items-center gap-3">
        {/* Dynamic Avatar Circle */}
        <div className="relative shrink-0">
          <div
            className={`w-12 h-12 rounded-2xl bg-gradient-to-tr ${avatarGradient} text-white flex items-center justify-center text-xl font-bold shadow-md shadow-emerald-600/10 ring-2 ring-white dark:ring-slate-800`}
          >
            <span>{avatarFace}</span>
          </div>
          <span className="absolute -top-1 -right-1 text-xs" aria-hidden="true">
            {emoji}
          </span>
        </div>

        {/* Text Speech Bubble */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-1.5 mb-0.5">
            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${badgeColor}`}>
              {lang === 'ar' ? titleAr : titleFr}
            </span>
            <button
              type="button"
              onClick={handleSpeak}
              aria-label={lang === 'ar' ? 'استماع لنصيحة فهد' : 'Écouter le conseil de Fahd'}
              title={lang === 'ar' ? 'استماع لنصيحة فهد' : 'Écouter'}
              className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
            >
              <Volume2 className="w-4 h-4" />
            </button>
          </div>

          <p className="text-xs text-slate-700 dark:text-slate-200 line-clamp-2 leading-relaxed">
            {activeMessage}
          </p>
        </div>
      </div>
    </div>
  );
};
