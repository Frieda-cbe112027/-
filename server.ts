import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '1mb' }));

function getAiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('尚未設定 GEMINI_API_KEY，請先在 AI Studio Secrets 面板確認金鑰設定。');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isTransientError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err);
  const status = (err as { status?: number })?.status;
  return (
    status === 503 ||
    status === 500 ||
    status === 429 ||
    raw.includes('"code":503') ||
    raw.includes('UNAVAILABLE') ||
    raw.includes('high demand') ||
    raw.includes('RESOURCE_EXHAUSTED')
  );
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  const statusCode = (err as { status?: number })?.status;

  if (
    statusCode === 503 ||
    raw.includes('"code":503') ||
    raw.includes('UNAVAILABLE') ||
    raw.includes('high demand')
  ) {
    return {
      status: 503,
      message: 'AI 模型目前湧入大量請求（暫時性尖峰負載），已自動重試但仍忙碌中，請稍候 10 至 20 秒後再點擊生成。',
    };
  }
  if (statusCode === 429 || raw.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message: 'API 請求額度暫時已達上限，請稍候片刻再試，或在 Settings > Secrets 確認金鑰方案。',
    };
  }
  if (
    statusCode === 400 ||
    statusCode === 403 ||
    raw.includes('API_KEY_INVALID') ||
    raw.includes('PERMISSION_DENIED')
  ) {
    return {
      status: 403,
      message: 'API 金鑰權限無效或尚未啟用，請於 AI Studio Settings > Secrets 面板檢查 GEMINI_API_KEY。',
    };
  }
  return {
    status: 500,
    message: raw || '規劃行程時發生未預期錯誤，請稍後再試。',
  };
}

async function generateContentWithRetry(
  ai: GoogleGenAI,
  buildParams: (model: string, useThinkingConfig: boolean) => Parameters<GoogleGenAI['models']['generateContent']>[0]
) {
  const attempts: { model: string; useThinking: boolean; delayMs: number }[] = [
    { model: 'gemini-4-hydrogen', useThinking: true, delayMs: 0 },
    { model: 'gemini-4-hydrogen', useThinking: true, delayMs: 1200 },
    { model: 'gemini-3.1-flash-lite', useThinking: false, delayMs: 2200 },
  ];

  let lastError: unknown;
  for (const attempt of attempts) {
    if (attempt.delayMs > 0) {
      await sleep(attempt.delayMs);
    }
    try {
      return await ai.models.generateContent(buildParams(attempt.model, attempt.useThinking));
    } catch (err) {
      lastError = err;
      if (!isTransientError(err)) {
        throw err;
      }
      console.warn(`Transient error on ${attempt.model}, retrying...`, err instanceof Error ? err.message : err);
    }
  }
  throw lastError;
}

