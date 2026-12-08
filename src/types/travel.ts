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
