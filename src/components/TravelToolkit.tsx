import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Backpack,
  CalendarPlus,
  CheckSquare,
  Compass,
  ExternalLink,
  Languages,
  Landmark,
  Loader2,
  MapPin,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Square,
  Star,
  Volume2,
} from 'lucide-react';
import {
  CultureGuideData,
  HiddenGem,
  LanguageGuideData,
  LanguagePhrase,
  PackingItem,
  PackingListData,
  TripPlan,
  TripToolkit,
} from '../types/travel';
import { formatMoney } from '../utils/currency';

type ToolkitTab = 'packing' | 'gems' | 'language' | 'culture';

interface TravelToolkitProps {
  plan: TripPlan;
  toolkit: TripToolkit;
  onUpdateToolkit: (next: TripToolkit) => Promise<void>;
  onAddGemToDay: (gem: HiddenGem, dayNumber: number) => Promise<void>;
}

const PACKING_CATEGORY_LABEL: Record<PackingItem['category'], string> = {
  documents: '證件與金流',
  clothing: '衣物穿搭',
  electronics: '電子攝影',
  toiletries: '個人護理',
  activity: '行程專屬',
};

const SCENARIO_LABEL: Record<LanguagePhrase['scenario'], string> = {
  dining: '點餐與結帳',
  transit: '交通與問路',
  shopping: '購物與退稅',
  emergency: '求助與禮貌',
};

const VIBE_OPTIONS = [
  '綜合在地秘境',
  '靜謐自然秘境',
  '職人咖啡與選物',
  '在地人私藏食堂',
  '攝影私房視角',
];

