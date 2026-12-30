import express from 'express';
import cookieParser from 'cookie-parser';
import http from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import {
  GoogleGenAI,
  ThinkingLevel,
  Type,
  LiveServerMessage,
  Modality,
} from '@google/genai';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { generateExpertFinancialResponse } from './src/services/financialAdvisorEngine.js';
import { buildQcmAnalysisFallback } from './src/services/qcmDiagnosticEngine.js';
import {
  buildDynamicAppIconSvg,
  buildFinancialThemePreset,
} from './src/utils/financialTheme.js';
import { registerGitHubOAuthRoutes } from './server/githubRoutes.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;

  // CRITICAL: Nginx terminates TLS and forwards X-Forwarded-Proto: https.
  // Without trust proxy, Express silently drops Secure cookies in AI Studio preview.
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '15mb' }));
  app.use(cookieParser());
  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    next();
  });

  // Register GitHub 3P OAuth & Repository Backup Sync endpoints
  registerGitHubOAuthRoutes(app);

  // Health check endpoint
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', serverTime: new Date().toISOString() });
  });

  // Live App Version endpoint for update detection (PWA & browser)
  const serverBootBuildId = new Date().toISOString();
  function readServerAppVersionMeta() {
    try {
      const distVersionFile = path.join(__dirname, 'dist', 'app-version.json');
      if (process.env.NODE_ENV === 'production' && fs.existsSync(distVersionFile)) {
        const parsed = JSON.parse(fs.readFileSync(distVersionFile, 'utf-8'));
        if (parsed?.version && parsed?.buildId) {
          return {
            version: String(parsed.version),
            buildId: String(parsed.buildId),
          };
        }
      }
    } catch {
      // Fall back to package.json below
    }
    try {
      const pkgPath = path.join(__dirname, 'package.json');
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));
      return {
        version: typeof pkg?.version === 'string' ? pkg.version : '2.4.0',
        buildId: serverBootBuildId,
      };
    } catch {
      return {
        version: '2.4.0',
        buildId: serverBootBuildId,
      };
    }
  }

  app.get('/api/app-version', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.json(readServerAppVersionMeta());
  });

  // Resilient models for Gemini AI in recommended order
  const ADVISOR_MODELS = ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'];

  // Smart Algorithmic Financial Diagnosis Engine (Answers Fahd's exact question with surgical accuracy and zero repetition)
  function generateExpertFallbackDiagnosis(budgetContext: any, mode: string, prompt: string, simulationData?: any, lang: string = 'ar') {
    return generateExpertFinancialResponse(budgetContext, mode, prompt, simulationData, lang);
  }

  // Strip Markdown code fences before parsing Gemini JSON responses
  function safeParseGeminiJson(rawText?: string | null): any | null {
    if (!rawText || typeof rawText !== 'string') return null;
    const cleaned = rawText
      .trim()
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
    try {
      return JSON.parse(cleaned);
    } catch {
      const start = cleaned.indexOf('{');
      const end = cleaned.lastIndexOf('}');
      if (start !== -1 && end > start) {
        try {
          return JSON.parse(cleaned.slice(start, end + 1));
        } catch {
          return null;
        }
      }
      return null;
    }
  }

  // Helper timeout that always clears its timer once the race settles
  async function raceWithTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        promise,
        new Promise<T>((_, reject) => {
          timer = setTimeout(() => reject(new Error(`Timeout after ${ms}ms`)), ms);
        }),
      ]);
    } finally {
      if (timer !== undefined) {
        clearTimeout(timer);
      }
    }
  }

  // Gemini AI Financial Advisor Endpoint (Resilient Multi-Model & Automatic Failover)
  app.post('/api/gemini/advisor', async (req, res) => {
    const { prompt, budgetContext, mode = 'balanced', history = [], simulationData, lang = 'ar' } = req.body || {};
    const apiKey = process.env.GEMINI_API_KEY;

    // If no API key configured, return dynamic algorithmic diagnosis directly
    if (!apiKey) {
      return res.json(generateExpertFallbackDiagnosis(budgetContext, mode, prompt, simulationData, lang));
    }

    let modeDirective = '';
    if (mode === 'frugal') {
      modeDirective = `أنت الآن في "وضع التقشف الصارم ومكافحة الهدر المالي". ركز على رصد أي تسرب مالي أو مصاريف كمالية زائدة في الأظرفة. اقترح حلولاً جذرية وفورية لاستخلاص توفير نقدي لا يقل عن 800 إلى 1500 درهم وتجميد المصاريف غير الحيوية.`;
    } else if (mode === 'deficit_rescue') {
      modeDirective = `أنت الآن في "وضع خطة الإنقاذ السريع وخفض العجز المالي للأخ فهد". مهمتك هي فحص كافة أظرفة الأخ فهد، ورصد أي ظرف مستنفذ، وتحديد الأظرفة ذات الفائض القابل للترشيد (الكماليات، المتفرقات). قدم خطة إنقاذ فورية ومصفوفة إعادة توزيع دقيقة بالدرهم لمحو العجز تماماً دون المساس بمصاريف الكراء أو الديون أو الفواتير الثابتة، مع جدول تقشف يومي حتى يوم الأجرة.`;
    } else if (mode === 'stress_test') {
      modeDirective = `أنت الآن في "وضع محاكي القرارات واختبار التحمل المالي للأخ فهد (Stress-Test)". الأخ فهد يريد فحص أثر قرار مالي أو التزام أو شراء محدد (${JSON.stringify(simulationData || {})}). قم بإجراء اختبار تحمل شامل: احسب سيناريو الأداء دفعة واحدة نقداً، وسيناريو التقسيط على شهرين أو 3 أشهر. وضح كم سينخفض سقف الصرف اليومي، وكم يوم أمان سيبقى في جيبه، وقدم حكماً قاطعاً وبدائل ذكية تحمي ميزانيته.`;
    } else if (mode === 'simulator') {
      modeDirective = `أنت الآن في "وضع محاكي المشتريات والقرارات المالية الكبرى". الأخ فهد يريد اتخاذ قرار بشأن شراء أو التزام مالي جديد (${JSON.stringify(simulationData || {})}). قم بتحليل دقيق: هل وضعيته الحالية ورصيده المتبقي يسمحان بالشراء نقداً الآن دون الإخلال بالأساسيات؟ ما الظرف الأنسب لاقتطاعه؟ أو هل الأفضل تأجيله أو تقسيطه أو سحبه من صندوق محدد؟`;
    } else if (mode === 'goals') {
      modeDirective = `أنت الآن في "وضع تسريع صناديق الأهداف والاستثمار". ركز على كيفية ضخ أكبر سيولة ممكنة في صناديق الأخ فهد المالية وشياطة الاحتياط، مع خطة زمنية واضحة للوصول للأهداف الاستراتيجية.`;
    } else if (mode === 'market_expert') {
      modeDirective = `أنت الآن في "وضع خبير السويقة والهري والتقضية الأسبوعية". ركز بالكامل على ميزانية التغذية، تقسيم ميزانية الأسبوع بين السويقة (الخضر والفواكه) ومحل الهري (المواد الأساسية الجافة) والجزار، وحيل التوفير الذكية في السوق المغربي لخفض فاتورة الأكل بنسبة 20% دون التأثير على التغذية.`;
    } else if (mode === 'debt_snowball') {
      modeDirective = `أنت الآن في "وضع خطة كرة الثلج لتسريع سداد الديون والقروض". رتب ديون الأخ فهد والتزاماته المالية، واقترح استراتيجية محكمة لسداد أصغر دين أولاً وتوجيه أي فائض نقدي لإنهاء الديون وتخفيف الضغط الشهري.`;
    } else if (mode === 'investment_growth') {
      modeDirective = `أنت الآن في "وضع تنمية الثروة واستثمار الفائض المالي". بعد تأمين مصاريف الأساسيات وصندوق الطوارئ، ركز على خيارات استثمار الفائض في المغرب (حسابات التوفير البنكية، الودائع لأجل DAT، الذهب، والصناديق المشتركة) لبناء دخل إضافي مستدام للأخ فهد.`;
    } else {
      modeDirective = `أنت الآن في "الوضع الاستراتيجي المتزن". وازن بحكمة بين راحة المعيشة، تغطية الأساسيات، وترشيد مصاريف التغذية الأسبوعية، وتحقيق نسبة ادخار 20% وفق قاعدة 50/30/20.`;
    }

    const systemInstruction = `أنت "المستشار المالي الذكي الشخصي للأخ فهد" (Gemini AI Financial Advisor) - خبير ومستشار مالي واقتصادي مغربي رفيع المستوى متخصص في إدارة الميزانية الشخصية والأسرية ونظام الأظرفة (Enveloppes Budgétaires) بالدرهم المغربي (MAD).
المستخدم وصاحب الميزانية هو الأخ "فهد"، خاطبه دائماً بتقدير وتشجيع ("أخي فهد العزيز"، "الأخ فهد").
${modeDirective}

تعليمات حاسمة ومهمة جداً لجودة الإجابة ومنع أي تكرار:
1. الإجابة المباشرة والدقيقة: ابدأ مباشرة بالتحليل المالي دون أي عبارات ترحيبية (مثل السلام عليكم أو مرحباً أو أهلاً). إياك أن تعيد نفس الإجابة النمطية أو تكرر ملخص الميزانية العام إذا كان الأخ فهد يسأل عن موضوع محدد! ركز كل إجابتك (100%) على السؤال المحدد المطروح أمامه.
   - إذا سأل عن التغذية أو السويقة أو الهري: ركز بالكامل على أظرفة الأكل وحساباتها وأفكار التوفير بالسوق.
   - إذا سأل عن شراء شيء معين (هاتف، حاسوب، سيارة، ملابس، سفر): احسب فوراً هل يسمح رصيده بذلك، وكم سيبقى في جيبه بعد الشراء، والسقف اليومي المتبقي، وأعطه حكماً حاسماً (اشترِ الآن، أو أجِّل، أو اقتطع من ظرف محدد).
   - إذا سأل عن الفواتير أو الكراء أو الديون: ركز على الثوابت ومواعيد استحقاقها وطريقة تأمينها.
   - إذا سأل عن الادخار أو صندوق الطوارئ أو الاستثمار: ركز على طرق ضخ السيولة وحسابات التوفير.
   - إذا سأل عن التنقل أو المحروقات أو أي مجال آخر: أجب في صلب ذلك الموضوع تحديداً.
2. استخدم الأرقام الفعلية المذكورة في بياناته المالية المرفقة أدناه (الأجرة، المصروف الفعلي، الرصيد المتبقي، أسماء الأظرفة، المبالغ) لتكون إجابتك واقعية ودقيقة.
3. اكتب بلغة عربية فصيحة راقية مطعمة بمصطلحات مالية مغربية أصيلة (الدرهم المغربي MAD، الأظرفة، السويقة، الهري، شياطة الاحتياط، الكراء، الفواتير).
4. نوّع في أسلوبك وصيغتك لتكون كل إجابة فريدة وثرية بالحسابات والخطوات العملية، دون أي تكرار ممل.

البيانات المالية الحالية للأخ فهد:
${JSON.stringify(budgetContext, null, 2)}

المطلوب:
أجب بصيغة JSON حصرية بالبنية التالية:
{
  "text": "إجابة مفصلة ودقيقة ومباشرة ومخصصة 100% لسؤال فهد المحدد، مقسمة بعناوين ونقاط واضحة وأرقام بالدرهم المغربي.",
  "score": 85,
  "scoreLabel": "وصف دقيق للحالة المالية المرتبطة بسؤاله",
  "scoreStatus": "excellent",
  "actionItems": [
    {
      "title": "إجراء عملي مباشر نابع من سؤاله",
      "desc": "تفاصيل التطبيق والمبلغ بالدرهم",
      "savingsMAD": 200,
      "priority": "high"
    }
  ],
  "simulatorVerdict": {
    "canAffordNow": true,
    "verdictText": "قرار مالي حاسم إذا كان السؤال يخص قرار شراء أو التزام مالي",
    "suggestedEnvelope": "الظرف المقترح للتمويل",
    "riskLevel": "منخفض / متوسط / مرتفع"
  },
  "followUpQuestions": [
    "سؤال متابعة 1 وثيق الصلة بموضوع سؤاله الحالي",
    "سؤال متابعة 2 وثيق الصلة بموضوع سؤاله الحالي",
    "سؤال متابعة 3 وثيق الصلة بموضوع سؤاله الحالي"
  ]
}`;

    const userPrompt =
      typeof prompt === 'string' && prompt.trim()
        ? prompt
        : 'قدم لي تشخيصاً مالياً استراتيجياً شاملاً لأظرفتي بالدرهم المغربي.';
    const contents: any[] = [];
    if (Array.isArray(history) && history.length > 0) {
      for (const msg of history.slice(-4)) {
        contents.push({
          role: msg?.role === 'model' ? 'model' : 'user',
          parts: [{ text: String(msg?.text ?? '').slice(0, 800) }],
        });
      }
    }
    contents.push({
      role: 'user',
      parts: [
        {
          text: `سؤال الأخ فهد الحالي المطلوب الإجابة عنه بدقة وعمق دون أي تكرار لإجابات سابقة:\n"${userPrompt}"\n\nأجب بدقة وتفصيل وعناوين واضحة على هذا السؤال معتمداً على بيانات الميزانية أعلاه بالدرهم المغربي.`,
        },
      ],
    });

    const ai = createGeminiClient(apiKey);

    for (const model of ADVISOR_MODELS) {
      try {
        const generatePromise = ai.models.generateContent({
          model,
          contents,
          config: {
            systemInstruction,
            responseMimeType: 'application/json',
          },
        });

        const response: any = await raceWithTimeout(generatePromise, 15000);

        const rawText = response?.text || '';
        const parsed = safeParseGeminiJson(rawText);
        if (parsed && (parsed.text || parsed.actionItems)) {
          return res.json(parsed);
        }
        if (rawText && rawText.length > 20) {
          return res.json({
            text: rawText,
            score: 82,
            scoreLabel: 'تشخيص مالي فوري للأخ فهد',
            scoreStatus: 'good',
            actionItems: [],
            followUpQuestions: [
              'كيف أرشد مصاريف التغذية في الأسابيع المقبلة؟',
              'ما هي الأظرفة الأكثر استهلاكاً هذا الشهر؟',
              'كيف أحقق فائضاً إضافياً في نهاية الشهر؟',
            ],
          });
        }
      } catch (modelErr: any) {
        console.warn(`Fast Gemini call with ${model} note:`, modelErr?.message || modelErr);
      }
    }

    // Fail-safe: Instant dynamic algorithmic diagnosis guarantees response for brother Fahd
    console.log('Serving dynamic algorithmic diagnosis fallback for brother Fahd.');
    return res.json(generateExpertFallbackDiagnosis(budgetContext, mode, prompt, simulationData, lang));
  });

  // Gemini Smart Payday Envelope Auto-Distribution (with failover and fallback)
  app.post('/api/gemini/payday-distribution', async (req, res) => {
    const { salary, currentItems, lastMonthSpentByItem, goals } = req.body || {};
    const apiKey = process.env.GEMINI_API_KEY;

    function fallbackPayday() {
      const numSalary = Number(salary) || 0;
      const safeItems = Array.isArray(currentItems) ? currentItems : [];
      const recommendations = safeItems.map((it: any) => ({
        itemId: it?.id ?? '',
        name: it?.name ?? '',
        recommendedAmount:
          Number(it?.allocatedAmount) || Math.round(numSalary / Math.max(safeItems.length, 1)),
        reasonAr: `تخصيص متوازن مبني على الأجرة الشهرية المعتمدة (${numSalary.toLocaleString('fr-FR')} درهم) وقاعدة 50/30/20.`,
      }));
      return {
        summaryAr: `توزيع متزن ومدروس لأجرة الأخ فهد (${numSalary.toLocaleString('fr-FR')} درهم) يغطي الأساسيات وأظرفة التغذية والادخار بأمان.`,
        recommendations,
      };
    }

    if (!apiKey) {
      return res.json(fallbackPayday());
    }

    const prompt = `أنت خبير توزيع الأجرة والميزانية للأخ فهد بنظام الأظرفة بالدرهم المغربي (MAD).
الأجرة الشهرية المتاحة: ${salary} درهم.
الأظرفة الحالية ومصاريف الشهر الماضي:
${JSON.stringify({ currentItems, lastMonthSpentByItem, goals }, null, 2)}

المطلوب:
اقترح التوزيع الأمثل للأجرة على الأظرفة بناءً على قاعدة 50/30/20 ومصاريف الشهر السابق، بحيث:
1. تغطي الأساسيات والالتزامات الثابتة بدقة.
2. توفر مبلغاً واقعياً لأظرفة التغذية واليوميات.
3. تخصص قسطاً لصناديق الادخار والأهداف المالية وشياطة الاحتياط.
4. لا يتجاوز مجموع المبالغ الموزعة الأجرة (${salary} درهم).

أعد النتيجة بصيغة JSON حصرية بالبنية التالية:
{
  "summaryAr": "ملخص الفكرة والتوزيع المقترح للأخ فهد",
  "recommendations": [
    {
      "itemId": "id الظرف",
      "name": "اسم الظرف",
      "recommendedAmount": 1000,
      "reasonAr": "سبب هذا المبلغ بناء على مصاريف الشهر الماضي"
    }
  ]
}`;

    const ai = createGeminiClient(apiKey);

    for (const model of ADVISOR_MODELS) {
      try {
        const generatePromise = ai.models.generateContent({
          model,
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          config: {
            responseMimeType: 'application/json',
          },
        });
        const response: any = await raceWithTimeout(generatePromise, 15000);
        const parsed = safeParseGeminiJson(response?.text);
        if (parsed && Array.isArray(parsed.recommendations)) {
          return res.json(parsed);
        }
      } catch (err: any) {
        console.warn(`Payday model ${model} failed:`, err?.message || err);
      }
    }

    return res.json(fallbackPayday());
  });

  // Gemini QCM Financial & Communication Analysis Endpoint
  app.post('/api/gemini/qcm-analysis', async (req, res) => {
    const { budgetContext, answers = [], qaSummary = [], lang = 'ar' } = req.body || {};
    const apiKey = process.env.GEMINI_API_KEY;
    const isAr = lang !== 'fr';

    if (!apiKey) {
      return res.json(buildQcmAnalysisFallback(budgetContext, answers, lang));
    }

    const prompt = `أنت "كبير المحللين الماليين ومستشار التواصل السلوكي" للأخ فهد بالدرهم المغربي (MAD).
اللغة المطلوبة للإجابة: ${isAr ? 'العربية الفصحى المبسطة بمصطلحات مالية مغربية' : 'Français professionnel clair'}.

بيانات الميزانية الحالية:
${JSON.stringify(budgetContext, null, 2)}

إجابات المستخدم على استبيان QCM المالي والتواصلي:
${JSON.stringify(qaSummary, null, 2)}

المطلوب: إصدار تقرير تشخيصي مالي + تحليل تواصل سلوكي دقيق يوضح أسلوب المستخدم في التعامل مع المال والآخرين وخطة عملية بالدرهم المغربي.
أعد JSON حصرياً بهذه البنية المطابقة تماماً:
{
  "overallScore": 82,
  "profileTitle": "لقب النمط المالي للمستخدم",
  "profileBadge": "وصف قصير للنمط",
  "executiveSummary": "ملخص تشخيصي شامل بالأرقام الحقيقية",
  "pillars": [
    { "id": "liquidity", "labelAr": "سلامة السيولة والرصيد", "labelFr": "Liquidité & Solde", "score": 84, "note": "توضيح مختصر" },
    { "id": "control", "labelAr": "الانضباط في الأظرفة", "labelFr": "Discipline enveloppes", "score": 78, "note": "توضيح مختصر" },
    { "id": "resilience", "labelAr": "صمام الأمان والطوارئ", "labelFr": "Résilience & Prévoyance", "score": 80, "note": "توضيح مختصر" },
    { "id": "communication", "labelAr": "وضوح التواصل المالي", "labelFr": "Clarté communication", "score": 86, "note": "توضيح مختصر" }
  ],
  "strengths": ["نقطة قوة 1", "نقطة قوة 2", "نقطة قوة 3"],
  "risks": ["خطر أو تحدٍ 1", "خطر 2"],
  "actionPlan": [
    { "title": "خطوة عملية 1", "detail": "تفاصيل دقيقة بالدرهم", "impactMAD": 250, "priority": "high" }
  ],
  "communicationAnalysis": {
    "styleTitle": "أسلوب التواصل المالي المكتشف",
    "decisionClarity": 84,
    "disciplineReadiness": 81,
    "toneSummary": "قراءة دقيقة لطريقة تواصل المستخدم وتفكيره عند اتخاذ القرارات المالية",
    "coachingApproach": "أسلوب الإقناع والتوجيه الأنسب للتواصل مع المستخدم",
    "communicationHabits": ["عادة تواصل مالي عملية 1", "عادة 2", "عادة 3"]
  }
}`;

    const ai = createGeminiClient(apiKey);

    for (const model of ADVISOR_MODELS) {
      try {
        const generatePromise = ai.models.generateContent({
          model,
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          config: {
            responseMimeType: 'application/json',
          },
        });
        const response: any = await raceWithTimeout(generatePromise, 15000);
        const parsed = safeParseGeminiJson(response?.text);
        if (parsed && parsed.profileTitle && parsed.communicationAnalysis) {
          return res.json({
            ...parsed,
            generatedAt: new Date().toISOString(),
            modelUsed: model,
          });
        }
      } catch (err: any) {
        console.warn(`QCM analysis model ${model} note:`, err?.message || err);
      }
    }

    return res.json(buildQcmAnalysisFallback(budgetContext, answers, lang));
  });

  // Shared Gemini AI Client Singletons & Error Classifier
  let cachedGeminiKey = '';
  let cachedGeminiClient: GoogleGenAI | null = null;
  let cachedLiveGeminiKey = '';
  let cachedLiveGeminiClient: GoogleGenAI | null = null;
  function createGeminiClient(apiKey: string) {
    if (cachedGeminiClient && cachedGeminiKey === apiKey) {
      return cachedGeminiClient;
    }
    cachedGeminiKey = apiKey;
    cachedGeminiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    return cachedGeminiClient;
  }

  function createLiveGeminiClient(apiKey: string) {
    if (cachedLiveGeminiClient && cachedLiveGeminiKey === apiKey) {
      return cachedLiveGeminiClient;
    }
    cachedLiveGeminiKey = apiKey;
    cachedLiveGeminiClient = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    return cachedLiveGeminiClient;
  }

  function classifyGeminiHttpError(err: any, lang: string = 'ar') {
    const statusRaw = Number(err?.status ?? err?.statusCode ?? err?.code);
    const msg = String(err?.message || err || '');
    const isAr = lang !== 'fr';

    if (statusRaw === 400 || statusRaw === 403 || /API_KEY_INVALID|permission|forbidden|unauthorized|api key/i.test(msg)) {
      return {
        status: statusRaw === 400 ? 400 : 403,
        code: 'INVALID_OR_DENIED_KEY',
        error: isAr
          ? 'مفتاح Gemini API غير صالح أو لا يملك الصلاحية المطلوبة. تحقق من المفتاح في إعدادات البيئة.'
          : 'Clé API Gemini invalide ou accès refusé. Vérifiez la clé dans les paramètres.',
      };
    }
    if (statusRaw === 429 || /quota|rate.?limit|resource_exhausted/i.test(msg)) {
      return {
        status: 429,
        code: 'RATE_LIMITED',
        error: isAr
          ? 'تم تجاوز الحد المسموح لطلبات الذكاء الاصطناعي حالياً. انتظر لحظة وحاول مجدداً.'
          : 'Quota Gemini temporairement atteint. Patientez quelques secondes et réessayez.',
      };
    }
    if (statusRaw === 404 || /not found|model/i.test(msg)) {
      return {
        status: 404,
        code: 'MODEL_UNAVAILABLE',
        error: isAr
          ? 'نموذج التحليل الصوتي غير متوفر حالياً. حاول مجدداً بعد لحظات.'
          : 'Modèle vocal Gemini temporairement indisponible.',
      };
    }
    if (/timeout/i.test(msg)) {
      return {
        status: 504,
        code: 'AI_TIMEOUT',
        error: isAr
          ? 'انتهت مهلة الاتصال بخادم الذكاء الاصطناعي. حاول بتسجيل أقصر أو أعد المحاولة.'
          : 'Délai dépassé lors de l’analyse Gemini. Réessayez avec un audio plus court.',
      };
    }
    return {
      status: 502,
      code: 'UPSTREAM_AI_ERROR',
      error: isAr
        ? 'تعذر معالجة الطلب عبر Gemini AI حالياً. أعد المحاولة بعد لحظات.'
        : 'Erreur lors du traitement Gemini AI. Réessayez dans un instant.',
    };
  }

  async function transcribeAudioWithGemini(
    ai: GoogleGenAI,
    audioBase64: string,
    rawMimeType: string,
    lang: string = 'ar',
    contextHint?: string
  ): Promise<string> {
    const cleanMime = String(rawMimeType || 'audio/webm').split(';')[0].trim().toLowerCase() || 'audio/webm';
    const promptText =
      lang === 'fr'
        ? `Transcris fidèlement cet enregistrement audio en texte brut. Le locuteur peut parler en arabe, darija marocaine ou français à propos de dépenses ou budget familial (${contextHint || 'dépenses quotidiennes en MAD'}). Retourne uniquement le texte transcrit sans commentaire ni guillemets.`
        : `انسخ هذا التسجيل الصوتي بدقة تامة إلى نص مكتوب كما نُطق. قد يتحدث المتكلم بالدارجة المغربية أو العربية أو الفرنسية عن مصاريف يومية أو أسئلة مالية (${contextHint || 'مصاريف بالدرهم المغربي فقط'}). أعد النص المسموع فقط دون أي مقدمات أو تعليقات أو علامات تنصيص.`;

    let lastErr: any = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const response: any = await raceWithTimeout(
          ai.models.generateContent({
            model: 'gemini-3.5-transcribe',
            contents: {
              parts: [
                {
                  inlineData: {
                    mimeType: cleanMime,
                    data: audioBase64,
                  },
                },
                { text: promptText },
              ],
            },
          }),
          25000
        );
        const text = String(response?.text || '')
          .trim()
          .replace(/^["«]|["»]$/g, '')
          .trim();
        return text;
      } catch (err: any) {
        lastErr = err;
        const status = Number(err?.status ?? err?.statusCode);
        if (status >= 400 && status < 500 && status !== 429) {
          throw err;
        }
      }
    }
    throw lastErr || new Error('Transcription failed');
  }

  async function extractExpensesWithGemini(
    ai: GoogleGenAI,
    transcriptText: string,
    payload: {
      lang?: string;
      items?: Array<{ id?: string; name?: string; category?: string }>;
      customCategories?: Array<{ key?: string; id?: string; title?: string; titleAr?: string; titleFr?: string }>;
      rules?: Array<{ keyword?: string; itemId?: string; paymentSource?: string }>;
    }
  ) {
    const safeItems = Array.isArray(payload.items)
      ? payload.items
          .filter((it) => it && it.id && it.name)
          .map((it) => ({ id: String(it.id), name: String(it.name), category: String(it.category || '') }))
      : [];
    const safeCustomCats = Array.isArray(payload.customCategories)
      ? payload.customCategories
          .filter((c) => c && (c.key || c.id))
          .map((c) => ({
            key: String(c.key || c.id),
            label: String(c.titleAr || c.titleFr || c.title || c.key || c.id),
          }))
      : [];
    const validItemIds = new Set(safeItems.map((i) => i.id));
    const allowedNatures = new Set([
      'food',
      'essentials',
      'occasions_luxuries',
      'debts_savings',
      'divers',
      ...safeCustomCats.map((c) => c.key),
    ]);

    const systemInstruction = `استخرج مصاريف المغرب بالدرهم المغربي فقط (MAD) بنظام المحاور الثلاثة من النص.
قواعد سريعة ودقيقة:
1. المبالغ بالدرهم المغربي فقط دون تحويل عملات.
2. paymentSource: "especes" (افتراضي) أو "cih" أو "attijari".
3. itemId: "" (افتراضي) إلا إذا ذُكر اسم ظرف صراحة: ${JSON.stringify(safeItems.map((i) => ({ id: i.id, name: i.name })))}. إذا قيل "بدون ظرف/مباشر" فاجعله "".
4. expenseNature: "food" (تغذية/خضار/لحم/خبز/مواد غذائية), "essentials" (فواتير/كراء/بنزين/تنقل/دواء/هاتف/ويفي), "occasions_luxuries" (قهوة/خروج/ملابس/هدايا), "debts_savings" (توفير/ادخار/دين/قسط), "divers" (طوارئ/صيانة/متنوع مع وسم قصير في customNatureLabel), أو أحد المفاتيح: ${JSON.stringify(safeCustomCats)}.
5. قواعد مفضلة: ${JSON.stringify(Array.isArray(payload.rules) ? payload.rules.slice(0, 15) : [])}
6. اجعل description مختصراً وواضحاً.`;

    let response: any = null;
    try {
      response = await raceWithTimeout(
        ai.models.generateContent({
          model: 'gemini-3.5-flash-lite',
          contents: [
            {
              role: 'user',
              parts: [{ text: transcriptText }],
            },
          ],
          config: {
            systemInstruction,
            thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                expenses: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      amount: { type: Type.NUMBER },
                      description: { type: Type.STRING },
                      paymentSource: {
                        type: Type.STRING,
                        enum: ['especes', 'cih', 'attijari'],
                      },
                      itemId: { type: Type.STRING },
                      expenseNature: { type: Type.STRING },
                      customNatureLabel: { type: Type.STRING },
                      note: { type: Type.STRING },
                    },
                    required: ['amount', 'description', 'paymentSource', 'itemId', 'expenseNature'],
                  },
                },
              },
              required: ['expenses'],
            },
          },
        }),
        8000
      );
    } catch (liteErr: any) {
      const s = Number(liteErr?.status ?? liteErr?.statusCode);
      if (s === 400 || s === 403) throw liteErr;
      response = await raceWithTimeout(
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: [
            {
              role: 'user',
              parts: [{ text: transcriptText }],
            },
          ],
          config: {
            systemInstruction,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                expenses: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      amount: { type: Type.NUMBER },
                      description: { type: Type.STRING },
                      paymentSource: {
                        type: Type.STRING,
                        enum: ['especes', 'cih', 'attijari'],
                      },
                      itemId: { type: Type.STRING },
                      expenseNature: { type: Type.STRING },
                      customNatureLabel: { type: Type.STRING },
                      note: { type: Type.STRING },
                    },
                    required: ['amount', 'description', 'paymentSource', 'itemId', 'expenseNature'],
                  },
                },
              },
              required: ['expenses'],
            },
          },
        }),
        14000
      );
    }

    const parsed = safeParseGeminiJson(response?.text);
    const rawExpenses = Array.isArray(parsed?.expenses) ? parsed.expenses : [];

    return rawExpenses
      .map((row: any, idx: number) => {
        const numAmount = Number(row?.amount);
        if (!Number.isFinite(numAmount) || numAmount <= 0) return null;
        const cleanPaymentSource =
          row?.paymentSource === 'cih' || row?.paymentSource === 'attijari' || row?.paymentSource === 'especes'
            ? row.paymentSource
            : 'especes';
        const candidateItemId = typeof row?.itemId === 'string' ? row.itemId.trim() : '';
        const cleanItemId = validItemIds.has(candidateItemId) ? candidateItemId : '';
        const rawNature = typeof row?.expenseNature === 'string' ? row.expenseNature.trim() : 'divers';
        const cleanNature = allowedNatures.has(rawNature) ? rawNature : 'divers';
        const cleanDesc = String(row?.description || '').trim() || (payload.lang === 'fr' ? 'Dépense' : 'مصروف');
        const cleanCustomLabel =
          cleanNature === 'divers' && typeof row?.customNatureLabel === 'string'
            ? row.customNatureLabel.trim().slice(0, 60)
            : '';

        return {
          id: `ai-exp-${Date.now()}-${idx}`,
          rawSegment: transcriptText,
          amount: Number(numAmount.toFixed(2)),
          description: cleanDesc,
          paymentSource: cleanPaymentSource,
          itemId: cleanItemId,
          expenseNature: cleanNature,
          customNatureLabel: cleanCustomLabel || undefined,
          aiNote: typeof row?.note === 'string' && row.note.trim() ? row.note.trim() : undefined,
        };
      })
      .filter(Boolean);
  }

  // Gemini AI Audio Transcription Endpoint (Speech-to-Text for Darija/Arabic/French)
  app.post('/api/gemini/transcribe', async (req, res) => {
    const { audioBase64, mimeType = 'audio/webm', lang = 'ar', contextHint } = req.body || {};
    const isAr = lang !== 'fr';

    if (typeof audioBase64 !== 'string' || audioBase64.trim().length < 50) {
      return res.status(400).json({
        code: 'INVALID_AUDIO',
        error: isAr
          ? 'بيانات الصوت فارغة أو غير صالحة. تأكد من التسجيل قبل الإيقاف.'
          : 'Audio vide ou invalide.',
      });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(503).json({
        code: 'MISSING_API_KEY',
        error: isAr
          ? 'مفتاح Gemini AI غير مُعد على الخادم. أضف GEMINI_API_KEY في إعدادات البيئة.'
          : 'Clé GEMINI_API_KEY non configurée sur le serveur.',
      });
    }

    try {
      const ai = createGeminiClient(apiKey);
      const transcript = await transcribeAudioWithGemini(ai, audioBase64, mimeType, lang, contextHint);
      if (!transcript) {
        return res.status(422).json({
          code: 'EMPTY_TRANSCRIPT',
          transcript: '',
          error: isAr
            ? 'لم يُسمع كلام واضح في التسجيل الصوتي. حاول التحدث بصوت أوضح قرب الميكروفون.'
            : 'Aucune parole claire détectée dans l’enregistrement.',
        });
      }
      return res.json({
        transcript,
        modelUsed: 'gemini-3.5-transcribe',
      });
    } catch (err: any) {
      console.error('Gemini transcribe error:', err?.message || err);
      const mapped = classifyGeminiHttpError(err, lang);
      return res.status(mapped.status).json(mapped);
    }
  });

  // Gemini AI Voice Expense Endpoint (Audio -> Transcript -> 3-Axis Structured Expenses, supports NDJSON streaming)
  app.post('/api/gemini/voice-expense', async (req, res) => {
    const {
      audioBase64,
      mimeType = 'audio/webm',
      lang = 'ar',
      items = [],
      customCategories = [],
      rules = [],
      stream = false,
    } = req.body || {};
    const isAr = lang !== 'fr';
    const wantStream = Boolean(stream);

    if (typeof audioBase64 !== 'string' || audioBase64.trim().length < 50) {
      return res.status(400).json({
        code: 'INVALID_AUDIO',
        error: isAr
          ? 'التسجيل الصوتي فارغ أو قصير جداً. حاول التحدث لمدة ثانية على الأقل.'
          : 'Enregistrement audio trop court ou vide.',
      });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(503).json({
        code: 'MISSING_API_KEY',
        error: isAr
          ? 'مفتاح Gemini AI غير مُعد على الخادم لتشغيل التحليل الصوتي بالذكاء الاصطناعي.'
          : 'Clé GEMINI_API_KEY manquante pour l’analyse vocale IA.',
      });
    }

    let streamStarted = false;
    try {
      const ai = createGeminiClient(apiKey);
      const transcript = await transcribeAudioWithGemini(
        ai,
        audioBase64,
        mimeType,
        lang,
        'تسجيل مصاريف مالية بالدرهم المغربي فقط مع اسم الحساب والظرف'
      );

      if (!transcript) {
        return res.status(422).json({
          code: 'EMPTY_TRANSCRIPT',
          transcript: '',
          expenses: [],
          error: isAr
            ? 'لم يتم التقاط كلام واضح في التسجيل. حاول التحدث بوضوح قرب الميكروفون.'
            : 'Aucune parole claire détectée.',
        });
      }

      if (wantStream) {
        streamStarted = true;
        res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache, no-transform');
        res.setHeader('X-Accel-Buffering', 'no');
        res.flushHeaders?.();
        res.write(JSON.stringify({ type: 'transcript', transcript }) + '\n');
      }

      const expenses = await extractExpensesWithGemini(ai, transcript, {
        lang,
        items,
        customCategories,
        rules,
      });

      const payload = {
        transcript,
        expenses,
        modelUsed: 'gemini-3.5-transcribe + gemini-4-hydrogen',
      };

      if (wantStream) {
        res.write(JSON.stringify({ type: 'result', ...payload }) + '\n');
        return res.end();
      }
      return res.json(payload);
    } catch (err: any) {
      console.error('Gemini voice-expense error:', err?.message || err);
      const mapped = classifyGeminiHttpError(err, lang);
      if (streamStarted && !res.writableEnded) {
        res.write(JSON.stringify({ type: 'error', ...mapped }) + '\n');
        return res.end();
      }
      return res.status(mapped.status).json(mapped);
    }
  });

  // Gemini AI Text Expense Extractor Endpoint (Natural-Language Darija/Ar/Fr Text -> 3-Axis Expenses)
  app.post('/api/gemini/parse-expenses', async (req, res) => {
    const { text, lang = 'ar', items = [], customCategories = [], rules = [] } = req.body || {};
    const isAr = lang !== 'fr';

    if (typeof text !== 'string' || !text.trim()) {
      return res.status(400).json({
        code: 'EMPTY_TEXT',
        error: isAr ? 'أدخل نص المصاريف أولاً ليتم تحليله.' : 'Saisissez d’abord un texte à analyser.',
      });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(503).json({
        code: 'MISSING_API_KEY',
        error: isAr
          ? 'مفتاح Gemini AI غير مُعد على الخادم.'
          : 'Clé GEMINI_API_KEY manquante sur le serveur.',
      });
    }

    try {
      const ai = createGeminiClient(apiKey);
      const expenses = await extractExpensesWithGemini(ai, text.trim(), {
        lang,
        items,
        customCategories,
        rules,
      });

      return res.json({
        transcript: text.trim(),
        expenses,
        modelUsed: 'gemini-4-hydrogen',
      });
    } catch (err: any) {
      console.error('Gemini parse-expenses error:', err?.message || err);
      const mapped = classifyGeminiHttpError(err, lang);
      return res.status(mapped.status).json(mapped);
    }
  });


  // Dynamic PWA Manifest & Financial-State Icon PNGs (/pwa-live/*)
  const pwaPngCache = new Map<string, Buffer>();
  let sharpLoader: Promise<((input: Buffer) => any) | null> | null = null;
  function getSharp() {
    if (!sharpLoader) {
      sharpLoader = import('sharp')
        .then((mod) => (mod.default || mod) as unknown as (input: Buffer) => any)
        .catch(() => null);
    }
    return sharpLoader;
  }

  function parseThemeQuery(query: Record<string, any>) {
    const tier = typeof query.tier === 'string' ? query.tier : undefined;
    const score = query.score !== undefined ? Number(query.score) : undefined;
    const pct = query.pct !== undefined ? Number(query.pct) : undefined;
    const dark = query.dark === '1' || query.dark === 'true';
    const v = typeof query.v === 'string' ? query.v : `${tier || 'balanced'}-${score ?? 62}-${pct ?? 62}`;
    const theme = buildFinancialThemePreset(
      tier,
      Number.isFinite(score) ? score : undefined,
      Number.isFinite(pct) ? pct : undefined,
      'ar'
    );
    return { theme, dark, v };
  }

  async function renderDynamicPng(
    theme: ReturnType<typeof buildFinancialThemePreset>,
    size: number,
    maskable: boolean,
    fallbackFile: string
  ): Promise<Buffer | null> {
    const cacheKey = `${theme.tier}|${theme.healthScore}|${Math.round(theme.clampedRemainingPct)}|${size}|${maskable ? 1 : 0}`;
    const cached = pwaPngCache.get(cacheKey);
    if (cached) return cached;

    try {
      const sharpFn = await getSharp();
      if (sharpFn) {
        const svg = buildDynamicAppIconSvg(theme, { animated: false, maskable });
        const buf: Buffer = await sharpFn(Buffer.from(svg, 'utf-8'))
          .resize(size, size)
          .png()
          .toBuffer();
        if (pwaPngCache.size >= 36) {
          const oldestKey = pwaPngCache.keys().next().value;
          if (oldestKey) pwaPngCache.delete(oldestKey);
        }
        pwaPngCache.set(cacheKey, buf);
        return buf;
      }
    } catch (err) {
      console.warn('Dynamic PNG render note:', err);
    }

    const candidates = [
      path.join(__dirname, 'dist', fallbackFile),
      path.join(__dirname, 'public', fallbackFile),
    ];
    for (const candidate of candidates) {
      if (fs.existsSync(candidate)) {
        return fs.readFileSync(candidate);
      }
    }
    return null;
  }

  app.get('/pwa-live/manifest.webmanifest', (req, res) => {
    const { theme, dark, v } = parseThemeQuery(req.query as Record<string, any>);
    const pct = Math.round(theme.clampedRemainingPct);
    const qs = `tier=${encodeURIComponent(theme.tier)}&score=${theme.healthScore}&pct=${pct}&v=${encodeURIComponent(v)}`;
    res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, must-revalidate');
    res.json({
      id: '/',
      name: 'ميزانيتي - تتبع الأجرة والأظرفة',
      short_name: 'ميزانيتي',
      description: theme.expressiveMessageAr,
      theme_color: dark ? theme.canvasBgDark : theme.primaryHex,
      background_color: dark ? theme.canvasBgDark : theme.canvasBgLight,
      display: 'standalone',
      scope: '/',
      start_url: '/',
      icons: [
        { src: `/pwa-live/icon-192.png?${qs}`, sizes: '192x192', type: 'image/png', purpose: 'any' },
        { src: `/pwa-live/icon-512.png?${qs}`, sizes: '512x512', type: 'image/png', purpose: 'any' },
        {
          src: `/pwa-live/maskable-512.png?${qs}`,
          sizes: '512x512',
          type: 'image/png',
          purpose: 'maskable',
        },
      ],
    });
  });

  app.get('/pwa-live/favicon.svg', (req, res) => {
    const { theme } = parseThemeQuery(req.query as Record<string, any>);
    const svg = buildDynamicAppIconSvg(theme, { animated: true, maskable: false });
    res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300, must-revalidate');
    res.send(svg);
  });

  const pwaPngRoutes: Array<{ route: string; size: number; maskable: boolean; fallback: string }> = [
    { route: '/pwa-live/icon-192.png', size: 192, maskable: false, fallback: 'pwa-192x192.png' },
    { route: '/pwa-live/icon-512.png', size: 512, maskable: false, fallback: 'pwa-512x512.png' },
    {
      route: '/pwa-live/maskable-512.png',
      size: 512,
      maskable: true,
      fallback: 'pwa-maskable-512x512.png',
    },
    {
      route: '/pwa-live/apple-touch-icon.png',
      size: 180,
      maskable: false,
      fallback: 'apple-touch-icon.png',
    },
  ];

  pwaPngRoutes.forEach(({ route, size, maskable, fallback }) => {
    app.get(route, async (req, res) => {
      const { theme } = parseThemeQuery(req.query as Record<string, any>);
      const pngBuffer = await renderDynamicPng(theme, size, maskable, fallback);
      if (!pngBuffer) {
        return res.status(404).end();
      }
      res.setHeader('Content-Type', 'image/png');
      res.setHeader('Cache-Control', 'public, max-age=300, must-revalidate');
      return res.send(pngBuffer);
    });
  });

  // Serve static assets in production or mount Vite middleware in development
  if (process.env.NODE_ENV === 'production') {
    app.use((req, res, next) => {
      if (
        req.path === '/app-version.json' ||
        req.path === '/sw.js' ||
        req.path === '/registerSW.js'
      ) {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      }
      next();
    });
    app.use(express.static(path.join(__dirname, 'dist')));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(__dirname, 'dist', 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const httpServer = http.createServer(app);

  // Real-Time Streaming Audio Transcription WebSocket (/ws/transcribe)
  const wss = new WebSocketServer({ noServer: true });
  httpServer.on('upgrade', (request, socket, head) => {
    try {
      const host = request.headers.host || 'localhost';
      const url = new URL(request.url || '/', `http://${host}`);
      if (url.pathname === '/ws/transcribe') {
        wss.handleUpgrade(request, socket, head, (ws) => {
          wss.emit('connection', ws, request);
        });
      }
    } catch {
      socket.destroy();
    }
  });

  wss.on('connection', async (clientWs: WebSocket, request: http.IncomingMessage) => {
    const host = request.headers.host || 'localhost';
    const url = new URL(request.url || '/', `http://${host}`);
    const lang = url.searchParams.get('lang') === 'fr' ? 'fr' : 'ar';
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(
          JSON.stringify({
            type: 'error',
            code: 'MISSING_API_KEY',
            error:
              lang === 'fr'
                ? 'Clé GEMINI_API_KEY non configurée sur le serveur.'
                : 'مفتاح Gemini AI غير مُعد على الخادم.',
          })
        );
        clientWs.close();
      }
      return;
    }

    let session: any = null;
    let closedByClient = false;

    try {
      const liveAi = createLiveGeminiClient(apiKey);
      session = await liveAi.live.connect({
        model: 'gemini-3.5-transcribe-live',
        config: {
          responseModalities: [Modality.TEXT],
          inputAudioTranscription: {
            languageCodes: [],
          },
        },
        callbacks: {
          onopen: () => {
            if (clientWs.readyState === WebSocket.OPEN) {
              clientWs.send(JSON.stringify({ type: 'ready' }));
            }
          },
          onmessage: (message: LiveServerMessage) => {
            if (clientWs.readyState !== WebSocket.OPEN) return;
            const content = message.serverContent;
            if (content?.interimInputTranscription?.text) {
              clientWs.send(
                JSON.stringify({
                  type: 'interim',
                  text: content.interimInputTranscription.text,
                })
              );
            }
            if (content?.inputTranscription?.text) {
              clientWs.send(
                JSON.stringify({
                  type: 'final',
                  text: content.inputTranscription.text,
                })
              );
            }
          },
          onerror: (err: any) => {
            if (!closedByClient && clientWs.readyState === WebSocket.OPEN) {
              clientWs.send(
                JSON.stringify({
                  type: 'error',
                  error: err?.message || 'Live transcription error',
                })
              );
            }
          },
          onclose: () => {
            if (!closedByClient && clientWs.readyState === WebSocket.OPEN) {
              clientWs.send(JSON.stringify({ type: 'closed' }));
            }
          },
        },
      });
    } catch (err: any) {
      const mapped = classifyGeminiHttpError(err, lang);
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify({ type: 'error', ...mapped }));
        clientWs.close();
      }
      return;
    }

    clientWs.on('message', (raw) => {
      if (!session) return;
      try {
        const msg = JSON.parse(raw.toString());
        if (msg?.type === 'audio' && typeof msg.data === 'string' && msg.data.length > 0) {
          session.sendRealtimeInput({
            audio: { data: msg.data, mimeType: 'audio/pcm;rate=16000' },
          });
        } else if (msg?.type === 'stop') {
          try {
            session.close();
          } catch {}
          session = null;
        }
      } catch {
        // ignore malformed frames
      }
    });

    clientWs.on('close', () => {
      closedByClient = true;
      if (session) {
        try {
          session.close();
        } catch {}
        session = null;
      }
    });
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Express server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