const tripPlanSchema = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING, description: '具雜誌感的繁體中文旅遊企劃標題' },
    destination: { type: Type.STRING },
    summary: { type: Type.STRING, description: '簡明扼要的旅程特色總結（2至3句）' },
    bestSeasonTip: { type: Type.STRING, description: '出發日期對應的氣候穿搭與旅遊提醒' },
    totalEstimatedCost: {
      type: Type.OBJECT,
      properties: {
        transport: { type: Type.NUMBER },
        food: { type: Type.NUMBER },
        attractions: { type: Type.NUMBER },
        shopping: { type: Type.NUMBER },
        accommodation: { type: Type.NUMBER },
        grandTotal: { type: Type.NUMBER },
      },
      required: ['transport', 'food', 'attractions', 'shopping', 'accommodation', 'grandTotal'],
    },
    transportGuide: {
      type: Type.OBJECT,
      properties: {
        recommendedPass: { type: Type.STRING },
        airportTransfer: { type: Type.STRING },
        localTips: { type: Type.STRING },
        estimatedTotalTransportCost: { type: Type.NUMBER },
      },
      required: ['recommendedPass', 'airportTransfer', 'localTips', 'estimatedTotalTransportCost'],
    },
    accommodations: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          area: { type: Type.STRING },
          pricePerNight: { type: Type.NUMBER },
          totalNightsCost: { type: Type.NUMBER },
          rating: { type: Type.NUMBER },
          address: { type: Type.STRING },
          checkInOutHours: { type: Type.STRING },
          popularityLabel: { type: Type.STRING },
          reason: { type: Type.STRING },
        },
        required: [
          'name',
          'area',
          'pricePerNight',
          'totalNightsCost',
          'rating',
          'address',
          'checkInOutHours',
          'popularityLabel',
          'reason',
        ],
      },
    },
    days: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          dayNumber: { type: Type.INTEGER },
          date: { type: Type.STRING },
          theme: { type: Type.STRING },
          routeSummary: { type: Type.STRING, description: '例如：清水寺 → 二年坂 → 祇園花見小路 → 先斗町' },
          stops: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                id: { type: Type.STRING },
                timeSlot: { type: Type.STRING },
                name: { type: Type.STRING },
                category: {
                  type: Type.STRING,
                  description: '必須為 attraction, restaurant, snack, shopping, transport, hotel 之一',
                },
                description: { type: Type.STRING },
                address: { type: Type.STRING, description: '完整街道地址或精確地標地址' },
                openingHours: { type: Type.STRING, description: '營業時間，例如 09:00–18:00（週三公休）' },
                rating: { type: Type.NUMBER, description: '評價分數 1.0 至 5.0' },
                reviewCountLabel: { type: Type.STRING, description: '例如 4,200+ 則評價' },
                popularityLabel: { type: Type.STRING, description: '例如：極高人氣、排隊名店、在地私藏、必訪地標' },
                popularityScore: { type: Type.INTEGER, description: '1 至 100 的熱門程度指數' },
                estimatedCost: { type: Type.NUMBER },
                transitFromPrev: { type: Type.STRING, description: '從上一站過來的交通方式，第一站填寫出發準備' },
                transitDuration: { type: Type.STRING, description: '預估移動時間，例如 步行 8 分鐘 / 地鐵 15 分鐘' },
                transitCost: { type: Type.NUMBER },
                highlightTip: { type: Type.STRING, description: '推薦必點餐點、最佳拍攝時間或省錢預約技巧' },
              },
              required: [
                'id',
                'timeSlot',
                'name',
                'category',
                'description',
                'address',
                'openingHours',
                'rating',
                'reviewCountLabel',
                'popularityLabel',
                'popularityScore',
                'estimatedCost',
                'transitFromPrev',
                'transitDuration',
                'transitCost',
                'highlightTip',
              ],
            },
          },
          dailyEstimatedCost: {
            type: Type.OBJECT,
            properties: {
              transport: { type: Type.NUMBER },
              food: { type: Type.NUMBER },
              attractions: { type: Type.NUMBER },
              shopping: { type: Type.NUMBER },
              accommodation: { type: Type.NUMBER },
              total: { type: Type.NUMBER },
            },
            required: ['transport', 'food', 'attractions', 'shopping', 'accommodation', 'total'],
          },
        },
        required: ['dayNumber', 'date', 'theme', 'routeSummary', 'stops', 'dailyEstimatedCost'],
      },
    },
  },
  required: [
    'title',
    'destination',
    'summary',
    'bestSeasonTip',
    'totalEstimatedCost',
    'transportGuide',
    'accommodations',
    'days',
  ],
};

