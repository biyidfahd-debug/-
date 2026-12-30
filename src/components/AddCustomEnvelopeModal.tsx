import React, { useState, useEffect } from 'react';
import { X, FolderPlus, Check } from 'lucide-react';
import { CategoryMeta } from '../types/budget';
import { Language, TRANSLATIONS } from '../i18n/translations';

interface AddCustomEnvelopeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAddCategory: (category: CategoryMeta) => void;
  lang: Language;
}

export const AddCustomEnvelopeModal: React.FC<AddCustomEnvelopeModalProps> = ({
  isOpen,
  onClose,
  onAddCategory,
  lang,
}) => {
  const t = TRANSLATIONS[lang];
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [selectedColor, setSelectedColor] = useState('purple');
  const targetPercentage = 10;

  useEffect(() => {
    if (!isOpen) return;
    setTitle('');
    setSubtitle('');
    setSelectedColor('purple');
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const colorPresets: Record<string, { color: string; bgColor: string; borderColor: string; barColor: string }> = {
    purple: {
      color: 'text-purple-700 dark:text-purple-400',
      bgColor: 'bg-purple-50/60 dark:bg-purple-950/20',
      borderColor: 'border-purple-200 dark:border-purple-800/40',
      barColor: 'bg-purple-600 dark:bg-purple-500',
    },
    indigo: {
      color: 'text-indigo-700 dark:text-indigo-400',
      bgColor: 'bg-indigo-50/60 dark:bg-indigo-950/20',
      borderColor: 'border-indigo-200 dark:border-indigo-800/40',
      barColor: 'bg-indigo-600 dark:bg-indigo-500',
    },
    rose: {
      color: 'text-rose-700 dark:text-rose-400',
      bgColor: 'bg-rose-50/60 dark:bg-rose-950/20',
      borderColor: 'border-rose-200 dark:border-rose-800/40',
      barColor: 'bg-rose-600 dark:bg-rose-500',
    },
    teal: {
      color: 'text-teal-700 dark:text-teal-400',
      bgColor: 'bg-teal-50/60 dark:bg-teal-950/20',
      borderColor: 'border-teal-200 dark:border-teal-800/40',
      barColor: 'bg-teal-600 dark:bg-teal-500',
    },
    cyan: {
      color: 'text-cyan-700 dark:text-cyan-400',
      bgColor: 'bg-cyan-50/60 dark:bg-cyan-950/20',
      borderColor: 'border-cyan-200 dark:border-cyan-800/40',
      barColor: 'bg-cyan-600 dark:bg-cyan-500',
    },
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    const id = `custom_${Date.now()}`;
    const scheme = colorPresets[selectedColor] || colorPresets.purple;

    const newCategory: CategoryMeta = {
      id,
      title: title.trim(),
      subtitle: subtitle.trim() || (lang === 'ar' ? 'ظرف مالي مخصص إضافي' : 'Enveloppe personnalisée'),
      icon: 'FolderPlus',
      color: scheme.color,
      bgColor: scheme.bgColor,
      borderColor: scheme.borderColor,
      barColor: scheme.barColor,
      isCustom: true,
      targetPercentage,
    };

    onAddCategory(newCategory);
    setTitle('');
    setSubtitle('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200 dark:border-neutral-800 w-full max-w-md shadow-xl overflow-hidden">
        {/* Header */}
        <div className="p-4 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 flex items-center justify-center">
              <FolderPlus className="w-4 h-4" />
            </div>
            <h3 className="font-bold text-base text-neutral-900 dark:text-white">
              {t.addCustomEnvelope}
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">
              {t.envelopeName}
            </label>
            <input
              type="text"
              required
              autoFocus
              placeholder={lang === 'ar' ? 'مثال: ظرف الاستثمار، ظرف الطوارئ، ظرف صيانة السيارة...' : 'Ex: Enveloppe Investissement, Urgences...'}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg text-neutral-900 dark:text-white focus:outline-emerald-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">
              {t.envelopeSubtitleLabel}
            </label>
            <input
              type="text"
              placeholder={lang === 'ar' ? 'مثال: مخصص للأسهم وتجارة الذهب وصندوق الأزمات...' : 'Ex: Épargne projet ou imprévus...'}
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg text-neutral-900 dark:text-white focus:outline-emerald-500"
            />
          </div>

          {/* Color choice */}
          <div>
            <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1.5">
              {t.envelopeColor}
            </label>
            <div className="flex items-center gap-2">
              {Object.keys(colorPresets).map((col) => (
                <button
                  type="button"
                  key={col}
                  onClick={() => setSelectedColor(col)}
                  className={`w-8 h-8 rounded-full border-2 transition-transform ${
                    selectedColor === col ? 'scale-110 border-neutral-900 dark:border-white shadow-xs' : 'border-transparent'
                  }`}
                  style={{
                    backgroundColor:
                      col === 'purple'
                        ? '#9333ea'
                        : col === 'indigo'
                        ? '#4f46e5'
                        : col === 'rose'
                        ? '#e11d48'
                        : col === 'teal'
                        ? '#0d9488'
                        : '#0891b2',
                  }}
                />
              ))}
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
              <Check className="w-4 h-4" />
              <span>{t.addCustomEnvelope}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
