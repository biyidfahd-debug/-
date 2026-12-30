import { Language } from '../i18n/translations';
import { CategoryMeta, BudgetItem } from '../types/budget';
import { AutoCategoryRule } from '../types/newFeatures';
import { ParsedSmartExpense } from '../utils/budgetUtils';

export interface VoiceExpenseAiResult {
  transcript: string;
  expenses: ParsedSmartExpense[];
  modelUsed?: string;
}

export interface TranscribeAiResult {
  transcript: string;
  modelUsed?: string;
}

interface ExpenseContextPayload {
  lang: Language;
  items: BudgetItem[];
  customCategories: CategoryMeta[];
  rules: AutoCategoryRule[];
}

function formatContextForApi(ctx: ExpenseContextPayload) {
  return {
    lang: ctx.lang,
    items: (ctx.items || []).map((i) => ({
      id: i.id,
      name: i.name,
      category: i.category,
    })),
    customCategories: (ctx.customCategories || []).map((c) => ({
      key: c.key || c.id,
      title: c.title,
      titleAr: c.titleAr,
      titleFr: c.titleFr,
    })),
    rules: (ctx.rules || [])
      .filter((r) => r.enabled)
      .map((r) => ({
        keyword: r.keyword,
        itemId: r.targetItemId || '',
        targetNameHint: r.targetItemNameHint,
        paymentSource: r.paymentSource,
      })),
  };
}

async function parseApiJsonOrThrow<T>(res: Response, lang: Language): Promise<T> {
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const serverMsg =
      (lang === 'fr' ? data?.errorFr || data?.error : data?.error) ||
      (lang === 'ar'
        ? `تعذر الاتصال بخدمة الذكاء الاصطناعي (${res.status})`
        : `Erreur du service IA (${res.status})`);
    throw new Error(serverMsg);
  }
  return data as T;
}

export async function analyzeVoiceExpenseWithAi(
  audioBase64: string,
  mimeType: string,
  ctx: ExpenseContextPayload,
  onTranscriptReady?: (transcript: string) => void
): Promise<VoiceExpenseAiResult> {
  const res = await fetch('/api/gemini/voice-expense', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      audioBase64,
      mimeType,
      stream: Boolean(onTranscriptReady),
      ...formatContextForApi(ctx),
    }),
  });

  if (!res.ok) {
    return parseApiJsonOrThrow<VoiceExpenseAiResult>(res, ctx.lang);
  }

  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('ndjson') || !res.body) {
    return (await res.json()) as VoiceExpenseAiResult;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let finalResult: VoiceExpenseAiResult | null = null;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      let event: any;
      try {
        event = JSON.parse(trimmed);
      } catch {
        continue;
      }
      if (event.type === 'transcript' && typeof event.transcript === 'string') {
        onTranscriptReady?.(event.transcript);
      } else if (event.type === 'result') {
        finalResult = {
          transcript: event.transcript || '',
          expenses: Array.isArray(event.expenses) ? event.expenses : [],
          modelUsed: event.modelUsed,
        };
      } else if (event.type === 'error') {
        throw new Error(
          event.error ||
            (ctx.lang === 'ar' ? 'تعذر تحليل الصوت بالذكاء الاصطناعي.' : 'Erreur analyse vocale IA.')
        );
      }
    }
  }

  if (buffer.trim()) {
    try {
      const tail = JSON.parse(buffer.trim());
      if (tail.type === 'result') {
        finalResult = {
          transcript: tail.transcript || '',
          expenses: Array.isArray(tail.expenses) ? tail.expenses : [],
          modelUsed: tail.modelUsed,
        };
      } else if (tail.type === 'error') {
        throw new Error(tail.error || 'Voice AI error');
      }
    } catch {
      // ignore incomplete trailing fragment
    }
  }

  if (!finalResult) {
    throw new Error(
      ctx.lang === 'ar' ? 'لم تكتمل نتيجة التحليل الصوتي.' : 'Réponse vocale incomplète.'
    );
  }
  return finalResult;
}

export async function parseTextExpensesWithAi(
  text: string,
  ctx: ExpenseContextPayload
): Promise<VoiceExpenseAiResult> {
  const res = await fetch('/api/gemini/parse-expenses', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text,
      ...formatContextForApi(ctx),
    }),
  });
  return parseApiJsonOrThrow<VoiceExpenseAiResult>(res, ctx.lang);
}

export async function transcribeAudioWithAi(
  audioBase64: string,
  mimeType: string,
  lang: Language,
  contextHint?: string
): Promise<TranscribeAiResult> {
  const res = await fetch('/api/gemini/transcribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      audioBase64,
      mimeType,
      lang,
      contextHint,
    }),
  });
  return parseApiJsonOrThrow<TranscribeAiResult>(res, lang);
}
