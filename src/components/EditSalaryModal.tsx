import React, { useState, useEffect, useRef } from 'react';
import { X, Check, Wallet } from 'lucide-react';
import { Language, TRANSLATIONS } from '../i18n/translations';
import { parseExpenseAmountInput } from '../utils/budgetUtils';

interface EditSalaryModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentSalary: number;
  monthLabel: string;
  onSaveSalary: (newSalary: number) => void;
  lang: Language;
}

export const EditSalaryModal: React.FC<EditSalaryModalProps> = ({
  isOpen,
  onClose,
  currentSalary,
  monthLabel,
  onSaveSalary,
  lang,
}) => {
  const t = TRANSLATIONS[lang];
  const [salaryStr, setSalaryStr] = useState(currentSalary.toString());
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      setSalaryStr(Number.isFinite(currentSalary) ? currentSalary.toString() : '0');
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, currentSalary]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseExpenseAmountInput(salaryStr);
    if (val !== null && Number.isFinite(val) && val > 0) {
      onSaveSalary(val);
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
      <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200 dark:border-neutral-800 w-full max-w-sm shadow-xl overflow-hidden">
        <div className="p-4 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 flex items-center justify-center">
              <Wallet className="w-4 h-4" />
            </div>
            <h3 className="font-bold text-base text-neutral-900 dark:text-white">
              {t.editSalaryHeader}
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div>
            <div className="text-xs text-neutral-500 mb-1">
              {t.monthCol}: <span className="font-semibold text-neutral-800 dark:text-neutral-200">{monthLabel}</span>
            </div>
            <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">
              {t.netSalaryAmount}
            </label>
            <input
              type="text"
              inputMode="decimal"
              required
              autoFocus
              value={salaryStr}
              onChange={(e) => setSalaryStr(e.target.value)}
              className="w-full px-3 py-2 text-lg font-bold font-mono bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg text-neutral-900 dark:text-white focus:outline-emerald-500"
            />
          </div>

          <div className="text-xs text-neutral-500 bg-neutral-50 dark:bg-neutral-800/50 p-2.5 rounded-lg border border-neutral-200 dark:border-neutral-700">
            {t.salaryTip}
          </div>

          <div className="pt-2 flex items-center justify-end gap-2 border-t border-neutral-100 dark:border-neutral-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-lg transition-colors"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors flex items-center gap-1.5 shadow-xs"
            >
              <Check className="w-4 h-4" />
              <span>{t.updateSalary}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
