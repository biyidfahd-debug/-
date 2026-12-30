import { BudgetItem, DailyExpense, MonthBudget } from '../types/budget';
import { Language, TRANSLATIONS } from '../i18n/translations';
import {
  calculateTotalSpent,
  calculateVariableSpent,
  calculateFixedAllocated,
  calculateFixedSpent,
  formatMAD,
  formatToDateStr,
  getFinancialCountdown,
  getTodayExpenses,
  resolveExpenseNature,
  getBudgetTotalResources,
  getUnpaidFixedReserved,
  isFixedExpenseRecord,
} from './budgetUtils';

export type BehaviorVerdict = 'good' | 'caution' | 'bad';
export type AdvisorGestureMood = 'celebrate' | 'nod' | 'think' | 'warn' | 'alert_shake';
export type AdvisorQuickActionType =
  | 'transfer_surplus'
  | 'pacing'
  | 'edit_expense'
  | 'savings_sim'
  | 'envelopes';

export interface ExpenseAdvisorMetrics {
  amount: number;
  isFixedExpense?: boolean;
  envelopeName: string;
  envelopeAllocated: number;
  envelopePctAfter: number | null;
  remainingMonthAfter: number;
  dailyCap: number;
  todaySpentAfter: number;
  daysLeftInMonth: number;
  safeDailyAfter: number;
  projectedMonthEndBalance: number;
  projectedSavingsRatePct: number;
  targetSavingsRatePct: number;
}

export interface ExpenseAdvisorInsight {
  id: string;
  createdAt: number;
  shouldAppear: boolean;
  verdict: BehaviorVerdict;
  onTrack: boolean;
  gestureMood: AdvisorGestureMood;
  triggerBadge: string;
  headline: string;
  behaviorReason: string;
  immediateAction: string;
  mediumTermAction: string;
  longTermAction: string;
  correctionSteps: string[];
  ideas: string[];
  suggestedActionType: AdvisorQuickActionType;
  suggestedActionLabel: string;
  speakScript: string;
  expense: DailyExpense;
  metrics: ExpenseAdvisorMetrics;
}

export interface AnalyzeExpenseBehaviorParams {
  budgetBefore: MonthBudget;
  newExpense: DailyExpense;
  targetItem?: BudgetItem;
  alertThresholdPct: number;
  targetSavingsRatePct: number;
  customDailyCap: number;
  lang: Language;
  lastPositiveShownAt?: number;
}

const POSITIVE_COOLDOWN_MS = 5 * 60 * 1000;

