import { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Sparkles,
  ArrowRight,
  ArrowLeft,
  Loader2,
  Search,
  ChevronLeft,
  ChevronRight,
  Check,
} from 'lucide-react';
import clsx from 'clsx';

import FlowStepBar from '../../../components/FlowStepBar/FlowStepBar.jsx';
import PageHeader from '../../../components/layout/PageHeader.jsx';
import { getFlow } from '../../../api/flows.js';
import {
  triggerProfiling,
  getProfiles,
  updateColumnProfile,
  getDataPreview,
} from '../../../api/profiling.js';

const SPARK_TYPES = [
  'StringType',
  'IntegerType',
  'LongType',
  'DoubleType',
  'FloatType',
  'BooleanType',
  'DateType',
  'TimestampType',
  'DecimalType',
];

function formatToSparkType(typeStr) {
  if (!typeStr) return 'StringType';
  const clean = String(typeStr).trim();
  if (SPARK_TYPES.includes(clean)) return clean;
  const lower = clean.toLowerCase().replace('type', '');
  if (lower === 'int' || lower === 'integer') return 'IntegerType';
  if (lower === 'long' || lower === 'bigint') return 'LongType';
  if (lower === 'float') return 'FloatType';
  if (lower === 'double' || lower === 'numeric' || lower === 'number') return 'DoubleType';
  if (lower === 'bool' || lower === 'boolean') return 'BooleanType';
  if (lower === 'date') return 'DateType';
  if (lower === 'datetime' || lower === 'timestamp') return 'TimestampType';
  if (lower === 'decimal') return 'DecimalType';
  return 'StringType';
}