export function TravelToolkit({
  plan,
  toolkit,
  onUpdateToolkit,
  onAddGemToDay,
}: TravelToolkitProps) {
  const [activeTab, setActiveTab] = useState<ToolkitTab>('packing');
  const [loadingTab, setLoadingTab] = useState<ToolkitTab | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Packing states
  const [customItemName, setCustomItemName] = useState('');
  const [customItemQty, setCustomItemQty] = useState('1 個');
  const [customItemCat, setCustomItemCat] = useState<PackingItem['category']>('activity');
  const [packingFilter, setPackingFilter] = useState<'all' | PackingItem['category']>('all');

  // Gems states
  const [vibeFilter, setVibeFilter] = useState(VIBE_OPTIONS[0]);
  const [selectedDayMap, setSelectedDayMap] = useState<Record<string, number>>({});
  const [addedGemId, setAddedGemId] = useState<string | null>(null);

  // Language states
  const [scenarioFilter, setScenarioFilter] = useState<'all' | LanguagePhrase['scenario']>('all');
  const [speakingId, setSpeakingId] = useState<string | null>(null);

  const allPackingItems = useMemo(() => {
    const aiItems = toolkit.packingList?.items || [];
    const customItems = toolkit.customPackingItems || [];
    return [...aiItems, ...customItems];
  }, [toolkit.packingList, toolkit.customPackingItems]);

  const checkedSet = useMemo(
    () => new Set(toolkit.checkedPackingIds || []),
    [toolkit.checkedPackingIds]
  );

  const filteredPackingItems = useMemo(() => {
    if (packingFilter === 'all') return allPackingItems;
    return allPackingItems.filter((item) => item.category === packingFilter);
  }, [allPackingItems, packingFilter]);

  const packedCount = useMemo(
    () => allPackingItems.filter((item) => checkedSet.has(item.id)).length,
    [allPackingItems, checkedSet]
  );

  const filteredPhrases = useMemo(() => {
    const phrases = toolkit.languageGuide?.phrases || [];
    if (scenarioFilter === 'all') return phrases;
    return phrases.filter((p) => p.scenario === scenarioFilter);
  }, [toolkit.languageGuide, scenarioFilter]);

  const handleGeneratePacking = async () => {
    setLoadingTab('packing');
    setErrorMsg(null);
    try {
      const stopsSummary = plan.days
        .map((d) => `Day${d.dayNumber}: ${d.stops.map((s) => s.name).join(', ')}`)
        .join(' | ');
      const res = await fetch('/api/packing-list', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          destination: plan.destination,
          startDate: plan.startDate,
          daysCount: plan.daysCount,
          travelers: plan.travelers,
          preferences: plan.preferences,
          stopsSummary,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '產生行李清單失敗');

      const packingList: PackingListData = {
        weatherSummary: data.weatherSummary || '',
        items: Array.isArray(data.items) ? data.items : [],
      };
      await onUpdateToolkit({
        ...toolkit,
        tripId: plan.id,
        packingList,
        updatedAt: new Date().toISOString(),
      });
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : '產生行李清單失敗');
    } finally {
      setLoadingTab(null);
    }
  };

  const handleTogglePackingItem = async (itemId: string) => {
    const next = new Set(toolkit.checkedPackingIds || []);
    if (next.has(itemId)) {
      next.delete(itemId);
    } else {
      next.add(itemId);
    }
    await onUpdateToolkit({
      ...toolkit,
      tripId: plan.id,
      checkedPackingIds: Array.from(next),
      updatedAt: new Date().toISOString(),
    });
  };

  const handleAddCustomPacking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customItemName.trim()) return;
    const newItem: PackingItem = {
      id: `custom_pack_${Date.now()}`,
      name: customItemName.trim(),
      category: customItemCat,
      quantity: customItemQty.trim() || '1',
      reason: '自訂備忘項目',
      essential: false,
    };
    await onUpdateToolkit({
      ...toolkit,
      tripId: plan.id,
      customPackingItems: [...(toolkit.customPackingItems || []), newItem],
      updatedAt: new Date().toISOString(),
    });
    setCustomItemName('');
  };

  const handleExploreGems = async () => {
    setLoadingTab('gems');
    setErrorMsg(null);
    try {
      const existingNames = plan.days.flatMap((d) => d.stops.map((s) => s.name));
      const res = await fetch('/api/hidden-gems', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          destination: plan.destination,
          currency: plan.currency,
          preferences: plan.preferences,
          existingNames,
          vibeFilter,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '探索在地秘境失敗');

      const gems: HiddenGem[] = Array.isArray(data.gems) ? data.gems : [];
      await onUpdateToolkit({
        ...toolkit,
        tripId: plan.id,
        hiddenGems: gems,
        updatedAt: new Date().toISOString(),
      });
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : '探索在地秘境失敗');
    } finally {
      setLoadingTab(null);
    }
  };

  const handleInsertGem = async (gem: HiddenGem) => {
    const dayNum = selectedDayMap[gem.id] || 1;
    await onAddGemToDay(gem, dayNum);
    setAddedGemId(gem.id);
    setTimeout(() => setAddedGemId(null), 2400);
  };

  const handleGenerateLanguage = async () => {
    setLoadingTab('language');
    setErrorMsg(null);
    try {
      const res = await fetch('/api/language-guide', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ destination: plan.destination }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '生成語言學習指南失敗');

      const languageGuide: LanguageGuideData = data;
      await onUpdateToolkit({
        ...toolkit,
        tripId: plan.id,
        languageGuide,
        updatedAt: new Date().toISOString(),
      });
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : '生成語言學習指南失敗');
    } finally {
      setLoadingTab(null);
    }
  };

  const handleSpeak = (phrase: LanguagePhrase) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(phrase.localText);
    utterance.lang = phrase.speechLang || toolkit.languageGuide?.speechLang || 'en-US';
    utterance.rate = 0.9;
    setSpeakingId(phrase.id);
    utterance.onend = () => setSpeakingId(null);
    utterance.onerror = () => setSpeakingId(null);
    window.speechSynthesis.speak(utterance);
  };

  const handleGenerateCulture = async () => {
    setLoadingTab('culture');
    setErrorMsg(null);
    try {
      const res = await fetch('/api/culture-guide', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          destination: plan.destination,
          startDate: plan.startDate,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '生成文化禁忌指南失敗');

      const cultureGuide: CultureGuideData = data;
      await onUpdateToolkit({
        ...toolkit,
        tripId: plan.id,
        cultureGuide,
        updatedAt: new Date().toISOString(),
      });
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : '生成文化禁忌指南失敗');
    } finally {
      setLoadingTab(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Sub-Navigation Tabs */}
      <section className="bg-[#FFFEFA] border border-[#E5DCCF] rounded-2xl p-6 sm:p-8 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-[#C45A20]">
              {plan.destination} · {plan.startDate} · {plan.daysCount} 天專屬錦囊
            </p>
            <h1 className="font-editorial text-2xl sm:text-3xl font-semibold text-[#241B15]">
              旅途準備與在地探索錦囊
            </h1>
            <p className="text-sm text-[#6B584C]">
              整合智慧行李打包清單、少人知道的在地秘境、點餐實用外語與文化禁忌，陪你安心出發。
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5 p-1 bg-[#F3EDE3] rounded-xl w-fit">
          {[
            { id: 'packing', label: '智慧行李清單', icon: Backpack },
            { id: 'gems', label: '在地秘境探索', icon: Compass },
            { id: 'language', label: '在地語言學習', icon: Languages },
            { id: 'culture', label: '文化習俗與禁忌', icon: Landmark },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id as ToolkitTab);
                  setErrorMsg(null);
                }}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#FFFEFA] text-[#241B15] shadow-xs'
                    : 'text-[#6B584C] hover:text-[#241B15]'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${active ? 'text-[#C45A20]' : ''}`} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {errorMsg && (
          <div className="p-3.5 rounded-xl bg-[#FDF2F0] border border-[#E5B8B2] text-xs text-[#9E2A1F]">
            {errorMsg}
          </div>
        )}
      </section>

      {/* TAB 1: Smart Packing List */}
      {activeTab === 'packing' && (
        <section className="space-y-6">
          <div className="bg-[#FFFEFA] border border-[#E5DCCF] rounded-2xl p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <h2 className="font-editorial text-xl font-semibold text-[#241B15]">
                  智慧行李清單
                </h2>
                <p className="text-xs text-[#6B584C]">
                  依 {plan.destination} {plan.startDate} 氣候、{plan.daysCount} 天與實際行程活動自動生成
                </p>
              </div>
              <button
                type="button"
                onClick={handleGeneratePacking}
                disabled={loadingTab === 'packing'}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#C45A20] text-white text-xs font-medium hover:bg-[#A84916] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                {loadingTab === 'packing' ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>正在分析天氣與行程...</span>
                  </>
                ) : (
                  <>
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>{toolkit.packingList ? '依行程重新生成清單' : 'AI 產生智慧行李清單'}</span>
                  </>
                )}
              </button>
            </div>

            {toolkit.packingList ? (
              <>
                <div className="bg-[#FBF8F3] border border-[#EAE2D6] rounded-xl p-4 text-xs text-[#59483D] leading-relaxed">
                  <strong className="text-[#241B15]">季節氣候與穿搭提醒：</strong>
                  {toolkit.packingList.weatherSummary}
                </div>

                {/* Packing Progress Bar */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs tabular-nums">
                    <span className="font-medium text-[#241B15]">
                      打包進度：已確認 {packedCount} / {allPackingItems.length} 項
                    </span>
                    <span className="font-mono text-[#C45A20] font-semibold">
                      {allPackingItems.length > 0
                        ? Math.round((packedCount / allPackingItems.length) * 100)
                        : 0}
                      %
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-[#F3EDE3] overflow-hidden">
                    <div
                      className="h-full bg-[#4A6B4E] rounded-full transition-all"
                      style={{
                        width: `${
                          allPackingItems.length > 0
                            ? (packedCount / allPackingItems.length) * 100
                            : 0
                        }%`,
                      }}
                    />
                  </div>
                </div>

                {/* Category Filter */}
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPackingFilter('all')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                      packingFilter === 'all'
                        ? 'bg-[#241B15] text-white'
                        : 'bg-[#F3EDE3] text-[#6B584C] hover:text-[#241B15]'
                    }`}
                  >
                    全部項目
                  </button>
                  {(Object.keys(PACKING_CATEGORY_LABEL) as PackingItem['category'][]).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setPackingFilter(cat)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                        packingFilter === cat
                          ? 'bg-[#241B15] text-white'
                          : 'bg-[#F3EDE3] text-[#6B584C] hover:text-[#241B15]'
                      }`}
                    >
                      {PACKING_CATEGORY_LABEL[cat]}
                    </button>
                  ))}
                </div>

                {/* Items Checklist */}
                <div className="divide-y divide-[#EFE7DB]">
                  {filteredPackingItems.map((item) => {
                    const checked = checkedSet.has(item.id);
                    return (
                      <div
                        key={item.id}
                        className="py-3.5 flex items-start justify-between gap-4"
                      >
                        <button
                          type="button"
                          onClick={() => handleTogglePackingItem(item.id)}
                          className="flex items-start gap-3 text-left cursor-pointer group flex-1"
                        >
                          {checked ? (
                            <CheckSquare className="w-4 h-4 text-[#4A6B4E] mt-0.5 shrink-0" />
                          ) : (
                            <Square className="w-4 h-4 text-[#8C7768] group-hover:text-[#C45A20] mt-0.5 shrink-0" />
                          )}
                          <div className="space-y-0.5">
                            <p
                              className={`text-sm font-medium ${
                                checked ? 'line-through text-[#8C7768]' : 'text-[#241B15]'
                              }`}
                            >
                              {item.name}
                              {item.essential && !checked && (
                                <span className="ml-2 text-xs text-[#C45A20] font-normal">
                                  必帶
                                </span>
                              )}
                            </p>
                            <p className="text-xs text-[#6B584C]">
                              {PACKING_CATEGORY_LABEL[item.category]} · 建議數量：{item.quantity} ·{' '}
                              {item.reason}
                            </p>
                          </div>
                        </button>
                      </div>
                    );
                  })}
                </div>

                {/* Add Custom Packing Item */}
                <form
                  onSubmit={handleAddCustomPacking}
                  className="pt-4 border-t border-[#EFE7DB] grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center"
                >
                  <input
                    type="text"
                    value={customItemName}
                    onChange={(e) => setCustomItemName(e.target.value)}
                    placeholder="自行補充行李項目（例：相機備用電池、常備腸胃藥）"
                    className="sm:col-span-6 px-3.5 py-2 rounded-xl bg-[#FBF8F3] border border-[#DFD4C5] text-xs text-[#241B15] focus:outline-none focus:border-[#C45A20]"
                  />
                  <input
                    type="text"
                    value={customItemQty}
                    onChange={(e) => setCustomItemQty(e.target.value)}
                    placeholder="數量"
                    className="sm:col-span-2 px-3 py-2 rounded-xl bg-[#FBF8F3] border border-[#DFD4C5] text-xs text-[#241B15] focus:outline-none focus:border-[#C45A20]"
                  />
                  <select
                    value={customItemCat}
                    onChange={(e) => setCustomItemCat(e.target.value as PackingItem['category'])}
                    className="sm:col-span-2 px-2.5 py-2 rounded-xl bg-[#FBF8F3] border border-[#DFD4C5] text-xs text-[#241B15] cursor-pointer"
                  >
                    {(Object.keys(PACKING_CATEGORY_LABEL) as PackingItem['category'][]).map((cat) => (
                      <option key={cat} value={cat}>
                        {PACKING_CATEGORY_LABEL[cat]}
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    className="sm:col-span-2 inline-flex items-center justify-center gap-1 px-3.5 py-2 rounded-xl bg-[#241B15] text-white text-xs font-medium hover:bg-[#3A2D24] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>加入清單</span>
                  </button>
                </form>
              </>
            ) : (
              <div className="py-12 text-center space-y-3 border-t border-[#EFE7DB]">
                <p className="text-sm font-medium text-[#241B15]">
                  尚未針對「{plan.title}」生成智慧行李清單
                </p>
                <p className="text-xs text-[#6B584C]">
                  點擊右上方按鈕，AI 將分析出發季節、天數與每天活動幫您列出完整打包清單。
                </p>
              </div>
            )}
          </div>
        </section>
      )}

      {/* TAB 2: Local Hidden Gems */}
      {activeTab === 'gems' && (
        <section className="space-y-6">
          <div className="bg-[#FFFEFA] border border-[#E5DCCF] rounded-2xl p-6 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1">
                <h2 className="font-editorial text-xl font-semibold text-[#241B15]">
                  在地秘境探索系統
                </h2>
                <p className="text-xs text-[#6B584C]">
                  避開過度商業化的觀光團熱點，發掘當地人才知道的巷弄名店、安靜庭院與私房觀景點
                </p>
              </div>

              <button
                type="button"
                onClick={handleExploreGems}
                disabled={loadingTab === 'gems'}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#C45A20] text-white text-xs font-medium hover:bg-[#A84916] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                {loadingTab === 'gems' ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>正在挖掘小眾秘境...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{toolkit.hiddenGems ? '探索另一批新秘境' : '探索在地秘境'}</span>
                  </>
                )}
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {VIBE_OPTIONS.map((vibe) => (
                <button
                  key={vibe}
                  type="button"
                  onClick={() => setVibeFilter(vibe)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    vibeFilter === vibe
                      ? 'bg-[#241B15] text-white'
                      : 'bg-[#F3EDE3] text-[#6B584C] hover:text-[#241B15]'
                  }`}
                >
                  {vibe}
                </button>
              ))}
            </div>
          </div>

          {toolkit.hiddenGems && toolkit.hiddenGems.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {toolkit.hiddenGems.map((gem) => {
                const targetDay = selectedDayMap[gem.id] || 1;
                const justAdded = addedGemId === gem.id;
                return (
                  <article
                    key={gem.id}
                    className="bg-[#FFFEFA] border border-[#E5DCCF] rounded-2xl p-6 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2 text-xs text-[#6B584C]">
                        <span>
                          <strong className="text-[#C45A20] font-medium">{gem.vibe}</strong> ·{' '}
                          {gem.area}
                        </span>
                        <span className="inline-flex items-center gap-1 tabular-nums font-semibold text-[#241B15]">
                          <Star className="w-3.5 h-3.5 fill-[#C45A20] text-[#C45A20]" />
                          {gem.rating.toFixed(1)}
                        </span>
                      </div>

                      <div>
                        <h3 className="text-lg font-semibold text-[#241B15]">{gem.name}</h3>
                        <p className="text-xs text-[#4A6B4E] mt-1">
                          人潮狀態：{gem.crowdLevel} · 建議時段：{gem.bestTime}
                        </p>
                      </div>

                      <p className="text-sm text-[#59483D] leading-relaxed">{gem.whySpecial}</p>

                      <div className="text-xs text-[#6B584C] space-y-1.5 pt-1">
                        <p className="flex items-start gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-[#C45A20] mt-0.5 shrink-0" />
                          <span>{gem.address}</span>
                        </p>
                        <p>營業時間：{gem.openingHours}</p>
                        <p>交通指引：{gem.transitTip}</p>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-[#EFE7DB] flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <select
                          value={targetDay}
                          onChange={(e) =>
                            setSelectedDayMap((prev) => ({
                              ...prev,
                              [gem.id]: Number(e.target.value),
                            }))
                          }
                          aria-label="選擇加入天數"
                          className="px-2.5 py-1.5 rounded-lg bg-[#FBF8F3] border border-[#DFD4C5] text-xs tabular-nums text-[#241B15] cursor-pointer"
                        >
                          {Array.from({ length: plan.daysCount }, (_, i) => i + 1).map((d) => (
                            <option key={d} value={d}>
                              Day {d}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => handleInsertGem(gem)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#C45A20] text-white text-xs font-medium hover:bg-[#A84916] transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <CalendarPlus className="w-3.5 h-3.5" />
                          <span>{justAdded ? '已加入該日行程' : '加入此日行程'}</span>
                        </button>
                      </div>

                      <div className="flex items-center gap-3 text-xs">
                        <span className="tabular-nums font-medium text-[#241B15]">
                          約 {formatMoney(gem.estimatedCost, plan.currency)}
                        </span>
                        <a
                          href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${gem.name} ${gem.address}`)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[#C45A20] hover:underline whitespace-nowrap"
                        >
                          <span>地圖</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="bg-[#FFFEFA] border border-[#E5DCCF] rounded-2xl p-12 text-center space-y-2">
              <p className="text-sm font-medium text-[#241B15]">尚未探索此目的地的在地秘境</p>
              <p className="text-xs text-[#6B584C]">選擇您感興趣的秘境主題後點擊上方按鈕即可發掘。</p>
            </div>
          )}
        </section>
      )}

      {/* TAB 3: Local Language Learning */}
      {activeTab === 'language' && (
        <section className="space-y-6">
          <div className="bg-[#FFFEFA] border border-[#E5DCCF] rounded-2xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <h2 className="font-editorial text-xl font-semibold text-[#241B15]">
                  在地語言學習與點餐實用會話
                </h2>
                <p className="text-xs text-[#6B584C]">
                  收錄點餐、問路、購物免稅與緊急溝通必備句型，支援即時語音朗讀練習
                </p>
              </div>
              <button
                type="button"
                onClick={handleGenerateLanguage}
                disabled={loadingTab === 'language'}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#C45A20] text-white text-xs font-medium hover:bg-[#A84916] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                {loadingTab === 'language' ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>正在整理當地會話...</span>
                  </>
                ) : (
                  <>
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>{toolkit.languageGuide ? '重新整理會話庫' : '產生在地會話指南'}</span>
                  </>
                )}
              </button>
            </div>

            {toolkit.languageGuide && (
              <>
                <div className="bg-[#FBF8F3] border border-[#EAE2D6] rounded-xl p-4 text-xs text-[#59483D] leading-relaxed">
                  <strong className="text-[#241B15]">
                    當地主要語言：{toolkit.languageGuide.languageName} —{' '}
                  </strong>
                  {toolkit.languageGuide.quickTip}
                </div>

                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setScenarioFilter('all')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                      scenarioFilter === 'all'
                        ? 'bg-[#241B15] text-white'
                        : 'bg-[#F3EDE3] text-[#6B584C] hover:text-[#241B15]'
                    }`}
                  >
                    全部情境
                  </button>
                  {(Object.keys(SCENARIO_LABEL) as LanguagePhrase['scenario'][]).map((sc) => (
                    <button
                      key={sc}
                      type="button"
                      onClick={() => setScenarioFilter(sc)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                        scenarioFilter === sc
                          ? 'bg-[#241B15] text-white'
                          : 'bg-[#F3EDE3] text-[#6B584C] hover:text-[#241B15]'
                      }`}
                    >
                      {SCENARIO_LABEL[sc]}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>

          {toolkit.languageGuide ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredPhrases.map((phrase) => (
                <div
                  key={phrase.id}
                  className="bg-[#FFFEFA] border border-[#E5DCCF] rounded-2xl p-5 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-[#C45A20]">
                        {SCENARIO_LABEL[phrase.scenario]}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleSpeak(phrase)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                          speakingId === phrase.id
                            ? 'bg-[#C45A20] text-white'
                            : 'bg-[#F3EDE3] text-[#241B15] hover:bg-[#EAE0D2]'
                        }`}
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>{speakingId === phrase.id ? '朗讀中' : '語音朗讀'}</span>
                      </button>
                    </div>
                    <p className="text-sm font-semibold text-[#241B15]">{phrase.meaning}</p>
                    <p className="text-lg font-semibold text-[#C45A20] leading-snug">
                      {phrase.localText}
                    </p>
                    <p className="text-xs font-mono text-[#59483D] bg-[#FBF8F3] rounded-lg px-3 py-2">
                      發音：{phrase.pronunciation}
                    </p>
                  </div>
                  <p className="text-xs text-[#6B584C] pt-2 border-t border-[#EFE7DB]">
                    {phrase.usageNote}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <div className="bg-[#FFFEFA] border border-[#E5DCCF] rounded-2xl p-12 text-center space-y-2">
              <p className="text-sm font-medium text-[#241B15]">尚未建立此目的地的會話學習卡</p>
              <p className="text-xs text-[#6B584C]">點擊上方按鈕即可為您整理當地常用點餐與問路說法。</p>
            </div>
          )}
        </section>
      )}

      {/* TAB 4: Local Culture & Taboos */}
      {activeTab === 'culture' && (
        <section className="space-y-6">
          <div className="bg-[#FFFEFA] border border-[#E5DCCF] rounded-2xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <h2 className="font-editorial text-xl font-semibold text-[#241B15]">
                  當地文化習俗、禮儀與禁忌介紹
                </h2>
                <p className="text-xs text-[#6B584C]">
                  出發前先了解在地的社交默契、餐桌禮儀、拍照與服裝禁忌，避免無心踩雷
                </p>
              </div>
              <button
                type="button"
                onClick={handleGenerateCulture}
                disabled={loadingTab === 'culture'}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#C45A20] text-white text-xs font-medium hover:bg-[#A84916] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                {loadingTab === 'culture' ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>正在整理文化禮俗...</span>
                  </>
                ) : (
                  <>
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>{toolkit.cultureGuide ? '重新生成文化指南' : '產生文化與禁忌指南'}</span>
                  </>
                )}
              </button>
            </div>

            {toolkit.cultureGuide && (
              <div className="space-y-3 pt-2">
                <p className="text-sm text-[#59483D] leading-relaxed">
                  {toolkit.cultureGuide.overview}
                </p>
                <div className="bg-[#FBF8F3] border border-[#EAE2D6] rounded-xl p-4 text-xs text-[#59483D] leading-relaxed">
                  <strong className="text-[#241B15]">季節與日常提醒：</strong>
                  {toolkit.cultureGuide.seasonalContext}
                </div>
              </div>
            )}
          </div>

          {toolkit.cultureGuide ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Taboos */}
              <div className="lg:col-span-6 bg-[#FFFEFA] border border-[#E5B8B2] rounded-2xl p-6 space-y-4">
                <h3 className="font-editorial text-lg font-semibold text-[#9E2A1F] flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4" />
                  <span>重要文化禁忌（務必避免）</span>
                </h3>
                <div className="divide-y divide-[#F3E2DF]">
                  {toolkit.cultureGuide.taboos.map((item) => (
                    <div key={item.title} className="py-3.5 first:pt-0 last:pb-0 space-y-1">
                      <p className="text-sm font-semibold text-[#241B15]">{item.title}</p>
                      <p className="text-xs text-[#59483D] leading-relaxed">{item.detail}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Dining & Daily Customs */}
              <div className="lg:col-span-6 space-y-6">
                <div className="bg-[#FFFEFA] border border-[#E5DCCF] rounded-2xl p-6 space-y-4">
                  <h3 className="font-editorial text-lg font-semibold text-[#241B15] flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-[#4A6B4E]" />
                    <span>餐桌禮儀與日常習俗</span>
                  </h3>
                  <div className="divide-y divide-[#EFE7DB]">
                    {[
                      ...toolkit.cultureGuide.diningEtiquette,
                      ...toolkit.cultureGuide.dailyCustoms,
                    ].map((item) => (
                      <div key={item.title} className="py-3 first:pt-0 last:pb-0 space-y-1">
                        <p className="text-sm font-semibold text-[#241B15]">{item.title}</p>
                        <p className="text-xs text-[#6B584C] leading-relaxed">{item.detail}</p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="bg-[#FFFEFA] border border-[#E5DCCF] rounded-2xl p-6 space-y-2">
                  <h3 className="font-editorial text-base font-semibold text-[#241B15]">
                    小費制度與付款習慣
                  </h3>
                  <p className="text-xs text-[#59483D] leading-relaxed">
                    {toolkit.cultureGuide.tippingAndPayment}
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-[#FFFEFA] border border-[#E5DCCF] rounded-2xl p-12 text-center space-y-2">
              <p className="text-sm font-medium text-[#241B15]">尚未建立此目的地的文化禮俗介紹</p>
              <p className="text-xs text-[#6B584C]">點擊上方按鈕即可載入當地文化禁忌與生活規範。</p>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
