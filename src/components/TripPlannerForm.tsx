import React, { useState } from 'react';
import { Calendar, Compass, Loader2, MapPin, Sparkles, Trash2, Users, Wallet } from 'lucide-react';
import { CurrencyCode, TripPlan, TripPlanInput } from '../types/travel';
import { formatMoney, SUPPORTED_CURRENCIES } from '../utils/currency';

interface TripPlannerFormProps {
  onGeneratePlan: (input: TripPlanInput) => Promise<void>;
  isGenerating: boolean;
  error: string | null;
  savedTrips: TripPlan[];
  activeTripId: string;
  onSelectTrip: (tripId: string) => void;
  onDeleteTrip: (tripId: string) => void;
}

const POPULAR_DESTINATIONS = [
  '日本京都 Kyoto',
  '日本東京 Tokyo',
  '台灣台南 Tainan',
  '韓國首爾 Seoul',
  '泰國清邁 Chiang Mai',
  '西班牙巴塞隆納 Barcelona',
];

const PREFERENCE_OPTIONS = [
  '美食探索',
  '自然景觀',
  '購物血拼',
  '文化古蹟',
  '親子同遊',
  '咖啡漫步',
  '溫泉療癒',
  '藝術設計',
  '攝影秘境',
  '夜生活市集',
];

const HERO_IMG = '/src/assets/images/hero_warm_coastal_travel_1796691176724.jpg';
const SPOT_FOOD_IMG = '/src/assets/images/spot_culinary_market_1796691176313.jpg';
const SPOT_NATURE_IMG = '/src/assets/images/spot_nature_ridge_1796691176906.jpg';
const SPOT_CULTURE_IMG = '/src/assets/images/spot_culture_heritage_1796691178364.jpg';

function ImageWithFallback({
  src,
  alt,
  className,
  fallbackTitle,
}: {
  src: string;
  alt: string;
  className?: string;
  fallbackTitle: string;
}) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <div
        className={`${className || ''} bg-gradient-to-br from-[#EFE6D8] to-[#DFCEBA] flex flex-col items-center justify-center p-6 text-center`}
      >
        <Compass className="w-8 h-8 text-[#C45A20] mb-2" />
        <span className="text-sm font-medium text-[#241B15]">{fallbackTitle}</span>
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

