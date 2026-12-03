import { useState, useMemo } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Layers,
  Database,
  Table,
  Sparkles,
  HardDriveDownload,
  History,
  Plus,
  ChevronDown,
  CheckCircle2,
  Circle,
  GitBranch,
  Waves,
  ShieldCheck,
} from 'lucide-react';
import clsx from 'clsx';

import { getFlows, getFlow } from '../../api/flows.js';
import CreateFlowModal from '../../pages/Dashboard/CreateFlowModal.jsx';

export default function Sidebar() {
  const location = useLocation();
  const navigate = useNavigate();
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);

  // Extract flowId from URL if present (e.g. /flows/123/source)
  const flowMatch = location.pathname.match(/\/flows\/(\d+)/);
  const currentUrlFlowId = flowMatch ? Number(flowMatch[1]) : null;

  // Query all flows for list and switching
  const { data: flowsData } = useQuery({
    queryKey: ['flows'],
    queryFn: () => getFlows({ limit: 100 }),
  });

  const flows = flowsData?.items || [];

  // Determine active flow
  const activeFlowId = useMemo(() => {
    if (currentUrlFlowId) return currentUrlFlowId;
    if (flows.length > 0) return flows[0].id;
    return null;
  }, [currentUrlFlowId, flows]);

  // Query active flow details (including wizard status)
  const { data: activeFlow } = useQuery({
    queryKey: ['flow', activeFlowId],
    queryFn: () => getFlow(activeFlowId),
    enabled: !!activeFlowId,
  });

  // Determine current stage for path switching
  const currentStage = useMemo(() => {
    if (location.pathname.includes('/source')) return 'source';
    if (location.pathname.includes('/staging')) return 'staging';
    if (location.pathname.includes('/cleaning')) return 'cleaning';
    if (location.pathname.includes('/load')) return 'load';
    if (location.pathname.includes('/history')) return 'history';
    return 'source';
  }, [location.pathname]);

  const handleSelectFlow = (id) => {
    setIsDropdownOpen(false);
    navigate(`/flows/${id}/${currentStage}`);
  };

  const isDashboardActive = location.pathname === '/dashboard' || location.pathname === '/';

  const PIPELINE_STEPS = [
    {
      id: 'source',
      stepNum: 1,
      label: 'Data Source',
      subtitle: 'Ingest raw data',
      icon: Database,
      isDone: activeFlow?.wizard_status?.source_configured,
      path: activeFlowId ? `/flows/${activeFlowId}/source` : '/dashboard',
    },
    {
      id: 'staging',
      stepNum: 2,
      label: 'Data Staging',
      subtitle: 'Profile & types',
      icon: Table,
      isDone: activeFlow?.wizard_status?.profiling_done,
      path: activeFlowId ? `/flows/${activeFlowId}/staging` : '/dashboard',
    },
    {
      id: 'cleaning',
      stepNum: 3,
      label: 'Data Cleaning',
      subtitle: 'Transform rules',
      icon: Sparkles,
      isDone: activeFlow?.wizard_status?.rules_configured,
      path: activeFlowId ? `/flows/${activeFlowId}/cleaning` : '/dashboard',
    },
    {
      id: 'load',
      stepNum: 4,
      label: 'Load',
      subtitle: 'Write to target',
      icon: HardDriveDownload,
      isDone: activeFlow?.wizard_status?.load_configured,
      path: activeFlowId ? `/flows/${activeFlowId}/load` : '/dashboard',
    },
  ];

  return (
    <>
      <aside className="flex flex-col w-64 min-w-[256px] bg-white border-r border-slate-200 h-full select-none">
        {/* Logo Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <div className="flex items-center gap-2.5">
            <div className="flex items-center justify-center w-8 h-8 bg-blue-600 rounded-lg shadow-sm">
              <Waves className="w-4 h-4 text-white" size={18} />
            </div>
            <div>
              <span className="text-sm font-bold text-slate-900 tracking-tight">
                Clear<span className="text-blue-600">Stream</span>
              </span>
              <p className="text-[10px] text-slate-400 font-medium leading-none mt-0.5">
                PySpark Pipeline Engine
              </p>
            </div>
          </div>
        </div>

        {/* Global Overview Section */}
        <div className="px-3 pt-4 pb-2">
          <NavLink
            to="/dashboard"
            className={clsx(
              'flex items-center justify-between px-3 py-2 rounded-md text-xs font-semibold transition-colors',
              isDashboardActive
                ? 'bg-blue-50 text-blue-700 font-bold border border-blue-100 shadow-sm'
                : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
            )}
          >
            <div className="flex items-center gap-2.5">
              <Layers size={16} className={isDashboardActive ? 'text-blue-600' : 'text-slate-400'} />
              <span>Flows Overview</span>
            </div>
            <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono bg-slate-200/70 text-slate-700 font-medium">
              {flows.length}
            </span>
          </NavLink>
        </div>

        {/* Flow Selector & Isolation Banner */}
        <div className="px-3 py-2 border-t border-slate-100">
          <div className="flex items-center justify-between px-2 mb-1.5">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
              Selected Flow
            </span>
            <button
              type="button"
              onClick={() => setIsCreateOpen(true)}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 hover:text-blue-800 transition-colors"
              title="Create a new isolated flow"
            >
              <Plus size={12} />
              <span>New</span>
            </button>
          </div>

          {flows.length > 0 ? (
            <div className="relative">
              <button
                type="button"
                onClick={() => setIsDropdownOpen(!isDropdownOpen)}
                className="w-full flex items-center justify-between p-2 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 transition-colors text-left group"
              >
                <div className="flex-1 min-w-0 pr-2">
                  <span className="block text-xs font-semibold text-slate-800 truncate">
                    {activeFlow?.name || 'Select a Flow'}
                  </span>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <span
                      className={clsx(
                        'inline-block w-1.5 h-1.5 rounded-full',
                        activeFlow?.status === 'active'
                          ? 'bg-green-500'
                          : activeFlow?.status === 'running'
                          ? 'bg-blue-500 animate-pulse'
                          : 'bg-slate-400'
                      )}
                    />
                    <span className="text-[10px] font-mono text-slate-500 capitalize">
                      {activeFlow?.status || 'draft'} • ID #{activeFlow?.id || activeFlowId}
                    </span>
                  </div>
                </div>
                <ChevronDown
                  size={14}
                  className={clsx(
                    'text-slate-400 transition-transform duration-150',
                    isDropdownOpen && 'rotate-180'
                  )}
                />
              </button>

              {/* Dropdown Menu */}
              {isDropdownOpen && (
                <div className="absolute left-0 right-0 top-full mt-1.5 bg-white border border-slate-200 rounded-lg shadow-lg z-30 py-1 max-h-56 overflow-y-auto">
                  <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400 border-b border-slate-100">
                    Switch Active Flow
                  </div>
                  {flows.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => handleSelectFlow(f.id)}
                      className={clsx(
                        'w-full text-left px-3 py-2 text-xs transition-colors flex items-center justify-between truncate',
                        f.id === activeFlowId
                          ? 'bg-blue-50 text-blue-700 font-semibold'
                          : 'text-slate-700 hover:bg-slate-50'
                      )}
                    >
                      <div className="truncate pr-2">
                        <span className="block truncate">{f.name}</span>
                        <span className="text-[10px] text-slate-400">Flow #{f.id}</span>
                      </div>
                      {f.id === activeFlowId && (
                        <CheckCircle2 size={13} className="text-blue-600 shrink-0" />
                      )}
                    </button>
                  ))}
                  <div className="border-t border-slate-100 p-1">
                    <button
                      type="button"
                      onClick={() => {
                        setIsDropdownOpen(false);
                        setIsCreateOpen(true);
                      }}
                      className="w-full flex items-center justify-center gap-1.5 py-1.5 text-xs text-blue-600 hover:bg-blue-50 rounded font-medium transition-colors"
                    >
                      <Plus size={13} />
                      Create New Flow
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setIsCreateOpen(true)}
              className="w-full p-2.5 rounded-lg border border-dashed border-slate-300 hover:border-blue-400 text-slate-500 hover:text-blue-600 text-xs font-medium text-center transition-colors flex items-center justify-center gap-1.5"
            >
              <Plus size={14} />
              <span>Create First Flow</span>
            </button>
          )}
        </div>

        {/* Pipeline Stages Navigation (Strictly Isolated by Active Flow) */}
        <div className="flex-1 px-3 py-3 overflow-y-auto space-y-1">
          <div className="px-2 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
            Pipeline Steps
          </div>

          {PIPELINE_STEPS.map((step) => {
            const Icon = step.icon;
            const isStepActive = location.pathname.includes(`/${step.id}`);

            return (
              <NavLink
                key={step.id}
                to={step.path}
                className={clsx(
                  'flex items-center justify-between px-3 py-2 rounded-lg text-xs transition-all relative group',
                  isStepActive
                    ? 'bg-blue-600 text-white font-semibold shadow-sm'
                    : 'text-slate-700 hover:bg-slate-100'
                )}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className={clsx(
                      'w-5 h-5 rounded flex items-center justify-center shrink-0 text-[10px] font-bold font-mono',
                      isStepActive
                        ? 'bg-white/20 text-white'
                        : step.isDone
                        ? 'bg-green-100 text-green-700'
                        : 'bg-slate-100 text-slate-500'
                    )}
                  >
                    {step.stepNum}
                  </div>
                  <div className="truncate">
                    <span className="block truncate leading-tight">{step.label}</span>
                    <span
                      className={clsx(
                        'text-[10px] block leading-tight mt-0.5',
                        isStepActive ? 'text-blue-100' : 'text-slate-400'
                      )}
                    >
                      {step.subtitle}
                    </span>
                  </div>
                </div>

                {step.isDone ? (
                  <CheckCircle2
                    size={14}
                    className={clsx(
                      'shrink-0',
                      isStepActive ? 'text-white' : 'text-green-600'
                    )}
                  />
                ) : (
                  <Circle
                    size={12}
                    className={clsx(
                      'shrink-0',
                      isStepActive ? 'text-white/40' : 'text-slate-300'
                    )}
                  />
                )}
              </NavLink>
            );
          })}

          {/* History / Runs for this flow */}
          <div className="pt-2">
            <NavLink
              to={activeFlowId ? `/flows/${activeFlowId}/history` : '/dashboard'}
              className={clsx(
                'flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs transition-all',
                location.pathname.includes('/history')
                  ? 'bg-blue-50 text-blue-700 font-semibold border border-blue-200'
                  : 'text-slate-600 hover:bg-slate-100'
              )}
            >
              <History size={16} className={location.pathname.includes('/history') ? 'text-blue-600' : 'text-slate-400'} />
              <div>
                <span className="block leading-tight font-medium">Run History</span>
                <span className="text-[10px] text-slate-400 block leading-tight mt-0.5">Execution logs</span>
              </div>
            </NavLink>
          </div>
        </div>        
      </aside>
      {/* Create Flow Modal */}
      <CreateFlowModal isOpen={isCreateOpen} onClose={() => setIsCreateOpen(false)} />
    </>
  );
}
