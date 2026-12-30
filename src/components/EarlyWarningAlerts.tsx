import React, { useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  ArrowRight,
  Volume2,
  BellRing,
  Zap,
  RotateCcw,
} from 'lucide-react';
import { MonthBudget } from '../types/budget';
import { formatMAD, getActiveFinancialWeek, getBudgetTotalResources } from '../utils/budgetUtils';
import { Language } from '../i18n/translations';
import { playTapSound, playNotificationRingtoneByState, speakText } from '../services/audioService';
import { SwipeableNotificationBanner } from './SwipeableNotificationBanner';

export interface EarlyWarningItem {
  id: string;
  type: 'unusual_expense' | 'envelope_fast' | 'bill_approaching' | 'deficit_risk';
  severity: 'high' | 'medium' | 'info';
  title: string;
  description: string;
  advice: string;
  actionLabel?: string;
  actionKey?: string;
}

interface EarlyWarningAlertsProps {
  currentBudget: MonthBudget;
  lang: Language;
  onNavigateToTab?: (tabId: string) => void;
  onOpenAdvisor?: () => void;
  onOpenAutoFixed?: () => void;
  onOpenEmergencyMode?: () => void;
  onOpenReconciliation?: () => void;
}

export const EarlyWarningAlerts: React.FC<EarlyWarningAlertsProps> = ({
  currentBudget,
  lang,
  onNavigateToTab,
  onOpenAdvisor,
  onOpenAutoFixed,
  onOpenEmergencyMode,
  onOpenReconciliation,
}) => {
  const [isExpanded, setIsExpanded] = useState<boolean>(true);
  const storageKey = `mizaniyati_early_warnings_dismissed_v1_${currentBudget.id}`;
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) return new Set();
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? new Set(parsed.filter((x) => typeof x === 'string')) : new Set();
    } catch {
      return new Set();
    }
  });

  React.useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) {
        setDismissedIds(new Set());
        return;
      }
      const parsed = JSON.parse(raw);
      setDismissedIds(
        Array.isArray(parsed) ? new Set(parsed.filter((x) => typeof x === 'string')) : new Set()
      );
    } catch {
      setDismissedIds(new Set());
    }
  }, [storageKey]);

  const readTimerRef = React.useRef<number | null>(null);
  React.useEffect(() => {
    return () => {
      if (readTimerRef.current !== null) {
        window.clearTimeout(readTimerRef.current);
        readTimerRef.current = null;
      }
    };
  }, []);

  const persistDismissed = (next: Set<string>) => {
    setDismissedIds(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(Array.from(next)));
    } catch {}
  };

  const today = new Date();
  const todayDay = today.getDate();
  const salary = getBudgetTotalResources(currentBudget);

  // Active Financial Week for days left in cycle
  getActiveFinancialWeek(currentBudget, lang);

  const warnings: EarlyWarningItem[] = [];

  // 1. Deficit Risk: Spending > Income or allocated > total resources
  const totalAllocated = currentBudget.items.reduce((s, i) => s + (i.allocatedAmount || 0), 0);
  if (totalAllocated > salary && salary > 0) {
    warnings.push({
      id: 'deficit-allocated',
      type: 'deficit_risk',
      severity: 'high',
      title: lang === 'ar' ? 'إنذار مبكر: الميزانية الموزعة أكبر من المداخيل' : 'Alerte déficit : Dépenses prévues supérieures aux ressources',
      description: lang === 'ar'
        ? `المجموع المخصص للأظرفة (${formatMAD(totalAllocated, lang)}) يفوق مداخيلك (${formatMAD(salary, lang)}) بفارق ${formatMAD(totalAllocated - salary, lang)}.`
        : `Total alloué (${formatMAD(totalAllocated, lang)}) dépasse vos ressources (${formatMAD(salary, lang)}).`,
      advice: lang === 'ar' ? 'قم بتقليص أظرفة الكماليات أو تفعيل وضعية الطوارئ لتفادي عجز نهاية الشهر.' : 'Réduisez les loisirs ou activez le mode urgence.',
      actionLabel: lang === 'ar' ? 'استشارة المستشار الذكي ✨' : 'Conseil IA',
      actionKey: 'advisor',
    });
  }

  // 2. Upcoming bills due in 1-3 days
  const pendingFixedBills = currentBudget.items.filter((item) => {
    if (item.expenseType !== 'fixed' || item.isPaid) return false;
    const echeance = item.dueDay;
    if (!echeance) return false;
    // Approaching if due within 3 days or today
    const diff = echeance - todayDay;
    return (diff >= 0 && diff <= 3) || (diff < 0 && Math.abs(diff) <= 2);
  });

  if (pendingFixedBills.length > 0) {
    const totalBills = pendingFixedBills.reduce((s, i) => s + (i.allocatedAmount || 0), 0);
    const names = pendingFixedBills.map((i) => i.name).slice(0, 3).join('، ');
    warnings.push({
      id: 'bills-approaching',
      type: 'bill_approaching',
      severity: 'high',
      title: lang === 'ar' ? 'إنذار مبكر: فواتير والتزامات قريبة الأجل' : 'Factures et échéances imminentes',
      description: lang === 'ar'
        ? `لديك ${pendingFixedBills.length} أداءات مستحقة قريباً (${names}) بمجموع ${formatMAD(totalBills, lang)}.`
        : `${pendingFixedBills.length} factures à régler (${formatMAD(totalBills, lang)}).`,
      advice: lang === 'ar' ? 'احتفظ بهذا المبلغ في حسابك ولا تصرفه في المشتريات اليومية.' : 'Réservez cette somme dès aujourd’hui.',
      actionLabel: lang === 'ar' ? 'جدول الفواتير والتسجيل التلقائي' : 'Gérer les factures',
      actionKey: 'auto_fixed',
    });
  }

  // 3. Envelope Depleting Fast (غادي يسالي بكري)
  currentBudget.items.forEach((item) => {
    if (item.expenseType === 'fixed' || item.allocatedAmount <= 0) return;
    const itemSpent = currentBudget.expenses
      .filter((e) => e.itemId === item.id)
      .reduce((s, e) => s + e.amount, 0);
    const ratio = (itemSpent / item.allocatedAmount) * 100;

    // If spent > 70% and we are in first half of month/cycle
    if (ratio >= 70 && todayDay <= 20) {
      warnings.push({
        id: `envelope-fast-${item.id}`,
        type: 'envelope_fast',
        severity: 'medium',
        title: lang === 'ar' ? `إنذار: ظرف «${item.name}» غادي يسالي بكري!` : `Enveloppe « ${item.name} » s'épuise vite !`,
        description: lang === 'ar'
          ? `صرفت ${formatMAD(itemSpent, lang)} من أصل ${formatMAD(item.allocatedAmount, lang)} (${ratio.toFixed(0)}%) بينما ما زال الكثير من أيام الشهر.`
          : `Déjà ${ratio.toFixed(0)}% consommé (${formatMAD(itemSpent, lang)} / ${formatMAD(item.allocatedAmount, lang)}).`,
        advice: lang === 'ar' ? 'فرمل المصاريف في هذا الظرف أو حول جزءاً من شياطة الأظرفة الأخرى.' : 'Freinez les dépenses dans cette catégorie.',
        actionLabel: lang === 'ar' ? 'تعديل الأظرفة' : 'Voir enveloppes',
        actionKey: 'envelopes',
      });
    }
  });

  // 4. Unusual Expense (>= 350 MAD non-fixed or direct unlinked expense)
  const recentUnusual = currentBudget.expenses.find((exp) => {
    if (exp.amount < 350 || exp.isAdjustment) return false;
    const matchingItem = exp.itemId ? currentBudget.items.find((i) => i.id === exp.itemId) : undefined;
    return !matchingItem || matchingItem.expenseType !== 'fixed';
  });

  if (recentUnusual) {
    warnings.push({
      id: `unusual-${recentUnusual.id}`,
      type: 'unusual_expense',
      severity: 'medium',
      title: lang === 'ar' ? 'إنذار مبكر: مصروف غير عادي مسجل مؤخراً' : 'Dépense inhabituelle détectée',
      description: lang === 'ar'
        ? `تم تسجيل مصروف استثنائي بمبلغ ${formatMAD(recentUnusual.amount, lang)} في «${recentUnusual.description}».`
        : `Dépense élevée de ${formatMAD(recentUnusual.amount, lang)} (${recentUnusual.description}).`,
      advice: lang === 'ar' ? 'تأكد أن هذا المصروف ضروري، واستعمل شياطة الاحتياط لامتصاص الأثر دون المساس بمصاريف الأكل.' : 'Vérifiez la balance de l’enveloppe.',
      actionLabel: lang === 'ar' ? 'تسوية الرصيد' : 'Régulariser',
      actionKey: 'reconciliation',
    });
  }

  const activeWarnings = warnings.filter((w) => !dismissedIds.has(w.id));
  const dismissedCount = warnings.length - activeWarnings.length;

  const activeHighSig = activeWarnings
    .filter((w) => w.severity === 'high')
    .map((w) => w.id)
    .join('|');
  const lastSpokenHighSigRef = React.useRef<string>(activeHighSig);

  React.useEffect(() => {
    if (!activeHighSig || activeHighSig === lastSpokenHighSigRef.current) {
      lastSpokenHighSigRef.current = activeHighSig;
      return;
    }
    lastSpokenHighSigRef.current = activeHighSig;
    playNotificationRingtoneByState({ severity: 'high' });
  }, [activeHighSig]);

  if (warnings.length === 0) return null;

  if (activeWarnings.length === 0) {
    return (
      <div className="flex items-center justify-end">
        <button
          type="button"
          onClick={() => persistDismissed(new Set())}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-neutral-100 dark:bg-neutral-800/80 border border-neutral-200 dark:border-neutral-700 text-[11px] font-bold text-neutral-600 dark:text-neutral-300 hover:border-amber-400 transition-colors"
        >
          <RotateCcw className="w-3 h-3" />
          <span>
            {lang === 'ar'
              ? `الرجوع إلى الإنذارات المخفية (${dismissedCount})`
              : `Réafficher les alertes masquées (${dismissedCount})`}
          </span>
        </button>
      </div>
    );
  }

  const handleActionClick = (actionKey?: string) => {
    playTapSound();
    if (!actionKey) return;
    if (actionKey === 'advisor' && onOpenAdvisor) onOpenAdvisor();
    else if (actionKey === 'auto_fixed' && onOpenAutoFixed) onOpenAutoFixed();
    else if (actionKey === 'emergency' && onOpenEmergencyMode) onOpenEmergencyMode();
    else if (actionKey === 'reconciliation' && onOpenReconciliation) onOpenReconciliation();
    else if (actionKey === 'envelopes' && onNavigateToTab) onNavigateToTab('envelopes');
  };

  const handleReadAlerts = () => {
    playNotificationRingtoneByState({
      severity: activeWarnings.some((w) => w.severity === 'high') ? 'high' : 'medium',
      force: true,
    });
    const count = activeWarnings.length;
    const textAr = `أخي فهد، نظام الإنذار المبكر رصد ${count} ملاحظات استباقية لميزانيتك: ${activeWarnings.map((w) => w.title).join('. ')}. ننصحك بمراجعتها للحفاظ على سلامة الرصيد.`;
    const textFr = `Frère Fahd, le système d'alerte précoce signale ${count} points d'attention : ${activeWarnings.map((w) => w.title).join('. ')}.`;
    if (readTimerRef.current !== null) {
      window.clearTimeout(readTimerRef.current);
    }
    readTimerRef.current = window.setTimeout(() => {
      readTimerRef.current = null;
      speakText(lang === 'ar' ? textAr : textFr, lang);
    }, 450);
  };

  return (
    <div className="bg-gradient-to-r from-amber-50/90 via-rose-50/70 to-white dark:from-amber-950/40 dark:via-rose-950/30 dark:to-[#111827] rounded-3xl border border-amber-300/80 dark:border-amber-500/40 p-4 sm:p-5 shadow-xs relative overflow-hidden animate-in fade-in duration-300">
      <div className="flex items-center justify-between gap-3 mb-3">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-2xl bg-amber-500/20 border border-amber-400/40 text-amber-600 dark:text-amber-400 flex items-center justify-center font-bold shrink-0">
            <BellRing className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-black text-sm sm:text-base text-slate-900 dark:text-white flex items-center gap-1.5">
                <span>{lang === 'ar' ? 'نظام الإنذار المبكر الذكي' : 'Système d’Alerte Précoce'}</span>
                <span className="text-[10px] font-black font-mono tabular-nums px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30">
                  {activeWarnings.length} {lang === 'ar' ? 'تنبيهات' : 'alertes'}
                </span>
              </span>
              <button
                type="button"
                onClick={handleReadAlerts}
                title={lang === 'ar' ? 'استماع للإنذارات المبكرة' : 'Écouter les alertes'}
                aria-label={lang === 'ar' ? 'استماع للإنذارات المبكرة' : 'Écouter les alertes'}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-amber-700 dark:text-amber-400 hover:bg-amber-100/80 dark:hover:bg-amber-950/40 transition-colors cursor-pointer"
              >
                <Volume2 className="w-4 h-4" />
              </button>
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
              {lang === 'ar'
                ? 'تنبيهات استباقية قبل وقوع العجز أو ضياع الميزانية'
                : 'Alertes proactives avant dépassement de votre budget'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {onOpenEmergencyMode && (
            <button
              type="button"
              onClick={onOpenEmergencyMode}
              className="min-h-[36px] px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition-all shadow-xs flex items-center gap-1 active:scale-95 cursor-pointer"
            >
              <Zap className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{lang === 'ar' ? 'وضعية الطوارئ' : 'Urgence'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsExpanded(!isExpanded)}
            aria-label={isExpanded ? (lang === 'ar' ? 'طي التنبيهات' : 'Réduire') : (lang === 'ar' ? 'توسيع التنبيهات' : 'Déplier')}
            className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-white/70 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            {isExpanded ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {isExpanded && (
        <div className="space-y-2.5 mt-2">
          {activeWarnings.map((warning) => (
            <SwipeableNotificationBanner
              key={warning.id}
              onDismiss={() => persistDismissed(new Set([...dismissedIds, warning.id]))}
              className={`p-3.5 rounded-2xl border transition-all flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 cursor-grab active:cursor-grabbing ${
                warning.severity === 'high'
                  ? 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800/60'
                  : 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/60'
              }`}
            >
              <div className="flex items-start gap-2.5">
                <div
                  className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                    warning.severity === 'high'
                      ? 'bg-rose-500/20 text-rose-600 dark:text-rose-400'
                      : 'bg-amber-500/20 text-amber-600 dark:text-amber-400'
                  }`}
                >
                  <AlertTriangle className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-xs sm:text-sm font-extrabold text-neutral-900 dark:text-white">
                    {warning.title}
                  </h4>
                  <p className="text-xs text-neutral-600 dark:text-neutral-300 mt-0.5">
                    {warning.description}
                  </p>
                  <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 mt-1 flex items-center gap-1">
                    <span>💡 {warning.advice}</span>
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
                {warning.actionLabel && (
                  <button
                    type="button"
                    onClick={() => handleActionClick(warning.actionKey)}
                    className="px-3 py-1.5 bg-neutral-900 hover:bg-black dark:bg-white dark:hover:bg-neutral-100 text-white dark:text-neutral-900 text-xs font-bold rounded-xl transition-all shadow-xs flex items-center gap-1"
                  >
                    <span>{warning.actionLabel}</span>
                    <ArrowRight className="w-3 h-3 rtl:rotate-180" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => persistDismissed(new Set([...dismissedIds, warning.id]))}
                  className="text-xs text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200 p-1"
                  title={lang === 'ar' ? 'إخفاء' : 'Ignorer'}
                >
                  ✕
                </button>
              </div>
            </SwipeableNotificationBanner>
          ))}
        </div>
      )}
    </div>
  );
};
