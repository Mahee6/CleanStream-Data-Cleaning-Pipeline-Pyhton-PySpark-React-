import { useState, useEffect } from 'react';
import { X, Check } from 'lucide-react';

export default function RuleConfigModal({
  isOpen,
  onClose,
  onSave,
  rule,
  availableColumns = [],
}) {
  if (!isOpen) return null;

  const [ruleType, setRuleType] = useState(rule?.rule_type || 'impute');
  const [columnName, setColumnName] = useState(rule?.column_name || (availableColumns[0] || ''));
  const [config, setConfig] = useState(rule?.config || {});

  useEffect(() => {
    if (rule) {
      setRuleType(rule.rule_type);
      setColumnName(rule.column_name || '');
      setConfig(rule.config || {});
    } else {
      setRuleType('impute');
      setColumnName(availableColumns[0] || '');
      setConfig({ strategy: 'drop_row' });
    }
  }, [rule, availableColumns]);

  const handleSave = (e) => {
    e.preventDefault();
    onSave({
      rule_type: ruleType,
      column_name: ruleType === 'dedup' ? null : columnName,
      config: config,
      is_enabled: rule?.is_enabled ?? true,
    });
  };

  const updateConfig = (key, val) => {
    setConfig((prev) => ({ ...prev, [key]: val }));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4">
      <div className="bg-white rounded-xl shadow-xl border border-slate-200 w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <h3 className="font-semibold text-slate-800 text-base">
            {rule ? 'Configure Cleaning Rule' : 'Add Cleaning Rule'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1 rounded-md transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-5 flex flex-col gap-4">
          {/* Rule Type Selector */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1">
              Transformation Type
            </label>
            <select
              value={ruleType}
              onChange={(e) => {
                setRuleType(e.target.value);
                setConfig({});
              }}
              className="w-full text-sm py-2 px-3 bg-white border border-slate-300 rounded-md focus:ring-1 focus:ring-blue-500 outline-none"
            >
              <option value="dedup">Duplicate Removal</option>
              <option value="impute">Missing Value Handling (Imputation / Drop)</option>
              <option value="outlier">Outlier Detection & Treatment</option>
              <option value="standardize">Text Standardization & Regex Clean</option>
            </select>
          </div>

          {/* Target Column (if not global dedup) */}
          {ruleType !== 'dedup' && (
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1">
                Target Column
              </label>
              <select
                value={columnName}
                onChange={(e) => setColumnName(e.target.value)}
                required
                className="w-full text-sm py-2 px-3 font-mono bg-white border border-slate-300 rounded-md focus:ring-1 focus:ring-blue-500 outline-none"
              >
                {availableColumns.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Config Panels by Type */}
          {ruleType === 'dedup' && (
            <div className="flex flex-col gap-3 bg-slate-50 p-3.5 rounded-lg border border-slate-200">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Deduplication Subset (Leave empty for all columns)
                </label>
                <div className="max-h-36 overflow-y-auto border border-slate-200 rounded p-2 bg-white flex flex-col gap-1">
                  {availableColumns.map((col) => {
                    const selected = (config.columns || []).includes(col);
                    return (
                      <label key={col} className="flex items-center gap-2 text-xs font-mono text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={selected}
                          onChange={(e) => {
                            const cur = config.columns || [];
                            const next = e.target.checked ? [...cur, col] : cur.filter((c) => c !== col);
                            updateConfig('columns', next);
                          }}
                          className="rounded border-slate-300 text-blue-600 focus:ring-0"
                        />
                        {col}
                      </label>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Strategy</label>
                <select
                  value={config.keep || 'first'}
                  onChange={(e) => updateConfig('keep', e.target.value)}
                  className="w-full text-xs py-1.5 px-2 bg-white border border-slate-300 rounded outline-none"
                >
                  <option value="first">Keep first occurrence</option>
                  <option value="last">Keep last occurrence</option>
                </select>
              </div>
            </div>
          )}

          {ruleType === 'impute' && (
            <div className="flex flex-col gap-3 bg-slate-50 p-3.5 rounded-lg border border-slate-200">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Handling Strategy</label>
                <select
                  value={config.strategy || 'drop_row'}
                  onChange={(e) => updateConfig('strategy', e.target.value)}
                  className="w-full text-xs py-1.5 px-2 bg-white border border-slate-300 rounded outline-none"
                >
                  <option value="drop_row">Drop row if null</option>
                  <option value="constant">Fill with constant value</option>
                  <option value="mean">Impute with Mean (Numeric)</option>
                  <option value="median">Impute with Median (Numeric)</option>
                  <option value="mode">Impute with Mode (Most frequent)</option>
                  <option value="forward_fill">Forward-fill from previous row</option>
                </select>
              </div>

              {config.strategy === 'constant' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Constant Value</label>
                  <input
                    type="text"
                    value={config.constant_value || ''}
                    onChange={(e) => updateConfig('constant_value', e.target.value)}
                    placeholder="e.g. Unknown or 0"
                    required
                    className="w-full text-xs py-1.5 px-2 bg-white border border-slate-300 rounded outline-none"
                  />
                </div>
              )}
            </div>
          )}

          {ruleType === 'outlier' && (
            <div className="flex flex-col gap-3 bg-slate-50 p-3.5 rounded-lg border border-slate-200">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Detection Method</label>
                <select
                  value={config.method || 'iqr'}
                  onChange={(e) => updateConfig('method', e.target.value)}
                  className="w-full text-xs py-1.5 px-2 bg-white border border-slate-300 rounded outline-none"
                >
                  <option value="iqr">Interquartile Range (IQR 1.5x)</option>
                  <option value="zscore">Z-Score (|z| &gt; 3.0)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Action on Outlier</label>
                <select
                  value={config.action || 'drop'}
                  onChange={(e) => updateConfig('action', e.target.value)}
                  className="w-full text-xs py-1.5 px-2 bg-white border border-slate-300 rounded outline-none"
                >
                  <option value="drop">Remove outlier rows</option>
                  <option value="cap">Cap values at boundaries (Winsorize)</option>
                </select>
              </div>
            </div>
          )}

          {ruleType === 'standardize' && (
            <div className="flex flex-col gap-3 bg-slate-50 p-3.5 rounded-lg border border-slate-200">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Text Operations</label>
                <div className="flex flex-col gap-1.5">
                  {['trim', 'lowercase', 'uppercase'].map((op) => {
                    const ops = config.operations || [];
                    const checked = ops.includes(op);
                    return (
                      <label key={op} className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            const next = e.target.checked ? [...ops, op] : ops.filter((o) => o !== op);
                            updateConfig('operations', next);
                          }}
                          className="rounded border-slate-300 text-blue-600 focus:ring-0"
                        />
                        {op === 'trim' && 'Trim leading & trailing whitespace'}
                        {op === 'lowercase' && 'Convert to lowercase'}
                        {op === 'uppercase' && 'Convert to UPPERCASE'}
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="pt-2 border-t border-slate-200">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Regex Replace (Optional)
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    placeholder="Regex pattern (e.g. [^a-zA-Z0-9])"
                    value={config.regex_pattern || ''}
                    onChange={(e) => updateConfig('regex_pattern', e.target.value)}
                    className="text-xs py-1.5 px-2 font-mono bg-white border border-slate-300 rounded outline-none"
                  />
                  <input
                    type="text"
                    placeholder="Replacement (e.g. _)"
                    value={config.regex_replacement || ''}
                    onChange={(e) => updateConfig('regex_replacement', e.target.value)}
                    className="text-xs py-1.5 px-2 font-mono bg-white border border-slate-300 rounded outline-none"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Footer */}
          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-md transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md transition-colors shadow-sm"
            >
              Save Rule
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}