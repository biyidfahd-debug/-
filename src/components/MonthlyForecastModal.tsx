import React, { useState, useMemo, useEffect } from 'react';
import {
  X,
  Sparkles,
  Calculator,
  Compass,
  PiggyBank,
  Coins,
  ShieldCheck,
  Sliders,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { MonthBudget } from '../types/budget';
import { formatMAD, calculateTotalSpent, getBudgetTotalResources } from '../utils/budgetUtils';
import { Language, TRANSLATIONS } from '../i18n/translations';
import { speakText, stopSpeaking, playTapSound } from '../services/audioService';

interface MonthlyForecastModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentBudget: MonthBudget;
  onOpenSurplusTransfer?: () => void;
  onOpenReconciliation?: () => void;
  onOpenRollover?: () => void;
  lang: Language;
}

export const MonthlyForecastModal: React.FC<MonthlyForecastModalProps> = ({
  isOpen,
  onClose,
  currentBudget,
  onOpenSurplusTransfer,
  onOpenReconciliation,
  lang,
}) => {
  const t = TRANSLATIONS[lang];

  // Current date & month metrics
  const now = new Date();
  const todayDay = now.getDate();
  const currentMonth = currentBudget.month;
  const currentYear = currentBudget.year;
  const payday = currentBudget.paydayStartDay || 1;

  // Payday cycle bounds: calculate exact days remaining until next payday
  let nextPaydayDate: Date;
  let cycleStartDate: Date;

  if (payday === 1) {
    cycleStartDate = new Date(currentYear, currentMonth - 1, 1);
    nextPaydayDate = new Date(currentYear, currentMonth, 1);
  } else {
    if (todayDay < payday) {
      nextPaydayDate = new Date(currentYear, currentMonth - 1, payday);
      cycleStartDate = new Date(currentYear, currentMonth - 2, payday);
    } else {
      const nextM = currentMonth === 12 ? 1 : currentMonth + 1;
      const nextY = currentMonth === 12 ? currentYear + 1 : currentYear;
      nextPaydayDate = new Date(nextY, nextM - 1, payday);
      cycleStartDate = new Date(currentYear, currentMonth - 1, payday);
    }
  }

  const todayTime = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const daysRemaining = Math.max(1, Math.round((nextPaydayDate.getTime() - todayTime) / (1000 * 60 * 60 * 24)));
  const daysElapsed = Math.max(1, Math.round((todayTime - cycleStartDate.getTime()) / (1000 * 60 * 60 * 24)) + 1);
  const totalDaysInCycle = daysElapsed + daysRemaining;

  // Financial figures
  const salary = getBudgetTotalResources(currentBudget);
  const totalSpent = useMemo(
    () => calculateTotalSpent(currentBudget.expenses),
    [currentBudget.expenses]
  );
  const remainingCash = salary - totalSpent;

  // Unpaid Fixed Bills & Debts that MUST be reserved (الكراء، الإنترنت، القروض، الفواتير)
  const unpaidFixedItems = currentBudget.items.filter(
    (i) => i.expenseType === 'fixed' && !i.isPaid
  );
  const reservedForFixedBills = unpaidFixedItems.reduce((s, i) => s + (i.allocatedAmount || 0), 0);
  const safeDisposableCash = Math.max(0, remainingCash - reservedForFixedBills);

  // Actual daily burn rate so far
  const dailyBurnRate = Number((totalSpent / daysElapsed).toFixed(1));

  // Projected spending at end of cycle based on current burn rate
  const projectedTotalSpent = Number((totalSpent + dailyBurnRate * daysRemaining).toFixed(0));
  const projectedEndMonthSolde = Number((salary - projectedTotalSpent).toFixed(0));

  // Simulation Slider State: recommended pace based on SAFE disposable cash
  const recommendedPace = Math.max(0, Math.floor(safeDisposableCash / daysRemaining));
  const [simulatedDailyPace, setSimulatedDailyPace] = useState<number>(() => {
    return Math.max(20, recommendedPace);
  });

  // Simulated Result
  const simulatedTotalSpent = totalSpent + simulatedDailyPace * daysRemaining;
  const simulatedEndSolde = salary - simulatedTotalSpent;

  // Micro-dépenses audit: detect small frequent transactions (<= 40 MAD)
  const microExpenses = useMemo(() => {
    const list = currentBudget.expenses.filter((e) => e.amount <= 45 && !e.isAdjustment);
    const count = list.length;
    const total = list.reduce((s, e) => s + e.amount, 0);
    const projectedAnnual = total * 12;
    return { list, count, total, projectedAnnual };
  }, [currentBudget.expenses]);

  // Active Tab inside modal: 'forecast' | 'smart_1' | 'smart_2' | 'smart_3'
  const [activeTab, setActiveTab] = useState<'forecast' | 'smart_features'>('forecast');
  const [isSpeakingForecast, setIsSpeakingForecast] = useState<boolean>(false);

  useEffect(() => {
    if (!isOpen) {
      stopSpeaking();
      setIsSpeakingForecast(false);
      return;
    }
    const sliderMax = Math.max(200, recommendedPace * 2);
    setSimulatedDailyPace(Math.max(10, Math.min(sliderMax, recommendedPace)));
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      stopSpeaking();
    };
  }, [isOpen, recommendedPace, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="bg-white dark:bg-neutral-900 rounded-3xl w-full max-w-2xl border border-neutral-200 dark:border-neutral-800 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
        role="dialog"
        aria-modal="true"
      >
        {/* Modal Header */}
        <div className="px-5 sm:px-6 py-4 bg-gradient-to-r from-emerald-900 via-teal-900 to-slate-900 text-white flex items-center justify-between border-b border-emerald-500/20">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-400/20 border border-amber-400/40 text-amber-300 flex items-center justify-center shrink-0">
              <Compass className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-bold">
                  {lang === 'ar' ? 'الميزانية الشهرية المتوقعة والخيارات الذكية' : 'Prévisionnel Budgétaire & Outils Intelligents'}
                </h2>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-400/20 text-emerald-300 border border-emerald-400/30">
                  {lang === 'ar' ? 'توقع استباقي' : 'Prévisionnel'}
                </span>
              </div>
              <p className="text-xs text-neutral-300 mt-0.5">
                {lang === 'ar'
                  ? 'رؤية مستقبلية لنهاية الشهر بناءً على وتيرة صرفك الحالية مع 3 خيارات ذكية لحماية الفائض'
                  : 'Anticipez votre solde de fin de mois et découvrez 3 stratégies intelligentes d’optimisation'}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 text-neutral-400 hover:text-white hover:bg-white/10 rounded-xl transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Selection */}
        <div className="px-5 sm:px-6 pt-3 bg-neutral-50 dark:bg-neutral-800/50 border-b border-neutral-200 dark:border-neutral-800 flex gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('forecast')}
            className={`pb-3 px-3 text-xs font-bold transition-all border-b-2 flex items-center gap-1.5 ${
              activeTab === 'forecast'
                ? 'border-emerald-600 text-emerald-700 dark:text-emerald-300'
                : 'border-transparent text-neutral-500 hover:text-neutral-900'
            }`}
          >
            <Calculator className="w-3.5 h-3.5" />
            <span>{lang === 'ar' ? 'الميزانية المتوقعة ومحاكي الوتيرة' : 'Prévisionnel & Simulateur'}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('smart_features')}
            className={`pb-3 px-3 text-xs font-bold transition-all border-b-2 flex items-center gap-1.5 ${
              activeTab === 'smart_features'
                ? 'border-amber-600 text-amber-700 dark:text-amber-300'
                : 'border-transparent text-neutral-500 hover:text-neutral-900'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-500" />
            <span>{lang === 'ar' ? '3 خيارات ذكية مقترحة لفهد ✨' : '3 Options Intelligentes ✨'}</span>
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-6">
          {activeTab === 'forecast' ? (
            <>
              {/* Top Countdown and Burn Rate Banner */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 bg-neutral-50 dark:bg-neutral-800/60 rounded-2xl border border-neutral-200 dark:border-neutral-700 text-center">
                  <div className="text-[11px] text-neutral-500">{lang === 'ar' ? 'الأيام المنقضية' : 'Jours écoulés'}</div>
                  <div className="text-xl font-black font-mono text-neutral-900 dark:text-white mt-0.5">
                    {daysElapsed} <span className="text-xs font-normal text-neutral-400">/ {totalDaysInCycle}</span>
                  </div>
                </div>

                <div className="p-3 bg-neutral-50 dark:bg-neutral-800/60 rounded-2xl border border-neutral-200 dark:border-neutral-700 text-center">
                  <div className="text-[11px] text-neutral-500">{lang === 'ar' ? 'الأيام المتبقية للأجرة' : 'Jours restants'}</div>
                  <div className="text-xl font-black font-mono text-emerald-600 dark:text-emerald-400 mt-0.5">
                    {daysRemaining} <span className="text-xs font-normal">{lang === 'ar' ? 'يوم' : 'j'}</span>
                  </div>
                </div>

                <div className="p-3 bg-neutral-50 dark:bg-neutral-800/60 rounded-2xl border border-neutral-200 dark:border-neutral-700 text-center">
                  <div className="text-[11px] text-neutral-500">{lang === 'ar' ? 'وتيرة صرفك الحالية' : 'Rythme actuel'}</div>
                  <div className="text-xl font-black font-mono text-amber-600 dark:text-amber-400 mt-0.5">
                    {dailyBurnRate} <span className="text-xs font-normal">د.م/يوم</span>
                  </div>
                </div>

                <div className="p-3 bg-neutral-50 dark:bg-neutral-800/60 rounded-2xl border border-neutral-200 dark:border-neutral-700 text-center">
                  <div className="text-[11px] text-neutral-500">{lang === 'ar' ? 'الوتيرة الآمنة الموصى بها' : 'Rythme optimal'}</div>
                  <div className="text-xl font-black font-mono text-teal-600 dark:text-teal-400 mt-0.5">
                    {recommendedPace} <span className="text-xs font-normal">د.م/يوم</span>
                  </div>
                </div>
              </div>

              {/* Reserved for Pending Bills & Calendar Shield Card */}
              <div className="p-4 sm:p-5 rounded-3xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200/80 dark:border-amber-800/60 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-amber-500/20 border border-amber-400/40 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-xs sm:text-sm font-extrabold text-neutral-900 dark:text-white flex items-center gap-1.5">
                      <span>{lang === 'ar' ? 'المبلغ المحجوز للأداءات القادمة (تقويم الفواتير)' : 'Montant réservé pour échéances'}</span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-200/60 dark:bg-amber-900/60 text-amber-800 dark:text-amber-300">
                        {unpaidFixedItems.length} {lang === 'ar' ? 'التزامات باقية' : 'restantes'}
                      </span>
                    </h4>
                    <p className="text-xs text-neutral-600 dark:text-neutral-300 mt-0.5">
                      {lang === 'ar'
                        ? `خاصك تخلي ${formatMAD(reservedForFixedBills, lang)} من الراتب مضمونة للكراء والإنترنت والفواتير قبل حلول مواعيدها.`
                        : `Réservez ${formatMAD(reservedForFixedBills, lang)} pour le loyer, internet et crédits avant échéance.`}
                    </p>
                    {unpaidFixedItems.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mt-2">
                        {unpaidFixedItems.slice(0, 4).map((it) => (
                          <span
                            key={it.id}
                            className="text-[10px] font-bold px-2 py-0.5 rounded-lg bg-white dark:bg-neutral-800 border border-amber-200/60 dark:border-amber-800/40 text-neutral-700 dark:text-neutral-300"
                          >
                            {it.name} ({formatMAD(it.allocatedAmount, lang)})
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="text-left sm:text-right shrink-0 bg-white dark:bg-neutral-800 p-3 rounded-2xl border border-amber-200/60 dark:border-amber-800/40 w-full sm:w-auto">
                  <div className="text-[10px] text-neutral-400 font-bold uppercase">{lang === 'ar' ? 'المحجوز الإجمالي' : 'Total réservé'}</div>
                  <div className="text-lg font-black font-mono text-amber-600 dark:text-amber-400">
                    {formatMAD(reservedForFixedBills, lang)}
                  </div>
                  <div className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold mt-0.5">
                    {lang === 'ar' ? `المتبقي الحر: ${formatMAD(safeDisposableCash, lang)}` : `Net dispo : ${formatMAD(safeDisposableCash, lang)}`}
                  </div>
                </div>
              </div>

              {/* Forecast Outcome Card (التوقع الحسابي لنهاية الشهر) */}
              <div className="bg-gradient-to-br from-neutral-900 to-slate-900 text-white rounded-3xl p-5 border border-white/10 shadow-lg">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-bold text-amber-300 bg-amber-400/20 px-2.5 py-1 rounded-full flex items-center gap-1.5 border border-amber-400/30">
                    <Compass className="w-3.5 h-3.5" />
                    <span>{lang === 'ar' ? 'التوقع الحسابي لنهاية الشهر' : 'Projection de fin de mois'}</span>
                  </span>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        playTapSound();
                        if (isSpeakingForecast) {
                          stopSpeaking();
                          setIsSpeakingForecast(false);
                        } else {
                          setIsSpeakingForecast(true);
                          const textToSpeak = lang === 'ar'
                            ? `تقرير الميزانية المتوقعة لنهاية الشهر لأخي فهد: وتيرة صرفك اليومية الحالية هي ${dailyBurnRate} درهم في اليوم. مجموع المصاريف المتوقعة بنهاية الشهر هو ${Math.round(projectedTotalSpent)} درهم. ${
                                projectedEndMonthSolde >= 0
                                  ? `ستنهي الشهر بفائض قدره ${Math.round(projectedEndMonthSolde)} درهم بإذن الله.`
                                  : `قد تواجه عجزاً قدره ${Math.round(Math.abs(projectedEndMonthSolde))} درهم، ونوصيك بضبط الصرف على ${recommendedPace} درهم في اليوم.`
                              }`
                            : `Rapport prévisionnel : Vos dépenses quotidiennes sont de ${dailyBurnRate} dirhams par jour. Total prévu fin de mois : ${Math.round(projectedTotalSpent)} dirhams.`;
                          speakText(textToSpeak, lang, () => setIsSpeakingForecast(false));
                        }
                      }}
                      className={`px-2.5 py-1 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-all ${
                        isSpeakingForecast
                          ? 'bg-purple-600 text-white border-purple-400 animate-pulse'
                          : 'bg-white/10 hover:bg-white/20 text-neutral-200 border-white/20'
                      }`}
                      title={lang === 'ar' ? 'استماع صوتي للتقرير' : 'Écouter le rapport vocalement'}
                    >
                      {isSpeakingForecast ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                      <span>{isSpeakingForecast ? (lang === 'ar' ? 'إيقاف' : 'Stop') : (lang === 'ar' ? 'قراءة صوتية' : 'Écouter')}</span>
                    </button>
                    <span className="text-xs font-mono text-neutral-400 hidden sm:inline">
                      {lang === 'ar' ? 'وتيرة حقيقية' : 'Rythme réel'}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4 pt-3 border-t border-white/10 items-center">
                  <div>
                    <div className="text-xs text-neutral-400">{lang === 'ar' ? 'مجموع المصاريف المتوقعة بنهاية الشهر:' : 'Dépenses prévues :'}</div>
                    <div className="text-2xl sm:text-3xl font-black font-mono text-neutral-200 mt-0.5">
                      {projectedTotalSpent.toLocaleString('fr-FR')} <span className="text-sm font-normal text-neutral-400">MAD</span>
                    </div>
                  </div>

                  <div className="text-right rtl:text-right ltr:text-left">
                    <div className="text-xs text-neutral-400">{lang === 'ar' ? 'الرصيد المتبقي المتوقع (الفائض أو العجز):' : 'Solde final projeté :'}</div>
                    <div className={`text-2xl sm:text-3xl font-black font-mono mt-0.5 ${projectedEndMonthSolde >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {projectedEndMonthSolde >= 0 ? `+${projectedEndMonthSolde.toLocaleString('fr-FR')}` : projectedEndMonthSolde.toLocaleString('fr-FR')} <span className="text-sm font-normal text-white">MAD</span>
                    </div>
                  </div>
                </div>

                {/* Friendly Advice */}
                <div className="mt-4 p-3 rounded-xl bg-white/10 text-xs text-neutral-200 leading-relaxed flex items-start gap-2">
                  <Sparkles className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                  <p>
                    {projectedEndMonthSolde >= 0
                      ? (lang === 'ar'
                          ? `أخي فهد، إذا واصلت بنفس وتيرة الصرف الحالية ستنهي الشهر بفائض ممتاز قدره ${projectedEndMonthSolde.toLocaleString('fr-FR')} درهم يمكنك تحويله مباشرة لصناديق أهدافك أو شياطة الاحتياط!`
                          : `Excellente trajectoire Fahd ! Vous terminerez le mois avec un excédent de ${projectedEndMonthSolde.toLocaleString('fr-FR')} MAD.`)
                      : (lang === 'ar'
                          ? `أخي فهد، الوتيرة الحالية قد تؤدي لعجز قدره ${Math.abs(projectedEndMonthSolde).toLocaleString('fr-FR')} درهم. نوصيك بضبط الصرف على ${recommendedPace} درهم/يوم لما تبقى من الشهر لتنهي الشهر برصيد إيجابي.`
                          : `Attention Fahd : à ce rythme vous risquez un déficit de ${Math.abs(projectedEndMonthSolde)} MAD. Ajustez votre dépense quotidienne à ${recommendedPace} MAD/jour.`)}
                  </p>
                </div>
              </div>

              {/* Interactive Spending Pace Simulator (محاكي وتيرة الصرف) */}
              <div className="p-4 sm:p-5 rounded-2xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700/80 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Sliders className="w-4 h-4 text-emerald-600" />
                    <h3 className="text-xs sm:text-sm font-bold text-neutral-900 dark:text-white">
                      {lang === 'ar' ? 'محاكي ضبط الوتيرة اليومية المتبقية' : 'Simulateur d’ajustement quotidien'}
                    </h3>
                  </div>
                  <span className="text-xs font-mono font-bold text-emerald-700 dark:text-emerald-300">
                    {simulatedDailyPace} MAD / {lang === 'ar' ? 'يوم' : 'jour'}
                  </span>
                </div>

                <p className="text-xs text-neutral-500">
                  {lang === 'ar'
                    ? `جرب تغيير سقف الصرف اليومي لما تبقى من الشهر (${daysRemaining} يوماً) لترى كم ستوفر:`
                    : `Simulez un plafond quotidien pour les ${daysRemaining} jours restants :`}
                </p>

                {/* Slider */}
                <input
                  type="range"
                  min="10"
                  max={Math.max(200, recommendedPace * 2)}
                  step="5"
                  value={simulatedDailyPace}
                  onChange={(e) => {
                    const v = parseInt(e.target.value, 10);
                    if (Number.isFinite(v)) setSimulatedDailyPace(v);
                  }}
                  className="w-full accent-emerald-600 cursor-pointer"
                />

                {/* Simulation Summary Table */}
                <div className="grid grid-cols-2 gap-3 pt-2 text-xs">
                  <div className="p-3 bg-white dark:bg-neutral-900 rounded-xl border border-neutral-200 dark:border-neutral-800">
                    <div className="text-neutral-400">{lang === 'ar' ? 'المصاريف المتبقية المقدرة:' : 'Dépenses restantes :'}</div>
                    <div className="text-base font-bold font-mono text-neutral-900 dark:text-white mt-0.5">
                      {(simulatedDailyPace * daysRemaining).toLocaleString('fr-FR')} MAD
                    </div>
                  </div>

                  <div className="p-3 bg-white dark:bg-neutral-900 rounded-xl border border-neutral-200 dark:border-neutral-800">
                    <div className="text-neutral-400">{lang === 'ar' ? 'الفائض المحقق عند نهاية الشهر:' : 'Surplus final garanti :'}</div>
                    <div className={`text-base font-bold font-mono mt-0.5 ${simulatedEndSolde >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600'}`}>
                      {simulatedEndSolde.toLocaleString('fr-FR')} MAD
                    </div>
                  </div>
                </div>
              </div>
            </>
          ) : (
            /* TAB 2: Three Smart Features Proposed by Assistant */
            <div className="space-y-4 animate-in fade-in duration-200">
              <div className="text-xs text-neutral-500 dark:text-neutral-400">
                {lang === 'ar'
                  ? 'ثلاث خيارات ذكية مصممة خصيصاً للأخ فهد لحماية الأجرة وتعظيم الادخار:'
                  : 'Trois options intelligentes conçues sur mesure pour optimiser votre budget :'}
              </div>

              {/* SMART OPTION 1: Daily Target Allowance */}
              <div className="p-4 sm:p-5 rounded-2xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/40 dark:bg-emerald-950/20 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center font-bold text-xs shadow-xs">
                      1
                    </div>
                    <div>
                      <h4 className="text-xs sm:text-sm font-bold text-emerald-900 dark:text-emerald-200">
                        {lang === 'ar' ? 'الخيار الذكي 1: السقف اليومي الموصى به (Plafond Journalier)' : 'Option 1 : Plafond Journalier Recommandé'}
                      </h4>
                      <p className="text-[11px] text-emerald-700/80 dark:text-emerald-400">
                        {lang === 'ar' ? 'تحديد ميزانية أمان يومية لما تبقى من الشهر' : 'Limite quotidienne conseillée'}
                      </p>
                    </div>
                  </div>

                  <span className="text-sm font-black font-mono text-emerald-700 dark:text-emerald-300">
                    {recommendedPace} MAD / {lang === 'ar' ? 'يوم' : 'j'}
                  </span>
                </div>

                <p className="text-xs text-neutral-600 dark:text-neutral-300 leading-relaxed">
                  {lang === 'ar'
                    ? `بقسمة الرصيد المتاح (${remainingCash.toLocaleString('fr-FR')} د.م) على الأيام المتبقية (${daysRemaining} يوم)، إذا لم يتجاوز مجموع صرفك اليومي ${recommendedPace} درهم، فستكون في أمان تام وستنهي الشهر بدون أي ضغط مالي.`
                    : `En divisant le solde disponible par les ${daysRemaining} jours restants, votre plafond conseillé est de ${recommendedPace} MAD/jour.`}
                </p>
              </div>

              {/* SMART OPTION 2: Micro-Expenses Detector */}
              <div className="p-4 sm:p-5 rounded-2xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/40 dark:bg-amber-950/20 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-amber-600 text-white flex items-center justify-center font-bold text-xs shadow-xs">
                      2
                    </div>
                    <div>
                      <h4 className="text-xs sm:text-sm font-bold text-amber-900 dark:text-amber-200">
                        {lang === 'ar' ? 'الخيار الذكي 2: كاشف النزيف المالي الصغير (Micro-Dépenses)' : 'Option 2 : Détecteur de Micro-Dépenses'}
                      </h4>
                      <p className="text-[11px] text-amber-700/80 dark:text-amber-400">
                        {lang === 'ar' ? 'تحليل المصاريف المتكررة الصغيرة (قهوة، سناك، طاكسي)' : 'Analyse des dépenses quotidiennes répétitives'}
                      </p>
                    </div>
                  </div>

                  <span className="text-xs font-mono font-bold text-amber-800 dark:text-amber-300">
                    {microExpenses.count} {lang === 'ar' ? 'عمليات' : 'opérations'}
                  </span>
                </div>

                <div className="text-xs text-neutral-600 dark:text-neutral-300 space-y-1.5 leading-relaxed">
                  <p>
                    {lang === 'ar'
                      ? `سجلت حتى الآن ${microExpenses.count} عملية مصروف صغير (أقل من 45 د.م) بمجموع ${microExpenses.total.toLocaleString('fr-FR')} درهم هذا الشهر.`
                      : `Vous cumulez ${microExpenses.total} MAD en petites dépenses ce mois-ci.`}
                  </p>
                  <p className="font-semibold text-amber-800 dark:text-amber-300">
                    {lang === 'ar'
                      ? `💡 نصيحة فهد: تقليص 20% فقط من هذه المصاريف الصغيرة يوفر لك ${Math.round(microExpenses.total * 0.2)} درهم شهرياً و ${Math.round(microExpenses.projectedAnnual * 0.2)} درهم سنوياً كافية لشراء أضحية العيد أو تمويل عطلتك!`
                      : `Astuce : Réduire de 20% ces petits achats libère ${Math.round(microExpenses.projectedAnnual * 0.2)} MAD par an.`}
                  </p>
                </div>
              </div>

              {/* SMART OPTION 3: Express Month-End Closing Plan */}
              <div className="p-4 sm:p-5 rounded-2xl border border-teal-200 dark:border-teal-800/60 bg-teal-50/40 dark:bg-teal-950/20 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-teal-600 text-white flex items-center justify-center font-bold text-xs shadow-xs">
                      3
                    </div>
                    <div>
                      <h4 className="text-xs sm:text-sm font-bold text-teal-900 dark:text-teal-200">
                        {lang === 'ar' ? 'الخيار الذكي 3: بروتوكول إغلاق الشهر وترحيل الفائض (Clôture Express)' : 'Option 3 : Protocole de Clôture Mensuelle'}
                      </h4>
                      <p className="text-[11px] text-teal-700/80 dark:text-teal-400">
                        {lang === 'ar' ? 'تدقيق الحسابات وتحويل الفائض لصناديق الأهداف' : 'Audit et transfert d’excédent'}
                      </p>
                    </div>
                  </div>
                </div>

                <p className="text-xs text-neutral-600 dark:text-neutral-300 leading-relaxed">
                  {lang === 'ar'
                    ? 'عند اقتراب يوم الصالير، يتيح لك هذا البروتوكول بنقرة زر واحدة: تدقيق الفواتير غير المؤداة، تسوية الرصيد مع الجيب، وتحويل أي فائض نقدي متبقي فوراً إلى صناديق أهدافك المالية.'
                    : 'Permet de régulariser la caisse, solder les factures restantes et basculer l’excédent vers vos objectifs d’épargne.'}
                </p>

                <div className="flex flex-wrap gap-2 pt-1">
                  {onOpenSurplusTransfer && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenSurplusTransfer();
                      }}
                      className="px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs transition-colors flex items-center gap-1.5 shadow-xs"
                    >
                      <PiggyBank className="w-3.5 h-3.5" />
                      <span>{lang === 'ar' ? 'تحويل الفائض للأهداف' : 'Transférer aux objectifs'}</span>
                    </button>
                  )}

                  {onOpenReconciliation && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenReconciliation();
                      }}
                      className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs transition-colors flex items-center gap-1.5 shadow-xs"
                    >
                      <Coins className="w-3.5 h-3.5" />
                      <span>{lang === 'ar' ? 'تسوية رصيد الجيب' : 'Régulariser avec la poche'}</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 sm:px-6 py-4 bg-neutral-50 dark:bg-neutral-800/80 border-t border-neutral-200 dark:border-neutral-800 flex items-center justify-between">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 transition-colors"
          >
            {t.close}
          </button>

          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition-colors shadow-md shadow-emerald-600/20"
          >
            {lang === 'ar' ? 'فهمت، شكراً فهد ✓' : 'Compris ✓'}
          </button>
        </div>
      </div>
    </div>
  );
};