export default function StagingPage() {
  const { flowId } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [searchTerm, setSearchTerm] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [updatingCol, setUpdatingCol] = useState(null);

  // Reset pagination & state when switching flows
  useEffect(() => {
    setPage(1);
    setSearchTerm('');
    setUpdatingCol(null);
  }, [flowId]);

  // Load Flow Info
  const { data: flow } = useQuery({
    queryKey: ['flow', flowId],
    queryFn: () => getFlow(flowId),
  });

  // Load Staged Profiles
  const { data: profiles = [], isLoading: isLoadingProfiles } = useQuery({
    queryKey: ['profiles', flowId],
    queryFn: () => getProfiles(flowId),
  });

  // Load Preview Data
  const { data: previewData, isLoading: isLoadingPreview } = useQuery({
    queryKey: ['preview', flowId],
    queryFn: () => getDataPreview(flowId, 1, 100),
    enabled: profiles.length > 0,
  });

  // Profiling Mutation
  const profileMutation = useMutation({
    mutationFn: () => triggerProfiling(flowId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['profiles', flowId] });
      queryClient.invalidateQueries({ queryKey: ['preview', flowId] });
      queryClient.invalidateQueries({ queryKey: ['flow', flowId] });
    },
  });

  const handleTypeChange = async (colName, newSparkType) => {
    setUpdatingCol(colName);
    const isDateOrTime = newSparkType === 'DateType' || newSparkType === 'TimestampType';
    const currentProfile = profiles.find((p) => p.column_name === colName);
    const dateFormat = isDateOrTime
      ? currentProfile?.date_format || 'yyyy-MM-dd'
      : null;

    try {
      await updateColumnProfile(flowId, colName, {
        user_type: newSparkType,
        date_format: dateFormat,
      });
      queryClient.invalidateQueries({ queryKey: ['profiles', flowId] });
    } catch (err) {
      alert('Failed to update type: ' + (err?.response?.data?.detail || err.message));
    } finally {
      setUpdatingCol(null);
    }
  };

  const handleFormatChange = async (colName, newPattern) => {
    setUpdatingCol(colName);
    try {
      await updateColumnProfile(flowId, colName, {
        date_format: newPattern || null,
      });
      queryClient.invalidateQueries({ queryKey: ['profiles', flowId] });
    } catch (err) {
      alert('Failed to update format pattern: ' + (err?.response?.data?.detail || err.message));
    } finally {
      setUpdatingCol(null);
    }
  };

  // Preview Columns mapping with updated Spark types
  const displayColumns = useMemo(() => {
    if (profiles.length > 0) {
      return profiles.map((p) => ({
        name: p.column_name,
        type: formatToSparkType(p.user_type || p.inferred_type),
      }));
    }
    if (previewData?.columns?.length > 0) {
      return previewData.columns.map((c) => ({
        name: c,
        type: 'StringType',
      }));
    }
    return [];
  }, [profiles, previewData]);

  // Client-side search filtering on raw extracted slice
  const filteredRows = useMemo(() => {
    const rawRows = previewData?.rows || [];
    if (!searchTerm.trim()) return rawRows;
    const term = searchTerm.toLowerCase();
    return rawRows.filter((row) =>
      Object.values(row).some(
        (val) => val !== null && val !== undefined && String(val).toLowerCase().includes(term)
      )
    );
  }, [previewData?.rows, searchTerm]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const paginatedRows = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredRows.slice(start, start + pageSize);
  }, [filteredRows, page, pageSize]);

  return (
    <div className="p-8 max-w-7xl mx-auto flex flex-col gap-6 select-text">
      {/* Wizard Steps Header */}
      <FlowStepBar currentStep={2} flowId={flowId} wizardStatus={flow?.wizard_status} />

      <PageHeader
        title="Data Staging & Column Profiler"
        subtitle="Review inferred schema, customize target PySpark types, set format patterns, and inspect raw data."
      >
        <button
          type="button"
          onClick={() => profileMutation.mutate()}
          disabled={profileMutation.isPending}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-md transition-colors shadow-sm cursor-pointer"
        >
          {profileMutation.isPending ? (
            <Loader2 size={14} className="animate-spin" />
          ) : (
            <Sparkles size={14} />
          )}
          {profiles.length > 0 ? 'Re-Profile Source' : 'Profile Source Data'}
        </button>
      </PageHeader>

      {/* Empty State: Profiling Not Run Yet */}
      {profiles.length === 0 && !isLoadingProfiles && (
        <div className="bg-white border border-dashed border-slate-300 rounded-xl p-12 text-center flex flex-col items-center justify-center gap-3">
          <div className="p-3 bg-blue-50 text-blue-600 rounded-full">
            <Sparkles size={24} />
          </div>
          <h3 className="font-semibold text-slate-800 text-base">Run PySpark Schema Profiler</h3>
          <p className="text-xs text-slate-500 max-w-md">
            Sample the connected data source to automatically infer column types, compute null and distinct metrics, and review the raw extracted slice.
          </p>
          <button
            type="button"
            onClick={() => profileMutation.mutate()}
            disabled={profileMutation.isPending}
            className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-md transition-colors shadow-sm cursor-pointer"
          >
            {profileMutation.isPending ? (
              <Loader2 size={14} className="animate-spin" />
            ) : (
              <Sparkles size={14} />
            )}
            Analyze Schema & Profile
          </button>
        </div>
      )}

      {/* Loading Skeleton */}
      {isLoadingProfiles && profiles.length === 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-8 flex items-center justify-center gap-3 text-slate-500 text-sm">
          <Loader2 size={20} className="animate-spin text-blue-600" />
          <span>Profiling connected data source with PySpark...</span>
        </div>
      )}

      {/* ── TOP SECTION: Staging Profiler Table (Matching Image) ───────────── */}
      {profiles.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70">
                  <th className="px-6 py-3.5 text-xs font-semibold text-slate-600 uppercase tracking-wider">
                    Column Name
                  </th>
                  <th className="px-6 py-3.5 text-xs font-semibold text-slate-600 uppercase tracking-wider">
                    Inferred Type
                  </th>
                  <th className="px-6 py-3.5 text-xs font-semibold text-slate-600 uppercase tracking-wider">
                    Target Spark Type
                  </th>
                  <th className="px-6 py-3.5 text-xs font-semibold text-slate-600 uppercase tracking-wider">
                    Format Pattern
                  </th>
                  <th className="px-6 py-3.5 text-xs font-semibold text-slate-600 uppercase tracking-wider">
                    Null %
                  </th>
                  <th className="px-6 py-3.5 text-xs font-semibold text-slate-600 uppercase tracking-wider">
                    Distinct
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {profiles.map((prof) => {
                  const inferredSpark = formatToSparkType(prof.inferred_type);
                  const targetSpark = formatToSparkType(prof.user_type || prof.inferred_type);
                  const isDateOrTimestamp =
                    targetSpark === 'DateType' || targetSpark === 'TimestampType';
                  const nullPct = Math.round(prof.null_percentage || 0);

                  return (
                    <tr
                      key={prof.id}
                      className="hover:bg-slate-50/80 transition-colors group"
                    >
                      {/* Column Name */}
                      <td className="px-6 py-3.5 text-xs font-mono font-semibold text-slate-800">
                        {prof.column_name}
                      </td>

                      {/* Inferred Type */}
                      <td className="px-6 py-3.5 text-xs font-normal text-slate-500 font-mono">
                        {inferredSpark}
                      </td>

                      {/* Target Spark Type Dropdown */}
                      <td className="px-6 py-3.5">
                        <div className="flex items-center gap-2">
                          <select
                            value={targetSpark}
                            onChange={(e) => handleTypeChange(prof.column_name, e.target.value)}
                            disabled={updatingCol === prof.column_name}
                            className="text-xs font-mono bg-white border border-slate-200 rounded-md px-3 py-1.5 text-slate-800 focus:ring-1 focus:ring-blue-500 focus:border-blue-500 outline-none transition-colors cursor-pointer hover:border-slate-300 shadow-2xs w-44"
                          >
                            {SPARK_TYPES.map((t) => (
                              <option key={t} value={t}>
                                {t}
                              </option>
                            ))}
                          </select>
                          {updatingCol === prof.column_name && (
                            <Loader2 size={12} className="animate-spin text-blue-600" />
                          )}
                        </div>
                      </td>

                      {/* Format Pattern */}
                      <td className="px-6 py-3.5 text-xs font-mono text-slate-400">
                        {isDateOrTimestamp ? (
                          <input
                            type="text"
                            defaultValue={prof.date_format || 'yyyy-MM-dd'}
                            onBlur={(e) => handleFormatChange(prof.column_name, e.target.value)}
                            placeholder="e.g. yyyy-MM-dd"
                            className="text-xs font-mono px-2.5 py-1 bg-white border border-slate-200 rounded text-slate-800 w-36 outline-none focus:ring-1 focus:ring-blue-500"
                            title="Press outside or enter to save pattern"
                          />
                        ) : (
                          <span>-</span>
                        )}
                      </td>

                      {/* Null % */}
                      <td className="px-6 py-3.5 text-xs font-mono">
                        <span
                          className={clsx(
                            'font-semibold',
                            nullPct === 0 ? 'text-emerald-600' : 'text-red-500'
                          )}
                        >
                          {nullPct}%
                        </span>
                      </td>

                      {/* Distinct */}
                      <td className="px-6 py-3.5 text-xs font-mono text-slate-700">
                        {prof.distinct_count ?? 0}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── BOTTOM SECTION: RAW EXTRACTED DATA SLICE (Matching Image) ─────── */}
      {previewData && (
        <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden flex flex-col mt-2">
          {/* Section Header with Search */}
          <div className="px-6 py-4 border-b border-slate-200 bg-white flex items-center justify-between">
            <h4 className="font-bold text-xs uppercase tracking-wider text-slate-800">
              RAW EXTRACTED DATA SLICE
            </h4>

            <div className="relative">
              <Search
                size={14}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="text"
                placeholder="Search table..."
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setPage(1);
                }}
                className="pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-md outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500 w-52 transition-all"
              />
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/50">
                  <th className="px-4 py-3 text-xs font-mono text-slate-400 w-12 text-center">
                    #
                  </th>
                  {displayColumns.map((col) => (
                    <th
                      key={col.name}
                      className="px-4 py-3 text-xs font-medium text-slate-700 whitespace-nowrap"
                    >
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-xs text-slate-800 font-semibold">
                          {col.name}
                        </span>
                        <span className="inline-flex px-1.5 py-0.5 rounded text-[10px] font-mono text-slate-500 bg-slate-100 border border-slate-200 font-normal">
                          {col.type}
                        </span>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={displayColumns.length + 1}
                      className="px-6 py-8 text-center text-xs text-slate-400"
                    >
                      {searchTerm
                        ? `No matching records found for "${searchTerm}"`
                        : 'No preview records available.'}
                    </td>
                  </tr>
                ) : (
                  paginatedRows.map((row, rowIdx) => (
                    <tr
                      key={rowIdx}
                      className="hover:bg-slate-50/60 transition-colors"
                    >
                      {/* Row Index */}
                      <td className="px-4 py-3 text-xs font-mono text-slate-400 text-center">
                        {(page - 1) * pageSize + rowIdx + 1}
                      </td>

                      {/* Row Values */}
                      {displayColumns.map((col) => {
                        const val = row[col.name];
                        const isNull = val === null || val === undefined;
                        return (
                          <td
                            key={col.name}
                            className="px-4 py-3 text-xs text-slate-700 max-w-[280px] truncate"
                          >
                            {isNull ? (
                              <span className="italic text-slate-400 font-normal">
                                null
                              </span>
                            ) : (
                              <span className="font-mono text-slate-800 text-xs">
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

          {/* Pagination Controls */}
          <div className="flex items-center justify-between px-6 py-3 bg-white border-t border-slate-200 text-xs text-slate-500">
            <div className="flex items-center gap-2">
              <span>Rows per page:</span>
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
                className="px-2 py-1 bg-white border border-slate-200 rounded text-xs text-slate-700 outline-none"
              >
                {[5, 10, 20, 50].map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              <span className="text-slate-400 ml-2">
                Total: {filteredRows.length} records
              </span>
            </div>

            <div className="flex items-center gap-3">
              <span>
                Page <span className="font-semibold text-slate-800">{page}</span> of{' '}
                <span className="font-semibold text-slate-800">{totalPages}</span>
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page <= 1}
                  className="p-1 rounded border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                >
                  <ChevronLeft size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={page >= totalPages}
                  className="p-1 rounded border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                >
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Navigation Footer */}
      <div className="flex items-center justify-between pt-4">
        <button
          type="button"
          onClick={() => navigate(`/flows/${flowId}/source`)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-md transition-colors"
        >
          <ArrowLeft size={14} />
          Back to Source
        </button>

        <button
          type="button"
          onClick={() => navigate(`/flows/${flowId}/cleaning`)}
          disabled={profiles.length === 0}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-md transition-colors shadow-sm"
        >
          Save & Continue to Cleaning
          <ArrowRight size={14} />
        </button>
      </div>
    </div>
  );
}