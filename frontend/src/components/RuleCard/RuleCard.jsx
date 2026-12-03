import { useState } from 'react';
import { GripVertical, Trash2, Edit2, Play, Eye, CheckCircle2 } from 'lucide-react';
import clsx from 'clsx';
import { previewRuleImpact } from '../../api/cleaning.js';

const RULE_TYPE_BADGES = {
  dedup: { label: 'Deduplication', bg: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  impute: { label: 'Missing Values', bg: 'bg-blue-50 text-blue-700 border-blue-200' },
  outlier: { label: 'Outlier Detection', bg: 'bg-amber-50 text-amber-700 border-amber-200' },
  type_cast: { label: 'Type Cast', bg: 'bg-purple-50 text-purple-700 border-purple-200' },
  standardize: { label: 'Standardize', bg: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
};

export default function RuleCard({
  rule,
  index,
  flowId,
  onEdit,
  onDelete,
  onToggleEnabled,
  dragHandleProps,
}) {
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [previewData, setPreviewData] = useState(null);

  const badge = RULE_TYPE_BADGES[rule.rule_type] || {
    label: rule.rule_type,
    bg: 'bg-slate-100 text-slate-700 border-slate-200',
  };

  const getRuleSummary = () => {
    const cfg = rule.config || {};
    switch (rule.rule_type) {
      case 'dedup':
        const cols = cfg.columns && cfg.columns.length > 0 ? cfg.columns.join(', ') : 'all columns';
        return `Remove duplicate rows based on: ${cols} (keep: ${cfg.keep || 'first'})`;
      case 'impute':
        const strat = cfg.strategy || 'drop_row';
        if (strat === 'constant') return `Fill nulls in '${rule.column_name}' with value "${cfg.constant_value}"`;
        if (strat === 'drop_row') return `Drop rows where '${rule.column_name}' is null`;
        return `Fill nulls in '${rule.column_name}' with column ${strat}`;
      case 'outlier':
        return `Detect outliers in '${rule.column_name}' using IQR (action: ${cfg.action || 'drop'})`;
      case 'standardize':
        const ops = cfg.operations ? cfg.operations.join(', ') : 'text cleaning';
        return `Standardize '${rule.column_name}' with: ${ops}`;
      default:
        return `Transformation on column '${rule.column_name || 'all'}'`;
    }
  };

  const handlePreview = async () => {
    setIsPreviewing(true);
    try {
      const res = await previewRuleImpact(flowId, rule.id);
      setPreviewData(res);
    } catch (err) {
      console.error(err);
    } finally {
      setIsPreviewing(false);
    }
  };

  return (
    <div
      className={clsx(
        'bg-white border rounded-lg p-3.5 transition-all shadow-sm flex flex-col gap-2',
        rule.is_enabled ? 'border-slate-200' : 'border-slate-200/60 bg-slate-50 opacity-60'
      )}
    >
      <div className="flex items-center justify-between gap-3">
        {/* Left: Drag Handle, Step # & Badge */}
        <div className="flex items-center gap-2.5 min-w-0">
          <div {...dragHandleProps} className="cursor-grab active:cursor-grabbing text-slate-400 hover:text-slate-600">
            <GripVertical size={16} />
          </div>
          <span className="text-xs font-mono font-bold text-slate-400">#{index + 1}</span>
          <span className={clsx('px-2 py-0.5 rounded text-[11px] font-medium border', badge.bg)}>
            {badge.label}
          </span>
          {rule.column_name && (
            <span className="font-mono text-xs px-1.5 py-0.5 bg-slate-100 text-slate-700 rounded border border-slate-200">
              {rule.column_name}
            </span>
          )}
        </div>

        {/* Right: Controls */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onToggleEnabled(rule)}
            className={clsx(
              'text-[11px] font-medium px-2 py-0.5 rounded border transition-colors',
              rule.is_enabled
                ? 'bg-green-50 text-green-700 border-green-200 hover:bg-green-100'
                : 'bg-slate-100 text-slate-500 border-slate-200 hover:bg-slate-200'
            )}
          >
            {rule.is_enabled ? 'Active' : 'Disabled'}
          </button>

          <button
            type="button"
            onClick={handlePreview}
            disabled={isPreviewing}
            className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded transition-colors"
            title="Preview impact on sample"
          >
            <Eye size={15} />
          </button>

          <button
            type="button"
            onClick={() => onEdit(rule)}
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded transition-colors"
            title="Edit rule"
          >
            <Edit2 size={15} />
          </button>

          <button
            type="button"
            onClick={() => onDelete(rule.id)}
            className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors"
            title="Delete rule"
          >
            <Trash2 size={15} />
          </button>
        </div>
      </div>

      {/* Description */}
      <p className="text-xs text-slate-600 pl-8">{getRuleSummary()}</p>

      {/* Preview Output */}
      {previewData && (
        <div className="ml-8 mt-1 p-2.5 bg-slate-50 rounded border border-slate-200 text-xs flex items-center justify-between text-slate-700">
          <div>
            <span className="font-semibold">Sample Impact:</span> {previewData.initial_rows} rows →{' '}
            <span className="font-semibold text-blue-600">{previewData.resulting_rows} rows</span> (affected:{' '}
            {previewData.affected_rows} rows)
          </div>
          <button
            type="button"
            onClick={() => setPreviewData(null)}
            className="text-slate-400 hover:text-slate-600 text-[10px]"
          >
            Dismiss
          </button>
        </div>
      )}
    </div>
  );
}