import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Sparkles,
  Bot,
  Send,
  Loader2,
  TrendingUp,
  ShieldCheck,
  ShieldAlert,
  Lightbulb,
  Copy,
  Check,
  RefreshCw,
  Scale,
  Flame,
  Volume2,
  VolumeX,
  Target,
  ArrowRight,
  AlertTriangle,
  ExternalLink,
  ShoppingCart,
  CreditCard,
  Share2,
  Gauge,
  ClipboardList,
  MessageSquareText,
  Mic,
  MicOff,
} from 'lucide-react';
import { MonthBudget, FinancialGoal } from '../types/budget';
import {
  formatMAD,
  getSoldeBreakdown,
  formatTimeLatin,
  getBudgetTotalResources,
  getBudgetExtraIncome,
  getBudgetRemainingBalance,
} from '../utils/budgetUtils';
import { Language } from '../i18n/translations';
import {
  generateExpertFinancialResponse,
  buildGeminiExternalPrompt,
} from '../services/financialAdvisorEngine';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { FinancialAnalystAvatar, AnalystAvatarState } from './FinancialAnalystAvatar';
import { AdvisorQcmPanel } from './AdvisorQcmPanel';
import { speakText, stopSpeaking, playTapSound, playGuidanceCueSound } from '../services/audioService';
import { useAiVoiceRecorder } from '../hooks/useAiVoiceRecorder';
import { transcribeAudioWithAi } from '../services/voiceAiService';

export type AdvisorMode =
  | 'balanced'
  | 'frugal'
  | 'deficit_rescue'
  | 'stress_test'
  | 'simulator'
  | 'goals'
  | 'market_expert'
  | 'debt_snowball'
  | 'investment_growth';

interface ActionItem {
  title: string;
  desc: string;
  savingsMAD?: number;
  priority?: 'high' | 'medium' | 'low';
}

interface SimulatorVerdict {
  canAffordNow: boolean;
  verdictText: string;
  suggestedEnvelope?: string;
  riskLevel?: string;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  score?: number;
  scoreLabel?: string;
  scoreStatus?: 'excellent' | 'good' | 'warning' | 'danger';
  actionItems?: ActionItem[];
  simulatorVerdict?: SimulatorVerdict;
  followUps?: string[];
  timestamp: string;
}

interface GeminiAdvisorModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentBudget: MonthBudget;
  goals: FinancialGoal[];
  lang: Language;
}

