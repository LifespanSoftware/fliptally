export const PLATFORMS = ["VINTED", "EBAY", "DEPOP", "OTHER"] as const;
export type Platform = (typeof PLATFORMS)[number];

export const REASONS = ["RESALE", "CLEAR_OUT"] as const;
export type Reason = (typeof REASONS)[number];

export function isPlatform(value: string): value is Platform {
  return (PLATFORMS as readonly string[]).includes(value);
}

export function isReason(value: string): value is Reason {
  return (REASONS as readonly string[]).includes(value);
}

/** Plain-JSON shape of a Sale, safe to pass from a server component to a client component. */
export interface SaleDTO {
  id: string;
  itemName: string;
  platform: string;
  reason: string;
  soldFor: number;
  paidFor: number;
  fees: number;
  dateSold: string;
  /** Only filled in where the photo is shown (the edit screen); lists just get hasPhoto. */
  photoUrl: string | null;
  hasPhoto: boolean;
  notes: string | null;
}

export function toSaleDTO(sale: {
  id: string;
  itemName: string;
  platform: string;
  reason: string;
  soldFor: number;
  paidFor: number;
  fees: number;
  dateSold: Date | string;
  photoUrl: string | null;
  notes: string | null;
}, opts: { includePhoto?: boolean } = {}): SaleDTO {
  return {
    id: sale.id,
    itemName: sale.itemName,
    platform: sale.platform,
    reason: sale.reason,
    soldFor: sale.soldFor,
    paidFor: sale.paidFor,
    fees: sale.fees,
    notes: sale.notes,
    dateSold: new Date(sale.dateSold).toISOString(),
    hasPhoto: Boolean(sale.photoUrl),
    photoUrl: opts.includePhoto ? sale.photoUrl : null,
  };
}
