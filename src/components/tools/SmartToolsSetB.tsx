import React, { useState, useMemo, useEffect } from 'react';
import {
  ArrowLeftRight,
  Hourglass,
  ShieldAlert,
  Users,
  Repeat,
  Plus,
  Trash2,
  CheckCircle2,
  XCircle,
  TrendingUp,
} from 'lucide-react';
import { MonthBudget, ExpenseLocation, CategoryMeta, EnvelopeCategory } from '../../types/budget';
import { Language } from '../../i18n/translations';
import { formatMAD, calculateTotalSpent, formatToDateStr, getMonthLabel, resolveExpenseWeekNumber } from '../../utils/budgetUtils';
import {
  CoolingOffItem,
  SplitParticipant,
  RecurringHabitOrSub,
  STORAGE_KEYS_NEW,
  DEFAULT_SUBSCRIPTIONS,
  BACKUP_RESTORED_EVENT,
  loadStored,
  saveStored,
} from '../../types/newFeatures';

interface ToolBCommonProps {
  currentBudget: MonthBudget;
  allMonths: Record<string, MonthBudget>;
  categoriesMeta: CategoryMeta[];
  lang: Language;
  onAddExpense: (
    itemId: string,
    amount: number,
    description: string,
    date: string,
    weekNumber?: number,
    time?: string,
    location?: ExpenseLocation
  ) => void;
  onNotify?: (msg: string) => void;
}

