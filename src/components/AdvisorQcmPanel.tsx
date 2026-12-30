import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Download,
  FileText,
  Copy,
  Check,
  RefreshCw,
  MessageSquareText,
  Volume2,
  VolumeX,
  Loader2,
  TrendingUp,
  AlertTriangle,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { Language } from '../i18n/translations';
import { formatMAD, formatDateLatin, formatDateTimeLatin } from '../utils/budgetUtils';
import {
  buildAdvisorQcmQuestions,
  buildQcmAnalysisFallback,
  QcmAnswerRecord,
  QcmDiagnosticReport,
} from '../services/qcmDiagnosticEngine';
import { playTapSound, playSelectSound, playSuccessSound } from '../services/audioService';
import type { AnalystAvatarState } from './FinancialAnalystAvatar';

interface AdvisorQcmPanelProps {
  budgetContext: any;
  lang: Language;
  isOnline: boolean;
  onAnalystFeedback: (state: AnalystAvatarState, caption: string) => void;
  onDiscussReportInOpenChat: (summaryPrompt: string) => void;
  onSpeakText: (text: string) => void;
  onReportGeneratedSpeak?: (summaryText: string) => void;
  isSpeaking: boolean;
}

export const AdvisorQcmPanel: React.FC<AdvisorQcmPanelProps> = ({
  budgetContext,
  lang,
  isOnline,
  onAnalystFeedback,
  onDiscussReportInOpenChat,
  onSpeakText,
  onReportGeneratedSpeak,
  isSpeaking,
}) => {
  const isAr = lang === 'ar';
  const questions = useMemo(() => buildAdvisorQcmQuestions(budgetContext), [budgetContext]);

  const [currentIdx, setCurrentIdx] = useState(0);
  const [answersMap, setAnswersMap] = useState<Record<string, QcmAnswerRecord>>({});
  const [showCustomInput, setShowCustomInput] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [report, setReport] = useState<QcmDiagnosticReport | null>(null);
  const [copiedReport, setCopiedReport] = useState(false);
  const copiedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current) window.clearTimeout(copiedTimerRef.current);
    };
  }, []);

  const currentQuestion = questions[currentIdx];
  const currentAnswer = currentQuestion ? answersMap[currentQuestion.id] : undefined;
  const answeredCount = Object.keys(answersMap).length;
  const progressPct = Math.round(((currentIdx + 1) / questions.length) * 100);

  const handleSelectOption = (optionId: 'A' | 'B' | 'C' | 'D') => {
    if (!currentQuestion) return;
    playSelectSound();
    const opt = currentQuestion.options.find((o) => o.id === optionId);
    setAnswersMap((prev) => ({
      ...prev,
      [currentQuestion.id]: {
        questionId: currentQuestion.id,
        optionId,
        customNote: prev[currentQuestion.id]?.customNote || '',
      },
    }));
    if (opt) {
      onAnalystFeedback('listening', isAr ? opt.analystNoteAr : opt.analystNoteFr);
    }
  };

  const handleCustomNoteChange = (val: string) => {
    if (!currentQuestion) return;
    setAnswersMap((prev) => ({
      ...prev,
      [currentQuestion.id]: {
        questionId: currentQuestion.id,
        optionId: prev[currentQuestion.id]?.optionId || 'B',
        customNote: val,
      },
    }));
  };

  const handleGenerateReport = async () => {
    const orderedAnswers: QcmAnswerRecord[] = questions.map((q) => {
      return (
        answersMap[q.id] || {
          questionId: q.id,
          optionId: 'B',
        }
      );
    });

    const qaSummary = questions.map((q) => {
      const rec = orderedAnswers.find((a) => a.questionId === q.id);
      const opt = q.options.find((o) => o.id === rec?.optionId);
      return {
        category: isAr ? q.categoryAr : q.categoryFr,
        question: isAr ? q.questionAr : q.questionFr,
        selectedOption: rec?.optionId,
        selectedAnswer: opt ? (isAr ? opt.labelAr : opt.labelFr) : '',
        customNote: rec?.customNote || '',
      };
    });

    setIsAnalyzing(true);
    onAnalystFeedback(
      'analyzing',
      isAr
        ? 'أحلل الآن إجاباتك الـ 8 وأسلوب تواصلك المالي لإعداد تقرير شامل قابل للتصدير...'
        : 'J’analyse vos 8 réponses et votre style de communication pour générer le rapport...'
    );

    let generated: QcmDiagnosticReport | null = null;
    if (isOnline) {
      const controller = new AbortController();
      const tid = window.setTimeout(() => controller.abort(), 14000);
      try {
        const res = await fetch('/api/gemini/qcm-analysis', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            budgetContext,
            answers: orderedAnswers,
            qaSummary,
            lang,
          }),
        });
        if (res.ok) {
          generated = await res.json();
        }
      } catch (err) {
        console.warn('QCM endpoint fallback to local engine:', err);
      } finally {
        window.clearTimeout(tid);
      }
    }

    if (!generated || !generated.profileTitle || !generated.communicationAnalysis) {
      generated = buildQcmAnalysisFallback(budgetContext, orderedAnswers, lang);
    }

    setReport(generated);
    setIsAnalyzing(false);
    playSuccessSound();
    onAnalystFeedback(
      generated.overallScore >= 70 ? 'celebrating' : 'alert',
      isAr
        ? `اكتمل التقرير! نمطك: "${generated.profileTitle}" (${generated.overallScore}/100) مع تحليل التواصل.`
        : `Rapport prêt ! Profil : "${generated.profileTitle}" (${generated.overallScore}/100).`
    );
    if (onReportGeneratedSpeak) {
      const spokenReport = isAr
        ? `اكتمل تقريرك المالي يا فهد. نمطك هو ${generated.profileTitle} بمجموع ${generated.overallScore} من مئة. ${generated.executiveSummary}. تحليل التواصل: ${generated.communicationAnalysis.styleTitle}. ${generated.communicationAnalysis.toneSummary}`
        : `Votre rapport est prêt. Profil : ${generated.profileTitle}, score ${generated.overallScore} sur 100. ${generated.executiveSummary}. Analyse de communication : ${generated.communicationAnalysis.styleTitle}. ${generated.communicationAnalysis.toneSummary}`;
      onReportGeneratedSpeak(spokenReport);
    }
  };

  const buildReportMarkdown = (rep: QcmDiagnosticReport): string => {
    const lines: string[] = [
      `# ${isAr ? 'التقرير التشخيصي وتحليل التواصل المالي — ميزانيتي' : 'Rapport Diagnostic & Analyse de Communication — Mon Budget'}`,
      `> ${isAr ? 'تاريخ الإصدار:' : 'Généré le :'} ${formatDateTimeLatin(rep.generatedAt, lang)}`,
      `> ${isAr ? 'النمط المالي:' : 'Profil financier :'} **${rep.profileTitle}** (${rep.overallScore}/100)`,
      '',
      `## ${isAr ? '1. الملخص التنفيذي' : '1. Synthèse exécutive'}`,
      rep.executiveSummary,
      '',
      `## ${isAr ? '2. مؤشرات الأداء المالي' : '2. Piliers financiers'}`,
      ...rep.pillars.map((p) => `- **${isAr ? p.labelAr : p.labelFr}**: ${p.score}/100 — ${p.note}`),
      '',
      `## ${isAr ? '3. نتيجة تحليل التواصل والسلوك المالي' : '3. Résultat d’analyse de communication'}`,
      `- **${isAr ? 'أسلوب التواصل:' : 'Style identifié :'}** ${rep.communicationAnalysis.styleTitle}`,
      `- **${isAr ? 'وضوح القرار المالي:' : 'Clarté de décision :'}** ${rep.communicationAnalysis.decisionClarity}%`,
      `- **${isAr ? 'الجاهزية للانضباط:' : 'Prédisposition à la discipline :'}** ${rep.communicationAnalysis.disciplineReadiness}%`,
      `- **${isAr ? 'تحليل الأسلوب:' : 'Analyse comportementale :'}** ${rep.communicationAnalysis.toneSummary}`,
      `- **${isAr ? 'التوجيه الأنسب:' : 'Approche de coaching recommandée :'}** ${rep.communicationAnalysis.coachingApproach}`,
      '',
      `### ${isAr ? 'عادات التواصل المقترحة:' : 'Habitudes de communication recommandées :'}`,
      ...rep.communicationAnalysis.communicationHabits.map((h) => `- ${h}`),
      '',
      `## ${isAr ? '4. نقاط القوة والمخاطر' : '4. Forces et points de vigilance'}`,
      ...rep.strengths.map((s) => `- ✓ ${s}`),
      ...rep.risks.map((r) => `- ! ${r}`),
      '',
      `## ${isAr ? '5. خطة العمل بالدرهم المغربي' : '5. Plan d’action chiffré (MAD)'}`,
      ...rep.actionPlan.map((a, i) => `${i + 1}. **${a.title}** (+${a.impactMAD} MAD) — ${a.detail}`),
    ];
    return lines.join('\n');
  };

  const escapeHtml = (str: string) =>
    String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const triggerDownloadBlob = (filename: string, content: string, mimeType: string) => {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleExportHtmlReport = () => {
    if (!report) return;
    playSuccessSound();
    const dir = isAr ? 'rtl' : 'ltr';
    const html = `<!DOCTYPE html>
<html lang="${isAr ? 'ar' : 'fr'}" dir="${dir}">
<head>
<meta charset="UTF-8" />
<title>${escapeHtml(report.profileTitle)} — ${isAr ? 'تقرير ميزانيتي' : 'Rapport Mon Budget'}</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; color: #0f172a; background: #ffffff; max-width: 820px; margin: 32px auto; padding: 0 20px; line-height: 1.6; }
  .header { background: #0B1F2E; color: #fff; padding: 24px; border-radius: 16px; margin-bottom: 24px; }
  .header h1 { margin: 0 0 6px; font-size: 22px; }
  .meta { font-size: 12px; color: #cbd5e1; }
  .score { display: inline-block; background: #10B981; color: #fff; font-weight: 800; padding: 4px 12px; border-radius: 8px; font-size: 14px; margin-top: 10px; }
  .section { border: 1px solid #e2e8f0; border-radius: 14px; padding: 18px; margin-bottom: 16px; }
  .section h2 { margin: 0 0 10px; font-size: 16px; color: #0F766E; }
  .grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px; }
  .card { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px; }
  ul { margin: 6px 0; padding-inline-start: 20px; }
  @media print { body { margin: 0; } .no-print { display: none; } }
</style>
</head>
<body>
  <div class="header">
    <h1>${escapeHtml(isAr ? 'التقرير التشخيصي المالي وتحليل التواصل' : 'Rapport Diagnostic Financier & Analyse de Communication')}</h1>
    <div class="meta">${escapeHtml(report.profileTitle)} · ${escapeHtml(report.profileBadge)} · ${escapeHtml(formatDateLatin(report.generatedAt, lang))}</div>
    <div class="score">${report.overallScore} / 100</div>
  </div>
  <div class="section">
    <h2>${escapeHtml(isAr ? 'الملخص التنفيذي' : 'Synthèse exécutive')}</h2>
    <p>${escapeHtml(report.executiveSummary)}</p>
  </div>
  <div class="section">
    <h2>${escapeHtml(isAr ? 'تحليل المحاور الأربعة' : 'Les 4 Piliers Financiers')}</h2>
    <div class="grid">
      ${report.pillars
        .map(
          (p) =>
            `<div class="card"><strong>${escapeHtml(isAr ? p.labelAr : p.labelFr)}</strong> — <b>${p.score}/100</b><br/><small>${escapeHtml(p.note)}</small></div>`
        )
        .join('')}
    </div>
  </div>
  <div class="section">
    <h2>${escapeHtml(isAr ? 'نتيجة تحليل التواصل والسلوك المالي' : 'Résultat d’analyse de communication')}</h2>
    <p><strong>${escapeHtml(report.communicationAnalysis.styleTitle)}</strong> (${isAr ? 'وضوح القرار' : 'Clarté'}: ${report.communicationAnalysis.decisionClarity}% · ${isAr ? 'الجاهزية' : 'Discipline'}: ${report.communicationAnalysis.disciplineReadiness}%)</p>
    <p>${escapeHtml(report.communicationAnalysis.toneSummary)}</p>
    <p><em>${escapeHtml(report.communicationAnalysis.coachingApproach)}</em></p>
    <ul>${report.communicationAnalysis.communicationHabits.map((h) => `<li>${escapeHtml(h)}</li>`).join('')}</ul>
  </div>
  <div class="section">
    <h2>${escapeHtml(isAr ? 'خطة العمل المقترحة بالدرهم' : 'Plan d’action chiffré')}</h2>
    <ul>${report.actionPlan.map((a) => `<li><strong>${escapeHtml(a.title)}</strong> (+${a.impactMAD} MAD) — ${escapeHtml(a.detail)}</li>`).join('')}</ul>
  </div>
</body>
</html>`;
    triggerDownloadBlob(`mizaniyati-rapport-qcm-${new Date().toISOString().slice(0, 10)}.html`, html, 'text/html;charset=utf-8');
  };

  const handleExportMarkdown = () => {
    if (!report) return;
    playSuccessSound();
    triggerDownloadBlob(
      `mizaniyati-rapport-qcm-${new Date().toISOString().slice(0, 10)}.md`,
      buildReportMarkdown(report),
      'text/markdown;charset=utf-8'
    );
  };

  const handleCopyReport = () => {
    if (!report) return;
    try {
      navigator.clipboard?.writeText(buildReportMarkdown(report));
    } catch {}
    setCopiedReport(true);
    playTapSound();
    if (copiedTimerRef.current) window.clearTimeout(copiedTimerRef.current);
    copiedTimerRef.current = window.setTimeout(() => setCopiedReport(false), 2200);
  };

  const handleResetQuiz = () => {
    playTapSound();
    setAnswersMap({});
    setCurrentIdx(0);
    setReport(null);
    setShowCustomInput(false);
    onAnalystFeedback(
      'idle',
      isAr
        ? 'تمت تهيئة استبيان جديد. اختر إجاباتك خطوة بخطوة لنحلل وضعك وأسلوب تواصلك.'
        : 'Nouveau questionnaire prêt. Répondez étape par étape.'
    );
  };

  // Loading View
  if (isAnalyzing) {
    return (
      <div className="p-8 text-center space-y-4 bg-slate-50 dark:bg-slate-900/60 rounded-2xl border border-slate-200 dark:border-slate-800">
        <Loader2 className="w-8 h-8 text-teal-600 dark:text-emerald-400 animate-spin mx-auto" />
        <div className="space-y-1">
          <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
            {isAr
              ? 'جاري تحليل الاستبيان وإعداد تقرير التواصل والميزانية...'
              : 'Analyse du questionnaire et génération du rapport...'}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isAr
              ? 'ربط إجاباتك بأرقام الأظرفة والحسابات المتاحة'
              : 'Croisement de vos réponses avec vos enveloppes réelles'}
          </p>
        </div>
      </div>
    );
  }

  // Final Report View
  if (report) {
    return (
      <div className="space-y-4">
        {/* Top Result Summary Header */}
        <div className="rounded-2xl p-5 bg-gradient-to-br from-[#0B1F2E] via-[#0D3138] to-[#0A2E2A] text-white border border-teal-500/25 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <span className="text-[11px] font-bold text-emerald-300">
                {isAr ? 'النتيجة النهائية للاستبيان' : 'Résultat final du questionnaire'} · {report.profileBadge}
              </span>
              <h3 className="text-lg sm:text-xl font-black text-white">{report.profileTitle}</h3>
            </div>
            <div className="px-4 py-2 rounded-2xl bg-white/10 border border-white/15 text-center shrink-0">
              <span className="text-2xl font-black font-mono tabular-nums text-emerald-300 block leading-none">
                {report.overallScore}
              </span>
              <span className="text-[10px] text-slate-300 font-mono">/ 100</span>
            </div>
          </div>

          <p className="text-xs sm:text-[13px] text-slate-200 leading-relaxed">{report.executiveSummary}</p>

          {/* Export Actions Row */}
          <div className="pt-2 border-t border-white/15 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportHtmlReport}
              className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{isAr ? 'تصدير تقرير للطباعة / PDF' : 'Exporter Rapport (HTML/PDF)'}</span>
            </button>

            <button
              type="button"
              onClick={handleExportMarkdown}
              className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>{isAr ? 'ملف نصي (.md)' : 'Exporter (.md)'}</span>
            </button>

            <button
              type="button"
              onClick={handleCopyReport}
              className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              {copiedReport ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedReport ? (isAr ? 'تم النسخ' : 'Copié') : isAr ? 'نسخ التقرير' : 'Copier'}</span>
            </button>

            <button
              type="button"
              onClick={() =>
                onSpeakText(
                  `${report.profileTitle}. ${report.executiveSummary} ${report.communicationAnalysis.styleTitle}. ${report.communicationAnalysis.toneSummary}`
                )
              }
              className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              {isSpeaking ? <VolumeX className="w-3.5 h-3.5 text-rose-300" /> : <Volume2 className="w-3.5 h-3.5 text-emerald-300" />}
              <span>{isSpeaking ? (isAr ? 'إيقاف' : 'Stop') : isAr ? 'استماع' : 'Écouter'}</span>
            </button>
          </div>
        </div>

        {/* 4 Financial Pillars */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {report.pillars.map((p) => (
            <div
              key={p.id}
              className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2"
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-900 dark:text-white">
                  {isAr ? p.labelAr : p.labelFr}
                </span>
                <span className="font-mono font-black tabular-nums text-teal-700 dark:text-emerald-400">
                  {p.score}/100
                </span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                <div
                  className={`h-full rounded-full ${
                    p.score >= 75 ? 'bg-emerald-600' : p.score >= 55 ? 'bg-amber-500' : 'bg-rose-600'
                  }`}
                  style={{ width: `${Math.max(5, Math.min(100, p.score))}%` }}
                />
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">{p.note}</p>
            </div>
          ))}
        </div>

        {/* Dedicated Communication Analysis Result Card */}
        <div className="rounded-2xl p-4 sm:p-5 bg-white dark:bg-slate-800/80 border border-teal-200 dark:border-teal-800/60 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100 dark:border-slate-700">
            <div className="flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-teal-700 dark:text-emerald-400 shrink-0" />
              <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
                {isAr ? 'نتيجة تحليل التواصل والسلوك المالي' : 'Résultat d’analyse de communication'}
              </h4>
            </div>
            <span className="text-xs font-bold text-teal-700 dark:text-emerald-300">
              {report.communicationAnalysis.styleTitle}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-700">
              <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                {isAr ? 'وضوح القرار والتواصل' : 'Clarté de communication'}
              </span>
              <strong className="text-base font-black font-mono tabular-nums text-slate-900 dark:text-white">
                {report.communicationAnalysis.decisionClarity}%
              </strong>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-700">
              <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                {isAr ? 'الجاهزية للانضباط المالي' : 'Prédisposition discipline'}
              </span>
              <strong className="text-base font-black font-mono tabular-nums text-teal-700 dark:text-emerald-400">
                {report.communicationAnalysis.disciplineReadiness}%
              </strong>
            </div>
          </div>

          <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
            {report.communicationAnalysis.toneSummary}
          </p>
          <p className="text-xs text-teal-800 dark:text-emerald-300 bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800/60 rounded-xl p-3 leading-relaxed">
            <strong>{isAr ? 'الأسلوب الأنسب للتواصل معك: ' : 'Approche idéale : '}</strong>
            {report.communicationAnalysis.coachingApproach}
          </p>

          <div className="space-y-1.5">
            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block">
              {isAr ? 'عادات تواصل عملية للحوار المالي:' : 'Habitudes pratiques de dialogue budgétaire :'}
            </span>
            <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-200">
              {report.communicationAnalysis.communicationHabits.map((hab, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <span>{hab}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Strengths, Risks & Action Plan */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="p-4 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50 space-y-2">
            <h4 className="font-extrabold text-emerald-900 dark:text-emerald-300 flex items-center gap-1.5">
              <TrendingUp className="w-4 h-4" />
              <span>{isAr ? 'نقاط القوة' : 'Points forts'}</span>
            </h4>
            <ul className="space-y-1.5 text-slate-700 dark:text-slate-200">
              {report.strengths.map((s, i) => (
                <li key={i}>• {s}</li>
              ))}
            </ul>
          </div>

          <div className="p-4 rounded-2xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 space-y-2">
            <h4 className="font-extrabold text-amber-900 dark:text-amber-300 flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4" />
              <span>{isAr ? 'نقاط اليقظة والمخاطر' : 'Points de vigilance'}</span>
            </h4>
            <ul className="space-y-1.5 text-slate-700 dark:text-slate-200">
              {report.risks.map((r, i) => (
                <li key={i}>• {r}</li>
              ))}
            </ul>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2.5">
          <h4 className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-teal-600 dark:text-emerald-400" />
            <span>{isAr ? 'خطة العمل التنفيذية المقترحة' : 'Plan d’action recommandé'}</span>
          </h4>
          <div className="space-y-2">
            {report.actionPlan.map((act, i) => (
              <div
                key={i}
                className="p-3 rounded-xl bg-white dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-700 flex items-start justify-between gap-2 text-xs"
              >
                <div className="space-y-0.5">
                  <p className="font-bold text-slate-900 dark:text-white">
                    {i + 1}. {act.title}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">{act.detail}</p>
                </div>
                {act.impactMAD > 0 && (
                  <span className="font-mono tabular-nums font-bold text-[11px] text-emerald-700 dark:text-emerald-400 shrink-0">
                    +{formatMAD(act.impactMAD, lang)}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Footer Actions: Discuss in Open Chat or Retake */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={handleResetQuiz}
            className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{isAr ? 'إعادة الاستبيان' : 'Refaire le questionnaire'}</span>
          </button>

          <button
            type="button"
            onClick={() =>
              onDiscussReportInOpenChat(
                isAr
                  ? `بناءً على نتيجة استبيان QCM (${report.profileTitle} - ${report.overallScore}/100) وأسلوب تواصلي (${report.communicationAnalysis.styleTitle})، ما هي الخطوة الأولى الأهم لتطبيقها اليوم في أظرفتي؟`
                  : `Suite à mon questionnaire QCM (${report.profileTitle} - ${report.overallScore}/100), quelle est la première action à appliquer aujourd’hui ?`
              )
            }
            className="px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-600 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <MessageSquareText className="w-3.5 h-3.5" />
            <span>{isAr ? 'مناقشة النتيجة بالأسئلة المفتوحة' : 'Approfondir en questions ouvertes'}</span>
          </button>
        </div>
      </div>
    );
  }

  // Questionnaire Stepper View
  return (
    <div className="space-y-4">
      {/* Progress & Step Header */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="font-bold text-teal-700 dark:text-emerald-400 flex items-center gap-1.5">
            <ClipboardList className="w-4 h-4" />
            <span>
              {isAr ? currentQuestion.categoryAr : currentQuestion.categoryFr}
            </span>
          </span>
          <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400 font-bold">
            {currentIdx + 1} / {questions.length} · {answeredCount}{' '}
            {isAr ? 'مجاب' : 'répondu'}
          </span>
        </div>

        <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
          <div
            className="h-full rounded-full bg-teal-600 dark:bg-emerald-500 transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Question Card */}
      <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-4">
        <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white leading-relaxed">
          {isAr ? currentQuestion.questionAr : currentQuestion.questionFr}
        </h3>

        {/* QCM Suggested Choices (A / B / C / D) */}
        <div className="space-y-2.5">
          {currentQuestion.options.map((opt) => {
            const isSelected = currentAnswer?.optionId === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleSelectOption(opt.id)}
                className={`w-full text-start p-3.5 rounded-xl border transition-all flex items-start gap-3 cursor-pointer ${
                  isSelected
                    ? 'bg-teal-50 dark:bg-teal-950/60 border-teal-600 dark:border-emerald-500 text-slate-900 dark:text-white shadow-xs'
                    : 'bg-white dark:bg-slate-900/70 border-slate-200 dark:border-slate-700 hover:border-teal-400 dark:hover:border-teal-600 text-slate-800 dark:text-slate-200'
                }`}
              >
                <span
                  className={`w-7 h-7 rounded-lg font-mono font-black text-xs flex items-center justify-center shrink-0 ${
                    isSelected
                      ? 'bg-teal-700 dark:bg-emerald-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {opt.id}
                </span>
                <span className="text-xs sm:text-[13px] font-semibold leading-snug pt-0.5 flex-1">
                  {isAr ? opt.labelAr : opt.labelFr}
                </span>
                {isSelected && (
                  <CheckCircle2 className="w-4 h-4 text-teal-700 dark:text-emerald-400 shrink-0 mt-1" />
                )}
              </button>
            );
          })}
        </div>

        {/* Optional Open Note inside QCM step */}
        <div className="pt-1">
          {!showCustomInput && !currentAnswer?.customNote ? (
            <button
              type="button"
              onClick={() => setShowCustomInput(true)}
              className="text-[11px] font-bold text-teal-700 dark:text-emerald-400 hover:underline cursor-pointer"
            >
              {isAr ? '+ إضافة توضيح خاص لهذه الإجابة (اختياري)' : '+ Ajouter une précision libre (optionnel)'}
            </button>
          ) : (
            <input
              type="text"
              value={currentAnswer?.customNote || ''}
              onChange={(e) => handleCustomNoteChange(e.target.value)}
              placeholder={isAr ? 'اكتب توضيحك الإضافي هنا...' : 'Votre précision complémentaire...'}
              className="w-full px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-teal-600"
            />
          )}
        </div>
      </div>

      {/* Quick Jump Dots + Next/Prev/Finish Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <button
          type="button"
          onClick={() => {
            playTapSound();
            setCurrentIdx((idx) => Math.max(0, idx - 1));
            setShowCustomInput(false);
          }}
          disabled={currentIdx === 0}
          className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 disabled:opacity-40 text-xs font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed"
        >
          <ChevronRight className="w-4 h-4 ltr:rotate-180" />
          <span>{isAr ? 'السابق' : 'Précédent'}</span>
        </button>

        <div className="flex items-center gap-1.5">
          {questions.map((q, i) => {
            const done = Boolean(answersMap[q.id]);
            const active = i === currentIdx;
            return (
              <button
                key={q.id}
                type="button"
                aria-label={`${i + 1}`}
                onClick={() => {
                  setCurrentIdx(i);
                  setShowCustomInput(false);
                }}
                className={`h-2.5 rounded-full transition-all cursor-pointer ${
                  active
                    ? 'w-6 bg-teal-700 dark:bg-emerald-400'
                    : done
                    ? 'w-2.5 bg-emerald-500/70'
                    : 'w-2.5 bg-slate-300 dark:bg-slate-700'
                }`}
              />
            );
          })}
        </div>

        {currentIdx < questions.length - 1 ? (
          <button
            type="button"
            onClick={() => {
              playTapSound();
              setCurrentIdx((idx) => Math.min(questions.length - 1, idx + 1));
              setShowCustomInput(false);
            }}
            className="px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-600 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <span>{isAr ? 'التالي' : 'Suivant'}</span>
            <ChevronLeft className="w-4 h-4 ltr:rotate-180" />
          </button>
        ) : (
          <button
            type="button"
            onClick={handleGenerateReport}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shadow-sm"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{isAr ? 'إصدار التقرير وتحليل التواصل' : 'Générer le rapport & analyse'}</span>
          </button>
        )}
      </div>
    </div>
  );
};