app.post('/api/plan-trip', async (req, res) => {
  try {
    const {
      destination,
      budget,
      currency,
      startDate,
      days,
      travelers,
      pace,
      preferences,
      notes,
    } = req.body ?? {};

    if (!destination || typeof destination !== 'string' || !destination.trim()) {
      return res.status(400).json({ error: '請輸入旅遊目的地。' });
    }
    const numDays = Math.min(Math.max(Number(days) || 3, 1), 14);
    const numBudget = Math.max(Number(budget) || 0, 1);
    const numTravelers = Math.min(Math.max(Number(travelers) || 1, 1), 20);
    const prefList = Array.isArray(preferences) && preferences.length > 0
      ? preferences.join('、')
      : '美食、文化古蹟、自然景觀';

    const paceLabel =
      pace === 'relaxed' ? '悠閒慢旅（每日 3-4 站，不趕行程）' :
      pace === 'packed' ? '深度充實（每日 5-6 站，最大化體驗）' :
      '均衡適中（每日 4-5 站，動線順暢）';

    const ai = getAiClient();
    const prompt = `請為旅客規劃一份極具實用性、動線順暢且符合預算的旅遊探索計畫：
- 旅遊目的地：${destination.trim()}
- 總預算：${numBudget} ${currency || 'TWD'}（共 ${numTravelers} 位同行者的總花費或主要行程預算，請於總計與每日花費中明確對應此幣別 ${currency || 'TWD'}）
- 出發日期：${startDate || '近期'}
- 旅遊天數：${numDays} 天
- 節奏偏好：${paceLabel}
- 旅遊偏好標籤：${prefList}
- 補充需求：${typeof notes === 'string' && notes.trim() ? notes.trim() : '無特殊補充'}

嚴格要求：
1. 所有金額必須以 ${currency || 'TWD'} 計算，且各日花費加總與 totalEstimatedCost.grandTotal 必須邏輯一致，並盡量貼合或控制在 ${numBudget} ${currency || 'TWD'} 預算內。
2. 每日行程（共 ${numDays} 天）必須安排真實存在、地理動線順暢的景點、餐廳與在地小吃，避免折返跑；每站需包含 category（attraction/restaurant/snack/shopping/transport/hotel 中擇一，且每天至少包含餐廳或在地小吃）。
3. 每個景點、餐廳或小吃都必須提供具體真實的地址（address）、營業時間（openingHours）、評價分數（rating，如 4.6）、評價規模（reviewCountLabel）、熱門程度標籤（popularityLabel）與熱門指數（popularityScore，1-100）。
4. 住宿建議提供 2 至 3 間符合預算與區域便利性的實際旅宿，含地址、入退房時間、每晚與總晚數預估費用。
5. 請使用流暢自然的繁體中文（台灣常用旅遊詞彙）回覆，地名可適當保留當地原名以利導航搜尋。`;

    const response = await generateContentWithRetry(ai, (model, useThinkingConfig) => ({
      model,
      contents: prompt,
      config: {
        systemInstruction:
          '你是資深旅遊路線策展人與預算精算師。你只輸出嚴格符合 JSON Schema 的結構化資料，所有地址、營業時間、交通接駁與預算數字都必須合理且彼此加總一致。',
        responseMimeType: 'application/json',
        responseSchema: tripPlanSchema,
        ...(useThinkingConfig ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
      },
    }));

    const rawText = (response.text ?? '').trim();
    if (!rawText) {
      return res.status(502).json({ error: 'AI 未回傳有效行程內容，請稍後再試。' });
    }

    const parsed = JSON.parse(rawText);
    const plan = {
      ...parsed,
      id: `trip_${Date.now()}`,
      currency: currency || 'TWD',
      totalBudget: numBudget,
      startDate: startDate || new Date().toISOString().slice(0, 10),
      daysCount: numDays,
      travelers: numTravelers,
      pace: pace || 'balanced',
      preferences: Array.isArray(preferences) ? preferences : [],
      createdAt: new Date().toISOString(),
    };

    return res.json({ plan });
  } catch (err: unknown) {
    console.error('Error in /api/plan-trip:', err);
    const { status, message } = formatGeminiError(err);
    return res.status(status).json({ error: message });
  }
});

app.post('/api/spot-insights', async (req, res) => {
  try {
    const { spotName, destination, address } = req.body ?? {};
    if (!spotName || typeof spotName !== 'string') {
      return res.status(400).json({ error: '缺少景點或店家名稱。' });
    }

    const ai = getAiClient();
    const response = await generateContentWithRetry(ai, (model, useThinkingConfig) => ({
      model,
      contents: `請查詢「${spotName}」（位於 ${destination || ''}，參考地址：${address || ''}）的最新公開旅遊資訊，請以繁體中文簡潔整理：
1. 確認地址與交通出口資訊
2. 最新營業時間與公休日提醒
3. 網路評價重點與排隊／熱門時段建議（約 120 字內）`,
      config: {
        tools: [{ googleSearch: {} }],
        ...(useThinkingConfig ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
      },
    }));

    const groundingChunks =
      response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
    const sources: { title: string; uri: string }[] = [];
    for (const chunk of groundingChunks) {
      if (chunk.web?.uri) {
        sources.push({
          title: chunk.web.title || chunk.web.uri,
          uri: chunk.web.uri,
        });
      }
    }

    return res.json({
      summary: (response.text ?? '').trim() || '暫無額外搜尋摘要。',
      sources: sources.slice(0, 5),
    });
  } catch (err: unknown) {
    console.error('Error in /api/spot-insights:', err);
    const { status, message } = formatGeminiError(err);
    return res.status(status).json({ error: message });
  }
});

app.post('/api/replan-day', async (req, res) => {
  try {
    const { plan, dayNumber, reason, targetStopName, customNote } = req.body ?? {};
    if (!plan || !dayNumber) {
      return res.status(400).json({ error: '缺少行程資料或天數。' });
    }
    const targetDay = Array.isArray(plan.days)
      ? plan.days.find((d: { dayNumber: number }) => d.dayNumber === Number(dayNumber))
      : null;
    if (!targetDay) {
      return res.status(404).json({ error: '找不到指定的日程。' });
    }

    const reasonGuide: Record<string, string> = {
      rain: '當地臨時下雨，請將戶外露天景點改為室內博物館、有頂棚商店街／市場、百貨選物、室內茶屋或地道室內餐廳，確保不淋雨且行程順暢。',
      closed: `指定地點「${targetStopName || '部分景點'}」臨時公休或無法入場，請替換成鄰近區域營業中的優質替代景點或特色店家。`,
      mood: `旅客臨時不想去「${targetStopName || '原本安排的地點'}」，希望換成風格不同但交通順路的亮點體驗。`,
      tired: '旅客目前步行疲累，希望大幅減少走路與爬坡距離，改為輕鬆愜意的咖啡館、短程接駁或舒緩步調安排。',
      custom: `請依照旅客臨時需求調整行程：${customNote || '彈性優化當日動線'}`,
    };

    const ai = getAiClient();
    const response = await generateContentWithRetry(ai, (model, useThinkingConfig) => ({
      model,
      contents: `旅客目前正在「${plan.destination}」旅遊（計價幣別：${plan.currency}），需要即時調整 Day ${targetDay.dayNumber}（${targetDay.date}）的行程。

原始 Day ${targetDay.dayNumber} 行程：
${JSON.stringify(targetDay)}

調整原因：${reasonGuide[reason] || reasonGuide.custom}
${targetStopName ? `優先處理或替換站點：${targetStopName}` : ''}
${customNote ? `旅客額外說明：${customNote}` : ''}

要求：
1. 保持 dayNumber=${targetDay.dayNumber}、date="${targetDay.date}"，並回傳完整調整後的當日行程（包含 theme, routeSummary, stops, dailyEstimatedCost）與一句 adjustmentSummary 說明改了什麼。
2. 每個 stop 都必須有真實地址、營業時間、評價分數(1-5)、熱門程度與合理金額（幣別 ${plan.currency}）。
3. 盡量沿用未受影響且順路的站點，或替換為同區順路選項，避免全城折返。`,
      config: {
        systemInstruction: '你是即時應變的資深旅遊導遊，根據天氣、公休與旅客狀態迅速重排順暢且真實可行的單日行程。',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            adjustmentSummary: { type: Type.STRING },
            day: tripPlanSchema.properties.days.items,
          },
          required: ['adjustmentSummary', 'day'],
        },
        ...(useThinkingConfig ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
      },
    }));

    const parsed = JSON.parse((response.text ?? '{}').trim());
    return res.json(parsed);
  } catch (err: unknown) {
    console.error('Error in /api/replan-day:', err);
    const { status, message } = formatGeminiError(err);
    return res.status(status).json({ error: message });
  }
});

app.post('/api/packing-list', async (req, res) => {
  try {
    const { destination, startDate, daysCount, travelers, preferences, stopsSummary } = req.body ?? {};
    if (!destination) {
      return res.status(400).json({ error: '缺少目的地資訊。' });
    }

    const ai = getAiClient();
    const response = await generateContentWithRetry(ai, (model, useThinkingConfig) => ({
      model,
      contents: `請根據以下旅遊條件，為旅客產生一份實用、精準的智慧行李清單：
- 目的地：${destination}
- 出發日期：${startDate || '近期'}
- 天數與人數：${daysCount || 4} 天，${travelers || 1} 人
- 旅遊偏好：${Array.isArray(preferences) ? preferences.join('、') : '一般觀光'}
- 已規劃重點行程：${stopsSummary || '城市觀光與美食探索'}

請先提供該時期當地的氣候穿搭建議（weatherSummary），再列出 12 至 16 項分門別類的行李項目，category 必須為 documents, clothing, electronics, toiletries, activity 之一。`,
      config: {
        systemInstruction: '你是細心的旅遊打包顧問，會考量當地季節氣溫、雨季與行程活動（如爬山、溫泉、寺廟脫鞋、海邊、轉接頭規格）列出精準清單。',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            weatherSummary: { type: Type.STRING },
            items: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  name: { type: Type.STRING },
                  category: { type: Type.STRING },
                  quantity: { type: Type.STRING },
                  reason: { type: Type.STRING },
                  essential: { type: Type.BOOLEAN },
                },
                required: ['id', 'name', 'category', 'quantity', 'reason', 'essential'],
              },
            },
          },
          required: ['weatherSummary', 'items'],
        },
        ...(useThinkingConfig ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
      },
    }));

    const parsed = JSON.parse((response.text ?? '{}').trim());
    return res.json(parsed);
  } catch (err: unknown) {
    console.error('Error in /api/packing-list:', err);
    const { status, message } = formatGeminiError(err);
    return res.status(status).json({ error: message });
  }
});

