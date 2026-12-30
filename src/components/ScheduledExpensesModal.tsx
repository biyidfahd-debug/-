import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Calendar,
  Clock,
  Plus,
  Bell,
  Trash2,
  CheckCircle2,
  Smartphone,
  Download,
  Receipt,
} from 'lucide-react';
import { ScheduledExpense, BudgetItem } from '../types/budget';
import { formatMAD, formatToDateStr } from '../utils/budgetUtils';
import { Language } from '../i18n/translations';
import {
  createGoogleCalendarUrl,
  downloadPhoneAlarmIcs,
  sendBrowserNotification,
  requestNotificationPermission,
} from '../services/notificationService';

interface ScheduledExpensesModalProps {
  isOpen: boolean;
  onClose: () => void;
  scheduledExpenses: ScheduledExpense[];
  onAddScheduledExpense: (expense: ScheduledExpense) => void;
  onDeleteScheduledExpense: (id: string) => void;
  onLogAsDailyExpense: (scheduledExpense: ScheduledExpense) => void;
  budgetItems: BudgetItem[];
  lang: Language;
}

export const ScheduledExpensesModal: React.FC<ScheduledExpensesModalProps> = ({
  isOpen,
  onClose,
  scheduledExpenses,
  onAddScheduledExpense,
  onDeleteScheduledExpense,
  onLogAsDailyExpense,
  budgetItems,
  lang,
}) => {
  const [isAdding, setIsAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [dueDate, setDueDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 3);
    return formatToDateStr(d);
  });
  const [dueTime, setDueTime] = useState('10:00');
  const [itemId, setItemId] = useState('');
  const [alarmMinutesBefore, setAlarmMinutesBefore] = useState<number>(60);
  const [notes, setNotes] = useState('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (itemId && !budgetItems.some((it) => it.id === itemId)) {
      setItemId('');
    }
  }, [budgetItems, itemId]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
    };
  }, []);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      toastTimerRef.current = null;
      setToastMessage(null);
    }, 3000);
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAmount = parseFloat(amount.trim().replace(/,/g, '.'));
    if (!title.trim() || !Number.isFinite(parsedAmount) || parsedAmount <= 0) return;

    const newExpense: ScheduledExpense = {
      id: `sched-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      title: title.trim(),
      amount: parsedAmount,
      dueDate,
      dueTime,
      itemId: itemId || undefined,
      notes: notes.trim() || undefined,
      hasAlarm: true,
      alarmMinutesBefore,
      isLogged: false,
      createdAt: Date.now(),
    };

    onAddScheduledExpense(newExpense);
    setIsAdding(false);
    setTitle('');
    setAmount('');
    setNotes('');
    showToast(lang === 'ar' ? 'تمت إضافة المصروف المقبل بنجاح ⏰' : 'Dépense programmée avec succès ⏰');
  };

  const handleTestBrowserAlarm = async (item: ScheduledExpense) => {
    const granted = await requestNotificationPermission();
    if (granted) {
      sendBrowserNotification(
        `⏰ تذكير ميزانيتي: ${item.title}`,
        `موعد أداء: ${item.title} بمبلغ ${formatMAD(item.amount, lang)}. تاريخ الاستحقاق: ${item.dueDate} الساعة ${item.dueTime}`
      );
      showToast(lang === 'ar' ? 'تم إرسال إشعار تجريبي بنجاح 🔔' : 'Notification de test envoyée 🔔');
    } else {
      showToast(lang === 'ar' ? 'يرجى السماح بالإشعارات في المتصفح' : 'Veuillez autoriser les notifications');
    }
  };

  const handleGoogleCalendarAlarm = (item: ScheduledExpense) => {
    const url = createGoogleCalendarUrl(item.title, item.amount, item.dueDate, item.dueTime, item.notes);
    const link = document.createElement('a');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast(lang === 'ar' ? 'تم فتح تقويم Google لضبط المنبه 📱' : 'Ouverture de Google Agenda 📱');
  };

  const handleDownloadIcsAlarm = (item: ScheduledExpense) => {
    downloadPhoneAlarmIcs(
      item.title,
      item.amount,
      item.dueDate,
      item.dueTime,
      item.notes,
      item.alarmMinutesBefore || 30
    );
    showToast(lang === 'ar' ? 'تم تحميل ملف المنبه (iCal) لهاتفك 📲' : 'Fichier alarme iCal téléchargé 📲');
  };

  // Sort upcoming expenses: unlogged first, by due date
  const sortedExpenses = [...scheduledExpenses].sort((a, b) => {
    if (a.isLogged !== b.isLogged) return a.isLogged ? 1 : -1;
    return new Date(`${a.dueDate}T${a.dueTime}`).getTime() - new Date(`${b.dueDate}T${b.dueTime}`).getTime();
  });

  const getCountdownLabel = (dueDateStr: string) => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const target = new Date(dueDateStr);
    target.setHours(0, 0, 0, 0);
    const diffDays = Math.round((target.getTime() - today.getTime()) / 86400000);

    if (diffDays === 0) {
      return {
        text: lang === 'ar' ? 'اليوم!' : "Aujourd'hui !",
        color: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 border-rose-300',
      };
    } else if (diffDays === 1) {
      return {
        text: lang === 'ar' ? 'غداً' : 'Demain',
        color: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border-amber-300',
      };
    } else if (diffDays > 1) {
      return {
        text: lang === 'ar' ? `بعد ${diffDays} أيام` : `Dans ${diffDays} j`,
        color: 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300 border-blue-300',
      };
    } else {
      return {
        text: lang === 'ar' ? 'فات الأجل' : 'Échu',
        color: 'bg-neutral-100 text-neutral-800 dark:bg-neutral-800 dark:text-neutral-300 border-neutral-300',
      };
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs">
      <div className="relative w-full max-w-2xl bg-white dark:bg-neutral-900 rounded-3xl shadow-2xl border border-neutral-200 dark:border-neutral-800 overflow-hidden flex flex-col max-h-[90vh] animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="p-5 bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-blue-500/20 border border-blue-400/40 text-blue-300 flex items-center justify-center text-xl shadow-inner">
              ⏰
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
                <span>{lang === 'ar' ? 'المصاريف المقبلة والمنبهات (Alarme)' : 'Dépenses à Venir & Alarmes'}</span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-400/20 text-blue-200 border border-blue-400/30">
                  {scheduledExpenses.length} {lang === 'ar' ? 'مصروف' : 'éléments'}
                </span>
              </h2>
              <p className="text-xs text-blue-200/90 mt-0.5">
                {lang === 'ar'
                  ? 'برمجة التواريخ وضبط منبه الهاتف وتسجيل فوري كمصروف'
                  : 'Programmer les échéances, régler les alarmes mobiles et valider'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-white/70 hover:text-white rounded-xl hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Toast Alert */}
        {toastMessage && (
          <div className="bg-emerald-600 text-white text-xs font-bold py-2 px-4 text-center animate-in slide-in-from-top duration-200">
            {toastMessage}
          </div>
        )}

        {/* Content Body */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-4 flex-1">
          {/* Action Bar */}
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider">
              {lang === 'ar' ? 'لائحة الالتزامات المقبلة:' : 'Liste des échéances à venir :'}
            </h3>
            <button
              type="button"
              onClick={() => setIsAdding(!isAdding)}
              className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all shadow-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isAdding ? (lang === 'ar' ? 'إغلاق النموذج' : 'Fermer') : (lang === 'ar' ? 'إضافة موعد جديد' : 'Ajouter')}</span>
            </button>
          </div>

          {/* Add Form */}
          {isAdding && (
            <form onSubmit={handleCreate} className="p-4 rounded-2xl bg-indigo-50/60 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800/60 space-y-3 animate-in fade-in duration-200">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                    {lang === 'ar' ? 'عنوان المصروف / الالتزام:' : 'Titre de la dépense :'}
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={lang === 'ar' ? 'مثال: فاتورة ليديك، قسط الموتور، ويفي' : 'Ex: Facture eau/elec, internet'}
                    className="w-full px-3 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-xs text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                    {lang === 'ar' ? 'المبلغ المستحق (د.م):' : 'Montant prévu (MAD) :'}
                  </label>
                  <input
                    type="number"
                    step="any"
                    required
                    min="1"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="0.00"
                    className="w-full px-3 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-xs font-bold font-mono text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                    {lang === 'ar' ? 'تاريخ الاستحقاق:' : 'Date d’échéance :'}
                  </label>
                  <input
                    type="date"
                    required
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-xs text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                    {lang === 'ar' ? 'توقيت المنبه:' : 'Heure de l’alarme :'}
                  </label>
                  <input
                    type="time"
                    required
                    value={dueTime}
                    onChange={(e) => setDueTime(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-xs text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                    {lang === 'ar' ? 'الإنذار المسبق:' : 'Alerte préalable :'}
                  </label>
                  <select
                    value={alarmMinutesBefore}
                    onChange={(e) => setAlarmMinutesBefore(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-xs text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value={0}>{lang === 'ar' ? 'في نفس التوقيت' : 'À l’heure exacte'}</option>
                    <option value={30}>{lang === 'ar' ? 'قبل 30 دقيقة' : '30 min avant'}</option>
                    <option value={60}>{lang === 'ar' ? 'قبل ساعة واحدة' : '1 heure avant'}</option>
                    <option value={1440}>{lang === 'ar' ? 'قبل يوم كامل (24 س)' : '1 jour avant'}</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                  {lang === 'ar' ? 'الظرف المالي المرتبط (اختياري):' : 'Enveloppe associée (optionnel) :'}
                </label>
                <select
                  value={itemId}
                  onChange={(e) => setItemId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-xs text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="">{lang === 'ar' ? '-- بدون ظرف محدد --' : '-- Non assigné --'}</option>
                  {budgetItems.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name} ({formatMAD(item.allocatedAmount, lang)})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                  {lang === 'ar' ? 'ملاحظات:' : 'Notes :'}
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={lang === 'ar' ? 'مثال: رقم العقد أو الدفع عبر التطبيق البنكي' : 'Ex: Référence contrat'}
                  className="w-full px-3 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-xs text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setIsAdding(false)}
                  className="px-3 py-1.5 text-xs text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-800 rounded-lg"
                >
                  {lang === 'ar' ? 'إلغاء' : 'Annuler'}
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold shadow-xs"
                >
                  {lang === 'ar' ? 'حفظ وبرمجة المنبه' : 'Enregistrer'}
                </button>
              </div>
            </form>
          )}

          {/* List of Scheduled Expenses */}
          {sortedExpenses.length === 0 ? (
            <div className="p-8 text-center bg-neutral-50 dark:bg-neutral-800/40 rounded-3xl border border-dashed border-neutral-300 dark:border-neutral-700">
              <Clock className="w-10 h-10 text-neutral-400 mx-auto mb-2 opacity-50" />
              <p className="text-xs font-bold text-neutral-600 dark:text-neutral-300">
                {lang === 'ar' ? 'لا توجد مصاريف مقبلة مبرمجة حالياً' : 'Aucune dépense programmée pour le moment'}
              </p>
              <p className="text-[11px] text-neutral-400 mt-1">
                {lang === 'ar' ? 'أضف الفواتير ومصاريف الأيام المقبلة لضبط منبهات الهاتف وتفادي الغرامات' : 'Ajoutez vos prochaines factures pour activer les alarmes.'}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {sortedExpenses.map((item) => {
                const countdown = getCountdownLabel(item.dueDate);
                return (
                  <div
                    key={item.id}
                    className={`p-4 rounded-2xl border transition-all ${
                      item.isLogged
                        ? 'bg-neutral-50/70 dark:bg-neutral-900/40 border-neutral-200 dark:border-neutral-800 opacity-60'
                        : 'bg-white dark:bg-neutral-800/80 border-neutral-200/90 dark:border-neutral-700 shadow-xs'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 flex items-center justify-center font-bold shrink-0 border border-blue-200/50 dark:border-blue-800/50">
                          {item.isLogged ? <CheckCircle2 className="w-5 h-5 text-emerald-600" /> : <Clock className="w-5 h-5" />}
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-neutral-900 dark:text-white">
                              {item.title}
                            </span>
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${countdown.color}`}>
                              {countdown.text}
                            </span>
                            {item.isLogged && (
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                                {lang === 'ar' ? 'تم تسجيله ✓' : 'Enregistré ✓'}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-3 text-xs text-neutral-500 dark:text-neutral-400 mt-1">
                            <span className="flex items-center gap-1 font-mono">
                              <Calendar className="w-3.5 h-3.5 text-neutral-400" />
                              {item.dueDate}
                            </span>
                            <span className="flex items-center gap-1 font-mono">
                              <Clock className="w-3.5 h-3.5 text-neutral-400" />
                              {item.dueTime}
                            </span>
                            {item.notes && <span className="italic truncate max-w-xs">{item.notes}</span>}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-3 self-stretch sm:self-auto">
                        <span className="text-base font-black font-mono text-neutral-900 dark:text-white">
                          {formatMAD(item.amount, lang)}
                        </span>

                        <div className="flex items-center gap-1">
                          {/* Log as Daily Expense Button */}
                          {!item.isLogged && (
                            <button
                              type="button"
                              onClick={() => onLogAsDailyExpense(item)}
                              title={lang === 'ar' ? 'تسجيل كمصروف الآن في الميزانية' : 'Enregistrer comme dépense maintenant'}
                              className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-colors flex items-center gap-1 shadow-xs"
                            >
                              <Receipt className="w-3.5 h-3.5" />
                              <span>{lang === 'ar' ? 'تسجيل الآن' : 'Valider'}</span>
                            </button>
                          )}

                          {/* Trigger Phone Alarm (Google Calendar) */}
                          <button
                            type="button"
                            onClick={() => handleGoogleCalendarAlarm(item)}
                            title={lang === 'ar' ? 'برمجة منبه في تقويم الهاتف (Google Calendar)' : 'Régler alarme Google Calendar'}
                            className="p-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/60 dark:hover:bg-blue-900/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 transition-colors"
                          >
                            <Smartphone className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                          </button>

                          {/* Download iCal file for Native Alarm */}
                          <button
                            type="button"
                            onClick={() => handleDownloadIcsAlarm(item)}
                            title={lang === 'ar' ? 'تحميل ملف إنذار للهاتف (.ics)' : 'Télécharger alarme iCal (.ics)'}
                            className="p-1.5 rounded-xl bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-700 dark:hover:bg-neutral-600 text-neutral-700 dark:text-neutral-300 transition-colors"
                          >
                            <Download className="w-4 h-4" />
                          </button>

                          {/* Test Browser Notification */}
                          <button
                            type="button"
                            onClick={() => handleTestBrowserAlarm(item)}
                            title={lang === 'ar' ? 'اختبار إشعار المتصفح' : 'Tester notification'}
                            className="p-1.5 rounded-xl bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-700 dark:hover:bg-neutral-600 text-neutral-700 dark:text-neutral-300 transition-colors"
                          >
                            <Bell className="w-4 h-4" />
                          </button>

                          {/* Delete */}
                          <button
                            type="button"
                            onClick={() => onDeleteScheduledExpense(item.id)}
                            title={lang === 'ar' ? 'حذف' : 'Supprimer'}
                            className="p-1.5 rounded-xl text-neutral-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer Info */}
        <div className="p-4 border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/70 text-xs text-neutral-500 dark:text-neutral-400 flex flex-col sm:flex-row items-center justify-between gap-2">
          <span className="flex items-center gap-1.5">
            <Smartphone className="w-4 h-4 text-blue-600" />
            <span>
              {lang === 'ar'
                ? 'زر الهاتف 📱 يضبط منبهاً صوتياً تلقائياً في تقويم الهاتف المحمول'
                : 'L’icône mobile règle une alarme sonore dans votre calendrier'}
            </span>
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 bg-neutral-200 dark:bg-neutral-800 hover:bg-neutral-300 dark:hover:bg-neutral-700 text-neutral-800 dark:text-neutral-200 rounded-xl font-bold transition-colors"
          >
            {lang === 'ar' ? 'إغلاق' : 'Fermer'}
          </button>
        </div>
      </div>
    </div>
  );
};