export function TripPlannerForm({
  onGeneratePlan,
  isGenerating,
  error,
  savedTrips,
  activeTripId,
  onSelectTrip,
  onDeleteTrip,
}: TripPlannerFormProps) {
  const [destination, setDestination] = useState('日本京都 Kyoto');
  const [budget, setBudget] = useState<string>('36000');
  const [currency, setCurrency] = useState<CurrencyCode>('TWD');
  const [startDate, setStartDate] = useState<string>('2026-12-20');
  const [days, setDays] = useState<number>(4);
  const [travelers, setTravelers] = useState<number>(2);
  const [pace, setPace] = useState<'relaxed' | 'balanced' | 'packed'>('balanced');
  const [preferences, setPreferences] = useState<string[]>(['美食探索', '文化古蹟', '自然景觀']);
  const [notes, setNotes] = useState('');

  const togglePreference = (pref: string) => {
    setPreferences((prev) =>
      prev.includes(pref) ? prev.filter((item) => item !== pref) : [...prev, pref]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!destination.trim() || isGenerating) return;
    await onGeneratePlan({
      destination: destination.trim(),
      budget: Math.max(Number(budget) || 20000, 100),
      currency,
      startDate,
      days,
      travelers,
      pace,
      preferences,
      notes,
    });
  };

  return (
    <div className="space-y-12">
      {/* Hero Split: Balanced 2-Column Editorial Layout */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        {/* Left: Input Studio */}
        <div className="lg:col-span-7 bg-[#FFFEFA] border border-[#E5DCCF] rounded-2xl p-6 sm:p-8 flex flex-col justify-between">
          <div>
            <p className="text-xs font-medium text-[#C45A20] tracking-wide mb-2">
              智慧行程路線規劃 · 預算與多幣別消費管理
            </p>
            <h1 className="font-editorial text-3xl sm:text-4xl font-semibold text-[#241B15] leading-tight text-balance mb-3">
              為你的下一趟遠行，量身編織暖陽路線與預算
            </h1>
            <p className="text-sm sm:text-base text-[#6B584C] leading-relaxed mb-6">
              輸入目的地、預算、出發日期與偏好，AI 將自動串聯景點動線、交通接駁、美食店家地址與營業時間，並建立專屬旅途帳本。
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Destination + Quick Picks */}
            <div>
              <label className="block text-xs font-semibold text-[#241B15] mb-2">
                旅遊目的地
              </label>
              <div className="relative">
                <MapPin className="w-4 h-4 text-[#C45A20] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                  placeholder="例如：日本京都、台灣花東、韓國釜山、義大利羅馬"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#FBF8F3] border border-[#DFD4C5] text-sm text-[#241B15] focus:outline-none focus:border-[#C45A20] focus:ring-2 focus:ring-[#C45A20]/15 transition-all"
                />
              </div>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {POPULAR_DESTINATIONS.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setDestination(item)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      destination === item
                        ? 'bg-[#241B15] text-[#FBF8F3]'
                        : 'bg-[#F3EDE3] text-[#6B584C] hover:bg-[#EAE0D2] hover:text-[#241B15]'
                    }`}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>

            {/* Budget, Currency, Date, Days, Travelers */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#241B15] mb-1.5">
                  總預算金額與幣別
                </label>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Wallet className="w-4 h-4 text-[#8C7768] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="number"
                      min={100}
                      required
                      value={budget}
                      onChange={(e) => setBudget(e.target.value)}
                      className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-[#FBF8F3] border border-[#DFD4C5] text-sm tabular-nums text-[#241B15] focus:outline-none focus:border-[#C45A20]"
                    />
                  </div>
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                    aria-label="預算幣別"
                    className="px-3 py-2.5 rounded-xl bg-[#FBF8F3] border border-[#DFD4C5] text-sm font-medium text-[#241B15] focus:outline-none focus:border-[#C45A20] cursor-pointer"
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
                  出發日期
                </label>
                <div className="relative">
                  <Calendar className="w-4 h-4 text-[#8C7768] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full pl-9 pr-2.5 py-2.5 rounded-xl bg-[#FBF8F3] border border-[#DFD4C5] text-sm tabular-nums text-[#241B15] focus:outline-none focus:border-[#C45A20]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-[#241B15] mb-1.5">
                    天數
                  </label>
                  <select
                    value={days}
                    onChange={(e) => setDays(Number(e.target.value))}
                    className="w-full px-2.5 py-2.5 rounded-xl bg-[#FBF8F3] border border-[#DFD4C5] text-sm tabular-nums text-[#241B15] focus:outline-none focus:border-[#C45A20] cursor-pointer"
                  >
                    {Array.from({ length: 14 }, (_, i) => i + 1).map((d) => (
                      <option key={d} value={d}>
                        {d} 天
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#241B15] mb-1.5">
                    人數
                  </label>
                  <div className="relative">
                    <Users className="w-3.5 h-3.5 text-[#8C7768] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={travelers}
                      onChange={(e) => setTravelers(Math.max(1, Number(e.target.value) || 1))}
                      className="w-full pl-8 pr-2 py-2.5 rounded-xl bg-[#FBF8F3] border border-[#DFD4C5] text-sm tabular-nums text-[#241B15] focus:outline-none focus:border-[#C45A20]"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Preferences */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs font-semibold text-[#241B15]">
                  旅遊偏好（可複選）
                </label>
                <span className="text-xs text-[#6B584C]">
                  已選 {preferences.length} 項
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {PREFERENCE_OPTIONS.map((pref) => {
                  const active = preferences.includes(pref);
                  return (
                    <button
                      key={pref}
                      type="button"
                      onClick={() => togglePreference(pref)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? 'bg-[#FDF1E8] border-[#C45A20] text-[#A84916]'
                          : 'bg-[#FBF8F3] border-[#E5DCCF] text-[#6B584C] hover:border-[#C9B9A6] hover:text-[#241B15]'
                      }`}
                    >
                      {pref}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Pace & Notes */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5 items-end">
              <div className="sm:col-span-5">
                <label className="block text-xs font-semibold text-[#241B15] mb-1.5">
                  旅行步調
                </label>
                <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#F3EDE3]">
                  {[
                    { id: 'relaxed', label: '悠閒' },
                    { id: 'balanced', label: '適中' },
                    { id: 'packed', label: '充實' },
                  ].map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setPace(item.id as 'relaxed' | 'balanced' | 'packed')}
                      className={`py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        pace === item.id
                          ? 'bg-[#FFFEFA] text-[#241B15] shadow-xs'
                          : 'text-[#6B584C] hover:text-[#241B15]'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="sm:col-span-7">
                <label className="block text-xs font-semibold text-[#241B15] mb-1.5">
                  補充需求（選填）
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="例：不吃牛肉、想安排親子公園、希望住地鐵站旁"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#FBF8F3] border border-[#DFD4C5] text-sm text-[#241B15] focus:outline-none focus:border-[#C45A20]"
                />
              </div>
            </div>

            {error && (
              <div className="p-3.5 rounded-xl bg-[#FDF2F0] border border-[#E5B8B2] text-xs text-[#9E2A1F]">
                {error}
              </div>
            )}

            <div className="pt-1 flex flex-wrap items-center justify-between gap-4">
              <p className="text-xs text-[#6B584C]">
                自動產出每日動線、交通接駁、住宿建議、店家地址營業時間與預估花費
              </p>
              <button
                type="submit"
                disabled={isGenerating}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#C45A20] text-white text-sm font-semibold hover:bg-[#A84916] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>正在為您規劃路線與預算...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>生成專屬旅遊計畫</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>

        {/* Right: Full-Height Editorial Hero Visual */}
        <div className="lg:col-span-5 relative rounded-2xl overflow-hidden border border-[#E5DCCF] min-h-[340px]">
          <ImageWithFallback
            src={HERO_IMG}
            alt="暖陽海岸步道與露天咖啡座"
            fallbackTitle="暖途行旅精選路線"
            className="w-full h-full object-cover lg:absolute lg:inset-0"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#241B15]/85 via-[#241B15]/25 to-transparent flex flex-col justify-end p-6 sm:p-8 text-[#FBF8F3]">
            <p className="text-xs text-[#F5D2B8] mb-1.5">
              精選城市策展 · 在地體驗指南
            </p>
            <h2 className="font-editorial text-2xl font-semibold leading-snug mb-2">
              從巷弄小吃、山林步徑到歷史建築，每一站都有明確座標與預算掌握
            </h2>
            <p className="text-xs text-[#E8DFD5] leading-relaxed">
              支援匯出 Markdown / JSON / 列印手冊，並為每趟旅程保存多幣別即時消費明細。
            </p>
          </div>
        </div>
      </section>

      {/* Saved Trips Library Strip */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="font-editorial text-xl font-semibold text-[#241B15]">
              已規劃的旅程檔案
            </h2>
            <p className="text-xs text-[#6B584C] mt-0.5">
              點選任一旅程即可檢視完整行程、店家指南與該趟專屬的多幣別消費紀錄
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-[#6B584C]">
            共 {savedTrips.length} 筆旅程
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {savedTrips.map((trip) => {
            const isSelected = trip.id === activeTripId;
            return (
              <div
                key={trip.id}
                className={`rounded-2xl border p-5 transition-colors flex flex-col justify-between gap-4 ${
                  isSelected
                    ? 'bg-[#FFFEFA] border-[#C45A20]'
                    : 'bg-[#FFFEFA] border-[#E5DCCF] hover:border-[#C9B9A6]'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectTrip(trip.id)}
                      className="text-left cursor-pointer group"
                    >
                      <p className="text-xs text-[#6B584C] mb-1">
                        {trip.destination} · {trip.startDate} · {trip.daysCount} 天
                      </p>
                      <h3 className="text-base font-semibold text-[#241B15] group-hover:text-[#C45A20] transition-colors line-clamp-2">
                        {trip.title}
                      </h3>
                    </button>
                    {savedTrips.length > 1 && (
                      <button
                        type="button"
                        onClick={() => onDeleteTrip(trip.id)}
                        title="刪除此旅程"
                        className="p-1.5 rounded-lg text-[#8C7768] hover:text-[#B93829] hover:bg-[#FDF2F0] transition-colors cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                  <p className="text-xs text-[#6B584C] line-clamp-2 leading-relaxed">
                    {trip.summary}
                  </p>
                </div>

                <div className="pt-3 border-t border-[#EFE7DB] flex items-center justify-between gap-3">
                  <div className="text-xs tabular-nums">
                    <span className="text-[#6B584C]">預算 </span>
                    <span className="font-semibold text-[#241B15]">
                      {formatMoney(trip.totalBudget, trip.currency)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectTrip(trip.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isSelected
                        ? 'bg-[#C45A20] text-white'
                        : 'bg-[#F3EDE3] text-[#241B15] hover:bg-[#EAE0D2]'
                    }`}
                  >
                    {isSelected ? '目前檢視中' : '開啟旅程'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Thematic Editorial Showcase (3 Visual Pillars) */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {[
          {
            img: SPOT_FOOD_IMG,
            kicker: '在地味覺地圖',
            title: '夜市小吃與巷弄名店完整收錄',
            desc: '清楚標註營業時間、公休日、招牌必點與排隊熱度，不再撲空。',
          },
          {
            img: SPOT_NATURE_IMG,
            kicker: '山海自然視角',
            title: '順暢不折返的地理動線',
            desc: '依晨昏光影與移動距離排序景點，搭配明確轉乘時間與預估車資。',
          },
          {
            img: SPOT_CULTURE_IMG,
            kicker: '建築文化漫遊',
            title: '即時換算的多幣別旅途帳本',
            desc: '支援日圓、美元、歐元、韓元等 10 種幣別記帳，自動換算比較預算。',
          },
        ].map((card) => (
          <div
            key={card.title}
            className="bg-[#FFFEFA] border border-[#E5DCCF] rounded-2xl overflow-hidden flex flex-col"
          >
            <div className="aspect-[4/3] w-full overflow-hidden">
              <ImageWithFallback
                src={card.img}
                alt={card.title}
                fallbackTitle={card.title}
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-5 space-y-1.5">
              <p className="text-xs font-medium text-[#C45A20]">{card.kicker}</p>
              <h3 className="text-base font-semibold text-[#241B15]">{card.title}</h3>
              <p className="text-xs text-[#6B584C] leading-relaxed">{card.desc}</p>
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}
