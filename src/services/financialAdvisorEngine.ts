export interface ActionItem {
  title: string;
  desc: string;
  savingsMAD?: number;
  priority?: 'high' | 'medium' | 'low';
}

export interface SimulatorVerdict {
  canAffordNow: boolean;
  verdictText: string;
  suggestedEnvelope?: string;
  riskLevel?: string;
}

export interface AdvisorResponse {
  text: string;
  score: number;
  scoreLabel: string;
  scoreStatus: 'excellent' | 'good' | 'warning' | 'danger';
  actionItems: ActionItem[];
  simulatorVerdict?: SimulatorVerdict;
  followUpQuestions: string[];
}

/**
 * Builds a ready-to-paste expert prompt for Google Gemini Web / App
 */
export function buildGeminiExternalPrompt(
  budgetContext: any,
  query: string = '',
  _lang: string = 'ar'
): string {
  const salary = Number(budgetContext?.salary) || 0;
  const totalSpent = Number(budgetContext?.totalSpent) || 0;
  const solde = salary - totalSpent;
  const spentRatio = salary > 0 ? Math.round((totalSpent / salary) * 100) : 0;
  const items: any[] = Array.isArray(budgetContext?.items) ? budgetContext.items : [];
  const goals: any[] = Array.isArray(budgetContext?.savingsGoals) ? budgetContext.savingsGoals : [];

  const itemsList = items
    .map(
      (it: any) =>
        `- ${it.name}: المخصص ${Number(it.allocated || 0).toLocaleString('fr-FR')} درهم | المصروف: ${Number(it.spent || 0).toLocaleString('fr-FR')} درهم | المتبقي: ${Math.round((it.allocated || 0) - (it.spent || 0)).toLocaleString('fr-FR')} درهم`
    )
    .join('\n');

  const goalsList =
    goals.length > 0
      ? goals
          .map(
            (g: any) =>
              `- هدف ${g.title}: تم توفير ${Number(g.current || 0).toLocaleString('fr-FR')} درهم من أصل ${Number(g.target || 0).toLocaleString('fr-FR')} درهم (${g.progress || '0%'})`
          )
          .join('\n')
      : '- لا توجد أهداف مسجلة حالياً.';

  return `تفاصيل ميزانيتي ونظام الأظرفة المالية بالدرهم المغربي (MAD) لأخذ استشارتك المالية الدقيقة:

📊 ملخص وضعي المالي لهذا الشهر:
- الأجرة الشهرية الصافية: ${salary.toLocaleString('fr-FR')} درهم مغربي
- المصروف الإجمالي الفعلي حتى الآن: ${totalSpent.toLocaleString('fr-FR')} درهم (${spentRatio}%)
- الرصيد المتبقي المتاح في جيبي (Solde): ${solde.toLocaleString('fr-FR')} درهم مغربي

📁 تفاصيل أظرفة الميزانية الحالية:
${itemsList}

🎯 صناديق الأهداف والادخار:
${goalsList}

❓ سؤالي واستفساري المالي المحدد:
"${query || 'أريد تحليلاً مالياً استراتيجياً شاملاً لأظرفتي، وكيف أحسن التوفير وأتجنب أي ضغط مالي حتى موعد الأجرة القادمة بالدرهم المغربي.'}"

المطلوب منك كمستشار مالي خبير:
1. الإجابة المباشرة والدقيقة على سؤالي بأرقام بالدرهم المغربي (MAD).
2. نصائح عملية تناسب واقع المعيشة بالمغرب (الأسواق، الهري، الفواتير، الادخار).
3. خطة خطوة بخطوة لما يجب علي فعله الآن لحماية رصيدي المالي وتنميته.`;
}

/**
 * Intelligent Moroccan Financial Advisor Engine for Brother Fahd
 * Decodes exact question intent and crafts surgical, non-repetitive, real-data-backed financial analyses.
 */
