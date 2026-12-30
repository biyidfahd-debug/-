import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  ArrowRight,
  ArrowLeft,
  RefreshCw,
  CheckCircle2,
  CreditCard,
  Sparkles,
  Wallet,
  Check,
} from 'lucide-react';
import { MonthBudget, AutoRolloverSettings } from '../types/budget';
import {
  formatMAD,
  calculateTotalSpent,
  calculateUnpaidDebts,
  getMonthLabel,
} from '../utils/budgetUtils';
import { Language, TRANSLATIONS } from '../i18n/translations';
import { playTapSound, playSuccessSound } from '../services/audioService';

interface RolloverModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentBudget: MonthBudget;
  onApplyRollover: (
    targetYear: number,
    targetMonth: number,
    carriedAmount: number,
    unpaidDebts: number,
    destination: 'rehausser_salaire' | 'epargne_buffer' | 'smart_distribute'
  ) => void;
  autoRolloverSettings?: AutoRolloverSettings;
  onSaveAutoRolloverSettings?: (settings: AutoRolloverSettings) => void;
  lang: Language;
}

export const RolloverModal: React.FC<RolloverModalProps> = ({
  isOpen,
  onClose,
  currentBudget,
  onApplyRollover,
  autoRolloverSettings = { enabled: false, mode: 'manual', destination: 'rehausser_salaire' },
  onSaveAutoRolloverSettings,
  lang,
}) => {
  const t = TRANSLATIONS[lang];
  const { year, month, items, expenses, salary } = currentBudget;

  const defaultNextMonth = month === 12 ? 1 : month + 1;
  const defaultNextYear = month === 12 ? year + 1 : year;

  const [targetYear, setTargetYear] = useState<number>(defaultNextYear);
  const [targetMonth, setTargetMonth] = useState<number>(defaultNextMonth);

  // Exact real remaining solde of the current month
  const totalSpent = calculateTotalSpent(expenses);
  const realSoldeRestant = Math.max(0, salary - totalSpent);
  const unpaidDebts = calculateUnpaidDebts(items);

  const [activeTab, setActiveTab] = useState<'manual' | 'auto'>('manual');
  const [customSolde, setCustomSolde] = useState<string>(realSoldeRestant.toFixed(2));
  const [customDebts, setCustomDebts] = useState<string>(unpaidDebts.toString());
  const [destination, setDestination] = useState<'rehausser_salaire' | 'epargne_buffer' | 'smart_distribute'>(
    autoRolloverSettings.destination || 'rehausser_salaire'
  );

  const [autoEnabled, setAutoEnabled] = useState<boolean>(autoRolloverSettings.enabled);
  const [isSavedNotice, setIsSavedNotice] = useState<boolean>(false);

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
      setTargetYear(defaultNextYear);
      setTargetMonth(defaultNextMonth);
      setCustomSolde(realSoldeRestant.toFixed(2));
      setCustomDebts(unpaidDebts.toString());
      setDestination(autoRolloverSettings.destination || 'rehausser_salaire');
      setAutoEnabled(autoRolloverSettings.enabled);
      setIsSavedNotice(false);
    } else if (!isOpen && wasOpenRef.current && closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    wasOpenRef.current = isOpen;
  }, [
    isOpen,
    defaultNextYear,
    defaultNextMonth,
    realSoldeRestant,
    unpaidDebts,
    autoRolloverSettings.destination,
    autoRolloverSettings.enabled,
  ]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
    };
  }, []);

  if (!isOpen) return null;

  const handleToggleAuto = () => {
    playTapSound();
    const nextVal = !autoEnabled;
    setAutoEnabled(nextVal);
    if (onSaveAutoRolloverSettings) {
      onSaveAutoRolloverSettings({
        enabled: nextVal,
        mode: nextVal ? 'auto' : 'manual',
        destination,
      });
    }
  };

  const handleDestinationChange = (newDest: 'rehausser_salaire' | 'epargne_buffer' | 'smart_distribute') => {
    playTapSound();
    setDestination(newDest);
    if (onSaveAutoRolloverSettings && autoEnabled) {
      onSaveAutoRolloverSettings({
        enabled: autoEnabled,
        mode: 'auto',
        destination: newDest,
      });
    }
  };

  const handleConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavedNotice) return;
    playSuccessSound();
    const parsedSolde = parseFloat(customSolde.trim().replace(/,/g, '.'));
    const parsedDebts = parseFloat(customDebts.trim().replace(/,/g, '.'));
    const finalAmount = Number.isFinite(parsedSolde) ? parsedSolde : 0;
    const finalDebts = Number.isFinite(parsedDebts) ? parsedDebts : 0;

    if (onSaveAutoRolloverSettings) {
      onSaveAutoRolloverSettings({
        enabled: autoEnabled,
        mode: autoEnabled ? 'auto' : 'manual',
        destination,
      });
    }

    onApplyRollover(targetYear, targetMonth, finalAmount, finalDebts, destination);
    setIsSavedNotice(true);
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
    }
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      setIsSavedNotice(false);
      onCloseRef.current();
    }, 900);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs">
      <div className="bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200 dark:border-neutral-800 w-full max-w-lg shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200 flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="p-4 sm:p-5 bg-gradient-to-r from-emerald-800 via-teal-800 to-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-400/20 border border-amber-400/30 text-amber-300 flex items-center justify-center text-lg shadow-inner">
              🔄
            </div>
            <div>
              <h3 className="font-extrabold text-base sm:text-lg text-white flex items-center gap-2">
                <span>{lang === 'ar' ? 'الترحيل الذكي للرصيد (Le Report du Solde)' : 'Report Intelligent du Solde'}</span>
              </h3>
              <p className="text-xs text-emerald-200/90 mt-0.5">
                {lang === 'ar'
                  ? 'ترحيل الفائض المتبقي إلى الشهر المقبل يدوياً أو تلقائياً مع خيارات ذكية'
                  : 'Reporter le solde restant vers le mois suivant (manuel ou automatique)'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-white/70 hover:text-white rounded-lg hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Selector Tabs: Manual vs Automatic */}
        <div className="p-3 bg-neutral-100 dark:bg-neutral-800/60 border-b border-neutral-200 dark:border-neutral-700/80 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              playTapSound();
              setActiveTab('manual');
            }}
            className={`py-2 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
              activeTab === 'manual'
                ? 'bg-white dark:bg-neutral-900 text-emerald-700 dark:text-emerald-300 shadow-xs border border-neutral-200 dark:border-neutral-700'
                : 'text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200'
            }`}
          >
            <Wallet className="w-4 h-4 text-emerald-600" />
            <span>{lang === 'ar' ? 'ترحيل يدوي الآن (Manuel)' : 'Report Manuel Immédiat'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              playTapSound();
              setActiveTab('auto');
            }}
            className={`py-2 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
              activeTab === 'auto'
                ? 'bg-white dark:bg-neutral-900 text-emerald-700 dark:text-emerald-300 shadow-xs border border-neutral-200 dark:border-neutral-700'
                : 'text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200'
            }`}
          >
            <Sparkles className="w-4 h-4 text-amber-500" />
            <span>{lang === 'ar' ? 'ترحيل تلقائي ذكي (Automatique)' : 'Report Automatique'}</span>
          </button>
        </div>

        {/* Content Body */}
        <form onSubmit={handleConfirm} className="p-5 space-y-4 overflow-y-auto flex-1">
          {/* Automatic Mode Settings Panel */}
          {activeTab === 'auto' && (
            <div className="p-4 rounded-2xl bg-gradient-to-br from-amber-50/80 to-teal-50/60 dark:from-amber-950/20 dark:to-teal-950/30 border border-amber-300/80 dark:border-amber-700/60 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-amber-500 text-white flex items-center justify-center font-bold">
                    ⚡
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-neutral-900 dark:text-white">
                      {lang === 'ar' ? 'التفعيل التلقائي عند بداية كل شهر' : 'Report automatique à chaque début de mois'}
                    </h4>
                    <p className="text-[11px] text-neutral-600 dark:text-neutral-400">
                      {lang === 'ar'
                        ? 'ترحيل الرصيد المتبقي تلقائياً دون الحاجة لتأكيد يدوي كل مرة'
                        : 'Transfère automatiquement le solde restant au changement de mois'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleToggleAuto}
                  className={`w-12 h-7 flex items-center rounded-full p-1 transition-colors duration-200 shrink-0 ${
                    autoEnabled ? 'bg-emerald-600' : 'bg-neutral-300 dark:bg-neutral-700'
                  }`}
                >
                  <div
                    className={`bg-white w-5 h-5 rounded-full shadow-md transform transition-transform duration-200 ${
                      autoEnabled ? 'translate-x-5 rtl:-translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {autoEnabled && (
                <div className="p-2.5 bg-emerald-100/70 dark:bg-emerald-950/50 rounded-xl text-[11px] text-emerald-800 dark:text-emerald-300 font-medium flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>
                    {lang === 'ar'
                      ? 'الترحيل التلقائي مفعل: سيتم ترحيل فائض هذا الشهر تلقائياً حسب الوجهة المختارة أدناه.'
                      : 'Report automatique actif : le surplus sera reconduit automatiquement vers la destination ci-dessous.'}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Month transition display */}
          <div className="p-3 bg-neutral-50 dark:bg-neutral-800/60 rounded-2xl border border-neutral-200 dark:border-neutral-700 flex items-center justify-between text-xs">
            <div>
              <div className="text-neutral-400 text-[11px]">{lang === 'ar' ? 'من شهر:' : 'De :'}</div>
              <div className="font-bold text-neutral-900 dark:text-white mt-0.5">
                {getMonthLabel(year, month, lang)}
              </div>
            </div>

            <div className="w-8 h-8 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 flex items-center justify-center text-emerald-700 dark:text-emerald-300">
              {lang === 'ar' ? <ArrowLeft className="w-4 h-4 stroke-[2.5]" /> : <ArrowRight className="w-4 h-4 stroke-[2.5]" />}
            </div>

            <div>
              <div className="text-neutral-400 text-[11px]">{lang === 'ar' ? 'إلى شهر:' : 'Vers :'}</div>
              <div className="font-bold text-emerald-700 dark:text-emerald-400 mt-0.5">
                {getMonthLabel(targetYear, targetMonth, lang)}
              </div>
            </div>
          </div>

          {/* Real Solde Input Box */}
          <div className="p-4 bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800/40 rounded-2xl space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Wallet className="w-4 h-4 text-emerald-600" />
                <span className="text-xs font-bold text-emerald-950 dark:text-emerald-200">
                  {lang === 'ar' ? 'الرصيد المتبقي الفعلي المراد ترحيله' : 'Solde réel restant à reporter'}
                </span>
              </div>
              <span className="text-[10px] font-mono text-emerald-700 dark:text-emerald-400 font-bold bg-white dark:bg-neutral-800 px-2 py-0.5 rounded-md border border-emerald-200 dark:border-emerald-700">
                {lang === 'ar' ? `المتبقي: ${formatMAD(realSoldeRestant, lang)}` : `Dispo: ${formatMAD(realSoldeRestant, lang)}`}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="number"
                step="0.01"
                value={customSolde}
                onChange={(e) => setCustomSolde(e.target.value)}
                className="w-full px-3.5 py-2 text-base font-extrabold font-mono bg-white dark:bg-neutral-800 border-2 border-emerald-300 dark:border-emerald-700 rounded-xl text-neutral-900 dark:text-white focus:outline-emerald-500"
              />
              <span className="text-xs font-mono font-bold text-neutral-500">MAD</span>
            </div>
          </div>

          {/* Destination Choices (الخيارات الذكية لتوجيه الرصيد) */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-neutral-800 dark:text-neutral-200">
              {lang === 'ar' ? 'الخيار الذكي لتوجيه وتوزيع الرصيد المرحل:' : 'Destination intelligente du solde :'}
            </label>

            <div className="grid grid-cols-1 gap-2">
              {/* Option 1: Rehausser le salaire */}
              <div
                onClick={() => handleDestinationChange('rehausser_salaire')}
                className={`p-3 rounded-2xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${
                  destination === 'rehausser_salaire'
                    ? 'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/40 shadow-xs ring-1 ring-emerald-500'
                    : 'border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800/80 hover:bg-neutral-50'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`w-5 h-5 rounded-full flex items-center justify-center border transition-all ${
                      destination === 'rehausser_salaire'
                        ? 'bg-emerald-600 border-emerald-600 text-white'
                        : 'border-neutral-400 bg-white dark:bg-neutral-900'
                    }`}
                  >
                    {destination === 'rehausser_salaire' && <Check className="w-3 h-3 stroke-[3]" />}
                  </div>
                  <div>
                    <p className="text-xs font-bold text-neutral-900 dark:text-white flex items-center gap-1.5">
                      <span>{lang === 'ar' ? 'إضافة الرصيد لأجرة الشهر المقبل (Rehausser Salaire)' : 'Augmenter le salaire du mois suivant'}</span>
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                        {lang === 'ar' ? 'الأكثر طلباً' : 'Recommandé'}
                      </span>
                    </p>
                    <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
                      {lang === 'ar'
                        ? 'الأجرة القادمة = الأجرة الأساسية + الرصيد المرحل لزيادة سيولة الشهر'
                        : 'Nouveau salaire = Salaire de base + Solde reporté'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Option 2: Epargne Buffer */}
              <div
                onClick={() => handleDestinationChange('epargne_buffer')}
                className={`p-3 rounded-2xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${
                  destination === 'epargne_buffer'
                    ? 'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/40 shadow-xs ring-1 ring-emerald-500'
                    : 'border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800/80 hover:bg-neutral-50'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`w-5 h-5 rounded-full flex items-center justify-center border transition-all ${
                      destination === 'epargne_buffer'
                        ? 'bg-emerald-600 border-emerald-600 text-white'
                        : 'border-neutral-400 bg-white dark:bg-neutral-900'
                    }`}
                  >
                    {destination === 'epargne_buffer' && <Check className="w-3 h-3 stroke-[3]" />}
                  </div>
                  <div>
                    <p className="text-xs font-bold text-neutral-900 dark:text-white">
                      {lang === 'ar' ? 'ظرف شياطة وادخار إضافي مرحل' : 'Enveloppe d’épargne & surplus reporté'}
                    </p>
                    <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
                      {lang === 'ar'
                        ? 'يبقى مبلغ الأجرة دون تغيير، ويضاف المبلغ كظرف احتياطي مستقل'
                        : 'Salaire inchangé, création d’une enveloppe d’épargne dédiée'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Option 3: Smart Distribute */}
              <div
                onClick={() => handleDestinationChange('smart_distribute')}
                className={`p-3 rounded-2xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${
                  destination === 'smart_distribute'
                    ? 'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/40 shadow-xs ring-1 ring-emerald-500'
                    : 'border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800/80 hover:bg-neutral-50'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`w-5 h-5 rounded-full flex items-center justify-center border transition-all ${
                      destination === 'smart_distribute'
                        ? 'bg-emerald-600 border-emerald-600 text-white'
                        : 'border-neutral-400 bg-white dark:bg-neutral-900'
                    }`}
                  >
                    {destination === 'smart_distribute' && <Check className="w-3 h-3 stroke-[3]" />}
                  </div>
                  <div>
                    <p className="text-xs font-bold text-neutral-900 dark:text-white flex items-center gap-1.5">
                      <span>{lang === 'ar' ? 'توزيع ذكي على أظرفة الشهر المقبل' : 'Distribution intelligente sur les enveloppes'}</span>
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300">
                        {lang === 'ar' ? 'ذكي 50/30/20' : 'Smart'}
                      </span>
                    </p>
                    <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
                      {lang === 'ar'
                        ? '50% للادخار وصناديق الأهداف، 30% لدعم أظرفة التغذية، و20% للمتفرقات'
                        : '50% épargne, 30% alimentation, 20% imprévus'}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Unpaid Debts (if any) */}
          {unpaidDebts > 0 && (
            <div className="p-3.5 bg-blue-50/60 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-800/40 rounded-2xl space-y-1.5">
              <div className="flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-blue-600" />
                <span className="text-xs font-bold text-blue-950 dark:text-blue-200">
                  {lang === 'ar' ? 'الديون المتبقية غير المسددة' : 'Dettes restantes à reporter'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  step="0.01"
                  value={customDebts}
                  onChange={(e) => setCustomDebts(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs font-bold font-mono bg-white dark:bg-neutral-800 border border-blue-300 dark:border-blue-700 rounded-lg text-neutral-900 dark:text-white"
                />
                <span className="text-xs font-mono font-bold text-neutral-500">MAD</span>
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="pt-3 flex items-center justify-end gap-2 border-t border-neutral-100 dark:border-neutral-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 text-xs font-semibold text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-xl transition-colors"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              className={`px-5 py-2.5 text-xs font-bold text-white rounded-xl transition-all shadow-md flex items-center gap-2 ${
                isSavedNotice
                  ? 'bg-teal-700 ring-2 ring-teal-400'
                  : 'bg-emerald-600 hover:bg-emerald-700 active:scale-95'
              }`}
            >
              {isSavedNotice ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-emerald-200" />
                  <span>{lang === 'ar' ? 'تم الترحيل بنجاح ✓' : 'Reporté avec succès ✓'}</span>
                </>
              ) : (
                <>
                  <RefreshCw className="w-4 h-4" />
                  <span>
                    {activeTab === 'auto'
                      ? (lang === 'ar' ? 'حفظ إعدادات الترحيل التلقائي' : 'Enregistrer le report auto')
                      : (lang === 'ar' ? 'تنفيذ الترحيل الذكي للرصيد الآن' : 'Appliquer le report du solde')}
                  </span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
