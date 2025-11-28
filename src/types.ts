
export enum TradeDirection {
  LONG = 'Long',
  SHORT = 'Short',
}

export enum TradeResult {
  WIN = 'Win',
  LOSS = 'Loss',
  BE = 'Break Even',
}

export interface RawOrder {
  orderId: string;
  bs: 'Buy' | 'Sell';
  quantity: number;
  contract: string;
  type: string;
  limitPrice?: number;
  stopPrice?: number;
  status: string;
  filledQty: number;
  avgFillPrice: number;
  timestamp: string; // The raw string from CSV
  fillTime?: string;
  dateObj: Date;
}

export interface Trade {
  id: string;
  date: Date;
  contract: string; // "Contract Pairs"
  direction: TradeDirection;
  positionSize: number; // QTY
  entryPrice: number;
  exitPrice: number;
  pl: number; // P/L
  
  // User Editable Fields with Defaults
  setup: string[]; // Changed to array for multi-select
  exitReason: string;
  contractSize: number; // For P/L multiplier calculation
  tp?: number;
  sl?: number;
  riskAmount?: number; // Calculated or manual
  rrRatio?: number; // Calculated
  screenshot?: string;
  notes?: string;
  
  // Metadata for grouping
  entryTime: Date;
  exitTime: Date;
  isManual?: boolean; // Flag to allow date editing
}

export interface SetupTag {
  id: string;
  label: string;
  color: string;
}

export interface CalendarDayStats {
  date: Date;
  trades: Trade[];
  dailyPL: number;
  winRate: number;
  tradeCount: number;
}

export interface WeeklyStats {
  weekNumber: number;
  startDate: Date;
  endDate: Date;
  totalPL: number;
  tradeCount: number;
  winRate: number;
  bestTrade: number;
  worstTrade: number;
}