export function analyzeExpenseBehavior(
  params: AnalyzeExpenseBehaviorParams
): ExpenseAdvisorInsight | null {
  const {
    budgetBefore,
    newExpense,
    targetItem,
    alertThresholdPct,
    targetSavingsRatePct,
    customDailyCap,
    lang,
    lastPositiveShownAt = 0,
  } = params;

  const isAr = lang === 'ar';
  const totalResources = getBudgetTotalResources(budgetBefore);
  const safeSalary = Math.max(1, totalResources);
  const amount = Math.max(0, Number(newExpense.amount) || 0);
  if (amount <= 0) return null;

  // Ignore internal reconciliation adjustments
  if (newExpense.isAdjustment) return null;

  const resolvedItem =
    targetItem ||
    (newExpense.itemId
      ? budgetBefore.items.find((it) => it.id === newExpense.itemId)
      : undefined);
  const isFixedTarget = resolvedItem?.expenseType === 'fixed';

  const todayStr = formatToDateStr(new Date());
  const isTodayExpense = newExpense.date === todayStr;

  const prevMonthSpent = calculateTotalSpent(budgetBefore.expenses);
  const nextMonthSpent = prevMonthSpent + amount;
  const remainingBefore = totalResources - prevMonthSpent;
  const remainingAfter = totalResources - nextMonthSpent;

  // Strictly count VARIABLE expenses toward daily spending vs safe daily ceiling
  const prevTodayVariableSpent = getTodayExpenses(budgetBefore, newExpense.date)
    .filter((e) => !isFixedExpenseRecord(e, budgetBefore.items))
    .reduce((s, e) => s + (Number(e.amount) || 0), 0);
  const todayVariableSpentAfter = isFixedTarget
    ? prevTodayVariableSpent
    : prevTodayVariableSpent + amount;

  const countdown = getFinancialCountdown(budgetBefore, lang);
  const totalDays = Math.max(1, countdown.totalDaysInMonth);
  const daysLeft = Math.max(0, countdown.daysRemainingInMonth);
  const daysElapsed = Math.max(1, totalDays - daysLeft);

  const unpaidFixedReservedBefore = getUnpaidFixedReserved(budgetBefore);

  const prevEnvelopeSpent = resolvedItem
    ? budgetBefore.expenses
        .filter((e) => e.itemId === resolvedItem.id)
        .reduce((s, e) => s + (Number(e.amount) || 0), 0)
    : 0;
  const nextEnvelopeSpent = prevEnvelopeSpent + amount;
  const envelopeAllocated = resolvedItem ? Number(resolvedItem.allocatedAmount) || 0 : 0;
  const prevEnvelopePct =
    envelopeAllocated > 0 ? (prevEnvelopeSpent / envelopeAllocated) * 100 : null;
  const envelopePctAfter =
    envelopeAllocated > 0 ? (nextEnvelopeSpent / envelopeAllocated) * 100 : null;

  // Compute remaining unpaid fixed obligations AFTER recording this expense
  let settledFixedReservation = 0;
  if (isFixedTarget && resolvedItem && !resolvedItem.isPaid && envelopeAllocated > prevEnvelopeSpent) {
    const unpaidBeforeOnThisItem = Math.max(0, envelopeAllocated - prevEnvelopeSpent);
    settledFixedReservation = Math.min(amount, unpaidBeforeOnThisItem);
  }
  const unpaidFixedReservedAfter = Math.max(0, unpaidFixedReservedBefore - settledFixedReservation);

  const computedDailyCapBefore = Math.max(
    1,
    (remainingBefore - unpaidFixedReservedBefore + prevTodayVariableSpent) /
      Math.max(1, daysLeft + 1)
  );
  const dailyCap =
    customDailyCap > 0 ? customDailyCap : Math.max(20, Math.round(computedDailyCapBefore));
  const safeDailyAfter =
    Math.max(0, remainingAfter - unpaidFixedReservedAfter) / Math.max(1, daysLeft + 1);

  const monthsList = TRANSLATIONS[lang]?.monthsList || TRANSLATIONS.ar.monthsList;
  const monthNameOnly =
    monthsList[(budgetBefore.month || 1) - 1]?.split(' ')[0] || `${budgetBefore.month}`;

  const envelopeName = resolvedItem
    ? resolvedItem.name
    : isAr
    ? 'مصروف حر مباشر'
    : 'Dépense directe';

  const nature = resolveExpenseNature(newExpense, budgetBefore.items);
  const isSavingsOrDebt =
    nature === 'debts_savings' || resolvedItem?.category === 'debts_savings';
  const isDiscretionary =
    !isFixedTarget &&
    (nature === 'occasions_luxuries' ||
      nature === 'divers' ||
      resolvedItem?.category === 'occasions_luxuries');

  // Projected month-end balance: project variable daily burn rate + total fixed obligations
  const prevVariableSpent = calculateVariableSpent(budgetBefore.items, budgetBefore.expenses);
  const nextVariableSpent = isFixedTarget ? prevVariableSpent : prevVariableSpent + amount;
  const variableDailyBurnRate = nextVariableSpent / daysElapsed;
  const projectedVariableSpent = Math.max(nextVariableSpent, variableDailyBurnRate * totalDays);
  const totalFixedAllocated = calculateFixedAllocated(budgetBefore.items);
  const nextFixedSpent =
    calculateFixedSpent(budgetBefore.items, budgetBefore.expenses) +
    (isFixedTarget ? amount : 0);
  const projectedFixedTotal = Math.max(totalFixedAllocated, nextFixedSpent);
  const projectedMonthSpent = Math.max(
    nextMonthSpent,
    projectedVariableSpent + projectedFixedTotal
  );
  const projectedMonthEndBalance = totalResources - projectedMonthSpent;
  const projectedSavingsRatePct = Math.round((projectedMonthEndBalance / safeSalary) * 100);
  const currentBalanceRatePct = ((remainingAfter - unpaidFixedReservedAfter) / safeSalary) * 100;

  const now = Date.now();
  const willExceedMonth = remainingAfter < 0;
  const crossedIntoMonthDeficit = remainingBefore >= 0 && remainingAfter < 0;
  const envelopeExceeded = envelopePctAfter !== null && envelopePctAfter > 100;

  let verdict: BehaviorVerdict | null = null;
  let gestureMood: AdvisorGestureMood = 'nod';
  let onTrack = true;
  let triggerBadge = '';
  let headline = '';
  let behaviorReason = '';
  let immediateAction = '';
  let mediumTermAction = '';
  let longTermAction = '';
  let correctionSteps: string[] = [];
  let ideas: string[] = [];
  let suggestedActionType: AdvisorQuickActionType = 'pacing';
  let suggestedActionLabel = '';

  // =========================================================================
  // DEDICATED TRACK FOR FIXED EXPENSES (Rent, Utilities, Internet, Installments)
  // Completely excluded from daily variable cap & impulse warnings
  // =========================================================================
  if (isFixedTarget && resolvedItem) {
    const isInvoiceWord = /فاتورة|ماء|كهرباء|إنترنت|انترنت|ويفي|فايبر|هاتف|facture|eau|élec|wifi|internet/i.test(
      resolvedItem.name
    );
    const isFullSettlement =
      envelopeAllocated > 0 && nextEnvelopeSpent >= envelopeAllocated * 0.99;
    const isFixedOverspent =
      envelopeAllocated > 0 && nextEnvelopeSpent > envelopeAllocated * 1.03;

    if (willExceedMonth) {
      verdict = 'bad';
      onTrack = false;
      gestureMood = crossedIntoMonthDeficit ? 'alert_shake' : 'warn';
      const deficit = Math.abs(remainingAfter);
      triggerBadge = isAr
        ? `التزام ثابت · ضغط على الرصيد`
        : 'Charge fixe · Solde insuffisant';
      headline = isAr
        ? `تم أداء «${envelopeName}» لشهر ${monthNameOnly} لكن الرصيد العام دخل في عجز (${formatMAD(deficit, lang)})`
        : `« ${envelopeName} » (${monthNameOnly}) payé, mais déficit global de ${formatMAD(deficit, lang)}`;
      behaviorReason = isAr
        ? `المصروف الثابت مستحق ولا يدخل في السقف اليومي، غير أن خصمه (${formatMAD(amount, lang)}) كشف نقصاً في السيولة المتوفرة هذا الشهر.`
        : `Cette charge fixe est exclue du plafond journalier, mais son règlement révèle un manque de liquidité ce mois-ci.`;
      immediateAction = isAr
        ? 'غطِّ العجز فوراً عبر تمويل من حساب آخر أو صندوق الطوارئ دون المساس بباقي الالتزامات الثابتة.'
        : 'Couvrez ce déficit via un transfert externe ou votre réserve d’urgence.';
      mediumTermAction = isAr
        ? 'أعد ضبط المصاريف المتغيرة حتى نهاية الشهر لتعويض الفارق، مع تفعيل تحويل فائض من ظرف متغير.'
        : 'Ajustez vos dépenses variables restantes et transférez un surplus d’enveloppe variable.';
      longTermAction = isAr
        ? `في الشهر المقبل: احجز إجمالي المصاريف الثابتة من اليوم الأول للأجرة قبل فتح أي صرف متغير.`
        : 'Au prochain cycle, verrouillez l’ensemble des charges fixes dès le jour de paie.';
      correctionSteps = isAr
        ? [
            'قم بتغذية الحساب بتحويل خارجي أو تغطية من شياطة الاحتياط.',
            'جمّد المصاريف الكمالية غير الضرورية حتى يتوازن الرصيد.',
          ]
        : [
            'Alimentez le compte ou compensez depuis votre épargne.',
            'Gelez les achats non essentiels jusqu’au rééquilibrage.',
          ];
      ideas = isAr
        ? [
            'فكرة: راجع مخصصات الأظرفة المتغيرة أو فعّل تحويل الفائض لتغطية الالتزامات الثابتة.',
          ]
        : ['Transférez un surplus d’une enveloppe variable pour absorber ce solde négatif.'];
      suggestedActionType = 'transfer_surplus';
      suggestedActionLabel = isAr ? 'تحويل فائض لتغطية العجز' : 'Transférer un surplus';
    } else if (isFixedOverspent) {
      const envOver = Math.max(0, nextEnvelopeSpent - envelopeAllocated);
      verdict = envelopePctAfter !== null && envelopePctAfter >= 120 ? 'bad' : 'caution';
      onTrack = false;
      gestureMood = 'think';
      triggerBadge = isAr ? 'التزام ثابت · زيادة عن المخصص' : 'Charge fixe · Dépassement';
      headline = isAr
        ? `تم أداء «${envelopeName}» لشهر ${monthNameOnly} بزيادة ${formatMAD(envOver, lang)} عن المخصص`
        : `« ${envelopeName} » (${monthNameOnly}) réglé avec +${formatMAD(envOver, lang)} sur le prévu`;
      behaviorReason = isAr
        ? `مخصص «${envelopeName}» كان ${formatMAD(envelopeAllocated, lang)} بينما الأداء الفعلي بلغ ${formatMAD(nextEnvelopeSpent, lang)}. تم استثناء المبلغ من السقف اليومي، لكن الفارق يخصم من متبقي الشهر.`
        : `Prévu : ${formatMAD(envelopeAllocated, lang)}, payé : ${formatMAD(nextEnvelopeSpent, lang)}. Hors plafond journalier, mais l’écart réduit le solde libre.`;
      immediateAction = isAr
        ? `غطِّ فارق الزيادة (${formatMAD(envOver, lang)}) من ظرف متغير فائض حتى يبقى سقفك اليومي المتغير مستقراً (${formatMAD(Math.round(safeDailyAfter), lang)}/يوم).`
        : `Compensez cet écart de ${formatMAD(envOver, lang)} depuis un surplus variable pour stabiliser votre plafond (${formatMAD(Math.round(safeDailyAfter), lang)}/j).`;
      mediumTermAction = isAr
        ? `أصبح سقف صرفك المتغير الآمن لبقية الشهر (${daysLeft} يوماً): ${formatMAD(Math.round(safeDailyAfter), lang)}/يوم.`
        : `Votre nouveau plafond variable sûr sur ${daysLeft} jours est de ${formatMAD(Math.round(safeDailyAfter), lang)}/j.`;
      longTermAction = isAr
        ? `حدّث مخصص «${envelopeName}» ابتداءً من شهر ${monthNameOnly} القادم ليتطابق مع الفاتورة الحقيقية (${formatMAD(nextEnvelopeSpent, lang)}).`
        : `Mettez à jour l’allocation de « ${envelopeName} » au prochain mois (${formatMAD(nextEnvelopeSpent, lang)}).`;
      correctionSteps = isAr
        ? [
            `حوّل ${formatMAD(envOver, lang)} من ظرف متغير هادئ (مثل الكماليات أو المتنوعات).`,
            'تحقق من استهلاك الفاتورة إذا كان السبب موسمياً (ماء/كهرباء).',
          ]
        : [
            `Transférez ${formatMAD(envOver, lang)} depuis une enveloppe variable excédentaire.`,
            'Vérifiez la cause de la hausse de cette facture fixe.',
          ];
      ideas = isAr
        ? ['فكرة: حافظ على هامش أمان 5-10% في مخصص الفواتير المتقلبة كالماء والكهرباء.']
        : ['Prévoyez une marge de 5 à 10% sur les factures variables (eau/électricité).'];
      suggestedActionType = 'transfer_surplus';
      suggestedActionLabel = isAr ? 'موازنة الفارق من ظرف متغير' : 'Rééquilibrer le surplus';
    } else if (isFullSettlement) {
      verdict = 'good';
      onTrack = true;
      gestureMood = 'celebrate';
      triggerBadge = isAr
        ? `التزام ثابت · أداء كامل (${monthNameOnly})`
        : `Charge fixe réglée (${monthNameOnly})`;
      headline = isAr
        ? isInvoiceWord
          ? `تم أداء ${envelopeName} لشهر ${monthNameOnly} كاملة ✓`
          : `تم تأدية «${envelopeName}» لشهر ${monthNameOnly} بالكامل ✓`
        : `« ${envelopeName} » de ${monthNameOnly} réglé en totalité ✓`;
      behaviorReason = isAr
        ? `التزام ثابت مسدد بانتظام (${formatMAD(nextEnvelopeSpent, lang)}) ومستثنى من السقف اليومي؛ ما تبقى للثوابت غير المؤداة: ${formatMAD(unpaidFixedReservedAfter, lang)}.`
        : `Charge fixe acquittée (${formatMAD(nextEnvelopeSpent, lang)}) et exclue du plafond journalier. Reste réservé aux fixes : ${formatMAD(unpaidFixedReservedAfter, lang)}.`;
      immediateAction = isAr
        ? `ممتاز! سقفك اليومي الآمن للمصاريف المتغيرة يظل محمياً عند ${formatMAD(Math.round(safeDailyAfter), lang)}/يوم.`
        : `Parfait ! Votre plafond journalier variable reste protégé à ${formatMAD(Math.round(safeDailyAfter), lang)}/j.`;
      mediumTermAction = isAr
        ? unpaidFixedReservedAfter > 0
          ? `تذكّر أن ${formatMAD(unpaidFixedReservedAfter, lang)} لا يزال محجوزاً لباقي الالتزامات الثابتة خلال الـ ${daysLeft} يوماً المتبقية.`
          : `جميع الالتزامات الثابتة لشهر ${monthNameOnly} مؤمّنة بالكامل! الرصيد الحر الآن (${formatMAD(remainingAfter, lang)}) مخصص للمتغيرات والادخار.`
        : unpaidFixedReservedAfter > 0
        ? `${formatMAD(unpaidFixedReservedAfter, lang)} restent réservés pour les autres charges fixes du mois.`
        : `Toutes les charges fixes de ${monthNameOnly} sont réglées !`;
      longTermAction = isAr
        ? 'الالتزام بسداد الفواتير الثابتة في وقتها يحمي تصنيفك المالي ويمنحك رؤية صافية للمتاح الحقيقي.'
        : 'Régler les charges fixes à échéance protège votre visibilité budgétaire.';
      correctionSteps = isAr
        ? [
            'تم تأشير هذا الالتزام كمؤدى لشهر ' + monthNameOnly + ' تلقائياً.',
            `تابع صرفك اليومي المتغير في حدود ${formatMAD(Math.round(safeDailyAfter), lang)}/يوم فقط.`,
          ]
        : [
            `Obligation marquée comme payée pour ${monthNameOnly}.`,
            `Maintenez vos dépenses variables sous ${formatMAD(Math.round(safeDailyAfter), lang)}/j.`,
          ];
      ideas = isAr
        ? [
            unpaidFixedReservedAfter === 0
              ? 'فكرة: بعد سداد كافة الثوابت، أي توفير يومي متغير يتحول مباشرة إلى صافي ادخار!'
              : 'فكرة: راقب مواعيد باقي الفواتير الثابتة من مركز الثوابت والآجال.',
          ]
        : ['Consultez le calendrier des charges fixes pour anticiper les prochaines échéances.'];
      suggestedActionType = 'envelopes';
      suggestedActionLabel = isAr ? 'استعراض وضعية الأظرفة' : 'Voir les enveloppes';
    } else {
      // Partial fixed payment inside allocation without deficit — stay quiet
      return null;
    }
  } else {
    // =========================================================================
    // VARIABLE / DISCRETIONARY EXPENSES TRACK
    // =========================================================================
    const crossedEnvelopeAlert =
      envelopePctAfter !== null &&
      prevEnvelopePct !== null &&
      envelopePctAfter >= alertThresholdPct &&
      (prevEnvelopePct < alertThresholdPct || envelopePctAfter - prevEnvelopePct >= 15);

    const crossedDailyCap =
      isTodayExpense &&
      prevTodayVariableSpent <= dailyCap &&
      todayVariableSpentAfter > dailyCap * 1.05;
    const heavyDailyOverrun =
      isTodayExpense && todayVariableSpentAfter > dailyCap * 1.35 && amount >= 25;

    const isLargeImpulse =
      isDiscretionary &&
      amount >= Math.max(120, safeSalary * 0.05) &&
      currentBalanceRatePct < Math.max(35, targetSavingsRatePct + 10);

    const isPaceOffTrack =
      !isSavingsOrDebt &&
      daysElapsed >= 4 &&
      projectedSavingsRatePct < targetSavingsRatePct - 5 &&
      amount >= Math.max(50, dailyCap * 0.55);

    const canShowPositive = now - lastPositiveShownAt >= POSITIVE_COOLDOWN_MS;
    const isPositiveSavingsMilestone =
      isSavingsOrDebt &&
      amount >= 50 &&
      remainingAfter >= 0;
    const isDisciplinedGoodMilestone =
      !willExceedMonth &&
      !envelopeExceeded &&
      !crossedEnvelopeAlert &&
      !crossedDailyCap &&
      !isPaceOffTrack &&
      canShowPositive &&
      projectedSavingsRatePct >= targetSavingsRatePct &&
      ((isTodayExpense && todayVariableSpentAfter <= dailyCap * 0.75 && amount >= 40) ||
        isPositiveSavingsMilestone);

    // 1. BAD / CRITICAL BEHAVIOR (Off track)
    if (
      willExceedMonth ||
      (envelopeExceeded && (envelopePctAfter || 0) >= 112) ||
      heavyDailyOverrun ||
      (isDiscretionary && projectedMonthEndBalance < 0 && amount >= 60)
    ) {
      verdict = 'bad';
      onTrack = false;
      gestureMood = willExceedMonth || crossedIntoMonthDeficit ? 'alert_shake' : 'warn';

      if (willExceedMonth) {
        const deficit = Math.abs(remainingAfter);
        triggerBadge = isAr ? 'تدخل عاجل · تجاوز الراتب' : 'Alerte urgente · Salaire dépassé';
        headline = isAr
          ? `سلوك صرف خطير: تجاوزت سقف الراتب بـ ${formatMAD(deficit, lang)}`
          : `Comportement à risque : dépassement de ${formatMAD(deficit, lang)}`;
        behaviorReason = isAr
          ? `تسجيل ${formatMAD(amount, lang)} في «${envelopeName}» أخرجك عن المسار المالي الصحيح وأدخل الرصيد الشهري في المنطقة السالبة.`
          : `Cette dépense de ${formatMAD(amount, lang)} (${envelopeName}) place votre solde mensuel en déficit.`;
        immediateAction = isAr
          ? 'أوقف أي مصروف غير حيوي فوراً لهذا اليوم، وتأكد هل هذا المبلغ ضروري أم يمكن تعديله أو استرجاعه.'
          : 'Bloquez toute dépense non essentielle aujourd’hui et vérifiez si ce montant peut être ajusté.';
        suggestedActionType = 'edit_expense';
        suggestedActionLabel = isAr ? 'مراجعة وتعديل المصروف' : 'Modifier la dépense';
      } else if (envelopeExceeded) {
        const envOver = Math.max(0, nextEnvelopeSpent - envelopeAllocated);
        triggerBadge = isAr ? 'تجاوز سقف الظرف' : 'Plafond enveloppe dépassé';
        headline = isAr
          ? `سلوك غير متوازن: ظرف «${envelopeName}» وصل إلى ${Math.round(envelopePctAfter || 0)}%`
          : `Déséquilibre : « ${envelopeName} » à ${Math.round(envelopePctAfter || 0)}%`;
        behaviorReason = isAr
          ? `تجاوزت مخصص هذا الظرف بـ ${formatMAD(envOver, lang)} — الاستمرار بهذا النسق يهدد باقي الأظرفة والادخار.`
          : `Vous dépassez l’enveloppe de ${formatMAD(envOver, lang)}. Ce rythme menace vos réserves.`;
        immediateAction = isAr
          ? `جمّد الصرف من «${envelopeName}» الآن، وقم بتغطية الفارق (${formatMAD(envOver, lang)}) بتحويل فائض من ظرف آخر فائض.`
          : `Gelez « ${envelopeName} » et couvrez les ${formatMAD(envOver, lang)} par un transfert depuis un surplus.`;
        suggestedActionType = 'transfer_surplus';
        suggestedActionLabel = isAr ? 'تحويل فائض لتغطية العجز' : 'Transférer un surplus';
      } else {
        triggerBadge = isAr ? 'إنذار وتيرة الصرف اليومية' : 'Dérive du rythme journalier';
        headline = isAr
          ? `سلوك مستعجل: صرف اليوم المتغير تجاوز السقف الآمن (${formatMAD(todayVariableSpentAfter, lang)} / ${formatMAD(dailyCap, lang)})`
          : `Dérive du jour : ${formatMAD(todayVariableSpentAfter, lang)} / ${formatMAD(dailyCap, lang)}`;
        behaviorReason = isAr
          ? `أنت حالياً خارج المسار الصحيح اليومي؛ وتيرة الصرف المتغير تنذر بعجز متوقع بنهاية الشهر (${formatMAD(projectedMonthEndBalance, lang)}).`
          : `Votre rythme journalier vous écarte de la trajectoire mensuelle prévue.`;
        immediateAction = isAr
          ? 'فعّل قاعدة التوقف المؤقت 24 ساعة قبل أي عملية شراء جديدة حتى تهدأ وتيرة اليوم.'
          : 'Appliquez une pause de 24h avant tout nouvel achat non vital.';
        suggestedActionType = 'pacing';
        suggestedActionLabel = isAr ? 'ضبط وتيرة الصرف' : 'Réguler le rythme';
      }

      mediumTermAction = isAr
        ? daysLeft > 0
          ? `على مدار الـ ${daysLeft} يوماً المتبقية: خفّض سقفك اليومي المتغير إلى ${formatMAD(Math.max(0, safeDailyAfter), lang)}/يوم وفعّل «أيام بيضاء» بلا صرف غير ضروري.`
          : 'عند إغلاق هذا الشهر: اعتمد مراجعة يدوية لكل ظرف متجاوز قبل بدء الدورة الجديدة.'
        : `Sur les ${daysLeft} prochains jours, limitez-vous à ${formatMAD(Math.max(0, safeDailyAfter), lang)}/jour avec des journées sans dépense.`;

      longTermAction = isAr
        ? `في الدورات القادمة: أعد توزيع الأظرفة عند دخول الراتب مع تخصيص صندوق طوارئ أو خصم مسبق للادخار (${targetSavingsRatePct}%) قبل أي صرف كمالي.`
        : `Sur le long terme, sécurisez ${targetSavingsRatePct}% d’épargne dès la paie et réajustez cette enveloppe.`;

      correctionSteps = isAr
        ? [
            envelopeExceeded
              ? `انقل فائضاً من ظرف الكماليات أو المتنوعات لسد عجز «${envelopeName}» دون المساس بالأساسيات.`
              : 'أجّل أي مشتريات ثانوية من قائمة التسوق للأسبوع القادم.',
            `اعتمد يومين أبيضين (0 د.م) خلال هذا الأسبوع لتعويض فارق اليوم (${formatMAD(amount, lang)}).`,
            'راجع سجل المصاريف لإلغاء العادات المتكررة غير الضرورية هذا الشهر.',
          ]
        : [
            'Transférez un surplus disponible pour rééquilibrer l’enveloppe.',
            'Planifiez 2 journées blanches (0 MAD) cette semaine pour compenser.',
            'Reportez les achats non urgents à la prochaine paie.',
          ];

      ideas = isAr
        ? [
            'فكرة عملية: ضع سقفاً نقدياً أسبوعياً في الجيب (كاش) واترك البطاقة البنكية للضرورة فقط.',
            'قاعدة 24 ساعة: أي مصروف كمالي يفوق 100 د.م ينتظر يوماً كاملاً قبل الدفع.',
            'استبدل الخروج أو الشراء الفوري ببدائل منزلية اقتصادية لمدة 3 أيام متتالية.',
          ]
        : [
            'Fixez un plafond hebdomadaire en espèces pour freiner les achats impulsifs.',
            'Règle des 24h : attendez un jour avant tout achat plaisir > 100 MAD.',
          ];
    }
    // 2. CAUTION BEHAVIOR (Borderline / Threshold crossed / Off target savings pace)
    else if (
      envelopeExceeded ||
      crossedEnvelopeAlert ||
      crossedDailyCap ||
      isLargeImpulse ||
      isPaceOffTrack
    ) {
      verdict = 'caution';
      onTrack = false;
      gestureMood = 'think';

      if (crossedEnvelopeAlert || envelopeExceeded) {
        const pct = Math.round(envelopePctAfter || alertThresholdPct);
        triggerBadge = isAr ? `تنبيه عتبة ${alertThresholdPct}%` : `Seuil ${alertThresholdPct}% atteint`;
        headline = isAr
          ? `تحذير مبكر: استهلكت ${pct}% من ظرف «${envelopeName}»`
          : `Vigilance : « ${envelopeName} » atteint ${pct}%`;
        behaviorReason = isAr
          ? `السلوك الحالي يميل للتسارع في هذا الظرف؛ لست بعيداً عن المسار الصحيح لكنك تحتاج لفرملة خفيفة قبل نفاد الظرف.`
          : `Ce poste s’accélère. Un léger freinage est nécessaire pour garder votre équilibre.`;
        suggestedActionType = 'transfer_surplus';
        suggestedActionLabel = isAr ? 'موازنة الأظرفة الآن' : 'Équilibrer les enveloppes';
      } else if (isLargeImpulse) {
        triggerBadge = isAr ? 'مشتريات كمالية مرتفعة' : 'Dépense plaisir élevée';
        headline = isAr
          ? `سلوك كمالي ملحوظ: ${formatMAD(amount, lang)} في دفعة واحدة`
          : `Achat non essentiel important : ${formatMAD(amount, lang)}`;
        behaviorReason = isAr
          ? `هذه العملية ضغطت على هامش الادخار المستهدف (${targetSavingsRatePct}%). يمكنك تصحيح المسار الآن قبل تراكم الكماليات.`
          : `Cette opération réduit votre marge d’épargne visée (${targetSavingsRatePct}%).`;
        suggestedActionType = 'savings_sim';
        suggestedActionLabel = isAr ? 'محاكاة تأثير الادخار' : 'Simuler l’impact épargne';
      } else {
        triggerBadge = isAr ? 'انحراف طفيف عن المسار' : 'Légère dérive du rythme';
        headline = isAr
          ? `انتبه للوتيرة: صرف اليوم المتغير بلغ ${formatMAD(todayVariableSpentAfter, lang)} (السقف ${formatMAD(dailyCap, lang)})`
          : `Vigilance rythme : ${formatMAD(todayVariableSpentAfter, lang)} aujourd’hui (cible ${formatMAD(dailyCap, lang)})`;
        behaviorReason = isAr
          ? `الرصيد لا يزال إيجابياً (${formatMAD(remainingAfter, lang)})، لكن الاستمرار بهذا الإيقاع قد يقلص نسبة الادخار إلى ${Math.max(0, projectedSavingsRatePct)}%.`
          : `Le solde reste positif (${formatMAD(remainingAfter, lang)}), mais votre rythme menace l’objectif d’épargne.`;
        suggestedActionType = 'pacing';
        suggestedActionLabel = isAr ? 'ضبط وتيرة الأيام القادمة' : 'Ajuster le rythme';
      }

      immediateAction = isAr
        ? `اكتفِ بمصروفات هذا اليوم ولا تضف أي شراء ثانوي حتى الغد، مع احترام سقف ${formatMAD(Math.max(0, safeDailyAfter), lang)}/يوم.`
        : `Arrêtez les achats non essentiels pour aujourd’hui et restez sous ${formatMAD(Math.max(0, safeDailyAfter), lang)}/jour.`;

      mediumTermAction = isAr
        ? `خلال هذا الأسبوع: وزّع ما تبقى من الظرف بحذر على الـ ${Math.max(1, daysLeft)} يوماً المتبقية واجعل القُفّة مركّزة على الأولويات.`
        : `Cette semaine, répartissez le solde restant sur les ${Math.max(1, daysLeft)} jours à venir.`;

      longTermAction = isAr
        ? `على المدى البعيد: إذا تكرر ضغط «${envelopeName}» لشهرين متتاليين، ارفع مخصصه بـ 5% على حساب الكماليات عند الأجرة القادمة.`
        : `À long terme, ajustez l’allocation de « ${envelopeName} » à la prochaine paie si ce besoin est structurel.`;

      correctionSteps = isAr
        ? [
            `خفّض مصروفات الغد بمقدار ${formatMAD(Math.min(amount, Math.max(20, Math.round(amount * 0.5))), lang)} لإعادة التوازن السريع.`,
            'استعمل ميزة البحث عن فائض في ظرف هادئ بدل السحب من صندوق الطوارئ.',
            `حافظ على نسبة ادخار لا تقل عن ${targetSavingsRatePct}% عند نهاية الدورة.`,
          ]
        : [
            'Réduisez les dépenses de demain pour compenser l’écart.',
            'Utilisez le transfert de surplus plutôt que de toucher à l’épargne.',
          ];

      ideas = isAr
        ? [
            'فكرة: حضّر لائحة تسوق مسبقة في التطبيق قبل الخروج لتجنب الزيادات العفوية.',
            'فكرة: خصص تحدّي «3 أيام بلا كماليات» لرفع فائض نهاية الشهر.',
          ]
        : [
            'Préparez une liste de courses chiffrée avant de sortir.',
            'Lancez un défi 3 jours sans loisirs pour restaurer votre marge.',
          ];
    }
    // 3. GOOD BEHAVIOR (Positive reinforcement when noteworthy)
    else if (isDisciplinedGoodMilestone) {
      verdict = 'good';
      onTrack = true;
      gestureMood = isPositiveSavingsMilestone ? 'celebrate' : 'nod';

      if (isPositiveSavingsMilestone) {
        triggerBadge = isAr ? 'خطوة بناء الثروة ✓' : 'Action d’épargne positive ✓';
        headline = isAr
          ? `سلوك مالي ممتاز! وجّهت ${formatMAD(amount, lang)} نحو الادخار / سداد الالتزامات`
          : `Excellent réflexe ! ${formatMAD(amount, lang)} orientés vers l’épargne/dettes`;
        behaviorReason = isAr
          ? `أنت على الطريق الصحيح تماماً: هذه الحركة ترفع أمانك المالي وتقرّبك من هدف الادخار (${targetSavingsRatePct}%).`
          : `Vous êtes pleinement sur la bonne voie vers votre objectif d’épargne (${targetSavingsRatePct}%).`;
        suggestedActionType = 'savings_sim';
        suggestedActionLabel = isAr ? 'شاهد نمو ادخارك السنوي' : 'Voir la projection d’épargne';
      } else {
        triggerBadge = isAr ? 'انضباط يومي متوازن ✓' : 'Rythme maîtrisé ✓';
        headline = isAr
          ? `سلوك جيد وعلى الطريق الصحيح — استهلاك اليوم المتغير ${formatMAD(todayVariableSpentAfter, lang)} من أصل ${formatMAD(dailyCap, lang)}`
          : `Bon comportement financier — ${formatMAD(todayVariableSpentAfter, lang)} sur ${formatMAD(dailyCap, lang)}`;
        behaviorReason = isAr
          ? `المصروف ضمن السقف الآمن ولا يضغط على الأظرفة؛ وتيرتك الحالية تتجه لفائض متوقع قدره ${formatMAD(Math.max(0, projectedMonthEndBalance), lang)}.`
          : `Dépense maîtrisée : votre projection de fin de mois reste excédentaire (${formatMAD(Math.max(0, projectedMonthEndBalance), lang)}).`;
        suggestedActionType = 'envelopes';
        suggestedActionLabel = isAr ? 'استعراض صحة الأظرفة' : 'Voir les enveloppes';
      }

      immediateAction = isAr
        ? `استمر بهذا الهدوء! ما زال متاحاً لك اليوم ${formatMAD(Math.max(0, dailyCap - todayVariableSpentAfter), lang)} داخل السقف الآمن.`
        : `Continuez ainsi ! Il vous reste ${formatMAD(Math.max(0, dailyCap - todayVariableSpentAfter), lang)} de marge sûre aujourd’hui.`;

      mediumTermAction = isAr
        ? `خلال بقية الشهر (${daysLeft} يوماً): حافظ على نفس السقف (${formatMAD(Math.max(0, safeDailyAfter), lang)}/يوم) لتضمن ترحيل فائض مريح.`
        : `Sur les ${daysLeft} prochains jours, maintenez ${formatMAD(Math.max(0, safeDailyAfter), lang)}/jour pour sécuriser un surplus.`;

      longTermAction = isAr
        ? `على المدى البعيد: تحويل هذا الانضباط إلى عادة شهرية يبني لك احتياطي طوارئ صلب ويحقق أهدافك دون ديون.`
        : `À long terme, cette régularité consolide votre fonds d’urgence sans recourir au crédit.`;

      correctionSteps = isAr
        ? [
            'لا تحتاج لتغيير المسار؛ فقط ثبّت فائض هذا الأسبوع في ظرف الادخار بنهاية الأسبوع.',
            'حافظ على تسجيل كل حركة يومية فورياً كما فعلت الآن.',
          ]
        : [
            'Aucune correction requise : transférez l’excédent en fin de semaine vers l’épargne.',
          ];

      ideas = isAr
        ? [
            'فكرة تحفيزية: حوّل 50% من فائض اليوم مباشرة نحو أحد أهدافك المالية.',
            'فكرة: واصل سلسلة الأيام المنضبطة لرفع رصيد الأمان الشهري.',
          ]
        : [
            'Transférez 50% de votre marge non utilisée vers un objectif financier.',
          ];
    } else {
      // Routine normal expense — stay completely hidden!
      return null;
    }
  }

  const speakScript = isAr
    ? `${headline}. ${behaviorReason} في نفس اللحظة: ${immediateAction}`
    : `${headline}. ${behaviorReason} Immédiatement : ${immediateAction}`;

  return {
    id: `adv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    createdAt: now,
    shouldAppear: true,
    verdict,
    onTrack,
    gestureMood,
    triggerBadge,
    headline,
    behaviorReason,
    immediateAction,
    mediumTermAction,
    longTermAction,
    correctionSteps,
    ideas,
    suggestedActionType,
    suggestedActionLabel,
    speakScript,
    expense: newExpense,
    metrics: {
      amount,
      isFixedExpense: isFixedTarget,
      envelopeName,
      envelopeAllocated,
      envelopePctAfter: envelopePctAfter !== null ? Math.round(envelopePctAfter) : null,
      remainingMonthAfter: remainingAfter,
      dailyCap,
      todaySpentAfter: todayVariableSpentAfter,
      daysLeftInMonth: daysLeft,
      safeDailyAfter: Math.round(safeDailyAfter),
      projectedMonthEndBalance: Math.round(projectedMonthEndBalance),
      projectedSavingsRatePct,
      targetSavingsRatePct,
    },
  };
}

