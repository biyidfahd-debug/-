import React, { useState, useEffect } from 'react';
import { X, Wand2, Plus, Trash2, Check, RotateCcw } from 'lucide-react';
import { BudgetItem, PaymentAccountSource } from '../types/budget';
import { AutoCategoryRule, DEFAULT_AUTO_RULES } from '../types/newFeatures';
import { Language } from '../i18n/translations';
import { PAYMENT_ACCOUNT_META, PAYMENT_ACCOUNT_ORDER } from '../utils/budgetUtils';

interface AutoRulesModalProps {
  isOpen: boolean;
  onClose: () => void;
  rules: AutoCategoryRule[];
  onSaveRules: (next: AutoCategoryRule[]) => void;
  budgetItems: BudgetItem[];
  lang: Language;
}

export const AutoRulesModal: React.FC<AutoRulesModalProps> = ({
  isOpen,
  onClose,
  rules,
  onSaveRules,
  budgetItems,
  lang,
}) => {
  const [keyword, setKeyword] = useState('');
  const [targetItemId, setTargetItemId] = useState('');
  const [paymentSource, setPaymentSource] = useState<PaymentAccountSource>('especes');

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleAddRule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!keyword.trim()) return;
    const item = targetItemId ? budgetItems.find((i) => i.id === targetItemId) : undefined;
    const newRule: AutoCategoryRule = {
      id: `rule-${Date.now()}`,
      keyword: keyword.trim(),
      targetItemId: item?.id || undefined,
      targetItemNameHint: item?.name || '',
      paymentSource,
      enabled: true,
    };
    onSaveRules([newRule, ...rules]);
    setKeyword('');
  };

  const handleToggle = (id: string) => {
    onSaveRules(rules.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r)));
  };

  const handleDelete = (id: string) => {
    onSaveRules(rules.filter((r) => r.id !== id));
  };

  const handleResetDefaults = () => {
    onSaveRules(DEFAULT_AUTO_RULES);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden"
        dir={lang === 'ar' ? 'rtl' : 'ltr'}
      >
        <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-gradient-to-r from-[#0B1F2E] via-[#0F4C4C] to-[#065F46] text-white">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center">
              <Wand2 className="w-5 h-5 text-emerald-300" />
            </div>
            <div>
              <h2 className="text-base font-extrabold">
                {lang === 'ar' ? 'قواعد التصنيف التلقائي الذكية' : 'Règles de Catégorisation Auto'}
              </h2>
              <p className="text-xs text-slate-200">
                {lang === 'ar'
                  ? 'تعرّف تلقائي على الظرف والحساب عند كتابة الوصف'
                  : 'Détecte automatiquement l’enveloppe et le compte selon vos mots-clés'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={lang === 'ar' ? 'إغلاق' : 'Fermer'}
            className="w-10 h-10 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto flex-1">
          <form
            onSubmit={handleAddRule}
            className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-3"
          >
            <div className="text-xs font-extrabold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
              <Plus className="w-4 h-4 text-teal-600" />
              <span>{lang === 'ar' ? 'إضافة قاعدة ذكية جديدة' : 'Nouvelle règle intelligente'}</span>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                {lang === 'ar' ? 'الكلمات المفتاحية (افصل بفاصلة ، )' : 'Mots-clés (séparés par virgule)'}
              </label>
              <input
                type="text"
                required
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder={lang === 'ar' ? 'مثال: صيدلية، دواء، طبيب، pharmacie' : 'Ex: pharmacie, médecin, clinique'}
                className="w-full min-h-[40px] px-3 py-2 text-xs rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                  {lang === 'ar' ? 'الظرف التلقائي (اختياري)' : 'Enveloppe cible (optionnel)'}
                </label>
                <select
                  value={targetItemId}
                  onChange={(e) => setTargetItemId(e.target.value)}
                  className="w-full min-h-[40px] px-2.5 text-xs rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-teal-500"
                >
                  <option value="">
                    🔓 {lang === 'ar' ? 'بدون ظرف (سحب مباشر من الرصيد)' : 'Direct (sans enveloppe)'}
                  </option>
                  {budgetItems.map((it) => (
                    <option key={it.id} value={it.id}>
                      {it.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                  {lang === 'ar' ? 'حساب الدفع الافتراضي' : 'Compte par défaut'}
                </label>
                <div className="grid grid-cols-3 gap-1">
                  {PAYMENT_ACCOUNT_ORDER.map((src) => {
                    const meta = PAYMENT_ACCOUNT_META[src];
                    const active = paymentSource === src;
                    return (
                      <button
                        key={src}
                        type="button"
                        onClick={() => setPaymentSource(src)}
                        className={`min-h-[40px] px-1.5 rounded-xl text-[11px] font-bold border transition-all flex items-center justify-center gap-1 cursor-pointer ${
                          active
                            ? 'bg-teal-700 text-white border-teal-700'
                            : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`} />
                        <span>{src === 'especes' ? (lang === 'ar' ? 'نقدي' : 'Cash') : src === 'cih' ? 'CIH' : 'Attijari'}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <button
              type="submit"
              className="w-full min-h-[42px] bg-teal-700 hover:bg-teal-800 text-white text-xs font-extrabold rounded-xl transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{lang === 'ar' ? 'حفظ القاعدة' : 'Enregistrer la règle'}</span>
            </button>
          </form>

          <div className="flex items-center justify-between">
            <h3 className="text-xs font-extrabold text-slate-700 dark:text-slate-300">
              {lang === 'ar' ? `القواعد النشطة (${rules.filter((r) => r.enabled).length}/${rules.length})` : `Règles (${rules.length})`}
            </h3>
            <button
              type="button"
              onClick={handleResetDefaults}
              className="text-[11px] font-bold text-teal-700 dark:text-emerald-400 hover:underline flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{lang === 'ar' ? 'استعادة الافتراضي' : 'Réinitialiser'}</span>
            </button>
          </div>

          <div className="space-y-2">
            {rules.map((rule) => {
              const matchedItem =
                (rule.targetItemId && budgetItems.find((i) => i.id === rule.targetItemId)) ||
                budgetItems.find((i) => i.name.toLowerCase().includes((rule.targetItemNameHint || '').toLowerCase()));
              const accMeta = PAYMENT_ACCOUNT_META[rule.paymentSource || 'especes'];
              return (
                <div
                  key={rule.id}
                  className={`p-3 rounded-2xl border flex items-center justify-between gap-2.5 transition-all ${
                    rule.enabled
                      ? 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                      : 'bg-slate-50/70 dark:bg-slate-900/40 border-slate-200/60 dark:border-slate-800/50 opacity-60'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleToggle(rule.id)}
                    aria-label={lang === 'ar' ? 'تفعيل أو تعطيل القاعدة' : 'Activer/Désactiver'}
                    className={`w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                      rule.enabled
                        ? 'bg-emerald-600 border-emerald-600 text-white'
                        : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-600 text-transparent'
                    }`}
                  >
                    <Check className="w-4 h-4" />
                  </button>

                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 mb-1">
                      <span className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                        {matchedItem?.name || rule.targetItemNameHint || (lang === 'ar' ? '🔓 مباشر بدون ظرف' : '🔓 Direct (sans env.)')}
                      </span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${accMeta.bgSoftClass} ${accMeta.textClass}`}>
                        {lang === 'ar' ? accMeta.shortAr : accMeta.shortFr}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {rule.keyword}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleDelete(rule.id)}
                    aria-label={lang === 'ar' ? 'حذف القاعدة' : 'Supprimer'}
                    className="w-9 h-9 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        <div className="p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-5 py-2 bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-extrabold rounded-xl cursor-pointer hover:opacity-90"
          >
            {lang === 'ar' ? 'تم' : 'Fermer'}
          </button>
        </div>
      </div>
    </div>
  );
};
