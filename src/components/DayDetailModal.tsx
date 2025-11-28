
import React from 'react';
import { X, Plus, Clock, DollarSign, BarChart2 } from 'lucide-react';
import type { Trade, CalendarDayStats } from '../types';

interface Props {
  dayStats: CalendarDayStats | null;
  date: Date;
  isOpen: boolean;
  onClose: () => void;
  onEditTrade: (trade: Trade) => void;
  onAddTrade: (date: Date) => void;
}

const DayDetailModal: React.FC<Props> = ({ dayStats, date, isOpen, onClose, onEditTrade, onAddTrade }) => {
  if (!isOpen) return null;

  const trades = dayStats?.trades || [];
  const totalPL = dayStats?.dailyPL || 0;
  const winRate = dayStats?.winRate ? (dayStats.winRate * 100).toFixed(0) : '0';

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-end sm:justify-center bg-black bg-opacity-30 backdrop-blur-sm sm:p-4">
      <div className="bg-white h-full sm:h-auto sm:min-h-[500px] w-full sm:max-w-2xl sm:rounded-2xl shadow-2xl flex flex-col animate-slide-in-right sm:animate-fade-in-up">
        
        {/* Header */}
        <div className="flex justify-between items-center p-6 border-b border-gray-100">
          <div>
            <h2 className="text-2xl font-bold text-gray-800">
              {date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}
            </h2>
            <div className="flex gap-4 mt-2 text-sm">
                <span className={`font-bold ${totalPL >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                    {totalPL >= 0 ? '+' : ''}${totalPL.toLocaleString()}
                </span>
                <span className="text-gray-400">|</span>
                <span className="text-gray-600">{trades.length} Trades</span>
                <span className="text-gray-400">|</span>
                <span className="text-gray-600">{winRate}% Win Rate</span>
            </div>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-gray-100 rounded-full transition">
            <X className="w-6 h-6 text-gray-500" />
          </button>
        </div>

        {/* Trade List */}
        <div className="flex-1 overflow-y-auto p-4 bg-gray-50">
            {trades.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-gray-400 pb-10">
                    <BarChart2 className="w-12 h-12 mb-2 opacity-20" />
                    <p>No trades recorded for this day.</p>
                </div>
            ) : (
                <div className="space-y-3">
                    {trades.map((trade) => (
                        <div 
                            key={trade.id} 
                            onClick={() => onEditTrade(trade)}
                            className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm hover:shadow-md transition cursor-pointer flex items-center justify-between group"
                        >
                            <div className="flex items-center gap-4">
                                <div className={`w-1 h-12 rounded-full ${trade.pl >= 0 ? 'bg-green-400' : 'bg-red-400'}`}></div>
                                <div>
                                    <div className="flex items-center gap-2 mb-1">
                                        <span className="font-bold text-gray-700">{trade.contract}</span>
                                        <span className={`text-[10px] px-2 py-0.5 rounded-full uppercase font-bold tracking-wide ${trade.direction === 'Long' ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>
                                            {trade.direction}
                                        </span>
                                    </div>
                                    <div className="flex items-center gap-3 text-xs text-gray-500">
                                        <span className="flex items-center gap-1">
                                            <Clock className="w-3 h-3" />
                                            {trade.entryTime.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                                        </span>
                                        <span>Size: {trade.positionSize}</span>
                                        <div className="flex gap-1">
                                            {trade.setup.map(s => (
                                                <span key={s} className="bg-gray-100 px-1.5 rounded text-gray-500">{s}</span>
                                            ))}
                                        </div>
                                    </div>
                                </div>
                            </div>
                            
                            <div className="text-right">
                                <div className={`text-lg font-bold ${trade.pl >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                                    {trade.pl >= 0 ? '+' : ''}${trade.pl.toFixed(0)}
                                </div>
                                <div className="text-xs text-gray-400 group-hover:text-primary transition">Click to edit</div>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>

        {/* Footer Action */}
        <div className="p-4 border-t border-gray-100 bg-white sm:rounded-b-2xl">
            <button 
                onClick={() => onAddTrade(date)}
                className="w-full py-3 bg-primary hover:bg-indigo-700 text-white rounded-xl font-semibold shadow-lg shadow-indigo-200 transition flex items-center justify-center gap-2"
            >
                <Plus className="w-5 h-5" />
                Add Manual Trade
            </button>
        </div>

      </div>
    </div>
  );
};

export default DayDetailModal;