export const GeminiAdvisorModal: React.FC<GeminiAdvisorModalProps> = ({
  isOpen,
  onClose,
  currentBudget,
  goals,
  lang,
}) => {
  const { isOnline } = useOnlineStatus();
  const [consultationTab, setConsultationTab] = useState<'open' | 'qcm'>('open');
  const [mode, setMode] = useState<AdvisorMode>('balanced');
  const [prompt, setPrompt] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [autoSpeakEnabled, setAutoSpeakEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('mizaniyati_advisor_autospeak_v1');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [spokenChunk, setSpokenChunk] = useState<string | undefined>(undefined);
  const [speechPulse, setSpeechPulse] = useState<number>(0);
  const [voiceHint, setVoiceHint] = useState<string | null>(null);
  const [lastSpokenText, setLastSpokenText] = useState<string>('');
  const [analystCaption, setAnalystCaption] = useState<string | undefined>(undefined);
  const [analystOverrideState, setAnalystOverrideState] = useState<AnalystAvatarState | null>(null);
  const analystTimerRef = useRef<number | null>(null);

  // Gemini External Chat Transfer Modal
  const [isGeminiTransferOpen, setIsGeminiTransferOpen] = useState(false);
  const [geminiTransferPrompt, setGeminiTransferPrompt] = useState('');
  const [geminiCopiedToast, setGeminiCopiedToast] = useState(false);
  const copiedTimerRef = useRef<number | null>(null);
  const geminiCopiedTimerRef = useRef<number | null>(null);

  // Simulator & Stress Test Inputs
  const [simItemName, setSimItemName] = useState('');
  const [simItemPrice, setSimItemPrice] = useState('');
  const [simInstallments, setSimInstallments] = useState<number>(1);

  const chatEndRef = useRef<HTMLDivElement>(null);

  // Financial baseline calculations
  const totalSpent = currentBudget.expenses.reduce((sum, e) => sum + e.amount, 0);
  const extraIncome = getBudgetExtraIncome(currentBudget);
  const totalResources = getBudgetTotalResources(currentBudget);
  const solde = getBudgetRemainingBalance(currentBudget);
  const spentRatio = Math.round((totalSpent / (totalResources || 1)) * 100);
  const soldeBreakdown = getSoldeBreakdown(currentBudget, solde);

  const handleVoiceQuestionRef = useRef<(transcript: string) => void>(() => {});

  const {
    isRecording: isAdvisorRecording,
    isProcessing: isAdvisorTranscribing,
    elapsedSeconds: advisorElapsedSeconds,
    voiceError: advisorVoiceError,
    setVoiceError: setAdvisorVoiceError,
    toggleRecording: toggleAdvisorRecording,
    cancelRecording: cancelAdvisorRecording,
  } = useAiVoiceRecorder({
    lang,
    autoStopOnSilence: true,
    silenceDurationMs: 1350,
    onLiveTranscript: (liveText) => {
      if (liveText.trim()) setPrompt(liveText);
    },
    onRecordedAudio: async ({ audioBase64, mimeType }) => {
      const { transcript } = await transcribeAudioWithAi(
        audioBase64,
        mimeType,
        lang,
        'سؤال مالي للمستشار الشخصي حول الميزانية والأظرفة'
      );
      if (transcript.trim()) {
        setPrompt(transcript);
        handleVoiceQuestionRef.current(transcript);
      }
    },
    onFallbackTranscript: async (transcript) => {
      if (transcript.trim()) {
        setPrompt(transcript);
        handleVoiceQuestionRef.current(transcript);
      }
    },
  });

  const cancelAdvisorRecordingRef = useRef(cancelAdvisorRecording);
  useEffect(() => {
    cancelAdvisorRecordingRef.current = cancelAdvisorRecording;
  }, [cancelAdvisorRecording]);

  const analystState: AnalystAvatarState = isLoading
    ? 'analyzing'
    : isSpeaking
    ? 'speaking'
    : isAdvisorRecording || isAdvisorTranscribing
    ? 'listening'
    : analystOverrideState
    ? analystOverrideState
    : prompt.trim().length > 0 || simItemName.trim().length > 0
    ? 'listening'
    : solde < 0
    ? 'alert'
    : 'idle';

  const triggerTemporaryAnalystReaction = (state: AnalystAvatarState, caption: string, durationMs = 4500) => {
    if (analystTimerRef.current) window.clearTimeout(analystTimerRef.current);
    setAnalystOverrideState(state);
    setAnalystCaption(caption);
    analystTimerRef.current = window.setTimeout(() => {
      setAnalystOverrideState(null);
    }, durationMs);
  };

  // Scroll to bottom of chat
  useEffect(() => {
    if (messages.length > 0 && consultationTab === 'open') {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isLoading, consultationTab]);

  // Stop speaking and cleanup timers when modal closes or unmounts
  useEffect(() => {
    if (!isOpen) {
      stopSpeaking();
      cancelAdvisorRecordingRef.current();
      setIsSpeaking(false);
      setSpokenChunk(undefined);
      setVoiceHint(null);
      setAnalystOverrideState(null);
      setAdvisorVoiceError('');
    }
    return () => {
      stopSpeaking();
      cancelAdvisorRecordingRef.current();
      if (analystTimerRef.current) window.clearTimeout(analystTimerRef.current);
      if (copiedTimerRef.current) window.clearTimeout(copiedTimerRef.current);
      if (geminiCopiedTimerRef.current) window.clearTimeout(geminiCopiedTimerRef.current);
    };
  }, [isOpen, setAdvisorVoiceError]);

  const advisorOpenCuePlayedRef = useRef(false);
  useEffect(() => {
    if (!isOpen) {
      advisorOpenCuePlayedRef.current = false;
      return;
    }
    if (advisorOpenCuePlayedRef.current) return;
    advisorOpenCuePlayedRef.current = true;
    playGuidanceCueSound(
      solde <= 0 || spentRatio >= 90 ? 'urgent' : spentRatio >= 75 ? 'warning' : 'advice'
    );
  }, [isOpen, solde, spentRatio]);

  // Build full financial context
  const buildBudgetContext = () => {
    return {
      user: 'الأخ فهد (Fahd)',
      salary: totalResources,
      baseSalary: currentBudget.salary,
      extraTransfersTotal: extraIncome,
      totalSpent,
      solde,
      spentRatio: `${spentRatio}%`,
      paydayStartDay: currentBudget.paydayStartDay || 1,
      soldeBreakdown,
      items: currentBudget.items.map((it) => {
        const itemExpenses = currentBudget.expenses.filter((e) => e.itemId === it.id);
        const itemSpent = itemExpenses.reduce((s, e) => s + e.amount, 0);
        return {
          id: it.id,
          name: it.name,
          category: it.category,
          expenseType: it.expenseType,
          allocated: it.allocatedAmount,
          spent: itemSpent,
          remaining: it.allocatedAmount - itemSpent,
          isOverspent: itemSpent > it.allocatedAmount,
          isWeeklyFood: it.isWeeklyFood,
          dueDay: it.dueDay,
          isPaid: it.isPaid,
        };
      }),
      savingsGoals: goals.map((g) => ({
        id: g.id,
        title: g.title,
        target: g.targetAmount,
        current: g.currentAmount,
        progress: `${Math.round((g.currentAmount / (g.targetAmount || 1)) * 100)}%`,
      })),
      recentExpenses: currentBudget.expenses.slice(0, 5).map((e) => ({
        date: e.date,
        amount: e.amount,
        desc: e.description,
      })),
    };
  };

  const handleOpenGeminiTransfer = (customQuestion?: string) => {
    const q = customQuestion || prompt || (lang === 'ar' ? 'تشخيص مالي دقيق لأظرفتي بالدرهم المغربي' : 'Analyse budgétaire détaillée');
    const fullText = buildGeminiExternalPrompt(buildBudgetContext(), q, lang);
    setGeminiTransferPrompt(fullText);
    setIsGeminiTransferOpen(true);
    try {
      navigator.clipboard?.writeText(fullText);
      setGeminiCopiedToast(true);
      if (geminiCopiedTimerRef.current) window.clearTimeout(geminiCopiedTimerRef.current);
      geminiCopiedTimerRef.current = window.setTimeout(() => setGeminiCopiedToast(false), 3000);
    } catch {}
  };

  const handleSendMessage = async (customPrompt?: string, overrideMode?: AdvisorMode) => {
    const activeMode = overrideMode || mode;
    const query = customPrompt || prompt;
    if (!query.trim() && activeMode !== 'simulator' && activeMode !== 'stress_test' && activeMode !== 'deficit_rescue') return;

    let finalPrompt = query;
    let simulationData = undefined;

    if (activeMode === 'simulator' || activeMode === 'stress_test') {
      if (!simItemName.trim() && !customPrompt) {
        finalPrompt = 'قم بإجراء اختبار تحمل مالي ومحاكاة قرار شراء جديد لأخي فهد.';
      } else if (!customPrompt) {
        finalPrompt = `أريد دراسة واختبار تحمل مالي لقرار: "${simItemName}" بمبلغ: ${simItemPrice || '0'} درهم مغربي (مقسم على ${simInstallments} دفعات). هل وضعي المالي ورصيدي يتحمل ذلك بأمان؟ وما هي السيناريوهات المقترحة؟`;
        simulationData = {
          itemName: simItemName,
          priceMAD: parseFloat(simItemPrice.trim().replace(/,/g, '.')) || 0,
          installments: simInstallments,
        };
      }
    } else if (activeMode === 'deficit_rescue') {
      if (!customPrompt) {
        finalPrompt = 'قم بفحص أظرفتي فوراً، وحدد الأظرفة المستنفذة وأعد هيكلة الميزانية لإطفاء أي عجز دون المساس بمصاريف الكراء أو الديون.';
      }
    }

    const userMsgId = `user-${Date.now()}`;
    const userMsg: ChatMessage = {
      id: userMsgId,
      role: 'user',
      text: finalPrompt,
      timestamp: formatTimeLatin(new Date()),
    };

    setMessages((prev) => [...prev, userMsg]);
    setPrompt('');
    setIsLoading(true);
    setError(null);

    // Stop existing speech
    stopSpeaking();
    setIsSpeaking(false);
    setSpokenChunk(undefined);
    setVoiceHint(null);

    try {
      // Build history for context
      const historyPayload = messages.map((m) => ({
        role: m.role,
        text: m.text,
      }));

      let data: any = null;
      if (isOnline) {
        const controller = new AbortController();
        const timeoutId = window.setTimeout(() => controller.abort(), 15000);
        try {
          const res = await fetch('/api/gemini/advisor', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: controller.signal,
            body: JSON.stringify({
              prompt: finalPrompt,
              mode: activeMode,
              simulationData,
              history: historyPayload,
              budgetContext: buildBudgetContext(),
              lang,
            }),
          });

          if (res.ok) {
            data = await res.json();
          }
        } catch (fetchErr) {
          console.warn('Fast Gemini advisor failover to internal engine:', fetchErr);
        } finally {
          window.clearTimeout(timeoutId);
        }
      }

      // Guaranteed non-repetitive response addressing exact question
      if (!data || !data.text) {
        data = generateExpertFinancialResponse(
          buildBudgetContext(),
          activeMode,
          finalPrompt,
          simulationData,
          lang
        );
      }

      const botMsgId = `bot-${Date.now()}`;
      const botMsg: ChatMessage = {
        id: botMsgId,
        role: 'model',
        text: data.text,
        score: typeof data.score === 'number' ? data.score : undefined,
        scoreLabel: data.scoreLabel,
        scoreStatus: data.scoreStatus || 'good',
        actionItems: Array.isArray(data.actionItems) ? data.actionItems : undefined,
        simulatorVerdict: data.simulatorVerdict,
        followUps: Array.isArray(data.followUps || data.followUpQuestions)
          ? data.followUps || data.followUpQuestions
          : undefined,
        timestamp: formatTimeLatin(new Date()),
      };

      setMessages((prev) => [...prev, botMsg]);
      playGuidanceCueSound(
        data.scoreStatus === 'danger'
          ? 'urgent'
          : data.scoreStatus === 'warning'
          ? 'warning'
          : data.scoreStatus === 'excellent' || data.scoreStatus === 'good'
          ? 'positive'
          : 'advice'
      );
      const firstSentence = String(data.text || '')
        .replace(/[*#_~`>]/g, '')
        .split(/[\n.!؟]/)[0]
        ?.trim();
      triggerTemporaryAnalystReaction(
        data.scoreStatus === 'danger' || data.scoreStatus === 'warning' ? 'alert' : 'speaking',
        firstSentence
          ? firstSentence.slice(0, 130)
          : lang === 'ar'
          ? 'إليك تشخيصي المالي المفصل بناءً على أظرفتك الحالية.'
          : 'Voici mon analyse détaillée basée sur vos enveloppes.'
      );
      if (autoSpeakEnabled && botMsg.text) {
        speakAdvisorText(botMsg.text);
      }
    } catch (err: any) {
      console.error(err);
      // Fallback guarantees response for Brother Fahd
      const fallbackData = generateExpertFinancialResponse(
        buildBudgetContext(),
        activeMode,
        finalPrompt,
        simulationData,
        lang
      );
      const botMsgId = `bot-${Date.now()}`;
      setMessages((prev) => [
        ...prev,
        {
          id: botMsgId,
          role: 'model',
          text: fallbackData.text,
          score: fallbackData.score,
          scoreLabel: fallbackData.scoreLabel,
          scoreStatus: fallbackData.scoreStatus,
          actionItems: fallbackData.actionItems,
          followUps: fallbackData.followUpQuestions,
          timestamp: formatTimeLatin(new Date()),
        },
      ]);
      playGuidanceCueSound(
        fallbackData.scoreStatus === 'danger'
          ? 'urgent'
          : fallbackData.scoreStatus === 'warning'
          ? 'warning'
          : fallbackData.scoreStatus === 'excellent' || fallbackData.scoreStatus === 'good'
          ? 'positive'
          : 'advice'
      );
      if (autoSpeakEnabled && fallbackData.text) {
        speakAdvisorText(fallbackData.text);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleCopyMessage = (id: string, text: string) => {
    try {
      navigator.clipboard?.writeText(text);
    } catch {}
    setCopiedId(id);
    if (copiedTimerRef.current) window.clearTimeout(copiedTimerRef.current);
    copiedTimerRef.current = window.setTimeout(() => setCopiedId(null), 2000);
  };

  const speakAdvisorText = (text: string) => {
    const clean = String(text || '').trim();
    if (!clean) return;
    setLastSpokenText(clean);
    setVoiceHint(null);
    setSpokenChunk(undefined);
    setIsSpeaking(true);
    speakText(
      clean,
      lang,
      () => {
        setIsSpeaking(false);
        setSpokenChunk(undefined);
      },
      true,
      {
        onChunkStart: (chunk) => {
          setSpokenChunk(chunk);
          setAnalystCaption(chunk);
          setSpeechPulse((p) => p + 1);
        },
        onWordBoundary: () => {
          setSpeechPulse((p) => p + 1);
        },
        onUnsupportedOrBlocked: () => {
          setVoiceHint(
            lang === 'ar'
              ? 'العرض البصري للكلام نشط — اضغط "تحدث بالصوت" إذا كان صوت المتصفح مكتوماً.'
              : 'Synchronisation visuelle active — cliquez sur Parler si le son est coupé.'
          );
        },
      }
    );
  };

  const handleTextToSpeech = (text: string) => {
    if (isSpeaking) {
      stopSpeaking();
      setIsSpeaking(false);
      setSpokenChunk(undefined);
      return;
    }
    speakAdvisorText(text);
  };

  const handleToggleAvatarSpeak = () => {
    if (isSpeaking) {
      stopSpeaking();
      setIsSpeaking(false);
      setSpokenChunk(undefined);
      return;
    }
    const latestModelMsg = [...messages].reverse().find((m) => m.role === 'model');
    const fallbackSummary =
      lang === 'ar'
        ? `مجموع مداخيلك المتاحة ${formatMAD(totalResources, lang)}، وقد صرفت حتى الآن ${spentRatio} في المئة، والرصيد المتبقي هو ${formatMAD(solde, lang)}. اسألني في أي موضوع مالي أو ابدأ استبيان التشخيص.`
        : `Vos ressources totales sont de ${formatMAD(totalResources, lang)}, taux de dépense ${spentRatio} pour cent, solde restant ${formatMAD(solde, lang)}.`;
    speakAdvisorText(lastSpokenText || latestModelMsg?.text || fallbackSummary);
  };

  const handleToggleAutoSpeak = () => {
    const next = !autoSpeakEnabled;
    setAutoSpeakEnabled(next);
    try {
      localStorage.setItem('mizaniyati_advisor_autospeak_v1', String(next));
    } catch {}
    if (!next) {
      stopSpeaking();
      setIsSpeaking(false);
      setSpokenChunk(undefined);
    }
  };

  const handleClearChat = () => {
    stopSpeaking();
    setIsSpeaking(false);
    setSpokenChunk(undefined);
    setVoiceHint(null);
    setLastSpokenText('');
    setMessages([]);
    setError(null);
    setAnalystCaption(undefined);
    setAnalystOverrideState(null);
  };

  // Quick prompt packages according to mode (including 3 new requested options)
  const getQuickPrompts = () => {
    if (lang === 'ar') {
      switch (mode) {
        case 'market_expert':
          return [
            { label: '🛒 خطة تقضية الأسبوع (سويقة + هري)', text: 'أريد تقسيماً دقيقاً لميزانية تقضية الأسبوع بين السويقة والهري والجزار لتوفير 20% بالدرهم.' },
            { label: '🥦 أفضل طريقة لاقتناء الخضر والفواكه', text: 'كيف أنظم مشتريات السويقة باللائحة لتفادي تلف الخضار والهدر المالي؟' },
            { label: '🥩 ترشيد ميزانية اللحوم والأسماك', text: 'كيف أوازن بين اللحوم البيضاء والحمراء والأسماك للحفاظ على سقف التغذية؟' },
          ];
        case 'debt_snowball':
          return [
            { label: '💳 خطة كرة الثلج لإنهاء الديون', text: 'كيف أطبق خطة كرة الثلج لإنهاء ديوني وفواتيري المتأخرة بأسرع وقت دون ضغط؟' },
            { label: '⚡ توجيه فائض الرصيد لأصل الدين', text: 'ما هو المبلغ الذي يمكنني ضخه هذا الشهر لتقليص أصل الديون المستعجلة؟' },
            { label: '🛑 خطة تجميد الاستدانة والتقسيط', text: 'كيف أعيش بما في جيبي وأوقف أي سلفات أو تقسيط استهلاكي إضافي للأبد؟' },
          ];
        case 'investment_growth':
          return [
            { label: '📈 أفضل خيارات استثمار الفائض بالمغرب', text: 'كيف أستثمر شياطة الاحتياط وفائض الأظرفة بأمان في حسابات التوفير والودائع بالمغرب؟' },
            { label: '🛡️ حساب حجم صندوق الطوارئ أولاً', text: 'كم المبلغ المحدد الذي يجب أن أجمعه كصمام أمان قبل البدء بأي استثمار؟' },
            { label: '💰 بناء دخل إضافي من الادخار المنتظم', text: 'ما هي الخطة الزمنية لتحويل مدخراتي إلى مصدر دخل سنوي إضافي للأخ فهد؟' },
          ];
        case 'frugal':
          return [
            { label: '🛡️ كشف مواضع التسرب والهدر المالي', text: 'أريد تحديد أي ظرف يسجل مصاريف غير مبررة وكيف أوقف الهدر فوراً.' },
            { label: '⚡ خطة توفير 1,200 درهم في 10 أيام', text: 'اقترح لي خطة تقشفية ذكية لاستخراج 1200 درهم توفير فوري دون الإضرار بالصحة أو المعيشة الأساسية.' },
            { label: '🛒 تقليص ميزانية التغذية والسويقة بنسبة 25%', text: 'كيف أرشد قائمة مشتريات الأسبوع القادم في السوق والهري لتوفير 25% من مصاريف التغذية؟' },
          ];
        case 'simulator':
          return [
            { label: '📱 شراء هاتف ذكي (2,800 د.م)', text: 'هل وضعي المالي الحالي يسمح بشراء هاتف ذكي جديد بـ 2800 درهم نقداً؟' },
            { label: '🚗 مصاريف إصلاح سيارة أو طارئ (1,500 د.م)', text: 'طرق تغطية مصاريف طارئة بقيمة 1500 درهم مع الحفاظ على توازن الشهر.' },
            { label: '🏖️ خطة عطلة صيفية أو سفر عائلي (4,000 د.م)', text: 'كيف أخطط لمصاريف سفر عائلي بقيمة 4000 درهم دون الاقتراض؟' },
          ];
        case 'goals':
          return [
            { label: '🚀 خطة تسريع صندوق الطوارئ للأخ فهد', text: 'كيف أصل إلى مبلغ 3 أشهر من المصاريف الأساسية في صندوق الطوارئ بأسرع وقت؟' },
            { label: '🏠 استراتيجية تمويل مشروع أو عقار', text: 'كيف أخصص قسطاً شهرياً مستداماً لهدفي العقاري/الاستثماري مع الأظرفة؟' },
            { label: '💰 تحويل شياطة الاحتياط للاستثمار', text: 'ما هي الطريقة الفضلى لاستثمار فائض الأظرفة المتبقي نهاية كل شهر؟' },
          ];
        case 'balanced':
        default:
          return [
            { label: '📊 تشخيص شامل للسلامة المالية الحالية', text: 'قدم لي تشخيصاً استراتيجياً شاملاً للأظرفة، ونسبة الأمان المالي، وتوقعات الرصيد.' },
            { label: '⚖️ إعادة توازن الأظرفة وفق 50/30/20', text: 'هل توزيع مصاريفي الحالية يطابق قاعدة 50/30/20 وما هي التعديلات الموصى بها؟' },
            { label: '🍲 ترشيد أظرفة التغذية والأسواق الأربعة', text: 'اقترح برنامجاً أسبوعياً متزناً لأظرفة التغذية بين الهري، السويقة، واللحوم.' },
          ];
      }
    } else {
      switch (mode) {
        case 'market_expert':
          return [
            { label: '🛒 Optimisation courses souk & épicerie', text: 'Comment répartir mon budget courses hebdomadaire pour économiser 20% ?' },
            { label: '🥦 Liste d’achat fruits & légumes', text: 'Guide pour optimiser les achats de produits frais sans gaspillage.' },
            { label: '🥩 Gestion viandes et poissons', text: 'Comment équilibrer le poste protéines dans l’enveloppe alimentation.' },
          ];
        case 'debt_snowball':
          return [
            { label: '💳 Méthode boule de neige anti-dette', text: 'Comment solder mes dettes et engagements financiers rapidement ?' },
            { label: '⚡ Accélération des remboursements', text: 'Combien allouer ce mois-ci pour réduire le capital restant dû ?' },
            { label: '🛑 Stop à l’endettement superflu', text: 'Plan de stabilisation pour vivre exclusivement sur son solde disponible.' },
          ];
        case 'investment_growth':
          return [
            { label: '📈 Investissement et croissance de l’épargne', text: 'Comment faire fructifier mon surplus budgétaire au Maroc ?' },
            { label: '🛡️ Calcul du matelas de sécurité', text: 'Quel montant cible pour le fonds d’urgence avant d’investir ?' },
            { label: '💰 Plan d’épargne long terme', text: 'Stratégie pour bâtir un capital pérenne étape par étape.' },
          ];
        default:
          return [
            { label: '📊 Diagnostic budgétaire complet', text: 'Donne-moi un diagnostic stratégique complet de mes enveloppes et de ma santé financière.' },
            { label: '💡 Plan d’optimisation rapide', text: 'Comment réduire les dépenses non prioritaires et générer un surplus de 1 000 MAD ?' },
            { label: '🎯 Accélération des fonds d’objectifs', text: 'Quelle est la meilleure façon de booster mes fonds d’urgence et d’épargne ?' },
          ];
      }
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200 dark:border-neutral-800 w-full max-w-3xl overflow-hidden shadow-2xl flex flex-col h-[94vh] max-h-[880px]">
        {/* Header with Royal Gradient & Controls */}
        <div className="p-4 sm:p-5 border-b border-neutral-200 dark:border-neutral-800 bg-gradient-to-r from-indigo-900 via-purple-900 to-indigo-950 text-white shrink-0">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-white/15 backdrop-blur-md flex items-center justify-center border border-white/20 shadow-inner">
                <Sparkles className="w-6 h-6 text-amber-300" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-base sm:text-lg font-extrabold tracking-tight">
                    {lang === 'ar' ? 'المستشار المالي الذكي (Gemini AI Pro)' : 'Conseiller Financier IA'}
                  </h2>
                  <span className="px-2.5 py-0.5 rounded-full bg-amber-400/20 text-amber-300 text-[10px] sm:text-[11px] font-black border border-amber-300/30 flex items-center gap-1 shadow-2xs">
                    <span>👑</span>
                    <span>{lang === 'ar' ? 'فهد Privilège' : 'Fahd VIP'}</span>
                  </span>
                </div>
                <p className="text-xs text-indigo-200 mt-0.5">
                  {lang === 'ar'
                    ? 'استراتيجية مالية متقدمة، محاكاة قرارات الشراء، وكشف الهدر بالدرهم المغربي'
                    : 'Stratégie financière personnalisée, simulateur d’achat & optimisation'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              {/* Direct Link to Gemini App */}
              <button
                type="button"
                onClick={() => handleOpenGeminiTransfer()}
                title={lang === 'ar' ? 'الارسال المباشر إلى محادثة تطبيق Gemini' : 'Transférer vers Gemini'}
                className="px-2.5 sm:px-3 py-1.5 rounded-xl bg-gradient-to-r from-blue-500 via-indigo-500 to-purple-600 hover:from-blue-600 hover:to-purple-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-md hover:shadow-indigo-500/30 transition-all hover:scale-105 active:scale-95 border border-white/20"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                <span className="hidden sm:inline">{lang === 'ar' ? 'تطبيق Gemini 🤖' : 'Gemini App'}</span>
                <ExternalLink className="w-3 h-3 text-white/90" />
              </button>

              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearChat}
                  title={lang === 'ar' ? 'بدء جلسة استشارية جديدة' : 'Nouvelle session'}
                  className="p-2 rounded-xl text-white/80 hover:text-white hover:bg-white/10 transition-colors text-xs font-semibold flex items-center gap-1"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span className="hidden sm:inline">{lang === 'ar' ? 'جلسة جديدة' : 'Effacer'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-xl text-white/80 hover:text-white hover:bg-white/10 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Consultation Channel Tabs: Open Questions vs QCM Questionnaire */}
          <div className="mt-3.5 grid grid-cols-2 gap-2 p-1 rounded-2xl bg-black/25 border border-white/10">
            <button
              type="button"
              onClick={() => {
                playTapSound();
                setConsultationTab('open');
              }}
              className={`px-3 py-2 rounded-xl text-xs font-extrabold transition-all flex items-center justify-center gap-2 cursor-pointer ${
                consultationTab === 'open'
                  ? 'bg-white text-indigo-950 shadow-sm'
                  : 'text-white/85 hover:bg-white/10'
              }`}
            >
              <MessageSquareText className="w-4 h-4 shrink-0" />
              <span>{lang === 'ar' ? 'الأسئلة المفتوحة' : 'Questions ouvertes'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                playTapSound();
                setConsultationTab('qcm');
                setAnalystCaption(
                  lang === 'ar'
                    ? 'اختر إجاباتك من الاستبيان التفاعلي لأحلل وضعك وأسلوب تواصلك في تقرير جاهز للتصدير.'
                    : 'Répondez au QCM pour obtenir un rapport financier et une analyse de communication exportables.'
                );
              }}
              className={`px-3 py-2 rounded-xl text-xs font-extrabold transition-all flex items-center justify-center gap-2 cursor-pointer ${
                consultationTab === 'qcm'
                  ? 'bg-emerald-500 text-white shadow-sm'
                  : 'text-white/85 hover:bg-white/10'
              }`}
            >
              <ClipboardList className="w-4 h-4 shrink-0" />
              <span>{lang === 'ar' ? 'استبيان QCM وتقرير التواصل' : 'Questionnaire QCM & Rapport'}</span>
            </button>
          </div>

          {/* Mode Selector Tabs (shown in Open Questions mode) */}
          {consultationTab === 'open' && (
            <div className="flex items-center gap-1.5 mt-3 overflow-x-auto pb-1 scrollbar-none">
            <button
              type="button"
              onClick={() => setMode('balanced')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 shrink-0 ${
                mode === 'balanced'
                  ? 'bg-white text-indigo-950 shadow-md scale-[1.02]'
                  : 'bg-white/10 hover:bg-white/20 text-white/90'
              }`}
            >
              <Scale className="w-3.5 h-3.5 text-indigo-600" />
              <span>{lang === 'ar' ? 'استراتيجي متزن' : 'Équilibré'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMode('deficit_rescue');
                handleSendMessage('أريد خطة إنقاذ سريعة لمحو عجز الأظرفة وإعادة التوازن المالي للأخ فهد.', 'deficit_rescue');
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 shrink-0 ${
                mode === 'deficit_rescue'
                  ? 'bg-rose-600 text-white shadow-md scale-[1.02]'
                  : 'bg-white/10 hover:bg-white/20 text-white/90'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5 text-rose-200" />
              <span>{lang === 'ar' ? '🚑 خطة الإنقاذ ومحو العجز' : 'Sauvetage d’Urgence'}</span>
            </button>

            <button
              type="button"
              onClick={() => setMode('stress_test')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 shrink-0 ${
                mode === 'stress_test'
                  ? 'bg-amber-400 text-amber-950 shadow-md scale-[1.02]'
                  : 'bg-white/10 hover:bg-white/20 text-white/90'
              }`}
            >
              <Gauge className="w-3.5 h-3.5 text-amber-950" />
              <span>{lang === 'ar' ? '🧪 اختبار التحمل وقرارات الشراء' : 'Stress-Test'}</span>
            </button>

            <button
              type="button"
              onClick={() => setMode('frugal')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 shrink-0 ${
                mode === 'frugal'
                  ? 'bg-rose-500 text-white shadow-md scale-[1.02]'
                  : 'bg-white/10 hover:bg-white/20 text-white/90'
              }`}
            >
              <Flame className="w-3.5 h-3.5 text-amber-300" />
              <span>{lang === 'ar' ? 'تقشف ومكافحة الهدر' : 'Frugalité'}</span>
            </button>

            <button
              type="button"
              onClick={() => setMode('goals')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 shrink-0 ${
                mode === 'goals'
                  ? 'bg-emerald-500 text-white shadow-md scale-[1.02]'
                  : 'bg-white/10 hover:bg-white/20 text-white/90'
              }`}
            >
              <Target className="w-3.5 h-3.5 text-emerald-100" />
              <span>{lang === 'ar' ? 'تسريع الأهداف' : 'Objectifs'}</span>
            </button>

            {/* NEW 1: Market & Souk Expert */}
            <button
              type="button"
              onClick={() => setMode('market_expert')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 shrink-0 ${
                mode === 'market_expert'
                  ? 'bg-amber-500 text-white shadow-md scale-[1.02]'
                  : 'bg-white/10 hover:bg-white/20 text-white/90'
              }`}
            >
              <ShoppingCart className="w-3.5 h-3.5 text-amber-200" />
              <span>{lang === 'ar' ? '🛒 خبير السويقة والهري' : 'Souk & Épicerie'}</span>
            </button>

            {/* NEW 2: Debt Snowball */}
            <button
              type="button"
              onClick={() => setMode('debt_snowball')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 shrink-0 ${
                mode === 'debt_snowball'
                  ? 'bg-violet-600 text-white shadow-md scale-[1.02]'
                  : 'bg-white/10 hover:bg-white/20 text-white/90'
              }`}
            >
              <CreditCard className="w-3.5 h-3.5 text-violet-200" />
              <span>{lang === 'ar' ? '💳 سداد الديون والالتزامات' : 'Anti-Dette'}</span>
            </button>

            {/* NEW 3: Investment & Growth */}
            <button
              type="button"
              onClick={() => setMode('investment_growth')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 shrink-0 ${
                mode === 'investment_growth'
                  ? 'bg-teal-500 text-white shadow-md scale-[1.02]'
                  : 'bg-white/10 hover:bg-white/20 text-white/90'
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5 text-teal-100" />
              <span>{lang === 'ar' ? '📈 تنمية الثروة والاستثمار' : 'Investissement'}</span>
            </button>
          </div>
          )}
        </div>

        {/* Dedicated Senior Financial Analyst Avatar (Voice + Animated Video Persona) */}
        <FinancialAnalystAvatar
          state={analystState}
          caption={analystCaption}
          spokenChunk={spokenChunk}
          speechPulse={speechPulse}
          remainingBalance={solde}
          salary={totalResources}
          lang={lang}
          isSpeaking={isSpeaking}
          autoSpeakEnabled={autoSpeakEnabled}
          voiceHint={voiceHint}
          onToggleSpeak={handleToggleAvatarSpeak}
          onToggleAutoSpeak={handleToggleAutoSpeak}
          onQuickPrompt={(q) => {
            setConsultationTab('open');
            handleSendMessage(q, 'balanced');
          }}
        />

        {/* Live Financial Vital Signs Bar */}
        <div className="px-4 sm:px-5 py-2.5 bg-neutral-50 dark:bg-neutral-800/60 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between text-xs shrink-0 overflow-x-auto gap-3">
          <div className="flex items-center gap-4 shrink-0">
            <div>
              <span className="text-[10px] text-neutral-400 block">
                {extraIncome > 0
                  ? lang === 'ar'
                    ? 'الأجرة + التحويلات'
                    : 'Salaire + Virements'
                  : lang === 'ar'
                  ? 'الأجرة الصافية'
                  : 'Salaire'}
              </span>
              <span className="font-bold font-mono tabular-nums text-neutral-900 dark:text-white">
                {formatMAD(totalResources, lang)}
              </span>
            </div>
            <div className="h-6 w-px bg-neutral-200 dark:bg-neutral-700" />
            <div>
              <span className="text-[10px] text-neutral-400 block">{lang === 'ar' ? 'المصروف الفعلي' : 'Dépensé'}</span>
              <span className="font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400">
                {formatMAD(totalSpent, lang)} ({spentRatio}%)
              </span>
            </div>
            <div className="h-6 w-px bg-neutral-200 dark:bg-neutral-700" />
            <div>
              <span className="text-[10px] text-neutral-400 block">{lang === 'ar' ? 'الرصيد المتاح' : 'Solde restant'}</span>
              <span className={`font-bold font-mono tabular-nums ${solde >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                {formatMAD(solde, lang)}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleOpenGeminiTransfer()}
              className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>{lang === 'ar' ? 'تصدير لمحادثة Gemini' : 'Partager avec Gemini'}</span>
            </button>
            <span
              className={`px-2.5 py-0.5 rounded-lg font-bold text-[10px] border ${
                isOnline
                  ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800'
                  : 'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-800'
              }`}
            >
              {isOnline
                ? (lang === 'ar' ? 'متصل · Gemini AI' : 'En ligne · Gemini AI')
                : (lang === 'ar' ? 'وضع محلي' : 'Hors-ligne')}
            </span>
          </div>
        </div>

        {/* Scrollable Content Area (Open Questions OR QCM Questionnaire) */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {consultationTab === 'qcm' ? (
            <AdvisorQcmPanel
              budgetContext={buildBudgetContext()}
              lang={lang}
              isOnline={isOnline}
              onAnalystFeedback={(st, cap) => {
                setAnalystOverrideState(st);
                setAnalystCaption(cap);
              }}
              onDiscussReportInOpenChat={(summaryPrompt) => {
                setConsultationTab('open');
                setAnalystOverrideState(null);
                handleSendMessage(summaryPrompt, 'balanced');
              }}
              onSpeakText={handleTextToSpeech}
              onReportGeneratedSpeak={(summaryText) => {
                if (autoSpeakEnabled) {
                  speakAdvisorText(summaryText);
                }
              }}
              isSpeaking={isSpeaking}
            />
          ) : (
            <>
          {/* Purchase Simulator & Stress-Test Panel */}
          {(mode === 'simulator' || mode === 'stress_test') && (
            <div className="p-4 bg-gradient-to-r from-amber-500/10 via-orange-500/10 to-amber-500/15 border border-amber-300/80 dark:border-amber-700/60 rounded-2xl space-y-3">
              <div className="flex items-center gap-2 text-amber-800 dark:text-amber-200">
                <Gauge className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <h4 className="text-xs font-bold">
                  {lang === 'ar' ? 'محاكي القرارات واختبار التحمل المالي للأخ فهد 🧪' : 'Simulateur de Stress-Test Financier'}
                </h4>
              </div>
              <p className="text-[11px] text-neutral-600 dark:text-neutral-300">
                {lang === 'ar'
                  ? 'أدخل القرار المالي أو المشتريات ومبلغها بالدرهم مع خيار الدفع كاش أو بالتقسيط لاختبار تحمل رصيدك المتبقي.'
                  : 'Saisissez l’achat envisagé et la modalité de paiement pour tester sa faisabilité budgétaire.'}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <input
                  type="text"
                  placeholder={lang === 'ar' ? 'اسم القرار/المشتريات (مثال: هاتف جديد، إصلاح سيارة، سفر)' : 'Nom de l’achat (ex: Téléphone, voyage)'}
                  value={simItemName}
                  onChange={(e) => setSimItemName(e.target.value)}
                  className="sm:col-span-5 px-3.5 py-2 bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 rounded-xl text-xs text-neutral-900 dark:text-white focus:outline-amber-500"
                />
                <input
                  type="number"
                  placeholder={lang === 'ar' ? 'المبلغ بالدرهم MAD' : 'Montant en MAD'}
                  value={simItemPrice}
                  onChange={(e) => setSimItemPrice(e.target.value)}
                  className="sm:col-span-3 px-3.5 py-2 bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 rounded-xl text-xs text-neutral-900 dark:text-white focus:outline-amber-500 font-mono"
                />
                <select
                  value={simInstallments}
                  onChange={(e) => setSimInstallments(Number(e.target.value))}
                  className="sm:col-span-2 px-2.5 py-2 bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 rounded-xl text-xs text-neutral-900 dark:text-white font-bold"
                >
                  <option value={1}>{lang === 'ar' ? 'دفعة واحدة (100% كاش)' : '1 fois (Cash)'}</option>
                  <option value={2}>{lang === 'ar' ? 'تقسيط شهرين (50%)' : '2 mois (50%)'}</option>
                  <option value={3}>{lang === 'ar' ? 'تقسيط 3 أشهر (33%)' : '3 mois (33%)'}</option>
                </select>
                <button
                  type="button"
                  onClick={() => handleSendMessage()}
                  disabled={isLoading || !simItemName.trim()}
                  className="sm:col-span-2 px-3 py-2 bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 shadow-xs"
                >
                  {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                  <span>{lang === 'ar' ? 'اختبار التحمل' : 'Tester'}</span>
                </button>
              </div>
            </div>
          )}

          {/* Deficit Rescue Action Panel */}
          {mode === 'deficit_rescue' && (
            <div className="p-4 bg-gradient-to-r from-rose-500/10 via-amber-500/10 to-rose-500/15 border border-rose-300/80 dark:border-rose-700/60 rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-rose-800 dark:text-rose-200">
                  <ShieldCheck className="w-4 h-4 text-rose-600" />
                  <h4 className="text-xs font-bold">
                    {lang === 'ar' ? 'خطة الإنقاذ المالي ومحو عجز الأظرفة 🚑' : 'Plan de Sauvetage & Résorption du Déficit'}
                  </h4>
                </div>
                <p className="text-[11px] text-neutral-600 dark:text-neutral-300">
                  {lang === 'ar'
                    ? 'مسح شامل لكافة الأظرفة ورصد التجاوزات وإعادة توزيع السيولة من الأظرفة المرنة لإطفاء العجز فوراً.'
                    : 'Audit complet des enveloppes pour rééquilibrer le solde et effacer les découverts.'}
                </p>
              </div>

              <button
                type="button"
                onClick={() => handleSendMessage('أريد خطة إنقاذ سريعة لمحو عجز الأظرفة وإعادة التوازن المالي للأخ فهد.', 'deficit_rescue')}
                disabled={isLoading}
                className="px-4 py-2.5 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shadow-sm shrink-0"
              >
                {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                <span>{lang === 'ar' ? 'توليد خطة الإنقاذ الفورية' : 'Générer le Sauvetage'}</span>
              </button>
            </div>
          )}

          {/* Quick Prompts Carousel */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold text-neutral-500 dark:text-neutral-400 flex items-center gap-1.5">
                <Lightbulb className="w-3.5 h-3.5 text-amber-500" />
                <span>
                  {mode === 'frugal'
                    ? (lang === 'ar' ? 'إجراءات التقشف الموصى بها للأخ فهد:' : 'Actions d’austérité prioritaires :')
                    : mode === 'goals'
                    ? (lang === 'ar' ? 'إجراءات تسريع الأهداف وصناديق الادخار:' : 'Accélération des objectifs :')
                    : mode === 'market_expert'
                    ? (lang === 'ar' ? 'أسئلة خبير السويقة والهري والتقضية الأسبوعية:' : 'Questions Souk & Épicerie :')
                    : mode === 'debt_snowball'
                    ? (lang === 'ar' ? 'استشارات سداد الديون والالتزامات المالية:' : 'Gestion des dettes :')
                    : mode === 'investment_growth'
                    ? (lang === 'ar' ? 'خطط تنمية الثروة واستثمار الفائض بالمغرب:' : 'Plans d’investissement :')
                    : (lang === 'ar' ? 'استشارات سريعة مقترحة للأخ فهد:' : 'Questions recommandées :')}
                </span>
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {getQuickPrompts().map((qp, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleSendMessage(qp.text)}
                  disabled={isLoading}
                  className="p-2.5 text-left rtl:text-right bg-neutral-50 dark:bg-neutral-800/80 hover:bg-indigo-50/80 dark:hover:bg-indigo-950/40 border border-neutral-200 dark:border-neutral-700 hover:border-indigo-300 dark:hover:border-indigo-700 rounded-2xl text-xs text-neutral-800 dark:text-neutral-200 transition-all flex flex-col justify-between group active:scale-98 shadow-2xs"
                >
                  <span className="font-bold group-hover:text-indigo-600 dark:group-hover:text-indigo-300 leading-snug">
                    {qp.label}
                  </span>
                  <div className="flex items-center justify-end mt-2">
                    <span className="text-[10px] text-indigo-500 opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-0.5">
                      <span>{lang === 'ar' ? 'استشر الآن' : 'Consulter'}</span>
                      <ArrowRight className="w-3 h-3 rtl:rotate-180" />
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Welcome Card if no messages */}
          {messages.length === 0 && !isLoading && (
            <div className="p-8 text-center space-y-3 bg-neutral-50/70 dark:bg-neutral-800/30 rounded-3xl border border-dashed border-neutral-200 dark:border-neutral-800">
              <div className="w-14 h-14 rounded-2xl bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mx-auto shadow-sm">
                <Bot className="w-8 h-8" />
              </div>
              <h3 className="text-sm font-bold text-neutral-800 dark:text-neutral-200">
                {lang === 'ar'
                  ? 'فضاء الاستشارة المالية المتقدمة'
                  : 'Espace de conseil financier intelligent'}
              </h3>
              <p className="text-xs text-neutral-500 max-w-md mx-auto leading-relaxed">
                {lang === 'ar'
                  ? 'اختر أحد الأوضاع المتخصصة في الأعلى (استراتيجي، إنقاذ، تحمل، تقشف، أهداف، سويقة، ديون، استثمار)، أو اسأل المستشار بالصوت والصورة، أو اضغط "تطبيق Gemini" للمتابعة في محادثة مباشرة.'
                  : 'Posez vos questions ou utilisez les différents modes pour obtenir une analyse complète et parlée de vos finances.'}
              </p>
            </div>
          )}

          {/* Messages Thread */}
          {messages.map((msg) => {
            const isUser = msg.role === 'user';
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isUser ? 'items-end' : 'items-start'} space-y-1.5`}
              >
                <div className="flex items-center gap-1.5 px-1 text-[10px] text-neutral-400">
                  <span>{isUser ? (lang === 'ar' ? 'الأخ فهد 👑' : 'Fahd') : (lang === 'ar' ? 'المستشار الذكي Gemini' : 'Conseiller IA')}</span>
                  <span>•</span>
                  <span>{msg.timestamp}</span>
                </div>

                <div
                  className={`max-w-[94%] sm:max-w-[88%] rounded-3xl p-4 sm:p-5 shadow-sm space-y-3 ${
                    isUser
                      ? 'bg-indigo-600 text-white rounded-br-xs rtl:rounded-br-3xl rtl:rounded-bl-xs'
                      : 'bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-neutral-800 dark:text-neutral-100 rounded-bl-xs rtl:rounded-bl-3xl rtl:rounded-br-xs'
                  }`}
                >
                  {/* Financial Score Badge if available */}
                  {!isUser && typeof msg.score === 'number' && (
                    <div className="p-3 bg-neutral-50 dark:bg-neutral-900/60 rounded-2xl border border-neutral-200 dark:border-neutral-700/80 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <div
                          className={`w-10 h-10 rounded-xl flex items-center justify-center font-black text-sm text-white ${
                            msg.score >= 80
                              ? 'bg-emerald-600'
                              : msg.score >= 60
                              ? 'bg-amber-500'
                              : 'bg-rose-600'
                          }`}
                        >
                          {msg.score}
                        </div>
                        <div>
                          <div className="text-[11px] font-bold text-neutral-900 dark:text-white flex items-center gap-1">
                            <span>{lang === 'ar' ? 'مؤشر السلامة المالية:' : 'Score de santé financière :'}</span>
                            <span className="text-indigo-600 dark:text-indigo-400">
                              {msg.score}/100
                            </span>
                          </div>
                          <p className="text-[10px] text-neutral-500 dark:text-neutral-400 font-medium">
                            {msg.scoreLabel || (lang === 'ar' ? 'تقييم شامل متزن' : 'Évaluation globale')}
                          </p>
                        </div>
                      </div>

                      {msg.scoreStatus && (
                        <div className="shrink-0">
                          {msg.scoreStatus === 'excellent' && (
                            <span className="px-2.5 py-1 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-bold text-[10px] flex items-center gap-1">
                              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                              <span>{lang === 'ar' ? 'مطمئن' : 'Stable'}</span>
                            </span>
                          )}
                          {msg.scoreStatus === 'good' && (
                            <span className="px-2.5 py-1 rounded-xl bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-bold text-[10px] flex items-center gap-1">
                              <ShieldCheck className="w-3.5 h-3.5 text-blue-600" />
                              <span>{lang === 'ar' ? 'جيد' : 'Correct'}</span>
                            </span>
                          )}
                          {(msg.scoreStatus === 'warning' || msg.scoreStatus === 'danger') && (
                            <span className="px-2.5 py-1 rounded-xl bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 font-bold text-[10px] flex items-center gap-1">
                              <ShieldAlert className="w-3.5 h-3.5 text-rose-600" />
                              <span>{lang === 'ar' ? 'انتباه' : 'Alerte'}</span>
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Simulator Verdict Card if available */}
                  {!isUser && msg.simulatorVerdict && (
                    <div
                      className={`p-3.5 rounded-2xl border ${
                        msg.simulatorVerdict.canAffordNow
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800'
                          : 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800'
                      }`}
                    >
                      <div className="flex items-center gap-2 mb-1.5">
                        <span className="text-base">{msg.simulatorVerdict.canAffordNow ? '✅' : '⚠️'}</span>
                        <h4 className="text-xs font-bold text-neutral-900 dark:text-white">
                          {lang === 'ar' ? 'حكم محاكي الشراء للأخ فهد:' : 'Verdict du Simulateur :'}
                        </h4>
                      </div>
                      <p className="text-xs leading-relaxed text-neutral-700 dark:text-neutral-200">
                        {msg.simulatorVerdict.verdictText}
                      </p>
                      {msg.simulatorVerdict.suggestedEnvelope && (
                        <p className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400 mt-2">
                          📌 {lang === 'ar' ? 'الظرف الموصى به:' : 'Enveloppe suggérée :'} {msg.simulatorVerdict.suggestedEnvelope}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Main Message Text (formatted with line breaks) */}
                  <div className="text-xs sm:text-[13px] leading-relaxed whitespace-pre-line space-y-1">
                    {msg.text}
                  </div>

                  {/* Action Items Cards if available */}
                  {!isUser && msg.actionItems && msg.actionItems.length > 0 && (
                    <div className="pt-2 border-t border-neutral-100 dark:border-neutral-700/60 space-y-2">
                      <span className="text-[11px] font-bold text-neutral-500 dark:text-neutral-400 flex items-center gap-1">
                        <Target className="w-3.5 h-3.5 text-indigo-500" />
                        <span>{lang === 'ar' ? 'الإجراءات العملية الموصى بها:' : 'Actions concrètes recommandées :'}</span>
                      </span>
                      <div className="space-y-1.5">
                        {msg.actionItems.map((ai, aIdx) => (
                          <div
                            key={aIdx}
                            className="p-2.5 bg-neutral-50 dark:bg-neutral-900/60 rounded-xl border border-neutral-200 dark:border-neutral-700/70 flex items-start justify-between gap-2"
                          >
                            <div className="space-y-0.5">
                              <p className="text-xs font-bold text-neutral-900 dark:text-white flex items-center gap-1.5">
                                <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 shrink-0" />
                                <span>{ai.title}</span>
                              </p>
                              <p className="text-[11px] text-neutral-500 dark:text-neutral-400 leading-snug">
                                {ai.desc}
                              </p>
                            </div>
                            {ai.savingsMAD && ai.savingsMAD > 0 ? (
                              <span className="px-2 py-0.5 rounded-lg bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 font-bold text-[10px] font-mono shrink-0">
                                +{formatMAD(ai.savingsMAD, lang)}
                              </span>
                            ) : null}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Assistant Footer Buttons (Direct Gemini Send, Speech, Copy) */}
                  {!isUser && (
                    <div className="pt-2 flex flex-wrap items-center justify-between gap-2 border-t border-neutral-100 dark:border-neutral-700/40">
                      <div className="flex items-center gap-2">
                        {/* Send to Gemini Direct Chat button */}
                        <button
                          type="button"
                          onClick={() => handleOpenGeminiTransfer(msg.text.slice(0, 160))}
                          title={lang === 'ar' ? 'متابعة هذا التحليل المالي في تطبيق Gemini' : 'Continuer sur Gemini App'}
                          className="px-2.5 py-1 rounded-xl bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:hover:bg-indigo-900/80 text-indigo-700 dark:text-indigo-300 transition-colors flex items-center gap-1.5 text-[11px] font-bold border border-indigo-200 dark:border-indigo-800 shadow-2xs"
                        >
                          <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                          <span>{lang === 'ar' ? 'متابعة في تطبيق Gemini 🤖' : 'Ouvrir sur Gemini'}</span>
                          <ExternalLink className="w-3 h-3 text-indigo-500" />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleTextToSpeech(msg.text)}
                          title={isSpeaking ? (lang === 'ar' ? 'إيقاف القراءة' : 'Arrêter') : (lang === 'ar' ? 'استماع صوتي' : 'Écouter')}
                          className="p-1.5 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-700 text-neutral-500 dark:text-neutral-400 transition-colors flex items-center gap-1 text-[11px]"
                        >
                          {isSpeaking ? (
                            <VolumeX className="w-3.5 h-3.5 text-rose-500" />
                          ) : (
                            <Volume2 className="w-3.5 h-3.5 text-indigo-500" />
                          )}
                          <span className="hidden sm:inline">
                            {isSpeaking ? (lang === 'ar' ? 'إيقاف' : 'Stop') : (lang === 'ar' ? 'استماع 🔊' : 'Écouter')}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleCopyMessage(msg.id, msg.text)}
                          title={lang === 'ar' ? 'نسخ التقرير' : 'Copier'}
                          className="p-1.5 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-700 text-neutral-500 dark:text-neutral-400 transition-colors flex items-center gap-1 text-[11px]"
                        >
                          {copiedId === msg.id ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-500" />
                              <span className="text-emerald-600 font-semibold">{lang === 'ar' ? 'تم النسخ' : 'Copié'}</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span className="hidden sm:inline">{lang === 'ar' ? 'نسخ' : 'Copier'}</span>
                            </>
                          )}
                        </button>
                      </div>

                      <span className="text-[10px] text-neutral-400 font-mono">
                        Gemini AI Pro
                      </span>
                    </div>
                  )}

                  {/* Follow-up Question Chips if available */}
                  {!isUser && msg.followUps && msg.followUps.length > 0 && (
                    <div className="pt-2 border-t border-neutral-100 dark:border-neutral-700/60 space-y-1.5">
                      <span className="text-[10px] font-bold text-neutral-400 block">
                        {lang === 'ar' ? 'أسئلة متابعة ذكية:' : 'Questions de suivi :'}
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {msg.followUps.map((fu, fIdx) => (
                          <button
                            key={fIdx}
                            type="button"
                            onClick={() => handleSendMessage(fu)}
                            disabled={isLoading}
                            className="px-2.5 py-1 rounded-xl bg-neutral-100 hover:bg-indigo-100 dark:bg-neutral-700 dark:hover:bg-indigo-950/60 text-neutral-700 dark:text-neutral-200 hover:text-indigo-700 dark:hover:text-indigo-300 text-[10px] font-medium transition-colors border border-neutral-200 dark:border-neutral-600 text-left rtl:text-right"
                          >
                            💬 {fu}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}

          {/* Loading Indicator */}
          {isLoading && (
            <div className="flex items-center gap-3 p-4 bg-neutral-50 dark:bg-neutral-800/60 rounded-2xl border border-neutral-200 dark:border-neutral-700 max-w-[85%]">
              <Loader2 className="w-5 h-5 text-indigo-600 dark:text-indigo-400 animate-spin shrink-0" />
              <div className="space-y-1">
                <span className="text-xs font-bold text-neutral-800 dark:text-neutral-200 block">
                  {lang === 'ar'
                    ? 'يقوم المستشار المالي الآن بفحص أظرفتك وصياغة إجابة دقيقة...'
                    : 'Gemini analyse vos enveloppes et génère vos conseils...'}
                </span>
                <span className="text-[10px] text-neutral-400 block">
                  {lang === 'ar'
                    ? 'جاري تدقيق مصاريف التغذية والأساسيات ومعدل الادخار'
                    : 'Évaluation des dépenses et calcul du surplus'}
                </span>
              </div>
            </div>
          )}

          {/* Error Message */}
          {error && (
            <div className="p-4 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 rounded-2xl text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          <div ref={chatEndRef} />
            </>
          )}
        </div>

        {/* Input Bar (shown in Open Questions mode) */}
        {consultationTab === 'open' && (() => {
          handleVoiceQuestionRef.current = (transcript: string) => {
            void handleSendMessage(transcript);
          };
          return (
            <div className="p-3 sm:p-4 border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/80 shrink-0 space-y-2">
              {advisorVoiceError && (
                <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 px-1">
                  {advisorVoiceError}
                </p>
              )}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSendMessage();
                }}
                className="flex items-center gap-2"
              >
                <button
                  type="button"
                  disabled={isLoading || isAdvisorTranscribing}
                  onClick={toggleAdvisorRecording}
                  title={lang === 'ar' ? 'تحدث بالميكروفون' : 'Dicter la question'}
                  aria-label={lang === 'ar' ? 'تحدث بالميكروفون' : 'Dicter la question'}
                  className={`px-3 py-2.5 rounded-2xl text-xs font-bold transition-all flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-50 ${
                    isAdvisorRecording
                      ? 'bg-rose-600 text-white ring-2 ring-rose-300 dark:ring-rose-800'
                      : 'bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-200 hover:border-indigo-500'
                  }`}
                >
                  {isAdvisorTranscribing ? (
                    <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
                  ) : isAdvisorRecording ? (
                    <MicOff className="w-4 h-4" />
                  ) : (
                    <Mic className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  )}
                  {isAdvisorRecording && (
                    <span className="font-mono text-[11px] tabular-nums">
                      00:{String(advisorElapsedSeconds).padStart(2, '0')}
                    </span>
                  )}
                </button>
                <input
                  type="text"
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder={
                    isAdvisorRecording
                      ? (lang === 'ar' ? 'جاري الاستماع لسؤالك... اضغط الميكروفون للإرسال' : 'Écoute en cours... Cliquez pour arrêter')
                      : isAdvisorTranscribing
                      ? (lang === 'ar' ? 'جاري تحويل صوتك إلى سؤال...' : 'Transcription en cours...')
                      : mode === 'market_expert'
                      ? (lang === 'ar' ? 'اسأل عن تقضية الأسبوع، السويقة، الهري، اللحوم...' : 'Question courses & souk...')
                      : mode === 'debt_snowball'
                      ? (lang === 'ar' ? 'اسأل عن خطة تسريع سداد الديون، القروض، الفواتير...' : 'Question remboursement dettes...')
                      : mode === 'investment_growth'
                      ? (lang === 'ar' ? 'اسأل عن استثمار الفائض، الذهب، حسابات التوفير...' : 'Question investissement...')
                      : mode === 'frugal'
                      ? (lang === 'ar' ? 'اكتب ما تريد تقليصه أو السؤال عن وقف الهدر المالي...' : 'Votre question de réduction des dépenses...')
                      : mode === 'simulator'
                      ? (lang === 'ar' ? 'سؤال عن قرار شراء، التزام، أو اقتطاع محدد...' : 'Question sur un achat spécifique...')
                      : (lang === 'ar' ? 'اسأل المستشار المالي أخي فهد... (مثال: كيف أوزع الفائض على الصناديق؟)' : 'Votre question financière...')
                  }
                  className="flex-1 px-4 py-2.5 bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 rounded-2xl text-xs sm:text-sm text-neutral-900 dark:text-white focus:outline-indigo-500 shadow-2xs placeholder:text-neutral-400"
                />
                <button
                  type="submit"
                  disabled={isLoading || isAdvisorRecording || isAdvisorTranscribing || !prompt.trim()}
                  className="px-4 sm:px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-2xl text-xs sm:text-sm font-bold transition-all flex items-center gap-2 shadow-xs shrink-0 active:scale-95 cursor-pointer"
                >
                  {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  <span className="hidden sm:inline">{lang === 'ar' ? 'إرسال' : 'Envoyer'}</span>
                </button>
              </form>
            </div>
          );
        })()}
      </div>

      {/* Direct Link to Gemini App Modal (خيار الربط أو الارسال المباشر الى محادثة التحليل المالي على تطبيق Gemini) */}
      {isGeminiTransferOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-5 bg-black/75 backdrop-blur-md animate-in fade-in duration-200">
          <div
            className="w-full max-w-xl bg-white dark:bg-neutral-900 rounded-3xl shadow-2xl border border-indigo-300 dark:border-indigo-800 overflow-hidden flex flex-col max-h-[90vh]"
            dir={lang === 'ar' ? 'rtl' : 'ltr'}
          >
            {/* Modal Header */}
            <div className="p-5 bg-gradient-to-r from-blue-900 via-indigo-900 to-purple-950 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-amber-400/20 border border-amber-400/40 text-amber-300 flex items-center justify-center text-xl shadow-inner shrink-0">
                  <Sparkles className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold flex items-center gap-2 text-white">
                    <span>{lang === 'ar' ? 'الارسال المباشر إلى تطبيق Gemini' : 'Ouvrir dans l’Application Gemini'}</span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-300 border border-amber-400/30">
                      فهد 👑
                    </span>
                  </h3>
                  <p className="text-xs text-indigo-200 mt-0.5">
                    {lang === 'ar'
                      ? 'تم تجهيز ملفك المالي بالكامل لفتحه في محادثة خارجية مع Google Gemini'
                      : 'Votre dossier financier est prêt à être analysé dans Gemini'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsGeminiTransferOpen(false)}
                className="p-2 rounded-xl text-white/80 hover:text-white hover:bg-white/10 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 space-y-4 overflow-y-auto flex-1">
              {/* Copy Feedback Banner */}
              <div className="p-4 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-800 rounded-2xl text-xs space-y-1">
                <div className="flex items-center gap-2 font-bold text-emerald-800 dark:text-emerald-200 text-sm">
                  <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>{lang === 'ar' ? 'تم نسخ التقرير المالي الشامل تلقائياً إلى الحافظة! 📋' : 'Rapport financier copié dans le presse-papiers !'}</span>
                </div>
                <p className="text-[11px] text-emerald-700 dark:text-emerald-300 leading-relaxed">
                  {lang === 'ar'
                    ? 'اضغط على الزر أدناه لفتح تطبيق Gemini (gemini.google.com)، ثم الصق التقرير (Coller / Paste) في خانة المحادثة لبدء التحليل فوراً مع النموذج.'
                    : 'Cliquez ci-dessous pour ouvrir Gemini, puis collez le texte dans le chat pour démarrer l’analyse.'}
                </p>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-col sm:flex-row gap-2.5">
                <a
                  href="https://gemini.google.com/app"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 py-3.5 px-4 bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 text-white font-extrabold rounded-2xl flex items-center justify-center gap-2.5 shadow-lg hover:shadow-indigo-500/25 transition-all text-xs sm:text-sm active:scale-98"
                >
                  <Sparkles className="w-4 h-4 text-amber-300" />
                  <span>{lang === 'ar' ? 'فتح تطبيق Gemini وبدء المحادثة 🚀' : 'Ouvrir l’application Gemini 🚀'}</span>
                  <ExternalLink className="w-4 h-4" />
                </a>

                <button
                  type="button"
                  onClick={() => {
                    try {
                      navigator.clipboard?.writeText(geminiTransferPrompt);
                    } catch {}
                    setGeminiCopiedToast(true);
                    if (geminiCopiedTimerRef.current) window.clearTimeout(geminiCopiedTimerRef.current);
                    geminiCopiedTimerRef.current = window.setTimeout(() => setGeminiCopiedToast(false), 2500);
                  }}
                  className="py-3 px-4 rounded-2xl bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-800 dark:hover:bg-neutral-700 text-neutral-800 dark:text-neutral-200 font-bold text-xs flex items-center justify-center gap-2 transition-colors border border-neutral-200 dark:border-neutral-700"
                >
                  {geminiCopiedToast ? (
                    <>
                      <Check className="w-4 h-4 text-emerald-500" />
                      <span className="text-emerald-600">{lang === 'ar' ? 'تم النسخ!' : 'Copié !'}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4" />
                      <span>{lang === 'ar' ? 'نسخ التقرير مجدداً' : 'Copier'}</span>
                    </>
                  )}
                </button>
              </div>

              {/* Prompt Text Preview Box */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400 font-semibold">
                  <span>{lang === 'ar' ? 'معاينة التقرير المالي الموجه إلى Gemini:' : 'Aperçu du texte préparé :'}</span>
                  <span className="font-mono text-[10px]">
                    {geminiTransferPrompt.length} {lang === 'ar' ? 'حرف' : 'caractères'}
                  </span>
                </div>
                <textarea
                  value={geminiTransferPrompt}
                  onChange={(e) => setGeminiTransferPrompt(e.target.value)}
                  rows={9}
                  className="w-full p-3.5 bg-neutral-50 dark:bg-neutral-800/80 border border-neutral-200 dark:border-neutral-700 rounded-2xl text-xs font-mono text-neutral-800 dark:text-neutral-200 leading-relaxed focus:outline-indigo-500 resize-none shadow-inner"
                  placeholder={lang === 'ar' ? 'التقرير المالي...' : 'Rapport financier...'}
                />
                <p className="text-[10px] text-neutral-400">
                  {lang === 'ar'
                    ? '💡 يمكنك تعديل السؤال أو إضافة أي تفاصيل إضافية قبل فتحه في تطبيق Gemini.'
                    : '💡 Vous pouvez modifier la question avant de la coller dans Gemini.'}
                </p>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-4 bg-neutral-50 dark:bg-neutral-800/60 border-t border-neutral-200 dark:border-neutral-800 flex items-center justify-end">
              <button
                type="button"
                onClick={() => setIsGeminiTransferOpen(false)}
                className="px-5 py-2 rounded-xl bg-neutral-200 hover:bg-neutral-300 dark:bg-neutral-700 dark:hover:bg-neutral-600 text-neutral-800 dark:text-neutral-200 font-bold text-xs transition-colors"
              >
                {lang === 'ar' ? 'إغلاق النافذة' : 'Fermer'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
