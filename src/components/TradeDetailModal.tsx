
import React, { useState, useEffect } from 'react';
import { X, Save, Trash2, Plus, Calendar } from 'lucide-react';
import { type Trade, TradeDirection } from '../types';
import { saveStoredMultiplier } from '../utils/csvHelper';

interface Props {
  trade: Trade;
  isOpen: boolean;
  onClose: () => void;
  onSave: (updatedTrade: Trade) => void;
  onDelete: (tradeId: string) => void;
  availableSetups: string[];
  onAddSetup: (newSetup: string) => void;
  isNew?: boolean;
}

const TradeDetailModal: React.FC<Props> = ({ 
    trade, 
    isOpen, 
    onClose, 
    onSave, 
    onDelete, 
    availableSetups, 
    onAddSetup,
    isNew = false 
}) => {
  const [formData, setFormData] = useState<Trade>(trade);
  const [newSetupInput, setNewSetupInput] = useState('');
  
  // Local state for date/time strings to handle editing
  const [dateStr, setDateStr] = useState('');
  const [timeStr, setTimeStr] = useState('');

  useEffect(() => {
    setFormData(trade);
    if (trade.date) {
        setDateStr(trade.date.toISOString().split('T')[0]);
        // entryTime might not be set for new manual trades correctly if only date passed
        const t = trade.entryTime || new Date();
        setTimeStr(t.toTimeString().slice(0, 5));
    }
  }, [trade]);

  if (!isOpen) return null;

  const handleChange = (field: keyof Trade, value: any) => {
    setFormData(prev => {
        let updated = { ...prev, [field]: value };
        
        // Auto-recalculate P/L if any affecting factor changes
        if (['contractSize', 'entryPrice', 'exitPrice', 'positionSize'].includes(field)) {
            const entry = field === 'entryPrice' ? parseFloat(value) : prev.entryPrice;
            const exit = field === 'exitPrice' ? parseFloat(value) : prev.exitPrice;
            const size = field === 'positionSize' ? parseFloat(value) : prev.positionSize;
            const multiplier = field === 'contractSize' ? parseFloat(value) : prev.contractSize;

            if (!isNaN(entry) && !isNaN(exit) && !isNaN(size) && !isNaN(multiplier)) {
                let diff = exit - entry;
                if (prev.direction === TradeDirection.SHORT) {
                    diff = entry - exit;
                }
                updated.pl = diff * size * multiplier;
            }
        }
        
        if (field === 'direction') {
            const direction = value as TradeDirection;
            const diff = direction === TradeDirection.LONG ? prev.exitPrice - prev.entryPrice : prev.entryPrice - prev.exitPrice;
            updated.pl = diff * prev.positionSize * prev.contractSize;
        }

        return updated;
    });
  };

  const handleDateChange = (type: 'date' | 'time', val: string) => {
      if (type === 'date') setDateStr(val);
      if (type === 'time') setTimeStr(val);

      // Construct new Date objects
      // Use dateStr from state unless it's being updated right now
      const dStr = type === 'date' ? val : dateStr;
      const tStr = type === 'time' ? val : timeStr;

      const d = new Date(dStr);
      const [hours, minutes] = tStr.split(':').map(Number);
      
      // Need to handle timezone offset so date doesn't shift when creating object
      // Simple hack: set hours on the created date object
      d.setHours(hours || 0, minutes || 0);
      
      setFormData(prev => ({
          ...prev,
          date: d,
          entryTime: d,
          exitTime: d // Simplified: Move exit time to same as entry for manual edits unless specified
      }));
  };

  const toggleSetup = (setup: string) => {
      const current = formData.setup || [];
      const exists = current.includes(setup);
      let newSetups;
      if (exists) {
          newSetups = current.filter(s => s !== setup);
      } else {
          newSetups = [...current, setup];
      }
      handleChange('setup', newSetups);
  };

  const handleAddNewSetup = () => {
      if (!newSetupInput.trim()) return;
      onAddSetup(newSetupInput.trim());
      toggleSetup(newSetupInput.trim()); // Auto-select it
      setNewSetupInput('');
  };

  const handleSaveInternal = () => {
    // Save the contract multiplier preference for future imports
    if (formData.contract) {
        saveStoredMultiplier(formData.contract, formData.contractSize);
    }
    onSave(formData);
  };

  const handleDelete = () => {
      if (confirm('Are you sure you want to delete this trade?')) {
          onDelete(formData.id);
      }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] overflow-y-auto flex flex-col">
        
        {/* Header */}
        <div className="flex justify-between items-center p-6 border-b border-gray-100">
            <div>
                <h2 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
                    {isNew ? 'New Manual Trade' : 'Edit Trade'}
                    {!isNew && <span className="text-gray-400 text-lg font-normal">#{formData.id.slice(0,8)}</span>}
                </h2>
                
                {/* Date Editor */}
                <div className="flex items-center gap-2 mt-1">
                    {formData.isManual ? (
                        <div className="flex gap-2">
                            <input 
                                type="date" 
                                value={dateStr}
                                onChange={(e) => handleDateChange('date', e.target.value)}
                                className="text-sm bg-gray-50 border border-gray-200 rounded px-2 py-1"
                            />
                            <input 
                                type="time" 
                                value={timeStr}
                                onChange={(e) => handleDateChange('time', e.target.value)}
                                className="text-sm bg-gray-50 border border-gray-200 rounded px-2 py-1"
                            />
                        </div>
                    ) : (
                        <p className="text-sm text-gray-500 flex items-center gap-1">
                            <Calendar className="w-3 h-3" />
                            {formData.date.toLocaleDateString()} • {formData.entryTime.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                        </p>
                    )}
                </div>
            </div>
            <button onClick={onClose} className="p-2 hover:bg-gray-100 rounded-full transition">
                <X className="w-6 h-6 text-gray-500" />
            </button>
        </div>

        {/* Body */}
        <div className="p-6 grid grid-cols-1 lg:grid-cols-3 gap-8">
            
            {/* Left Column: Core Data */}
            <div className="space-y-6">
                <div className="p-4 bg-gray-50 rounded-xl border border-gray-200">
                    <div className="flex justify-between items-center mb-4 gap-2">
                        {/* Direction Toggle */}
                        <div className="flex bg-white rounded-lg p-1 border border-gray-200 shadow-sm">
                            <button 
                                onClick={() => handleChange('direction', TradeDirection.LONG)}
                                className={`px-3 py-1 rounded text-xs font-bold uppercase transition ${formData.direction === TradeDirection.LONG ? 'bg-green-100 text-green-700' : 'text-gray-400 hover:bg-gray-50'}`}
                            >
                                Long
                            </button>
                            <button 
                                onClick={() => handleChange('direction', TradeDirection.SHORT)}
                                className={`px-3 py-1 rounded text-xs font-bold uppercase transition ${formData.direction === TradeDirection.SHORT ? 'bg-red-100 text-red-700' : 'text-gray-400 hover:bg-gray-50'}`}
                            >
                                Short
                            </button>
                        </div>

                        {/* Contract Input */}
                        <input 
                            type="text"
                            value={formData.contract}
                            onChange={(e) => handleChange('contract', e.target.value.toUpperCase())}
                            placeholder="SYMBOL"
                            className="w-24 text-right font-mono font-bold text-gray-700 bg-transparent border-b border-dashed border-gray-300 focus:border-primary outline-none"
                        />
                    </div>

                    <div className="space-y-3">
                        <div className="flex justify-between text-sm items-center">
                            <span className="text-gray-500">Entry Price</span>
                            <input 
                                type="number" 
                                value={formData.entryPrice}
                                onChange={(e) => handleChange('entryPrice', parseFloat(e.target.value))}
                                className="w-24 text-right bg-white border border-gray-200 rounded px-1 py-0.5 text-sm"
                            />
                        </div>
                        <div className="flex justify-between text-sm items-center">
                            <span className="text-gray-500">Exit Price</span>
                             <input 
                                type="number" 
                                value={formData.exitPrice}
                                onChange={(e) => handleChange('exitPrice', parseFloat(e.target.value))}
                                className="w-24 text-right bg-white border border-gray-200 rounded px-1 py-0.5 text-sm"
                            />
                        </div>
                        <div className="flex justify-between text-sm items-center">
                            <span className="text-gray-500">Size (Qty)</span>
                            <input 
                                type="number" 
                                value={formData.positionSize}
                                onChange={(e) => handleChange('positionSize', parseFloat(e.target.value))}
                                className="w-24 text-right bg-white border border-gray-200 rounded px-1 py-0.5 text-sm"
                            />
                        </div>
                         <div className="pt-3 border-t border-gray-200 flex justify-between items-center">
                            <span className="text-gray-600 font-semibold">Net P/L</span>
                            <span className={`text-xl font-bold ${formData.pl >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                                ${formData.pl.toFixed(2)}
                            </span>
                        </div>
                    </div>
                </div>

                {/* Contract Size Override */}
                <div>
                     <label className="block text-xs font-medium text-gray-500 mb-1">Contract Multiplier</label>
                     <div className="flex gap-2">
                        <input 
                            type="number" 
                            value={formData.contractSize}
                            onChange={(e) => handleChange('contractSize', parseFloat(e.target.value))}
                            className="flex-1 bg-white border border-gray-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-primary focus:border-transparent outline-none transition"
                        />
                     </div>
                     <p className="text-[10px] text-indigo-500 mt-1 flex items-center gap-1">
                        <Save className="w-3 h-3" />
                        Autosaves as default for {formData.contract || 'this pair'}
                     </p>
                </div>
            </div>

            {/* Middle Column: User Inputs */}
            <div className="space-y-5">
                <div>
                    <label className="block text-xs font-medium text-gray-500 mb-2">Setups (Multi-select)</label>
                    <div className="flex flex-wrap gap-2 mb-2">
                        {availableSetups.map(setup => {
                            const isSelected = (formData.setup || []).includes(setup);
                            return (
                                <button
                                    key={setup}
                                    onClick={() => toggleSetup(setup)}
                                    className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors ${
                                        isSelected 
                                            ? 'bg-indigo-100 border-indigo-200 text-indigo-700' 
                                            : 'bg-white border-gray-200 text-gray-600 hover:border-gray-300'
                                    }`}
                                >
                                    {setup}
                                </button>
                            );
                        })}
                    </div>
                    {/* Add new setup input */}
                    <div className="flex gap-2">
                        <input 
                            type="text" 
                            value={newSetupInput}
                            onChange={(e) => setNewSetupInput(e.target.value)}
                            onKeyDown={(e) => e.key === 'Enter' && handleAddNewSetup()}
                            placeholder="Add new setup tag..."
                            className="flex-1 bg-white border border-gray-200 rounded px-2 py-1 text-xs outline-none focus:border-primary"
                        />
                        <button 
                            onClick={handleAddNewSetup}
                            disabled={!newSetupInput.trim()}
                            className="p-1 bg-gray-100 hover:bg-gray-200 rounded text-gray-600 disabled:opacity-50"
                        >
                            <Plus className="w-4 h-4" />
                        </button>
                    </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                    <div>
                        <label className="block text-xs font-medium text-gray-500 mb-1">Take Profit (TP)</label>
                        <input 
                            type="number" 
                            value={formData.tp || ''}
                            onChange={(e) => handleChange('tp', parseFloat(e.target.value))}
                            className="w-full bg-white border border-gray-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-primary outline-none"
                            placeholder="Price"
                        />
                    </div>
                    <div>
                        <label className="block text-xs font-medium text-gray-500 mb-1">Stop Loss (SL)</label>
                        <input 
                            type="number" 
                            value={formData.sl || ''}
                            onChange={(e) => handleChange('sl', parseFloat(e.target.value))}
                            className="w-full bg-white border border-gray-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-primary outline-none"
                            placeholder="Price"
                        />
                    </div>
                </div>

                <div>
                    <label className="block text-xs font-medium text-gray-500 mb-1">Exit Reason</label>
                    <input 
                        type="text" 
                        value={formData.exitReason}
                        onChange={(e) => handleChange('exitReason', e.target.value)}
                        className="w-full bg-white border border-gray-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-primary outline-none"
                    />
                </div>
                
                <div>
                     <label className="block text-xs font-medium text-gray-500 mb-1">Notes</label>
                     <textarea 
                        value={formData.notes || ''}
                        onChange={(e) => handleChange('notes', e.target.value)}
                        className="w-full bg-white border border-gray-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-primary outline-none h-20 resize-none"
                        placeholder="What were you thinking?"
                     />
                </div>
            </div>

            {/* Right Column: Screenshot */}
            <div className="space-y-6">
                <div>
                    <label className="block text-xs font-medium text-gray-500 mb-1">Screenshot URL</label>
                    <input 
                        type="text" 
                        value={formData.screenshot || ''}
                        onChange={(e) => handleChange('screenshot', e.target.value)}
                        className="w-full bg-white border border-gray-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-primary outline-none"
                        placeholder="https://..."
                    />
                    {formData.screenshot && (
                        <div className="mt-2 rounded-lg overflow-hidden border border-gray-200 h-32 relative bg-gray-50">
                            <img src={formData.screenshot} alt="Trade setup" className="w-full h-full object-cover" />
                        </div>
                    )}
                </div>
            </div>
        </div>

        {/* Footer */}
        <div className="p-6 border-t border-gray-100 bg-gray-50 flex justify-between rounded-b-2xl">
            { !isNew ? (
                <button onClick={handleDelete} className="px-4 py-2 text-sm font-medium text-red-500 hover:bg-red-50 rounded-lg transition flex items-center gap-2">
                    <Trash2 className="w-4 h-4" /> Delete
                </button>
            ) : <div></div> }
            
            <div className="flex gap-3">
                <button onClick={onClose} className="px-6 py-2 text-sm font-medium text-gray-600 hover:text-gray-800 transition">Cancel</button>
                <button onClick={handleSaveInternal} className="px-6 py-2 bg-primary hover:bg-indigo-700 text-white text-sm font-medium rounded-lg shadow-lg shadow-indigo-200 transition flex items-center gap-2">
                    <Save className="w-4 h-4" /> Save Trade
                </button>
            </div>
        </div>

      </div>
    </div>
  );
};

export default TradeDetailModal;
