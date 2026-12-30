import React, { useState } from 'react';
import {
  FileDown,
  Clock,
  CalendarDays,
  CalendarClock,
  CheckCircle2,
  Loader2,
  SlidersHorizontal,
  History,
  Bell,
} from 'lucide-react';
import {
  AutoPdfReportSettings,
  AutoPdfFrequency,
  AutoPdfReportScope,
  AutoPdfReportSections,
  DEFAULT_AUTO_PDF_SECTIONS,
} from '../types/budget';
import { Language } from '../i18n/translations';
import { formatDateTimeLatin, formatMAD, toWesternDigits } from '../utils/budgetUtils';
import { getAutoPdfCadenceLabel } from '../services/comprehensivePdfService';

interface AutoPdfSchedulePanelProps {
  settings: AutoPdfReportSettings;
  onChangeSettings: (next: AutoPdfReportSettings) => void;
  onExportNow: (overrideScope?: AutoPdfReportScope) => Promise<void> | void;
  lang: Language;
  compact?: boolean;
}

const WEEK_DAYS_AR = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const WEEK_DAYS_FR = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];

export const AutoPdfSchedulePanel: React.FC<AutoPdfSchedulePanelProps> = ({
  settings,
  onChangeSettings,
  onExportNow,
  lang,
  compact = false,
}) => {
  const isAr = lang === 'ar';
  const [isExporting, setIsExporting] = useState(false);
  const [showSections, setShowSections] = useState(!compact);
  const [customDaysInput, setCustomDaysInput] = useState(String(settings.customIntervalDays || 10));

  const sections: AutoPdfReportSections = {
    ...DEFAULT_AUTO_PDF_SECTIONS,
    ...(settings.includeSections || {}),
  };

  const update = (patch: Partial<AutoPdfReportSettings>) => {
    onChangeSettings({
      ...settings,
      ...patch,
      includeSections: patch.includeSections
        ? { ...sections, ...patch.includeSections }
        : sections,
    });
  };

  const handleToggleEnabled = () => {
    const nextEnabled = !settings.enabled;
    update({
      enabled: nextEnabled,
      activatedAt: nextEnabled ? settings.activatedAt || new Date().toISOString() : settings.activatedAt,
    });
  };

  const handleFrequencyChange = (freq: AutoPdfFrequency) => {
    const suggestedScope: AutoPdfReportScope =
      freq === 'weekly'
        ? 'last_7_days'
        : freq === 'monthly'
        ? 'current_month'
        : settings.scope || 'current_month';
    update({
      frequency: freq,
      scope: suggestedScope,
      activatedAt: settings.activatedAt || new Date().toISOString(),
    });
  };

  const handleTriggerExport = async () => {
    if (isExporting) return;
    setIsExporting(true);
    try {
      await onExportNow(settings.scope);
    } finally {
      setIsExporting(false);
    }
  };

  const toggleSection = (key: keyof AutoPdfReportSections) => {
    const nextSections = { ...sections, [key]: !sections[key] };
    // Ensure at least one section remains active
    if (!Object.values(nextSections).some(Boolean)) return;
    update({ includeSections: nextSections });
  };

  const sectionItems: Array<{ key: keyof AutoPdfReportSections; labelAr: string; labelFr: string }> = [
    { key: 'summaryAndAccounts', labelAr: 'الملخص التنفيذي والحسابات الثلاثة', labelFr: 'Synthèse & 3 comptes' },
    { key: 'fixedAndVariable', labelAr: 'توازن الثابتة مقابل المتغيرة', labelFr: 'Fixes vs Variables' },
    { key: 'envelopes', labelAr: 'جدول الأظرفة والمخصصات', labelFr: 'Enveloppes & Allocations' },
    { key: 'weeklyFood', labelAr: 'التغذية الأسبوعية (4 أسابيع)', labelFr: 'Alimentation (4 sem.)' },
    { key: 'loansAndEmergencies', labelAr: 'القروض الشخصية والطوارئ', labelFr: 'Prêts & Urgences' },
    { key: 'goalsAndPostponed', labelAr: 'الأهداف الادخارية والمؤجلات', labelFr: 'Objectifs & Différés' },
    { key: 'forecasts', labelAr: 'توقعات نهاية الشهر والمقارنة', labelFr: 'Prévisions & Comparatif' },
    { key: 'fullTransactionsLog', labelAr: 'السجل التفصيلي لكل العمليات', labelFr: 'Journal complet des opérations' },
  ];

  const cadenceSummary = getAutoPdfCadenceLabel(settings, lang);

  return (
    <div className="space-y-4">
      {/* Intro + Enable Toggle */}
      <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/80 flex items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 border border-rose-200/70 dark:border-rose-800/60 flex items-center justify-center shrink-0">
            <CalendarClock className="w-5 h-5" />
          </div>
          <div className="min-w-0 space-y-0.5">
            <p className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white">
              {isAr ? 'التصدير التلقائي الشامل لتقرير PDF' : 'Export Automatique Complet en PDF'}
            </p>
            <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
              {settings.enabled
                ? isAr
                  ? `مفعّل — ${cadenceSummary}`
                  : `Actif — ${cadenceSummary}`
                : isAr
                ? 'تنزيل ملف .pdf شامل تلقائياً أسبوعياً، شهرياً أو دورياً حسب اختيارك'
                : 'Téléchargement automatique d’un PDF complet chaque semaine, mois ou périodiquement'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleToggleEnabled}
          aria-pressed={settings.enabled}
          className={`w-12 h-7 flex items-center rounded-full p-1 transition-colors duration-200 shrink-0 cursor-pointer ${
            settings.enabled ? 'bg-emerald-600' : 'bg-slate-300 dark:bg-slate-700'
          }`}
        >
          <span
            className={`bg-white w-5 h-5 rounded-full shadow-sm transform transition-transform duration-200 ${
              settings.enabled ? 'translate-x-5 rtl:-translate-x-5' : 'translate-x-0'
            }`}
          />
        </button>
      </div>

      {/* Frequency Selector */}
      <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
            <CalendarDays className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span>{isAr ? 'دورية التصدير التلقائي:' : 'Fréquence du rapport PDF :'}</span>
          </span>
          <span className="text-[11px] font-mono font-semibold text-emerald-700 dark:text-emerald-400">
            {settings.enabled ? (isAr ? 'مجدول' : 'Planifié') : isAr ? 'معاينة' : 'Manuel'}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {(
            [
              {
                id: 'weekly',
                labelAr: 'أسبوعياً',
                descAr: 'كل أسبوع',
                labelFr: 'Hebdomadaire',
                descFr: 'Chaque semaine',
              },
              {
                id: 'biweekly',
                labelAr: 'كل أسبوعين',
                descAr: 'كل 14 يوماً',
                labelFr: 'Bimensuel',
                descFr: 'Tous les 14 j.',
              },
              {
                id: 'monthly',
                labelAr: 'شهرياً',
                descAr: 'مرة في الشهر',
                labelFr: 'Mensuel',
                descFr: '1 fois / mois',
              },
              {
                id: 'periodic',
                labelAr: 'دوري مخصص',
                descAr: `كل ${settings.customIntervalDays || 10} أيام`,
                labelFr: 'Périodique',
                descFr: `Tous les ${settings.customIntervalDays || 10} j.`,
              },
            ] as const
          ).map((f) => {
            const active = settings.frequency === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => handleFrequencyChange(f.id)}
                className={`p-2.5 rounded-xl text-center border transition-all text-xs cursor-pointer ${
                  active
                    ? 'bg-emerald-600 text-white border-emerald-600 font-extrabold shadow-xs'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-emerald-400'
                }`}
              >
                <div>{isAr ? f.labelAr : f.labelFr}</div>
                <div className={`text-[10px] mt-0.5 ${active ? 'text-white/85' : 'text-slate-400'}`}>
                  {isAr ? f.descAr : f.descFr}
                </div>
              </button>
            );
          })}
        </div>

        {/* Dynamic Schedule Details based on Frequency */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          {settings.frequency === 'weekly' && (
            <div className="space-y-1.5">
              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block">
                {isAr ? 'يوم التصدير الأسبوعي:' : 'Jour de la semaine :'}
              </label>
              <select
                value={settings.dayOfWeek ?? 0}
                onChange={(e) => update({ dayOfWeek: Number(e.target.value) })}
                className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-white"
              >
                {(isAr ? WEEK_DAYS_AR : WEEK_DAYS_FR).map((d, idx) => (
                  <option key={idx} value={idx}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
          )}

          {settings.frequency === 'monthly' && (
            <div className="space-y-1.5">
              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block">
                {isAr ? 'يوم التصدير من كل شهر (1–28):' : 'Jour du mois (1–28) :'}
              </label>
              <select
                value={settings.dayOfMonth ?? 1}
                onChange={(e) => update({ dayOfMonth: Number(e.target.value) })}
                className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono font-bold text-slate-900 dark:text-white"
              >
                {Array.from({ length: 28 }, (_, i) => i + 1).map((day) => (
                  <option key={day} value={day}>
                    {isAr ? `يوم ${day} من الشهر` : `Le ${day} du mois`}
                  </option>
                ))}
              </select>
            </div>
          )}

          {settings.frequency === 'periodic' && (
            <div className="space-y-1.5">
              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block">
                {isAr ? 'عدد الأيام بين كل تقرير دوري:' : 'Intervalle personnalisé (jours) :'}
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  inputMode="numeric"
                  value={customDaysInput}
                  onChange={(e) => {
                    const clean = toWesternDigits(e.target.value).replace(/[^\d]/g, '');
                    setCustomDaysInput(clean);
                    const num = Number(clean);
                    if (Number.isFinite(num) && num >= 1 && num <= 365) {
                      update({ customIntervalDays: num });
                    }
                  }}
                  onBlur={() => {
                    const num = Math.max(1, Math.min(365, Number(customDaysInput) || 10));
                    setCustomDaysInput(String(num));
                    update({ customIntervalDays: num });
                  }}
                  className="w-24 h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono font-bold text-center text-slate-900 dark:text-white"
                />
                <div className="flex flex-wrap gap-1">
                  {[3, 5, 10, 15, 30, 90].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => {
                        setCustomDaysInput(String(d));
                        update({ customIntervalDays: d });
                      }}
                      className={`px-2 py-1 rounded-lg text-[11px] font-mono font-bold border cursor-pointer ${
                        settings.customIntervalDays === d
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {d}d
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {settings.frequency === 'biweekly' && (
            <div className="space-y-1.5">
              <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block">
                {isAr ? 'الفترة الزمنية:' : 'Intervalle :'}
              </span>
              <div className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 flex items-center text-xs font-bold text-slate-700 dark:text-slate-200">
                {isAr ? 'كل 14 يوماً تلقائياً' : 'Automatiquement tous les 14 jours'}
              </div>
            </div>
          )}

          {/* Time Picker */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>{isAr ? 'ساعة التصدير التلقائي:' : 'Heure d’exportation :'}</span>
            </label>
            <input
              type="time"
              value={settings.scheduledTime || '21:00'}
              onChange={(e) => update({ scheduledTime: e.target.value })}
              className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono font-bold text-slate-900 dark:text-white"
            />
          </div>
        </div>

        {/* Report Scope Selector */}
        <div className="pt-2 border-t border-slate-200 dark:border-slate-700/70 space-y-2">
          <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block">
            {isAr ? 'نطاق البيانات داخل التقرير الشامل:' : 'Périmètre des données incluses :'}
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {(
              [
                {
                  id: 'current_month',
                  labelAr: 'الشهر المالي كامل',
                  labelFr: 'Mois complet',
                },
                {
                  id: 'last_7_days',
                  labelAr: 'ملخص آخر 7 أيام + الحالة',
                  labelFr: '7 derniers jours + Bilan',
                },
                {
                  id: 'all_months_summary',
                  labelAr: 'شامل + مقارنة الأشهر',
                  labelFr: 'Global + Comparatif mois',
                },
              ] as const
            ).map((sc) => (
              <button
                key={sc.id}
                type="button"
                onClick={() => update({ scope: sc.id })}
                className={`px-3 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                  settings.scope === sc.id
                    ? 'bg-slate-900 dark:bg-emerald-600 text-white border-slate-900 dark:border-emerald-600'
                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-emerald-400'
                }`}
              >
                {isAr ? sc.labelAr : sc.labelFr}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Collapsible Included Sections */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900/60 overflow-hidden">
        <button
          type="button"
          onClick={() => setShowSections((v) => !v)}
          className="w-full px-4 py-3 flex items-center justify-between text-xs font-bold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-2">
            <SlidersHorizontal className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>
              {isAr
                ? `محتويات التقرير الشامل (${Object.values(sections).filter(Boolean).length}/8 أقسام)`
                : `Sections du rapport (${Object.values(sections).filter(Boolean).length}/8)`}
            </span>
          </span>
          <span className="text-[11px] text-emerald-700 dark:text-emerald-400">
            {showSections ? (isAr ? 'إخفاء' : 'Masquer') : isAr ? 'تخصيص' : 'Personnaliser'}
          </span>
        </button>

        {showSections && (
          <div className="px-4 pb-4 pt-1 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-2">
            {sectionItems.map((sec) => {
              const checked = sections[sec.key];
              return (
                <label
                  key={sec.key}
                  className="flex items-center gap-2.5 p-2 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer text-xs"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleSection(sec.key)}
                    className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500"
                  />
                  <span className="text-slate-700 dark:text-slate-200 font-medium">
                    {isAr ? sec.labelAr : sec.labelFr}
                  </span>
                </label>
              );
            })}
          </div>
        )}
      </div>

      {/* Notification Toggle + Immediate Comprehensive PDF Download Action */}
      <div className="p-4 rounded-2xl bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1.5 min-w-0">
          <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-800 dark:text-slate-200">
            <input
              type="checkbox"
              checked={settings.notifyOnExport}
              onChange={(e) => update({ notifyOnExport: e.target.checked })}
              className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500"
            />
            <Bell className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>
              {isAr ? 'إشعار عند توليد التقرير تلقائياً' : 'Notifier lors de l’export auto'}
            </span>
          </label>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono truncate">
            {settings.lastExportAt
              ? isAr
                ? `آخر تقرير PDF: ${formatDateTimeLatin(settings.lastExportAt, 'ar')} (${settings.totalExportsCount || 1} تقارير)`
                : `Dernier PDF : ${formatDateTimeLatin(settings.lastExportAt, 'fr')} (${settings.totalExportsCount || 1})`
              : isAr
              ? 'لم يتم تصدير تقرير PDF تلقائي بعد'
              : 'Aucun export PDF enregistré'}
          </p>
        </div>

        <button
          type="button"
          disabled={isExporting}
          onClick={handleTriggerExport}
          className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-extrabold flex items-center justify-center gap-2 shadow-sm transition-colors shrink-0 cursor-pointer"
        >
          {isExporting ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <FileDown className="w-4 h-4" />
          )}
          <span>
            {isExporting
              ? isAr
                ? 'جاري إنشاء PDF...'
                : 'Génération PDF...'
              : isAr
              ? 'تحميل تقرير PDF شامل الآن'
              : 'Télécharger PDF complet'}
          </span>
        </button>
      </div>

      {/* Recent Export History */}
      {Array.isArray(settings.history) && settings.history.length > 0 && (
        <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/70 space-y-2">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-600 dark:text-slate-300">
            <History className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>{isAr ? 'آخر تقارير PDF المصدرة:' : 'Derniers rapports PDF exportés :'}</span>
          </div>
          <div className="space-y-1.5">
            {settings.history.slice(0, 4).map((h, i) => (
              <div
                key={`${h.exportedAt}-${i}`}
                className="flex items-center justify-between gap-2 text-[11px] px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700/70"
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span className="font-mono text-slate-700 dark:text-slate-200 truncate">
                    {h.fileName}
                  </span>
                  <span className="text-[10px] text-slate-400 shrink-0">
                    ({h.trigger === 'auto' ? (isAr ? 'تلقائي' : 'Auto') : isAr ? 'يدوي' : 'Manuel'} · {h.pageCount}p)
                  </span>
                </div>
                <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 shrink-0">
                  {formatMAD(h.netBalance, lang)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
