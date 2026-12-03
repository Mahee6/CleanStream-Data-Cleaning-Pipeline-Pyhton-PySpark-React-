import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Search, Layers, Play, History, Trash2, ArrowRight, CheckCircle2, Clock } from 'lucide-react';
import PageHeader from '../../components/layout/PageHeader.jsx';
import StatusBadge from '../../components/StatusBadge/StatusBadge.jsx';
import CreateFlowModal from './CreateFlowModal.jsx';
import ConfirmationModal from '../../components/ConfirmationModal/ConfirmationModal.jsx';
import { getFlows, deleteFlow } from '../../api/flows.js';

export default function Dashboard() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchTerm, setSearchTerm] = useState('');
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  // Delete confirmation modal state
  const [deleteModal, setDeleteModal] = useState({
    isOpen: false,
    flowId: null,
    flowName: '',
    isDeleting: false,
  });

  const { data, isLoading, isError } = useQuery({
    queryKey: ['flows', searchTerm],
    queryFn: () => getFlows({ search: searchTerm || undefined }),
  });

  const deleteMutation = useMutation({
    mutationFn: deleteFlow,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['flows'] }),
  });

  const flows = data?.items || [];
  const totalFlows = flows.length;
  const activeFlows = flows.filter((f) => f.status === 'active').length;

  const handleDeleteClick = (flow, e) => {
    e.stopPropagation();
    setDeleteModal({
      isOpen: true,
      flowId: flow.id,
      flowName: flow.name,
      isDeleting: false,
    });
  };

  const handleConfirmDelete = async () => {
    if (!deleteModal.flowId) return;
    setDeleteModal((prev) => ({ ...prev, isDeleting: true }));
    try {
      await deleteMutation.mutateAsync(deleteModal.flowId);
      setDeleteModal({ isOpen: false, flowId: null, flowName: '', isDeleting: false });
    } catch (err) {
      console.error('Failed to delete flow:', err);
      setDeleteModal((prev) => ({ ...prev, isDeleting: false }));
    }
  };

  return (
    <div className="p-8 max-w-7xl mx-auto flex flex-col gap-6">
      {/* Top Header */}
      <PageHeader
        title="Data Pipelines"
        subtitle="Manage end-to-end PySpark extraction, profiling, cleaning, and loading flows."
      >
        <button
          type="button"
          onClick={() => setIsCreateOpen(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-md transition-colors shadow-sm"
        >
          <Plus size={15} />
          Create Pipeline
        </button>
      </PageHeader>

      {/* Metric Cards Row */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-sm">
          <span className="text-xs font-medium text-slate-500 block">Total Pipelines</span>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-800">{totalFlows}</span>
            <span className="text-xs text-slate-400">configured</span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-sm">
          <span className="text-xs font-medium text-slate-500 block">Active Pipelines</span>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-green-600">{activeFlows}</span>
            <span className="text-xs text-slate-400">production ready</span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-sm">
          <span className="text-xs font-medium text-slate-500 block">Execution Engine</span>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-sm font-semibold text-slate-700">PySpark 3.5</span>
            <span className="text-xs text-blue-600 font-mono">Local / Cluster</span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-sm">
          <span className="text-xs font-medium text-slate-500 block">Metadata Store</span>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-sm font-semibold text-slate-700">Azure Database</span>
            <span className="text-xs text-slate-400 font-mono">MySQL 8.0</span>
          </div>
        </div>
      </div>

      {/* Filter and Table Container */}
      <div className="bg-white border border-slate-200 rounded-lg shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="relative flex-1 max-w-sm">
            <Search size={15} className="absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              placeholder="Search pipelines by name..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-md focus:bg-white focus:ring-1 focus:ring-blue-500 outline-none transition-colors"
            />
          </div>
        </div>

        {/* Pipelines Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                <th className="px-6 py-3">Pipeline</th>
                <th className="px-6 py-3">Status</th>
                <th className="px-6 py-3">Flow Steps Progress</th>
                <th className="px-6 py-3">Created</th>
                <th className="px-6 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan={5} className="px-6 py-12 text-center text-xs text-slate-400">
                    Loading pipelines...
                  </td>
                </tr>
              ) : flows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-16 text-center">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <div className="p-3 bg-slate-100 text-slate-400 rounded-full">
                        <Layers size={24} />
                      </div>
                      <span className="font-semibold text-slate-700 text-sm">No pipelines found</span>
                      <p className="text-xs text-slate-400 max-w-xs text-center">
                        Create your first PySpark data cleaning pipeline to connect data sources and configure transformations.
                      </p>
                      <button
                        type="button"
                        onClick={() => setIsCreateOpen(true)}
                        className="mt-2 inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-md transition-colors"
                      >
                        <Plus size={14} /> Create Pipeline
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                flows.map((flow) => {
                  const ws = flow.wizard_status || {};
                  const stepsCompleted = [
                    ws.source_configured,
                    ws.profiling_done,
                    ws.rules_configured,
                    ws.load_configured,
                  ].filter(Boolean).length;

                  return (
                    <tr
                      key={flow.id}
                      onClick={() => navigate(`/flows/${flow.id}/source`)}
                      className="hover:bg-slate-50/80 cursor-pointer transition-colors"
                    >
                      <td className="px-6 py-4">
                        <div className="flex flex-col">
                          <span className="font-semibold text-slate-800 text-sm hover:text-blue-600">
                            {flow.name}
                          </span>
                          {flow.description && (
                            <span className="text-xs text-slate-500 truncate max-w-md mt-0.5">
                              {flow.description}
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-6 py-4">
                        <StatusBadge status={flow.status} />
                      </td>

                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2">
                          <div className="flex items-center gap-1">
                            <span className="text-xs font-semibold text-slate-700">{stepsCompleted}/4</span>
                            <span className="text-[11px] text-slate-400">steps</span>
                          </div>
                          {/* Mini step dots */}
                          <div className="flex items-center gap-1">
                            {[
                              { label: 'Source', done: ws.source_configured },
                              { label: 'Staging', done: ws.profiling_done },
                              { label: 'Cleaning', done: ws.rules_configured },
                              { label: 'Load', done: ws.load_configured },
                            ].map((s, idx) => (
                              <span
                                key={idx}
                                title={`${s.label}: ${s.done ? 'Configured' : 'Pending'}`}
                                className={`w-2 h-2 rounded-full ${s.done ? 'bg-blue-600' : 'bg-slate-200'}`}
                              />
                            ))}
                          </div>
                        </div>
                      </td>

                      <td className="px-6 py-4 text-xs text-slate-500 font-mono">
                        {flow.created_at ? new Date(flow.created_at).toLocaleDateString() : '-'}
                      </td>

                      <td className="px-6 py-4 text-right">
                        <div className="flex items-center justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            onClick={() => navigate(`/flows/${flow.id}/history`)}
                            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-md transition-colors"
                            title="Execution History"
                          >
                            <History size={16} />
                          </button>
                          <button
                            type="button"
                            onClick={() => navigate(`/flows/${flow.id}/load`)}
                            className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-md transition-colors"
                            title="Run Pipeline"
                          >
                            <Play size={16} />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => handleDeleteClick(flow, e)}
                            className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors"
                            title="Delete Pipeline"
                          >
                            <Trash2 size={16} />
                          </button>
                          <button
                            type="button"
                            onClick={() => navigate(`/flows/${flow.id}/source`)}
                            className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-md transition-colors"
                            title="Open Flow Builder"
                          >
                            <ArrowRight size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <CreateFlowModal isOpen={isCreateOpen} onClose={() => setIsCreateOpen(false)} />

      {/* Delete Pipeline Confirmation Modal */}
      <ConfirmationModal
        isOpen={deleteModal.isOpen}
        onClose={() => setDeleteModal({ isOpen: false, flowId: null, flowName: '', isDeleting: false })}
        onConfirm={handleConfirmDelete}
        title="Delete Data Pipeline"
        message="Are you sure you want to delete this pipeline? All staged column configurations, cleaning rules, and run execution histories for this pipeline will be permanently purged."
        itemName={deleteModal.flowName}
        confirmText="Delete Pipeline"
        variant="danger"
        isLoading={deleteModal.isDeleting}
      />
    </div>
  );
}