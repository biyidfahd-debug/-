import React from 'react';
import { Sparkles } from 'lucide-react';
import { Language } from '../i18n/translations';

export interface ValidationBurstPayload {
  id: number;
  title: string;
  subtitle?: string;
  tone?: 'emerald' | 'sky' | 'amber';
}

interface ValidationBurstOverlayProps {
  burst: ValidationBurstPayload | null;
  lang: Language;
}

export const ValidationBurstOverlay: React.FC<ValidationBurstOverlayProps> = ({
  burst,
  lang,
}) => {
  if (!burst) return null;

  const toneClasses =
    burst.tone === 'sky'
      ? 'from-sky-600 to-teal-700 border-sky-300/60 shadow-sky-900/20'
      : burst.tone === 'amber'
      ? 'from-amber-600 to-orange-600 border-amber-300/60 shadow-amber-900/20'
      : 'from-emerald-600 to-teal-700 border-emerald-300/60 shadow-emerald-900/20';

  return (
    <div
      key={burst.id}
      dir={lang === 'ar' ? 'rtl' : 'ltr'}
      className="fixed inset-x-0 top-20 z-[110] flex justify-center px-4 pointer-events-none"
      aria-live="polite"
    >
      <div
        className={`relative validation-pop flex items-center gap-3 px-4 py-3 rounded-2xl bg-gradient-to-r ${toneClasses} text-white border shadow-2xl max-w-md`}
      >
        {/* Animated Sparkle Ring */}
        <div className="relative w-10 h-10 rounded-full bg-white/20 flex items-center justify-center shrink-0">
          <span
            className="absolute inset-0 rounded-full border-2 border-white/70 validation-sparkle-ring"
            aria-hidden="true"
          />
          <svg
            viewBox="0 0 28 28"
            className="w-6 h-6"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M6.5 14.5 L11.5 19.5 L21.5 9" className="validation-check-draw" />
          </svg>
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-amber-200 shrink-0" />
            <p className="text-xs sm:text-sm font-black truncate">{burst.title}</p>
          </div>
          {burst.subtitle && (
            <p className="text-[11px] text-white/90 font-medium truncate mt-0.5">
              {burst.subtitle}
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