// =====================================================================
// 6. مقارنة ميزانيتين شهر بشهر (Month-to-Month Comparator)
// =====================================================================
export const MonthComparatorTool: React.FC<{
  currentBudget: MonthBudget;
  allMonths: Record<string, MonthBudget>;
  categoriesMeta: CategoryMeta[];
  lang: Language;
}> = ({ currentBudget, allMonths, categoriesMeta, lang }) => {
  const monthKeys = useMemo(() => Object.keys(allMonths).sort(), [allMonths]);
  const [monthAId, setMonthAId] = useState<string>(() => monthKeys[Math.max(0, monthKeys.length - 2)] || currentBudget.id);
  const [monthBId, setMonthBId] = useState<string>(() => currentBudget.id);

  useEffect(() => {
    if (!allMonths[monthAId]) {
      setMonthAId(monthKeys[Math.max(0, monthKeys.length - 2)] || currentBudget.id);
    }
    if (!allMonths[monthBId]) {
      setMonthBId(currentBudget.id);
    }
  }, [allMonths, monthKeys, currentBudget.id, monthAId, monthBId]);

  const mA = allMonths[monthAId] || currentBudget;
  const mB = allMonths[monthBId] || currentBudget;

  const spentA = calculateTotalSpent(mA.expenses);
  const spentB = calculateTotalSpent(mB.expenses);
  const soldeA = mA.salary - spentA;
  const soldeB = mB.salary - spentB;
  const spentDiff = spentB - spentA;
  const soldeDiff = soldeB - soldeA;

  const safeCategoriesMeta = categoriesMeta || [];
  const categories: EnvelopeCategory[] = safeCategoriesMeta.map((c) => c.id);
  const sumCat = (b: MonthBudget, cat: EnvelopeCategory) => {
    const itemIds = new Set(b.items.filter((i) => i.category === cat).map((i) => i.id));
    return b.expenses.filter((e) => itemIds.has(e.itemId)).reduce((s, e) => s + e.amount, 0);
  };

  return (
    <div className="space-y-4">
      <div className="p-4 rounded-2xl bg-slate-900 text-white flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-sky-500/20 flex items-center justify-center shrink-0">
          <ArrowLeftRight className="w-5 h-5 text-sky-300" />
        </div>
        <div>
          <h3 className="text-sm font-black">{lang === 'ar' ? 'مقارنة ميزانيتين شهر بشهر' : 'Comparateur de Budgets Mensuels'}</h3>
          <p className="text-xs text-slate-300">
            {lang === 'ar' ? 'قارن الأجرة، مجموع الصرف، والفائض بين أي شهرين لمعرفة تطورك المالي' : 'Comparez salaires, dépenses et épargne entre deux mois'}
          </p>
        </div>
      </div>

      {/* Month Selectors */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="p-3 rounded-2xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700">
          <label className="text-[11px] font-bold text-neutral-500 block mb-1">{lang === 'ar' ? 'الشهر المرجعي (أ):' : 'Mois de référence (A) :'}</label>
          <select
            value={monthAId}
            onChange={(e) => setMonthAId(e.target.value)}
            className="w-full h-10 px-3 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs font-bold"
          >
            {monthKeys.map((k) => (
              <option key={k} value={k}>
                {getMonthLabel(allMonths[k].year, allMonths[k].month, lang)}
              </option>
            ))}
          </select>
        </div>
        <div className="p-3 rounded-2xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700">
          <label className="text-[11px] font-bold text-neutral-500 block mb-1">{lang === 'ar' ? 'الشهر المقارَن (ب):' : 'Mois comparé (B) :'}</label>
          <select
            value={monthBId}
            onChange={(e) => setMonthBId(e.target.value)}
            className="w-full h-10 px-3 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs font-bold"
          >
            {monthKeys.map((k) => (
              <option key={k} value={k}>
                {getMonthLabel(allMonths[k].year, allMonths[k].month, lang)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* KPI Comparison */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <div className="p-3.5 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 space-y-1">
          <span className="text-neutral-500">{lang === 'ar' ? 'الأجرة الصافية' : 'Salaire'}</span>
          <div className="flex items-center justify-between font-mono font-bold">
            <span>{formatMAD(mA.salary, lang)}</span>
            <span className="text-emerald-600">→ {formatMAD(mB.salary, lang)}</span>
          </div>
        </div>
        <div className="p-3.5 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 space-y-1">
          <span className="text-neutral-500">{lang === 'ar' ? 'إجمالي المصاريف' : 'Total dépensé'}</span>
          <div className="flex items-center justify-between font-mono font-bold">
            <span>{formatMAD(spentA, lang)}</span>
            <span className={spentDiff <= 0 ? 'text-emerald-600' : 'text-rose-600'}>
              → {formatMAD(spentB, lang)} ({spentDiff >= 0 ? '+' : ''}{Math.round(spentDiff)})
            </span>
          </div>
        </div>
        <div className="p-3.5 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 space-y-1">
          <span className="text-neutral-500">{lang === 'ar' ? 'الرصيد المتبقي (الشياطة)' : 'Solde restant'}</span>
          <div className="flex items-center justify-between font-mono font-bold">
            <span>{formatMAD(soldeA, lang)}</span>
            <span className={soldeDiff >= 0 ? 'text-emerald-600' : 'text-rose-600'}>
              → {formatMAD(soldeB, lang)} ({soldeDiff >= 0 ? '+' : ''}{Math.round(soldeDiff)})
            </span>
          </div>
        </div>
      </div>

      {/* Category Breakdown */}
      <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 overflow-hidden bg-white dark:bg-neutral-900">
        <div className="px-4 py-2.5 bg-neutral-50 dark:bg-neutral-800/70 text-xs font-bold text-neutral-700 dark:text-neutral-200">
          {lang === 'ar' ? 'تفصيل المصاريف حسب الفئة' : 'Comparaison par catégorie'}
        </div>
        <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
          {categories.map((catId) => {
            const meta = safeCategoriesMeta.find((c) => c.id === catId);
            const vA = sumCat(mA, catId);
            const vB = sumCat(mB, catId);
            const diff = vB - vA;
            return (
              <div key={catId} className="px-4 py-2.5 flex items-center justify-between text-xs gap-2">
                <span className="font-bold text-neutral-800 dark:text-neutral-200 truncate">
                  {meta ? (lang === 'ar' ? meta.titleAr || meta.title : meta.titleFr || meta.title) : catId}
                </span>
                <div className="flex items-center gap-3 font-mono tabular-nums shrink-0">
                  <span className="text-neutral-500">{formatMAD(vA, lang)}</span>
                  <span className="font-bold text-neutral-900 dark:text-white">{formatMAD(vB, lang)}</span>
                  <span className={`font-bold ${diff <= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                    {diff >= 0 ? '+' : ''}{Math.round(diff)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

// =====================================================================
// 7. قاعدة 24 ساعة قبل الشراء (24h Cooling-Off & Work-Hours Evaluator)
// =====================================================================
export const CoolingOffRuleTool: React.FC<ToolBCommonProps> = ({ currentBudget, lang, onAddExpense, onNotify }) => {
  const [items, setItems] = useState<CoolingOffItem[]>(() => loadStored(STORAGE_KEYS_NEW.coolingOff, []));
  const [title, setTitle] = useState('');
  const [price, setPrice] = useState('');
  const [waitHours, setWaitHours] = useState('24');

  useEffect(() => {
    const syncCoolingOff = () => {
      setItems(loadStored(STORAGE_KEYS_NEW.coolingOff, []));
    };
    window.addEventListener(BACKUP_RESTORED_EVENT, syncCoolingOff);
    window.addEventListener('storage', syncCoolingOff);
    return () => {
      window.removeEventListener(BACKUP_RESTORED_EVENT, syncCoolingOff);
      window.removeEventListener('storage', syncCoolingOff);
    };
  }, []);

  const persist = (next: CoolingOffItem[]) => {
    setItems(next);
    saveStored(STORAGE_KEYS_NEW.coolingOff, next);
  };

  // Approximate hourly wage assuming ~176 work hours/month
  const hourlyWage = currentBudget.salary > 0 ? currentBudget.salary / 176 : 45;
  const totalSkippedSaved = items.filter((i) => i.status === 'skipped').reduce((s, i) => s + i.price, 0);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const p = parseFloat(price.replace(',', '.'));
    if (!title.trim() || !Number.isFinite(p) || p <= 0) return;
    persist([
      {
        id: `cool-${Date.now()}`,
        title: title.trim(),
        price: p,
        createdAt: Date.now(),
        waitHours: parseInt(waitHours, 10) || 24,
        status: 'waiting',
      },
      ...items,
    ]);
    setTitle('');
    setPrice('');
    onNotify?.(lang === 'ar' ? 'تم وضع الرغبة في مهلة التفكير بنجاح' : 'Article mis en période de réflexion');
  };

  const handleSkip = (id: string) => {
    persist(items.map((i) => (i.id === id ? { ...i, status: 'skipped' } : i)));
    onNotify?.(lang === 'ar' ? 'ممتاز! تفاديت شراءً متسرعاً ووفرت ثمنه في جيبك' : 'Bravo ! Achat évité et montant économisé');
  };

  const handleBuy = (item: CoolingOffItem) => {
    const target = currentBudget.items[0]?.id;
    const today = formatToDateStr(new Date());
    if (target) {
      onAddExpense(target, item.price, item.title, today, resolveExpenseWeekNumber(today, currentBudget));
    }
    persist(items.map((i) => (i.id === item.id ? { ...i, status: 'bought' } : i)));
    onNotify?.(lang === 'ar' ? 'تم اعتماد الشراء وتسجيله كمصروف' : 'Achat validé et enregistré');
  };

  return (
    <div className="space-y-4">
      <div className="p-4 rounded-2xl bg-gradient-to-r from-amber-800 to-orange-900 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
            <Hourglass className="w-5 h-5 text-amber-300" />
          </div>
          <div>
            <h3 className="text-sm font-black">{lang === 'ar' ? 'قاعدة 24 ساعة قبل أي شراء غير أساسي' : 'Règle des 24h Anti-Achats Impulsifs'}</h3>
            <p className="text-xs text-amber-100">
              {lang === 'ar' ? 'اكتشف كم ساعة عمل يكلفك الغرض وانتظر قبل القرار لتفادي الندم المالي' : 'Évaluez le coût en heures de travail avant de craquer'}
            </p>
          </div>
        </div>
        <div className="text-end shrink-0">
          <span className="text-[11px] text-amber-200 block">{lang === 'ar' ? 'أموال أنقذتها بالتروي:' : 'Économisé par réflexion :'}</span>
          <span className="text-lg font-black font-mono tabular-nums text-white">{formatMAD(totalSkippedSaved, lang)}</span>
        </div>
      </div>

      <form onSubmit={handleAdd} className="p-3.5 rounded-2xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700 grid grid-cols-1 sm:grid-cols-12 gap-2.5">
        <input
          type="text"
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={lang === 'ar' ? 'ماذا تفكر في شرائه؟ (ساعة، حذاء، جهاز...)' : 'Article souhaité...'}
          className="sm:col-span-5 h-10 px-3 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs"
        />
        <input
          type="number"
          required
          min="1"
          step="any"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          placeholder={lang === 'ar' ? 'الثمن (د.م)' : 'Prix MAD'}
          className="sm:col-span-3 h-10 px-3 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs font-mono"
        />
        <select
          value={waitHours}
          onChange={(e) => setWaitHours(e.target.value)}
          className="sm:col-span-2 h-10 px-2 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs font-bold"
        >
          <option value="24">{lang === 'ar' ? 'مهلة 24 ساعة' : '24 heures'}</option>
          <option value="48">{lang === 'ar' ? 'مهلة 48 ساعة' : '48 heures'}</option>
          <option value="72">{lang === 'ar' ? 'مهلة 72 ساعة' : '72 heures'}</option>
        </select>
        <button type="submit" className="sm:col-span-2 h-10 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold flex items-center justify-center gap-1">
          <Plus className="w-4 h-4" />
          <span>{lang === 'ar' ? 'تأجيل' : 'Attendre'}</span>
        </button>
      </form>

      <div className="space-y-2.5">
        {items.length === 0 ? (
          <div className="py-10 text-center text-xs text-neutral-400 border border-dashed border-neutral-200 dark:border-neutral-800 rounded-2xl">
            {lang === 'ar' ? 'أضف أي رغبة شرائية هنا لاختبار هل تستحق فعلاً أم هي نزوة مؤقتة.' : 'Ajoutez une envie d’achat pour appliquer le délai de réflexion.'}
          </div>
        ) : (
          items.map((it) => {
            const workHours = (it.price / hourlyWage).toFixed(1);
            const elapsedHours = Math.floor((Date.now() - it.createdAt) / 3600000);
            const ready = elapsedHours >= it.waitHours;
            return (
              <div key={it.id} className="p-3.5 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-xs font-bold text-neutral-900 dark:text-white">
                    <span>{it.title}</span>
                    <span className="font-mono text-amber-600">· {formatMAD(it.price, lang)}</span>
                    {it.status === 'skipped' && <span className="text-emerald-600">· {lang === 'ar' ? 'تم الصرف النظر (تم التوفير ✓)' : 'Évité ✓'}</span>}
                    {it.status === 'bought' && <span className="text-neutral-400">· {lang === 'ar' ? 'تم الشراء' : 'Acheté'}</span>}
                  </div>
                  <p className="text-[11px] text-neutral-500 mt-0.5 font-mono tabular-nums">
                    {lang === 'ar'
                      ? `يكلفك ${workHours} ساعة عمل من أجرتك · مضى ${elapsedHours}/${it.waitHours} ساعة`
                      : `Coûte ${workHours}h de travail · ${elapsedHours}/${it.waitHours}h écoulées`}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {it.status === 'waiting' && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleSkip(it.id)}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>{lang === 'ar' ? 'لن أشتريه (توفير)' : 'Renoncer'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleBuy(it)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 ${
                          ready
                            ? 'bg-neutral-900 dark:bg-neutral-700 text-white'
                            : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300'
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{lang === 'ar' ? 'شراء وتسجيل' : 'Acheter'}</span>
                      </button>
                    </>
                  )}
                  <button type="button" onClick={() => persist(items.filter((x) => x.id !== it.id))} className="p-1.5 text-neutral-400 hover:text-rose-600">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

// =====================================================================
// 8. مقياس الأمان المالي والاحتياطي (Emergency Runway Simulator)
// =====================================================================
export const EmergencyRunwayTool: React.FC<{ currentBudget: MonthBudget; lang: Language }> = ({ currentBudget, lang }) => {
  const [reserve, setReserve] = useState<string>(() => String(loadStored<number>(STORAGE_KEYS_NEW.runwayReserve, 15000)));

  useEffect(() => {
    const syncReserve = () => {
      setReserve(String(loadStored<number>(STORAGE_KEYS_NEW.runwayReserve, 15000)));
    };
    window.addEventListener(BACKUP_RESTORED_EVENT, syncReserve);
    window.addEventListener('storage', syncReserve);
    return () => {
      window.removeEventListener(BACKUP_RESTORED_EVENT, syncReserve);
      window.removeEventListener('storage', syncReserve);
    };
  }, []);
  const essentialMonthlyBurn = useMemo(() => {
    const essentials = currentBudget.items
      .filter((i) => i.category === 'essentials')
      .reduce((s, i) => s + i.allocatedAmount, 0);
    return essentials > 0 ? essentials : Math.max(1000, Math.round(currentBudget.salary * 0.6));
  }, [currentBudget]);

  const handleSaveReserve = (val: string) => {
    setReserve(val);
    const num = parseFloat(val.replace(',', '.'));
    if (Number.isFinite(num) && num >= 0) saveStored(STORAGE_KEYS_NEW.runwayReserve, num);
  };

  const parsedReserve = parseFloat(reserve.replace(',', '.'));
  const reserveNum = Number.isFinite(parsedReserve) && parsedReserve > 0 ? parsedReserve : 0;
  const monthsCovered = essentialMonthlyBurn > 0 ? reserveNum / essentialMonthlyBurn : 0;
  const target3Months = essentialMonthlyBurn * 3;
  const target6Months = essentialMonthlyBurn * 6;
  const pct6 = Math.min(100, Math.round((reserveNum / target6Months) * 100));

  return (
    <div className="space-y-4">
      <div className="p-4 rounded-2xl bg-gradient-to-r from-indigo-900 to-slate-900 text-white flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
            <ShieldAlert className="w-5 h-5 text-emerald-300" />
          </div>
          <div>
            <h3 className="text-sm font-black">{lang === 'ar' ? 'مقياس الأمان المالي وصندوق الطوارئ' : 'Simulateur Fonds d’Urgence'}</h3>
            <p className="text-xs text-indigo-100">
              {lang === 'ar' ? 'كم شهراً تستطيع تغطية ضرورياتك إذا توقف الدخل فجأة؟' : 'Combien de mois vos réserves couvrent-elles vos charges essentielles ?'}
            </p>
          </div>
        </div>
        <div className="text-end shrink-0">
          <span className="text-2xl font-black font-mono tabular-nums text-emerald-300">{monthsCovered.toFixed(1)}</span>
          <span className="text-xs block text-indigo-200">{lang === 'ar' ? 'شهر أمان' : 'mois couverts'}</span>
        </div>
      </div>

      <div className="p-4 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-bold text-neutral-700 dark:text-neutral-300 block mb-1">
              {lang === 'ar' ? 'الرصيد الادخاري / الاحتياطي المتاح لديك حالياً (د.م):' : 'Épargne de précaution disponible (MAD) :'}
            </label>
            <input
              type="number"
              min="0"
              value={reserve}
              onChange={(e) => handleSaveReserve(e.target.value)}
              className="w-full h-11 px-3 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-sm font-mono font-bold"
            />
          </div>
          <div className="p-3 rounded-xl bg-neutral-50 dark:bg-neutral-800/70 flex flex-col justify-center">
            <span className="text-[11px] text-neutral-500">{lang === 'ar' ? 'تكلفة الضروريات الشهرية من أظرفتك:' : 'Coût mensuel des essentiels :'}</span>
            <span className="text-base font-black font-mono text-neutral-900 dark:text-white mt-0.5">{formatMAD(essentialMonthlyBurn, lang)}</span>
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex justify-between text-xs font-bold">
            <span>{lang === 'ar' ? 'نسبة الوصول إلى هدف الأمان الكامل (6 أشهر):' : 'Progression vers objectif 6 mois :'}</span>
            <span className="font-mono text-emerald-600">{pct6}%</span>
          </div>
          <div className="w-full h-3 rounded-full bg-neutral-100 dark:bg-neutral-800 overflow-hidden">
            <div className="h-full bg-gradient-to-r from-emerald-500 to-teal-400 rounded-full transition-all" style={{ width: `${pct6}%` }} />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800">
            <span className="font-bold text-emerald-800 dark:text-emerald-300 block">{lang === 'ar' ? 'هدف المرحلة الأولى (3 أشهر):' : 'Palier 1 (3 mois) :'}</span>
            <span className="font-mono font-black text-sm">{formatMAD(target3Months, lang)}</span>
            <span className="block text-[11px] text-emerald-700 dark:text-emerald-400 mt-0.5">
              {reserveNum >= target3Months
                ? (lang === 'ar' ? 'محقق بالكامل ✓' : 'Objectif atteint ✓')
                : (lang === 'ar' ? `ينقصك ${formatMAD(target3Months - reserveNum, lang)}` : `Manque ${formatMAD(target3Months - reserveNum, lang)}`)}
            </span>
          </div>
          <div className="p-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800">
            <span className="font-bold text-indigo-800 dark:text-indigo-300 block">{lang === 'ar' ? 'الهدف الذهبي (6 أشهر):' : 'Objectif Or (6 mois) :'}</span>
            <span className="font-mono font-black text-sm">{formatMAD(target6Months, lang)}</span>
            <span className="block text-[11px] text-indigo-700 dark:text-indigo-400 mt-0.5">
              {reserveNum >= target6Months
                ? (lang === 'ar' ? 'أمان مالي مثالي ✓' : 'Sécurité optimale ✓')
                : (lang === 'ar' ? `بالتوفير بـ 1000 د.م/شهر تصله خلال ${Math.ceil((target6Months - reserveNum) / 1000)} شهر` : `~${Math.ceil((target6Months - reserveNum) / 1000)} mois à 1000 MAD/m`)}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

// =====================================================================
// 9. حاسبة تقسيم المصاريف المشتركة (Shared Expense Splitter)
// =====================================================================
export const SharedExpenseSplitterTool: React.FC<ToolBCommonProps> = ({ currentBudget, lang, onAddExpense, onNotify }) => {
  const [billTitle, setBillTitle] = useState(lang === 'ar' ? 'خرجة أو عشاء مشترك' : 'Sortie / Dîner partagé');
  const [participants, setParticipants] = useState<SplitParticipant[]>([
    { id: 'p-1', name: lang === 'ar' ? 'فهد 👑' : 'Fahd 👑', paidAmount: 200, isFahd: true },
    { id: 'p-2', name: lang === 'ar' ? 'شريك 2' : 'Ami 2', paidAmount: 0 },
  ]);
  const [newName, setNewName] = useState('');

  const totalBill = participants.reduce((s, p) => s + (Number(p.paidAmount) || 0), 0);
  const equalShare = participants.length > 0 ? totalBill / participants.length : 0;

  const handleAddPerson = () => {
    if (!newName.trim()) return;
    setParticipants([...participants, { id: `p-${Date.now()}`, name: newName.trim(), paidAmount: 0 }]);
    setNewName('');
  };

  const handleLogFahdShare = () => {
    if (equalShare <= 0) return;
    const itemId = currentBudget.items[0]?.id;
    const today = formatToDateStr(new Date());
    if (itemId) {
      onAddExpense(
        itemId,
        Number(equalShare.toFixed(2)),
        `${billTitle} (${lang === 'ar' ? 'حصة فهد من القسمة' : 'Part Fahd'})`,
        today,
        resolveExpenseWeekNumber(today, currentBudget)
      );
    }
    onNotify?.(lang === 'ar' ? `تم تسجيل حصتك فقط (${formatMAD(equalShare, lang)}) في مصاريف الشهر!` : 'Votre part uniquement enregistrée !');
  };

  return (
    <div className="space-y-4">
      <div className="p-4 rounded-2xl bg-teal-900 text-white flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
            <Users className="w-5 h-5 text-emerald-300" />
          </div>
          <div>
            <h3 className="text-sm font-black">{lang === 'ar' ? 'حاسبة تقسيم المصاريف المشتركة' : 'Partage de Frais (Famille / Amis)'}</h3>
            <p className="text-xs text-teal-100">
              {lang === 'ar' ? 'احسب حصة كل فرد بدقة وسجل حصتك فقط في ميزانيتك' : 'Calculez qui doit combien et enregistrez uniquement votre part'}
            </p>
          </div>
        </div>
        <div className="text-end font-mono tabular-nums shrink-0">
          <span className="text-[11px] text-teal-200 block">{lang === 'ar' ? 'حصة الفرد:' : 'Par pers. :'}</span>
          <span className="text-lg font-black">{formatMAD(equalShare, lang)}</span>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
        <input
          type="text"
          value={billTitle}
          onChange={(e) => setBillTitle(e.target.value)}
          placeholder={lang === 'ar' ? 'عنوان المصروف المشترك...' : 'Objet du partage...'}
          className="sm:col-span-6 h-10 px-3 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs"
        />
        <input
          type="text"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder={lang === 'ar' ? 'إضافة مشارك جديد...' : 'Ajouter participant...'}
          className="sm:col-span-4 h-10 px-3 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs"
        />
        <button type="button" onClick={handleAddPerson} className="sm:col-span-2 h-10 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold">
          {lang === 'ar' ? '+ فرد' : '+ Ajouter'}
        </button>
      </div>

      <div className="space-y-2">
        {participants.map((p) => {
          const net = p.paidAmount - equalShare;
          return (
            <div key={p.id} className="p-3 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-2 text-xs">
              <div className="min-w-0">
                <span className="font-bold text-neutral-900 dark:text-white">{p.name}</span>
                <span className={`block text-[11px] font-mono font-bold ${net >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                  {net > 0.5
                    ? (lang === 'ar' ? `يستحق استرداد +${net.toFixed(2)} د.م` : `À recevoir +${net.toFixed(2)} MAD`)
                    : net < -0.5
                    ? (lang === 'ar' ? `عليه دفع ${Math.abs(net).toFixed(2)} د.م` : `Doit ${Math.abs(net).toFixed(2)} MAD`)
                    : (lang === 'ar' ? 'متوازن (0 د.م)' : 'Équilibré')}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={p.paidAmount}
                  onChange={(e) => {
                    const parsed = parseFloat(e.target.value.replace(',', '.'));
                    setParticipants(
                      participants.map((x) =>
                        x.id === p.id
                          ? { ...x, paidAmount: Number.isFinite(parsed) && parsed >= 0 ? parsed : 0 }
                          : x
                      )
                    );
                  }}
                  className="w-24 h-8 px-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-xs font-mono font-bold text-center"
                />
                {!p.isFahd && participants.length > 2 && (
                  <button
                    type="button"
                    onClick={() => setParticipants(participants.filter((x) => x.id !== p.id))}
                    className="p-1 text-neutral-400 hover:text-rose-600"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <button
        type="button"
        disabled={equalShare <= 0}
        onClick={handleLogFahdShare}
        className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-black"
      >
        {lang === 'ar'
          ? `تسجيل حصة فهد فقط (${formatMAD(equalShare, lang)}) كمصروف في الشهر`
          : `Enregistrer uniquement ma part (${formatMAD(equalShare, lang)})`}
      </button>
    </div>
  );
};

// =====================================================================
// 10. كاشف الاشتراكات والتكلفة السنوية الخفية (Annual Drain Analyzer)
// =====================================================================
export const SubscriptionDrainTool: React.FC<{ currentBudget: MonthBudget; lang: Language }> = ({ currentBudget, lang }) => {
  const [items, setItems] = useState<RecurringHabitOrSub[]>(() =>
    loadStored(STORAGE_KEYS_NEW.subscriptions, DEFAULT_SUBSCRIPTIONS)
  );
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [cadence, setCadence] = useState<'daily' | 'weekly' | 'monthly' | 'yearly'>('monthly');

  useEffect(() => {
    const syncSubs = () => {
      setItems(loadStored(STORAGE_KEYS_NEW.subscriptions, DEFAULT_SUBSCRIPTIONS));
    };
    window.addEventListener(BACKUP_RESTORED_EVENT, syncSubs);
    window.addEventListener('storage', syncSubs);
    return () => {
      window.removeEventListener(BACKUP_RESTORED_EVENT, syncSubs);
      window.removeEventListener('storage', syncSubs);
    };
  }, []);

  const persist = (next: RecurringHabitOrSub[]) => {
    setItems(next);
    saveStored(STORAGE_KEYS_NEW.subscriptions, next);
  };

  const toAnnual = (it: RecurringHabitOrSub) => {
    if (!it.active) return 0;
    if (it.cadence === 'daily') return it.amount * 365;
    if (it.cadence === 'weekly') return it.amount * 52;
    if (it.cadence === 'monthly') return it.amount * 12;
    return it.amount;
  };

  const totalAnnual = items.reduce((s, it) => s + toAnnual(it), 0);
  const salaryMonthsEquivalent = currentBudget.salary > 0 ? totalAnnual / currentBudget.salary : 0;

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseFloat(amount.replace(',', '.'));
    if (!name.trim() || !Number.isFinite(val) || val <= 0) return;
    persist([
      ...items,
      {
        id: `sub-${Date.now()}`,
        name: name.trim(),
        amount: val,
        cadence,
        kind: cadence === 'daily' ? 'habit' : 'subscription',
        active: true,
      },
    ]);
    setName('');
    setAmount('');
  };

  return (
    <div className="space-y-4">
      <div className="p-4 rounded-2xl bg-gradient-to-r from-rose-900 to-slate-900 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
            <Repeat className="w-5 h-5 text-amber-300" />
          </div>
          <div>
            <h3 className="text-sm font-black">{lang === 'ar' ? 'كاشف الاشتراكات والتكلفة السنوية الخفية' : 'Analyseur Coût Annuel & Abonnements'}</h3>
            <p className="text-xs text-rose-100">
              {lang === 'ar' ? 'حوّل المصاريف الصغيرة والاشتراكات إلى تكلفتها السنوية الحقيقية' : 'Visualisez l’impact annuel de vos petits achats quotidiens et abonnements'}
            </p>
          </div>
        </div>
        <div className="text-end font-mono tabular-nums shrink-0">
          <span className="text-lg font-black text-amber-300 block">{formatMAD(totalAnnual, lang)} / {lang === 'ar' ? 'سنة' : 'an'}</span>
          <span className="text-[11px] text-rose-200">
            ≈ {salaryMonthsEquivalent.toFixed(1)} {lang === 'ar' ? 'أجرة شهرية!' : 'mois de salaire !'}
          </span>
        </div>
      </div>

      <form onSubmit={handleAdd} className="p-3.5 rounded-2xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700 grid grid-cols-1 sm:grid-cols-12 gap-2.5">
        <input
          type="text"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={lang === 'ar' ? 'اشتراك أو عادة يومية (قهوة، تطبيق، نادي...)' : 'Abonnement ou habitude...'}
          className="sm:col-span-5 h-10 px-3 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs"
        />
        <input
          type="number"
          required
          min="1"
          step="any"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder={lang === 'ar' ? 'المبلغ (د.م)' : 'Montant'}
          className="sm:col-span-3 h-10 px-3 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs font-mono"
        />
        <select
          value={cadence}
          onChange={(e) => setCadence(e.target.value as any)}
          className="sm:col-span-2 h-10 px-2 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs font-bold"
        >
          <option value="daily">{lang === 'ar' ? 'يومياً' : 'Par jour'}</option>
          <option value="weekly">{lang === 'ar' ? 'أسبوعياً' : 'Par sem.'}</option>
          <option value="monthly">{lang === 'ar' ? 'شهرياً' : 'Par mois'}</option>
          <option value="yearly">{lang === 'ar' ? 'سنوياً' : 'Par an'}</option>
        </select>
        <button type="submit" className="sm:col-span-2 h-10 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold">
          {lang === 'ar' ? '+ أضف' : '+ Ajouter'}
        </button>
      </form>

      <div className="space-y-2">
        {items.map((it) => {
          const annual =
            it.cadence === 'daily'
              ? it.amount * 365
              : it.cadence === 'weekly'
              ? it.amount * 52
              : it.cadence === 'monthly'
              ? it.amount * 12
              : it.amount;
          return (
            <div key={it.id} className={`p-3 rounded-xl border flex items-center justify-between gap-2 text-xs ${it.active ? 'bg-white dark:bg-neutral-900 border-neutral-200 dark:border-neutral-800' : 'bg-neutral-100/60 dark:bg-neutral-900/40 border-neutral-200/40 opacity-60'}`}>
              <label className="flex items-center gap-2.5 cursor-pointer flex-1 min-w-0">
                <input
                  type="checkbox"
                  checked={it.active}
                  onChange={() => persist(items.map((x) => (x.id === it.id ? { ...x, active: !x.active } : x)))}
                  className="w-4 h-4 accent-emerald-600 rounded"
                />
                <span className="font-bold truncate">{it.name}</span>
                <span className="text-neutral-400 font-mono">
                  · {formatMAD(it.amount, lang)}/{it.cadence === 'daily' ? (lang === 'ar' ? 'يوم' : 'j') : it.cadence === 'weekly' ? (lang === 'ar' ? 'أسبوع' : 'sem') : it.cadence === 'monthly' ? (lang === 'ar' ? 'شهر' : 'm') : (lang === 'ar' ? 'سنة' : 'an')}
                </span>
              </label>
              <div className="flex items-center gap-2 shrink-0">
                <span className="font-mono font-black text-rose-600 dark:text-rose-400 flex items-center gap-1">
                  <TrendingUp className="w-3.5 h-3.5" />
                  {formatMAD(annual, lang)}/{lang === 'ar' ? 'سنة' : 'an'}
                </span>
                <button type="button" onClick={() => persist(items.filter((x) => x.id !== it.id))} className="p-1 text-neutral-400 hover:text-rose-600">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
