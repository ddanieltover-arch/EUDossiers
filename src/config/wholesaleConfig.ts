import { Category } from '../types';

export interface WholesaleTierRule {
  id: string;
  label: string;
  minQty: number;
  maxQty: number | null; // null = infinity
  discountPercent: number; // e.g. 10 = 10% off
  badge?: string;
}

export type TierCountingMode = 'wholeCart' | 'perCategory' | 'perProduct';

export interface WholesaleProductOverride {
  excluded?: boolean;
  tiers?: WholesaleTierRule[];
  /** Optional fixed unit price in EUR cents for a minimum quantity */
  fixedTierPricesCents?: Array<{ minQty: number; unitPriceCents: number }>;
  /** Optional known cost in EUR cents for margin floor calibration */
  costCents?: number;
}

export interface WholesaleConfig {
  enabled: boolean;
  globalMoq: number;
  tierCountingMode: TierCountingMode;
  stackWithSale: boolean;
  stackWithCoupons: boolean;
  minMarginFloorPercent: number;
  /** Default estimated cost ratio (e.g. 0.55 = 55% of retail) when unit cost is not stored */
  defaultAssumedCostRatio: number;
  freeShippingFromTierId: string | null;
  tiers: WholesaleTierRule[];
  categoryRules: Partial<Record<Category, WholesaleTierRule[]>>;
  productOverrides: Record<string, WholesaleProductOverride>;
  excludedProductIds: string[];
  invoice: {
    enabled: boolean;
    prefix: string;
    validityDays: number;
    paperSize: 'a4' | 'letter';
    showImages: boolean;
    showSku: boolean;
    allowSpreadsheetExport: boolean;
    emailCopyToStoreDefault: boolean;
    rateLimitPerHour: number;
    retentionDays: number;
    taxOrRegNumber: string;
    bankInstructions: string;
    termsText: string;
  };
}

export const DEFAULT_WHOLESALE_TIERS: WholesaleTierRule[] = [
  { id: 'retail', label: 'Retail', minQty: 1, maxQty: 5, discountPercent: 0 },
  { id: 'bulk-1', label: 'Bulk 1', minQty: 6, maxQty: 11, discountPercent: 10 },
  { id: 'bulk-2', label: 'Bulk 2', minQty: 12, maxQty: 24, discountPercent: 15, badge: 'Most popular' },
  { id: 'bulk-3', label: 'Bulk 3', minQty: 25, maxQty: 49, discountPercent: 20 },
  { id: 'bulk-4', label: 'Bulk 4', minQty: 50, maxQty: 99, discountPercent: 25 },
  { id: 'bulk-5', label: 'Bulk 5', minQty: 100, maxQty: null, discountPercent: 30, badge: 'Best value' },
];

export const DEFAULT_WHOLESALE_CONFIG: WholesaleConfig = {
  enabled: true,
  globalMoq: 6,
  tierCountingMode: 'wholeCart',
  stackWithSale: false,
  stackWithCoupons: false,
  minMarginFloorPercent: 10,
  defaultAssumedCostRatio: 0.55,
  freeShippingFromTierId: 'bulk-3',
  tiers: DEFAULT_WHOLESALE_TIERS,
  categoryRules: {},
  productOverrides: {},
  excludedProductIds: [],
  invoice: {
    enabled: true,
    prefix: 'PI',
    validityDays: 7,
    paperSize: 'a4',
    showImages: false,
    showSku: true,
    allowSpreadsheetExport: true,
    emailCopyToStoreDefault: false,
    rateLimitPerHour: 3,
    retentionDays: 90,
    taxOrRegNumber: '',
    bankInstructions: '',
    termsText:
      'This Proforma Invoice is a price quotation and order summary — it is not a receipt or tax invoice. Prices are valid until the stated expiry date and remain subject to stock availability at checkout.',
  },
};