app.post('/api/hidden-gems', async (req, res) => {
  try {
    const { destination, currency, preferences, existingNames, vibeFilter } = req.body ?? {};
    if (!destination) {
      return res.status(400).json({ error: '缺少目的地資訊。' });
    }

    const ai = getAiClient();
    const response = await generateContentWithRetry(ai, (model, useThinkingConfig) => ({
      model,
      contents: `請為前往「${destination}」的旅人挖掘 5 個較少觀光客知道、但在地口碑極佳的「秘境與特色小店」（嚴禁重複以下已安排地點：${Array.isArray(existingNames) ? existingNames.join('、') : '無'}）。
- 偏好方向：${Array.isArray(preferences) ? preferences.join('、') : '深度文化與美食'}
- 探索主題篩選：${vibeFilter || '綜合在地秘境（秘境自然、巷弄職人小店、私房觀景點、在地人食堂）'}
- 預估花費請以 ${currency || 'TWD'} 計價。
每個秘境需提供真實存在的地址、營業時間、評價分數、人潮程度（crowdLevel）、最佳造訪時段（bestTime）、秘境獨特亮點（whySpecial）與交通抵達建議（transitTip）。`,
      config: {
        systemInstruction: '你是熟悉各地巷弄的深度旅行編集，專門推薦觀光團不會去、卻讓旅人難忘的真實小眾秘境與職人小店。',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            gems: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  name: { type: Type.STRING },
                  category: { type: Type.STRING },
                  area: { type: Type.STRING },
                  vibe: { type: Type.STRING },
                  crowdLevel: { type: Type.STRING },
                  bestTime: { type: Type.STRING },
                  address: { type: Type.STRING },
                  openingHours: { type: Type.STRING },
                  rating: { type: Type.NUMBER },
                  whySpecial: { type: Type.STRING },
                  transitTip: { type: Type.STRING },
                  estimatedCost: { type: Type.NUMBER },
                },
                required: [
                  'id', 'name', 'category', 'area', 'vibe', 'crowdLevel',
                  'bestTime', 'address', 'openingHours', 'rating',
                  'whySpecial', 'transitTip', 'estimatedCost',
                ],
              },
            },
          },
          required: ['gems'],
        },
        ...(useThinkingConfig ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
      },
    }));

    const parsed = JSON.parse((response.text ?? '{}').trim());
    return res.json(parsed);
  } catch (err: unknown) {
    console.error('Error in /api/hidden-gems:', err);
    const { status, message } = formatGeminiError(err);
    return res.status(status).json({ error: message });
  }
});

