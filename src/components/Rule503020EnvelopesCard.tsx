import React from 'react';
import {
  PieChart,
  Layers,
  Sparkles,
  Plus,
  AlertTriangle,
  CheckCircle2,
  ArrowUpRight,
} from 'lucide-react';
import { MonthBudget, CategoryMeta } from '../types/budget';
import { Language } from '../i18n/translations';
import {
  calculate503020Summary,
  formatMAD,
  Rule503020PillarKey,
} from '../utils/budgetUtils';
import { playTapSound } from '../services/audioService';

interface Rule503020EnvelopesCardProps {
  currentBudget: MonthBudget;
  categoriesMeta: CategoryMeta[];
  lang: Language;
  compact?: boolean;
  onOpenEnvelopes: () => void;
  onOpenPaydayDistribution?: () => void;
  onOpenAddExpense?: () => void;
}

export const Rule503020EnvelopesCard: React.FC<Rule503020EnvelopesCardProps> = ({
  currentBudget,
  categoriesMeta,
  lang,
  compact = false,
  onOpenEnvelopes,
  onOpenPaydayDistribution,
  onOpenAddExpense,
}) => {
  const isAr = lang === 'ar';
  const summary = calculate503020Summary(currentBudget, categoriesMeta, lang);

  const pillarConfigs: {
    key: Rule503020PillarKey;
    title: string;
    subtitle: string;
    targetLabel: string;
    accentText: string;
    softBg: string;
    border: string;
    barHealthy: string;
  }[] = [
    {
      key: 'needs',
      title: isAr ? 'الأساسيات والتغذية' : 'Besoins & Alimentation',
      subtitle: isAr ? 'السكن، الفواتير، السوق، النقل' : 'Loyer, factures, courses, transport',
      targetLabel: '50%',
      accentText: 'text-teal-700 dark:text-emerald-400',
      softBg: 'bg-emerald-50/55 dark:bg-emerald-950/20',
      border: 'border-emerald-200/80 dark:border-emerald-900/50',
      barHealthy: 'bg-teal-600 dark:bg-emerald-500',
    },
    {
      key: 'wants',
      title: isAr ? 'الكماليات و Divers' : 'Envies, Loisirs & Divers',
      subtitle: isAr ? 'المناسبات، الخرجات، المتنوعات' : 'Loisirs, sorties, imprévus',
      targetLabel: '30%',
      accentText: 'text-amber-700 dark:text-amber-400',
      softBg: 'bg-amber-50/55 dark:bg-amber-950/20',
      border: 'border-amber-200/80 dark:border-amber-900/50',
      barHealthy: 'bg-amber-500 dark:bg-amber-400',
    },
    {
      key: 'savings',
      title: isAr ? 'الادخار والديون' : 'Épargne & Dettes',
      subtitle: isAr ? 'شياطة الاحتياط، الأهداف، القروض' : 'Réserve, objectifs & dettes',
      targetLabel: '20%',
      accentText: 'text-sky-700 dark:text-sky-400',
      softBg: 'bg-sky-50/55 dark:bg-sky-950/20',
      border: 'border-sky-200/80 dark:border-sky-900/50',
      barHealthy: 'bg-sky-600 dark:bg-sky-500',
    },
  ];

  return (
    <section
      className={`bg-white dark:bg-[#111827] rounded-3xl border border-slate-200 dark:border-slate-800 ${
        compact ? 'p-3.5 space-y-3' : 'p-5 sm:p-6 space-y-4'
      }`}
    >
      {/* Card Header */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className={`${
              compact ? 'w-8 h-8 rounded-xl' : 'w-9 h-9 rounded-2xl'
            } bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 text-teal-700 dark:text-emerald-400 flex items-center justify-center shrink-0`}
          >
            <PieChart className={compact ? 'w-4 h-4' : 'w-4.5 h-4.5'} />
          </span>
          <div className="min-w-0">
            <h2
              className={`${
                compact ? 'text-xs sm:text-sm' : 'text-sm sm:text-base'
              } font-extrabold text-slate-900 dark:text-white truncate`}
            >
              {isAr ? 'نظام الأظرفة وقاعدة 50 / 30 / 20' : 'Enveloppes & Règle 50 / 30 / 20'}
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {isAr
                ? `توزيع الأظرفة: ${formatMAD(summary.totalAllocated, lang)} · مصروف حر: ${formatMAD(summary.directFreeSpent, lang)}`
                : `Alloué : ${formatMAD(summary.totalAllocated, lang)} · Direct libre : ${formatMAD(summary.directFreeSpent, lang)}`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span
            className={`px-2.5 py-1 rounded-xl border text-[11px] font-bold font-mono tabular-nums inline-flex items-center gap-1 ${
              summary.isPlanBalanced
                ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300'
            }`}
          >
            {summary.isPlanBalanced ? (
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>
              {isAr ? `توازن ${summary.adherenceScore}%` : `Équilibre ${summary.adherenceScore}%`}
            </span>
          </span>

          <button
            type="button"
            onClick={() => {
              playTapSound();
              onOpenEnvelopes();
            }}
            className="min-h-[34px] px-2.5 py-1 rounded-xl bg-slate-100 hover:bg-teal-50 dark:bg-slate-800 dark:hover:bg-teal-950/50 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-xs font-bold inline-flex items-center gap-1 transition-colors cursor-pointer"
          >
            <Layers className="w-3.5 h-3.5 text-teal-700 dark:text-emerald-400 shrink-0" />
            <span>{isAr ? 'الأظرفة' : 'Enveloppes'}</span>
            <ArrowUpRight className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* 3 Pillars Grid */}
      <div className={`grid grid-cols-1 ${compact ? 'gap-2.5' : 'md:grid-cols-3 gap-3'}`}>
        {pillarConfigs.map((cfg) => {
          const p = summary.pillars[cfg.key];
          const isOver = p.status === 'over';
          const isLowSavings = cfg.key === 'savings' && p.status === 'low';
          const fillPct =
            p.targetAmount > 0
              ? Math.min(100, Math.round((p.effectiveAmount / p.targetAmount) * 100))
              : 0;
          const barClass = isOver
            ? 'bg-rose-600 dark:bg-rose-500'
            : p.status === 'near' || isLowSavings
            ? 'bg-amber-500'
            : cfg.barHealthy;

          return (
            <button
              key={cfg.key}
              type="button"
              onClick={() => {
                playTapSound();
                onOpenEnvelopes();
              }}
              className={`text-start rounded-2xl border ${cfg.softBg} ${cfg.border} hover:border-teal-500/60 transition-colors cursor-pointer ${
                compact ? 'p-3 space-y-2' : 'p-4 space-y-2.5'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                      {cfg.title}
                    </span>
                    <span className={`text-[10.5px] font-black font-mono tabular-nums ${cfg.accentText}`}>
                      ({cfg.targetLabel})
                    </span>
                  </div>
                  {!compact && (
                    <p className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {cfg.subtitle}
                    </p>
                  )}
                </div>

                <div className="text-end shrink-0">
                  <span
                    className={`text-xs font-black font-mono tabular-nums ${
                      isOver
                        ? 'text-rose-600 dark:text-rose-400'
                        : isLowSavings
                        ? 'text-amber-600 dark:text-amber-400'
                        : cfg.accentText
                    }`}
                  >
                    {p.effectivePct}%
                  </span>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 block font-mono tabular-nums">
                    {isAr ? `الهدف ${cfg.targetLabel}` : `Cible ${cfg.targetLabel}`}
                  </span>
                </div>
              </div>

              {/* Progress Bar */}
              <div className="relative w-full h-2.5 rounded-full bg-white/80 dark:bg-slate-800 overflow-hidden p-0.5 border border-slate-200/70 dark:border-slate-700/70">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${barClass}`}
                  style={{ width: `${p.effectiveAmount > 0 ? Math.max(4, fillPct) : 0}%` }}
                />
              </div>

              {/* Numbers Row: Allocated in Envelopes vs Actual/Effective */}
              <div className="grid grid-cols-2 gap-2 text-[10.5px] font-mono tabular-nums pt-0.5">
                <div>
                  <span className="text-slate-500 dark:text-slate-400 font-sans block">
                    {isAr ? 'مخصص الأظرفة:' : 'Alloué env. :'}
                  </span>
                  <strong className="text-slate-900 dark:text-white">
                    {formatMAD(p.allocated, lang)}{' '}
                    <span className="text-[10px] font-normal text-slate-500 dark:text-slate-400">
                      ({p.allocatedPct}%)
                    </span>
                  </strong>
                </div>

                <div className="text-end">
                  <span className="text-slate-500 dark:text-slate-400 font-sans block">
                    {cfg.key === 'savings'
                      ? isAr
                        ? 'المحفوظ + المسدد:'
                        : 'Épargné + Dettes :'
                      : isAr
                      ? 'المصروف الفعلي:'
                      : 'Dépensé réel :'}
                  </span>
                  <strong
                    className={
                      isOver
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-slate-900 dark:text-white'
                    }
                  >
                    {formatMAD(p.effectiveAmount, lang)}
                  </strong>
                </div>
              </div>

              {/* Status Footer Line */}
              <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-200/60 dark:border-slate-800/70 text-[10.5px]">
                <span className="text-slate-600 dark:text-slate-300 font-mono tabular-nums truncate">
                  {isAr ? `السقف (${cfg.targetLabel}): ` : `Cible (${cfg.targetLabel}) : `}
                  {formatMAD(p.targetAmount, lang)}
                </span>
                <span
                  className={`font-bold shrink-0 ${
                    isOver
                      ? 'text-rose-600 dark:text-rose-400'
                      : isLowSavings
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-teal-700 dark:text-emerald-400'
                  }`}
                >
                  {isOver
                    ? isAr
                      ? `تجاوز ${formatMAD(Math.abs(p.remainingToTarget), lang)}`
                      : `Excès ${formatMAD(Math.abs(p.remainingToTarget), lang)}`
                    : cfg.key === 'savings'
                    ? p.remainingToTarget <= 0
                      ? isAr
                        ? 'هدف 20% محقق'
                        : 'Cible 20% atteinte'
                      : isAr
                      ? `ينقص ${formatMAD(p.remainingToTarget, lang)}`
                      : `Manque ${formatMAD(p.remainingToTarget, lang)}`
                    : isAr
                    ? `متاح ${formatMAD(Math.max(0, p.remainingToTarget), lang)}`
                    : `Reste ${formatMAD(Math.max(0, p.remainingToTarget), lang)}`}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Action / Guidance Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
        <div className="text-[11px] text-slate-600 dark:text-slate-300">
          {Math.abs(summary.unallocatedSalary) > 1 ? (
            summary.unallocatedSalary > 0 ? (
              <span>
                {isAr
                  ? `يوجد ${formatMAD(summary.unallocatedSalary, lang)} غير موزع على الأظرفة — يمكنك تفعيل التوازن التلقائي.`
                  : `${formatMAD(summary.unallocatedSalary, lang)} non encore répartis dans les enveloppes.`}
              </span>
            ) : (
              <span className="text-rose-600 dark:text-rose-400 font-semibold">
                {isAr
                  ? `مجموع مخصصات الأظرفة يفوق الأجرة بـ ${formatMAD(Math.abs(summary.unallocatedSalary), lang)}.`
                  : `Les enveloppes dépassent le salaire de ${formatMAD(Math.abs(summary.unallocatedSalary), lang)}.`}
              </span>
            )
          ) : (
            <span>
              {isAr
                ? 'كل مصروف يومي (من ظرف أو حر مباشر) يُحدِّث مؤشرات 50/30/20 لحظياً.'
                : 'Chaque dépense (enveloppe ou libre) met à jour le suivi 50/30/20 en direct.'}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onOpenPaydayDistribution && (
            <button
              type="button"
              onClick={() => {
                playTapSound();
                onOpenPaydayDistribution();
              }}
              className="min-h-[36px] px-3 py-1.5 rounded-xl bg-teal-50 dark:bg-teal-950/60 hover:bg-teal-100 dark:hover:bg-teal-900/60 border border-teal-200 dark:border-teal-800 text-teal-800 dark:text-emerald-300 text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>{isAr ? 'موازنة 50/30/20 للأظرفة' : 'Équilibrer 50/30/20'}</span>
            </button>
          )}
          {onOpenAddExpense && (
            <button
              type="button"
              onClick={() => {
                playTapSound();
                onOpenAddExpense();
              }}
              className="min-h-[36px] px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span>{isAr ? 'صرف يومي / حر' : 'Dépense libre / env.'}</span>
            </button>
          )}
        </div>
      </div>
    </section>
  );
};
