import React from 'react';
import { RefreshCw, Sparkles, X, ShieldCheck } from 'lucide-react';
import { Language } from '../i18n/translations';
import { AppUpdateState, getUpdateBuildKey } from '../services/appUpdateService';
import { SwipeableNotificationBanner } from './SwipeableNotificationBanner';

interface AppUpdateBannerProps {
  lang: Language;
  updateState: AppUpdateState;
  onApplyUpdate: () => void;
  onDismiss: () => void;
}

export const AppUpdateBanner: React.FC<AppUpdateBannerProps> = ({
  lang,
  updateState,
  onApplyUpdate,
  onDismiss,
}) => {
  const isAr = lang === 'ar';
  const buildKey = getUpdateBuildKey(updateState);

  if (!updateState.needRefresh || updateState.dismissedBuildKey === buildKey) {
    return null;
  }

  const nextVersionLabel = updateState.availableVersion || updateState.currentVersion;

  return (
    <div className="no-print">
      <SwipeableNotificationBanner
        onDismiss={onDismiss}
        dir={isAr ? 'rtl' : 'ltr'}
        className="fixed bottom-20 sm:bottom-6 left-3 right-3 sm:left-auto sm:end-6 z-[60] max-w-md rounded-2xl bg-gradient-to-r from-[#0B1F2E] via-[#0F4C4C] to-[#065F46] text-white p-3.5 sm:p-4 shadow-2xl border border-emerald-400/50 backdrop-blur-md animate-in slide-in-from-bottom duration-300 cursor-grab active:cursor-grabbing"
      >
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-400/20 border border-emerald-300/30 text-emerald-200 flex items-center justify-center shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>

          <div className="flex-1 min-w-0 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <h4 className="text-xs sm:text-sm font-extrabold text-white truncate">
                  {isAr ? 'تحديث جديد متاح للتطبيق' : 'Nouvelle mise à jour prête'}
                </h4>
                <span className="px-1.5 py-0.5 rounded-md bg-emerald-400/20 border border-emerald-300/30 text-emerald-100 font-mono text-[10px] font-bold shrink-0">
                  <bdi dir="ltr">v{nextVersionLabel}</bdi>
                </span>
              </div>
              <button
                type="button"
                onClick={onDismiss}
                aria-label={isAr ? 'إغلاق إشعار التحديث' : 'Fermer'}
                className="p-1 rounded-lg text-white/75 hover:text-white hover:bg-white/10 transition-colors shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-[11px] text-emerald-100/90 leading-relaxed flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
              <span>
                {isAr
                  ? 'يتضمن تحسينات وإصلاحات جديدة — جميع بياناتك ومصاريفك محفوظة بأمان.'
                  : 'Nouvelles améliorations prêtes — toutes vos données restent sauvegardées.'}
              </span>
            </p>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                disabled={updateState.isUpdating}
                onClick={onApplyUpdate}
                className="px-3.5 py-1.5 rounded-xl bg-white text-emerald-950 hover:bg-emerald-50 disabled:opacity-70 text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${updateState.isUpdating ? 'animate-spin' : ''}`}
                />
                <span>
                  {updateState.isUpdating
                    ? isAr
                      ? 'جاري التحديث...'
                      : 'Mise à jour...'
                    : isAr
                    ? 'تحديث الآن'
                    : 'Mettre à jour'}
                </span>
              </button>

              <button
                type="button"
                disabled={updateState.isUpdating}
                onClick={onDismiss}
                className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition-colors cursor-pointer"
              >
                {isAr ? 'لاحقاً' : 'Plus tard'}
              </button>
            </div>
          </div>
        </div>
      </SwipeableNotificationBanner>
    </div>
  );
};
