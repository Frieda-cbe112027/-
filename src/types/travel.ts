export type CurrencyCode =
  | 'TWD'
  | 'JPY'
  | 'USD'
  | 'EUR'
  | 'KRW'
  | 'THB'
  | 'HKD'
  | 'SGD'
  | 'GBP'
  | 'CNY';

export type SpotCategory =
  | 'attraction'
  | 'restaurant'
  | 'snack'
  | 'shopping'
  | 'transport'
  | 'hotel';

export type ExpenseCategory =
  | 'food'
  | 'transport'
  | 'tickets'
  | 'shopping'
  | 'accommodation'
  | 'other';

export interface ItineraryStop {
  id: string;
  timeSlot: string;
  name: string;
  category: SpotCategory;
  description: string;
  address: string;
  openingHours: string;
  rating: number;
  reviewCountLabel: string;
  popularityLabel: string;
  popularityScore: number;
  estimatedCost: number;
  transitFromPrev: string;
  transitDuration: string;
  transitCost: number;
  highlightTip: string;
}

export interface DayPlan {
  dayNumber: number;
  date: string;
  theme: string;
  routeSummary: string;
  stops: ItineraryStop[];
  dailyEstimatedCost: {
    transport: number;
    food: number;
    attractions: number;
    shopping: number;
    accommodation: number;
    total: number;
  };
}

export interface AccommodationOption {
  name: string;
  area: string;
  pricePerNight: number;
  totalNightsCost: number;
  rating: number;
  address: string;
  checkInOutHours: string;
  popularityLabel: string;
  reason: string;
}

export interface TransportGuide {
  recommendedPass: string;
  airportTransfer: string;
  localTips: string;
  estimatedTotalTransportCost: number;
}

export interface TripPlanInput {
  destination: string;
  budget: number;
  currency: CurrencyCode;
  startDate: string;
  days: number;
  travelers: number;
  pace: 'relaxed' | 'balanced' | 'packed';
  preferences: string[];
  notes: string;
}

export interface TripPlan {
  id: string;
  title: string;
  destination: string;
  currency: CurrencyCode;
  totalBudget: number;
  startDate: string;
  daysCount: number;
  travelers: number;
  pace: 'relaxed' | 'balanced' | 'packed';
  preferences: string[];
  summary: string;
  bestSeasonTip: string;
  totalEstimatedCost: {
    transport: number;
    food: number;
    attractions: number;
    shopping: number;
    accommodation: number;
    grandTotal: number;
  };
  transportGuide: TransportGuide;
  accommodations: AccommodationOption[];
  days: DayPlan[];
  createdAt: string;
  updatedAt?: string;
}

export interface ExpenseRecord {
  id: string;
  tripId: string;
  title: string;
  amount: number;
  currency: CurrencyCode;
  exchangeRateToTrip: number;
  convertedAmount: number;
  category: ExpenseCategory;
  dayNumber: number;
  date: string;
  paymentMethod: 'cash' | 'card' | 'mobile';
  note: string;
  createdAt: string;
}

export interface SpotVerificationResult {
  summary: string;
  sources: { title: string; uri: string }[];
}

export type ReplanReason = 'rain' | 'closed' | 'mood' | 'tired' | 'custom';

export interface PackingItem {
  id: string;
  name: string;
  category: 'documents' | 'clothing' | 'electronics' | 'toiletries' | 'activity';
  quantity: string;
  reason: string;
  essential: boolean;
}

export interface PackingListData {
  weatherSummary: string;
  items: PackingItem[];
}

export interface HiddenGem {
  id: string;
  name: string;
  category: SpotCategory;
  area: string;
  vibe: string;
  crowdLevel: string;
  bestTime: string;
  address: string;
  openingHours: string;
  rating: number;
  whySpecial: string;
  transitTip: string;
  estimatedCost: number;
}

export interface LanguagePhrase {
  id: string;
  scenario: 'dining' | 'transit' | 'shopping' | 'emergency';
  meaning: string;
  localText: string;
  pronunciation: string;
  speechLang: string;
  usageNote: string;
}

export interface LanguageGuideData {
  languageName: string;
  speechLang: string;
  quickTip: string;
  phrases: LanguagePhrase[];
}

export interface CultureItem {
  title: string;
  detail: string;
  severity?: 'avoid' | 'respect' | 'tip';
}

export interface CultureGuideData {
  overview: string;
  seasonalContext: string;
  taboos: CultureItem[];
  diningEtiquette: CultureItem[];
  dailyCustoms: CultureItem[];
  tippingAndPayment: string;
}

export interface TripToolkit {
  tripId: string;
  packingList?: PackingListData;
  checkedPackingIds: string[];
  customPackingItems: PackingItem[];
  hiddenGems?: HiddenGem[];
  languageGuide?: LanguageGuideData;
  cultureGuide?: CultureGuideData;
  updatedAt: string;
}

