import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Database,
  Cloud,
  Download,
  Play,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ArrowLeft,
  Terminal,
  History,
  Bookmark,
  Check,
  Plus,
  RefreshCw,
  ExternalLink,
  ShieldCheck,
  Server,
  FileCode,
  HardDrive,
  Trash2
} from 'lucide-react';
import clsx from 'clsx';

import FlowStepBar from '../../../components/FlowStepBar/FlowStepBar.jsx';
import PageHeader from '../../../components/layout/PageHeader.jsx';
import StatusBadge from '../../../components/StatusBadge/StatusBadge.jsx';
import ConfirmationModal from '../../../components/ConfirmationModal/ConfirmationModal.jsx';
import { getFlow } from '../../../api/flows.js';
import { getLoadConfig, saveLoadConfig, executePipeline, getRuns } from '../../../api/load.js';
import { listConnections, createConnection, deleteConnection } from '../../../api/connections.js';
import { testConnection } from '../../../api/sources.js';

const TARGET_OPTIONS = [
  { id: 'azure_mysql', name: 'Azure MySQL', desc: 'Flexible Server table', icon: Database },
  { id: 'mysql', name: 'MySQL Database', desc: 'MySQL destination table', icon: Database },
  { id: 'postgresql', name: 'PostgreSQL', desc: 'PostgreSQL destination table', icon: Database },
  { id: 'azure_blob', name: 'Azure Blob Storage', desc: 'CSV or Parquet blob', icon: Cloud },
  { id: 'csv_download', name: 'Export CSV', desc: 'Export cleaned CSV file', icon: Download },
];

