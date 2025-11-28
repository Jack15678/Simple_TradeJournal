
import  { type RawOrder, type Trade, TradeDirection, TradeResult } from '../types';

// --- Local Storage Keys ---
const SIZE_STORAGE_PREFIX = 'tj_contract_size_';
const SETUP_STORAGE_KEY = 'tj_available_setups';
const TRADES_STORAGE_KEY = 'tj_trade_history';

// --- Default Contract Specs (Acts as your base file) ---
const DEFAULT_CONTRACT_SPECS: Record<string, number> = {
  'MNQ': 2,
  'NQ': 20,
  'MES': 5,
  'ES': 50,
  'MCL': 100,
  'CL': 1000,
  'MGC': 10,
  'GC': 100,
  'MYM': 0.5,
  'YM': 5,
  'RTY': 50,
  'M2K': 5,
};

// --- Storage Helpers ---

export const getStoredMultiplier = (contract: string): number => {
  if (typeof window === 'undefined') return 1;
  
  // 1. Check user override in storage
  const stored = localStorage.getItem(`${SIZE_STORAGE_PREFIX}${contract}`);
  if (stored) return parseFloat(stored);

  // 2. Check known defaults (simulating a config file)
  // Handle root symbols (e.g. MNQZ5 -> MNQ)
  const rootSymbol = contract.replace(/[0-9ZHMU]+$/, ''); // Simple regex to strip futures expiration
  if (DEFAULT_CONTRACT_SPECS[contract]) return DEFAULT_CONTRACT_SPECS[contract];
  if (DEFAULT_CONTRACT_SPECS[rootSymbol]) return DEFAULT_CONTRACT_SPECS[rootSymbol];

  // 3. Fallback logic based on naming convention
  if (contract.startsWith('MNQ') || contract.startsWith('NQ')) return 20;
  
  return 1;
};

export const saveStoredMultiplier = (contract: string, size: number) => {
  if (typeof window === 'undefined') return;
  localStorage.setItem(`${SIZE_STORAGE_PREFIX}${contract}`, size.toString());
};

export const getStoredSetups = (): string[] => {
  if (typeof window === 'undefined') return [];
  const stored = localStorage.getItem(SETUP_STORAGE_KEY);
  return stored ? JSON.parse(stored) : ['Impulse', 'Reversal', 'Breakout', 'Range', 'News'];
};

export const saveStoredSetups = (setups: string[]) => {
  if (typeof window === 'undefined') return;
  localStorage.setItem(SETUP_STORAGE_KEY, JSON.stringify(setups));
};

// --- Trade Persistence ---

export const saveTradesToStorage = (trades: Trade[]) => {
  if (typeof window === 'undefined') return;
  // We need to verify we aren't saving empty array over good data accidentally, 
  // but for a single user app, direct overwrite is usually expected behavior 
  // when the user deletes everything.
  // Serialize dates back to strings is handled by JSON.stringify
  localStorage.setItem(TRADES_STORAGE_KEY, JSON.stringify(trades));
};

export const loadTradesFromStorage = (): Trade[] => {
  if (typeof window === 'undefined') return [];
  const stored = localStorage.getItem(TRADES_STORAGE_KEY);
  if (!stored) return [];

  try {
    const parsed = JSON.parse(stored);
    // Hydrate Date objects
    return parsed.map((t: any) => ({
      ...t,
      date: new Date(t.date),
      entryTime: new Date(t.entryTime),
      exitTime: new Date(t.exitTime)
    }));
  } catch (e) {
    console.error("Failed to parse trades from storage", e);
    return [];
  }
};

// --- JSON Backup System ---

export const exportDataToJSON = (trades: Trade[], setups: string[]) => {
  // Collect all contract sizes
  const contractSizes: Record<string, number> = {};
  // Loop through local storage to find all saved sizes
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key && key.startsWith(SIZE_STORAGE_PREFIX)) {
       const contract = key.replace(SIZE_STORAGE_PREFIX, '');
       const val = localStorage.getItem(key);
       if (val) contractSizes[contract] = parseFloat(val);
    }
  }

  const backupData = {
    version: 1,
    timestamp: new Date().toISOString(),
    trades,
    setups,
    contractSizes
  };

  const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(backupData, null, 2));
  const downloadAnchorNode = document.createElement('a');
  downloadAnchorNode.setAttribute("href", dataStr);
  downloadAnchorNode.setAttribute("download", `trade_journal_backup_${new Date().toISOString().slice(0,10)}.json`);
  document.body.appendChild(downloadAnchorNode);
  downloadAnchorNode.click();
  downloadAnchorNode.remove();
};

