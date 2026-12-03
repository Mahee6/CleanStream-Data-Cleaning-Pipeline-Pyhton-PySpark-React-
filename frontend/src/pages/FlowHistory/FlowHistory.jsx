import React, { useState, Fragment } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { History, Play, ArrowLeft, Terminal, ChevronDown, ChevronRight, Clock, CheckCircle2, XCircle } from 'lucide-react';
import clsx from 'clsx';

import PageHeader from '../../components/layout/PageHeader.jsx';
import StatusBadge from '../../components/StatusBadge/StatusBadge.jsx';
import { getFlow } from '../../api/flows.js';
import { getRuns, executePipeline } from '../../api/load.js';

export default function FlowHistory() {
  const { flowId } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [expandedRunId, setExpandedRunId] = useState(null);

  const { data: flow } = useQuery({
    queryKey: ['flow', flowId],
    queryFn: () => getFlow(flowId),
  });

  const { data: runData, isLoading } = useQuery({
    queryKey: ['runs', flowId],
    queryFn: () => getRuns(flowId),
    refetchInterval: 3000,
  });

  const executeMutation = useMutation({
    mutationFn: () => executePipeline(flowId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['runs', flowId] }),
  });

  const runs = runData?.items || [];

  const toggleExpand = (id) => {
    setExpandedRunId(expandedRunId === id ? null : id);
  };

  return (
    <div className="p-8 max-w-6xl mx-auto flex flex-col gap-6">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => navigate(`/flows/${flowId}/load`)}
          className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-800 transition-colors"
        >
          <ArrowLeft size={13} /> Back to Flow Builder
        </button>
      </div>

      <PageHeader
        title={`${flow?.name || 'Pipeline'} — Execution History`}
        subtitle="Review audit trails, row telemetry, processing durations, and logs for each PySpark execution."
      >
        <button
          type="button"
          onClick={() => executeMutation.mutate()}
          disabled={executeMutation.isPending}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-md transition-colors shadow-sm"
        >
          <Play size={14} />
          Trigger New Run
        </button>
      </PageHeader>

      {/* Runs Table */}
      <div className="bg-white border border-slate-200 rounded-lg shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                <th className="w-10 px-4 py-3"></th>
                <th className="px-4 py-3">Run ID</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Started</th>
                <th className="px-4 py-3">Duration</th>
                <th className="px-4 py-3">Rows In</th>
                <th className="px-4 py-3">Rows Out</th>
                <th className="px-4 py-3">Retention</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan={8} className="px-6 py-12 text-center text-xs text-slate-400">
                    Loading execution history...
                  </td>
                </tr>
              ) : runs.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-6 py-16 text-center">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <div className="p-3 bg-slate-100 text-slate-400 rounded-full">
                        <History size={22} />
                      </div>
                      <span className="font-semibold text-slate-700 text-sm">No runs recorded yet</span>
                      <p className="text-xs text-slate-400 max-w-xs text-center">
                        Trigger your first run from the Load step or click 'Trigger New Run' above.
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                runs.map((run) => {
                  const isExpanded = expandedRunId === run.id;
                  const duration =
                    run.started_at && run.completed_at
                      ? `${Math.max(1, Math.round((new Date(run.completed_at) - new Date(run.started_at)) / 1000))}s`
                      : run.started_at
                      ? 'running...'
                      : '-';

                  const retention =
                    run.rows_in && run.rows_out != null
                      ? `${Math.round((run.rows_out / run.rows_in) * 100)}%`
                      : '-';

                  return (
                    <React.Fragment key={run.id}>
                      <tr
                        onClick={() => toggleExpand(run.id)}
                        className={clsx(
                          'cursor-pointer transition-colors',
                          isExpanded ? 'bg-slate-50/80' : 'hover:bg-slate-50/50'
                        )}
                      >
                        <td className="px-4 py-3 text-slate-400">
                          {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                        </td>
                        <td className="px-4 py-3 font-mono font-bold text-xs text-slate-800">
                          #{run.id}
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge status={run.status} />
                        </td>
                        <td className="px-4 py-3 text-xs font-mono text-slate-600">
                          {run.started_at ? new Date(run.started_at).toLocaleString() : '-'}
                        </td>
                        <td className="px-4 py-3 text-xs font-mono text-slate-600">
                          {duration}
                        </td>
                        <td className="px-4 py-3 text-xs font-mono text-slate-700">
                          {run.rows_in != null ? run.rows_in.toLocaleString() : '-'}
                        </td>
                        <td className="px-4 py-3 text-xs font-mono font-semibold text-blue-600">
                          {run.rows_out != null ? run.rows_out.toLocaleString() : '-'}
                        </td>
                        <td className="px-4 py-3 text-xs font-mono text-slate-700">
                          {retention}
                        </td>
                      </tr>

                      {/* Expandable Logs Row */}
                      {isExpanded && (
                        <tr>
                          <td colSpan={8} className="p-0 border-b border-slate-200">
                            <div className="p-4 bg-slate-900 text-slate-100 font-mono text-xs max-h-72 overflow-y-auto">
                              <div className="flex items-center gap-2 pb-2 text-slate-400 border-b border-slate-800 text-[11px]">
                                <Terminal size={13} />
                                PySpark Execution Telemetry Log (Run #{run.id})
                              </div>
                              <pre className="pt-2 whitespace-pre-wrap leading-relaxed text-emerald-400">
                                {run.logs || 'No log output recorded for this run.'}
                              </pre>
                              {run.error_message && (
                                <div className="mt-2 p-2 bg-red-950/70 border border-red-800 rounded text-red-400">
                                  {run.error_message}
                                </div>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}