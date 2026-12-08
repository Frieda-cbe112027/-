import React, { useMemo, useState } from 'react';
import { Download, PlusCircle, Receipt, Trash2 } from 'lucide-react';
import { CurrencyCode, ExpenseCategory, ExpenseRecord, TripPlan } from '../types/travel';
import { formatMoney, getExchangeRate, SUPPORTED_CURRENCIES } from '../utils/currency';
import { exportExpensesCsv } from '../utils/exportPlan';

interface ExpenseTrackerProps {
  trips: TripPlan[];
  activeTrip: TripPlan;
  onSelectTrip: (tripId: string) => void;
  expenses: ExpenseRecord[];
  onAddExpense: (expense: ExpenseRecord) => Promise<void>;
  onDeleteExpense: (expenseId: string) => Promise<void>;
}

const EXPENSE_CATEGORIES: { id: ExpenseCategory; label: string }[] = [
  { id: 'food', label: '美食餐飲' },
  { id: 'transport', label: '交通移動' },
  { id: 'tickets', label: '門票體驗' },
  { id: 'shopping', label: '購物消費' },
  { id: 'accommodation', label: '住宿費用' },
  { id: 'other', label: '其他雜支' },
];

const PAYMENT_METHODS: { id: 'cash' | 'card' | 'mobile'; label: string }[] = [
  { id: 'cash', label: '現金' },
  { id: 'card', label: '信用卡' },
  { id: 'mobile', label: '行動支付' },
];

