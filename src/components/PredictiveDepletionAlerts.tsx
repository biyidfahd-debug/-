import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  BellRing,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  TrendingDown,
  Volume2,
} from 'lucide-react';
import { MonthBudget } from '../types/budget';
import {
  computeEnvelopeDepletionForecasts,
  EnvelopeDepletionForecast,
  EnvelopeDepletionSuggestion,
  formatMAD,
} from '../utils/budgetUtils';
import { Language } from '../i18n/translations';
import { playSuccessSound, playTapSound, speakText } from '../services/audioService';

interface PredictiveDepletionAlertsProps {
  currentBudget: MonthBudget;
  lang: Language;
  compact?: boolean;
  showHealthyBanner?: boolean;
  onlyFood?: boolean;
  onTransferBetweenEnvelopes?: (
    sourceItemId: string,
    targetItemId: string,
    amount: number,
    reason: string
  ) => void;
  onAdvanceWeeklyFoodBudget?: (
    fromWeekNumber: number,
    toWeekNumber: number,
    amount: number
  ) => void;
  onOpenTransferModal?: (itemId: string) => void;
  onOpenPaydayDistribution?: () => void;
  onNavigateToEnvelopes?: () => void;
}

export const PredictiveDepletionAlerts: React.FC<PredictiveDepletionAlertsProps> = ({
  currentBudget,
  lang,
  compact = false,
  showHealthyBanner = false,
  onlyFood = false,
  onTransferBetweenEnvelopes,
  onAdvanceWeeklyFoodBudget,
  onOpenTransferModal,
  onOpenPaydayDistribution,
  onNavigateToEnvelopes,
}) => {
  const isAr = lang === 'ar';
  const [isExpanded, setIsExpanded] = useState(true);
  const [appliedHintIds, setAppliedHintIds] = useState<Record<string, string>>({});
  const storageKey = `mizaniyati_depletion_dismissed_v1_${currentBudget.id}`;

  const readDismissedFromStorage = (key: string): Set<string> => {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return new Set();
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed)
        ? new Set(parsed.filter((x) => typeof x === 'string'))
        : new Set();
    } catch {
      return new Set();
    }
  };

  const [dismissedIds, setDismissedIds] = useState<Set<string>>(() =>
    readDismissedFromStorage(storageKey)
  );

  useEffect(() => {
    setDismissedIds(readDismissedFromStorage(storageKey));
    setAppliedHintIds({});
  }, [storageKey]);

  const persistDismissed = (next: Set<string>) => {
    setDismissedIds(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(Array.from(next)));
    } catch {}
  };

  const report = useMemo(
    () => computeEnvelopeDepletionForecasts(currentBudget, lang),
    [currentBudget, lang]
  );

  const scopedForecasts = useMemo(
    () => (onlyFood ? report.forecasts.filter((f) => f.isWeeklyFoodScope) : report.forecasts),
    [report.forecasts, onlyFood]
  );

  const visibleForecasts = useMemo(
    () => scopedForecasts.filter((f) => !dismissedIds.has(f.item.id)),
    [scopedForecasts, dismissedIds]
  );

  const displayedTotalShortfall = useMemo(
    () =>
      Number(
        visibleForecasts
          .reduce((sum, f) => sum + (f.projectedDeficitAmount > 0 ? f.projectedDeficitAmount : 0), 0)
          .toFixed(2)
      ),
    [visibleForecasts]
  );

  if (scopedForecasts.length === 0) {
    if (!showHealthyBanner) return null;
    return (
      <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/70 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <p className="font-bold text-slate-900 dark:text-white truncate">
              {isAr
                ? 'المراقب التنبؤي الأسبوعي: وتيرة الأظرفة آمنة'
                : 'Prévision hebdomadaire : rythme des enveloppes maîtrisé'}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {isAr
                ? `الأسبوع ${report.weekNumber} (${report.weekLabel}) · لا يوجد ظرف مهدد بالنفاد قبل نهاية الأسبوع`
                : `Semaine ${report.weekNumber} (${report.weekLabel}) · Aucune enveloppe à risque d’épuisement`}
            </p>
          </div>
        </div>
        <span className="font-mono tabular-nums text-[11px] font-bold text-emerald-700 dark:text-emerald-400 shrink-0">
          {isAr
            ? `متبقي ${report.daysRemainingInWeek} أيام`
            : `${report.daysRemainingInWeek} j restants`}
        </span>
      </div>
    );
  }

  if (visibleForecasts.length === 0) {
    return (
      <div className="flex items-center justify-end">
        <button
          type="button"
          onClick={() => {
            playTapSound();
            persistDismissed(new Set());
          }}
          className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[11px] font-bold text-slate-600 dark:text-slate-300 hover:border-amber-400 transition-colors cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>
            {isAr
              ? `إظهار تنبيهات التنبؤ المخفية (${scopedForecasts.length})`
              : `Afficher les alertes de prévision (${scopedForecasts.length})`}
          </span>
        </button>
      </div>
    );
  }

  const handleApplySuggestion = (
    forecast: EnvelopeDepletionForecast,
    sug: EnvelopeDepletionSuggestion
  ) => {
    if (
      sug.kind === 'transfer_from_envelope' &&
      sug.sourceItemId &&
      sug.targetItemId &&
      sug.suggestedAmount &&
      onTransferBetweenEnvelopes
    ) {
      playSuccessSound();
      onTransferBetweenEnvelopes(
        sug.sourceItemId,
        sug.targetItemId,
        sug.suggestedAmount,
        isAr
          ? `تعديل تنبؤي لتفادي عجز ${forecast.item.name}`
          : `Rééquilibrage préventif (${forecast.item.name})`
      );
      setAppliedHintIds((prev) => ({
        ...prev,
        [forecast.item.id]: sug.label,
      }));
      return;
    }

    if (
      sug.kind === 'rebalance_next_week' &&
      sug.fromWeekNumber &&
      sug.toWeekNumber &&
      sug.suggestedAmount &&
      onAdvanceWeeklyFoodBudget
    ) {
      playSuccessSound();
      onAdvanceWeeklyFoodBudget(sug.fromWeekNumber, sug.toWeekNumber, sug.suggestedAmount);
      setAppliedHintIds((prev) => ({
        ...prev,
        [forecast.item.id]: sug.label,
      }));
      return;
    }

    if (onOpenTransferModal) {
      playTapSound();
      onOpenTransferModal(forecast.item.id);
    }
  };

  const handleReadVoiceSummary = () => {
    playTapSound();
    const top = visibleForecasts[0];
    if (!top) return;
    const textAr = `تنبيه استباقي لأظرفة الأسبوع ${report.weekNumber}: هناك ${visibleForecasts.length} أظرفة قد ينفد رصيدها قبل نهاية الأسبوع، أهمها ظرف ${top.item.name} بمعدل صرف ${Math.round(top.dailyPace)} درهم في اليوم. نقترح ${top.suggestions[0]?.label || 'تقليص الصرف اليومي'}.`;
    const textFr = `Alerte prédictive semaine ${report.weekNumber} : ${visibleForecasts.length} enveloppe(s) risquent l'épuisement, notamment ${top.item.name} au rythme de ${Math.round(top.dailyPace)} MAD par jour.`;
    speakText(isAr ? textAr : textFr, lang);
  };

  const hasCritical = visibleForecasts.some((f) => f.riskLevel === 'critical');

  return (
    <section
      className={`bg-white dark:bg-[#111827] rounded-3xl border ${
        hasCritical
          ? 'border-rose-300/90 dark:border-rose-900/60'
          : 'border-orange-300/90 dark:border-orange-900/60'
      } ${compact ? 'p-3.5 space-y-3' : 'p-4 sm:p-5 space-y-4'}`}
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${
              hasCritical
                ? 'bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400'
                : 'bg-orange-50 dark:bg-orange-950/60 border-orange-200 dark:border-orange-800 text-orange-600 dark:text-orange-400'
            }`}
          >
            <BellRing className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white truncate">
                {isAr
                  ? 'التنبؤ المبكر بنفاد الأظرفة قبل نهاية الأسبوع'
                  : 'Prévision d’épuisement des enveloppes'}
              </h2>
              <button
                type="button"
                onClick={handleReadVoiceSummary}
                title={isAr ? 'استماع للتنبيه التنبؤي' : 'Écouter la prévision'}
                aria-label={isAr ? 'استماع للتنبيه التنبؤي' : 'Écouter la prévision'}
                className="w-8 h-8 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer"
              >
                <Volume2 className="w-3.5 h-3.5" />
              </button>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
              {isAr
                ? `الأسبوع ${report.weekNumber} (${report.weekLabel}) · ${visibleForecasts.length} أظرفة تحتاج تعديلاً · متبقي ${report.daysRemainingInWeek} أيام`
                : `Semaine ${report.weekNumber} (${report.weekLabel}) · ${visibleForecasts.length} à ajuster · ${report.daysRemainingInWeek} j restants`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {displayedTotalShortfall > 0 && (
            <span className="text-[11px] font-mono font-black tabular-nums text-rose-700 dark:text-rose-400 px-2.5 py-1 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/70">
              {isAr ? 'عجز متوقع: ' : 'Déficit prévu : '}
              {formatMAD(displayedTotalShortfall, lang)}
            </span>
          )}
          <button
            type="button"
            onClick={() => {
              playTapSound();
              setIsExpanded((v) => !v);
            }}
            aria-label={isExpanded ? (isAr ? 'طي' : 'Réduire') : (isAr ? 'توسيع' : 'Déplier')}
            className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Forecast Items */}
      {isExpanded && (
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {visibleForecasts.map((f) => {
            const isCritical = f.riskLevel === 'critical';
            const isWarning = f.riskLevel === 'warning';
            const actionableTransfer = f.suggestions.find(
              (s) => s.canApplyDirectly && s.kind === 'transfer_from_envelope'
            );
            const actionableWeekAdvance = f.suggestions.find(
              (s) => s.canApplyDirectly && s.kind === 'rebalance_next_week'
            );
            const capSuggestion = f.suggestions.find((s) => s.kind === 'cap_daily_spend');
            const appliedLabel = appliedHintIds[f.item.id];

            return (
              <div key={f.item.id} className="py-3 first:pt-1 last:pb-0 space-y-2.5">
                {/* Envelope Forecast Row */}
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    <span
                      className={`w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 mt-0.5 ${
                        isCritical
                          ? 'bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400'
                          : isWarning
                          ? 'bg-orange-50 dark:bg-orange-950/60 border-orange-200 dark:border-orange-800 text-orange-600 dark:text-orange-400'
                          : 'bg-amber-50 dark:bg-amber-950/60 border-amber-200 dark:border-amber-800 text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      {isCritical ? (
                        <AlertTriangle className="w-3.5 h-3.5" />
                      ) : (
                        <TrendingDown className="w-3.5 h-3.5" />
                      )}
                    </span>

                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        <strong className="font-extrabold text-slate-900 dark:text-white truncate">
                          {f.item.name}
                        </strong>
                        <span className="text-slate-400" aria-hidden="true">
                          ·
                        </span>
                        <span
                          className={`font-bold ${
                            isCritical
                              ? 'text-rose-700 dark:text-rose-400'
                              : isWarning
                              ? 'text-orange-700 dark:text-orange-400'
                              : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          {f.predictedDepletionLabel}
                        </span>
                      </div>

                      {/* Quantitative pace metrics (tabular numerals) */}
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        <span>
                          {isAr ? 'الوتيرة الحالية:' : 'Rythme :'}{' '}
                          <strong className="text-slate-900 dark:text-white">
                            {formatMAD(f.dailyPace, lang)}/{isAr ? 'ي' : 'j'}
                          </strong>
                        </span>
                        <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                          /
                        </span>
                        <span>
                          {isAr ? 'السقف المقترح:' : 'Cible :'}{' '}
                          <strong className="text-emerald-700 dark:text-emerald-400">
                            {formatMAD(f.safeDailyAllowance, lang)}/{isAr ? 'ي' : 'j'}
                          </strong>
                        </span>
                        <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                          /
                        </span>
                        <span>
                          {isAr ? 'المتبقي:' : 'Reste :'}{' '}
                          <strong
                            className={
                              f.remaining <= 0
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-slate-900 dark:text-white'
                            }
                          >
                            {formatMAD(f.remaining, lang)}
                          </strong>
                        </span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      playTapSound();
                      persistDismissed(new Set([...dismissedIds, f.item.id]));
                    }}
                    title={isAr ? 'إخفاء هذا التنبيه' : 'Masquer'}
                    aria-label={isAr ? 'إخفاء هذا التنبيه' : 'Masquer'}
                    className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-xs transition-colors cursor-pointer shrink-0"
                  >
                    ✕
                  </button>
                </div>

                {/* Recommended Adjustments & 1-Click Actions */}
                <div className="bg-slate-50 dark:bg-slate-900/60 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-3 space-y-2">
                  {capSuggestion && (
                    <div className="flex items-start gap-2 text-[11px] text-slate-700 dark:text-slate-300">
                      <Clock className="w-3.5 h-3.5 text-teal-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                      <span>
                        <strong className="text-slate-900 dark:text-white">{capSuggestion.label}</strong>
                        {' — '}
                        {capSuggestion.detail}
                      </span>
                    </div>
                  )}

                  {appliedLabel && (
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {isAr ? `تم تطبيق التعديل: ${appliedLabel}` : `Ajustement appliqué : ${appliedLabel}`}
                      </span>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    {actionableWeekAdvance && onAdvanceWeeklyFoodBudget && (
                      <button
                        type="button"
                        onClick={() => handleApplySuggestion(f, actionableWeekAdvance)}
                        className="min-h-[36px] px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                        <span>{actionableWeekAdvance.label}</span>
                      </button>
                    )}

                    {actionableTransfer && onTransferBetweenEnvelopes && (
                      <button
                        type="button"
                        onClick={() => handleApplySuggestion(f, actionableTransfer)}
                        className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#0F766E] hover:bg-[#0D625B] text-white text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" />
                        <span>{actionableTransfer.label}</span>
                      </button>
                    )}

                    {onOpenTransferModal && (
                      <button
                        type="button"
                        onClick={() => {
                          playTapSound();
                          onOpenTransferModal(f.item.id);
                        }}
                        className="min-h-[36px] px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <ArrowLeftRight className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                        <span>{isAr ? 'تحويل يدوي من ظرف آخر' : 'Transfert manuel'}</span>
                      </button>
                    )}

                    {onOpenPaydayDistribution && (
                      <button
                        type="button"
                        onClick={() => {
                          playTapSound();
                          onOpenPaydayDistribution();
                        }}
                        className="min-h-[36px] px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <span>{isAr ? 'إعادة موازنة 50/30/20' : 'Rééquilibrer 50/30/20'}</span>
                      </button>
                    )}

                    {onNavigateToEnvelopes && !onOpenTransferModal && (
                      <button
                        type="button"
                        onClick={() => {
                          playTapSound();
                          onNavigateToEnvelopes();
                        }}
                        className="min-h-[36px] px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-[11px] font-bold cursor-pointer"
                      >
                        {isAr ? 'عرض الأظرفة' : 'Voir enveloppes'}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
