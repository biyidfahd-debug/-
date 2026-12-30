import React from 'react';
import {
  Layers,
  PieChart,
  Split,
  Clock,
  Check,
  Edit2,
  Trash2,
} from 'lucide-react';
import { BudgetItem, BudgetDistributionMode, MonthBudget, CategoryMeta } from '../types/budget';
import {
  formatMAD,
  calculateFixedAllocated,
  calculateVariableAllocated,
  calculateFixedSpent,
  calculateVariableSpent,
  calculate503020Summary,
  calculateItemSpent,
  getDueStatus,
} from '../utils/budgetUtils';
import { Language, TRANSLATIONS } from '../i18n/translations';

interface BudgetModeSwitchProps {
  currentBudget: MonthBudget;
  categoriesMeta?: CategoryMeta[];
  mode: BudgetDistributionMode;
  onModeChange: (mode: BudgetDistributionMode) => void;
  onToggleItemPaid: (itemId: string) => void;
  onOpenEditItem: (item: BudgetItem) => void;
  onDeleteItem: (itemId: string) => void;
  onOpenPaydayDistribution?: () => void;
  lang: Language;
  currentDay: number;
}

export const BudgetModeSwitch: React.FC<BudgetModeSwitchProps> = ({
  currentBudget,
  categoriesMeta = [],
  mode,
  onModeChange,
  onToggleItemPaid,
  onOpenEditItem,
  onDeleteItem,
  onOpenPaydayDistribution,
  lang,
  currentDay,
}) => {
  const t = TRANSLATIONS[lang];
  const { salary, items, expenses, year, month } = currentBudget;

  const fixedAllocated = calculateFixedAllocated(items);
  const variableAllocated = calculateVariableAllocated(items);
  const fixedSpent = calculateFixedSpent(items, expenses);
  const variableSpent = calculateVariableSpent(items, expenses);

  const fixedRatio = salary > 0 ? Math.round((fixedAllocated / salary) * 100) : 0;
  const variableRatio = salary > 0 ? Math.round((variableAllocated / salary) * 100) : 0;

  // Unified 50/30/20 + Envelopes Metrics (includes preserved savings reserve)
  const summary503020 = calculate503020Summary(currentBudget, categoriesMeta, lang);
  const { needs, wants, savings } = summary503020.pillars;
  const totalAllocated = summary503020.totalAllocated;
  const unallocatedMAD = summary503020.unallocatedSalary;
  const isZeroBasedBalanced = Math.abs(unallocatedMAD) < 0.01;

  // Map active mode to the 4 methods
  const activeMethod: 'rule_50_30_20' | 'envelopes_only' | 'hybrid' | 'zero_based' =
    mode === 'percentage_rules' || mode === 'rule_50_30_20'
      ? 'rule_50_30_20'
      : mode === 'hybrid'
      ? 'hybrid'
      : mode === 'zero_based'
      ? 'zero_based'
      : 'envelopes_only';

  return (
    <div className="space-y-4">
      {/* 4 Frameworks Segmented Mode Selector */}
      <div className="bg-white dark:bg-neutral-900 p-3 rounded-2xl border border-neutral-200 dark:border-neutral-800 shadow-xs space-y-2.5 no-print">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <span className="text-xs font-bold text-neutral-800 dark:text-neutral-200 flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-teal-600 dark:text-emerald-400" />
            <span>{lang === 'ar' ? 'طريقة تسيير الأجرة والأظرفة:' : 'Méthode de gestion budgétaire :'}</span>
          </span>

          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 px-2.5 py-0.5 rounded-lg border border-emerald-200 dark:border-emerald-800">
              {lang === 'ar' ? 'توازن 50/30/20: ' : 'Équilibre 50/30/20 : '}
              <strong className="font-mono tabular-nums">{summary503020.adherenceScore}%</strong>
            </span>
            {onOpenPaydayDistribution && (
              <button
                type="button"
                onClick={onOpenPaydayDistribution}
                className="px-2.5 py-1 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-[11px] font-bold transition-colors cursor-pointer"
              >
                {lang === 'ar' ? 'موازنة الأظرفة (50/30/20)' : 'Équilibrer (50/30/20)'}
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 bg-neutral-100 dark:bg-neutral-800/80 rounded-xl">
          {/* Method 1: 50/30/20 */}
          <button
            type="button"
            onClick={() => onModeChange('rule_50_30_20')}
            className={`flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold rounded-lg transition-all cursor-pointer ${
              activeMethod === 'rule_50_30_20'
                ? 'bg-white dark:bg-neutral-700 text-blue-700 dark:text-blue-300 shadow-xs'
                : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900'
            }`}
          >
            <PieChart className="w-3.5 h-3.5 text-blue-600" />
            <span>50/30/20</span>
          </button>

          {/* Method 2: Envelopes Only */}
          <button
            type="button"
            onClick={() => onModeChange('envelopes_only')}
            className={`flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold rounded-lg transition-all cursor-pointer ${
              activeMethod === 'envelopes_only'
                ? 'bg-white dark:bg-neutral-700 text-emerald-700 dark:text-emerald-300 shadow-xs'
                : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900'
            }`}
          >
            <Layers className="w-3.5 h-3.5 text-emerald-600" />
            <span>{lang === 'ar' ? 'الأظرفة فقط' : 'Enveloppes'}</span>
          </button>

          {/* Method 3: Hybrid (Default unified) */}
          <button
            type="button"
            onClick={() => onModeChange('hybrid')}
            className={`flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold rounded-lg transition-all cursor-pointer ${
              activeMethod === 'hybrid'
                ? 'bg-white dark:bg-neutral-700 text-purple-700 dark:text-purple-300 shadow-xs'
                : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900'
            }`}
          >
            <Split className="w-3.5 h-3.5 text-purple-600" />
            <span>{lang === 'ar' ? 'الأظرفة + 50/30/20' : 'Mixte 50/30/20'}</span>
          </button>

          {/* Method 4: Zero-Based */}
          <button
            type="button"
            onClick={() => onModeChange('zero_based')}
            className={`flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold rounded-lg transition-all cursor-pointer ${
              activeMethod === 'zero_based'
                ? 'bg-white dark:bg-neutral-700 text-amber-700 dark:text-amber-300 shadow-xs'
                : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900'
            }`}
          >
            <Check className="w-3.5 h-3.5 text-amber-600" />
            <span>{lang === 'ar' ? 'الميزانية الصفرية' : 'Base Zéro'}</span>
          </button>
        </div>
      </div>

      {/* Mode 1: 50-30-20 Percentage Rules View */}
      {(activeMethod === 'rule_50_30_20' || activeMethod === 'hybrid') && (
        <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200 dark:border-neutral-800 p-5 space-y-5 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-neutral-900 dark:text-white flex items-center gap-2">
                <PieChart className="w-5 h-5 text-blue-600" />
                <span>{lang === 'ar' ? 'توازن قاعدة 50/30/20 (الأظرفة + الصرف الحر)' : 'Règle 50/30/20 (Enveloppes + Dépenses libres)'}</span>
              </h3>
              <p className="text-xs text-neutral-500 mt-0.5">
                {lang === 'ar'
                  ? 'يجمع تلقائياً بين مصاريف الأظرفة والمصاريف اليومية الحرة مع احتساب الرصيد المحفوظ في التوفير'
                  : 'Combine enveloppes et dépenses libres tout en comptabilisant l’épargne préservée'}
              </p>
            </div>
            {summary503020.totalSpent > 0 && (
              <div className="text-[11px] font-mono tabular-nums text-neutral-600 dark:text-neutral-300 bg-neutral-100 dark:bg-neutral-800 px-2.5 py-1 rounded-lg border border-neutral-200 dark:border-neutral-700 shrink-0">
                {lang === 'ar'
                  ? `من الأظرفة: ${formatMAD(summary503020.fromEnvelopesSpent, lang)} · حر: ${formatMAD(summary503020.directFreeSpent, lang)}`
                  : `Enveloppes : ${formatMAD(summary503020.fromEnvelopesSpent, lang)} · Libre : ${formatMAD(summary503020.directFreeSpent, lang)}`}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* 50% Needs */}
            <div className="p-4 rounded-xl border border-emerald-200 dark:border-emerald-800/40 bg-emerald-50/50 dark:bg-emerald-950/20 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-emerald-900 dark:text-emerald-200">
                  {lang === 'ar' ? 'التغذية والأساسيات (50%)' : 'Alimentation & Besoins (50%)'}
                </span>
                <span className={`font-mono font-bold tabular-nums ${needs.status === 'over' ? 'text-rose-600' : 'text-emerald-700 dark:text-emerald-400'}`}>
                  {needs.spentPct}%
                </span>
              </div>
              <div className="text-base font-bold font-mono tabular-nums text-neutral-900 dark:text-white">
                {formatMAD(needs.totalSpent, lang)}
              </div>
              <div className="text-[11px] text-neutral-500 flex justify-between font-mono tabular-nums">
                <span>{lang === 'ar' ? 'مخصص الأظرفة:' : 'Alloué env. :'}</span>
                <span>{formatMAD(needs.allocated, lang)} ({needs.allocatedPct}%)</span>
              </div>
              <div className="text-[11px] text-neutral-500 flex justify-between font-mono tabular-nums">
                <span>{lang === 'ar' ? 'الهدف (50%):' : 'Cible (50%) :'}</span>
                <span>{formatMAD(needs.targetAmount, lang)}</span>
              </div>
              <div className="w-full h-2 bg-emerald-200 dark:bg-emerald-900 rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all ${needs.totalSpent > needs.targetAmount ? 'bg-rose-600' : 'bg-emerald-600'}`}
                  style={{ width: `${Math.min(100, (needs.totalSpent / (needs.targetAmount || 1)) * 100)}%` }}
                />
              </div>
              <div className={`text-[10.5px] font-semibold ${needs.status === 'over' ? 'text-rose-600 dark:text-rose-400' : 'text-neutral-500'}`}>
                {needs.totalSpent > needs.targetAmount
                  ? (lang === 'ar' ? `تجاوز السقف بـ ${formatMAD(needs.totalSpent - needs.targetAmount, lang)}` : `Excès de ${formatMAD(needs.totalSpent - needs.targetAmount, lang)}`)
                  : (lang === 'ar' ? `متبقي من سقف 50%: ${formatMAD(Math.max(0, needs.targetAmount - needs.totalSpent), lang)}` : `Reste cible 50% : ${formatMAD(Math.max(0, needs.targetAmount - needs.totalSpent), lang)}`)}
              </div>
            </div>

            {/* 30% Wants */}
            <div className="p-4 rounded-xl border border-amber-200 dark:border-amber-800/40 bg-amber-50/50 dark:bg-amber-950/20 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-amber-900 dark:text-amber-200">
                  {lang === 'ar' ? 'الكماليات وDivers (30%)' : 'Loisirs & Divers (30%)'}
                </span>
                <span className={`font-mono font-bold tabular-nums ${wants.status === 'over' ? 'text-rose-600' : 'text-amber-700 dark:text-amber-400'}`}>
                  {wants.spentPct}%
                </span>
              </div>
              <div className="text-base font-bold font-mono tabular-nums text-neutral-900 dark:text-white">
                {formatMAD(wants.totalSpent, lang)}
              </div>
              <div className="text-[11px] text-neutral-500 flex justify-between font-mono tabular-nums">
                <span>{lang === 'ar' ? 'مخصص الأظرفة:' : 'Alloué env. :'}</span>
                <span>{formatMAD(wants.allocated, lang)} ({wants.allocatedPct}%)</span>
              </div>
              <div className="text-[11px] text-neutral-500 flex justify-between font-mono tabular-nums">
                <span>{lang === 'ar' ? 'الهدف (30%):' : 'Cible (30%) :'}</span>
                <span>{formatMAD(wants.targetAmount, lang)}</span>
              </div>
              <div className="w-full h-2 bg-amber-200 dark:bg-amber-900 rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all ${wants.totalSpent > wants.targetAmount ? 'bg-rose-600' : 'bg-amber-500'}`}
                  style={{ width: `${Math.min(100, (wants.totalSpent / (wants.targetAmount || 1)) * 100)}%` }}
                />
              </div>
              <div className={`text-[10.5px] font-semibold ${wants.status === 'over' ? 'text-rose-600 dark:text-rose-400' : 'text-neutral-500'}`}>
                {wants.totalSpent > wants.targetAmount
                  ? (lang === 'ar' ? `أعلى من السقف بـ ${formatMAD(wants.totalSpent - wants.targetAmount, lang)}` : `Excès de ${formatMAD(wants.totalSpent - wants.targetAmount, lang)}`)
                  : (lang === 'ar' ? `متاح ضمن سقف 30%: ${formatMAD(Math.max(0, wants.targetAmount - wants.totalSpent), lang)}` : `Reste cible 30% : ${formatMAD(Math.max(0, wants.targetAmount - wants.totalSpent), lang)}`)}
              </div>
            </div>

            {/* 20% Debts & Savings (spent + preserved reserve) */}
            <div className="p-4 rounded-xl border border-blue-200 dark:border-blue-800/40 bg-blue-50/50 dark:bg-blue-950/20 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-blue-900 dark:text-blue-200">
                  {lang === 'ar' ? 'الديون والتوفير (20%)' : 'Épargne & Dettes (20%)'}
                </span>
                <span className="font-mono font-bold tabular-nums text-blue-700 dark:text-blue-400">{savings.effectivePct}%</span>
              </div>
              <div className="text-base font-bold font-mono tabular-nums text-neutral-900 dark:text-white">
                {formatMAD(savings.effectiveAmount, lang)}
              </div>
              <div className="text-[11px] text-neutral-500 flex justify-between font-mono tabular-nums">
                <span>{lang === 'ar' ? 'مخصص الأظرفة:' : 'Alloué env. :'}</span>
                <span>{formatMAD(savings.allocated, lang)} ({savings.allocatedPct}%)</span>
              </div>
              <div className="text-[11px] text-neutral-500 flex justify-between font-mono tabular-nums">
                <span>{lang === 'ar' ? 'الهدف (20%):' : 'Cible (20%) :'}</span>
                <span>{formatMAD(savings.targetAmount, lang)}</span>
              </div>
              <div className="w-full h-2 bg-blue-200 dark:bg-blue-900 rounded-full overflow-hidden">
                <div
                  className="h-full bg-blue-600 transition-all"
                  style={{ width: `${Math.min(100, (savings.effectiveAmount / (savings.targetAmount || 1)) * 100)}%` }}
                />
              </div>
              <div className="text-[10.5px] text-neutral-500">
                {savings.effectiveAmount >= savings.targetAmount
                  ? (lang === 'ar' ? `هدف 20% محقق (منه ${formatMAD(savings.preservedReserve, lang)} محفوظ)` : `Cible 20% atteinte`)
                  : (lang === 'ar' ? `محفوظ حالياً: ${formatMAD(savings.preservedReserve, lang)} · ينقص ${formatMAD(Math.max(0, savings.targetAmount - savings.effectiveAmount), lang)}` : `Préservé : ${formatMAD(savings.preservedReserve, lang)}`)}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Mode 3: Zero-Based Budgeting View */}
      {activeMethod === 'zero_based' && (
        <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200 dark:border-neutral-800 p-5 space-y-4 shadow-xs">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-neutral-900 dark:text-white flex items-center gap-2">
                <Check className="w-5 h-5 text-amber-600" />
                <span>{lang === 'ar' ? 'الميزانية الصفرية (Zero-Based Budgeting)' : 'Budget à Base Zéro'}</span>
              </h3>
              <p className="text-xs text-neutral-500 mt-0.5">
                {lang === 'ar'
                  ? '«كل درهم له مهمة محددة»: الأجرة الصافية مطروحة من مجموع مخصصات الأظرفة يجب أن تساوي 0 درهم.'
                  : 'Chaque dirham a une mission : Salaire - Allocations = 0 MAD.'}
              </p>
            </div>

            <span className={`px-3 py-1 rounded-full text-xs font-bold border ${
              isZeroBasedBalanced
                ? 'bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 border-emerald-300'
                : 'bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 border-amber-300'
            }`}>
              {isZeroBasedBalanced ? (lang === 'ar' ? 'ميزانية موزونة 100% ✅' : 'Équilibré 100% ✅') : (lang === 'ar' ? 'متبقي للتوزيع ⚠️' : 'Non alloué ⚠️')}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-3 bg-neutral-50 dark:bg-neutral-800/60 rounded-xl border border-neutral-200 dark:border-neutral-700">
              <span className="text-[10px] text-neutral-400 block">{lang === 'ar' ? 'الأجرة الصافية المعتمدة' : 'Salaire net'}</span>
              <span className="font-mono font-bold text-sm text-neutral-900 dark:text-white">{formatMAD(salary, lang)}</span>
            </div>
            <div className="p-3 bg-neutral-50 dark:bg-neutral-800/60 rounded-xl border border-neutral-200 dark:border-neutral-700">
              <span className="text-[10px] text-neutral-400 block">{lang === 'ar' ? 'مجموع المخصص في الأظرفة' : 'Total alloué'}</span>
              <span className="font-mono font-bold text-sm text-neutral-900 dark:text-white">{formatMAD(totalAllocated, lang)}</span>
            </div>
            <div className={`p-3 rounded-xl border ${
              isZeroBasedBalanced
                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 text-emerald-800 dark:text-emerald-300'
                : 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 text-amber-800 dark:text-amber-300'
            }`}>
              <span className="text-[10px] block opacity-80">{lang === 'ar' ? 'الفارق المتبقي (الهدف = 0 د.م)' : 'Différence cible = 0'}</span>
              <span className="font-mono font-bold text-sm">{formatMAD(unallocatedMAD, lang)}</span>
            </div>
          </div>
        </div>
      )}

      {/* Mode 4: Hybrid (التناسب بين الطريقتين) or Fixed vs Variable */}
      {(activeMethod === 'hybrid' || mode === 'fixed_variable') && (
        <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200 dark:border-neutral-800 p-5 space-y-5 shadow-xs">
          <div>
            <h3 className="text-base font-bold text-neutral-900 dark:text-white flex items-center gap-2">
              <Split className="w-5 h-5 text-purple-600" />
              <span>{lang === 'ar' ? 'طريقة التناسب بين الطريقتين (المختلطة)' : 'Méthode Mixte (Hybride)'}</span>
            </h3>
            <p className="text-xs text-neutral-500 mt-0.5">
              {lang === 'ar'
                ? 'الجمع الذكي بين التوزيع الكلي (50/30/20 للثوابت والادخار) مع إدارة أظرفة التغذية واليوميات أسبوعياً'
                : 'Combinaison idéale : répartition globale 50/30/20 et gestion hebdomadaire de l’alimentation'}
            </p>
          </div>

          {/* KPI Split Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Fixed */}
            <div className="p-4 bg-purple-50/60 dark:bg-purple-950/20 border border-purple-200 dark:border-purple-800/40 rounded-xl space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-purple-900 dark:text-purple-200 flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-purple-600" />
                  <span>{t.fixedExpenses}</span>
                </span>
                <span className="font-mono font-bold text-purple-700">{fixedRatio}%</span>
              </div>
              <div className="text-xl font-bold font-mono tabular-nums text-neutral-900 dark:text-white">
                {formatMAD(fixedAllocated, lang)}
              </div>
              <div className="text-xs text-neutral-500 flex justify-between font-mono pt-1">
                <span>{lang === 'ar' ? 'صُرف منها حتى الآن:' : 'Dépensé :'} {formatMAD(fixedSpent, lang)}</span>
                <span>{items.filter((i) => i.expenseType === 'fixed').length} {lang === 'ar' ? 'التزامات ثابتة' : 'charges'}</span>
              </div>
            </div>

            {/* Variable */}
            <div className="p-4 bg-teal-50/60 dark:bg-teal-950/20 border border-teal-200 dark:border-teal-800/40 rounded-xl space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-teal-900 dark:text-teal-200 flex items-center gap-1.5">
                  <Layers className="w-4 h-4 text-teal-600" />
                  <span>{t.variableExpenses}</span>
                </span>
                <span className="font-mono font-bold text-teal-700">{variableRatio}%</span>
              </div>
              <div className="text-xl font-bold font-mono tabular-nums text-neutral-900 dark:text-white">
                {formatMAD(variableAllocated, lang)}
              </div>
              <div className="text-xs text-neutral-500 flex justify-between font-mono pt-1">
                <span>{lang === 'ar' ? 'صُرف منها حتى الآن:' : 'Dépensé :'} {formatMAD(variableSpent, lang)}</span>
                <span>{items.filter((i) => i.expenseType !== 'fixed').length} {lang === 'ar' ? 'بنود متغيرة' : 'postes'}</span>
              </div>
            </div>
          </div>

          {/* Fixed Items List with Deadlines / Edit */}
          <div className="space-y-3 pt-2">
            <h4 className="text-xs font-bold text-neutral-700 dark:text-neutral-300 flex items-center justify-between">
              <span>{lang === 'ar' ? 'جدول الالتزامات والمصاريف الثابتة ومواعيد استحقاقها' : 'Échéancier des charges fixes'}</span>
              <span className="text-neutral-400 text-[11px]">
                {lang === 'ar' ? 'اضغط على زر التعديل لتغيير الأجل أو المبلغ' : 'Modifier pour changer l’échéance'}
              </span>
            </h4>

            <div className="divide-y divide-neutral-100 dark:divide-neutral-800 border border-neutral-200 dark:border-neutral-800 rounded-xl overflow-hidden">
              {items
                .filter((i) => i.expenseType === 'fixed')
                .map((item) => {
                  const dueInfo = getDueStatus(item, year, month, currentDay, lang);
                  const spent = calculateItemSpent(item.id, expenses);

                  return (
                    <div
                      key={item.id}
                      className="p-3.5 hover:bg-neutral-50 dark:hover:bg-neutral-800/40 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => onToggleItemPaid(item.id)}
                          className={`w-5 h-5 rounded flex items-center justify-center transition-colors cursor-pointer ${
                            item.isPaid
                              ? 'bg-emerald-600 text-white'
                              : 'border-2 border-neutral-300 dark:border-neutral-600'
                          }`}
                        >
                          {item.isPaid && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                        </button>

                        <div>
                          <div className="font-semibold text-neutral-900 dark:text-white flex items-center gap-2">
                            <span>{item.name}</span>
                            {item.dueDay && (
                              <span className="font-mono text-[11px] text-purple-700 dark:text-purple-400 bg-purple-50 dark:bg-purple-950/40 px-1.5 py-0.5 rounded">
                                {t.dueDayLabel.split('(')[0]}: {item.dueDay}
                              </span>
                            )}
                          </div>
                          {dueInfo.hasDueDate && (
                            <div className="text-[11px] text-neutral-500 mt-0.5">
                              {dueInfo.badgeLabel}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-4 shrink-0">
                        <div className="text-end">
                          <div className="font-bold font-mono tabular-nums text-neutral-900 dark:text-white">
                            {formatMAD(item.allocatedAmount, lang)}
                          </div>
                          <div className="text-[10px] text-neutral-400 font-mono tabular-nums">
                            {t.spent}: {formatMAD(spent, lang)}
                          </div>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onOpenEditItem(item)}
                            title={t.editItem}
                            className="p-1.5 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 rounded cursor-pointer"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteItem(item.id)}
                            title={t.deleteItem}
                            className="p-1.5 text-neutral-400 hover:text-red-600 rounded cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
