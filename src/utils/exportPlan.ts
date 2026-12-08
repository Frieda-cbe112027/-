import { ExpenseRecord, TripPlan } from '../types/travel';
import { formatMoney } from './currency';

export function buildTripMarkdown(plan: TripPlan, expenses: ExpenseRecord[] = []): string {
  const lines: string[] = [];
  lines.push(`# ${plan.title}`);
  lines.push('');
  lines.push(
    `- 目的地：${plan.destination}  |  出發日期：${plan.startDate}  |  天數：${plan.daysCount} 天  |  同行：${plan.travelers} 人`
  );
  lines.push(
    `- 設定預算：${formatMoney(plan.totalBudget, plan.currency)}  |  AI 預估總花費：${formatMoney(plan.totalEstimatedCost.grandTotal, plan.currency)}`
  );
  if (plan.preferences.length > 0) {
    lines.push(`- 旅遊偏好：${plan.preferences.join('、')}`);
  }
  lines.push('');
  lines.push(`> ${plan.summary}`);
  lines.push('');
  lines.push('## 預估花費總覽');
  lines.push(`- 交通：${formatMoney(plan.totalEstimatedCost.transport, plan.currency)}`);
  lines.push(`- 餐飲美食：${formatMoney(plan.totalEstimatedCost.food, plan.currency)}`);
  lines.push(`- 景點門票：${formatMoney(plan.totalEstimatedCost.attractions, plan.currency)}`);
  lines.push(`- 購物伴手禮：${formatMoney(plan.totalEstimatedCost.shopping, plan.currency)}`);
  lines.push(`- 住宿：${formatMoney(plan.totalEstimatedCost.accommodation, plan.currency)}`);
  lines.push('');
  lines.push('## 交通攻略');
  lines.push(`- 建議票券：${plan.transportGuide.recommendedPass}`);
  lines.push(`- 機場接駁：${plan.transportGuide.airportTransfer}`);
  lines.push(`- 在地移動提醒：${plan.transportGuide.localTips}`);
  lines.push('');
  lines.push('## 推薦住宿');
  plan.accommodations.forEach((acc) => {
    lines.push(
      `- **${acc.name}**（${acc.area} · ★ ${acc.rating.toFixed(1)} · ${formatMoney(acc.pricePerNight, plan.currency)}/晚）`
    );
    lines.push(`  - 地址：${acc.address}`);
    lines.push(`  - 時間：${acc.checkInOutHours}`);
    lines.push(`  - 推薦原因：${acc.reason}`);
  });
  lines.push('');
  lines.push('## 每日行程與店家資訊');
  plan.days.forEach((day) => {
    lines.push('');
    lines.push(`### Day ${day.dayNumber}（${day.date}）— ${day.theme}`);
    lines.push(`路線動線：${day.routeSummary}`);
    lines.push(`當日預估花費：${formatMoney(day.dailyEstimatedCost.total, plan.currency)}`);
    lines.push('');
    day.stops.forEach((stop, idx) => {
      lines.push(
        `${idx + 1}. **${stop.timeSlot}｜${stop.name}**（★ ${stop.rating.toFixed(1)} · ${stop.popularityLabel}）`
      );
      lines.push(`   - 簡介：${stop.description}`);
      lines.push(`   - 地址：${stop.address}`);
      lines.push(`   - 營業時間：${stop.openingHours}`);
      lines.push(
        `   - 交通：${stop.transitFromPrev}（${stop.transitDuration}，預估 ${formatMoney(stop.transitCost, plan.currency)}）`
      );
      lines.push(`   - 預估消費：${formatMoney(stop.estimatedCost, plan.currency)} · 貼士：${stop.highlightTip}`);
    });
  });

  if (expenses.length > 0) {
    const actualSum = expenses.reduce((acc, e) => acc + e.convertedAmount, 0);
    lines.push('');
    lines.push('## 旅途實際消費紀錄');
    lines.push(`累計支出：${formatMoney(actualSum, plan.currency)}`);
    lines.push('');
    expenses.forEach((e) => {
      lines.push(
        `- [Day ${e.dayNumber}] ${e.title}：${formatMoney(e.amount, e.currency)}（約 ${formatMoney(e.convertedAmount, plan.currency)}）`
      );
    });
  }

  return lines.join('\n');
}

export function triggerDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportExpensesCsv(plan: TripPlan, expenses: ExpenseRecord[]) {
  const header = ['Day', 'Date', 'Title', 'Category', 'OriginalAmount', 'Currency', 'Rate', 'BaseCurrency', 'ConvertedAmount', 'PaymentMethod', 'Note'];
  const rows = expenses.map((e) => [
    String(e.dayNumber),
    e.date,
    `"${e.title.replace(/"/g, '""')}"`,
    e.category,
    String(e.amount),
    e.currency,
    String(e.exchangeRateToTrip),
    plan.currency,
    String(e.convertedAmount),
    e.paymentMethod,
    `"${(e.note || '').replace(/"/g, '""')}"`,
  ]);
  const csv = '\uFEFF' + [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
  triggerDownload(`${plan.destination}_消費紀錄.csv`, csv, 'text/csv;charset=utf-8');
}