export const importDataFromJSON = async (file: File): Promise<{ trades: Trade[], setups: string[] }> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const text = e.target?.result as string;
        const data = JSON.parse(text);
        
        if (!data.trades || !Array.isArray(data.trades)) {
          throw new Error("Invalid backup file format");
        }

        // Restore Contract Sizes
        if (data.contractSizes) {
          Object.entries(data.contractSizes).forEach(([contract, size]) => {
             saveStoredMultiplier(contract, size as number);
          });
        }

        // Restore Setups
        let setups = getStoredSetups();
        if (data.setups && Array.isArray(data.setups)) {
           saveStoredSetups(data.setups);
           setups = data.setups;
        }

        // Hydrate Trades
        const trades = data.trades.map((t: any) => ({
          ...t,
          date: new Date(t.date),
          entryTime: new Date(t.entryTime),
          exitTime: new Date(t.exitTime)
        }));

        resolve({ trades, setups });
      } catch (err) {
        reject(err);
      }
    };
    reader.readAsText(file);
  });
};


// --- CSV Parsing ---

const parseNumber = (val: string): number => {
  if (!val) return 0;
  return parseFloat(val.replace(/,/g, ''));
};

const parseDate = (dateStr: string): Date => {
  return new Date(dateStr);
};

export const parseCSV = (csvContent: string): RawOrder[] => {
  const lines = csvContent.split(/\r?\n/);
  const orders: RawOrder[] = [];
  
  let headerIndex = -1;
  for (let i = 0; i < Math.min(lines.length, 10); i++) {
    if (lines[i].toUpperCase().includes('ORDER ID') && lines[i].toUpperCase().includes('FILLED QTY')) {
      headerIndex = i;
      break;
    }
  }

  if (headerIndex === -1) return [];

  const headers = lines[headerIndex].split(',').map(h => h.trim().toUpperCase());
  const colMap: Record<string, number> = {};
  headers.forEach((h, i) => colMap[h] = i);

  for (let i = headerIndex + 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    
    const cols = line.split(','); 
    const status = cols[colMap['STATUS']]?.trim();
    if (status !== 'Filled') continue;

    const timestampStr = cols[colMap['TIMESTAMP']]?.trim() || cols[colMap['FILL TIME']]?.trim();

    orders.push({
      orderId: cols[colMap['ORDER ID']]?.trim(),
      bs: cols[colMap['B/S']]?.trim() as 'Buy' | 'Sell',
      quantity: parseNumber(cols[colMap['QUANTITY']]),
      contract: cols[colMap['CONTRACT']]?.trim(),
      type: cols[colMap['TYPE']]?.trim(),
      limitPrice: parseNumber(cols[colMap['LIMIT PRICE']]),
      stopPrice: parseNumber(cols[colMap['STOP PRICE']]),
      status: status,
      filledQty: parseNumber(cols[colMap['FILLED QTY']]),
      avgFillPrice: parseNumber(cols[colMap['AVG FILL PRICE']]),
      timestamp: timestampStr,
      dateObj: parseDate(timestampStr),
    });
  }
  return orders.sort((a, b) => a.dateObj.getTime() - b.dateObj.getTime());
};

export const groupOrdersToTrades = (orders: RawOrder[]): Trade[] => {
  const trades: Trade[] = [];
  const openPositions: Record<string, RawOrder[]> = {}; 

  orders.forEach(order => {
    const key = order.contract;
    
    if (!openPositions[key]) {
      openPositions[key] = [];
    }

    const positionQueue = openPositions[key];
    let matched = false;

    for (let i = 0; i < positionQueue.length; i++) {
      const openOrder = positionQueue[i];
      const isOpposite = openOrder.bs !== order.bs;

      if (isOpposite) {
        positionQueue.splice(i, 1);
        matched = true;

        const isLong = openOrder.bs === 'Buy';
        const entryPrice = openOrder.avgFillPrice;
        const exitPrice = order.avgFillPrice;
        const qty = Math.min(openOrder.filledQty, order.filledQty);

        // Fetch multiplier (User Saved -> Default List -> 1)
        let multiplier = getStoredMultiplier(key);
        
        let rawPL = (exitPrice - entryPrice) * qty;
        if (!isLong) rawPL = rawPL * -1; 
        
        trades.push({
          id: `${openOrder.orderId}-${order.orderId}`,
          date: openOrder.dateObj, 
          contract: key,
          direction: isLong ? TradeDirection.LONG : TradeDirection.SHORT,
          positionSize: qty,
          entryPrice: entryPrice,
          exitPrice: exitPrice,
          pl: rawPL * multiplier,
          contractSize: multiplier,
          setup: ['Impulse'], 
          exitReason: 'Target Hit', 
          entryTime: openOrder.dateObj,
          exitTime: order.dateObj,
          riskAmount: 0,
          rrRatio: 0,
          isManual: false
        });
        break; 
      }
    }

    if (!matched) {
      positionQueue.push(order);
    }
  });

  return trades;
};
