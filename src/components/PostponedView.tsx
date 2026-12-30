import React, { useState, useMemo } from 'react';
import {
  Clock,
  Plus,
  CheckCircle2,
  Calendar,
  Trash2,
  ArrowRight,
} from 'lucide-react';
import { PostponedItem, EnvelopeCategory } from '../types/budget';
import { formatMAD } from '../utils/budgetUtils';
import { Language, TRANSLATIONS } from '../i18n/translations';

interface PostponedViewProps {
  postponedItems: PostponedItem[];
  onAddPostponed: (item: Omit<PostponedItem, 'id'>) => void;
  onTogglePostponedStatus: (id: string) => void;
  onDeletePostponed: (id: string) => void;
  onTransferToMonth: (item: PostponedItem) => void;
  lang: Language;
}

export const PostponedView: React.FC<PostponedViewProps> = ({
  postponedItems,
  onAddPostponed,
  onTogglePostponedStatus,
  onDeletePostponed,
  onTransferToMonth,
  lang,
}) => {
  const t = TRANSLATIONS[lang];

  const monthOptions = useMemo(() => {
    const now = new Date();
    const list: Array<{ value: string; label: string }> = [];
    for (let offset = 0; offset < 12; offset++) {
      const d = new Date(now.getFullYear(), now.getMonth() + offset, 1);
      const yr = d.getFullYear();
      const mo = d.getMonth() + 1;
      const value = `${yr}-${String(mo).padStart(2, '0')}`;
      const label = `${t.monthsList[mo - 1] || mo} ${yr}`;
      list.push({ value, label });
    }
    return list;
  }, [t.monthsList]);

  const defaultTargetMonth = monthOptions[1]?.value || monthOptions[0]?.value || '';

  const [showAddForm, setShowAddForm] = useState(false);
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [targetMonth, setTargetMonth] = useState(defaultTargetMonth);
  const [category] = useState<EnvelopeCategory>('occasions_luxuries');
  const [notes, setNotes] = useState('');

  const pendingItems = postponedItems.filter((i) => !i.isResolved);
  const resolvedItems = postponedItems.filter((i) => i.isResolved);

  const totalPending = pendingItems.reduce((sum, i) => sum + i.amount, 0);

  const formatTargetMonthLabel = (ym: string) => {
    const match = ym.match(/^(\d{4})-(\d{2})$/);
    if (!match) return ym;
    const yr = match[1];
    const moIdx = parseInt(match[2], 10) - 1;
    const mName = t.monthsList[moIdx];
    return mName ? `${mName} ${yr}` : ym;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numAmount = parseFloat(amount.trim().replace(/,/g, '.'));
    if (!title.trim() || !Number.isFinite(numAmount) || numAmount <= 0) return;

    onAddPostponed({
      title: title.trim(),
      amount: numAmount,
      targetMonth: targetMonth || defaultTargetMonth,
      category,
      isResolved: false,
      notes: notes.trim(),
    });

    setTitle('');
    setAmount('');
    setNotes('');
    setShowAddForm(false);
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white dark:bg-[#111827] rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/50 flex items-center justify-center text-amber-600 dark:text-amber-400">
              <Clock className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                {t.postponedTitle}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {t.postponedSubtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 text-start sm:text-end">
            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">{t.totalPendingPostponed}</div>
              <div className="text-base font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400">
                {formatMAD(totalPending, lang)}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowAddForm(!showAddForm)}
              className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-lg transition-colors whitespace-nowrap shadow-xs cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{t.addPostponedCommitment}</span>
            </button>
          </div>
        </div>

        {/* Tip */}
        <div className="mt-4 p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200/80 dark:border-slate-700/60 text-xs text-slate-600 dark:text-slate-300">
          {t.postponedTip}
        </div>
      </div>

      {/* Add Postponed Item Modal / Inline Box */}
      {showAddForm && (
        <div className="bg-white dark:bg-[#111827] rounded-2xl border border-amber-200 dark:border-amber-800/60 p-5 shadow-sm">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3">
            {t.addPostponedCommitment}
          </h3>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {t.itemName}
                </label>
                <input
                  type="text"
                  required
                  placeholder={lang === 'ar' ? 'مثال: إصلاحات المنزل، دين مؤجل...' : 'Ex: Réparations maison, dette...'}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {t.amountInMAD}
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  required
                  placeholder={lang === 'ar' ? 'مثال: 300' : 'Ex: 300.00'}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white font-mono focus:outline-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {t.postponedToMonth}
                </label>
                <select
                  value={targetMonth}
                  onChange={(e) => setTargetMonth(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-emerald-500 font-mono"
                >
                  {monthOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                {t.notesOrDetails}
              </label>
              <input
                type="text"
                placeholder={lang === 'ar' ? 'مثال: مؤجل للشهر المقبل لتخفيف الضغط...' : 'Ex: Reporté au mois prochain pour équilibrer...'}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-emerald-500"
              />
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="submit"
                className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white font-semibold text-xs rounded-lg transition-colors cursor-pointer"
              >
                {t.savePostponed}
              </button>
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-medium text-xs rounded-lg transition-colors cursor-pointer"
              >
                {t.cancel}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Pending Items List */}
      <div className="space-y-3">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center justify-between">
          <span>{t.pendingCommitments} ({pendingItems.length})</span>
          <span className="text-xs font-mono tabular-nums text-amber-600 dark:text-amber-400 font-semibold">
            {t.total} {formatMAD(totalPending, lang)}
          </span>
        </h3>

        {pendingItems.length === 0 ? (
          <div className="p-8 text-center bg-white dark:bg-[#111827] rounded-xl border border-slate-200 dark:border-slate-800 text-slate-400 text-xs">
            {t.noPendingPostponed}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {pendingItems.map((item) => (
              <div
                key={item.id}
                className="bg-white dark:bg-[#111827] rounded-xl border border-slate-200 dark:border-slate-800 p-4 shadow-xs flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-amber-100 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                        <Clock className="w-4 h-4" />
                      </div>
                      <div>
                        <h4 className="font-bold text-sm text-slate-900 dark:text-white">
                          {item.title}
                        </h4>
                        <div className="text-[11px] text-slate-400 flex items-center gap-1.5 mt-0.5 font-mono">
                          <Calendar className="w-3 h-3 text-slate-400" />
                          <span>{t.postponedToMonth}: {formatTargetMonthLabel(item.targetMonth)}</span>
                        </div>
                      </div>
                    </div>

                    <div className="text-end shrink-0">
                      <div className="text-sm sm:text-base font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                        {formatMAD(item.amount, lang)}
                      </div>
                    </div>
                  </div>

                  {item.notes && (
                    <p className="mt-2.5 text-xs text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/50 p-2 rounded">
                      {item.notes}
                    </p>
                  )}
                </div>

                {/* Actions */}
                <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                      type="button"
                      onClick={() => onTogglePostponedStatus(item.id)}
                      className="px-2.5 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{t.resolvedSuccess}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onTransferToMonth(item)}
                      title={t.addToMonthEnvelope}
                      className="px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
                    >
                      {lang === 'ar' ? (
                        <ArrowRight className="w-3 h-3 rotate-180" />
                      ) : (
                        <ArrowRight className="w-3 h-3" />
                      )}
                      <span>{t.addToMonthEnvelope}</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    aria-label={t.deleteItem}
                    onClick={() => onDeletePostponed(item.id)}
                    title={t.deleteItem}
                    className="p-1.5 text-slate-300 dark:text-slate-500 hover:text-red-500 rounded transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Resolved Items List */}
      {resolvedItems.length > 0 && (
        <div className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-800">
          <h3 className="text-xs font-bold text-slate-500 dark:text-slate-400">
            {t.resolvedCommitments} ({resolvedItems.length})
          </h3>
          <div className="space-y-2">
            {resolvedItems.map((item) => (
              <div
                key={item.id}
                className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200/60 dark:border-slate-700/40 flex items-center justify-between gap-2 text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span className="line-through text-slate-500 truncate">{item.title}</span>
                  <span className="text-slate-400 font-mono shrink-0">({formatTargetMonthLabel(item.targetMonth)})</span>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-mono text-slate-500 tabular-nums">{formatMAD(item.amount, lang)}</span>
                  <button
                    type="button"
                    onClick={() => onTogglePostponedStatus(item.id)}
                    className="text-[11px] text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 underline cursor-pointer"
                  >
                    {t.resetAsPending}
                  </button>
                  <button
                    type="button"
                    aria-label={t.deleteItem}
                    onClick={() => onDeletePostponed(item.id)}
                    className="text-slate-300 dark:text-slate-500 hover:text-red-500 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

