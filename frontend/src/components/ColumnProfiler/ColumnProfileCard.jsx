import { useState } from 'react';
import { Calendar, Hash, Type, Check, CheckSquare, Square, Save } from 'lucide-react';
import clsx from 'clsx';

const DATA_TYPES = [
  { value: 'string', label: 'String (Text)', icon: Type },
  { value: 'integer', label: 'Integer (Int64)', icon: Hash },
  { value: 'float', label: 'Float / Double', icon: Hash },
  { value: 'boolean', label: 'Boolean', icon: Check },
  { value: 'date', label: 'Date', icon: Calendar },
  { value: 'timestamp', label: 'Timestamp (DateTime)', icon: Calendar },
];

const COMMON_DATE_FORMATS = [
  'yyyy-MM-dd',
  'dd/MM/yyyy',
  'MM/dd/yyyy',
  'yyyy-MM-dd HH:mm:ss',
  'yyyyMMdd',
  'dd-MMM-yyyy',
];

export default function ColumnProfileCard({ profile, onUpdate, isUpdating }) {
  const [selectedType, setSelectedType] = useState(profile.user_type || profile.inferred_type || 'string');
  const [dateFormat, setDateFormat] = useState(profile.date_format || 'yyyy-MM-dd');
  const [isSelected, setIsSelected] = useState(profile.is_selected ?? true);
  const [isSaved, setIsSaved] = useState(false);

  const hasChanges =
    selectedType !== (profile.user_type || profile.inferred_type) ||
    dateFormat !== (profile.date_format || 'yyyy-MM-dd') ||
    isSelected !== profile.is_selected;

  const handleSave = async () => {
    await onUpdate(profile.column_name, {
      user_type: selectedType,
      date_format: selectedType.includes('date') || selectedType.includes('timestamp') ? dateFormat : null,
      is_selected: isSelected,
    });
    setIsSaved(true);
    setTimeout(() => setIsSaved(false), 2000);
  };

  const handleToggleSelect = async () => {
    const nextVal = !isSelected;
    setIsSelected(nextVal);
    await onUpdate(profile.column_name, { is_selected: nextVal });
  };

  const isDateTime = selectedType === 'date' || selectedType === 'timestamp';

  return (
    <div
      className={clsx(
        'bg-white border rounded-lg p-4 transition-all duration-150',
        isSelected ? 'border-slate-200 shadow-sm' : 'border-slate-200/60 bg-slate-50/50 opacity-75'
      )}
    >
      {/* Header: Column Name & Selection */}
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={handleToggleSelect}
            className="text-slate-500 hover:text-blue-600 transition-colors"
            title={isSelected ? 'Deselect column' : 'Select column'}
          >
            {isSelected ? (
              <CheckSquare size={18} className="text-blue-600" />
            ) : (
              <Square size={18} className="text-slate-400" />
            )}
          </button>
          <span className="font-mono text-sm font-semibold text-slate-800 truncate" title={profile.column_name}>
            {profile.column_name}
          </span>
        </div>

        <span className="px-2 py-0.5 rounded text-[11px] font-mono font-medium bg-slate-100 text-slate-600 border border-slate-200">
          inferred: {profile.inferred_type}
        </span>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-3 gap-2 py-3 text-xs border-b border-slate-100 text-slate-600">
        <div>
          <span className="text-slate-400 block text-[10px] uppercase font-semibold">Nulls</span>
          <span className={clsx('font-medium', profile.null_percentage > 20 ? 'text-amber-600' : 'text-slate-700')}>
            {profile.null_count} ({profile.null_percentage}%)
          </span>
        </div>
        <div>
          <span className="text-slate-400 block text-[10px] uppercase font-semibold">Distinct</span>
          <span className="font-medium text-slate-700">{profile.distinct_count.toLocaleString()}</span>
        </div>
        <div>
          <span className="text-slate-400 block text-[10px] uppercase font-semibold">Range / Min-Max</span>
          <span className="font-medium text-slate-700 truncate block" title={`${profile.min_value ?? '-'} to ${profile.max_value ?? '-'}`}>
            {profile.min_value ?? '-'}/{profile.max_value ?? '-'}
          </span>
        </div>
      </div>

      {/* Sample Values */}
      {profile.sample_values && profile.sample_values.length > 0 && (
        <div className="py-2.5 border-b border-slate-100">
          <span className="text-[10px] uppercase font-semibold text-slate-400 block mb-1">Samples</span>
          <div className="flex flex-wrap gap-1">
            {profile.sample_values.slice(0, 4).map((s, idx) => (
              <span
                key={idx}
                className="inline-block px-1.5 py-0.5 rounded text-[11px] font-mono bg-slate-50 text-slate-600 border border-slate-200/80 max-w-[140px] truncate"
                title={String(s)}
              >
                {String(s)}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Interactive Type Selection & Date Format */}
      <div className="pt-3 flex flex-col gap-2.5">
        <div className="flex items-center gap-2">
          <div className="flex-1">
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Target Type</label>
            <select
              value={selectedType}
              onChange={(e) => setSelectedType(e.target.value)}
              className="w-full text-xs py-1.5 px-2 bg-white border border-slate-300 rounded focus:ring-1 focus:ring-blue-500 focus:border-blue-500 outline-none"
            >
              {DATA_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>

          {isDateTime && (
            <div className="flex-1">
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Date Format</label>
              <input
                type="text"
                value={dateFormat}
                onChange={(e) => setDateFormat(e.target.value)}
                list={`date-formats-${profile.column_name}`}
                placeholder="yyyy-MM-dd"
                className="w-full text-xs py-1.5 px-2 font-mono bg-white border border-slate-300 rounded focus:ring-1 focus:ring-blue-500 focus:border-blue-500 outline-none"
              />
              <datalist id={`date-formats-${profile.column_name}`}>
                {COMMON_DATE_FORMATS.map((fmt) => (
                  <option key={fmt} value={fmt} />
                ))}
              </datalist>
            </div>
          )}
        </div>

        {/* Action button */}
        {hasChanges && (
          <div className="flex justify-end pt-1">
            <button
              type="button"
              onClick={handleSave}
              disabled={isUpdating}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded transition-colors disabled:opacity-50"
            >
              <Save size={12} />
              {isUpdating ? 'Saving...' : 'Apply Change'}
            </button>
          </div>
        )}

        {isSaved && (
          <span className="text-[11px] text-green-600 flex items-center gap-1">
            <Check size={12} /> Saved
          </span>
        )}
      </div>
    </div>
  );
}