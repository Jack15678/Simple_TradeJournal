
import React, { useState, useMemo, useEffect } from 'react';
import { Upload, ChevronLeft, ChevronRight, FileText, Plus, Download } from 'lucide-react';
import { groupOrdersToTrades, parseCSV, getStoredSetups, saveStoredSetups, getStoredMultiplier, loadTradesFromStorage, saveTradesToStorage, exportDataToJSON, importDataFromJSON } from './utils/csvHelper';
import type { Trade, CalendarDayStats, WeeklyStats} from './types';
import  {TradeDirection } from './types';
import TradeDetailModal from './components/TradeDetailModal';
import DayDetailModal from './components/DayDetailModal';

const DAYS_OF_WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function App() {
  const [trades, setTrades] = useState<Trade[]>([]);
  const [currentDate, setCurrentDate] = useState(new Date(2025, 3, 1)); // April 2025 default
  const [availableSetups, setAvailableSetups] = useState<string[]>([]);
  
  // Modal States
  const [selectedTrade, setSelectedTrade] = useState<Trade | null>(null);
  const [isTradeModalOpen, setIsTradeModalOpen] = useState(false);
  const [isNewTradeMode, setIsNewTradeMode] = useState(false);
  
  const [selectedDayDate, setSelectedDayDate] = useState<Date | null>(null);
  const [isDayModalOpen, setIsDayModalOpen] = useState(false);

  const [isLoaded, setIsLoaded] = useState(false);

  // --- Persistence Effects ---

  // 1. Load data on startup
  useEffect(() => {
      const storedSetups = getStoredSetups();
      setAvailableSetups(storedSetups);
      
      const storedTrades = loadTradesFromStorage();
      if (storedTrades.length > 0) {
          setTrades(storedTrades);
          // Auto-navigate to the month of the last trade
          const lastTrade = storedTrades[storedTrades.length - 1];
          if (lastTrade && lastTrade.date) {
              const d = new Date(lastTrade.date);
              d.setDate(1); // Set to beginning of month
              setCurrentDate(d);
          }
      }
      setIsLoaded(true);
  }, []);

  // 2. Save data whenever trades change (Debounced slightly ideally, but direct for now)
  useEffect(() => {
      if (isLoaded) {
          saveTradesToStorage(trades);
      }
  }, [trades, isLoaded]);

  const handleAddSetup = (newSetup: string) => {
      if (!availableSetups.includes(newSetup)) {
          const updated = [...availableSetups, newSetup];
          setAvailableSetups(updated);
          saveStoredSetups(updated);
      }
  };

  // --- Trade Handlers ---

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      const text = e.target?.result as string;
      const rawOrders = parseCSV(text);
      const matchedTrades = groupOrdersToTrades(rawOrders);
      setTrades(prev => {
         // Prevent duplicates based on ID
         const existingIds = new Set(prev.map(t => t.id));
         const newUnique = matchedTrades.filter(t => !existingIds.has(t.id));
         // Sorting handles chronological order mostly, but let's just append and rely on calendar
         return [...prev, ...newUnique];
      });
      // Set calendar to month of first imported trade
      if (matchedTrades.length > 0) {
          const d = new Date(matchedTrades[0].date);
          d.setDate(1);
          setCurrentDate(d);
      }
    };
    reader.readAsText(file);
    // Reset input
    event.target.value = '';
  };

  const handleBackup = () => {
      exportDataToJSON(trades, availableSetups);
  };

  const handleRestore = (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      if (!file) return;

      if (confirm("Restoring from backup will merge or overwrite data. Continue?")) {
        importDataFromJSON(file).then(({ trades: newTrades, setups: newSetups }) => {
            setAvailableSetups(newSetups);
            // Deduplicate merge
            setTrades(prev => {
                const existingIds = new Set(prev.map(t => t.id));
                const uniqueNew = newTrades.filter(t => !existingIds.has(t.id));
                return [...prev, ...uniqueNew];
            });
            alert("Data restored successfully!");
        }).catch(err => {
            alert("Failed to import data: " + err.message);
        });
      }
      event.target.value = '';
  };

  const handleTradeClick = (trade: Trade) => {
    setSelectedTrade(trade);
    setIsNewTradeMode(false);
    setIsTradeModalOpen(true);
  };

  const handleDayClick = (date: Date) => {
      setSelectedDayDate(date);
      setIsDayModalOpen(true);
  }

  const handleManualAddTrade = (date: Date) => {
      // Create a skeleton trade
      const newTrade: Trade = {
          id: '', // Will be generated on save
          date: date,
          entryTime: date,
          exitTime: date,
          contract: 'MNQ',
          direction: TradeDirection.LONG,
          positionSize: 1,
          entryPrice: 0,
          exitPrice: 0,
          pl: 0,
          contractSize: getStoredMultiplier('MNQ') || 2, 
          setup: [],
          exitReason: '',
          isManual: true,
      };
      setSelectedTrade(newTrade);
      setIsNewTradeMode(true);
      setIsTradeModalOpen(true);
      setIsDayModalOpen(false);
  };

  const handleSaveTrade = (updatedTrade: Trade) => {
    if (isNewTradeMode) {
        updatedTrade.id = `manual-${Date.now()}`;
        setTrades(prev => [...prev, updatedTrade]);
    } else {
        setTrades(prev => prev.map(t => t.id === updatedTrade.id ? updatedTrade : t));
    }
    setIsTradeModalOpen(false);
  };

  const handleDeleteTrade = (tradeId: string) => {
      setTrades(prev => prev.filter(t => t.id !== tradeId));
      setIsTradeModalOpen(false);
  };

  // --- Derived Stats ---

  const tradesByDate = useMemo(() => {
    const map: Record<string, CalendarDayStats> = {};
    trades.forEach(trade => {
      const key = trade.date.toDateString();
      if (!map[key]) {
        map[key] = {
          date: trade.date,
          trades: [],
          dailyPL: 0,
          winRate: 0,
          tradeCount: 0
        };
      }
      map[key].trades.push(trade);
      map[key].dailyPL += trade.pl;
      map[key].tradeCount += 1;
    });
    return map;
  }, [trades]);

  const monthStats = useMemo(() => {
    let totalPL = 0;
    let winCount = 0;
    let totalCount = 0;
    
    trades.forEach(t => {
        // Filter by current month
        if (t.date.getMonth() === currentDate.getMonth() && t.date.getFullYear() === currentDate.getFullYear()) {
            totalPL += t.pl;
            totalCount++;
            if (t.pl > 0) winCount++;
        }
    });

    return { totalPL, totalCount, winRate: totalCount > 0 ? winCount / totalCount : 0 };
  }, [trades, currentDate]);

  // --- Calendar Grid ---
  
  const calendarRows = useMemo(() => {
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();
    
    const startOfMonth = new Date(year, month, 1);
    const endOfMonth = new Date(year, month + 1, 0);
    
    const startDate = new Date(startOfMonth);
    startDate.setDate(startDate.getDate() - startDate.getDay());

    const endDate = new Date(endOfMonth);
    endDate.setDate(endDate.getDate() + (6 - endDate.getDay()));

    const rows: { days: Date[], stats: WeeklyStats, trades: Trade[] }[] = [];
    
    let currentDay = new Date(startDate);
    
    while (currentDay <= endDate) {
      const weekDays: Date[] = [];
      const weekTrades: Trade[] = [];
      let weekPL = 0;
      let wins = 0;
      let count = 0;
      let best = -Infinity;
      let worst = Infinity;

      for (let i = 0; i < 7; i++) {
        const d = new Date(currentDay);
        weekDays.push(d);
        
        const dayStats = tradesByDate[d.toDateString()];
        if (dayStats) {
            weekTrades.push(...dayStats.trades);
            weekPL += dayStats.dailyPL;
            count += dayStats.tradeCount;
            dayStats.trades.forEach(t => {
                if (t.pl > 0) wins++;
                if (t.pl > best) best = t.pl;
                if (t.pl < worst) worst = t.pl;
            });
        }
        currentDay.setDate(currentDay.getDate() + 1);
      }

      const stats: WeeklyStats = {
          weekNumber: rows.length + 1,
          startDate: weekDays[0],
          endDate: weekDays[6],
          totalPL: weekPL,
          tradeCount: count,
          winRate: count > 0 ? wins / count : 0,
          bestTrade: best === -Infinity ? 0 : best,
          worstTrade: worst === Infinity ? 0 : worst
      };

      rows.push({ days: weekDays, stats, trades: weekTrades });
    }

    return rows;
  }, [currentDate, tradesByDate]);


  // --- Render Helpers ---

  const renderDayCell = (day: Date, isCurrentMonth: boolean) => {
    const dayKey = day.toDateString();
    const stats = tradesByDate[dayKey];
    const isToday = new Date().toDateString() === dayKey;

    return (
      <div 
        key={dayKey} 
        onClick={() => handleDayClick(day)}
        className={`relative group min-h-[140px] p-2 bg-white rounded-lg border transition-all duration-200 hover:shadow-md flex flex-col cursor-pointer ${isToday ? 'border-primary ring-1 ring-primary' : isCurrentMonth ? 'border-gray-100 hover:border-indigo-200' : 'border-transparent bg-gray-50/30'}`}
      >
        <div className="flex justify-between items-start mb-1">
            <span className={`text-xs font-semibold ${isToday ? 'text-primary' : isCurrentMonth ? 'text-gray-500' : 'text-gray-300'}`}>
                {day.getDate()}
            </span>
            {stats?.tradeCount > 0 && (
                <span className="text-[9px] bg-gray-100 text-gray-500 px-1 py-0.5 rounded flex items-center gap-0.5">
                    <FileText className="w-2.5 h-2.5" />
                    {stats.tradeCount}
                </span>
            )}
        </div>

        {stats && isCurrentMonth ? (
             <div className="flex flex-col h-full justify-between pb-1">
                <div className={`py-1.5 px-2 rounded text-center mb-1 ${stats.dailyPL >= 0 ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>
                    <div className="text-sm font-bold leading-tight">${Math.abs(stats.dailyPL).toLocaleString()}</div>
                </div>
                
                <div className="space-y-0.5 overflow-hidden">
                    {stats.trades.slice(0, 3).map((trade, i) => (
                        <div 
                            key={i} 
                            onClick={(e) => {
                                e.stopPropagation();
                                handleTradeClick(trade);
                            }}
                            className="flex justify-between items-center text-[9px] cursor-pointer hover:bg-gray-100 px-1 py-0.5 rounded transition"
                        >
                            <span className="font-mono text-gray-500 truncate max-w-[40px]">{trade.contract}</span>
                            <span className={trade.pl >= 0 ? 'text-green-600' : 'text-red-600'}>
                                {trade.pl >= 0 ? '+' : ''}{Math.round(trade.pl)}
                            </span>
                        </div>
                    ))}
                    {stats.tradeCount > 3 && (
                        <div className="text-[8px] text-center text-gray-300">+{stats.tradeCount - 3} more</div>
                    )}
                </div>
            </div>
        ) : (
             isCurrentMonth && (
                <div className="h-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                    <div className="w-8 h-8 rounded-full bg-indigo-50 text-indigo-400 flex items-center justify-center">
                        <Plus className="w-5 h-5" />
                    </div>
                </div>
             )
        )}
      </div>
    );
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <header className="bg-white border-b border-gray-200 sticky top-0 z-30 shadow-sm">
        <div className="max-w-[1800px] mx-auto px-4 h-16 flex items-center justify-between">
            <div className="flex items-center gap-6">
                <div className="flex items-center gap-2">
                    <div className="w-8 h-8 bg-gradient-to-tr from-primary to-secondary rounded-lg flex items-center justify-center text-white font-bold shadow-md shadow-indigo-200">
                        TJ
                    </div>
                    <h1 className="font-bold text-gray-800 text-lg tracking-tight hidden sm:block">TradeJournal</h1>
                </div>
                
                <div className="h-6 w-px bg-gray-200 mx-2 hidden sm:block"></div>

                <div className="flex items-center gap-2 bg-gray-50 rounded-lg p-1 border border-gray-200">
                    <button onClick={() => setCurrentDate(new Date(currentDate.setMonth(currentDate.getMonth() - 1)))} className="p-1 hover:bg-white hover:shadow-sm rounded-md transition text-gray-500"><ChevronLeft className="w-4 h-4"/></button>
                    <span className="w-32 text-center text-sm font-semibold text-gray-700 select-none">
                        {currentDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
                    </span>
                    <button onClick={() => setCurrentDate(new Date(currentDate.setMonth(currentDate.getMonth() + 1)))} className="p-1 hover:bg-white hover:shadow-sm rounded-md transition text-gray-500"><ChevronRight className="w-4 h-4"/></button>
                </div>
            </div>

            <div className="flex items-center gap-4">
                <div className="hidden md:flex items-center gap-8 mr-6 bg-white border border-gray-100 px-4 py-1.5 rounded-full shadow-sm">
                    <div className="text-right flex items-center gap-3">
                        <span className="text-[10px] text-gray-400 uppercase font-bold tracking-wider">Net P/L</span>
                        <span className={`text-sm font-bold ${monthStats.totalPL >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                            ${monthStats.totalPL.toLocaleString()}
                        </span>
                    </div>
                    <div className="w-px h-4 bg-gray-200"></div>
                    <div className="text-right flex items-center gap-3">
                         <span className="text-[10px] text-gray-400 uppercase font-bold tracking-wider">Win Rate</span>
                         <span className="text-sm font-bold text-gray-700">{(monthStats.winRate * 100).toFixed(1)}%</span>
                    </div>
                </div>
                
                {/* Action Buttons */}
                <div className="flex gap-2">
                    {/* Backup/Restore */}
                    <div className="flex rounded-lg border border-gray-200 bg-white overflow-hidden shadow-sm">
                        <button 
                            onClick={handleBackup}
                            title="Backup Data to JSON"
                            className="px-3 py-2 text-gray-600 hover:bg-gray-50 hover:text-primary transition border-r border-gray-100"
                        >
                            <Download className="w-4 h-4" />
                        </button>
                        <label 
                            title="Restore Data from JSON"
                            className="px-3 py-2 text-gray-600 hover:bg-gray-50 hover:text-primary transition cursor-pointer"
                        >
                            <Upload className="w-4 h-4" />
                            <input type="file" accept=".json" className="hidden" onChange={handleRestore} />
                        </label>
                    </div>

                    <label className="cursor-pointer bg-primary hover:bg-indigo-600 text-white px-4 py-2 rounded-lg text-sm font-medium transition shadow-lg shadow-indigo-100 flex items-center gap-2">
                        <FileText className="w-4 h-4" />
                        <span className="hidden sm:inline">Import Broker CSV</span>
                        <input type="file" accept=".csv" className="hidden" onChange={handleFileUpload} />
                    </label>
                </div>
            </div>
        </div>
      </header>

      <main className="flex-1 max-w-[1800px] mx-auto w-full p-4 sm:p-6 overflow-x-auto">
        <div className="min-w-[1000px]">
            <div className="grid grid-cols-8 gap-4 mb-4">
                {DAYS_OF_WEEK.map(day => (
                    <div key={day} className="text-xs font-medium text-gray-400 uppercase tracking-wider text-center">{day}</div>
                ))}
                <div className="text-xs font-bold text-indigo-500 uppercase tracking-wider text-center">Weekly Summary</div>
            </div>

            <div className="flex flex-col gap-4">
                {calendarRows.map((row, rowIndex) => (
                    <div key={rowIndex} className="grid grid-cols-8 gap-4">
                        {row.days.map((day) => renderDayCell(day, day.getMonth() === currentDate.getMonth()))}
                        
                        <div className="min-h-[140px] p-3 rounded-lg border border-indigo-50 bg-indigo-50/30 flex flex-col justify-between">
                             <div>
                                <div className="flex justify-between items-center mb-2">
                                    <span className="text-xs font-bold text-indigo-900 uppercase tracking-wide">Week {row.stats.weekNumber}</span>
                                    <span className={`text-sm font-bold ${row.stats.totalPL >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                                        {row.stats.totalPL >= 0 ? '+' : ''}${row.stats.totalPL.toLocaleString()}
                                    </span>
                                </div>
                                <div className="text-[10px] text-indigo-800 space-y-1">
                                    <div className="flex justify-between">
                                        <span>Trades</span>
                                        <span className="font-mono">{row.stats.tradeCount}</span>
                                    </div>
                                    <div className="flex justify-between">
                                        <span>Best</span>
                                        <span className="font-mono text-green-600">${row.stats.bestTrade.toFixed(0)}</span>
                                    </div>
                                     <div className="flex justify-between">
                                        <span>Worst</span>
                                        <span className="font-mono text-red-600">${row.stats.worstTrade.toFixed(0)}</span>
                                    </div>
                                </div>
                             </div>
                        </div>
                    </div>
                ))}
            </div>
        </div>
      </main>

      {/* Modals */}
      {selectedTrade && (
          <TradeDetailModal 
            trade={selectedTrade}
            isOpen={isTradeModalOpen}
            onClose={() => setIsTradeModalOpen(false)}
            onSave={handleSaveTrade}
            onDelete={handleDeleteTrade}
            availableSetups={availableSetups}
            onAddSetup={handleAddSetup}
            isNew={isNewTradeMode}
          />
      )}

      {selectedDayDate && (
          <DayDetailModal 
            date={selectedDayDate}
            dayStats={tradesByDate[selectedDayDate.toDateString()] || null}
            isOpen={isDayModalOpen}
            onClose={() => setIsDayModalOpen(false)}
            onEditTrade={handleTradeClick}
            onAddTrade={handleManualAddTrade}
          />
      )}

    </div>
  );
}