app.post('/api/language-guide', async (req, res) => {
  try {
    const { destination } = req.body ?? {};
    if (!destination) {
      return res.status(400).json({ error: '缺少目的地資訊。' });
    }

    const ai = getAiClient();
    const response = await generateContentWithRetry(ai, (model, useThinkingConfig) => ({
      model,
      contents: `請為前往「${destination}」的台灣旅人整理一份實用的「在地語言學習與點餐會話指南」。
要求：
1. 識別當地主要語言名稱（languageName）與標準語音朗讀 BCP-47 代碼（speechLang，例如日語 ja-JP、韓語 ko-KR、泰語 th-TH、西班牙語 es-ES、法語 fr-FR、英語 en-US、台語/繁中 zh-TW）。
2. 提供 8 至 10 句高頻實戰會話，scenario 必須平均涵蓋 dining（點餐結帳）、transit（問路搭車）、shopping（購物退稅）、emergency（求助禮貌）。
3. 每句含中文意思（meaning）、當地原文（localText）、羅馬拼音＋親切中文諧音發音提示（pronunciation）與使用時機（usageNote）。`,
      config: {
        systemInstruction: '你是旅遊語言講師，專精把當地實用點餐、交通與禮貌句型用最容易開口的諧音與情境教給旅客。',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            languageName: { type: Type.STRING },
            speechLang: { type: Type.STRING },
            quickTip: { type: Type.STRING },
            phrases: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  scenario: { type: Type.STRING },
                  meaning: { type: Type.STRING },
                  localText: { type: Type.STRING },
                  pronunciation: { type: Type.STRING },
                  speechLang: { type: Type.STRING },
                  usageNote: { type: Type.STRING },
                },
                required: ['id', 'scenario', 'meaning', 'localText', 'pronunciation', 'speechLang', 'usageNote'],
              },
            },
          },
          required: ['languageName', 'speechLang', 'quickTip', 'phrases'],
        },
        ...(useThinkingConfig ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
      },
    }));

    const parsed = JSON.parse((response.text ?? '{}').trim());
    return res.json(parsed);
  } catch (err: unknown) {
    console.error('Error in /api/language-guide:', err);
    const { status, message } = formatGeminiError(err);
    return res.status(status).json({ error: message });
  }
});

