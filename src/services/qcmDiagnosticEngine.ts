export interface QcmOption {
  id: 'A' | 'B' | 'C' | 'D';
  labelAr: string;
  labelFr: string;
  signal: 'analytical' | 'cautious' | 'balanced' | 'impulsive';
  analystNoteAr: string;
  analystNoteFr: string;
}

export interface QcmQuestion {
  id: string;
  categoryAr: string;
  categoryFr: string;
  questionAr: string;
  questionFr: string;
  options: QcmOption[];
}

export interface QcmAnswerRecord {
  questionId: string;
  optionId: 'A' | 'B' | 'C' | 'D';
  customNote?: string;
}

export interface QcmPillarScore {
  id: string;
  labelAr: string;
  labelFr: string;
  score: number;
  note: string;
}

export interface QcmDiagnosticReport {
  generatedAt: string;
  overallScore: number;
  profileTitle: string;
  profileBadge: string;
  executiveSummary: string;
  pillars: QcmPillarScore[];
  strengths: string[];
  risks: string[];
  actionPlan: Array<{
    title: string;
    detail: string;
    impactMAD: number;
    priority: 'high' | 'medium' | 'low';
  }>;
  communicationAnalysis: {
    styleTitle: string;
    decisionClarity: number;
    disciplineReadiness: number;
    toneSummary: string;
    coachingApproach: string;
    communicationHabits: string[];
  };
  modelUsed?: string;
}