export function ExpenseTracker({
  trips,
  activeTrip,
  onSelectTrip,
  expenses,
  onAddExpense,
  onDeleteExpense,
}: ExpenseTrackerProps) {
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>(
    activeTrip.destination.includes('日本') || activeTrip.destination.includes('京都') || activeTrip.destination.includes('東京')
      ? 'JPY'
      : activeTrip.currency
  );
  const [customRate, setCustomRate] = useState<string>(() =>
    String(
      getExchangeRate(
        activeTrip.destination.includes('日本') || activeTrip.destination.includes('京都') || activeTrip.destination.includes('東京')
          ? 'JPY'
          : activeTrip.currency,
        activeTrip.currency
      )
    )
  );
  const [category, setCategory] = useState<ExpenseCategory>('food');
  const [dayNumber, setDayNumber] = useState<number>(1);
  const [date, setDate] = useState<string>(activeTrip.startDate || new Date().toISOString().slice(0, 10));
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'card' | 'mobile'>('cash');
  const [note, setNote] = useState('');
  const [filterDay, setFilterDay] = useState<number | 'all'>('all');
  const [filterCategory, setFilterCategory] = useState<ExpenseCategory | 'all'>('all');
  const [submitting, setSubmitting] = useState(false);

  const handleCurrencyChange = (nextCurrency: CurrencyCode) => {
    setCurrency(nextCurrency);
    setCustomRate(String(getExchangeRate(nextCurrency, activeTrip.currency)));
  };

  const numericAmount = Math.max(Number(amount) || 0, 0);
  const numericRate = Math.max(Number(customRate) || 0, 0.000001);
  const previewConverted = Number((numericAmount * numericRate).toFixed(2));

  const tripExpenses = useMemo(
    () => expenses.filter((e) => e.tripId === activeTrip.id),
    [expenses, activeTrip.id]
  );

  const totalActualBase = useMemo(
    () => tripExpenses.reduce((sum, e) => sum + e.convertedAmount, 0),
    [tripExpenses]
  );

  const remainingBudget = activeTrip.totalBudget - totalActualBase;
  const usageRatio = activeTrip.totalBudget > 0 ? totalActualBase / activeTrip.totalBudget : 0;

  const originalCurrencyTotals = useMemo(() => {
    const map = new Map<CurrencyCode, number>();
    tripExpenses.forEach((e) => {
      map.set(e.currency, (map.get(e.currency) || 0) + e.amount);
    });
    return Array.from(map.entries());
  }, [tripExpenses]);

  const categoryTotals = useMemo(() => {
    const map: Record<ExpenseCategory, number> = {
      food: 0,
      transport: 0,
      tickets: 0,
      shopping: 0,
      accommodation: 0,
      other: 0,
    };
    tripExpenses.forEach((e) => {
      map[e.category] = (map[e.category] || 0) + e.convertedAmount;
    });
    return map;
  }, [tripExpenses]);

  const filteredExpenses = useMemo(() => {
    return tripExpenses.filter((e) => {
      const dayOk = filterDay === 'all' || e.dayNumber === filterDay;
      const catOk = filterCategory === 'all' || e.category === filterCategory;
      return dayOk && catOk;
    });
  }, [tripExpenses, filterDay, filterCategory]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || numericAmount <= 0 || submitting) return;
    setSubmitting(true);
    try {
      const record: ExpenseRecord = {
        id: `exp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        tripId: activeTrip.id,
        title: title.trim(),
        amount: numericAmount,
        currency,
        exchangeRateToTrip: numericRate,
        convertedAmount: previewConverted,
        category,
        dayNumber,
        date,
        paymentMethod,
        note: note.trim(),
        createdAt: new Date().toISOString(),
      };
      await onAddExpense(record);
      setTitle('');
      setAmount('');
      setNote('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Top Trip Switcher & Budget vs Actual Summary */}
      <section className="bg-[#FFFEFA] border border-[#E5DCCF] rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-[#C45A20]">
              專屬旅途記帳區域 · 支援 10 種幣別即時換算
            </p>
            <h1 className="font-editorial text-2xl sm:text-3xl font-semibold text-[#241B15]">
              旅途消費紀錄與預算帳本
            </h1>
            <p className="text-sm text-[#6B584C]">
              每趟旅程擁有獨立消費帳本，可自由選擇現地付款幣別並自動換算回旅程計價幣別（{activeTrip.currency}）。
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <select
              value={activeTrip.id}
              onChange={(e) => onSelectTrip(e.target.value)}
              aria-label="選擇要記帳的旅程"
              className="px-3.5 py-2.5 rounded-xl bg-[#FBF8F3] border border-[#DFD4C5] text-xs font-medium text-[#241B15] focus:outline-none focus:border-[#C45A20] cursor-pointer max-w-[260px]"
            >
              {trips.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.destination} — {t.title}
                </option>
              ))}
            </select>
            {tripExpenses.length > 0 && (
              <button
                type="button"
                onClick={() => exportExpensesCsv(activeTrip, tripExpenses)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-[#DFD4C5] bg-[#FBF8F3] text-xs font-medium text-[#241B15] hover:bg-[#F3EDE3] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-[#C45A20]" />
                <span>匯出 CSV</span>
              </button>
            )}
          </div>
        </div>

        {/* 4-Column Budget vs Actual KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-4 border-t border-[#EFE7DB]">
          <div>
            <p className="text-xs text-[#6B584C]">旅程總預算</p>
            <p className="text-xl font-semibold tabular-nums text-[#241B15] mt-1">
              {formatMoney(activeTrip.totalBudget, activeTrip.currency)}
            </p>
            <p className="text-xs text-[#8C7768] mt-0.5">基準幣別 {activeTrip.currency}</p>
          </div>
          <div>
            <p className="text-xs text-[#6B584C]">AI 預估總花費</p>
            <p className="text-xl font-semibold tabular-nums text-[#241B15] mt-1">
              {formatMoney(activeTrip.totalEstimatedCost.grandTotal, activeTrip.currency)}
            </p>
            <p className="text-xs text-[#8C7768] mt-0.5">{activeTrip.daysCount} 天規劃基準</p>
          </div>
          <div>
            <p className="text-xs text-[#6B584C]">實際已支出（換算）</p>
            <p className="text-xl font-semibold tabular-nums text-[#C45A20] mt-1">
              {formatMoney(totalActualBase, activeTrip.currency)}
            </p>
            <p className="text-xs text-[#8C7768] mt-0.5 tabular-nums">
              已記錄 {tripExpenses.length} 筆消費
            </p>
          </div>
          <div>
            <p className="text-xs text-[#6B584C]">預算剩餘額度</p>
            <p
              className={`text-xl font-semibold tabular-nums mt-1 ${
                remainingBudget >= 0 ? 'text-[#4A6B4E]' : 'text-[#B93829]'
              }`}
            >
              {formatMoney(remainingBudget, activeTrip.currency)}
            </p>
            <p
              className={`text-xs font-medium mt-0.5 ${
                remainingBudget < 0
                  ? 'text-[#B93829]'
                  : usageRatio > 0.85
                    ? 'text-[#C45A20]'
                    : 'text-[#4A6B4E]'
              }`}
            >
              {remainingBudget < 0
                ? '狀態：已超出設定預算'
                : usageRatio > 0.85
                  ? '狀態：接近預算上限'
                  : '狀態：預算控制充裕'}
            </p>
          </div>
        </div>

        {/* Native Currency Breakdown */}
        {originalCurrencyTotals.length > 0 && (
          <div className="pt-3 border-t border-[#EFE7DB] flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
            <span className="font-semibold text-[#241B15]">各原幣別實付小計：</span>
            {originalCurrencyTotals.map(([curr, total]) => (
              <span key={curr} className="font-mono tabular-nums text-[#59483D]">
                {curr} {formatMoney(total, curr)}
              </span>
            ))}
          </div>
        )}
      </section>

      {/* Main Split: Add Expense Form + Category Progress */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Add Multi-Currency Expense Form */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-7 bg-[#FFFEFA] border border-[#E5DCCF] rounded-2xl p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-editorial text-lg font-semibold text-[#241B15] flex items-center gap-2">
              <PlusCircle className="w-4 h-4 text-[#C45A20]" />
              <span>新增一筆旅途消費</span>
            </h2>
            <span className="text-xs text-[#6B584C]">自動存入手機／雲端旅程帳本</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#241B15] mb-1.5">
                消費項目名稱
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="例：錦市場現烤章魚串、京阪電車車票、宇治抹茶伴手禮"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#FBF8F3] border border-[#DFD4C5] text-sm text-[#241B15] focus:outline-none focus:border-[#C45A20]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#241B15] mb-1.5">
                付款金額與幣別選擇
              </label>
              <div className="flex gap-2">
                <input
                  type="number"
                  step="any"
                  min="0.01"
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#FBF8F3] border border-[#DFD4C5] text-sm tabular-nums text-[#241B15] focus:outline-none focus:border-[#C45A20]"
                />
                <select
                  value={currency}
                  onChange={(e) => handleCurrencyChange(e.target.value as CurrencyCode)}
                  aria-label="消費幣別"
                  className="px-3 py-2.5 rounded-xl bg-[#FBF8F3] border border-[#DFD4C5] text-sm font-medium text-[#241B15] focus:outline-none focus:border-[#C45A20] cursor-pointer shrink-0"
                >
                  {SUPPORTED_CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} ({c.symbol})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#241B15] mb-1.5">
                匯率（1 {currency} = ? {activeTrip.currency}）
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  step="any"
                  min="0.00001"
                  required
                  value={customRate}
                  onChange={(e) => setCustomRate(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#FBF8F3] border border-[#DFD4C5] text-sm font-mono tabular-nums text-[#241B15] focus:outline-none focus:border-[#C45A20]"
                />
                <div className="px-3 py-2.5 rounded-xl bg-[#F3EDE3] text-xs font-mono tabular-nums text-[#241B15] whitespace-nowrap shrink-0">
                  ≈ {formatMoney(previewConverted, activeTrip.currency)}
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#241B15] mb-1.5">
                消費分類
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#FBF8F3] border border-[#DFD4C5] text-sm text-[#241B15] focus:outline-none focus:border-[#C45A20] cursor-pointer"
              >
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-semibold text-[#241B15] mb-1.5">
                  行程天數
                </label>
                <select
                  value={dayNumber}
                  onChange={(e) => setDayNumber(Number(e.target.value))}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#FBF8F3] border border-[#DFD4C5] text-sm tabular-nums text-[#241B15] focus:outline-none focus:border-[#C45A20] cursor-pointer"
                >
                  {Array.from({ length: activeTrip.daysCount }, (_, i) => i + 1).map((d) => (
                    <option key={d} value={d}>
                      Day {d}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#241B15] mb-1.5">
                  付款方式
                </label>
                <select
                  value={paymentMethod}
                  onChange={(e) =>
                    setPaymentMethod(e.target.value as 'cash' | 'card' | 'mobile')
                  }
                  className="w-full px-3 py-2.5 rounded-xl bg-[#FBF8F3] border border-[#DFD4C5] text-sm text-[#241B15] focus:outline-none focus:border-[#C45A20] cursor-pointer"
                >
                  {PAYMENT_METHODS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#241B15] mb-1.5">
                消費日期
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#FBF8F3] border border-[#DFD4C5] text-sm tabular-nums text-[#241B15] focus:outline-none focus:border-[#C45A20]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#241B15] mb-1.5">
                備註（選填）
              </label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="分帳對象、退稅備註..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#FBF8F3] border border-[#DFD4C5] text-sm text-[#241B15] focus:outline-none focus:border-[#C45A20]"
              />
            </div>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#C45A20] text-white text-sm font-medium hover:bg-[#A84916] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <PlusCircle className="w-4 h-4" />
              <span>{submitting ? '儲存中...' : '記下一筆消費'}</span>
            </button>
          </div>
        </form>

        {/* Right: Category Spend Comparison */}
        <div className="lg:col-span-5 bg-[#FFFEFA] border border-[#E5DCCF] rounded-2xl p-6 space-y-4">
          <h2 className="font-editorial text-lg font-semibold text-[#241B15]">
            各類別花費佔比
          </h2>
          <div className="space-y-3.5">
            {EXPENSE_CATEGORIES.map((cat) => {
              const val = categoryTotals[cat.id] || 0;
              const pct = totalActualBase > 0 ? Math.round((val / totalActualBase) * 100) : 0;
              return (
                <div key={cat.id} className="space-y-1">
                  <div className="flex items-center justify-between text-xs tabular-nums">
                    <span className="font-medium text-[#241B15]">{cat.label}</span>
                    <span className="text-[#6B584C]">
                      {formatMoney(val, activeTrip.currency)} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-[#F3EDE3] overflow-hidden">
                    <div
                      className="h-full bg-[#C45A20] rounded-full"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Expense Ledger Table */}
      <section className="bg-[#FFFEFA] border border-[#E5DCCF] rounded-2xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="font-editorial text-lg font-semibold text-[#241B15] flex items-center gap-2">
            <Receipt className="w-4 h-4 text-[#C45A20]" />
            <span>消費明細列表</span>
          </h2>

          <div className="flex flex-wrap gap-2">
            <select
              value={filterDay}
              onChange={(e) =>
                setFilterDay(e.target.value === 'all' ? 'all' : Number(e.target.value))
              }
              aria-label="依天數篩選"
              className="px-3 py-1.5 rounded-xl bg-[#FBF8F3] border border-[#DFD4C5] text-xs font-medium text-[#241B15] cursor-pointer"
            >
              <option value="all">全部天數</option>
              {Array.from({ length: activeTrip.daysCount }, (_, i) => i + 1).map((d) => (
                <option key={d} value={d}>
                  Day {d}
                </option>
              ))}
            </select>

            <select
              value={filterCategory}
              onChange={(e) =>
                setFilterCategory(e.target.value as ExpenseCategory | 'all')
              }
              aria-label="依分類篩選"
              className="px-3 py-1.5 rounded-xl bg-[#FBF8F3] border border-[#DFD4C5] text-xs font-medium text-[#241B15] cursor-pointer"
            >
              <option value="all">全部分類</option>
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {filteredExpenses.length === 0 ? (
          <div className="py-12 text-center space-y-2 border-t border-[#EFE7DB]">
            <p className="text-sm font-medium text-[#241B15]">目前尚未有符合條件的消費紀錄</p>
            <p className="text-xs text-[#6B584C]">
              請透過上方表單新增旅途中的餐飲、交通、門票或購物花費，並可自由切換付款幣別。
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E5DCCF] text-xs text-[#6B584C]">
                  <th className="py-3 pr-4 font-medium">天數 / 日期</th>
                  <th className="py-3 pr-4 font-medium">消費項目</th>
                  <th className="py-3 pr-4 font-medium">分類 / 方式</th>
                  <th className="py-3 pr-4 font-medium text-right">原幣別金額</th>
                  <th className="py-3 pr-4 font-medium text-right">
                    換算金額 ({activeTrip.currency})
                  </th>
                  <th className="py-3 text-right font-medium">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFE7DB] text-sm">
                {filteredExpenses.map((exp) => {
                  const catLabel =
                    EXPENSE_CATEGORIES.find((c) => c.id === exp.category)?.label || '其他';
                  const payLabel =
                    PAYMENT_METHODS.find((m) => m.id === exp.paymentMethod)?.label || '現金';

                  return (
                    <tr key={exp.id} className="hover:bg-[#FBF8F3] transition-colors">
                      <td className="py-3.5 pr-4 text-xs tabular-nums text-[#6B584C] whitespace-nowrap">
                        <span className="font-medium text-[#241B15]">Day {exp.dayNumber}</span>
                        <span className="block text-[#8C7768]">{exp.date}</span>
                      </td>
                      <td className="py-3.5 pr-4">
                        <p className="font-medium text-[#241B15]">{exp.title}</p>
                        {exp.note && (
                          <p className="text-xs text-[#8C7768] mt-0.5">{exp.note}</p>
                        )}
                      </td>
                      <td className="py-3.5 pr-4 text-xs text-[#6B584C] whitespace-nowrap">
                        {catLabel} · {payLabel}
                      </td>
                      <td className="py-3.5 pr-4 text-right font-mono tabular-nums text-xs text-[#59483D] whitespace-nowrap">
                        {exp.currency} {formatMoney(exp.amount, exp.currency)}
                      </td>
                      <td className="py-3.5 pr-4 text-right font-mono tabular-nums font-semibold text-[#241B15] whitespace-nowrap">
                        {formatMoney(exp.convertedAmount, activeTrip.currency)}
                      </td>
                      <td className="py-3.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onDeleteExpense(exp.id)}
                          title="刪除紀錄"
                          className="p-1.5 rounded-lg text-[#8C7768] hover:text-[#B93829] hover:bg-[#FDF2F0] transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
