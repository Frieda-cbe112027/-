import { CurrencyCode } from '../types/travel';

export interface CurrencyMeta {
  code: CurrencyCode;
  name: string;
  symbol: string;
  rateToUSD: number;
  decimals: number;
}

export const SUPPORTED_CURRENCIES: CurrencyMeta[] = [
  { code: 'TWD', name: '新台幣', symbol: 'NT$', rateToUSD: 32.1, decimals: 0 },
  { code: 'JPY', name: '日圓', symbol: '¥', rateToUSD: 152.5, decimals: 0 },
  { code: 'USD', name: '美元', symbol: '$', rateToUSD: 1.0, decimals: 2 },
  { code: 'EUR', name: '歐元', symbol: '€', rateToUSD: 0.94, decimals: 2 },
  { code: 'KRW', name: '韓元', symbol: '₩', rateToUSD: 1395, decimals: 0 },
  { code: 'THB', name: '泰銖', symbol: '฿', rateToUSD: 34.4, decimals: 0 },
  { code: 'HKD', name: '港幣', symbol: 'HK$', rateToUSD: 7.78, decimals: 0 },
  { code: 'SGD', name: '新加坡幣', symbol: 'S$', rateToUSD: 1.34, decimals: 2 },
  { code: 'GBP', name: '英鎊', symbol: '£', rateToUSD: 0.79, decimals: 2 },
  { code: 'CNY', name: '人民幣', symbol: '¥', rateToUSD: 7.24, decimals: 0 },
];

export function getCurrencyMeta(code: CurrencyCode): CurrencyMeta {
  return SUPPORTED_CURRENCIES.find((c) => c.code === code) ?? SUPPORTED_CURRENCIES[0];
}

export function getExchangeRate(from: CurrencyCode, to: CurrencyCode): number {
  if (from === to) return 1;
  const fromMeta = getCurrencyMeta(from);
  const toMeta = getCurrencyMeta(to);
  return Number((toMeta.rateToUSD / fromMeta.rateToUSD).toFixed(6));
}

export function formatMoney(amount: number, code: CurrencyCode): string {
  const meta = getCurrencyMeta(code);
  const rounded = meta.decimals === 0 ? Math.round(amount) : Number(amount.toFixed(meta.decimals));
  return `${meta.symbol}${rounded.toLocaleString('en-US', {
    minimumFractionDigits: meta.decimals,
    maximumFractionDigits: meta.decimals,
  })}`;
}