export function buildAdvisorQcmQuestions(budgetContext: any): QcmQuestion[] {
  const salary = Number(budgetContext?.salary) || 0;
  const totalSpent = Number(budgetContext?.totalSpent) || 0;
  const solde = salary - totalSpent;
  const spentRatio = salary > 0 ? Math.round((totalSpent / salary) * 100) : 0;
  const items: any[] = Array.isArray(budgetContext?.items) ? budgetContext.items : [];
  const overspentCount = items.filter((it) => Number(it.spent) > Number(it.allocated)).length;
  const soldeFmt = Math.round(solde).toLocaleString('fr-FR');

  return [
    {
      id: 'q1_priority',
      categoryAr: 'الأولوية المالية',
      categoryFr: 'Priorité financière',
      questionAr: `رصيدك المتاح حالياً هو ${soldeFmt} د.م (استهلاك ${spentRatio}%). ما هو هدفك الرئيسي لبقية هذا الشهر المالي؟`,
      questionFr: `Votre solde actuel est de ${soldeFmt} MAD (${spentRatio}% dépensé). Quelle est votre priorité immédiate ?`,
      options: [
        {
          id: 'A',
          labelAr: 'تأمين كافة الفواتير والثوابت أولاً قبل أي مصروف إضافي',
          labelFr: 'Sécuriser toutes les charges fixes avant toute dépense extra',
          signal: 'analytical',
          analystNoteAr: 'اختيار منهجي سليم: تأمين الثوابت يحمي استقرار باقي الشهر.',
          analystNoteFr: 'Choix méthodique : sécuriser les charges fixes protège tout le cycle.',
        },
        {
          id: 'B',
          labelAr: 'التركيز على ضبط ميزانية التغذية الأسبوعية والسويقة',
          labelFr: 'Maîtriser le budget alimentaire hebdomadaire et les courses',
          signal: 'balanced',
          analystNoteAr: 'ممتاز، فالتغذية غالباً ما تمثل المحرك الأكبر للسيولة النقدية.',
          analystNoteFr: 'Pertinent : l’alimentaire est le levier le plus réactif du mois.',
        },
        {
          id: 'C',
          labelAr: 'إنهاء الشهر بأكبر فائض ممكن وتحويله لصندوق الطوارئ',
          labelFr: 'Maximiser le surplus final pour renforcer l’épargne',
          signal: 'cautious',
          analystNoteAr: 'طموح ادخاري ممتاز! سأحسب لك الهامش الآمن لتحقيق ذلك.',
          analystNoteFr: 'Excellente ambition d’épargne ! Je vais chiffrer votre marge réaliste.',
        },
        {
          id: 'D',
          labelAr: 'التعامل بمرونة حسب الظروف دون التزام بسقف محدد يومياً',
          labelFr: 'Gérer au jour le jour sans plafond strict',
          signal: 'impulsive',
          analystNoteAr: 'أفهم حاجتك للمرونة، وسأقترح لك إطاراً خفيفاً يحمي رصيدك دون تعقيد.',
          analystNoteFr: 'Je comprends ce besoin de souplesse ; je proposerai des repères simples.',
        },
      ],
    },
    {
      id: 'q2_impulse',
      categoryAr: 'اتخاذ قرار الشراء',
      categoryFr: 'Décision d’achat',
      questionAr: 'عندما يظهر لك عرض شراء مغرٍ أو طلب طارئ غير مخطط له في الميزانية، كيف تتصرف غالباً؟',
      questionFr: 'Face à une offre tentante ou une dépense imprévue, quelle est votre réaction habituelle ?',
      options: [
        {
          id: 'A',
          labelAr: 'أفحص الرصيد المتبقي في الظرف أولاً وأنتظر 24 ساعة قبل القرار',
          labelFr: 'Je vérifie l’enveloppe concernée et j’attends 24 heures',
          signal: 'analytical',
          analystNoteAr: 'قاعدة 24 ساعة من أقوى مهارات التحكم المالي.',
          analystNoteFr: 'La règle des 24h est l’un des meilleurs remparts financiers.',
        },
        {
          id: 'B',
          labelAr: 'أقارن السعر وأحاول اقتطاع المبلغ من ظرف مرن آخر',
          labelFr: 'Je rééquilibre en prélevant sur une enveloppe secondaire',
          signal: 'balanced',
          analystNoteAr: 'مرونة منضبطة تحافظ على توازن الأظرفة.',
          analystNoteFr: 'Rééquilibrage discipliné qui préserve l’équilibre global.',
        },
        {
          id: 'C',
          labelAr: 'أتراجع غالباً خوفاً من حدوث عجز قبل يوم الأجرة',
          labelFr: 'Je renonce par prudence pour éviter un découvert',
          signal: 'cautious',
          analystNoteAr: 'حس وقائي عالٍ يحمي الجيب من المفاجآت.',
          analystNoteFr: 'Réflexe protecteur élevé contre les tensions de fin de mois.',
        },
        {
          id: 'D',
          labelAr: 'أشتريه مباشرة ثم أحاول تعويض الفارق لاحقاً خلال الأسبوع',
          labelFr: 'J’achète sur le moment et j’essaie de compenser ensuite',
          signal: 'impulsive',
          analystNoteAr: 'صراحتك مهمة جداً هنا — سأضع لك مصدّ أمان يمنع ضغط نهاية الشهر.',
          analystNoteFr: 'Merci pour votre franchise — nous allons intégrer un coussin dédié.',
        },
      ],
    },
    {
      id: 'q3_tracking',
      categoryAr: 'أسلوب التتبع',
      categoryFr: 'Habitude de suivi',
      questionAr: 'كيف تفضل تنظيم متابعتك اليومية للمصاريف وأظرفة التغذية؟',
      questionFr: 'Quel rythme de suivi budgétaire vous correspond le mieux ?',
      options: [
        {
          id: 'A',
          labelAr: 'تسجيل كل عملية بالدرهم وتحديث الأظرفة فورياً في نفس اليوم',
          labelFr: 'Enregistrer chaque dépense au dirham près le jour même',
          signal: 'analytical',
          analystNoteAr: 'دقة محاسبية عالية تمنحك وضوحاً لحظياً.',
          analystNoteFr: 'Rigueur comptable qui garantit une visibilité immédiate.',
        },
        {
          id: 'B',
          labelAr: 'مراجعة مجمعة كل 2 إلى 3 أيام مع مطابقة رصيد الجيب',
          labelFr: 'Faire le point tous les 2 à 3 jours avec ajustement de poche',
          signal: 'balanced',
          analystNoteAr: 'إيقاع عملي ومتوازن يسهل الاستمرار عليه.',
          analystNoteFr: 'Cadence réaliste et durable sur le long terme.',
        },
        {
          id: 'C',
          labelAr: 'مراجعة أسبوعية فقط مع الاعتماد على تنبيهات تجاوز السقف',
          labelFr: 'Suivi hebdomadaire avec alertes de seuil uniquement',
          signal: 'cautious',
          analystNoteAr: 'الاعتماد على التنبيهات التلقائية يقلل الجهد الذهني.',
          analystNoteFr: 'Les alertes de seuil allègent efficacement votre suivi.',
        },
        {
          id: 'D',
          labelAr: 'أراجع الحساب فقط عندما أشعر أن السيولة بدأت تنخفض',
          labelFr: 'Je consulte surtout quand je sens le solde baisser',
          signal: 'impulsive',
          analystNoteAr: 'إشارة واضحة: تفعيل المهام اليدوية والتنبيه سيريحك كثيراً.',
          analystNoteFr: 'Signal utile : de courts rappels automatiques vous éviteront les surprises.',
        },
      ],
    },
    {
      id: 'q4_accounts',
      categoryAr: 'توزيع الحسابات',
      categoryFr: 'Répartition des comptes',
      questionAr: 'في إدارة أموالك بين الجيب النقدي (Espèces) وCIH والتجاري وفا بنك، ما الوضع الأقرب إليك؟',
      questionFr: 'Comment gérez-vous vos flux entre Espèces, CIH et Attijariwafa Bank ?',
      options: [
        {
          id: 'A',
          labelAr: 'تخصيص النقدي للأكل واليومي، والبنك للفواتير والادخار بدقة',
          labelFr: 'Espèces pour le quotidien, banques réservées aux charges fixes et épargne',
          signal: 'analytical',
          analystNoteAr: 'أفضل هيكلة مالية لتفادي الخلط بين المصاريف الثابتة واليومية.',
          analystNoteFr: 'Architecture idéale pour isoler le quotidien des prélèvements fixes.',
        },
        {
          id: 'B',
          labelAr: 'توزيع متوازن مع تحويلات عند الحاجة بين الحسابات',
          labelFr: 'Répartition souple avec virements ponctuels selon besoin',
          signal: 'balanced',
          analystNoteAr: 'جيد جداً، مع الحرص على توثيق التحويلات في نافذة الحسابات.',
          analystNoteFr: 'Très bien, veillez juste à tracer chaque virement interne.',
        },
        {
          id: 'C',
          labelAr: 'أحتفظ بأغلب الرصيد في البنك وأسحب مبالغ صغيرة متكررة',
          labelFr: 'Majorité en banque avec petits retraits fréquents',
          signal: 'cautious',
          analystNoteAr: 'السحوبات الصغيرة المتكررة قد تسبب ضبابية؛ سأقترح سقف سحب أسبوعي.',
          analystNoteFr: 'Les petits retraits fréquents créent du flou ; un plafond hebdo aidera.',
        },
        {
          id: 'D',
          labelAr: 'أصرف من المتاح في يدي أو البطاقة دون فصل واضح بين الحسابات',
          labelFr: 'Je paie selon ce qui est disponible sans séparation stricte',
          signal: 'impulsive',
          analystNoteAr: 'فصل الحسابات سيمنحك تحكماً فورياً في الرصيد المتاح.',
          analystNoteFr: 'Séparer les usages clarifiera immédiatement votre trésorerie.',
        },
      ],
    },
    {
      id: 'q5_overspend',
      categoryAr: 'معالجة التجاوزات',
      categoryFr: 'Gestion des écarts',
      questionAr:
        overspentCount > 0
          ? `لديك حالياً ${overspentCount} ظرف متجاوز للسقف. كيف تتعامل عادة مع تجاوز ظرف معين؟`
          : 'إذا حدث وتجاوز أحد الأظرفة المبلغ المخصص له خلال الشهر، ما خطوتك الأولى؟',
      questionFr:
        overspentCount > 0
          ? `${overspentCount} enveloppe(s) dépassent actuellement leur plafond. Comment réagissez-vous ?`
          : 'Si une enveloppe dépasse son budget en cours de mois, quelle est votre première action ?',
      options: [
        {
          id: 'A',
          labelAr: 'أجمد الظرف وأعوض الفرق فوراً من ظرف كمالي فائض',
          labelFr: 'Je gèle l’enveloppe et compense depuis une enveloppe secondaire',
          signal: 'analytical',
          analystNoteAr: 'معالجة متزنة تحافظ على توازن الأجرة دون مساس بالمدخرات.',
          analystNoteFr: 'Correction propre qui préserve le budget global.',
        },
        {
          id: 'B',
          labelAr: 'أعدل خطة الأسبوع الموالي لخفض الصرف التدريجي',
          labelFr: 'J’ajuste le rythme de la semaine suivante progressivement',
          signal: 'balanced',
          analystNoteAr: 'نهج واقعي يمنع الصدمة ويحافظ على الاستمرارية.',
          analystNoteFr: 'Approche progressive qui évite les coupes brutales.',
        },
        {
          id: 'C',
          labelAr: 'أوقف جميع المصاريف غير الضرورية تماماً حتى يوم الأجرة',
          labelFr: 'Je passe immédiatement en mode protection stricte',
          signal: 'cautious',
          analystNoteAr: 'رد فعل حازم يحمي الرصيد النهائي بقوة.',
          analystNoteFr: 'Réaction ferme très efficace pour sauver la fin de cycle.',
        },
        {
          id: 'D',
          labelAr: 'أترك الأمر لنهاية الشهر أو أؤجله دون تسوية مباشرة',
          labelFr: 'Je laisse passer jusqu’à la fin du mois sans rééquilibrer',
          signal: 'impulsive',
          analystNoteAr: 'تأجيل التسوية يضاعف العجز؛ أداة التسوية الفورية ستحل ذلك بسهولة.',
          analystNoteFr: 'Reporter le rééquilibrage accentue l’écart ; nous allons l’automatiser.',
        },
      ],
    },
    {
      id: 'q6_communication_obstacle',
      categoryAr: 'التواصل المالي',
      categoryFr: 'Communication financière',
      questionAr: 'في حوارك مع نفسك أو مع الأسرة حول المصاريف، أين يكمن التحدي الأكبر؟',
      questionFr: 'Dans vos échanges personnels ou familiaux sur l’argent, quel est le principal défi ?',
      options: [
        {
          id: 'A',
          labelAr: 'ترجمة الأرقام والمخاوف إلى خطة واضحة وهادئة يتفق عليها الجميع',
          labelFr: 'Transformer les chiffres en plan clair, calme et partagé',
          signal: 'analytical',
          analystNoteAr: 'وعي تواصلي ناضج يركز على الحلول لا اللوم.',
          analystNoteFr: 'Maturité relationnelle centrée sur la clarté et l’adhésion.',
        },
        {
          id: 'B',
          labelAr: 'إيجاد توازن بين تلبية الطلبات العائلية والالتزام بسقف الميزانية',
          labelFr: 'Concilier les besoins familiaux et la limite budgétaire',
          signal: 'balanced',
          analystNoteAr: 'هذا التحدي شائع، وتحديد ظرف واضح للطلبات يحل 80% من التوتر.',
          analystNoteFr: 'Défi courant qu’une enveloppe dédiée résout avec souplesse.',
        },
        {
          id: 'C',
          labelAr: 'القلق الزائد من المصاريف المفاجئة وصعوبة التنازل عن الاحتياط',
          labelFr: 'L’anxiété face aux imprévus et la difficulté à lâcher prise',
          signal: 'cautious',
          analystNoteAr: 'مهم جداً: الأرقام الواضحة ستمنحك الطمأنينة وتخفف التوتر.',
          analystNoteFr: 'Des repères chiffrés précis réduiront nettement cette charge mentale.',
        },
        {
          id: 'D',
          labelAr: 'صعوبة قول "لا" أو تأجيل الطلبات الفورية وقت الحماس أو الضغط',
          labelFr: 'La difficulté à dire non ou différer sous la pression du moment',
          signal: 'impulsive',
          analystNoteAr: 'سنجهز لك عبارات تواصل عملية ولطيفة لحماية ميزانيتك بذكاء.',
          analystNoteFr: 'Nous préparerons des phrases simples et sereines pour dire non sans conflit.',
        },
      ],
    },
    {
      id: 'q7_advisor_tone',
      categoryAr: 'أسلوب الاستشارة والتواصل',
      categoryFr: 'Style de communication souhaité',
      questionAr: 'كيف تفضل أن يتواصل معك المستشار المالي ويقنعك بالقرار الأنسب؟',
      questionFr: 'Comment préférez-vous que votre analyste communique avec vous ?',
      options: [
        {
          id: 'A',
          labelAr: 'أرقام مباشرة، نسب مئوية دقيقة، وحكم واضح بدون مجاملة',
          labelFr: 'Chiffres directs, ratios précis et verdict sans détour',
          signal: 'analytical',
          analystNoteAr: 'تم اعتماد الأسلوب المباشر المختصر بالأرقام الحقيقية.',
          analystNoteFr: 'Style analytique direct activé pour vos prochains bilans.',
        },
        {
          id: 'B',
          labelAr: 'حوار متزن يجمع بين التشجيع والحلول العملية الممكنة',
          labelFr: 'Dialogue équilibré mêlant encouragement et étapes réalistes',
          signal: 'balanced',
          analystNoteAr: 'أسلوب الشراكة المتزن هو الأنسب للاستمرار طويل الأمد.',
          analystNoteFr: 'Une approche de partenariat équilibré favorise la régularité.',
        },
        {
          id: 'C',
          labelAr: 'خطة وقائية هادئة تركز على تقليل المخاطر خطوة بخطوة',
          labelFr: 'Plan prudent axé sur la réduction progressive des risques',
          signal: 'cautious',
          analystNoteAr: 'التركيز على صمام الأمان المالي سيمنحك راحة بال واضحة.',
          analystNoteFr: 'La priorité sera mise sur la sécurisation progressive.',
        },
        {
          id: 'D',
          labelAr: 'توجيهات قصيرة وسريعة وقابلة للتنفيذ فوراً في 5 دقائق',
          labelFr: 'Actions très courtes et immédiates applicables en 5 minutes',
          signal: 'impulsive',
          analystNoteAr: 'ممتاز: سأركز على خطوات سريعة الأثر بعيداً عن الإطالة.',
          analystNoteFr: 'Parfait : priorité aux actions immédiates à fort impact.',
        },
      ],
    },
    {
      id: 'q8_horizon',
      categoryAr: 'رؤية الـ 30 يوماً',
      categoryFr: 'Cap des 30 jours',
      questionAr: 'ما الإنجاز المالي الذي سيسعدك تحقيقه عند دخول الأجرة القادمة؟',
      questionFr: 'Quel résultat vous rendrait le plus satisfait lors de votre prochaine paie ?',
      options: [
        {
          id: 'A',
          labelAr: 'إنهاء الشهر بفائض صافٍ ≥ 15% من الأجرة مع صفر تجاوزات',
          labelFr: 'Clôturer avec ≥ 15% d’épargne nette et zéro dépassement',
          signal: 'analytical',
          analystNoteAr: 'هدف قياسي واضح! سأصمم لك خطة الوصول إليه بدقة.',
          analystNoteFr: 'Objectif mesurable clair — traçons la trajectoire exacte.',
        },
        {
          id: 'B',
          labelAr: 'سداد كافة الفواتير والأظرفة دون ضغط نفسي أو استدانة',
          labelFr: 'Régler toutes les charges sereinement sans stress ni crédit',
          signal: 'balanced',
          analystNoteAr: 'السكينة المالية مع توازن الأظرفة هي أساس الاستقرار الحقيقي.',
          analystNoteFr: 'La sérénité financière est le socle d’une gestion saine.',
        },
        {
          id: 'C',
          labelAr: 'تقوية رصيد الأمان النقدي وتجنب أي سحب من المدخرات',
          labelFr: 'Renforcer le coussin de sécurité sans toucher à l’épargne',
          signal: 'cautious',
          analystNoteAr: 'حماية المدخرات هي الأولوية الأولى للاستقلالية المالية.',
          analystNoteFr: 'Préserver l’épargne existante reste la règle d’or.',
        },
        {
          id: 'D',
          labelAr: 'بناء عادة التزام أسبوعي بسيطة دون تعقيد أو حرمان',
          labelFr: 'Installer une routine hebdomadaire simple sans frustration',
          signal: 'impulsive',
          analystNoteAr: 'العادات الصغيرة المستمرة تتفوق دائماً على الخطط المعقدة المؤقتة.',
          analystNoteFr: 'Une routine simple et constante bat toujours la rigidité passagère.',
        },
      ],
    },
  ];
}

