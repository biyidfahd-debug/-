import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Zap,
  ShieldCheck,
  CheckCircle2,
  Volume2,
} from 'lucide-react';
import { MonthBudget } from '../types/budget';
import { formatMAD, calculateSavingsBufferRemaining } from '../utils/budgetUtils';
import { Language } from '../i18n/translations';
import { playTapSound, playSuccessSound, speakText } from '../services/audioService';

interface EmergencyModeModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentBudget: MonthBudget;
  onApplyEmergencyRebalance: (
    emergencyAmount: number,
    emergencyReason: string,
    absorbedByBuffer: number,
    cutFromLuxuries: number
  ) => void;
  lang: Language;
}

export const EmergencyModeModal: React.FC<EmergencyModeModalProps> = ({
  isOpen,
  onClose,
  currentBudget,
  onApplyEmergencyRebalance,
  lang,
}) => {
  const bufferAvailable = calculateSavingsBufferRemaining(currentBudget.items, currentBudget.expenses);

  // Luxury / optional items that can be cut safely
  const luxuryItems = currentBudget.items.filter(
    (i) => i.category === 'occasions_luxuries' || i.name.includes('ملابس') || i.name.includes('خروج') || i.name.includes('ترفيه')
  );
  const totalLuxuryAllocated = luxuryItems.reduce((s, i) => s + (i.allocatedAmount || 0), 0);

  const [emergencyCost, setEmergencyCost] = useState<string>('500');
  const [reason, setReason] = useState<string>('');
  const [useBuffer, setUseBuffer] = useState<boolean>(true);
  const [cutLuxuries, setCutLuxuries] = useState<boolean>(true);
  const [isSuccess, setIsSuccess] = useState<boolean>(false);

  const wasOpenRef = useRef(false);
  const closeTimerRef = useRef<number | null>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      setEmergencyCost('500');
      setReason('');
      setUseBuffer(true);
      setCutLuxuries(true);
      setIsSuccess(false);
    } else if (!isOpen && wasOpenRef.current && closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    wasOpenRef.current = isOpen;
  }, [isOpen]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
    };
  }, []);

  const parsedCost = parseFloat(emergencyCost.trim().replace(/,/g, '.'));
  const costNum = Number.isFinite(parsedCost) && parsedCost > 0 ? parsedCost : 0;

  // Calculation of rebalance absorption
  const fromBuffer = useBuffer ? Math.min(costNum, bufferAvailable) : 0;
  const remainingAfterBuffer = Math.max(0, costNum - fromBuffer);
  const fromLuxuries = cutLuxuries ? Math.min(remainingAfterBuffer, totalLuxuryAllocated) : 0;
  const deficitLeft = Math.max(0, remainingAfterBuffer - fromLuxuries);

  const handleApply = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSuccess || costNum <= 0) return;

    playSuccessSound();
    onApplyEmergencyRebalance(
      costNum,
      reason.trim() || (lang === 'ar' ? 'مصروف طوارئ مفاجئ' : 'Dépense urgente'),
      fromBuffer,
      fromLuxuries
    );

    setIsSuccess(true);
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
    }
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      setIsSuccess(false);
      onCloseRef.current();
    }, 900);
  };

  const handleReadEmergencyPlan = () => {
    playTapSound();
    const textAr = `أخي فهد، وضعية الطوارئ لمبلغ ${costNum} درهم: سنقوم بتغطية ${fromBuffer} درهم من شياطة الاحتياط، و${fromLuxuries} درهم من خفض كماليات الترفيه. وميزانية الأغذية والفواتير لن تمس أبداً.`;
    const textFr = `Frère Fahd, le plan d'urgence pour ${costNum} MAD : ${fromBuffer} MAD pris sur la réserve, ${fromLuxuries} MAD réduits sur les loisirs. Votre budget courses et factures reste intact.`;
    speakText(lang === 'ar' ? textAr : textFr, lang);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs">
      <div className="relative w-full max-w-lg bg-white dark:bg-neutral-900 rounded-3xl shadow-2xl border border-rose-500/30 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="p-5 sm:p-6 bg-gradient-to-r from-rose-900 via-neutral-900 to-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-rose-500/20 border border-rose-400/40 text-rose-400 flex items-center justify-center text-xl shadow-inner animate-pulse">
              <Zap className="w-6 h-6 fill-rose-500 text-rose-500" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-black text-white">
                  {lang === 'ar' ? 'وضعية الطوارئ (Mode Urgence)' : 'Mode Urgence'}
                </h2>
                <button
                  type="button"
                  onClick={handleReadEmergencyPlan}
                  title={lang === 'ar' ? 'استماع لخطة الطوارئ' : 'Écouter le plan'}
                  className="p-1 rounded-lg text-rose-300 hover:text-white hover:bg-white/10"
                >
                  <Volume2 className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-rose-200/80 mt-0.5">
                {lang === 'ar'
                  ? 'حل استباقي للمصاريف الفجائية دون نسف الأظرفة الأساسية'
                  : 'Absorption des imprévus sans déstabiliser vos charges fixes'}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-xl text-white/70 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <form onSubmit={handleApply} className="p-5 sm:p-6 space-y-4">
          <div>
            <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
              {lang === 'ar' ? 'مبلغ الطارئ المفاجئ (د.م)*' : 'Montant de l’urgence (MAD)*'}
            </label>
            <input
              type="number"
              step="any"
              required
              value={emergencyCost}
              onChange={(e) => setEmergencyCost(e.target.value)}
              className="w-full px-4 py-3 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-2xl text-lg font-mono font-black text-neutral-900 dark:text-white focus:outline-rose-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
              {lang === 'ar' ? 'سبب الطارئ (طبيب، إصلاح سيارة، سباكة...)' : 'Motif de l’urgence'}
            </label>
            <input
              type="text"
              placeholder={lang === 'ar' ? 'مثال: طبيب أسنان، إصلاح صنبور، عطب سيارة...' : 'Ex: Médecin, réparation voiture...'}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full px-4 py-2.5 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-sm text-neutral-900 dark:text-white focus:outline-rose-500"
            />
          </div>

          {/* Smart Absorption Breakdown */}
          <div className="p-4 rounded-2xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200/80 dark:border-neutral-700/80 space-y-3">
            <h4 className="text-xs font-extrabold text-neutral-900 dark:text-white flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-500" />
              <span>{lang === 'ar' ? 'خطة الامتصاص الذكي المقترحة:' : 'Plan d’absorption recommandé :'}</span>
            </h4>

            <div className="space-y-2 text-xs">
              <label className="flex items-center justify-between p-2 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200/60 dark:border-neutral-800 cursor-pointer">
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={useBuffer}
                    onChange={(e) => setUseBuffer(e.target.checked)}
                    className="w-4 h-4 text-emerald-600 rounded"
                  />
                  <span>{lang === 'ar' ? 'شياطة الاحتياط المتوفرة' : 'Réserve d’urgence'}</span>
                </div>
                <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                  -{formatMAD(fromBuffer, lang)} (متاح {formatMAD(bufferAvailable, lang)})
                </span>
              </label>

              <label className="flex items-center justify-between p-2 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200/60 dark:border-neutral-800 cursor-pointer">
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={cutLuxuries}
                    onChange={(e) => setCutLuxuries(e.target.checked)}
                    className="w-4 h-4 text-amber-600 rounded"
                  />
                  <span>{lang === 'ar' ? 'تقليص أظرفة الترفيه والكماليات' : 'Réduire les loisirs'}</span>
                </div>
                <span className="font-mono font-bold text-amber-600 dark:text-amber-400">
                  -{formatMAD(fromLuxuries, lang)} (متاح {formatMAD(totalLuxuryAllocated, lang)})
                </span>
              </label>
            </div>

            <div className="pt-2 border-t border-neutral-200 dark:border-neutral-700 flex items-center justify-between font-bold text-xs">
              <span>{lang === 'ar' ? 'حالة الميزانية بعد الامتصاص:' : 'Statut post-absorption :'}</span>
              <span className={deficitLeft > 0 ? 'text-rose-600' : 'text-emerald-600'}>
                {deficitLeft === 0
                  ? (lang === 'ar' ? 'مغطى 100% بدون عجز 🛡️' : 'Couvert à 100% 🛡️')
                  : (lang === 'ar' ? `عجز متبقي: ${formatMAD(deficitLeft, lang)}` : `Déficit restant : ${formatMAD(deficitLeft, lang)}`)}
              </span>
            </div>
          </div>

          {isSuccess && (
            <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 rounded-xl text-xs font-bold flex items-center gap-2 animate-in fade-in">
              <CheckCircle2 className="w-4 h-4" />
              <span>{lang === 'ar' ? 'تم تفعيل وضعية الطوارئ وإعادة موازنة الأظرفة بنجاح!' : 'Plan d’urgence appliqué avec succès !'}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl text-xs font-bold text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800"
            >
              {lang === 'ar' ? 'إلغاء' : 'Annuler'}
            </button>

            <button
              type="submit"
              className="px-6 py-2.5 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white shadow-md flex items-center gap-1.5 active:scale-95"
            >
              <Zap className="w-4 h-4" />
              <span>{lang === 'ar' ? 'تطبيق خطة الطوارئ ⚡' : 'Activer le plan ⚡'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
