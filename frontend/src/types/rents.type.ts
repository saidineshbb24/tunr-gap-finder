// Shape of GET /properties/{code}/rents (decision D47). Monthly amounts in dollars; daily rent is monthly / days_per_month.
export type RentSource = "unit" | "type" | "default";

export interface UnitTypeRent {
  unit_type: string;
  units: number;
  /** null: the type uses the default rent. */
  monthly: number | null;
}

export interface UnitRent {
  unit_code: string;
  unit_type: string;
  bedrooms: number;
  /** The unit's own rent; null when it falls back to its type or the default. */
  monthly: number | null;
  effective_monthly: number;
  source: RentSource;
}

export interface RentsResponse {
  property_code: string;
  default_monthly: number;
  days_per_month: number;
  max_monthly: number;
  updated_at: string | null;
  types: UnitTypeRent[];
  units: UnitRent[];
}

export interface RentsUpdate {
  default_monthly: number;
  by_type: Record<string, number | null>;
}
