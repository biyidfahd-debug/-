import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Sparkles,
  CheckCircle2,
  ArrowRight,
  ShieldCheck,
  Zap,
  Info,
  AlertTriangle,
  PieChart,
  History,
} from 'lucide-react';
import { MonthBudget, BudgetItem } from '../types/budget';
import {
  formatMAD,
  buildPaydayDistributionProposal,
  splitTotalEvenlyInto4,
  mapEnvelopeCategoryTo503020Pillar,
} from '../utils/budgetUtils';
import { Language } from '../i18n/translations';

interface SmartPaydayDistributionModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentBudget: MonthBudget;
  allMonths: Record<string, MonthBudget>;
  onApplyDistribution: (updatedItems: BudgetItem[]) => void;
  lang: Language;
}

export const SmartPaydayDistributionModal: React.FC<SmartPaydayDistributionModalProps> = ({
  isOpen,
  onClose,
  currentBudget,
  allMonths,
  onApplyDistribution,
  lang,
}) => {
  const [strategy, setStrategy] = useState<'rule_50_30_20' | 'history_smart'>('rule_50_30_20');
  const [isApplying, setIsApplying] = useState(false);
  const [successApplied, setSuccessApplied] = useState(false);

  const closeTimerRef = useRef<number | null>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!isOpen) {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      setIsApplying(false);
      setSuccessApplied(false);
    }
  }, [isOpen]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
    };
  }, []);

  if (!isOpen) return null;

  const isAr = lang === 'ar';
  const salary = currentBudget.salary || 0;

  // Find previous month
  const monthIds = Object.keys(allMonths).sort();
  const currentIndex = monthIds.indexOf(currentBudget.id);
  const prevMonthBudget = currentIndex > 0 ? allMonths[monthIds[currentIndex - 1]] : null;

  const proposal = buildPaydayDistributionProposal(
    currentBudget,
    strategy,
    prevMonthBudget,
    lang
  );

  // Compute resulting 50/30/20 percentages from proposal
  const pillarTotals = { needs: 0, wants: 0, savings: 0 };
  proposal.rows.forEach((r) => {
    const p = mapEnvelopeCategoryTo503020Pillar(r.item.category);
    pillarTotals[p] += r.recommendedAllocated;
  });
  const needsPct = salary > 0 ? Math.round((pillarTotals.needs / salary) * 100) : 0;
  const wantsPct = salary > 0 ? Math.round((pillarTotals.wants / salary) * 100) : 0;
  const savingsPct = salary > 0 ? Math.round((pillarTotals.savings / salary) * 100) : 0;

  const handleApply = () => {
    if (isApplying || successApplied) return;
    setIsApplying(true);

    const updated: BudgetItem[] = proposal.rows.map((p) => {
      const isFood =
        p.item.isWeeklyFood ||
        p.item.name.includes('التغذية') ||
        p.item.name.toLowerCase().includes('alimentation');
      const newWeekly = isFood
        ? splitTotalEvenlyInto4(p.recommendedAllocated)
        : p.item.weeklyAllocation;

      return {
        ...p.item,
        allocatedAmount: p.recommendedAllocated,
        percentage:
          salary > 0
            ? Number(((p.recommendedAllocated / salary) * 100).toFixed(2))
            : p.item.percentage,
        weeklyAllocation: newWeekly,
      };
    });

    onApplyDistribution(updated);
    setIsApplying(false);
    setSuccessApplied(true);
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
    }
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      setSuccessApplied(false);
      onCloseRef.current();
    }, 900);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200 dark:border-neutral-800 w-full max-w-2xl overflow-hidden shadow-2xl flex flex-col max-h-[90vh]"
        dir={isAr ? 'rtl' : 'ltr'}
      >
        {/* Header */}
        <div className="p-5 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between bg-gradient-to-r from-[#0F766E] to-[#059669] text-white">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white/20 backdrop-blur-sm flex items-center justify-center shrink-0">
              <Zap className="w-5 h-5 text-amber-300" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold truncate">
                {isAr ? 'توزيع الأجرة الذكي في الأظرفة (50 / 30 / 20)' : 'Répartition Intelligente du Salaire (50 / 30 / 20)'}
              </h2>
              <p className="text-xs text-emerald-100 truncate">
                {isAr
                  ? 'حماية الالتزامات الثابتة أولاً ثم توازن الأظرفة وفق قاعدة 50/30/20 أو الصرف السابق'
                  : 'Charges fixes protégées en priorité, puis équilibrage 50/30/20 ou historique'}
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label={isAr ? 'إغلاق' : 'Fermer'}
            onClick={onClose}
            className="p-2 rounded-xl text-white/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Strategy Selector Tabs */}
        <div className="p-3 bg-slate-50 dark:bg-neutral-900 border-b border-neutral-200 dark:border-neutral-800">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setStrategy('rule_50_30_20')}
              className={`min-h-[42px] px-3 py-2 rounded-xl text-xs font-extrabold border flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                strategy === 'rule_50_30_20'
                  ? 'bg-[#0F766E] text-white border-[#0F766E] shadow-xs'
                  : 'bg-white dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 border-neutral-200 dark:border-neutral-700 hover:border-teal-500'
              }`}
            >
              <PieChart className="w-4 h-4 shrink-0" />
              <span>{isAr ? 'توازن قاعدة 50 / 30 / 20 (موصى به)' : 'Équilibre 50 / 30 / 20 (Recommandé)'}</span>
            </button>

            <button
              type="button"
              onClick={() => setStrategy('history_smart')}
              className={`min-h-[42px] px-3 py-2 rounded-xl text-xs font-extrabold border flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                strategy === 'history_smart'
                  ? 'bg-[#0F766E] text-white border-[#0F766E] shadow-xs'
                  : 'bg-white dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 border-neutral-200 dark:border-neutral-700 hover:border-teal-500'
              }`}
            >
              <History className="w-4 h-4 shrink-0" />
              <span>{isAr ? 'توزيع حسب صرف الشهر الماضي' : 'Basé sur le mois précédent'}</span>
            </button>
          </div>
        </div>

        {/* Financial Summary Top Bar + 50/30/20 Live Split Preview */}
        <div className="p-4 bg-emerald-50/70 dark:bg-emerald-950/20 border-b border-emerald-100 dark:border-emerald-900/30 space-y-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-4">
              <div>
                <span className="text-neutral-500 dark:text-neutral-400 text-[11px] block">
                  {isAr ? 'الأجرة المتاحة:' : 'Salaire :'}
                </span>
                <span className="font-bold font-mono tabular-nums text-neutral-900 dark:text-white">
                  {formatMAD(salary, lang)}
                </span>
              </div>
              <div className="h-6 w-px bg-neutral-200 dark:bg-neutral-700" />
              <div>
                <span className="text-neutral-500 dark:text-neutral-400 text-[11px] block">
                  {isAr ? 'مجموع التوزيع المقترح:' : 'Total proposé :'}
                </span>
                <span
                  className={`font-bold font-mono tabular-nums ${
                    proposal.hasDeficit
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  {formatMAD(proposal.totalRecommended, lang)}
                </span>
              </div>
              <div className="h-6 w-px bg-neutral-200 dark:bg-neutral-700" />
              <div>
                <span className="text-neutral-500 dark:text-neutral-400 text-[11px] block">
                  {proposal.hasDeficit
                    ? isAr
                      ? 'عجز الالتزامات:'
                      : 'Déficit :'
                    : isAr
                    ? 'متبقي غير موزع:'
                    : 'Reste libre :'}
                </span>
                <span
                  className={`font-bold font-mono tabular-nums ${
                    proposal.hasDeficit
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-teal-700 dark:text-teal-400'
                  }`}
                >
                  {formatMAD(proposal.remainingBuffer, lang)}
                </span>
              </div>
            </div>

            <div
              className={`flex items-center gap-1.5 text-[11px] px-3 py-1.5 rounded-xl border font-bold ${
                proposal.hasDeficit || proposal.fixedOverflow
                  ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
                  : 'bg-white dark:bg-neutral-800 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
              }`}
            >
              {proposal.hasDeficit || proposal.fixedOverflow ? (
                <>
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{isAr ? 'الالتزامات تفوق الأجرة' : 'Charges > Salaire'}</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{isAr ? 'توزيع متوازن 100%' : 'Équilibre 100%'}</span>
                </>
              )}
            </div>
          </div>

          {/* Live 50 / 30 / 20 Result Pills */}
          <div className="grid grid-cols-3 gap-2 pt-1 text-[11px] font-mono tabular-nums">
            <div className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-neutral-900 border border-emerald-200/80 dark:border-emerald-900/50 flex items-center justify-between">
              <span className="font-sans font-bold text-slate-600 dark:text-slate-300">
                {isAr ? 'أساسيات (50%):' : 'Besoins (50%):'}
              </span>
              <strong className={needsPct > 55 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-700 dark:text-emerald-400'}>
                {needsPct}%
              </strong>
            </div>
            <div className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-neutral-900 border border-amber-200/80 dark:border-amber-900/50 flex items-center justify-between">
              <span className="font-sans font-bold text-slate-600 dark:text-slate-300">
                {isAr ? 'كماليات (30%):' : 'Envies (30%):'}
              </span>
              <strong className={wantsPct > 35 ? 'text-rose-600 dark:text-rose-400' : 'text-amber-700 dark:text-amber-400'}>
                {wantsPct}%
              </strong>
            </div>
            <div className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-neutral-900 border border-sky-200/80 dark:border-sky-900/50 flex items-center justify-between">
              <span className="font-sans font-bold text-slate-600 dark:text-slate-300">
                {isAr ? 'ادخار (20%):' : 'Épargne (20%):'}
              </span>
              <strong className={savingsPct < 15 ? 'text-amber-600 dark:text-amber-400' : 'text-sky-700 dark:text-sky-400'}>
                {savingsPct}%
              </strong>
            </div>
          </div>
        </div>

        {/* Proposals List */}
        <div className="p-5 overflow-y-auto space-y-3 flex-1">
          <div className="p-3 bg-neutral-50 dark:bg-neutral-800/40 rounded-xl text-xs text-neutral-600 dark:text-neutral-300 flex items-start gap-2 border border-neutral-200 dark:border-neutral-800">
            <Info className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <span>
              {strategy === 'rule_50_30_20'
                ? isAr
                  ? 'يُبقي النظام على الالتزامات الثابتة (الكراء، الفواتير، الديون الثابتة) ثم يضبط الأظرفة المرنة والتغذية والشياطة لتحقيق أقرب توازن لقاعدة 50/30/20 دون تجاوز الأجرة.'
                  : 'Conserve les charges fixes puis équilibre les enveloppes variables et l’épargne selon la règle 50/30/20 sans dépasser votre salaire.'
                : isAr
                ? 'يقارن النظام مبالغ الأظرفة الحالية مع ما تم صرفه فعلياً في الشهر الماضي ويضبط الأظرفة المرنة بما يناسب الأجرة المتاحة.'
                : 'Ajuste les enveloppes en fonction des dépenses réelles du mois précédent tout en respectant le plafond salarial.'}
            </span>
          </div>

          <div className="space-y-2">
            {proposal.rows.map((p, idx) => (
              <div
                key={p.item.id || idx}
                className="p-3 bg-white dark:bg-neutral-800/80 rounded-xl border border-neutral-200 dark:border-neutral-700 flex items-center justify-between gap-3 text-xs"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold text-neutral-900 dark:text-white truncate">
                      {p.item.name}
                    </span>
                    {p.isNew && (
                      <span className="px-1.5 py-0.5 rounded bg-sky-100 dark:bg-sky-950 text-sky-700 dark:text-sky-300 text-[10px] font-bold shrink-0">
                        {isAr ? 'جديد' : 'Nouveau'}
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] text-neutral-500 dark:text-neutral-400 block truncate">
                    {p.reason}
                  </span>
                </div>

                <div className="flex items-center gap-3 sm:gap-4 text-end shrink-0">
                  <div>
                    <span className="text-[10px] text-neutral-400 block">
                      {isAr ? 'الحالي' : 'Actuel'}
                    </span>
                    <span className="font-mono tabular-nums text-neutral-500 line-through">
                      {formatMAD(p.currentAllocated, lang)}
                    </span>
                  </div>

                  <ArrowRight className="w-3.5 h-3.5 text-neutral-400 rtl:rotate-180 shrink-0" />

                  <div>
                    <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold block">
                      {isAr ? 'المقترح' : 'Proposé'}
                    </span>
                    <span className="font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-300 text-sm">
                      {formatMAD(p.recommendedAllocated, lang)}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Footer with One-Click Action */}
        <div className="p-4 border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/50 flex flex-col sm:flex-row items-center justify-between gap-3">
          <span className="text-xs text-neutral-500 dark:text-neutral-400">
            {isAr
              ? 'ضغطة واحدة تعيد ضبط مبالغ أظرفة هذا الشهر وتقسيم أسابيع التغذية.'
              : 'Appliquez cette répartition immédiatement à toutes vos enveloppes.'}
          </span>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 sm:flex-none px-4 py-2.5 bg-neutral-200 dark:bg-neutral-800 hover:bg-neutral-300 dark:hover:bg-neutral-700 text-neutral-800 dark:text-neutral-200 rounded-xl text-xs font-semibold transition-colors cursor-pointer"
            >
              {isAr ? 'إلغاء' : 'Annuler'}
            </button>

            <button
              type="button"
              onClick={handleApply}
              disabled={isApplying || successApplied}
              className="flex-1 sm:flex-none px-5 py-2.5 bg-gradient-to-r from-[#0F766E] to-[#059669] hover:brightness-105 text-white rounded-xl text-xs font-bold transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer"
            >
              {successApplied ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-white" />
                  <span>{isAr ? 'تم تطبيق التوزيع بنجاح!' : 'Appliqué avec succès !'}</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4 text-amber-300" />
                  <span>
                    {strategy === 'rule_50_30_20'
                      ? isAr
                        ? 'تطبيق توازن 50/30/20 على الأظرفة'
                        : 'Appliquer 50/30/20 en 1 clic'
                      : isAr
                      ? 'تطبيق التوزيع الذكي'
                      : 'Appliquer la répartition'}
                  </span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
