import React, { useEffect, useState } from 'react';
import { X, PiggyBank, CheckCircle2 } from 'lucide-react';
import { MonthBudget, CategoryMeta, FinancialGoal } from '../types/budget';
import { Language } from '../i18n/translations';
import { SavingsSimulatorTool } from './tools/SavingsSimulatorTool';

interface SavingsSimulatorModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentBudget: MonthBudget;
  allMonths: Record<string, MonthBudget>;
  categoriesMeta: CategoryMeta[];
  goals?: FinancialGoal[];
  lang: Language;
}

export const SavingsSimulatorModal: React.FC<SavingsSimulatorModalProps> = ({
  isOpen,
  onClose,
  currentBudget,
  allMonths,
  categoriesMeta,
  goals = [],
  lang,
}) => {
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2800);
    return () => window.clearTimeout(t);
  }, [toast]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/65 backdrop-blur-xs animate-in fade-in duration-200"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-[#F5F7FA] dark:bg-[#090E17] rounded-3xl border border-slate-200 dark:border-slate-800 w-full max-w-4xl max-h-[92vh] shadow-2xl overflow-hidden flex flex-col">
        {/* Modal Header */}
        <div className="p-4 sm:p-5 bg-gradient-to-r from-[#0B1F2E] via-[#0F4C4C] to-[#065F46] text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-full bg-white/15 ring-2 ring-white/25 flex items-center justify-center shrink-0">
              <PiggyBank className="w-5 h-5 text-emerald-300" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-black truncate">
                {lang === 'ar'
                  ? 'محاكي تراكم المدخرات في نهاية السنة'
                  : 'Simulateur d’Épargne Annuelle'}
              </h2>
              <p className="text-[11px] text-slate-200 truncate">
                {lang === 'ar'
                  ? 'اختبر تأثير تقليل الكماليات والمصاريف الثانوية على مدخراتك السنوية'
                  : 'Simulez l’impact de la réduction des extras sur votre épargne de fin d’année'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors shrink-0 cursor-pointer"
            aria-label={lang === 'ar' ? 'إغلاق' : 'Fermer'}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {toast && (
          <div className="bg-emerald-700 text-white text-xs font-bold px-4 py-2 flex items-center justify-center gap-2 shrink-0">
            <CheckCircle2 className="w-4 h-4" />
            <span>{toast}</span>
          </div>
        )}

        <div className="p-4 sm:p-5 overflow-y-auto flex-1">
          <SavingsSimulatorTool
            currentBudget={currentBudget}
            allMonths={allMonths}
            categoriesMeta={categoriesMeta}
            goals={goals}
            lang={lang}
            onNotify={setToast}
          />
        </div>
      </div>
    </div>
  );
};
