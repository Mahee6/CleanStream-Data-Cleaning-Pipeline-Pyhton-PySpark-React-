import { useState, useMemo, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Plus,
  ArrowRight,
  ArrowLeft,
  Sliders,
  ShieldCheck,
  ArrowUp,
  ArrowDown,
  Eye,
  RefreshCw,
  Search,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Table,
  Filter,
  AlertTriangle,
  Terminal,
  Activity,
  ChevronDown,
} from 'lucide-react';
import clsx from 'clsx';

import FlowStepBar from '../../../components/FlowStepBar/FlowStepBar.jsx';
import PageHeader from '../../../components/layout/PageHeader.jsx';
import RuleCard from '../../../components/RuleCard/RuleCard.jsx';
import RuleConfigModal from '../../../components/RuleCard/RuleConfigModal.jsx';
import ConfirmationModal from '../../../components/ConfirmationModal/ConfirmationModal.jsx';
import { getFlow } from '../../../api/flows.js';
import { getProfiles } from '../../../api/profiling.js';
import {
  getRules,
  addRule,
  updateRule,
  deleteRule,
  reorderRules,
  getCleanedPreview,
} from '../../../api/cleaning.js';

export default function CleaningPage() {
  const { flowId } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState('rules'); // 'rules' | 'preview'
  const [tableSubView, setTableSubView] = useState('cleaned'); // 'cleaned' | 'dropped'
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingRule, setEditingRule] = useState(null);
  const [previewSearch, setPreviewSearch] = useState('');
  const [previewPage, setPreviewPage] = useState(1);
  const [previewPageSize, setPreviewPageSize] = useState(10);
  const [droppedSearch, setDroppedSearch] = useState('');
  const [droppedPage, setDroppedPage] = useState(1);
  const [droppedPageSize, setDroppedPageSize] = useState(10);
  const [previewLimit, setPreviewLimit] = useState(500);
  const [showLogs, setShowLogs] = useState(false);

  // Reset state when switching flows
  useEffect(() => {
    setActiveTab('rules');
    setTableSubView('cleaned');
    setIsModalOpen(false);
    setEditingRule(null);
    setPreviewSearch('');
    setPreviewPage(1);
    setDroppedSearch('');
    setDroppedPage(1);
    setPreviewLimit(500);
  }, [flowId]);

  // ── Queries ──────────────────────────────────────────────────────────────
  const { data: flow } = useQuery({
    queryKey: ['flow', flowId],
    queryFn: () => getFlow(flowId),
  });

  const { data: profiles = [] } = useQuery({
    queryKey: ['profiles', flowId],
    queryFn: () => getProfiles(flowId),
  });

  const { data: rules = [], isLoading: isLoadingRules } = useQuery({
    queryKey: ['rules', flowId],
    queryFn: () => getRules(flowId),
  });

  const {
    data: cleanedData,
    isLoading: isLoadingCleaned,
    isFetching: isFetchingCleaned,
    refetch: refetchCleaned,
  } = useQuery({
    queryKey: ['cleanedPreview', flowId, previewLimit],
    queryFn: () => getCleanedPreview(flowId, previewLimit),
    enabled: activeTab === 'preview' || rules.length > 0,
  });

  const availableColumns = profiles
    .filter((p) => p.is_selected)
    .map((p) => p.column_name);

  // ── Mutations ─────────────────────────────────────────────────────────────
  const addRuleMutation = useMutation({
    mutationFn: (data) => addRule(flowId, { ...data, order_index: rules.length }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['rules', flowId] });
      queryClient.invalidateQueries({ queryKey: ['cleanedPreview', flowId] });
      queryClient.invalidateQueries({ queryKey: ['flow', flowId] });
      setIsModalOpen(false);
    },
  });

  const updateRuleMutation = useMutation({
    mutationFn: ({ id, data }) => updateRule(flowId, id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['rules', flowId] });
      queryClient.invalidateQueries({ queryKey: ['cleanedPreview', flowId] });
      setIsModalOpen(false);
      setEditingRule(null);
    },
  });

  const deleteRuleMutation = useMutation({
    mutationFn: (id) => deleteRule(flowId, id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['rules', flowId] });
      queryClient.invalidateQueries({ queryKey: ['cleanedPreview', flowId] });
      queryClient.invalidateQueries({ queryKey: ['flow', flowId] });
    },
  });

  // Delete rule confirmation modal state
  const [deleteRuleModal, setDeleteRuleModal] = useState({
    isOpen: false,
    ruleId: null,
    ruleName: '',
    isDeleting: false,
  });

  const handleConfirmDeleteRule = async () => {
    if (!deleteRuleModal.ruleId) return;
    setDeleteRuleModal((prev) => ({ ...prev, isDeleting: true }));
    try {
      await deleteRuleMutation.mutateAsync(deleteRuleModal.ruleId);
      setDeleteRuleModal({ isOpen: false, ruleId: null, ruleName: '', isDeleting: false });
    } catch (err) {
      console.error('Failed to delete rule:', err);
      setDeleteRuleModal((prev) => ({ ...prev, isDeleting: false }));
    }
  };

  const handleSaveModal = async (formData) => {
    if (editingRule) {
      await updateRuleMutation.mutateAsync({ id: editingRule.id, data: formData });
    } else {
      await addRuleMutation.mutateAsync(formData);
    }
  };

  const handleToggleEnabled = async (rule) => {
    await updateRuleMutation.mutateAsync({
      id: rule.id,
      data: { is_enabled: !rule.is_enabled },
    });
  };

  const handleMoveRule = async (index, direction) => {
    const newRules = [...rules];
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= newRules.length) return;

    const temp = newRules[index];
    newRules[index] = newRules[targetIdx];
    newRules[targetIdx] = temp;

    const orderPayload = newRules.map((r, idx) => ({ id: r.id, order_index: idx }));
    await reorderRules(flowId, orderPayload);
    queryClient.invalidateQueries({ queryKey: ['rules', flowId] });
    queryClient.invalidateQueries({ queryKey: ['cleanedPreview', flowId] });
  };

  // Rule counts by type
  const counts = {
    dedup: rules.filter((r) => r.rule_type === 'dedup').length,
    impute: rules.filter((r) => r.rule_type === 'impute').length,
    outlier: rules.filter((r) => r.rule_type === 'outlier').length,
    standardize: rules.filter((r) => r.rule_type === 'standardize').length,
  };

  // ── Cleaned Data Filtering & Pagination ──────────────────────────────────
  const filteredCleanedRows = useMemo(() => {
    const rows = cleanedData?.rows || [];
    if (!previewSearch.trim()) return rows;
    const term = previewSearch.toLowerCase();
    return rows.filter((row) =>
      Object.values(row).some(
        (val) => val !== null && val !== undefined && String(val).toLowerCase().includes(term)
      )
    );
  }, [cleanedData?.rows, previewSearch]);

  const totalPages = Math.max(1, Math.ceil(filteredCleanedRows.length / previewPageSize));
  const paginatedCleanedRows = useMemo(() => {
    const start = (previewPage - 1) * previewPageSize;
    return filteredCleanedRows.slice(start, start + previewPageSize);
  }, [filteredCleanedRows, previewPage, previewPageSize]);

  // ── Dropped Rows Filtering & Pagination ──────────────────────────────────
  const filteredDroppedRows = useMemo(() => {
    const rows = cleanedData?.dropped_rows || [];
    if (!droppedSearch.trim()) return rows;
    const term = droppedSearch.toLowerCase();
    return rows.filter((row) =>
      Object.values(row).some(
        (val) => val !== null && val !== undefined && String(val).toLowerCase().includes(term)
      )
    );
  }, [cleanedData?.dropped_rows, droppedSearch]);

  const totalDroppedPages = Math.max(1, Math.ceil(filteredDroppedRows.length / droppedPageSize));
  const paginatedDroppedRows = useMemo(() => {
    const start = (droppedPage - 1) * droppedPageSize;
    return filteredDroppedRows.slice(start, start + droppedPageSize);
  }, [filteredDroppedRows, droppedPage, droppedPageSize]);

  // Column headers with types
  const previewColumns = useMemo(() => {
    if (cleanedData?.columns?.length > 0) {
      return cleanedData.columns.map((c) => {
        const p = profiles.find((prof) => prof.column_name === c);
        const typeStr = p?.user_type || p?.inferred_type || 'StringType';
        return { name: c, type: typeStr };
      });
    }
    return [];
  }, [cleanedData?.columns, profiles]);

  return (
    <div className="p-8 max-w-7xl mx-auto flex flex-col gap-6 select-text">
      {/* Wizard Steps Header */}
      <FlowStepBar currentStep={3} flowId={flowId} wizardStatus={flow?.wizard_status} />

      {/* Page Header */}
      <PageHeader
        title="PySpark Data Cleaning Rules & Preview"
        subtitle="Build an ordered pipeline of transformations and preview the resulting cleaned dataset before loading."
      >
        <div className="flex items-center gap-2">
          {/* Add Rule Button */}
          <button
            type="button"
            onClick={() => {
              setEditingRule(null);
              setIsModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-md transition-colors shadow-sm cursor-pointer"
          >
            <Plus size={14} />
            Add Cleaning Rule
          </button>

          {/* Toggle Preview Button */}
          <button
            type="button"
            onClick={() => setActiveTab(activeTab === 'rules' ? 'preview' : 'rules')}
            className={clsx(
              'inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md border transition-colors cursor-pointer',
              activeTab === 'preview'
                ? 'bg-blue-50 text-blue-700 border-blue-200 ring-1 ring-blue-500/20'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            )}
          >
            <Eye size={14} className={activeTab === 'preview' ? 'text-blue-600' : 'text-slate-500'} />
            {activeTab === 'preview' ? 'View Rules Pipeline' : 'Preview Cleaned Data'}
          </button>
        </div>
      </PageHeader>

      {/* Mode Switcher Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200">
        <button
          type="button"
          onClick={() => setActiveTab('rules')}
          className={clsx(
            'flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 -mb-px transition-colors cursor-pointer',
            activeTab === 'rules'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          )}
        >
          <Sliders size={14} />
          Transformation Rules ({rules.length})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('preview')}
          className={clsx(
            'flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 -mb-px transition-colors cursor-pointer',
            activeTab === 'preview'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          )}
        >
          <Table size={14} />
          Preview All Cleaned Data
          {cleanedData && (
            <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono bg-emerald-50 text-emerald-700 border border-emerald-200">
              {cleanedData.is_sampled
                ? `${cleanedData.rows_out?.toLocaleString()} of ${cleanedData.total_source_rows?.toLocaleString()} rows`
                : `${cleanedData.rows_out?.toLocaleString()} rows`}
            </span>
          )}
        </button>
      </div>

      {/* ── TAB 1: RULES BUILDER ─────────────────────────────────────────── */}
      {activeTab === 'rules' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left 2 Cols: Ordered Rule Sequence */}
          <div className="lg:col-span-2 flex flex-col gap-3">
            <div className="flex items-center justify-between px-1">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Pipeline Transformation Sequence ({rules.length} steps)
              </span>
              {rules.length > 0 && (
                <button
                  type="button"
                  onClick={() => setActiveTab('preview')}
                  className="text-xs text-blue-600 hover:text-blue-800 font-medium inline-flex items-center gap-1"
                >
                  <Eye size={12} /> Preview resulting dataset
                </button>
              )}
            </div>

            {rules.length === 0 ? (
              <div className="bg-white border border-dashed border-slate-300 rounded-xl p-10 text-center flex flex-col items-center justify-center gap-2">
                <div className="p-3 bg-slate-100 text-slate-500 rounded-full">
                  <Sliders size={22} />
                </div>
                <h4 className="font-semibold text-slate-800 text-sm">No Cleaning Rules Configured</h4>
                <p className="text-xs text-slate-400 max-w-sm">
                  Add cleaning transformations to remove duplicates, impute nulls, cap outliers, or standardize columns before destination load.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setEditingRule(null);
                    setIsModalOpen(true);
                  }}
                  className="mt-2 inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-md transition-colors cursor-pointer"
                >
                  <Plus size={14} /> Add First Rule
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-2.5">
                {rules.map((rule, idx) => (
                  <div key={rule.id} className="relative flex items-center gap-2">
                    <div className="flex-1">
                      <RuleCard
                        rule={rule}
                        index={idx}
                        flowId={flowId}
                        onEdit={(r) => {
                          setEditingRule(r);
                          setIsModalOpen(true);
                        }}
                        onDelete={(id) =>
                          setDeleteRuleModal({
                            isOpen: true,
                            ruleId: id,
                            ruleName: `Rule #${idx + 1}: ${rule.rule_type.toUpperCase()} on ${rule.column_name || 'All Columns'}`,
                            isDeleting: false,
                          })
                        }
                        onToggleEnabled={handleToggleEnabled}
                      />
                    </div>

                    {/* Reorder Buttons */}
                    <div className="flex flex-col gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleMoveRule(idx, -1)}
                        className="p-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-500 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                        title="Move rule up"
                      >
                        <ArrowUp size={12} />
                      </button>
                      <button
                        type="button"
                        disabled={idx === rules.length - 1}
                        onClick={() => handleMoveRule(idx, 1)}
                        className="p-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-500 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                        title="Move rule down"
                      >
                        <ArrowDown size={12} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Right 1 Col: Rule Overview & Recommendations */}
          <div className="flex flex-col gap-4">
            {/* Rule Counts */}
            <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-sm flex flex-col gap-3">
              <h4 className="font-semibold text-slate-800 text-xs uppercase tracking-wider border-b border-slate-100 pb-2">
                Pipeline Rule Breakdown
              </h4>

              <div className="flex flex-col gap-2 text-xs">
                <div className="flex items-center justify-between text-slate-600">
                  <span className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-indigo-500" />
                    Deduplication
                  </span>
                  <span className="font-semibold text-slate-800">{counts.dedup}</span>
                </div>

                <div className="flex items-center justify-between text-slate-600">
                  <span className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-blue-500" />
                    Missing Value Imputation
                  </span>
                  <span className="font-semibold text-slate-800">{counts.impute}</span>
                </div>

                <div className="flex items-center justify-between text-slate-600">
                  <span className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-amber-500" />
                    Outlier Pruning / Capping
                  </span>
                  <span className="font-semibold text-slate-800">{counts.outlier}</span>
                </div>

                <div className="flex items-center justify-between text-slate-600">
                  <span className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                    Standardization & Regex
                  </span>
                  <span className="font-semibold text-slate-800">{counts.standardize}</span>
                </div>
              </div>
            </div>

            {/* Quick Preview Callout Card */}
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 flex flex-col gap-2.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-xs text-slate-800 flex items-center gap-1.5">
                  <Eye size={14} className="text-blue-600" /> Cleaned Preview Status
                </span>
                {cleanedData && (
                  <span className="text-[10px] font-mono text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                    Live
                  </span>
                )}
              </div>
              
              <button
                type="button"
                onClick={() => setActiveTab('preview')}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 bg-white hover:bg-slate-100 border border-slate-200 rounded-md text-xs font-semibold text-slate-700 transition-colors shadow-2xs cursor-pointer"
              >
                <Table size={13} className="text-blue-600" />
                Open Cleaned Data Preview
              </button>
            </div>        
          </div>
        </div>
      )}

      {/* ── TAB 2: PREVIEW ALL CLEANED DATA ──────────────────────────────── */}
      {activeTab === 'preview' && (
        <div className="flex flex-col gap-5">
          {/* KPI Metrics Summary Banner */}
          {cleanedData && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {/* Card 1: Total Source Rows */}
              <div className="bg-white border border-slate-200 rounded-lg p-3.5 shadow-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-slate-500 block">Total Source Rows</span>
                  <span className="text-[10px] font-mono text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-100 font-semibold">
                    Source DB
                  </span>
                </div>
                <span className="text-xl font-bold font-mono text-slate-900 block mt-1">
                  {cleanedData.total_source_rows?.toLocaleString() || cleanedData.rows_in?.toLocaleString()}
                </span>
                <span className="text-[10px] text-slate-400 block mt-0.5">
                  Raw ingested source records
                </span>
              </div>

              {/* Card 2: Exactly Rows After Cleaning */}
              <div className="bg-white border border-slate-200 rounded-lg p-3.5 shadow-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-emerald-700 block">Rows After Cleaning</span>
                  <span className="text-[10px] font-mono text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200 font-semibold">
                    Cleaned
                  </span>
                </div>
                <span className="text-xl font-bold font-mono text-emerald-700 block mt-1">
                  {(cleanedData.total_cleaned_rows !== undefined ? cleanedData.total_cleaned_rows : cleanedData.rows_out)?.toLocaleString()}
                </span>
                <span className="text-[10px] text-emerald-600/80 block mt-0.5">
                  Surviving records ready to load
                </span>
              </div>

              {/* Card 3: Dropped Records */}
              <div className="bg-white border border-slate-200 rounded-lg p-3.5 shadow-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-amber-700 block">Dropped Records</span>
                  <span className={clsx(
                    'text-[10px] font-mono px-1.5 py-0.5 rounded border font-semibold',
                    (cleanedData.total_dropped_rows || cleanedData.dropped_count || 0) > 0
                      ? 'text-red-700 bg-red-50 border-red-200'
                      : 'text-slate-600 bg-slate-100 border-slate-200'
                  )}>
                    {(cleanedData.total_dropped_rows || cleanedData.dropped_count || 0) > 0 ? 'Filtered' : 'Zero'}
                  </span>
                </div>
                <span className={clsx(
                  'text-xl font-bold font-mono block mt-1',
                  (cleanedData.total_dropped_rows || cleanedData.dropped_count || 0) > 0
                    ? 'text-red-600'
                    : 'text-slate-800'
                )}>
                  {(cleanedData.total_dropped_rows !== undefined ? cleanedData.total_dropped_rows : (cleanedData.rows_removed || 0))?.toLocaleString()}
                </span>
                <span className="text-[10px] text-slate-400 block mt-0.5">
                  {(cleanedData.total_dropped_rows || cleanedData.dropped_count || 0) > 0
                    ? 'Discarded by cleaning rules'
                    : 'No records discarded'}
                </span>
              </div>

              {/* Card 4: Retention % */}
              <div className="bg-white border border-slate-200 rounded-lg p-3.5 shadow-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-blue-700 block">Data Retention</span>
                  <span className="text-[10px] font-mono text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200 font-semibold">
                    Quality
                  </span>
                </div>
                <span className="text-xl font-bold font-mono text-blue-700 block mt-1">
                  {cleanedData.retention_pct}%
                </span>
                <span className="text-[10px] text-slate-400 block mt-0.5">
                  Pipeline preservation rate
                </span>
              </div>
            </div>
          )}

          {/* Cleaned vs Dropped Data Table Card */}
          <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden flex flex-col">
            {/* Sub-navigation bar: Cleaned Dataset vs Dropped Rows */}
            <div className="px-6 pt-3 pb-0 bg-slate-50/60 border-b border-slate-200 flex items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                {/* Cleaned View Tab */}
                <button
                  type="button"
                  onClick={() => setTableSubView('cleaned')}
                  className={clsx(
                    'flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border-b-2 -mb-px transition-colors cursor-pointer',
                    tableSubView === 'cleaned'
                      ? 'border-blue-600 text-blue-700 bg-white rounded-t-md border-t border-x border-t-slate-200 border-x-slate-200 shadow-2xs'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  )}
                >
                  <CheckCircle2 size={13} className={tableSubView === 'cleaned' ? 'text-blue-600' : 'text-slate-400'} />
                  <span>Cleaned Dataset</span>
                  <span className="ml-1 px-1.5 py-0.2 rounded-full text-[10px] font-mono bg-emerald-50 text-emerald-700 border border-emerald-200">
                    {filteredCleanedRows.length}
                  </span>
                </button>

                {/* Dropped Rows Tab */}
                <button
                  type="button"
                  onClick={() => setTableSubView('dropped')}
                  className={clsx(
                    'flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border-b-2 -mb-px transition-colors cursor-pointer',
                    tableSubView === 'dropped'
                      ? 'border-red-600 text-red-700 bg-white rounded-t-md border-t border-x border-t-slate-200 border-x-slate-200 shadow-2xs'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  )}
                >
                  <Filter size={13} className={clsx((cleanedData?.dropped_rows?.length || 0) > 0 ? 'text-red-500' : 'text-slate-400')} />
                  <span>Dropped Rows</span>
                  <span className={clsx(
                    'ml-1 px-1.5 py-0.2 rounded-full text-[10px] font-mono border',
                    (cleanedData?.dropped_rows?.length || 0) > 0
                      ? 'bg-red-50 text-red-700 border-red-200 font-bold'
                      : 'bg-slate-100 text-slate-500 border-slate-200'
                  )}>
                    {cleanedData?.dropped_rows?.length || 0}
                  </span>
                </button>
              </div>

              {/* Sample Size Selector in Sub-nav */}
              <div className="flex items-center gap-1.5 text-xs text-slate-500 pb-2">
                <span className="font-medium text-slate-600 text-[11px]">Preview Size:</span>
                <select
                  value={previewLimit}
                  onChange={(e) => {
                    setPreviewLimit(Number(e.target.value));
                    setPreviewPage(1);
                    setDroppedPage(1);
                  }}
                  className="bg-white px-2 py-1 border border-slate-200 rounded font-semibold text-slate-800 text-xs outline-none cursor-pointer"
                >
                  <option value={500}>500 rows (fast)</option>
                  <option value={1000}>1,000 rows</option>
                  <option value={5000}>5,000 rows</option>
                  <option value={0}>All Available Rows (Full Table)</option>
                </select>
              </div>
            </div>

            {/* Header with Search and Refresh */}
            <div className="px-6 py-3 border-b border-slate-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <h4 className="font-bold text-xs uppercase tracking-wider text-slate-800">
                  {tableSubView === 'cleaned' ? 'ALL CLEANED DATA' : 'DISCARDED / DROPPED RECORDS'}
                </h4>
                {cleanedData && (
                  <span className="text-[11px] text-slate-400 font-mono">
                    {tableSubView === 'cleaned'
                      ? `(${cleanedData.rules_applied_count} active rules applied)`
                      : `(${cleanedData.dropped_rows?.length || 0} rows discarded)`}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                {/* Search Box */}
                <div className="relative">
                  <Search
                    size={14}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  {tableSubView === 'cleaned' ? (
                    <input
                      type="text"
                      placeholder="Search cleaned data..."
                      value={previewSearch}
                      onChange={(e) => {
                        setPreviewSearch(e.target.value);
                        setPreviewPage(1);
                      }}
                      className="pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-md outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500 w-44 sm:w-56 transition-all"
                    />
                  ) : (
                    <input
                      type="text"
                      placeholder="Search dropped rows..."
                      value={droppedSearch}
                      onChange={(e) => {
                        setDroppedSearch(e.target.value);
                        setDroppedPage(1);
                      }}
                      className="pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-md outline-none focus:ring-1 focus:ring-red-500 focus:border-red-500 w-44 sm:w-56 transition-all"
                    />
                  )}
                </div>

                {/* Refresh Preview */}
                <button
                  type="button"
                  onClick={() => refetchCleaned()}
                  disabled={isFetchingCleaned}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-md transition-colors cursor-pointer shadow-2xs"
                  title="Re-run transformations on source"
                >
                  <RefreshCw
                    size={13}
                    className={clsx('text-slate-500', isFetchingCleaned && 'animate-spin text-blue-600')}
                  />
                  <span>Refresh</span>
                </button>
              </div>
            </div>

            {/* ── SUBVIEW 1: CLEANED TABLE ── */}
            {tableSubView === 'cleaned' && (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/70">
                        <th className="px-4 py-3 text-xs font-mono text-slate-400 w-12 text-center">
                          #
                        </th>
                        {previewColumns.map((col) => (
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
                      {isLoadingCleaned ? (
                        <tr>
                          <td
                            colSpan={previewColumns.length + 1 || 6}
                            className="px-6 py-12 text-center text-xs text-slate-500"
                          >
                            <div className="flex items-center justify-center gap-2">
                              <RefreshCw size={15} className="animate-spin text-blue-600" />
                              <span>Applying PySpark cleaning transformations on data...</span>
                            </div>
                          </td>
                        </tr>
                      ) : paginatedCleanedRows.length === 0 ? (
                        <tr>
                          <td
                            colSpan={previewColumns.length + 1 || 6}
                            className="px-6 py-10 text-center text-xs text-slate-400"
                          >
                            {previewSearch
                              ? `No records matching "${previewSearch}"`
                              : 'No cleaned records returned. Check your source connection or rules.'}
                          </td>
                        </tr>
                      ) : (
                        paginatedCleanedRows.map((row, rowIdx) => (
                          <tr
                            key={rowIdx}
                            className="hover:bg-slate-50/60 transition-colors"
                          >
                            {/* Index */}
                            <td className="px-4 py-3 text-xs font-mono text-slate-400 text-center">
                              {(previewPage - 1) * previewPageSize + rowIdx + 1}
                            </td>

                            {/* Column Values */}
                            {previewColumns.map((col) => {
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

                {/* Pagination Controls for Cleaned */}
                <div className="flex items-center justify-between px-6 py-3 bg-white border-t border-slate-200 text-xs text-slate-500">
                  <div className="flex items-center gap-2">
                    <span>Rows per page:</span>
                    <select
                      value={previewPageSize}
                      onChange={(e) => {
                        setPreviewPageSize(Number(e.target.value));
                        setPreviewPage(1);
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
                      Total: {filteredCleanedRows.length} cleaned rows
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    <span>
                      Page <span className="font-semibold text-slate-800">{previewPage}</span> of{' '}
                      <span className="font-semibold text-slate-800">{totalPages}</span>
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setPreviewPage((p) => Math.max(1, p - 1))}
                        disabled={previewPage <= 1}
                        className="p-1 rounded border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                      >
                        <ChevronLeft size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewPage((p) => Math.min(totalPages, p + 1))}
                        disabled={previewPage >= totalPages}
                        className="p-1 rounded border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                      >
                        <ChevronRight size={14} />
                      </button>
                    </div>
                  </div>
                </div>
              </>
            )}

            {/* ── SUBVIEW 2: DROPPED ROWS TABLE ── */}
            {tableSubView === 'dropped' && (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-red-50/40">
                        <th className="px-4 py-3 text-xs font-mono text-slate-400 w-12 text-center">
                          #
                        </th>
                        <th className="px-4 py-3 text-xs font-semibold text-red-700 whitespace-nowrap min-w-[200px]">
                          Drop Reason
                        </th>
                        {previewColumns.map((col) => (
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
                      {isLoadingCleaned ? (
                        <tr>
                          <td
                            colSpan={previewColumns.length + 2 || 7}
                            className="px-6 py-12 text-center text-xs text-slate-500"
                          >
                            <div className="flex items-center justify-center gap-2">
                              <RefreshCw size={15} className="animate-spin text-blue-600" />
                              <span>Evaluating dropped records...</span>
                            </div>
                          </td>
                        </tr>
                      ) : paginatedDroppedRows.length === 0 ? (
                        <tr>
                          <td
                            colSpan={previewColumns.length + 2 || 7}
                            className="px-6 py-12 text-center"
                          >
                            {droppedSearch ? (
                              <p className="text-xs text-slate-400">
                                No dropped records matching "{droppedSearch}"
                              </p>
                            ) : (
                              <div className="flex flex-col items-center justify-center gap-2.5 max-w-md mx-auto">
                                <div className="w-10 h-10 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600">
                                  <CheckCircle2 size={20} />
                                </div>
                                <h5 className="font-semibold text-slate-800 text-sm">
                                  Zero Records Dropped
                                </h5>
                                <p className="text-xs text-slate-500 leading-relaxed">
                                  All records passed your active pipeline cleaning rules with 100% data retention. When you configure Deduplication or Missing Value Imputation with 'Drop Row', discarded records will appear here for audit.
                                </p>
                              </div>
                            )}
                          </td>
                        </tr>
                      ) : (
                        paginatedDroppedRows.map((row, rowIdx) => (
                          <tr
                            key={rowIdx}
                            className="hover:bg-red-50/20 transition-colors"
                          >
                            {/* Index */}
                            <td className="px-4 py-3 text-xs font-mono text-slate-400 text-center">
                              {(droppedPage - 1) * droppedPageSize + rowIdx + 1}
                            </td>

                            {/* Drop Reason */}
                            <td className="px-4 py-3 text-xs whitespace-nowrap">
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded text-[11px] font-semibold bg-red-50 text-red-700 border border-red-200">
                                <AlertTriangle size={11} className="text-red-500 shrink-0" />
                                {row._drop_reason || 'Filtered by cleaning rule'}
                              </span>
                            </td>

                            {/* Column Values */}
                            {previewColumns.map((col) => {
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

                {/* Pagination Controls for Dropped */}
                <div className="flex items-center justify-between px-6 py-3 bg-white border-t border-slate-200 text-xs text-slate-500">
                  <div className="flex items-center gap-2">
                    <span>Rows per page:</span>
                    <select
                      value={droppedPageSize}
                      onChange={(e) => {
                        setDroppedPageSize(Number(e.target.value));
                        setDroppedPage(1);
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
                      Total: {filteredDroppedRows.length} dropped rows
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    <span>
                      Page <span className="font-semibold text-slate-800">{droppedPage}</span> of{' '}
                      <span className="font-semibold text-slate-800">{totalDroppedPages}</span>
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setDroppedPage((p) => Math.max(1, p - 1))}
                        disabled={droppedPage <= 1}
                        className="p-1 rounded border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                      >
                        <ChevronLeft size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDroppedPage((p) => Math.min(totalDroppedPages, p + 1))}
                        disabled={droppedPage >= totalDroppedPages}
                        className="p-1 rounded border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                      >
                        <ChevronRight size={14} />
                      </button>
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Transformation Execution Logs (Collapsible) */}
          {cleanedData?.logs?.length > 0 && (
            <div className="bg-slate-900 text-slate-200 rounded-xl overflow-hidden border border-slate-800">
              <button
                type="button"
                onClick={() => setShowLogs(!showLogs)}
                className="w-full px-5 py-3 flex items-center justify-between text-left hover:bg-slate-800/50 transition-colors"
              >
                <div className="flex items-center gap-2 text-xs font-mono font-medium">
                  <Terminal size={14} className="text-emerald-400" />
                  <span>PySpark Transformation Engine Execution Log</span>
                  <span className="px-1.5 py-0.2 rounded text-[10px] bg-slate-800 text-slate-400">
                    {cleanedData.logs.length} entries
                  </span>
                </div>
                <ChevronDown
                  size={14}
                  className={clsx('text-slate-400 transition-transform', showLogs && 'rotate-180')}
                />
              </button>

              {showLogs && (
                <div className="px-5 py-3 border-t border-slate-800 max-h-48 overflow-y-auto font-mono text-[11px] leading-relaxed space-y-1 text-slate-300">
                  {cleanedData.logs.map((line, idx) => (
                    <div key={idx} className="flex items-start gap-2">
                      <span className="text-slate-600 select-none">{idx + 1}.</span>
                      <span className={clsx(line.includes('->') ? 'text-emerald-400 font-medium' : 'text-slate-300')}>
                        {line}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Navigation Footer */}
      <div className="flex items-center justify-between pt-4">
        <button
          type="button"
          onClick={() => navigate(`/flows/${flowId}/staging`)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-md transition-colors"
        >
          <ArrowLeft size={14} />
          Back to Staging
        </button>

        <button
          type="button"
          onClick={() => navigate(`/flows/${flowId}/load`)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-md transition-colors shadow-sm"
        >
          Proceed to Destination Load
          <ArrowRight size={14} />
        </button>
      </div>

      {/* Rule Config Modal */}
      <RuleConfigModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setEditingRule(null);
        }}
        onSave={handleSaveModal}
        rule={editingRule}
        availableColumns={availableColumns}
      />

      {/* Delete Rule Confirmation Modal */}
      <ConfirmationModal
        isOpen={deleteRuleModal.isOpen}
        onClose={() => setDeleteRuleModal({ isOpen: false, ruleId: null, ruleName: '', isDeleting: false })}
        onConfirm={handleConfirmDeleteRule}
        title="Delete Cleaning Rule"
        message="Are you sure you want to remove this transformation rule? The cleaned data preview will immediately recalculate without this step."
        itemName={deleteRuleModal.ruleName}
        confirmText="Remove Rule"
        variant="danger"
        isLoading={deleteRuleModal.isDeleting}
      />
    </div>
  );
}