import React, { useState, useEffect } from 'react';
import {
  CheckCircle2,
  Circle,
  Plus,
  Pencil,
  Trash2,
  Check,
  X,
  RotateCcw,
  Clock,
  ListChecks,
  Bell,
  BellOff,
  Volume2,
} from 'lucide-react';
import {
  ManualDailyTask,
  RingtoneStyle,
  STORAGE_KEYS_NEW,
  DEFAULT_MANUAL_DAILY_TASKS,
  loadStored,
  saveStored,
} from '../types/newFeatures';
import { Language } from '../i18n/translations';
import { formatToDateStr } from '../utils/budgetUtils';
import {
  playTapSound,
  playDeleteSound,
  playSuccessSound,
  playTaskAlarmRingtone,
  stopTaskAlarmRingtone,
} from '../services/audioService';

interface ManualDailyTasksCardProps {
  lang: Language;
  compact?: boolean;
  onTaskCompletedBurst?: (taskTitle: string) => void;
}

export const MANUAL_TASKS_EVENT = 'mizaniyati:manual-tasks-updated';

const RINGTONE_LABELS: Record<RingtoneStyle, { ar: string; fr: string }> = {
  classic_bell: { ar: 'رنين الهاتف الكلاسيكي', fr: 'Sonnerie classique' },
  marimba_chime: { ar: 'نغمة هادئة', fr: 'Mélodie douce' },
  urgent_pulse: { ar: 'تنبيه قوي متكرر', fr: 'Alerte insistante' },
};

