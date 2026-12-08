import { useMemo, useState } from 'react';
import {
  Check,
  Clock,
  Copy,
  ExternalLink,
  Flame,
  Loader2,
  MapPin,
  Search,
  Sparkles,
  Star,
} from 'lucide-react';
import { SpotCategory, SpotVerificationResult, TripPlan } from '../types/travel';
import { formatMoney } from '../utils/currency';

interface SpotDirectoryProps {
  plan: TripPlan;
}

interface DirectoryEntry {
  key: string;
  name: string;
  category: SpotCategory;
  dayNumber: number;
  timeSlot: string;
  address: string;
  openingHours: string;
  rating: number;
  reviewCountLabel: string;
  popularityLabel: string;
  popularityScore: number;
  estimatedCost: number;
  highlightTip: string;
}

const CATEGORY_FILTERS: { id: 'all' | SpotCategory; label: string }[] = [
  { id: 'all', label: '全部店家與景點' },
  { id: 'attraction', label: '必訪景點' },
  { id: 'restaurant', label: '精選餐廳' },
  { id: 'snack', label: '在地小吃' },
  { id: 'shopping', label: '逛街選物' },
  { id: 'hotel', label: '推薦住宿' },
];

const CATEGORY_TEXT: Record<SpotCategory, string> = {
  attraction: '必訪景點',
  restaurant: '精選餐廳',
  snack: '在地小吃',
  shopping: '逛街選物',
  transport: '交通接駁',
  hotel: '推薦住宿',
};

