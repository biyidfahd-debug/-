import React, { useEffect } from 'react';
import { BellRing, CheckCircle2, Clock, VolumeX, X } from 'lucide-react';
import { Language } from '../i18n/translations';
import { ManualDailyTask } from '../types/newFeatures';
import {
  playTapSound,
  playSuccessSound,
  stopTaskAlarmRingtone,
} from '../services/audioService';

interface TaskAlarmRingModalProps {
  task: ManualDailyTask | null;
  lang: Language;
  onCompleteTask: (taskId: string) => void;
  onSnoozeTask: (taskId: string, minutes?: number) => void;
  onDismiss: () => void;
}

export const TaskAlarmRingModal: React.FC<TaskAlarmRingModalProps> = ({
  task,
  lang,
  onCompleteTask,
  onSnoozeTask,
  onDismiss,
}) => {
  const isAr = lang === 'ar';

  useEffect(() => {
    if (!task) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        stopTaskAlarmRingtone();
        onDismiss();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [task, onDismiss]);

  if (!task) return null;

  return (
    <div
      dir={isAr ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-[105] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="task-alarm-title"
    >
      <div className="wallet-modal-unfold w-full max-w-md rounded-3xl bg-white dark:bg-[#111827] border-2 border-amber-400 dark:border-amber-500 shadow-2xl overflow-hidden">
        {/* Ringing Top Banner */}
        <div className="p-5 bg-gradient-to-r from-amber-500 via-orange-500 to-rose-600 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-12 h-12 rounded-2xl bg-white/20 border border-white/30 flex items-center justify-center shrink-0">
              <BellRing className="w-6 h-6 text-white alarm-ring-bell" />
            </div>
            <div className="min-w-0">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-amber-100 block">
                {isAr ? 'تذكير مهمة يومية نشط' : 'Rappel de tâche quotidienne'}
              </span>
              <h2 id="task-alarm-title" className="text-base sm:text-lg font-black truncate">
                {task.timeLabel
                  ? `${isAr ? 'الساعة' : 'Heure'} ${task.timeLabel}`
                  : isAr
                  ? 'موعد المهمة الآن'
                  : 'C’est l’heure'}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              stopTaskAlarmRingtone();
              playTapSound();
              onDismiss();
            }}
            className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer shrink-0"
            aria-label={isAr ? 'إغلاق' : 'Fermer'}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          <div className="p-4 rounded-2xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 space-y-1.5">
            <p className="text-base font-black text-slate-900 dark:text-white leading-snug">
              {task.title}
            </p>
            {task.note && (
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {task.note}
              </p>
            )}
            <div className="flex items-center gap-2 pt-1 text-[11px] text-amber-800 dark:text-amber-300 font-bold">
              <span>
                {task.isDailyRecurring
                  ? isAr
                    ? '🔄 مهمة متكررة يومياً'
                    : '🔄 Tâche récurrente quotidienne'
                  : isAr
                  ? '📌 تذكير لمرة واحدة'
                  : '📌 Rappel ponctuel'}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                stopTaskAlarmRingtone();
                playSuccessSound();
                onCompleteTask(task.id);
              }}
              className="tactile-touch min-h-[46px] px-4 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-black inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{isAr ? 'إنجاز المهمة ✓' : 'Marquer faite ✓'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                stopTaskAlarmRingtone();
                playTapSound();
                onSnoozeTask(task.id, 10);
              }}
              className="tactile-touch min-h-[46px] px-4 py-2.5 rounded-2xl bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/50 dark:hover:bg-amber-900/60 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Clock className="w-4 h-4" />
              <span>{isAr ? 'تأجيل 10 دقائق' : 'Rappel +10 min'}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              stopTaskAlarmRingtone();
              playTapSound();
              onDismiss();
            }}
            className="tactile-touch w-full min-h-[42px] px-4 py-2 rounded-2xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <VolumeX className="w-4 h-4" />
            <span>{isAr ? 'إيقاف الرنين وإغلاق' : 'Couper la sonnerie'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
