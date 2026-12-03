import { useState, useMemo } from 'react';
import { ChevronLeft, ChevronRight, Loader2 } from 'lucide-react';
import clsx from 'clsx';

const TYPE_COLORS = {
  string:    'bg-violet-50 text-violet-700 border-violet-200',
  integer:   'bg-blue-50 text-blue-700 border-blue-200',
  float:     'bg-cyan-50 text-cyan-700 border-cyan-200',
  boolean:   'bg-amber-50 text-amber-700 border-amber-200',
  date:      'bg-green-50 text-green-700 border-green-200',
  timestamp: 'bg-teal-50 text-teal-700 border-teal-200',
  unknown:   'bg-slate-100 text-slate-600 border-slate-200',
};

function TypeChip({ type }) {
  const color = TYPE_COLORS[type] ?? TYPE_COLORS.unknown;
  return (
    <span className={clsx('inline-flex px-1.5 py-0.5 rounded text-[10px] font-mono font-medium border', color)}>
      {type ?? 'unknown'}
    </span>
  );
}

function SkeletonRow({ cols }) {
  return (
    <tr>
      {Array.from({ length: cols }).map((_, i) => (
        <td key={i} className="px-4 py-3">
          <div className="h-4 bg-slate-100 rounded animate-pulse" style={{ width: `${60 + Math.random() * 40}%` }} />
        </td>
      ))}
    </tr>
  );
}

const PAGE_SIZE_OPTIONS = [10, 20, 50];

export default function DataPreviewTable({
  data,
  columns,
  isLoading,
  totalRows,
  page,
  pageSize,
  onPageChange,
  onPageSizeChange,
}) {
  const totalPages = Math.ceil((totalRows ?? 0) / (pageSize ?? 20));

  const displayColumns = useMemo(() => {
    if (columns && columns.length > 0) return columns;
    if (data && data.length > 0) {
      return Object.keys(data[0]).map((key) => ({ name: key, type: 'string' }));
    }
    return [];
  }, [columns, data]);

  return (
    <div className="flex flex-col">
      {/* Table */}
      <div className="table-container overflow-x-auto">
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200">
              {isLoading
                ? Array.from({ length: 5 }).map((_, i) => (
                    <th key={i} className="table-th">
                      <div className="h-3 bg-slate-200 rounded w-20 animate-pulse" />
                    </th>
                  ))
                : displayColumns.map((col) => (
                    <th key={col.name} className="table-th whitespace-nowrap">
                      <div className="flex flex-col gap-1">
                        <span className="font-mono text-slate-700 text-xs">{col.name}</span>
                        <TypeChip type={col.type} />
                      </div>
                    </th>
                  ))}
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              Array.from({ length: pageSize ?? 10 }).map((_, i) => (
                <SkeletonRow key={i} cols={displayColumns.length || 5} />
              ))
            ) : !data || data.length === 0 ? (
              <tr>
                <td
                  colSpan={displayColumns.length || 5}
                  className="px-4 py-12 text-center text-sm text-slate-400"
                >
                  No data to display
                </td>
              </tr>
            ) : (
              data.map((row, rowIdx) => (
                <tr
                  key={rowIdx}
                  className={clsx(
                    'border-b border-slate-100 hover:bg-slate-50 transition-colors',
                    rowIdx % 2 === 0 ? 'bg-white' : 'bg-slate-50/50'
                  )}
                >
                  {displayColumns.map((col) => {
                    const val = row[col.name];
                    const isNull = val === null || val === undefined;
                    return (
                      <td key={col.name} className="px-4 py-2.5 text-sm max-w-[200px] truncate">
                        {isNull ? (
                          <span className="italic text-slate-400 text-xs">null</span>
                        ) : (
                          <span className="font-mono text-slate-700 text-xs">
                            {String(val)}
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      <div className="flex items-center justify-between px-4 py-3 bg-white border-t border-slate-200">
        <div className="flex items-center gap-2 text-sm text-slate-500">
          <span>Rows per page:</span>
          <select
            value={pageSize}
            onChange={(e) => onPageSizeChange?.(Number(e.target.value))}
            className="select-field py-1 w-16 text-xs"
          >
            {PAGE_SIZE_OPTIONS.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-sm text-slate-500">
            Page <span className="font-medium text-slate-700">{page}</span> of{' '}
            <span className="font-medium text-slate-700">{totalPages || 1}</span>
            {totalRows != null && (
              <span className="ml-1 text-slate-400">({totalRows.toLocaleString()} rows)</span>
            )}
          </span>
          <div className="flex items-center gap-1">
            <button
              onClick={() => onPageChange?.(page - 1)}
              disabled={page <= 1 || isLoading}
              className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              aria-label="Previous page"
            >
              <ChevronLeft size={16} />
            </button>
            <button
              onClick={() => onPageChange?.(page + 1)}
              disabled={page >= totalPages || isLoading}
              className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              aria-label="Next page"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