export function SpotDirectory({ plan }: SpotDirectoryProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | SpotCategory>('all');
  const [sortBy, setSortBy] = useState<'popularity' | 'rating' | 'day' | 'cost'>('popularity');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [verifyingKey, setVerifyingKey] = useState<string | null>(null);
  const [verifiedMap, setVerifiedMap] = useState<Record<string, SpotVerificationResult>>({});
  const [verifyErrorMap, setVerifyErrorMap] = useState<Record<string, string>>({});

  const entries = useMemo<DirectoryEntry[]>(() => {
    const list: DirectoryEntry[] = [];
    plan.days.forEach((day) => {
      day.stops.forEach((stop, idx) => {
        list.push({
          key: `${day.dayNumber}_${stop.id || idx}`,
          name: stop.name,
          category: stop.category,
          dayNumber: day.dayNumber,
          timeSlot: stop.timeSlot,
          address: stop.address,
          openingHours: stop.openingHours,
          rating: stop.rating,
          reviewCountLabel: stop.reviewCountLabel,
          popularityLabel: stop.popularityLabel,
          popularityScore: stop.popularityScore ?? 85,
          estimatedCost: stop.estimatedCost,
          highlightTip: stop.highlightTip,
        });
      });
    });

    plan.accommodations.forEach((acc, idx) => {
      list.push({
        key: `hotel_${idx}`,
        name: acc.name,
        category: 'hotel',
        dayNumber: 1,
        timeSlot: acc.checkInOutHours,
        address: acc.address,
        openingHours: acc.checkInOutHours,
        rating: acc.rating,
        reviewCountLabel: acc.area,
        popularityLabel: acc.popularityLabel,
        popularityScore: 88,
        estimatedCost: acc.pricePerNight,
        highlightTip: acc.reason,
      });
    });

    return list;
  }, [plan]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const matched = entries.filter((item) => {
      const catOk = categoryFilter === 'all' || item.category === categoryFilter;
      if (!catOk) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.address.toLowerCase().includes(q) ||
        item.popularityLabel.toLowerCase().includes(q) ||
        item.highlightTip.toLowerCase().includes(q)
      );
    });

    return [...matched].sort((a, b) => {
      if (sortBy === 'popularity') return b.popularityScore - a.popularityScore;
      if (sortBy === 'rating') return b.rating - a.rating;
      if (sortBy === 'cost') return a.estimatedCost - b.estimatedCost;
      return a.dayNumber - b.dayNumber;
    });
  }, [entries, searchQuery, categoryFilter, sortBy]);

  const handleCopyAddress = async (key: string, address: string) => {
    try {
      await navigator.clipboard.writeText(address);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleVerifySpot = async (entry: DirectoryEntry) => {
    setVerifyingKey(entry.key);
    setVerifyErrorMap((prev) => {
      const next = { ...prev };
      delete next[entry.key];
      return next;
    });

    try {
      const res = await fetch('/api/spot-insights', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          spotName: entry.name,
          destination: plan.destination,
          address: entry.address,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || '無法查詢最新店家資訊');
      }
      setVerifiedMap((prev) => ({
        ...prev,
        [entry.key]: data,
      }));
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '查詢失敗';
      setVerifyErrorMap((prev) => ({ ...prev, [entry.key]: msg }));
    } finally {
      setVerifyingKey(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Search Controls */}
      <section className="bg-[#FFFEFA] border border-[#E5DCCF] rounded-2xl p-6 sm:p-8 space-y-5">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-[#C45A20]">
              {plan.destination} · 旅途全收錄名錄
            </p>
            <h1 className="font-editorial text-2xl sm:text-3xl font-semibold text-[#241B15]">
              景點、餐廳與在地小吃指南
            </h1>
            <p className="text-sm text-[#6B584C]">
              彙整本次行程所有站點的地址、營業時間、評價分數與熱門程度，並可即時連線搜尋確認最新營業狀態。
            </p>
          </div>
          <div className="text-xs font-mono tabular-nums text-[#6B584C] shrink-0">
            收錄 {filteredEntries.length} / {entries.length} 筆地點
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-center">
          <div className="lg:col-span-5 relative">
            <Search className="w-4 h-4 text-[#8C7768] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="搜尋景點、餐廳名稱、街道地址或特色..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#FBF8F3] border border-[#DFD4C5] text-sm text-[#241B15] focus:outline-none focus:border-[#C45A20]"
            />
          </div>

          <div className="lg:col-span-5 flex flex-wrap gap-1 p-1 bg-[#F3EDE3] rounded-xl">
            {CATEGORY_FILTERS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCategoryFilter(tab.id)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  categoryFilter === tab.id
                    ? 'bg-[#FFFEFA] text-[#241B15] shadow-xs'
                    : 'text-[#6B584C] hover:text-[#241B15]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="lg:col-span-2">
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'popularity' | 'rating' | 'day' | 'cost')}
              aria-label="排序方式"
              className="w-full px-3 py-2.5 rounded-xl bg-[#FBF8F3] border border-[#DFD4C5] text-xs font-medium text-[#241B15] focus:outline-none focus:border-[#C45A20] cursor-pointer"
            >
              <option value="popularity">熱門程度高→低</option>
              <option value="rating">評價分數高→低</option>
              <option value="day">行程順序</option>
              <option value="cost">預估費用低→高</option>
            </select>
          </div>
        </div>
      </section>

      {/* Directory Grid */}
      {filteredEntries.length === 0 ? (
        <div className="bg-[#FFFEFA] border border-[#E5DCCF] rounded-2xl p-12 text-center space-y-2">
          <p className="text-base font-semibold text-[#241B15]">找不到符合條件的地點</p>
          <p className="text-xs text-[#6B584C]">請嘗試清除搜尋關鍵字或切換其他分類篩選。</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {filteredEntries.map((entry) => {
            const verified = verifiedMap[entry.key];
            const verifyErr = verifyErrorMap[entry.key];
            const isVerifying = verifyingKey === entry.key;

            return (
              <article
                key={entry.key}
                className="bg-[#FFFEFA] border border-[#E5DCCF] rounded-2xl p-6 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  {/* Unboxed Metadata Line */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs text-[#6B584C] flex items-center gap-1.5">
                      <span className="font-medium text-[#C45A20]">
                        {CATEGORY_TEXT[entry.category] || '地點'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">Day {entry.dayNumber}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{entry.timeSlot}</span>
                    </div>

                    <div className="flex items-center gap-1.5 text-xs tabular-nums">
                      <Star className="w-3.5 h-3.5 fill-[#C45A20] text-[#C45A20]" />
                      <span className="font-semibold text-[#241B15]">{entry.rating.toFixed(1)}</span>
                      <span className="text-[#8C7768]">({entry.reviewCountLabel})</span>
                    </div>
                  </div>

                  {/* Title & Popularity Meter */}
                  <div>
                    <h2 className="text-lg font-semibold text-[#241B15] mb-2">{entry.name}</h2>
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="inline-flex items-center gap-1 font-medium text-[#59483D]">
                          <Flame className="w-3.5 h-3.5 text-[#C45A20]" />
                          熱門程度：{entry.popularityLabel}
                        </span>
                        <span className="font-mono tabular-nums text-[#C45A20] font-semibold">
                          {entry.popularityScore} / 100
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-[#F3EDE3] overflow-hidden">
                        <div
                          className="h-full bg-[#C45A20] rounded-full"
                          style={{ width: `${Math.min(Math.max(entry.popularityScore, 10), 100)}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Address & Opening Hours */}
                  <div className="space-y-2 pt-1 text-xs text-[#59483D]">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2">
                        <MapPin className="w-3.5 h-3.5 text-[#C45A20] mt-0.5 shrink-0" />
                        <span className="leading-relaxed">{entry.address}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopyAddress(entry.key, entry.address)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#F3EDE3] text-[#241B15] hover:bg-[#EAE0D2] transition-colors shrink-0 cursor-pointer"
                        title="複製地址"
                      >
                        {copiedKey === entry.key ? (
                          <>
                            <Check className="w-3 h-3 text-[#4A6B4E]" />
                            <span>已複製</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>複製</span>
                          </>
                        )}
                      </button>
                    </div>

                    <div className="flex items-start gap-2">
                      <Clock className="w-3.5 h-3.5 text-[#C45A20] mt-0.5 shrink-0" />
                      <span className="leading-relaxed">
                        <strong className="text-[#241B15] font-medium">營業時間：</strong>
                        {entry.openingHours}
                      </span>
                    </div>
                  </div>

                  <p className="text-xs text-[#6B584C] leading-relaxed bg-[#FBF8F3] rounded-xl px-3.5 py-2.5">
                    {entry.highlightTip}
                  </p>

                  {/* Live Google Search Verification Result */}
                  {verified && (
                    <div className="rounded-xl border border-[#DFD4C5] bg-[#FAF4EB] p-3.5 space-y-2 text-xs">
                      <p className="font-semibold text-[#241B15]">即時搜尋查核摘要</p>
                      <p className="text-[#59483D] leading-relaxed whitespace-pre-line">
                        {verified.summary}
                      </p>
                      {verified.sources.length > 0 && (
                        <div className="pt-1 flex flex-wrap gap-2">
                          {verified.sources.map((src, sIdx) => (
                            <a
                              key={sIdx}
                              href={src.uri}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[#C45A20] hover:underline"
                            >
                              <span className="max-w-[180px] truncate">{src.title}</span>
                              <ExternalLink className="w-3 h-3 shrink-0" />
                            </a>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {verifyErr && (
                    <p className="text-xs text-[#B93829]">{verifyErr}</p>
                  )}
                </div>

                {/* Card Footer Actions */}
                <div className="pt-3 border-t border-[#EFE7DB] flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs tabular-nums">
                    <span className="text-[#6B584C]">預估消費 </span>
                    <span className="font-semibold text-[#241B15]">
                      {formatMoney(entry.estimatedCost, plan.currency)}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleVerifySpot(entry)}
                      disabled={isVerifying}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#DFD4C5] bg-[#FBF8F3] text-xs font-medium text-[#241B15] hover:bg-[#F3EDE3] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                    >
                      {isVerifying ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#C45A20]" />
                          <span>查詢中...</span>
                        </>
                      ) : (
                        <>
                          <Sparkles className="w-3.5 h-3.5 text-[#C45A20]" />
                          <span>即時搜尋驗證</span>
                        </>
                      )}
                    </button>

                    <a
                      href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${entry.name} ${entry.address}`)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#241B15] text-white text-xs font-medium hover:bg-[#3A2D24] transition-colors whitespace-nowrap shrink-0"
                    >
                      <span>Google 地圖</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