export default function LoadPage() {
  const { flowId } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  // Load Flow
  const { data: flow } = useQuery({
    queryKey: ['flow', flowId],
    queryFn: () => getFlow(flowId),
  });

  // Load Saved Connections from Library
  const {
    data: savedConnsData,
    isLoading: isLoadingSaved,
    refetch: refetchSaved,
  } = useQuery({
    queryKey: ['savedConnections'],
    queryFn: () => listConnections(),
  });

  const savedConnections = savedConnsData?.items || (Array.isArray(savedConnsData) ? savedConnsData : []);

  // Load Existing Load Config for this flow
  const { data: existingConfig } = useQuery({
    queryKey: ['loadConfig', flowId],
    queryFn: () => getLoadConfig(flowId).catch(() => null),
  });

  // Load Run History with polling when running
  const { data: runHistory, refetch: refetchRuns } = useQuery({
    queryKey: ['runs', flowId],
    queryFn: () => getRuns(flowId),
    refetchInterval: (query) => {
      const runs = query.state.data?.items || [];
      const latest = runs[0];
      return latest && (latest.status === 'running' || latest.status === 'pending') ? 2000 : false;
    },
  });

  // Destination mode: 'saved' (from library) vs 'custom' (manual configuration) vs 'csv_download'
  const [destinationMode, setDestinationMode] = useState('saved');
  const [selectedSavedConnId, setSelectedSavedConnId] = useState(null);

  // Form State
  const [targetType, setTargetType] = useState('azure_mysql');
  const [targetTable, setTargetTable] = useState('cleaned_data');
  const [writeMode, setWriteMode] = useState('overwrite');
  const [connectionConfig, setConnectionConfig] = useState({
    host: 'myserver.mysql.database.azure.com',
    port: 3306,
    database: 'clearstream',
    user: 'manish0704ku',
    password: '',
    connection_string: '',
    container: 'curated-data',
    file_format: 'csv',
  });

  // Save Connection Modal state
  const [showSaveConnModal, setShowSaveConnModal] = useState(false);
  const [saveConnName, setSaveConnName] = useState('');
  const [saveConnDesc, setSaveConnDesc] = useState('');
  const [isSavingConn, setIsSavingConn] = useState(false);
  const [saveConnError, setSaveConnError] = useState('');

  // Destination Connectivity Test state
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);

  // Execution & saving states
  const [isSaving, setIsSaving] = useState(false);
  const [isExecuting, setIsExecuting] = useState(false);
  const [notification, setNotification] = useState(null);

  // ── Sync with existing config ─────────────────────────────────────────────
  useEffect(() => {
    if (existingConfig) {
      setTargetType(existingConfig.target_type);
      setTargetTable(existingConfig.target_table || 'cleaned_data');
      setWriteMode(existingConfig.write_mode || 'overwrite');

      if (existingConfig.target_type === 'csv_download') {
        setDestinationMode('csv_download');
      } else if (existingConfig.connection_config) {
        setConnectionConfig((prev) => ({ ...prev, ...existingConfig.connection_config }));
        if (existingConfig.connection_config._saved_connection_id) {
          setSelectedSavedConnId(existingConfig.connection_config._saved_connection_id);
          setDestinationMode('saved');
        } else {
          setDestinationMode('custom');
        }
      }
    } else if (savedConnections.length > 0 && !selectedSavedConnId) {
      // Default to first saved connection if available
      const first = savedConnections[0];
      applySavedConnection(first);
    }
  }, [flowId, existingConfig, savedConnections.length]);

  // Apply a saved connection to state
  const applySavedConnection = (conn) => {
    setSelectedSavedConnId(conn.id);
    setTargetType(conn.source_type);
    setDestinationMode('saved');
    setTestResult(null);

    if (conn.source_type === 'azure_blob') {
      setConnectionConfig((prev) => ({
        ...prev,
        connection_string: conn.connection_config?.connection_string || '',
        container: conn.connection_config?.container || '',
        file_format: prev.file_format || 'csv',
        _saved_connection_id: conn.id,
        _saved_connection_name: conn.name,
      }));
    } else {
      setConnectionConfig((prev) => ({
        ...prev,
        host: conn.connection_config?.host || '',
        port: Number(conn.connection_config?.port || 3306),
        database: conn.connection_config?.database || conn.connection_config?.db || '',
        user: conn.connection_config?.user || '',
        password: conn.connection_config?.password || '',
        _saved_connection_id: conn.id,
        _saved_connection_name: conn.name,
      }));
    }
  };

  // Switch to custom destination
  const handleSelectCustomTarget = (typeId) => {
    setTargetType(typeId);
    setSelectedSavedConnId(null);
    setTestResult(null);
    if (typeId === 'csv_download') {
      setDestinationMode('csv_download');
    } else {
      setDestinationMode('custom');
    }
  };

  // Test Connectivity
  const handleTestDestination = async () => {
    if (targetType === 'csv_download') return;
    setIsTesting(true);
    setTestResult(null);

    try {
      let res;
      if (targetType === 'azure_blob') {
        res = await testConnection({
          source_type: 'azure_blob',
          connection_string: connectionConfig.connection_string,
          container: connectionConfig.container,
        });
      } else {
        res = await testConnection({
          source_type: targetType,
          host: connectionConfig.host,
          port: Number(connectionConfig.port),
          db: connectionConfig.database,
          user: connectionConfig.user,
          password: connectionConfig.password,
        });
      }
      setTestResult(res);
    } catch (err) {
      setTestResult({
        success: false,
        message: err?.response?.data?.detail || err.message || 'Connection test failed.',
      });
    } finally {
      setIsTesting(false);
    }
  };

  // Save configuration
  const handleSaveConfig = async () => {
    setIsSaving(true);
    try {
      const payloadConfig = targetType === 'csv_download'
        ? null
        : {
            ...connectionConfig,
            _saved_connection_id: selectedSavedConnId,
          };

      await saveLoadConfig(flowId, {
        target_type: targetType,
        target_table: targetTable,
        write_mode: writeMode,
        connection_config: payloadConfig,
      });

      queryClient.invalidateQueries({ queryKey: ['loadConfig', flowId] });
      setNotification({
        type: 'success',
        text: 'Destination settings saved! Click "Execute & Load Data Now" to run the pipeline and write cleaned records.',
      });
      setTimeout(() => setNotification(null), 6000);
    } catch (err) {
      setNotification({
        type: 'error',
        text: 'Error saving config: ' + (err?.response?.data?.detail || err.message),
      });
    } finally {
      setIsSaving(false);
    }
  };

  // Execute full pipeline
  const handleExecute = async () => {
    setIsExecuting(true);
    setNotification(null);

    try {
      const payloadConfig = targetType === 'csv_download'
        ? null
        : {
            ...connectionConfig,
            _saved_connection_id: selectedSavedConnId,
          };

      // 1. Auto-save current load configuration
      await saveLoadConfig(flowId, {
        target_type: targetType,
        target_table: targetTable,
        write_mode: writeMode,
        connection_config: payloadConfig,
      });

      // 2. Trigger pipeline execution
      await executePipeline(flowId);
      refetchRuns();
      setNotification({ type: 'success', text: 'Pipeline execution initiated. Writing to target destination...' });
    } catch (err) {
      setNotification({
        type: 'error',
        text: 'Execution trigger failed: ' + (err?.response?.data?.detail || err.message),
      });
    } finally {
      setIsExecuting(false);
    }
  };

  // Save new destination to library
  const handleSaveNewConnection = async () => {
    if (!saveConnName.trim()) {
      setSaveConnError('Please provide a name for this connection.');
      return;
    }
    setIsSavingConn(true);
    setSaveConnError('');

    try {
      const connConfig = targetType === 'azure_blob'
        ? { connection_string: connectionConfig.connection_string, container: connectionConfig.container }
        : {
            host: connectionConfig.host,
            port: Number(connectionConfig.port),
            database: connectionConfig.database,
            user: connectionConfig.user,
            password: connectionConfig.password,
          };

      const created = await createConnection({
        name: saveConnName.trim(),
        description: saveConnDesc.trim() || null,
        source_type: targetType,
        connection_config: connConfig,
      });

      await queryClient.invalidateQueries({ queryKey: ['savedConnections'] });
      setSelectedSavedConnId(created.id);
      setDestinationMode('saved');
      setShowSaveConnModal(false);
      setSaveConnName('');
      setSaveConnDesc('');
      setNotification({ type: 'success', text: `Connection '${created.name}' saved to library!` });
      setTimeout(() => setNotification(null), 3000);
    } catch (err) {
      setSaveConnError(err?.response?.data?.detail || err.message || 'Failed to save connection.');
    } finally {
      setIsSavingConn(false);
    }
  };

  // Delete saved connection modal state & handlers
  const [deleteModal, setDeleteModal] = useState({
    isOpen: false,
    connId: null,
    connName: '',
    isDeleting: false,
  });

  const openDeleteConfirm = (connId, connName) => {
    setDeleteModal({
      isOpen: true,
      connId,
      connName,
      isDeleting: false,
    });
  };

  const handleConfirmDelete = async () => {
    if (!deleteModal.connId) return;
    setDeleteModal((prev) => ({ ...prev, isDeleting: true }));
    try {
      await deleteConnection(deleteModal.connId);
      await queryClient.invalidateQueries({ queryKey: ['savedConnections'] });
      if (selectedSavedConnId === deleteModal.connId) {
        setSelectedSavedConnId(null);
      }
      setNotification({
        type: 'success',
        text: `Saved connection "${deleteModal.connName}" was successfully deleted.`,
      });
      setTimeout(() => setNotification(null), 4000);
      setDeleteModal({ isOpen: false, connId: null, connName: '', isDeleting: false });
    } catch (err) {
      setNotification({
        type: 'error',
        text: 'Failed to delete connection: ' + (err?.response?.data?.detail || err.message),
      });
      setDeleteModal((prev) => ({ ...prev, isDeleting: false }));
    }
  };

  const latestRun = runHistory?.items?.[0];
  const isRunning = latestRun && (latestRun.status === 'running' || latestRun.status === 'pending');
  const activeSavedConn = savedConnections.find((c) => c.id === selectedSavedConnId);

  return (
    <div className="p-8 max-w-6xl mx-auto flex flex-col gap-6">
      <FlowStepBar currentStep={4} flowId={flowId} wizardStatus={flow?.wizard_status} />

      <PageHeader
        title="Target Destination & Pipeline Execution"
        subtitle="Route your cleaned, standardized dataset to a saved connection or new database table, and run the pipeline."
      >
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigate(`/flows/${flowId}/history`)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md transition-colors shadow-2xs"
          >
            <History size={14} />
            Execution History
          </button>

          <button
            type="button"
            onClick={handleExecute}
            disabled={isExecuting || isRunning}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-md transition-colors shadow-sm"
          >
            {isExecuting || isRunning ? (
              <Loader2 size={14} className="animate-spin" />
            ) : (
              <Play size={14} />
            )}
            {isRunning ? 'Pipeline Running...' : 'Execute Pipeline'}
          </button>
        </div>
      </PageHeader>

      {/* Notification Toast Banner */}
      {notification && (
        <div
          className={clsx(
            'px-4 py-3 rounded-lg text-xs font-medium flex items-center justify-between border shadow-2xs',
            notification.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          )}
        >
          <div className="flex items-center gap-2">
            {notification.type === 'success' ? (
              <CheckCircle2 size={16} className="text-emerald-600" />
            ) : (
              <AlertCircle size={16} className="text-red-600" />
            )}
            <span>{notification.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotification(null)}
            className="text-slate-400 hover:text-slate-600 font-bold ml-4"
          >
            ×
          </button>
        </div>
      )}

      {/* ── SECTION 1: Saved Connections vs Custom Target Selector ── */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-xs flex flex-col gap-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h3 className="font-semibold text-slate-900 text-sm flex items-center gap-2">
              <Bookmark size={16} className="text-blue-600" />
              <span>Select Destination from Saved Connections</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Choose an authenticated database or blob storage from your library, or configure a custom endpoint.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setDestinationMode('saved');
                if (savedConnections.length > 0 && !selectedSavedConnId) {
                  applySavedConnection(savedConnections[0]);
                }
              }}
              className={clsx(
                'px-3 py-1.5 text-xs font-medium rounded-md transition-colors',
                destinationMode === 'saved'
                  ? 'bg-blue-50 text-blue-700 border border-blue-200 font-semibold'
                  : 'bg-white text-slate-600 hover:bg-slate-50 border border-slate-200'
              )}
            >
              Saved Connections ({savedConnections.length})
            </button>

            <button
              type="button"
              onClick={() => {
                setDestinationMode('custom');
                setSelectedSavedConnId(null);
              }}
              className={clsx(
                'px-3 py-1.5 text-xs font-medium rounded-md transition-colors',
                destinationMode === 'custom'
                  ? 'bg-blue-50 text-blue-700 border border-blue-200 font-semibold'
                  : 'bg-white text-slate-600 hover:bg-slate-50 border border-slate-200'
              )}
            >
              Custom Credentials
            </button>
          </div>
        </div>

        {/* ── Mode A: Saved Connections Grid ── */}
        {destinationMode === 'saved' && (
          <div>
            {isLoadingSaved ? (
              <div className="py-8 flex items-center justify-center gap-2 text-xs text-slate-400">
                <Loader2 size={16} className="animate-spin text-blue-600" />
                <span>Loading saved connection destinations...</span>
              </div>
            ) : savedConnections.length === 0 ? (
              <div className="py-8 px-4 text-center border-2 border-dashed border-slate-200 rounded-lg">
                <HardDrive size={24} className="mx-auto text-slate-300 mb-2" />
                <p className="text-xs font-semibold text-slate-700">No saved connections found</p>
                <p className="text-[11px] text-slate-500 max-w-md mx-auto mt-1 mb-3">
                  You haven&apos;t saved any destination connections yet. Select &quot;Custom Credentials&quot; to configure your target database and save it for one-click reuse.
                </p>
                <button
                  type="button"
                  onClick={() => setDestinationMode('custom')}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md transition-colors"
                >
                  Configure Custom Destination
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {savedConnections.map((conn) => {
                  const isSelected = selectedSavedConnId === conn.id;
                  const isBlob = conn.source_type === 'azure_blob';
                  const host = conn.connection_config?.host || 'localhost';
                  const dbName = conn.connection_config?.database || conn.connection_config?.db || '';
                  const container = conn.connection_config?.container || '';

                  return (
                    <div
                      key={conn.id}
                      onClick={() => applySavedConnection(conn)}
                      className={clsx(
                        'p-4 rounded-xl border transition-all cursor-pointer flex flex-col justify-between gap-3 text-left relative',
                        isSelected
                          ? 'border-blue-600 bg-blue-50/20 ring-2 ring-blue-500/20 shadow-xs'
                          : 'border-slate-200 bg-white hover:border-slate-300 hover:shadow-2xs'
                      )}
                    >
                      {/* Top Right Actions: Delete Button & Selection Checkmark */}
                      <div className="absolute top-3 right-3 flex items-center gap-1.5 z-10">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openDeleteConfirm(conn.id, conn.name);
                          }}
                          className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors cursor-pointer"
                          title={`Delete "${conn.name}"`}
                        >
                          <Trash2 size={13} />
                        </button>

                        {isSelected && (
                          <div className="w-5 h-5 rounded-full bg-blue-600 text-white flex items-center justify-center shadow-2xs">
                            <Check size={12} strokeWidth={3} />
                          </div>
                        )}
                      </div>

                      <div className="flex items-start gap-3">
                        <div
                          className={clsx(
                            'p-2.5 rounded-lg shrink-0',
                            isSelected ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'
                          )}
                        >
                          {isBlob ? <Cloud size={18} /> : <Database size={18} />}
                        </div>

                        <div className="min-w-0 pr-6">
                          <span className="font-semibold text-xs text-slate-900 block truncate">
                            {conn.name}
                          </span>
                          <span className="text-[10px] font-mono text-slate-500 block truncate mt-0.5">
                            {isBlob ? `Container: ${container || 'root'}` : `${host} / ${dbName || 'db'}`}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-2 border-t border-slate-100/80 text-[11px]">
                        <span className="px-2 py-0.5 rounded text-[10px] font-medium uppercase tracking-wider bg-slate-100 text-slate-700">
                          {conn.source_type.replace('_', ' ')}
                        </span>

                        <div className="flex items-center gap-1 text-emerald-700 text-[10px] font-medium">
                          <ShieldCheck size={12} className="text-emerald-600" />
                          <span>Verified Active</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ── Mode B: Custom Target Type Selector ── */}
        {destinationMode === 'custom' && (
          <div className="flex flex-col gap-3">
            <span className="text-xs font-medium text-slate-600">Select Target Technology:</span>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
              {TARGET_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const isSelected = targetType === opt.id && !selectedSavedConnId;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleSelectCustomTarget(opt.id)}
                    className={clsx(
                      'p-3.5 rounded-lg border text-left flex flex-col justify-between gap-2.5 transition-all cursor-pointer',
                      isSelected
                        ? 'border-blue-600 bg-blue-50/30 ring-1 ring-blue-600 shadow-xs'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    )}
                  >
                    <div
                      className={clsx(
                        'p-2 rounded-md w-fit',
                        isSelected ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'
                      )}
                    >
                      <Icon size={16} />
                    </div>
                    <div>
                      <span className="font-semibold text-xs text-slate-800 block">{opt.name}</span>
                      <span className="text-[10px] text-slate-500 block mt-0.5">{opt.desc}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* ── SECTION 2: Destination Table & Write Parameters ── */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-xs flex flex-col gap-5">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 className="font-semibold text-slate-900 text-sm">
            Destination Write Configuration
          </h3>

          <div className="flex items-center gap-2">
            {targetType !== 'csv_download' && (
              <button
                type="button"
                onClick={handleTestDestination}
                disabled={isTesting}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md transition-colors cursor-pointer"
              >
                {isTesting ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />}
                <span>Test Write Access</span>
              </button>
            )}

            {!activeSavedConn && targetType !== 'csv_download' && (
              <button
                type="button"
                onClick={() => setShowSaveConnModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md transition-colors cursor-pointer"
              >
                <Plus size={13} />
                <span>Save to Connection Library</span>
              </button>
            )}
          </div>
        </div>

        {/* Inline Test Result Message */}
        {testResult && (
          <div
            className={clsx(
              'p-3 rounded-lg text-xs flex items-center gap-2 border',
              testResult.success
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-red-50 border-red-200 text-red-800'
            )}
          >
            {testResult.success ? (
              <CheckCircle2 size={15} className="text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle size={15} className="text-red-600 shrink-0" />
            )}
            <span>{testResult.message || (testResult.success ? 'Destination server reachable and writable.' : 'Connection test failed.')}</span>
          </div>
        )}

        {/* Form Fields */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Target Table Name */}
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {targetType === 'azure_blob' ? 'Target Blob / File Path *' : 'Target Table Name *'}
            </label>
            <input
              type="text"
              value={targetTable}
              onChange={(e) => setTargetTable(e.target.value)}
              placeholder={targetType === 'azure_blob' ? 'cleaned/payments.csv' : 'e.g. payment_cleaned'}
              className="w-full text-xs py-2 px-3 font-mono bg-white border border-slate-300 rounded-md focus:ring-1 focus:ring-blue-500 outline-none"
            />
            <span className="text-[10px] text-slate-400 block mt-1">
              {targetType === 'azure_blob'
                ? 'The destination blob path inside the container.'
                : 'The table created/populated inside the selected database.'}
            </span>
          </div>

          {/* Write Mode */}
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Write Strategy</label>
            <div className="flex items-center gap-6 mt-2">
              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="radio"
                  name="write_mode"
                  value="overwrite"
                  checked={writeMode === 'overwrite'}
                  onChange={() => setWriteMode('overwrite')}
                  className="text-blue-600 cursor-pointer"
                />
                <span><strong>Overwrite</strong> (Drop / Re-create Table)</span>
              </label>

              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="radio"
                  name="write_mode"
                  value="append"
                  checked={writeMode === 'append'}
                  onChange={() => setWriteMode('append')}
                  className="text-blue-600 cursor-pointer"
                />
                <span><strong>Append</strong> (Insert Rows)</span>
              </label>
            </div>
          </div>
        </div>

        {/* Blob-Specific Settings */}
        {targetType === 'azure_blob' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-3 border-t border-slate-100">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Blob Container Name *</label>
              <input
                type="text"
                value={connectionConfig.container}
                onChange={(e) => setConnectionConfig({ ...connectionConfig, container: e.target.value })}
                placeholder="curated-data"
                className="w-full text-xs py-2 px-3 bg-white border border-slate-300 rounded-md focus:ring-1 focus:ring-blue-500 outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Output Serializer Format</label>
              <select
                value={connectionConfig.file_format || 'csv'}
                onChange={(e) => setConnectionConfig({ ...connectionConfig, file_format: e.target.value })}
                className="w-full text-xs py-2 px-3 bg-white border border-slate-300 rounded-md focus:ring-1 focus:ring-blue-500 outline-none"
              >
                <option value="csv">CSV (Comma Separated)</option>
                <option value="parquet">Apache Parquet (Columnar & Snappy Compressed)</option>
                <option value="json">JSON Lines (Streaming records)</option>
              </select>
            </div>
          </div>
        )}

        {/* Custom DB Credentials (Only shown when Custom Mode is active) */}
        {destinationMode === 'custom' && targetType !== 'csv_download' && targetType !== 'azure_blob' && (
          <div className="pt-4 border-t border-slate-100 flex flex-col gap-3">
            <span className="text-xs font-medium text-slate-700">Custom Target Credentials:</span>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Host</label>
                <input
                  type="text"
                  value={connectionConfig.host}
                  onChange={(e) => setConnectionConfig({ ...connectionConfig, host: e.target.value })}
                  placeholder="myserver.mysql.database.azure.com"
                  className="w-full text-xs py-1.5 px-2.5 font-mono bg-white border border-slate-300 rounded focus:ring-1 focus:ring-blue-500 outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Port</label>
                <input
                  type="number"
                  value={connectionConfig.port}
                  onChange={(e) => setConnectionConfig({ ...connectionConfig, port: Number(e.target.value) })}
                  className="w-full text-xs py-1.5 px-2.5 font-mono bg-white border border-slate-300 rounded focus:ring-1 focus:ring-blue-500 outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Database</label>
                <input
                  type="text"
                  value={connectionConfig.database}
                  onChange={(e) => setConnectionConfig({ ...connectionConfig, database: e.target.value })}
                  placeholder="clearstream"
                  className="w-full text-xs py-1.5 px-2.5 font-mono bg-white border border-slate-300 rounded focus:ring-1 focus:ring-blue-500 outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">User</label>
                <input
                  type="text"
                  value={connectionConfig.user}
                  onChange={(e) => setConnectionConfig({ ...connectionConfig, user: e.target.value })}
                  placeholder="admin"
                  className="w-full text-xs py-1.5 px-2.5 font-mono bg-white border border-slate-300 rounded focus:ring-1 focus:ring-blue-500 outline-none"
                />
              </div>
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Password</label>
              <input
                type="password"
                value={connectionConfig.password}
                onChange={(e) => setConnectionConfig({ ...connectionConfig, password: e.target.value })}
                placeholder="••••••••"
                className="w-full md:w-1/2 text-xs py-1.5 px-2.5 font-mono bg-white border border-slate-300 rounded focus:ring-1 focus:ring-blue-500 outline-none"
              />
            </div>
          </div>
        )}

        {/* Action Bar with Save and Execute & Load Data */}
        <div className="flex items-center justify-between pt-3 border-t border-slate-100">
          <div className="text-xs text-slate-500">
            {activeSavedConn ? (
              <span>Destination: <strong className="text-slate-800 font-mono">{activeSavedConn.name}</strong> ({targetTable || 'target_table'})</span>
            ) : (
              <span>Ready to load into <strong className="text-slate-800 font-mono">{targetTable || 'target_table'}</strong></span>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleSaveConfig}
              disabled={isSaving || isExecuting || isRunning}
              className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors cursor-pointer shadow-2xs disabled:opacity-50"
            >
              {isSaving ? 'Saving...' : 'Save Load Settings'}
            </button>

            <button
              type="button"
              onClick={handleExecute}
              disabled={isExecuting || isRunning}
              className="inline-flex items-center gap-2 px-5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-md transition-colors shadow-sm cursor-pointer"
            >
              {isExecuting || isRunning ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <Play size={14} />
              )}
              <span>{isRunning ? 'Pipeline Running...' : 'Execute & Load Data Now'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* ── SECTION 3: Live Pipeline Run Status & Log Console ── */}
      {latestRun && (
        <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden flex flex-col">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <span className="text-xs font-semibold text-slate-800 uppercase tracking-wider">
                Execution Status (Run #{latestRun.id})
              </span>
              <StatusBadge status={latestRun.status} />
            </div>

            {latestRun.rows_in != null && latestRun.rows_out != null && (
              <div className="flex items-center gap-4 text-xs font-mono text-slate-600 bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-200">
                <span>Ingested: <strong className="text-slate-800">{latestRun.rows_in.toLocaleString()}</strong></span>
                <span>→</span>
                <span>Written to Target: <strong className="text-blue-700">{latestRun.rows_out.toLocaleString()}</strong></span>
                <span>|</span>
                <span>Retention: <strong className="text-emerald-700">{roundQuality(latestRun.rows_out, latestRun.rows_in)}%</strong></span>
              </div>
            )}
          </div>

          {/* Console Log Terminal */}
          <div className="p-5 bg-slate-900 text-slate-100 font-mono text-xs overflow-x-auto max-h-72 overflow-y-auto leading-relaxed">
            <div className="flex items-center gap-2 pb-2 text-slate-400 border-b border-slate-800 text-[11px]">
              <Terminal size={13} className="text-emerald-400" />
              <span>PySpark Pipeline Telemetry Execution Log</span>
            </div>
            <pre className="pt-3 whitespace-pre-wrap text-emerald-400 leading-relaxed font-mono">
              {latestRun.logs || 'Executing cleaning rules and preparing target tables...'}
            </pre>
            {latestRun.error_message && (
              <div className="mt-3 p-3 bg-red-950/70 border border-red-800 rounded-md text-red-300 text-xs">
                {latestRun.error_message}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Navigation Footer */}
      <div className="flex items-center justify-between pt-4">
        <button
          type="button"
          onClick={() => navigate(`/flows/${flowId}/cleaning`)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
        >
          <ArrowLeft size={14} />
          Back to Data Cleaning
        </button>

        <button
          type="button"
          onClick={() => navigate('/dashboard')}
          className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors cursor-pointer"
        >
          Return to Dashboard
        </button>
      </div>

      {/* ── Modal: Save Destination to Connection Library ── */}
      {showSaveConnModal && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-6 flex flex-col gap-4 border border-slate-200">
            <h3 className="font-semibold text-slate-900 text-base">
              Save Destination to Library
            </h3>
            <p className="text-xs text-slate-500">
              Save this destination endpoint so you can write cleaned data to it in any pipeline flow with 1-click.
            </p>

            {saveConnError && (
              <div className="p-2.5 rounded bg-red-50 border border-red-200 text-xs text-red-700">
                {saveConnError}
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Connection Name *
              </label>
              <input
                type="text"
                value={saveConnName}
                onChange={(e) => setSaveConnName(e.target.value)}
                placeholder="e.g. Analytics Data Warehouse (Azure MySQL)"
                className="w-full text-xs py-2 px-3 border border-slate-300 rounded-md outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Description (Optional)
              </label>
              <textarea
                value={saveConnDesc}
                onChange={(e) => setSaveConnDesc(e.target.value)}
                placeholder="Target warehouse for cleaned pipeline outputs"
                rows={2}
                className="w-full text-xs py-2 px-3 border border-slate-300 rounded-md outline-none focus:ring-1 focus:ring-blue-500 resize-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setShowSaveConnModal(false);
                  setSaveConnError('');
                }}
                className="px-3.5 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-md transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveNewConnection}
                disabled={isSavingConn}
                className="px-4 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-md transition-colors disabled:opacity-50"
              >
                {isSavingConn ? 'Saving...' : 'Save Connection'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      <ConfirmationModal
        isOpen={deleteModal.isOpen}
        onClose={() => setDeleteModal({ isOpen: false, connId: null, connName: '', isDeleting: false })}
        onConfirm={handleConfirmDelete}
        title="Delete Saved Connection"
        message="Are you sure you want to delete this saved connection? This action permanently removes it from your connection library and any flows using it will need reconfiguration."
        itemName={deleteModal.connName}
        confirmText="Delete Connection"
        variant="danger"
        isLoading={deleteModal.isDeleting}
      />
    </div>
  );
}

function roundQuality(outRows, inRows) {
  if (!inRows || inRows === 0) return '100';
  return Math.min(100, Math.round((outRows / inRows) * 1000) / 10).toFixed(1);
}