export function generateExpertFinancialResponse(
  budgetContext: any,
  mode: string = 'balanced',
  prompt: string = '',
  simulationData?: any,
  _lang: string = 'ar'
): AdvisorResponse {
  const salary = Number(budgetContext?.salary) || 0;
  const totalSpent = Number(budgetContext?.totalSpent) || 0;
  const solde = salary - totalSpent;
  const spentRatio = salary > 0 ? Math.round((totalSpent / salary) * 100) : 0;
  const items: any[] = Array.isArray(budgetContext?.items) ? budgetContext.items : [];
  const goals: any[] = Array.isArray(budgetContext?.savingsGoals) ? budgetContext.savingsGoals : [];

  const now = new Date();
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const currentDay = now.getDate();
  const paydayStartDay = Math.max(1, Math.min(28, Number(budgetContext?.paydayStartDay) || 1));
  let remainingDays = Math.max(1, daysInMonth - currentDay);
  if (paydayStartDay > 1) {
    if (currentDay < paydayStartDay) {
      remainingDays = Math.max(1, paydayStartDay - currentDay);
    } else {
      remainingDays = Math.max(1, (daysInMonth - currentDay) + paydayStartDay);
    }
  }
  const unpaidFixedReserved = items.reduce((sum: number, it: any) => {
    if (it?.expenseType !== 'fixed') return sum;
    const alloc = Math.max(0, Number(it.allocated) || 0);
    const spent = Math.max(0, Number(it.spent) || 0);
    if (it.isPaid || (alloc > 0 && spent >= alloc)) return sum;
    return sum + Math.max(0, alloc - spent);
  }, 0);
  const dailySafeSpend = Math.max(0, Math.floor((solde - unpaidFixedReserved) / remainingDays));

  const q = (prompt || '').trim();
  const qLower = q.toLowerCase();

  // Extract numbers/prices (e.g., 300, 1500, 2000 MAD)
  const numberMatches = q.match(/\b\d+([.,]\d+)?\b/g);
  const extractedNum = numberMatches && numberMatches.length > 0 ? parseFloat(numberMatches[0].replace(',', '.')) : 0;
  const purchasePrice = Number(simulationData?.priceMAD) || (extractedNum > 0 ? extractedNum : 0);

  // Generic financial stop-words that must NEVER match an individual envelope on their own
  const GENERIC_FINANCIAL_WORDS = new Set([
    'مصروف', 'المصروف', 'مصاريف', 'المصاريف', 'صرف', 'صرفت', 'نصرف', 'صريف', 'فلوس',
    'درهم', 'دراهم', 'ميزانية', 'الميزانية', 'ظرف', 'الظرف', 'أظرفة', 'الأظرفة', 'شحال',
    'بشحال', 'واجب', 'الواجب', 'فاتورة', 'فواتير', 'أداء', 'شهر', 'شهري', 'شهرية',
    'دفع', 'سداد', 'خلاص', 'مالي', 'مالية', 'مبلغ', 'حساب', 'رصيد', 'نقص', 'زاد',
    'توفير', 'ادخار', 'هدف', 'أهداف', 'خطة', 'برنامج', 'اليوم', 'اليومي', 'يوميا',
    'الأسبوع', 'أسبوعي', 'الشهر', 'شهريا', 'العام', 'سقف', 'معدل', 'نسبة', 'شنو',
    'اشنو', 'كيفاش', 'واش', 'فين', 'ديال', 'ديالي', 'عندي', 'نقدر', 'ممكن', 'خاصني',
    'بغيت', 'عاوني', 'نصيحة', 'استشارة', 'تقرير', 'مرحبا', 'سلام', 'شياطة', 'طوارئ',
    'dépense', 'dépenses', 'budget', 'enveloppe', 'enveloppes', 'argent', 'solde', 'salaire', 'mois'
  ]);

  // Match specific budget envelope item ONLY if the question specifically targets that distinct envelope
  // (e.g. "ظرف الكراء", "مصروف الزوجة", "شحال متبقي في الويفي", "الوالدين")
  // and NOT when generic financial words like "مصروف" or "فاتورة" appear in general questions.
  const matchedItem = items.find((it: any) => {
    const rawName = (it.name || '').trim().toLowerCase();
    if (!rawName || rawName.length < 2) return false;

    // Full name match (only if not solely a generic financial word)
    if (rawName.length >= 4 && !GENERIC_FINANCIAL_WORDS.has(rawName) && qLower.includes(rawName)) {
      return true;
    }

    // Explicit mention with "ظرف" (e.g. "ظرف الكراء", "ظرف مصروف الزوجة")
    if (qLower.includes(`ظرف ${rawName}`) || qLower.includes(`ظرف ${rawName.replace(/^ال/, '')}`)) {
      return true;
    }

    // Extract distinctive keywords from the envelope name, stripping stop words
    const words = rawName
      .split(/[\s/\\-]+/)
      .map((w: string) => w.trim())
      .filter((w: string) => w.length >= 3 && !GENERIC_FINANCIAL_WORDS.has(w) && !GENERIC_FINANCIAL_WORDS.has(w.replace(/^ال/, '')));

    if (words.length === 0) return false;

    return words.some((distinctiveWord: string) => {
      const stripped = distinctiveWord.replace(/^ال/, '');
      if (stripped === 'زوجة' || stripped === 'زوجه') {
        return qLower.includes('زوجة') || qLower.includes('زوجتي') || qLower.includes('مدام') || qLower.includes('زوجه');
      }
      if (stripped === 'والد' || stripped === 'والدين') {
        return qLower.includes('والدين') || qLower.includes('والديا') || qLower.includes('أمي') || qLower.includes('أبي');
      }
      return qLower.includes(distinctiveWord) || (stripped.length >= 3 && qLower.includes(stripped));
    });
  });

  const overspentItems = items.filter((it: any) => Number(it.spent) > Number(it.allocated));
  const foodItems = items.filter(
    (it: any) => it.isWeeklyFood || (it.name && (it.name.includes('تغذية') || it.name.includes('أكل') || it.name.toLowerCase().includes('aliment')))
  );
  const totalFoodAlloc = foodItems.reduce((s: number, it: any) => s + (Number(it.allocated) || 0), 0);
  const totalFoodSpent = foodItems.reduce((s: number, it: any) => s + (Number(it.spent) || 0), 0);
  const foodRemaining = Math.max(0, totalFoodAlloc - totalFoodSpent);

  // Determine dynamic financial safety score
  let score = 88;
  let scoreStatus: 'excellent' | 'good' | 'warning' | 'danger' = 'excellent';
  let scoreLabel = 'تحكم مالي ممتاز وهامش أمان مطمئن';

  if (spentRatio > 100) {
    score = 42;
    scoreStatus = 'danger';
    scoreLabel = 'عجز مالي مؤقت يتطلب تجميد المصاريف الكمالية';
  } else if (spentRatio > 85) {
    score = 64;
    scoreStatus = 'warning';
    scoreLabel = 'ضغط مالي يقترب من سقف الشهر';
  } else if (spentRatio > 60) {
    score = 79;
    scoreStatus = 'good';
    scoreLabel = 'صرف متزن مع إمكانية زيادة الادخار';
  }

  let text = '';
  const actionItems: ActionItem[] = [];
  let simulatorVerdict: SimulatorVerdict | undefined = undefined;
  let followUpQuestions: string[] = [];

  // =========================================================================
  // 1. DEFICIT RESCUE & FAST RECOVERY (خطة الإنقاذ السريع وإطفاء العجز)
  // =========================================================================
  if (
    mode === 'deficit_rescue' ||
    qLower.includes('إنقاذ') ||
    qLower.includes('عجز') ||
    qLower.includes('طوارئ') ||
    qLower.includes('إطفاء العجز')
  ) {
    const overspentList = items.filter((it: any) => Number(it.spent || 0) > Number(it.allocated || 0));
    const totalDeficit = overspentList.reduce(
      (s: number, it: any) => s + (Number(it.spent || 0) - Number(it.allocated || 0)),
      0
    );
    const flexibleSurplusList = items.filter((it: any) => {
      const spent = Number(it.spent || 0);
      const alloc = Number(it.allocated || 0);
      return alloc > spent && it.category !== 'fixed' && !it.name.includes('كراء') && !it.name.includes('دين');
    });
    const totalSurplusAvailable = flexibleSurplusList.reduce(
      (s: number, it: any) => s + (Number(it.allocated || 0) - Number(it.spent || 0)),
      0
    );

    score = totalDeficit > 0 ? 55 : 88;
    scoreStatus = totalDeficit > 0 ? 'warning' : 'excellent';
    scoreLabel = totalDeficit > 0 ? 'خطة الإنقاذ وإعادة هيكلة الأظرفة' : 'الأظرفة آمنة بدون عجز مسجل';

    text = `**خطة الإنقاذ السريع وإعادة هيكلة الأظرفة لإطفاء العجز المالي بالكامل**:

### 🚨 تشخيص العجز المالي الحالي:
- **إجمالي العجز المرصود في الأظرفة المستنفذة:** **${totalDeficit.toLocaleString('fr-FR')} درهم**
- **الأظرفة التي سجلت استنزافاً:** ${
      overspentList.length > 0
        ? overspentList
            .map((o: any) => `"${o.name}" (تجاوز: ${(o.spent - o.allocated).toLocaleString('fr-FR')} د.م)`)
            .join('، ')
        : 'لا يوجد عجز مسجل، كافة الأظرفة مستقرة ومضبوطة ✓'
    }
- **الفائض المتاح في الأظرفة المرنة القابلة للترشيد:** **${totalSurplusAvailable.toLocaleString('fr-FR')} درهم**

### 🛠️ مصفوفة إعادة التوزيع الجراحية المقترحة للأخ فهد:
${
  totalDeficit > 0
    ? `1. **إعادة توجيه السيولة الفورية:** اقتطاع ${Math.min(
        totalDeficit,
        totalSurplusAvailable
      ).toLocaleString('fr-FR')} درهم من الأظرفة المرنة (شياطة الاحتياط، المتفرقات) لإطفاء عجز الأظرفة المنقضية فوراً دون المساس بمصاريف الكراء أو الديون.
2. **تجميد فوري للبنود المستنفذة:** أي مصروف جديد في البنود المتجاوزة يتم وقفه فوراً حتى حلول الأجرة القادمة.
3. **السقف اليومي الطارئ حتى الأجرة:** التزم بـ **${dailySafeSpend} درهم/يوم** فقط للأيام الـ ${remainingDays} المتبقية لحماية جيبك.`
    : `✅ أخي فهد، ميزانيتك ممتازة ولا تعاني من أي عجز في الوقت الحالي! يمكنك متابعة الصرف ضمن السقف اليومي الآمن (${dailySafeSpend} د.م/يوم).`
}`;

    actionItems.push({
      title: totalDeficit > 0 ? 'تفعيل إعادة التوزيع الجراحي بين الأظرفة' : 'تحويل الفائض لصندوق الطوارئ',
      desc: totalDeficit > 0 ? `إطفاء عجز بقيمة ${totalDeficit} د.م من شياطة التوفير` : `حجز الفائض المتبقي كصمام أمان`,
      savingsMAD: totalDeficit > 0 ? totalDeficit : Math.min(300, solde),
      priority: 'high',
    });

    followUpQuestions = [
      'كيف أوزع الفائض من شياطة الاحتياط؟',
      'ما هو السقف اليومي الصارم حتى يوم الأجرة؟',
      'كيف أتفادى تكرار استنزاف الأظرفة الشهر المقبل؟',
    ];

  // =========================================================================
  // 2. STRESS TEST & PURCHASE SIMULATOR (اختبار التحمل ومحاكي الشراء)
  // =========================================================================
  } else if (
    mode === 'stress_test' ||
    mode === 'simulator' ||
    qLower.includes('نشري') ||
    qLower.includes('شراء') ||
    qLower.includes('شري') ||
    simulationData ||
    (purchasePrice > 50 && (qLower.includes('واش') || qLower.includes('نقدر') || qLower.includes('بغيت')))
  ) {
    const cleanedItem = q
      .replace(/[\d.,]/g, '')
      .replace(/درهم|د\.م|dh|mad|واش|نقدر|نشري|شراء|بغيت|شحال|ثمن|ممكن|شريت|خاصني|ديال|؟|\?|!/gi, ' ')
      .replace(/(?:^|\s+)ب(?:\s+|$)/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const itemName =
      simulationData?.itemName ||
      (cleanedItem.length >= 2 ? cleanedItem : 'المشتريات المحددة');
    const price = purchasePrice > 0 ? purchasePrice : 500;
    const installments = Number(simulationData?.installments) || 1;
    const effectivePayment = installments > 1 ? Math.round(price / installments) : price;

    const canAfford = effectivePayment <= solde && (solde - effectivePayment) >= (salary * 0.15);
    const soldeAfter = solde - effectivePayment;

    simulatorVerdict = {
      canAffordNow: canAfford,
      verdictText: canAfford
        ? `أخي فهد العزيز، رصيدك المتبقي (${solde.toLocaleString('fr-FR')} د.م) يتحمل "${itemName}" بدفعة قدرها ${effectivePayment.toLocaleString('fr-FR')} د.م مع بقاء هامش أمان كافٍ (${soldeAfter.toLocaleString('fr-FR')} د.م).`
        : `أخي فهد، تحمل "${itemName}" بمبلغ ${price.toLocaleString('fr-FR')} د.م يشكل ضغطاً حرجاً على رصيدك المتبقي (${solde.toLocaleString('fr-FR')} د.م). يوصى بالتقسيط على 3 أشهر أو تأجيله.`,
      suggestedEnvelope: canAfford ? 'ظرف شياطة الاحتياط أو المتفرقات' : 'صندوق الأهداف والتوفير',
      riskLevel: canAfford ? 'منخفض ومقبول' : (installments > 1 ? 'متوسط' : 'مرتفع وحرج'),
    };

    text = `**نتائج اختبار التحمل المالي (Financial Stress-Test)** لقرار **"${itemName}"** بمبلغ **${price.toLocaleString('fr-FR')} درهم**:

### 🧪 نتائج سيناريوهات الأداء المقارنة:
1. **السيناريو أ (الأداء نقداً دفعة واحدة):**
   - الرصيد بعد الأداء: **${(solde - price).toLocaleString('fr-FR')} درهم**
   - السقف اليومي الجديد: **${Math.max(0, Math.floor((solde - price) / remainingDays))} درهم/يوم**
   - مستوى الأمان: ${price <= solde ? (solde - price >= salary * 0.15 ? '🟢 آمن ومتاح' : '🟡 ضيق وهامشي') : '🔴 عجز مؤكد'}

2. **السيناريو ب (التقسيط على دفعتين - 50% الآن و50% الشهر القادم):**
   - الدفعة الحالية: **${Math.round(price / 2).toLocaleString('fr-FR')} درهم**
   - الرصيد المتبقي: **${(solde - Math.round(price / 2)).toLocaleString('fr-FR')} درهم** (سقف يومي: ${Math.max(0, Math.floor((solde - Math.round(price / 2)) / remainingDays))} د.م)
   - مستوى الأمان: 🟢 خيار عملي متوازن

3. **السيناريو ج (الادخار المسبق عبر صندوق الأهداف):**
   - توفير ${Math.round(price / 3).toLocaleString('fr-FR')} درهم شهرياً لـ 3 أشهر والشراء نقداً بدون أي ضغط على الصالير.

### 💡 الخلاصة والتوصية الحاسمة للأخ فهد:
${
  canAfford
    ? `✅ يمكنك الشراء الآن بأمان مع اقتطاع المبلغ من شياطة الاحتياط دون المساس بأظرفة التغذية والكراء.`
    : `⚠️ نوصيك بعدم دفعه كاش دفعة واحدة، بل تقسيمه على دفعتين أو إدراجه ضمن صندوق الأهداف لتفادي الوقوع في ضائقة مالية قبل يوم الأجرة.`
}`;

    actionItems.push({
      title: canAfford ? `اقتطاع دفعة ${itemName} من شياطة التوفير` : `جدولة شراء ${itemName} عبر صندوق الأهداف`,
      desc: canAfford ? `الحفاظ على ${soldeAfter} د.م كصمام أمان لما تبقى من الشهر` : 'توفير ثلث المبلغ شهرياً لحماية التزاماتك الأساسية',
      savingsMAD: canAfford ? 0 : price,
      priority: 'high',
    });

    followUpQuestions = [
      'من أي ظرف أقتطع هذا الشراء إذا قررت تنفيذه؟',
      'شحال السقف اليومي اللي خاصني نلتزم بيه؟',
      'كيفاش نفتح هدف ادخاري لهذا الشراء؟',
    ];

  // =========================================================================
  // 3. NEW OPTION 1: MARKET & GROCERY EXPERT (خبير السويقة والهري)
  // =========================================================================
  } else if (
    mode === 'market_expert' ||
    qLower.includes('سويقة') ||
    qLower.includes('هري') ||
    qLower.includes('خضار') ||
    qLower.includes('جزار') ||
    qLower.includes('دجاج') ||
    qLower.includes('سوق أسبوعي') ||
    qLower.includes('تقضية')
  ) {
    const weeklyFoodTarget = Math.round(totalFoodAlloc / 4) || 600;
    const soukShare = Math.round(weeklyFoodTarget * 0.4);
    const heriShare = Math.round(weeklyFoodTarget * 0.3);
    const boucherieShare = Math.round(weeklyFoodTarget * 0.3);

    text = `**دليل خبير السويقة والهري** لتحقيق أقصى جودة بأقل تكلفة بالدرهم المغربي:

### 🛒 تشخيص ميزانية التغذية الحالية:
- **المخصص الشهري للتغذية:** **${totalFoodAlloc.toLocaleString('fr-FR')} درهم**
- **المصروف الفعلي المنفذ:** **${totalFoodSpent.toLocaleString('fr-FR')} درهم**
- **الرصيد المتبقي للتغذية:** **${foodRemaining.toLocaleString('fr-FR')} درهم**
- **المخصص الأسبوعي الموصى به:** **${weeklyFoodTarget} درهم/أسبوع**

### 📋 التوزيع الذهبي للتقضية الأسبوعية (${weeklyFoodTarget} د.م):
1. **السويقة للخضر والفواكه (40%):** حوالي **${soukShare} درهم** (الشراء باللائحة وفي أوقات الصباح الباكر أو نهاية السوق يمنحك أفضل سعر).
2. **محل الهري للمواد الجافة (30%):** حوالي **${heriShare} درهم** (الزيت، السكر، القطاني، الشاي، الدقيق - الشراء بالجملة أو العبوات الكبيرة يوفر 15% إلى 20%).
3. **الجزار، الدواجن والسمك (30%):** حوالي **${boucherieShare} درهم** (تنويع الوجبات بين السمك والقطاني يرفع القيمة الغذائية ويخفف فاتورة اللحوم الحمراء).

💡 **حيلة فهد للتوفير:** اسحب مبلغ الأسبوع (${weeklyFoodTarget} د.م) نقداً وضعه في ظرف مخصص، واترك بطاقتك البنكية في المنزل أثناء التقضية لتفادي الشراء العفوي!`;

    actionItems.push({
      title: 'الشراء باللائحة من محل الهري والسويقة',
      desc: `حصر ميزانية الأسبوع في سقف ${weeklyFoodTarget} درهم نقداً يوفر حوالي 300 د.م شهرياً`,
      savingsMAD: 300,
      priority: 'high',
    });

    followUpQuestions = [
      'كيف أقسم ميزانية الأسبوع الرابع من التغذية؟',
      'شحال السقف اليومي الآمن المتبقي لي؟',
      'كيف أرحل الفائض من ظرف التغذية لصندوق الطوارئ؟',
    ];

  // =========================================================================
  // 4. NEW OPTION 2: DEBT SNOWBALL & CREDIT CLEARANCE (تسريع سداد الديون والالتزامات)
  // =========================================================================
  } else if (
    mode === 'debt_snowball' ||
    qLower.includes('ديون') ||
    qLower.includes('دين') ||
    qLower.includes('سلف') ||
    qLower.includes('كريدي') ||
    qLower.includes('قرض') ||
    qLower.includes('تريطة')
  ) {
    const fixedDebts = items.filter(
      (it: any) => it.name && (it.name.includes('دين') || it.name.includes('قرض') || it.name.includes('سلف') || it.name.includes('بنك') || it.name.includes('تريطة'))
    );
    const totalDebtAlloc = fixedDebts.reduce((s: number, it: any) => s + (Number(it.allocated) || 0), 0);
    const monthlyExtraForDebt = Math.max(0, Math.round(solde * 0.25));

    text = `**خطة كرة الثلج (Snowball Strategy)** لتسريع التخلص من الديون والالتزامات المالية:

### 💳 الوضعية المالية للالتزامات والديون:
- **المخصص الشهري الحالي للديون والقروض:** **${totalDebtAlloc.toLocaleString('fr-FR')} درهم/شهر**
- **الرصيد المتاح حالياً للتسريع:** **${solde.toLocaleString('fr-FR')} درهم**
- **الفائض الممكن توجيهه لتسديد أصل الدين:** **${monthlyExtraForDebt} درهم** هذا الشهر.

### 🚀 خطة العمل للأخ فهد:
1. **طريقة كرة الثلج (الموصى بها):** رتّب ديونك من الأصغر مبلغاً إلى الأكبر، وسدد الدفعات الدنيا لجميع الديون، مع صب أي فائض إضافي (${monthlyExtraForDebt} د.م) في سداد أصغر دين حتى يختفي نهائياً.
2. **الراحة النفسية الفورية:** التخلص من أول دين صغير يحرر قسطه الشهري ويضاف مباشرة إلى سداد الدين التالي.
3. **تجميد الاستدانة الجديدة:** لا تأخذ أي سلف أو تقسيط استهلاكي جديد حتى تصفر قائمة الديون بالكامل.`;

    actionItems.push({
      title: 'تخصيص فائض الرصيد لسداد أصغر دين',
      desc: `توجيه ${monthlyExtraForDebt} د.م إضافية لسداد أصل الديون المستعجلة`,
      savingsMAD: monthlyExtraForDebt,
      priority: 'high',
    });

    followUpQuestions = [
      'كيف أرتب أولويات الفواتير والكراء هذا الشهر؟',
      'شحال السقف اليومي ديالي مع الالتزام بخطة الديون؟',
      'كيفاش نوفر من أظرفة الترفيه لصالح سداد الدين؟',
    ];

  // =========================================================================
  // 5. NEW OPTION 3: INVESTMENT & WEALTH GROWTH (تنمية الثروة واستثمار الفائض)
  // =========================================================================
  } else if (
    mode === 'investment_growth' ||
    qLower.includes('استثمار') ||
    qLower.includes('تنمية') ||
    qLower.includes('مشروع') ||
    qLower.includes('أرباح') ||
    qLower.includes('ذهب') ||
    qLower.includes('عقار')
  ) {
    const monthlyInvestCapacity = Math.round(salary * 0.15);
    const emergencyBufferNeeded = salary * 3;

    text = `**خارطة طريق بناء الثروة واستثمار الفائض المالي** بالدرهم المغربي:

### 📈 قدرتك المالية على الاستثمار:
- **الأجرة الشهرية:** ${salary.toLocaleString('fr-FR')} درهم
- **طاقة الاستثمار الشهرية المستهدفة (15%):** **${monthlyInvestCapacity.toLocaleString('fr-FR')} درهم/شهر**
- **الرصيد الحر المتاح حالياً:** **${solde.toLocaleString('fr-FR')} درهم**

### 🏗️ المراحل الثلاث لبناء الأمان المالي للأخ فهد:
1. **المرحلة 1: صمام الأمان (صندوق الطوارئ):** قبل الدخول في أي استثمار، احرص على تجميع ما يعادل 3 أشهر من الأساسيات (${emergencyBufferNeeded.toLocaleString('fr-FR')} د.م) في حساب توفير بنكي آمن سهل السحب.
2. **المرحلة 2: الاستثمار منخفض المخاطر بالمغرب:**
   - **الودائع لأجل (DAT) وحسابات التوفير البنكية:** تدر عائداً ثابتاً وتضمن بقاء رأس المال 100%.
   - **صناديق الاستثمار المشترك النقدية (OPCVM Monétaire):** تمنح عائداً يومياً تراكمياً مع سيولة عالية.
3. **المرحلة 3: الأصول الحقيقية طويلة المدى:** ادخار مبالغ منتظمة لشراء الذهب المادي (سبائك صغيرة معتمدة) أو المساهمة في أصل عقاري مدر للدخل.`;

    actionItems.push({
      title: `بناء محفظة استثمارية بـ ${monthlyInvestCapacity} د.م شهرياً`,
      desc: 'استثمار الفائض المنتظم في حسابات توفير آمنة يضمن نمواً تصاعدياً للمال',
      savingsMAD: monthlyInvestCapacity,
      priority: 'high',
    });

    followUpQuestions = [
      'شحال خاصني نجمع في صندوق الطوارئ أولاً؟',
      'كيفاش نستغل شياطة نهاية الشهر في الاستثمار؟',
      'ما هي أفضل طريقة لتوزيع الأجرة شهرياً؟',
    ];

  // =========================================================================
  // 6. DAILY SPENDING ALLOWANCE (شحال نصرف في النهار، السقف اليومي...)
  // =========================================================================
  } else if (
    qLower.includes('نهار') ||
    qLower.includes('يوميا') ||
    qLower.includes('سقف يومي') ||
    qLower.includes('معدل يومي') ||
    qLower.includes('شحال نصرف')
  ) {
    const foodDaily = Math.round(dailySafeSpend * 0.5);
    const personalDaily = Math.round(dailySafeSpend * 0.25);
    const bufferDaily = Math.max(0, dailySafeSpend - foodDaily - personalDaily);

    text = `إجابة مباشرة ودقيقة حول **السقف اليومي للصرف**:

### ⏱️ الحسابات المالية الدقيقة:
- **الرصيد الصافي المتاح في جيبك (Solde):** **${solde.toLocaleString('fr-FR')} درهم**
- **الأيام المتبقية حتى دورة الأجرة الجديدة:** **${remainingDays} يوماً**
- **السقف اليومي الآمن الموصى به:** **${dailySafeSpend} درهم/يوم**

### 📋 التوزيع الذكي المقترح لسقفك اليومي (${dailySafeSpend} د.م):
1. **المشتريات الطرية والتغذية اليومية (50%):** حوالي **${foodDaily} درهم/يوم** (خبز، حليب، خضار سريعة).
2. **المصاريف الشخصية والقهوة والتنقل (25%):** حوالي **${personalDaily} درهم/يوم**.
3. **هامش الأمان وشياطة اليوم (25%):** حوالي **${bufferDaily} درهم/يوم** (تتحول تلقائياً إلى رصيد الأيام الموالية إذا لم تصرفها).

💡 **قاعدة فهد الذهبية:** أي يوم يمر بصرف أقل من ${dailySafeSpend} درهم يرفع سقف الأيام القادمة ويصنع لك فائضاً محترماً في نهاية الشهر!`;

    actionItems.push({
      title: `الالتزام بسقف ${dailySafeSpend} د.م يومياً`,
      desc: 'حصر المصاريف اليومية في هذا الحد يضمن ختام الشهر المالي بفائض مريح',
      savingsMAD: Math.round(dailySafeSpend * 3),
      priority: 'high',
    });

    followUpQuestions = [
      'كيف أرشد مصاريف التغذية الأسبوعية؟',
      'شحال نقدر نوفر هذا الشهر إذا التزمت بالسقف؟',
      'ما هي الأظرفة التي يجب تجميدها حالياً؟',
    ];

  // =========================================================================
  // 7. OVERSPENT / AUSTERITY / TIGHT BUDGET (صرفت بزاف، الميزانية زيراتني، تقشف...)
  // =========================================================================
  } else if (
    mode === 'frugal' ||
    qLower.includes('صرفت بزاف') ||
    qLower.includes('زيراتني') ||
    qLower.includes('عيقت') ||
    qLower.includes('تقشف') ||
    qLower.includes('تسرب') ||
    qLower.includes('هدر')
  ) {
    const overspentText =
      overspentItems.length > 0
        ? overspentItems
            .map(
              (o: any) =>
                `- **${o.name}:** تم صرف ${Number(o.spent).toLocaleString('fr-FR')} د.م من أصل ${Number(o.allocated).toLocaleString('fr-FR')} د.م (تجاوز بـ +${Math.round(o.spent - o.allocated)} د.م)`
            )
            .join('\n')
        : '✅ لا يوجد أي ظرف تجاوز ميزانيته الرسمية حتى الآن.';

    text = `خطة الطوارئ والترشيد الفوري لاستعادة التحكم المالي الكامل:

### 🚨 فحص مناطق الضغط المالي:
- **نسبة استهلاك الأجرة حتى الآن:** **${spentRatio}%** (المصروف: ${totalSpent.toLocaleString('fr-FR')} د.م من أصل ${salary.toLocaleString('fr-FR')} د.م)
- **الرصيد المتبقي لحمايته:** **${solde.toLocaleString('fr-FR')} درهم**
- **الأيام المتبقية:** ${remainingDays} يوماً (السقف اليومي المشدد: **${dailySafeSpend} درهم/يوم**)

### 📌 تفاصيل الأظرفة المستنفدة:
${overspentText}

### 🛡️ خطة التدخل السريع للأخ فهد (7 أيام القادمة):
1. **تجميد فوري للكماليات:** أوقف أي مصاريف في المقاهي، المطاعم، أو الشراء العفوي لمدة أسبوع.
2. **التقضية باللائحة الصارمة:** شراء مستلزمات الأكل الأساسية فقط من السويقة والهري.
3. **الدفع نقداً فقط:** اسحب سقف اليوم (${dailySafeSpend} د.م) نقداً واترك البطاقة البنكية جانباً.`;

    actionItems.push({
      title: 'تجميد أظرفة الكماليات مؤقتاً',
      desc: 'وقف المصاريف غير الحيوية لمدة 7 أيام يوفر حوالي 400 درهم فوري',
      savingsMAD: 400,
      priority: 'high',
    });

    followUpQuestions = [
      'كيف أرشد مصاريف السويقة والهري في الأسبوع القادم؟',
      'شحال السقف اليومي الآمن حتى موعد الأجرة؟',
      'طريقة تغطية عجز الأظرفة من شياطة الاحتياط',
    ];

  // =========================================================================
  // 8. SAVINGS & GOALS ACCELERATION (كيفاش نوفر، شياطة، صناديق الأهداف، ادخار...)
  // =========================================================================
  } else if (
    mode === 'goals' ||
    qLower.includes('نوفر') ||
    qLower.includes('توفير') ||
    qLower.includes('ادخار') ||
    qLower.includes('شياطة') ||
    qLower.includes('هدف') ||
    qLower.includes('أهداف') ||
    qLower.includes('صندوق')
  ) {
    const targetSavings = Math.round(salary * 0.2);
    const activeGoalsText =
      goals.length > 0
        ? goals
            .map(
              (g: any) =>
                `- **${g.title}:** تم تجميع ${Number(g.currentAmount || 0).toLocaleString('fr-FR')} د.م من أصل ${Number(g.targetAmount || 0).toLocaleString('fr-FR')} د.م`
            )
            .join('\n')
        : '📌 لم تسجل بعد أهدافاً مخصصة في قسم الأهداف والصناديق.';

    text = `استراتيجية تعظيم التوفير وتسريع صناديق الأهداف بالدرهم المغربي:

### 💰 قدرتك الادخارية الشهرية المستهدفة:
- **المعدل الذهبي للتوفير (20% من الأجرة):** **${targetSavings.toLocaleString('fr-FR')} درهم شهرياً**
- **الرصيد المتاح حالياً:** **${solde.toLocaleString('fr-FR')} درهم**
- **المصروف الفعلي حتى الآن:** ${totalSpent.toLocaleString('fr-FR')} درهم (${spentRatio}%)

### 🎯 وضعية صناديقك المالية الحالية:
${activeGoalsText}

### 🚀 خطة الأخ فهد لضخ السيولة في الادخار:
1. **ترحيل شياطة نهاية الأسبوع:** كل درهم يتبقى في ظرف الأسبوع يوم الأحد، حوّله مباشرة لصندوق الطوارئ.
2. **عزل الادخار في بداية الشهر:** عند دخول الأجرة، اسحب 15% إلى 20% فوراً وضعها في حساب التوفير قبل بدء الصرف.
3. **صندوق الأهداف الاستراتيجية:** وجّه الفائض للأهداف الأكثر أولوية لحمايتها من الاستهلاك اليومي.`;

    actionItems.push({
      title: `تخصيص ${targetSavings} د.م للادخار شهرياً`,
      desc: 'تطبيق قاعدة الادخار أولاً عند استلام الراتب يعزز صمام الأمان المالي',
      savingsMAD: targetSavings,
      priority: 'high',
    });

    followUpQuestions = [
      'كيف أوزع الفائض على صناديق الأهداف؟',
      'شحال السقف اليومي ديالي حالياً؟',
      'طريقة تطبيق قاعدة 50/30/20 على أجرتي',
    ];

  // =========================================================================
  // 8. SPECIFIC ENVELOPE / ITEM QUERY (كراء، والدين، زوجتي، ويفي، بنزين، ماء...)
  // =========================================================================
  } else if (matchedItem) {
    const itemAlloc = Number(matchedItem.allocated) || 0;
    const itemSpent = Number(matchedItem.spent) || 0;
    const itemRem = itemAlloc - itemSpent;
    const itemRatio = itemAlloc > 0 ? Math.round((itemSpent / itemAlloc) * 100) : 0;
    const isPaid = matchedItem.isPaid;
    const dueDay = matchedItem.dueDay;

    text = `الفحص المالي المباشر والدقيق لظرف **"${matchedItem.name}"**:

### 📊 الوضعية المالية لظرف ${matchedItem.name}:
- **المبلغ المخصص في الميزانية:** **${itemAlloc.toLocaleString('fr-FR')} درهم**
- **المصروف الفعلي حتى الآن:** **${itemSpent.toLocaleString('fr-FR')} درهم** (تم استهلاك **${itemRatio}%**)
- **الرصيد المتبقي في الظرف:** **${itemRem.toLocaleString('fr-FR')} درهم**
- **حالة الأداء والأجل:** ${isPaid ? '✅ تم أداؤه وتسجيله بنجاح' : dueDay ? `⏳ مستحق في يوم ${dueDay} من الشهر` : 'غير مسجل كمدفوع بعد'}

### 💡 الرأي المالي والتوجيه للأخ فهد:
${itemRem > 0 
  ? `✅ ما زال لديك فائض أمان قدره **${itemRem.toLocaleString('fr-FR')} درهم** في هذا الظرف. إذا كان المصروف دورياً، احرص على حجز هذا المبلغ حتى يحين موعد أدائه.` 
  : itemRem === 0 
  ? `⚖️ تم استهلاك ميزانية ظرف "${matchedItem.name}" بالكامل (100%). لا تقم بأي صرف إضافي منه حتى بداية الشهر المالي القادم.` 
  : `⚠️ تم تسجيل تجاوز في هذا الظرف بمقدار **${Math.abs(itemRem).toLocaleString('fr-FR')} درهم**. يوصى باقتطاع هذا الفارق من ظرف المتفرقات أو شياطة التغذية لتسوية التوازن.`}

📌 **الرصيد العام المتاح في جيبك حالياً:** **${solde.toLocaleString('fr-FR')} درهم** (سقف يومي: **${dailySafeSpend} درهم/يوم** على مدى ${remainingDays} يوماً).`;

    actionItems.push({
      title: itemRem < 0 ? `تغطية عجز ظرف ${matchedItem.name}` : `حماية متبقي ظرف ${matchedItem.name}`,
      desc: itemRem < 0 ? `اقتطاع ${Math.abs(itemRem)} د.م من شياطة الاحتياط` : `تثبيت ${itemRem} د.م المتبقية حتى نهاية الشهر`,
      savingsMAD: Math.max(0, itemRem),
      priority: itemRem < 0 ? 'high' : 'medium',
    });

    followUpQuestions = [
      `كيف أعدل مخصص ظرف ${matchedItem.name} للشهر المقبل؟`,
      `شحال السقف اليومي ديالي حتى نهاية الشهر؟`,
      `كيف أضمن سداد كافة الالتزامات في موعدها؟`,
    ];

  // =========================================================================
  // 9. 50/30/20 RULE & STRATEGY COMPARISON (قاعدة 50 30 20، توزيع الأجرة...)
  // =========================================================================
  } else if (
    qLower.includes('50') ||
    qLower.includes('30') ||
    qLower.includes('20') ||
    qLower.includes('توزيع') ||
    qLower.includes('طريقة')
  ) {
    const needs = Math.round(salary * 0.5);
    const wants = Math.round(salary * 0.3);
    const savings = Math.round(salary * 0.2);

    text = `مقارنة ميزانيتك الحالية مع **قاعدة 50/30/20 الاقتصادية العالمية**:

### 📐 التوزيع النظري المثالي لأجرتك (${salary.toLocaleString('fr-FR')} د.م):
1. **الأساسيات والالتزامات الثابتة (50%):** **${needs.toLocaleString('fr-FR')} درهم** (الكراء، الفواتير، التغذية الأساسية).
2. **الرغبات والمناسبات والكماليات (30%):** **${wants.toLocaleString('fr-FR')} درهم** (المقاهي، اللباس، الترفيه، العطل).
3. **الادخار وبناء المستقبل وسداد الديون (20%):** **${savings.toLocaleString('fr-FR')} درهم** (صندوق الطوارئ، شياطة الاستثمار).

### 💡 تقييم وضعيتك الفعلية:
- **المصروف الإجمالي الفعلي حتى اليوم:** ${totalSpent.toLocaleString('fr-FR')} درهم (**${spentRatio}%** من الأجرة).
- **الرصيد المتبقي الحر:** **${solde.toLocaleString('fr-FR')} درهم**.
- يمكنك اعتماد هذا النمط بنقرة واحدة من شريط "نمط توزيع الميزانية" في واجهة الأظرفة ليتم ضبط النسب تلقائياً دون المساس برصيدك.`;

    actionItems.push({
      title: 'اعتماد توزيع 50/30/20 بنقرة واحدة',
      desc: 'موازنة الأظرفة تمنع طغيان الكماليات على الأساسيات والادخار',
      savingsMAD: savings,
      priority: 'medium',
    });

    followUpQuestions = [
      'شحال السقف اليومي الآمن حتى موعد الأجرة؟',
      'كيف أرشد مصاريف التغذية الأسبوعية؟',
      'كيفاش نشري حاجة جديدة بلا ما نكسر الميزانية؟',
    ];

  // =========================================================================
  // 10. PAYDAY CYCLE & SALARY INQUIRY (فوقاش الأجرة، يوم دخول الأجرة...)
  // =========================================================================
  } else if (
    qLower.includes('أجرة') ||
    qLower.includes('راتب') ||
    qLower.includes('دخول الأجرة') ||
    qLower.includes('شهر مالي') ||
    qLower.includes('فوقاش')
  ) {
    const paydayDay = Number(budgetContext?.paydayStartDay) || 1;

    text = `بخصوص **دورة الأجرة والشهر المالي**:
- **الأجرة الشهرية المعتمدة:** **${salary.toLocaleString('fr-FR')} درهم**
- **يوم بداية الشهر المالي المعتمد:** **يوم ${paydayDay} من كل شهر**
- **الرصيد المتاح حالياً:** **${solde.toLocaleString('fr-FR')} درهم**

💡 **ميزة دورة الأجرة في ميزانيتي:**
عند حلول يوم ${paydayDay} من كل شهر، يهنئك التطبيق بمناسبة دخول الأجرة، ويضيف مبلغ الأجرة تلقائياً إلى رصيدك، مع إتاحة خيار ترحيل الفائض المتبقي إلى صندوق الطوارئ أو ميزانية الشهر الجديد بنقرة زر واحدة.`;

    actionItems.push({
      title: 'تأكيد موعد دورة الأجرة',
      desc: `تثبيت يوم ${paydayDay} كبداية للشهر المالي لضمان الانضباط التلقائي`,
      savingsMAD: 0,
      priority: 'high',
    });

    followUpQuestions = [
      'كيف أرحل الفائض نهاية الشهر؟',
      'شحال السقف اليومي المتبقي لي حالياً؟',
      'كيفاش نوفر من الأجرة القادمة؟',
    ];

  // =========================================================================
  // 11. DIRECT ACCURATE ANSWER TO ANY CUSTOM QUESTION
  // =========================================================================
  } else {
    text = `إجابة مباشرة ومخصصة 100% لسؤالك: **"${q}"**:

### 🔍 المعطيات المالية الحقيقية المرتبطة باستفسارك:
- **الرصيد المتاح حالياً في جيبك (Solde):** **${solde.toLocaleString('fr-FR')} درهم**
- **الأجرة الشهرية المعتمدة:** ${salary.toLocaleString('fr-FR')} درهم (تم استهلاك **${spentRatio}%** حتى اليوم)
- **الأيام المتبقية حتى دورة الأجرة:** **${remainingDays} يوماً**
- **السقف اليومي الآمن للصرف:** **${dailySafeSpend.toLocaleString('fr-FR')} درهم/يوم**

### 💡 التحليل المالي والتوجيه العملي للأخ فهد:
1. **الانسجام مع الرصيد:** أي قرار مالي بخصوص هذا الاستفسار يجب أن يحترم سقف رصيدك المتاح (${solde.toLocaleString('fr-FR')} د.م) دون المساس بهامش أمان الأساسيات.
2. **تحديد الظرف المالي:** اربط هذا المصروف أو التساؤل بظرفه المناسب (سواء كان من أظرفة الأساسيات، الكماليات، أو شياطة الاحتياط).
3. **الحفاظ على الوتيرة اليومية:** حافظ على وتيرة صرف لا تتعدى ${dailySafeSpend} درهم يومياً لضمان إنهاء الشهر المالي بفائض مالي مريح.`;

    actionItems.push({
      title: `ملاءمة "${q.slice(0, 30)}" مع السقف اليومي`,
      desc: `الحفاظ على معدل صرف ${dailySafeSpend} د.م يومياً لحماية الرصيد`,
      savingsMAD: Math.round(dailySafeSpend * 2),
      priority: 'high',
    });

    followUpQuestions = [
      'كيف أرشد مصاريف التغذية في الأسابيع القادمة؟',
      'شحال نقدر نوفر هذا الشهر إذا التزمت بالسقف؟',
      'طريقة تحويل الفائض إلى صندوق الأهداف',
    ];
  }

  return {
    text,
    score,
    scoreLabel,
    scoreStatus,
    actionItems,
    simulatorVerdict,
    followUpQuestions,
  };
}