app.post('/api/culture-guide', async (req, res) => {
  try {
    const { destination, startDate } = req.body ?? {};
    if (!destination) {
      return res.status(400).json({ error: '缺少目的地資訊。' });
    }

    const ai = getAiClient();
    const response = await generateContentWithRetry(ai, (model, useThinkingConfig) => ({
      model,
      contents: `請為前往「${destination}」（預計出發日：${startDate || '近期'}）的旅人整理一份深入且實用的「當地文化習俗、禮儀與旅遊禁忌指南」。
要求包含：
1. overview：當地文化氣質總覽（2-3句）
2. seasonalContext：出發月份附近的節慶、氣候生活習慣提醒
3. taboos：3 至 4 項「務必避免」的文化或法規禁忌（例如拍照限制、服裝、宗教或街頭規範），severity 填 "avoid"
4. diningEtiquette：2 至 3 項餐桌與餐廳點餐禮儀，severity 填 "respect" 或 "tip"
5. dailyCustoms：2 至 3 項日常互動、交通與公共空間習俗，severity 填 "respect" 或 "tip"
6. tippingAndPayment：明確說明當地小費文化、服務費與現金／刷卡普及度。`,
      config: {
        systemInstruction: '你是跨文化旅遊研究員，擅長用具體、不說教的方式告訴旅人如何在當地展現尊重並避免文化誤會。',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            overview: { type: Type.STRING },
            seasonalContext: { type: Type.STRING },
            taboos: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  detail: { type: Type.STRING },
                  severity: { type: Type.STRING },
                },
                required: ['title', 'detail', 'severity'],
              },
            },
            diningEtiquette: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  detail: { type: Type.STRING },
                  severity: { type: Type.STRING },
                },
                required: ['title', 'detail', 'severity'],
              },
            },
            dailyCustoms: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  detail: { type: Type.STRING },
                  severity: { type: Type.STRING },
                },
                required: ['title', 'detail', 'severity'],
              },
            },
            tippingAndPayment: { type: Type.STRING },
          },
          required: ['overview', 'seasonalContext', 'taboos', 'diningEtiquette', 'dailyCustoms', 'tippingAndPayment'],
        },
        ...(useThinkingConfig ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
      },
    }));

    const parsed = JSON.parse((response.text ?? '{}').trim());
    return res.json(parsed);
  } catch (err: unknown) {
    console.error('Error in /api/culture-guide:', err);
    const { status, message } = formatGeminiError(err);
    return res.status(status).json({ error: message });
  }
});

async function startServer() {
  const PORT = Number(process.env.PORT) || 3000;
  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const isHmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
        hmr: isHmrDisabled ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`SolisVoyage server running on http://0.0.0.0:${PORT}`);
  });
}


export default app;

// 本機開發時啟動 Express 伺服器。
// 在 Vercel 上則由 Serverless Function 接管請求。
if (!process.env.VERCEL) {
  startServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}

