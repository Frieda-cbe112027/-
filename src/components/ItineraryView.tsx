import { useState } from 'react';
import {
  ArrowRight,
  Building2,
  Check,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileJson,
  FileText,
  MapPin,
  Printer,
  Star,
  Train,
  Wallet,
} from 'lucide-react';
import { ExpenseRecord, SpotCategory, TripPlan } from '../types/travel';
import { formatMoney } from '../utils/currency';
import { buildTripMarkdown, triggerDownload } from '../utils/exportPlan';

interface ItineraryViewProps {
  plan: TripPlan;
  expenses: ExpenseRecord[];
  onGoToDirectory: () => void;
  onGoToExpenses: () => void;
}

const CATEGORY_LABEL: Record<SpotCategory, string> = {
  attraction: '必訪景點',
  restaurant: '精選餐廳',
  snack: '在地小吃',
  shopping: '逛街選物',
  transport: '交通接駁',
  hotel: '住宿',
};

export function ItineraryView({
  plan,
  expenses,
  onGoToDirectory,
  onGoToExpenses,
}: ItineraryViewProps) {
  const [selectedDay, setSelectedDay] = useState<number | 'all'>('all');
  const [copiedSummary, setCopiedSummary] = useState(false);

  const actualSpent = expenses.reduce((sum, item) => sum + item.convertedAmount, 0);
  const estimatedTotal = plan.totalEstimatedCost.grandTotal;
  const diffFromBudget = plan.totalBudget - estimatedTotal;

  const visibleDays =
    selectedDay === 'all'
      ? plan.days
      : plan.days.filter((d) => d.dayNumber === selectedDay);

  const handleCopySummary = async () => {
    const md = buildTripMarkdown(plan, expenses);
    try {
      await navigator.clipboard.writeText(md);
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 2200);
    } catch {
      // Fallback copy unavailable
    }
  };

  const handleDownloadMarkdown = () => {
    const md = buildTripMarkdown(plan, expenses);
    triggerDownload(`${plan.destination}_旅遊計畫.md`, md, 'text/markdown;charset=utf-8');
  };

  const handleDownloadJson = () => {
    triggerDownload(
      `${plan.destination}_旅遊計畫.json`,
      JSON.stringify({ plan, expenses }, null, 2),
      'application/json;charset=utf-8'
    );
  };

  const costItems = [
    { label: '住宿', value: plan.totalEstimatedCost.accommodation, color: 'bg-[#241B15]' },
    { label: '美食餐飲', value: plan.totalEstimatedCost.food, color: 'bg-[#C45A20]' },
    { label: '交通移動', value: plan.totalEstimatedCost.transport, color: 'bg-[#D98A4E]' },
    { label: '購物伴手禮', value: plan.totalEstimatedCost.shopping, color: 'bg-[#8C7768]' },
    { label: '景點門票', value: plan.totalEstimatedCost.attractions, color: 'bg-[#4A6B4E]' },
  ];

  return (
    <div className="space-y-8">
      {/* Header & Export Toolbar */}
      <section className="bg-[#FFFEFA] border border-[#E5DCCF] rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-6">
          <div className="space-y-2 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#6B584C]">
              <span className="font-medium text-[#C45A20]">{plan.destination}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{plan.startDate} 出發</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{plan.daysCount} 天行程</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{plan.travelers} 位旅人</span>
              {plan.preferences.length > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{plan.preferences.join(' / ')}</span>
                </>
              )}
            </div>
            <h1 className="font-editorial text-2xl sm:text-3xl font-semibold text-[#241B15] text-balance">
              {plan.title}
            </h1>
            <p className="text-sm text-[#6B584C] leading-relaxed">{plan.summary}</p>
            {plan.bestSeasonTip && (
              <p className="text-xs text-[#59483D] bg-[#F3EDE3] rounded-xl px-4 py-2.5 leading-relaxed">
                行前氣候與實用提醒：{plan.bestSeasonTip}
              </p>
            )}
          </div>

          {/* Export Actions */}
          <div className="no-print flex flex-wrap lg:flex-col gap-2 shrink-0">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleDownloadMarkdown}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#C45A20] text-white text-xs font-medium hover:bg-[#A84916] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>匯出 Markdown</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#241B15] text-white text-xs font-medium hover:bg-[#3A2D24] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>列印 / 存為 PDF</span>
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleCopySummary}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#DFD4C5] bg-[#FBF8F3] text-xs font-medium text-[#241B15] hover:bg-[#F3EDE3] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copiedSummary ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#4A6B4E]" />
                    <span>已複製文字計畫</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-[#6B584C]" />
                    <span>複製分享文字</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleDownloadJson}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#DFD4C5] bg-[#FBF8F3] text-xs font-medium text-[#241B15] hover:bg-[#F3EDE3] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileJson className="w-3.5 h-3.5 text-[#6B584C]" />
                <span>下載 JSON</span>
              </button>
            </div>
          </div>
        </div>

        {/* 3-Column Full-Width KPI Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-[#EFE7DB]">
          <div>
            <p className="text-xs text-[#6B584C]">設定旅遊總預算</p>
            <p className="text-xl font-semibold tabular-nums text-[#241B15] mt-1">
              {formatMoney(plan.totalBudget, plan.currency)}
            </p>
            <p className="text-xs text-[#8C7768] mt-0.5">計價幣別：{plan.currency}</p>
          </div>
          <div>
            <p className="text-xs text-[#6B584C]">AI 預估全程總花費</p>
            <p className="text-xl font-semibold tabular-nums text-[#C45A20] mt-1">
              {formatMoney(estimatedTotal, plan.currency)}
            </p>
            <p className={`text-xs mt-0.5 tabular-nums ${diffFromBudget >= 0 ? 'text-[#4A6B4E]' : 'text-[#B93829]'}`}>
              {diffFromBudget >= 0
                ? `符合預算（尚餘 ${formatMoney(diffFromBudget, plan.currency)}）`
                : `略高於預算 ${formatMoney(Math.abs(diffFromBudget), plan.currency)}`}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#6B584C]">帳本實際累計花費</p>
            <p className="text-xl font-semibold tabular-nums text-[#241B15] mt-1">
              {formatMoney(actualSpent, plan.currency)}
            </p>
            <button
              type="button"
              onClick={onGoToExpenses}
              className="no-print text-xs font-medium text-[#C45A20] hover:underline mt-0.5 cursor-pointer"
            >
              前往新增或管理消費 ({expenses.length} 筆) →
            </button>
          </div>
        </div>

        {/* Cost Allocation Bar */}
        <div className="space-y-2.5 pt-2">
          <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-[#F3EDE3]">
            {costItems.map((item) => {
              const pct = estimatedTotal > 0 ? (item.value / estimatedTotal) * 100 : 0;
              return (
                <div
                  key={item.label}
                  style={{ width: `${Math.max(pct, 0)}%` }}
                  className={item.color}
                  title={`${item.label}: ${formatMoney(item.value, plan.currency)}`}
                />
              );
            })}
          </div>
          <div className="flex flex-wrap gap-x-6 gap-y-1.5 text-xs text-[#59483D]">
            {costItems.map((item) => (
              <div key={item.label} className="flex items-center gap-2 tabular-nums">
                <span className={`w-2.5 h-2.5 rounded-sm ${item.color}`} />
                <span>{item.label}</span>
                <span className="font-semibold text-[#241B15]">
                  {formatMoney(item.value, plan.currency)}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Transport & Accommodations Overview */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-[#FFFEFA] border border-[#E5DCCF] rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-editorial text-lg font-semibold text-[#241B15] flex items-center gap-2">
              <Train className="w-4 h-4 text-[#C45A20]" />
              <span>交通與接駁策略</span>
            </h2>
            <span className="text-xs font-mono tabular-nums text-[#6B584C]">
              預估 {formatMoney(plan.transportGuide.estimatedTotalTransportCost, plan.currency)}
            </span>
          </div>
          <div className="space-y-3 text-xs leading-relaxed">
            <div>
              <p className="font-semibold text-[#241B15] mb-0.5">推薦票券</p>
              <p className="text-[#6B584C]">{plan.transportGuide.recommendedPass}</p>
            </div>
            <div>
              <p className="font-semibold text-[#241B15] mb-0.5">機場／聯外接駁</p>
              <p className="text-[#6B584C]">{plan.transportGuide.airportTransfer}</p>
            </div>
            <div>
              <p className="font-semibold text-[#241B15] mb-0.5">在地移動提醒</p>
              <p className="text-[#6B584C]">{plan.transportGuide.localTips}</p>
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 bg-[#FFFEFA] border border-[#E5DCCF] rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <h2 className="font-editorial text-lg font-semibold text-[#241B15] flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[#C45A20]" />
              <span>精選住宿推薦</span>
            </h2>
            <button
              type="button"
              onClick={onGoToDirectory}
              className="no-print text-xs font-medium text-[#C45A20] hover:underline cursor-pointer whitespace-nowrap shrink-0"
            >
              查看所有景點餐廳名錄 →
            </button>
          </div>
          <div className="divide-y divide-[#EFE7DB]">
            {plan.accommodations.map((acc) => (
              <div key={acc.name} className="py-3.5 first:pt-0 last:pb-0 space-y-1.5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-[#241B15]">{acc.name}</h3>
                    <p className="text-xs text-[#6B584C]">
                      {acc.area} · ★ {acc.rating.toFixed(1)} · {acc.popularityLabel}
                    </p>
                  </div>
                  <div className="text-right tabular-nums">
                    <p className="text-sm font-semibold text-[#C45A20]">
                      {formatMoney(acc.pricePerNight, plan.currency)} / 晚
                    </p>
                    <p className="text-xs text-[#6B584C]">
                      全程約 {formatMoney(acc.totalNightsCost, plan.currency)}
                    </p>
                  </div>
                </div>
                <p className="text-xs text-[#59483D]">{acc.reason}</p>
                <p className="text-xs text-[#8C7768]">
                  地址：{acc.address} · {acc.checkInOutHours}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Day Filter Tabs */}
      <section className="space-y-6">
        <div className="no-print flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-1.5 p-1 bg-[#F3EDE3] rounded-xl">
            <button
              type="button"
              onClick={() => setSelectedDay('all')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedDay === 'all'
                  ? 'bg-[#FFFEFA] text-[#241B15] shadow-xs'
                  : 'text-[#6B584C] hover:text-[#241B15]'
              }`}
            >
              全部天數
            </button>
            {plan.days.map((d) => (
              <button
                key={d.dayNumber}
                type="button"
                onClick={() => setSelectedDay(d.dayNumber)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                  selectedDay === d.dayNumber
                    ? 'bg-[#FFFEFA] text-[#241B15] shadow-xs'
                    : 'text-[#6B584C] hover:text-[#241B15]'
                }`}
              >
                Day {d.dayNumber}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onGoToDirectory}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#DFD4C5] bg-[#FFFEFA] text-xs font-medium text-[#241B15] hover:bg-[#F3EDE3] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5 text-[#C45A20]" />
            <span>開啟店家地址與營業時間整理</span>
          </button>
        </div>

        {/* Daily Route Schedules */}
        <div className="space-y-8">
          {visibleDays.map((day) => (
            <article
              key={day.dayNumber}
              className="print-break-inside-avoid bg-[#FFFEFA] border border-[#E5DCCF] rounded-2xl p-6 sm:p-8 space-y-6"
            >
              <header className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-[#EFE7DB]">
                <div className="space-y-1.5">
                  <p className="text-xs font-mono tabular-nums text-[#C45A20]">
                    DAY {String(day.dayNumber).padStart(2, '0')} · {day.date}
                  </p>
                  <h2 className="font-editorial text-xl sm:text-2xl font-semibold text-[#241B15]">
                    {day.theme}
                  </h2>
                  <p className="text-xs text-[#6B584C] flex items-center gap-1.5 flex-wrap">
                    <span className="font-medium text-[#241B15]">當日動線：</span>
                    <span>{day.routeSummary}</span>
                  </p>
                </div>

                <div className="bg-[#FBF8F3] border border-[#EAE2D6] rounded-xl px-4 py-2.5 text-xs tabular-nums shrink-0">
                  <div className="flex items-center justify-between gap-6">
                    <span className="text-[#6B584C]">當日預估總花費</span>
                    <span className="text-sm font-semibold text-[#C45A20]">
                      {formatMoney(day.dailyEstimatedCost.total, plan.currency)}
                    </span>
                  </div>
                  <div className="mt-1 text-[#8C7768] flex flex-wrap gap-x-3">
                    <span>交通 {formatMoney(day.dailyEstimatedCost.transport, plan.currency)}</span>
                    <span>餐飲 {formatMoney(day.dailyEstimatedCost.food, plan.currency)}</span>
                    <span>門票 {formatMoney(day.dailyEstimatedCost.attractions, plan.currency)}</span>
                    {day.dailyEstimatedCost.accommodation > 0 && (
                      <span>住宿 {formatMoney(day.dailyEstimatedCost.accommodation, plan.currency)}</span>
                    )}
                  </div>
                </div>
              </header>

              <div className="divide-y divide-[#EFE7DB]">
                {day.stops.map((stop, idx) => (
                  <div key={stop.id || `${day.dayNumber}_${idx}`} className="py-5 first:pt-0 last:pb-0 space-y-3">
                    {/* Transit row */}
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#6B584C]">
                      <span className="font-mono tabular-nums font-medium text-[#241B15]">
                        {stop.timeSlot}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{CATEGORY_LABEL[stop.category] || '景點'}</span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 text-[#8C7768]">
                        <ArrowRight className="w-3 h-3 text-[#C45A20]" />
                        {stop.transitFromPrev}（{stop.transitDuration}
                        {stop.transitCost > 0 ? ` · ${formatMoney(stop.transitCost, plan.currency)}` : ''}）
                      </span>
                    </div>

                    <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                      <div className="space-y-2 max-w-3xl">
                        <div className="flex flex-wrap items-baseline gap-2.5">
                          <h3 className="text-base sm:text-lg font-semibold text-[#241B15]">
                            {idx + 1}. {stop.name}
                          </h3>
                          <span className="text-xs text-[#C45A20] font-medium tabular-nums inline-flex items-center gap-1">
                            <Star className="w-3.5 h-3.5 fill-[#C45A20] text-[#C45A20]" />
                            {stop.rating.toFixed(1)}
                          </span>
                          <span className="text-xs text-[#6B584C]">
                            {stop.reviewCountLabel} · {stop.popularityLabel}
                          </span>
                        </div>

                        <p className="text-sm text-[#59483D] leading-relaxed">
                          {stop.description}
                        </p>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-xs text-[#6B584C]">
                          <div className="flex items-start gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-[#C45A20] mt-0.5 shrink-0" />
                            <span>
                              <strong className="text-[#241B15] font-medium">地址：</strong>
                              {stop.address}
                            </span>
                          </div>
                          <div className="flex items-start gap-1.5">
                            <Clock className="w-3.5 h-3.5 text-[#C45A20] mt-0.5 shrink-0" />
                            <span>
                              <strong className="text-[#241B15] font-medium">營業時間：</strong>
                              {stop.openingHours}
                            </span>
                          </div>
                        </div>

                        {stop.highlightTip && (
                          <p className="text-xs text-[#6B584C] pt-1">
                            <strong className="text-[#241B15] font-medium">在地亮點：</strong>
                            {stop.highlightTip}
                          </p>
                        )}
                      </div>

                      <div className="flex md:flex-col items-center md:items-end justify-between gap-2 shrink-0">
                        <div className="text-right tabular-nums">
                          <span className="text-xs text-[#8C7768] block">預估現場消費</span>
                          <span className="text-base font-semibold text-[#241B15] inline-flex items-center gap-1">
                            <Wallet className="w-3.5 h-3.5 text-[#C45A20]" />
                            {formatMoney(stop.estimatedCost, plan.currency)}
                          </span>
                        </div>
                        <a
                          href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${stop.name} ${stop.address}`)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="no-print inline-flex items-center gap-1 text-xs font-medium text-[#C45A20] hover:underline whitespace-nowrap"
                        >
                          <span>地圖導航</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