function normalizeTimeValue(raw: string): string | undefined {
  const m = raw.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return undefined;
  const h = parseInt(m[1], 10);
  const min = parseInt(m[2], 10);
  if (h < 0 || h > 23 || min < 0 || min > 59) return undefined;
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

export const ManualDailyTasksCard: React.FC<ManualDailyTasksCardProps> = ({
  lang,
  compact = false,
  onTaskCompletedBurst,
}) => {
  const isAr = lang === 'ar';
  const [tasks, setTasks] = useState<ManualDailyTask[]>(() =>
    loadStored<ManualDailyTask[]>(STORAGE_KEYS_NEW.manualTasks, DEFAULT_MANUAL_DAILY_TASKS)
  );
  const [showAddForm, setShowAddForm] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newTime, setNewTime] = useState('');
  const [newNote, setNewNote] = useState('');
  const [newRecurring, setNewRecurring] = useState(true);
  const [newNotifyEnabled, setNewNotifyEnabled] = useState(true);
  const [newRingtone, setNewRingtone] = useState<RingtoneStyle>('classic_bell');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editTime, setEditTime] = useState('');
  const [editNote, setEditNote] = useState('');
  const [editNotify, setEditNotify] = useState(true);
  const [editRingtone, setEditRingtone] = useState<RingtoneStyle>('classic_bell');

  const [notifPermission, setNotifPermission] = useState<string>(() =>
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'unsupported'
  );

  useEffect(() => {
    const checkAndRolloverDay = () => {
      const todayStr = formatToDateStr(new Date());
      let lastDate = '';
      try {
        lastDate = localStorage.getItem(STORAGE_KEYS_NEW.manualTasksLastDate) || '';
      } catch {}
      if (lastDate && lastDate < todayStr) {
        const stored = loadStored<ManualDailyTask[]>(
          STORAGE_KEYS_NEW.manualTasks,
          DEFAULT_MANUAL_DAILY_TASKS
        );
        const rolled = stored.map((t) =>
          t.isDailyRecurring ? { ...t, done: false } : t
        );
        setTasks(rolled);
        saveStored(STORAGE_KEYS_NEW.manualTasks, rolled);
      }
      if (lastDate !== todayStr) {
        try {
          localStorage.setItem(STORAGE_KEYS_NEW.manualTasksLastDate, todayStr);
        } catch {}
      }
    };

    checkAndRolloverDay();

    const syncTasks = () => {
      setTasks(
        loadStored<ManualDailyTask[]>(STORAGE_KEYS_NEW.manualTasks, DEFAULT_MANUAL_DAILY_TASKS)
      );
    };
    const onFocus = () => checkAndRolloverDay();

    window.addEventListener(MANUAL_TASKS_EVENT, syncTasks);
    window.addEventListener('mizaniyati:backup-restored', syncTasks);
    window.addEventListener('storage', syncTasks);
    window.addEventListener('focus', onFocus);
    return () => {
      window.removeEventListener(MANUAL_TASKS_EVENT, syncTasks);
      window.removeEventListener('mizaniyati:backup-restored', syncTasks);
      window.removeEventListener('storage', syncTasks);
      window.removeEventListener('focus', onFocus);
    };
  }, []);

  const persistTasks = (next: ManualDailyTask[]) => {
    setTasks(next);
    saveStored(STORAGE_KEYS_NEW.manualTasks, next);
    try {
      window.dispatchEvent(new CustomEvent(MANUAL_TASKS_EVENT));
    } catch {}
  };

  const handleRequestNotifications = async () => {
    playTapSound();
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    try {
      const perm = await Notification.requestPermission();
      setNotifPermission(perm);
      if (perm === 'granted') {
        playSuccessSound();
        new Notification(isAr ? 'تنبيهات ميزانيتي مفعلة' : 'Alertes Mon Budget activées', {
          body: isAr
            ? 'سيصلك إشعار مع رنين الهاتف عند حلول وقت مهامك اليومية.'
            : 'Vous recevrez une alerte sonore à l’heure de vos tâches.',
          icon: '/icon.svg?v=5',
        });
      }
    } catch {}
  };

  const handleToggleDone = (id: string) => {
    const target = tasks.find((t) => t.id === id);
    const willBeDone = target ? !target.done : false;
    if (willBeDone) {
      playSuccessSound();
      if (target && onTaskCompletedBurst) {
        onTaskCompletedBurst(target.title);
      }
    } else {
      playTapSound();
    }
    persistTasks(
      tasks.map((t) => (t.id === id ? { ...t, done: !t.done, snoozedUntil: undefined } : t))
    );
  };

  const handleToggleTaskNotify = (id: string) => {
    playTapSound();
    persistTasks(
      tasks.map((t) =>
        t.id === id ? { ...t, notifyEnabled: t.notifyEnabled === false } : t
      )
    );
  };

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    const title = newTitle.trim();
    if (!title) return;
    playSuccessSound();
    const normalizedTime = normalizeTimeValue(newTime);
    const added: ManualDailyTask = {
      id: `mdt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title,
      timeLabel: normalizedTime,
      note: newNote.trim() || undefined,
      done: false,
      isDailyRecurring: newRecurring,
      notifyEnabled: Boolean(normalizedTime && newNotifyEnabled),
      ringtoneStyle: newRingtone,
      createdAt: Date.now(),
    };
    persistTasks([added, ...tasks]);
    if (onTaskCompletedBurst) onTaskCompletedBurst(title);
    setNewTitle('');
    setNewTime('');
    setNewNote('');
    setShowAddForm(false);
  };

  const startEditing = (task: ManualDailyTask) => {
    playTapSound();
    setEditingId(task.id);
    setEditTitle(task.title);
    setEditTime(normalizeTimeValue(task.timeLabel || '') || '');
    setEditNote(task.note || '');
    setEditNotify(task.notifyEnabled !== false);
    setEditRingtone(task.ringtoneStyle || 'classic_bell');
  };

  const saveEdit = (id: string) => {
    const trimmed = editTitle.trim();
    if (!trimmed) return;
    playSuccessSound();
    const normalizedTime = normalizeTimeValue(editTime);
    persistTasks(
      tasks.map((t) =>
        t.id === id
          ? {
              ...t,
              title: trimmed,
              timeLabel: normalizedTime,
              note: editNote.trim() || undefined,
              notifyEnabled: Boolean(normalizedTime && editNotify),
              ringtoneStyle: editRingtone,
              lastTriggeredDate: undefined,
              snoozedUntil: undefined,
            }
          : t
      )
    );
    setEditingId(null);
  };

  const handleDeleteTask = (id: string) => {
    playDeleteSound();
    persistTasks(tasks.filter((t) => t.id !== id));
    if (editingId === id) setEditingId(null);
  };

  const handleResetDay = () => {
    playTapSound();
    persistTasks(
      tasks.map((t) => ({ ...t, done: false, lastTriggeredDate: undefined, snoozedUntil: undefined }))
    );
  };

  const handleTestRing = (style: RingtoneStyle) => {
    playTaskAlarmRingtone(style, false);
    window.setTimeout(() => stopTaskAlarmRingtone(), 1500);
  };

  const doneCount = tasks.filter((t) => t.done).length;
  const totalCount = tasks.length;

  return (
    <div
      className={`bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 ${
        compact ? 'rounded-2xl p-3.5 space-y-2.5' : 'rounded-3xl p-5 sm:p-6 space-y-4'
      }`}
    >
      {/* Card Header */}
      <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className={`${
              compact ? 'w-7 h-7 rounded-lg' : 'w-8 h-8 rounded-xl'
            } bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 flex items-center justify-center shrink-0`}
          >
            <ListChecks
              className={`${
                compact ? 'w-3.5 h-3.5' : 'w-4 h-4'
              } text-teal-700 dark:text-emerald-400`}
            />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2
                className={`${
                  compact ? 'text-xs' : 'text-sm sm:text-base'
                } font-extrabold text-slate-900 dark:text-white truncate`}
              >
                {isAr ? 'المهام اليومية الأساسية والمنبه' : 'Tâches quotidiennes & Rappels'}
              </h2>
              <span className="text-[11px] font-bold font-mono tabular-nums text-teal-700 dark:text-emerald-400">
                {doneCount} / {totalCount}
              </span>
            </div>
            <p className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
              {isAr
                ? 'إشعارات تلقائية مع رنين الهاتف حسب الوقت المحدد لكل مهمة'
                : 'Notifications avec sonnerie selon l’heure planifiée'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {notifPermission !== 'granted' && notifPermission !== 'unsupported' && (
            <button
              type="button"
              onClick={handleRequestNotifications}
              title={isAr ? 'تفعيل إشعارات الهاتف' : 'Activer notifications'}
              className="tactile-touch min-h-[36px] px-2.5 py-1 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <Bell className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{isAr ? 'تفعيل الإشعار' : 'Activer'}</span>
            </button>
          )}
          {doneCount > 0 && (
            <button
              type="button"
              onClick={handleResetDay}
              title={isAr ? 'إلغاء التحديد ليوم جديد' : 'Réinitialiser pour aujourd’hui'}
              className="tactile-touch min-h-[36px] px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span className="hidden sm:inline">{isAr ? 'يوم جديد' : 'Réinit.'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              playTapSound();
              setShowAddForm((prev) => !prev);
            }}
            className="tactile-touch min-h-[36px] px-3 py-1 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1 transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{showAddForm ? (isAr ? 'إغلاق' : 'Fermer') : isAr ? 'مهمة' : 'Tâche'}</span>
          </button>
        </div>
      </div>

      {/* Inline Add Task Form */}
      {showAddForm && (
        <form
          onSubmit={handleAddTask}
          className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-2.5"
        >
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder={
                isAr
                  ? 'اكتب مهمة للتذكر (مثال: دفع اشتراك النادي، شراء خبز...)'
                  : 'Nouvelle tâche à retenir...'
              }
              required
              className="sm:col-span-8 min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-xs font-semibold text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-teal-600"
            />
            <input
              type="time"
              value={newTime}
              onChange={(e) => setNewTime(e.target.value)}
              aria-label={isAr ? 'وقت التذكير' : 'Heure de rappel'}
              className="sm:col-span-4 min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-xs font-mono text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-teal-600"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <input
              type="text"
              value={newNote}
              onChange={(e) => setNewNote(e.target.value)}
              placeholder={isAr ? 'ملاحظة صغيرة (اختياري)...' : 'Note courte (opt.)...'}
              className="sm:col-span-6 min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-xs text-slate-800 dark:text-slate-200 outline-none focus:ring-2 focus:ring-teal-600"
            />
            <div className="sm:col-span-6 flex items-center gap-1.5">
              <select
                value={newRingtone}
                onChange={(e) => setNewRingtone(e.target.value as RingtoneStyle)}
                className="flex-1 min-h-[40px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-xs font-bold text-slate-800 dark:text-slate-200 outline-none"
              >
                {(Object.keys(RINGTONE_LABELS) as RingtoneStyle[]).map((style) => (
                  <option key={style} value={style}>
                    {isAr ? RINGTONE_LABELS[style].ar : RINGTONE_LABELS[style].fr}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => handleTestRing(newRingtone)}
                title={isAr ? 'تجربة الرنين' : 'Tester sonnerie'}
                className="tactile-touch min-h-[40px] px-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300 text-xs font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>{isAr ? 'تجربة' : 'Test'}</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-3 flex-wrap">
              <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newRecurring}
                  onChange={(e) => setNewRecurring(e.target.checked)}
                  className="w-4 h-4 accent-teal-600 rounded"
                />
                <span>{isAr ? 'تذكير يومي متكرر' : 'Quotidien'}</span>
              </label>

              <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-amber-700 dark:text-amber-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newNotifyEnabled}
                  onChange={(e) => setNewNotifyEnabled(e.target.checked)}
                  className="w-4 h-4 accent-amber-600 rounded"
                />
                <span>{isAr ? 'إشعار مع رنين الهاتف' : 'Sonnerie + Notification'}</span>
              </label>
            </div>

            <button
              type="submit"
              className="tactile-touch min-h-[40px] px-4 rounded-xl bg-teal-700 hover:bg-teal-600 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0"
            >
              <Check className="w-3.5 h-3.5" />
              <span>{isAr ? 'حفظ المهمة' : 'Enregistrer'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Manual Tasks Checklist */}
      {tasks.length === 0 ? (
        <div className="py-6 text-center rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 space-y-2">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isAr
              ? 'لا توجد مهام مسجلة حالياً — أضف مهامك اليومية يدوياً للتذكر'
              : 'Aucune tâche enregistrée — ajoutez vos rappels manuellement'}
          </p>
          <button
            type="button"
            onClick={() => setShowAddForm(true)}
            className="tactile-touch inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 text-xs font-bold text-teal-700 dark:text-emerald-300 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{isAr ? 'إضافة أول مهمة' : 'Ajouter une tâche'}</span>
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          {tasks.map((task) => {
            const isEditing = editingId === task.id;
            const hasTime = Boolean(normalizeTimeValue(task.timeLabel || ''));
            const isAlarmOn = hasTime && task.notifyEnabled !== false;

            if (isEditing) {
              return (
                <div
                  key={task.id}
                  className="p-3 rounded-2xl bg-teal-50/50 dark:bg-teal-950/25 border border-teal-300 dark:border-teal-800 space-y-2"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                    <input
                      type="text"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      className="sm:col-span-8 min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-xs font-bold text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-teal-600"
                    />
                    <input
                      type="time"
                      value={editTime}
                      onChange={(e) => setEditTime(e.target.value)}
                      className="sm:col-span-4 min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-xs font-mono text-slate-900 dark:text-white outline-none"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                    <input
                      type="text"
                      value={editNote}
                      onChange={(e) => setEditNote(e.target.value)}
                      placeholder={isAr ? 'ملاحظة...' : 'Note...'}
                      className="sm:col-span-6 min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-xs text-slate-800 dark:text-slate-200 outline-none"
                    />
                    <select
                      value={editRingtone}
                      onChange={(e) => setEditRingtone(e.target.value as RingtoneStyle)}
                      className="sm:col-span-6 min-h-[38px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-xs font-bold text-slate-800 dark:text-slate-200 outline-none"
                    >
                      {(Object.keys(RINGTONE_LABELS) as RingtoneStyle[]).map((style) => (
                        <option key={style} value={style}>
                          {isAr ? RINGTONE_LABELS[style].ar : RINGTONE_LABELS[style].fr}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-amber-700 dark:text-amber-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editNotify}
                        onChange={(e) => setEditNotify(e.target.checked)}
                        className="w-4 h-4 accent-amber-600 rounded"
                      />
                      <span>{isAr ? 'تفعيل الإشعار والرنين' : 'Activer sonnerie'}</span>
                    </label>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => saveEdit(task.id)}
                        aria-label={isAr ? 'حفظ' : 'Enregistrer'}
                        className="tactile-touch min-h-[36px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>{isAr ? 'حفظ' : 'OK'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        aria-label={isAr ? 'إلغاء' : 'Annuler'}
                        className="tactile-touch min-h-[36px] px-2.5 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold inline-flex items-center justify-center cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            }

            return (
              <div
                key={task.id}
                className={`flex items-center justify-between gap-2 ${
                  compact ? 'px-2.5 py-2 rounded-xl' : 'px-3 py-2.5 rounded-2xl'
                } border transition-colors ${
                  task.done
                    ? 'bg-emerald-50/40 dark:bg-emerald-950/20 border-emerald-200/70 dark:border-emerald-900/50'
                    : 'bg-slate-50 dark:bg-slate-900/60 border-slate-200/70 dark:border-slate-800'
                }`}
              >
                <button
                  type="button"
                  onClick={() => handleToggleDone(task.id)}
                  className="tactile-touch flex items-center gap-2.5 min-w-0 flex-1 text-start min-h-[40px] cursor-pointer"
                >
                  {task.done ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  ) : (
                    <Circle className="w-5 h-5 text-slate-400 dark:text-slate-500 shrink-0" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p
                      className={`${
                        compact ? 'text-xs' : 'text-xs sm:text-sm'
                      } font-bold truncate ${
                        task.done
                          ? 'line-through text-slate-400 dark:text-slate-500'
                          : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      {task.title}
                    </p>
                    {(task.timeLabel || task.note || task.isDailyRecurring) && (
                      <p className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate mt-0.5 font-mono tabular-nums">
                        {task.timeLabel && (
                          <span className="inline-flex items-center gap-1 text-teal-700 dark:text-emerald-400 font-semibold">
                            <Clock className="w-3 h-3 inline" />
                            <span>{task.timeLabel}</span>
                          </span>
                        )}
                        {task.timeLabel && (task.note || task.isDailyRecurring) && ' · '}
                        {task.note && <span>{task.note}</span>}
                        {task.note && task.isDailyRecurring && ' · '}
                        {task.isDailyRecurring && (
                          <span>{isAr ? 'يومي' : 'Quotidien'}</span>
                        )}
                      </p>
                    )}
                  </div>
                </button>

                <div className="flex items-center gap-0.5 shrink-0">
                  {hasTime && (
                    <button
                      type="button"
                      onClick={() => handleToggleTaskNotify(task.id)}
                      title={
                        isAlarmOn
                          ? isAr
                            ? 'منبه الرنين مفعل — اضغط للإيقاف'
                            : 'Alarme active'
                          : isAr
                          ? 'منبه الرنين متوقف — اضغط للتفعيل'
                          : 'Alarme coupée'
                      }
                      className={`tactile-touch w-8 h-8 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                        isAlarmOn
                          ? 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40'
                          : 'text-slate-400 hover:bg-white dark:hover:bg-slate-800'
                      }`}
                    >
                      {isAlarmOn ? <Bell className="w-3.5 h-3.5" /> : <BellOff className="w-3.5 h-3.5" />}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => startEditing(task)}
                    title={isAr ? 'تعديل' : 'Modifier'}
                    aria-label={isAr ? 'تعديل' : 'Modifier'}
                    className="tactile-touch w-8 h-8 rounded-xl flex items-center justify-center text-slate-400 hover:text-teal-700 dark:hover:text-emerald-400 hover:bg-white dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteTask(task.id)}
                    title={isAr ? 'حذف' : 'Supprimer'}
                    aria-label={isAr ? 'حذف' : 'Supprimer'}
                    className="tactile-touch w-8 h-8 rounded-xl flex items-center justify-center text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-white dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
