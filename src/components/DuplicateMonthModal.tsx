import React, { useState, useEffect } from 'react';
import { X, Copy } from 'lucide-react';
import { getMonthId, getMonthLabel } from '../utils/budgetUtils';
import { Language, TRANSLATIONS } from '../i18n/translations';

interface DuplicateMonthModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentYear: number;
  currentMonth: number;
  onDuplicate: (fromMonthId: string, toYear: number, toMonth: number) => void;
  lang: Language;
}

export const DuplicateMonthModal: React.FC<DuplicateMonthModalProps> = ({
  isOpen,
  onClose,
  currentYear,
  currentMonth,
  onDuplicate,
  lang,
}) => {
  const t = TRANSLATIONS[lang];
  const [targetYear, setTargetYear] = useState<number>(() =>
    currentMonth === 12 ? currentYear + 1 : currentYear
  );
  const [targetMonth, setTargetMonth] = useState<number>(() =>
    currentMonth === 12 ? 1 : currentMonth + 1
  );

  useEffect(() => {
    if (!isOpen) return;
    setTargetYear(currentMonth === 12 ? currentYear + 1 : currentYear);
    setTargetMonth(currentMonth === 12 ? 1 : currentMonth + 1);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, currentYear, currentMonth, onClose]);

  if (!isOpen) return null;

  const currentMonthId = getMonthId(currentYear, currentMonth);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onDuplicate(currentMonthId, targetYear, targetMonth);
    onClose();
  };

  const years = Array.from(
    new Set([2025, 2026, 2027, 2028, 2029, 2030, currentYear, targetYear])
  ).sort((a, b) => a - b);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200 dark:border-neutral-800 w-full max-w-md shadow-xl overflow-hidden">
        <div className="p-4 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 flex items-center justify-center">
              <Copy className="w-4 h-4" />
            </div>
            <h3 className="font-bold text-base text-neutral-900 dark:text-white">
              {t.duplicateHeader}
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
          <div className="p-3 bg-neutral-50 dark:bg-neutral-800/60 rounded-xl border border-neutral-200 dark:border-neutral-700 text-xs">
            <span className="text-neutral-500">{t.sourceLabel}</span>{' '}
            <strong className="text-neutral-900 dark:text-white">
              {getMonthLabel(currentYear, currentMonth, lang)}
            </strong>
            <p className="text-neutral-500 mt-1">
              {t.duplicateExplanation}
            </p>
          </div>

          <div className="space-y-3">
            <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
              {t.selectTargetMonth}
            </label>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-neutral-500 mb-1">{t.month}</label>
                <select
                  value={targetMonth}
                  onChange={(e) => setTargetMonth(parseInt(e.target.value, 10))}
                  className="w-full px-3 py-2 text-sm bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg text-neutral-900 dark:text-white focus:outline-emerald-500"
                >
                  {t.monthsList.map((name, i) => (
                    <option key={i + 1} value={i + 1}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-neutral-500 mb-1">{t.year}</label>
                <select
                  value={targetYear}
                  onChange={(e) => setTargetYear(parseInt(e.target.value, 10))}
                  className="w-full px-3 py-2 text-sm bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg text-neutral-900 dark:text-white focus:outline-emerald-500 font-mono"
                >
                  {years.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>
            </div>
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
              <Copy className="w-4 h-4" />
              <span>{t.startDuplicating}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