export function buildQcmAnalysisFallback(
  budgetContext: any,
  answers: QcmAnswerRecord[],
  lang: string = 'ar'
): QcmDiagnosticReport {
  const isAr = lang !== 'fr';
  const questions = buildAdvisorQcmQuestions(budgetContext);
  const salary = Number(budgetContext?.salary) || 0;
  const totalSpent = Number(budgetContext?.totalSpent) || 0;
  const solde = salary - totalSpent;
  const spentRatio = salary > 0 ? Math.round((totalSpent / salary) * 100) : 0;
  const items: any[] = Array.isArray(budgetContext?.items) ? budgetContext.items : [];
  const overspentCount = items.filter((it) => Number(it.spent) > Number(it.allocated)).length;
  const unpaidFixedCount = items.filter(
    (it) => !it.isPaid && !it.isWeeklyFood && Number(it.allocated) > 0 && it.category === 'essentials'
  ).length;

  const counts = { analytical: 0, balanced: 0, cautious: 0, impulsive: 0 };
  answers.forEach((ans) => {
    const q = questions.find((item) => item.id === ans.questionId);
    const opt = q?.options.find((o) => o.id === ans.optionId);
    if (opt) {
      counts[opt.signal] += 1;
    }
  });

  const totalAnswered = Math.max(1, answers.length);
  const dominantSignal = (Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] ||
    'balanced') as 'analytical' | 'balanced' | 'cautious' | 'impulsive';

  // Compute transparent real scores grounded in budget state + QCM signals
  const liquidityScore = Math.max(
    18,
    Math.min(98, Math.round(solde >= 0 ? 92 - spentRatio * 0.42 : 26))
  );
  const controlScore = Math.max(
    22,
    Math.min(96, Math.round(74 + counts.analytical * 4 + counts.balanced * 2 - counts.impulsive * 6 - overspentCount * 5))
  );
  const resilienceScore = Math.max(
    20,
    Math.min(96, Math.round(68 + counts.cautious * 5 + counts.analytical * 3 - unpaidFixedCount * 6 - counts.impulsive * 4))
  );
  const commScore = Math.max(
    30,
    Math.min(98, Math.round(64 + (counts.analytical + counts.balanced) * 5 + counts.cautious * 3 - counts.impulsive * 3))
  );

  const overallScore = Math.round((liquidityScore + controlScore + resilienceScore + commScore) / 4);

  const profileMap = {
    analytical: {
      titleAr: 'المخطط المالي المنهجي',
      titleFr: 'Stratège Analytique',
      badgeAr: 'تحكم دقيق بالأرقام',
      badgeFr: 'Maîtrise chiffrée',
      commTitleAr: 'أسلوب تواصل تحليلي مباشر وواضح',
      commTitleFr: 'Communication analytique directe et structurée',
      toneAr:
        'تتواصل مع المال والالتزامات بعقلانية ووضوح عالٍ، وتفضل الحسم بالأرقام والنسب على الوعود العامة.',
      toneFr:
        'Vous abordez vos finances avec rationalité et précision, en privilégiant les faits chiffrés aux impressions.',
      coachAr:
        'أفضل أسلوب لمخاطبتك هو عرض الفوارق بالدرهم وتقديم 3 بدائل محددة الأثر لتختار أنسبها بسرعة.',
      coachFr:
        'Le format le plus efficace pour vous consiste à chiffrer l’écart en MAD avec 3 leviers comparés.',
    },
    balanced: {
      titleAr: 'المدير المتزن للأظرفة',
      titleFr: 'Gestionnaire Équilibré',
      badgeAr: 'مرونة ومنهجية',
      badgeFr: 'Équilibre & souplesse',
      commTitleAr: 'أسلوب تواصل تعاوني وبنّاء',
      commTitleFr: 'Communication collaborative et constructive',
      toneAr:
        'تجمع بين الواقعية المعيشية والانضباط، وتنجح في التوفيق بين احتياجات الأسرة وحدود الميزانية.',
      toneFr:
        'Vous conciliez réalisme quotidien et discipline budgétaire, tout en maintenant une écoute familiale sereine.',
      coachAr:
        'تجاوبك يكون في أوجه مع الحوار التشاركي الذي يوازن بين التحفيز الإيجابي والخطوات الأسبوعية الواقعية.',
      coachFr:
        'Vous adhérez pleinement à un coaching positif rythmé par des jalons hebdomadaires atteignables.',
    },
    cautious: {
      titleAr: 'الحارس الوقائي للسيولة',
      titleFr: 'Gardien Prudent du Solde',
      badgeAr: 'حماية عالية للمدخرات',
      badgeFr: 'Prudence maximale',
      commTitleAr: 'أسلوب تواصل وقائي وحريص على الأمان',
      commTitleFr: 'Communication prudente orientée sécurité',
      toneAr:
        'تضع الأمان المالي وتجنب المخاطر في المقدمة، مما يحميك من العجز لكنه قد يرفع القلق من المفاجآت.',
      toneFr:
        'Vous privilégiez la sécurité et la prévention des écarts, au prix parfois d’une vigilance anxieuse.',
      coachAr:
        'تطمئن أكثر عندما نبدأ بحجم صندوق الأمان ومؤشرات الحماية قبل التحدث عن أي التزامات جديدة.',
      coachFr:
        'Vous gagnez en sérénité lorsque les marges de sécurité sont confirmées avant toute nouvelle décision.',
    },
    impulsive: {
      titleAr: 'المرن الباحث عن الإطار البسيط',
      titleFr: 'Profil Spontané en Structuration',
      badgeAr: 'فرصة تحسين سريعة',
      badgeFr: 'Fort potentiel d’optimisation',
      commTitleAr: 'أسلوب تواصل تلقائي وعفوي يحتاج لحواجز لطيفة',
      commTitleFr: 'Communication spontanée nécessitant des repères simples',
      toneAr:
        'تميل للتعامل بعفوية ومرونة مع المصاريف والحوارات المالية، ما يجعلك عرضة لضغوط نهاية الشهر دون حاجز واضح.',
      toneFr:
        'Votre approche spontanée facilite le quotidien mais expose votre budget aux décisions impulsives.',
      coachAr:
        'الأنسب لك هو تعليمات قصيرة ومباشرة (خطوة واحدة يومياً) مع قاعدة مهلة 24 ساعة قبل أي مصروف غير مبرمج.',
      coachFr:
        'Privilégiez des micro-règles simples (règle des 24h, plafond du jour) plutôt que des tableaux complexes.',
    },
  }[dominantSignal];

  const clarityPct = Math.min(98, Math.max(42, Math.round(52 + (counts.analytical + counts.balanced) * (44 / totalAnswered))));
  const readinessPct = Math.min(98, Math.max(40, Math.round(50 + (counts.analytical + counts.cautious + counts.balanced) * (44 / totalAnswered))));

  const customNotes = answers
    .filter((a) => a.customNote && a.customNote.trim().length > 0)
    .map((a) => a.customNote!.trim());

  const notesText =
    customNotes.length > 0
      ? isAr
        ? ` كما أخذ التقرير بعين الاعتبار ملاحظاتك الخاصة (${customNotes.slice(0, 2).join(' · ')}).`
        : ` Vos précisions libres (${customNotes.slice(0, 2).join(' · ')}) ont également été intégrées.`
      : '';

  return {
    generatedAt: new Date().toISOString(),
    overallScore,
    profileTitle: isAr ? profileMap.titleAr : profileMap.titleFr,
    profileBadge: isAr ? profileMap.badgeAr : profileMap.badgeFr,
    executiveSummary: isAr
      ? `بناءً على إجاباتك الـ ${answers.length} ومعطيات ميزانيتك الحية (الأجرة ${salary.toLocaleString('fr-FR')} د.م · المصروف ${totalSpent.toLocaleString('fr-FR')} د.م · الرصيد المتبقي ${solde.toLocaleString('fr-FR')} د.م)، تم تصنيف وضعك ضمن نمط "${profileMap.titleAr}" بدرجة إجمالية ${overallScore}/100.${notesText}`
      : `Sur la base de vos ${answers.length} réponses et de votre budget réel (salaire ${salary.toLocaleString('fr-FR')} MAD, solde ${solde.toLocaleString('fr-FR')} MAD), votre profil est "${profileMap.titleFr}" avec un score global de ${overallScore}/100.${notesText}`,
    pillars: [
      {
        id: 'liquidity',
        labelAr: 'سلامة السيولة والرصيد',
        labelFr: 'Liquidité & Solde',
        score: liquidityScore,
        note: isAr
          ? `المتبقي ${Math.round(solde).toLocaleString('fr-FR')} د.م (${100 - spentRatio}% من الراتب)`
          : `${Math.round(solde).toLocaleString('fr-FR')} MAD disponibles`,
      },
      {
        id: 'control',
        labelAr: 'الانضباط في الأظرفة',
        labelFr: 'Discipline enveloppes',
        score: controlScore,
        note: isAr
          ? overspentCount > 0
            ? `${overspentCount} ظرف متجاوز يحتاج ترميماً`
            : 'كافة الأظرفة ضمن النطاق السليم'
          : overspentCount > 0
          ? `${overspentCount} enveloppe(s) dépassée(s)`
          : 'Enveloppes maîtrisées',
      },
      {
        id: 'resilience',
        labelAr: 'صمام الأمان والطوارئ',
        labelFr: 'Résilience & Prévoyance',
        score: resilienceScore,
        note: isAr
          ? unpaidFixedCount > 0
            ? `${unpaidFixedCount} التزام أساسي غير مؤكد`
            : 'الالتزامات الأساسية مؤمّنة'
          : unpaidFixedCount > 0
          ? `${unpaidFixedCount} charge(s) fixe(s) en attente`
          : 'Charges fixes sécurisées',
      },
      {
        id: 'communication',
        labelAr: 'وضوح التواصل المالي',
        labelFr: 'Clarté communication',
        score: commScore,
        note: isAr ? profileMap.commTitleAr : profileMap.commTitleFr,
      },
    ],
    strengths: isAr
      ? [
          solde >= 0
            ? `رصيدك العام ما يزال موجباً (${Math.round(solde).toLocaleString('fr-FR')} د.م) مما يمنح مجالاً للتحسين دون أزمة.`
            : 'وعيك بضرورة التشخيص المبكر خطوة حاسمة لتصحيح المسار المالي.',
          `تغلب التوجه "${dominantSignal === 'analytical' ? 'المنهجي' : dominantSignal === 'cautious' ? 'الوقائي' : dominantSignal === 'balanced' ? 'المتزن' : 'المرن'}" في قراراتك يسهل بناء قواعد واضحة تلائم شخصيتك.`,
          'استخدامك لتقنية الأظرفة وفصل حسابات الكاش والبنك (Espèces / CIH / Attijari) يمنح رؤية شفافة.',
        ]
      : [
          solde >= 0
            ? `Solde global positif (${Math.round(solde).toLocaleString('fr-FR')} MAD) offrant une marge d’ajustement.`
            : 'Votre démarche de diagnostic permet de corriger la trajectoire sans attendre.',
          `Votre profil "${profileMap.titleFr}" facilite la mise en place de règles simples et adaptées.`,
          'Le suivi multi-comptes (Espèces / CIH / Attijari) renforce la visibilité réelle.',
        ],
    risks: isAr
      ? [
          overspentCount > 0
            ? `وجود ${overspentCount} ظرف متجاوز يضغط على الرصيد العام إن لم يتم تعويضه من الفوائض.`
            : 'خطر التسرب الصامت من المصاريف اليومية الصغيرة غير المصنفة.',
          counts.impulsive >= 2
            ? 'الميل لاتخاذ بعض قرارات الصرف الفوري قد يضعف صمام الأمان قبل يوم الأجرة.'
            : 'الحاجة لتثبيت حوار واضح ومسبق حول الطلبات الطارئة لتجنب أي توتر مالي.',
        ]
      : [
          overspentCount > 0
            ? `${overspentCount} enveloppe(s) en dépassement risquent de réduire le solde final.`
            : 'Risque de micro-dépenses quotidiennes non planifiées.',
          counts.impulsive >= 2
            ? 'Les achats spontanés non arbitrés pèsent sur les derniers jours du cycle.'
            : 'Maintenir un cadre de discussion budgétaire clair face aux imprévus.',
        ],
    actionPlan: isAr
      ? [
          {
            title: 'تطبيق قاعدة مهلة 24 ساعة للمشتريات الثانوية',
            detail: 'أي شراء غير مبرمج يفوق 150 د.م يُؤجل 24 ساعة مع مطابقة الظرف المناسب له.',
            impactMAD: Math.max(150, Math.round(salary * 0.04)),
            priority: 'high',
          },
          {
            title: 'تثبيت سقف أسبوعي للتغذية ومطابقة الجيب كل 3 أيام',
            detail: 'استخدم التسوية السريعة لربط النقدي في الجيب مع ما تبقى في ظرف الأسبوع.',
            impactMAD: Math.max(200, Math.round(salary * 0.05)),
            priority: 'high',
          },
          {
            title: 'تأمين التحويلات بين Espèces وCIH والتجاري',
            detail: 'اعتماد الكاش لليومي والحساب البنكي للفواتير الثابتة والادخار أول الشهر.',
            impactMAD: Math.max(250, Math.round(salary * 0.06)),
            priority: 'medium',
          },
          {
            title: 'ترحيل شياطة الأسبوع لصندوق الأهداف',
            detail: 'تحويل أي فائض أسبوعي متبقي مباشرة لهدف الطوارئ لتعزيز الثقة المالية.',
            impactMAD: Math.max(180, Math.round(salary * 0.04)),
            priority: 'medium',
          },
        ]
      : [
          {
            title: 'Appliquer la règle des 24h sur les achats secondaires',
            detail: 'Différer tout achat non planifié > 150 MAD et vérifier l’enveloppe disponible.',
            impactMAD: Math.max(150, Math.round(salary * 0.04)),
            priority: 'high',
          },
          {
            title: 'Ajuster le solde Espèces tous les 3 jours',
            detail: 'Rapprocher rapidement le liquide réel avec le reste de l’enveloppe semaine.',
            impactMAD: Math.max(200, Math.round(salary * 0.05)),
            priority: 'high',
          },
          {
            title: 'Séparer les usages Espèces / CIH / Attijari',
            detail: 'Réserver les comptes bancaires aux prélèvements fixes et à l’épargne.',
            impactMAD: Math.max(250, Math.round(salary * 0.06)),
            priority: 'medium',
          },
          {
            title: 'Transférer le reliquat hebdomadaire vers vos objectifs',
            detail: 'Convertir chaque surplus en épargne sécurisée dès la fin de semaine.',
            impactMAD: Math.max(180, Math.round(salary * 0.04)),
            priority: 'medium',
          },
        ],
    communicationAnalysis: {
      styleTitle: isAr ? profileMap.commTitleAr : profileMap.commTitleFr,
      decisionClarity: clarityPct,
      disciplineReadiness: readinessPct,
      toneSummary: isAr ? profileMap.toneAr : profileMap.toneFr,
      coachingApproach: isAr ? profileMap.coachAr : profileMap.coachFr,
      communicationHabits: isAr
        ? [
            'استبدال عبارات القلق العامة ("لا يكفينا المال") بأرقام محددة ("متبقي كذا في ظرف التغذية").',
            'اعتماد جلسة أسبوعية هادئة من 10 دقائق لمراجعة المشتريات والاتفاق على الأولويات.',
            'استخدام لغة التأجيل المنظّم ("ندرج هذا الطلب في ظرف الشهر القادم") بدل الرفض الحاد.',
          ]
        : [
            'Remplacer les inquiétudes vagues par des montants exacts issus des enveloppes.',
            'Instaurer un point calme de 10 minutes par semaine pour arbitrer les priorités.',
            'Privilégier le report planifié (« prévu dans le prochain cycle ») au refus sec.',
          ],
    },
    modelUsed: 'algorithmic-qcm-engine',
  };
}
