import 'dotenv/config';
import express from 'express';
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

async function startServer() {
  const PORT = Number(process.env.PORT) || 3000;

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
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

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SolisVoyage server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
