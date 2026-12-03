import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Database, Cloud, Check, AlertCircle, ArrowRight, Loader2,
  BookmarkPlus, Library, Trash2, X, ChevronDown,
} from 'lucide-react';
import clsx from 'clsx';

import FlowStepBar from '../../../components/FlowStepBar/FlowStepBar.jsx';
import PageHeader from '../../../components/layout/PageHeader.jsx';
import ConfirmationModal from '../../../components/ConfirmationModal/ConfirmationModal.jsx';
import { getFlow } from '../../../api/flows.js';
import { getSource, saveSource, testConnection, listTables, listBlobs } from '../../../api/sources.js';
import {
  listConnections, createConnection, deleteConnection, testSavedConnection,
} from '../../../api/connections.js';

const SOURCE_OPTIONS = [
  { id: 'azure_mysql', name: 'Azure Database for MySQL', desc: 'Azure Flexible Server', type: 'db', icon: Database },
  { id: 'mysql', name: 'MySQL Database', desc: 'Standard MySQL 8.x/5.7', type: 'db', icon: Database },
  { id: 'postgresql', name: 'PostgreSQL Database', desc: 'PostgreSQL 12+', type: 'db', icon: Database },
  { id: 'azure_blob', name: 'Azure Blob Storage', desc: 'CSV, Parquet, JSON blobs', type: 'blob', icon: Cloud },
];

export default function SourcePage() {
  const { flowId } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  // ── Queries ──────────────────────────────────────────────────────────────
  const { data: flow } = useQuery({
    queryKey: ['flow', flowId],
    queryFn: () => getFlow(flowId),
  });

  const { data: existingSource } = useQuery({
    queryKey: ['source', flowId],
    queryFn: () => getSource(flowId).catch(() => null),
  });

  const { data: savedConns, refetch: refetchConns } = useQuery({
    queryKey: ['connections'],
    queryFn: () => listConnections(),
  });

  // ── Local state ──────────────────────────────────────────────────────────
  const [sourceType, setSourceType] = useState('azure_mysql');
  const [dbConfig, setDbConfig] = useState({
    host: '', port: 3306, db: '', user: '', password: '',
  });
  const [blobConfig, setBlobConfig] = useState({
    connection_string: '', container: '', table_name: '', file_format: 'csv',
  });
  const [selectedTable, setSelectedTable] = useState('');

  const [testResult, setTestResult] = useState(null);
  const [isTesting, setIsTesting] = useState(false);
  const [availableTables, setAvailableTables] = useState([]);
  const [isFetchingTables, setIsFetchingTables] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Saved connection state
  const [showSavedPanel, setShowSavedPanel] = useState(false);
  const [showSaveModal, setShowSaveModal] = useState(false);
  const [saveConnName, setSaveConnName] = useState('');
  const [saveConnDesc, setSaveConnDesc] = useState('');
  const [isSavingConn, setIsSavingConn] = useState(false);
  const [saveConnError, setSaveConnError] = useState('');

  // ── Load existing source or reset state for isolated flow ──────────────
  useEffect(() => {
    setTestResult(null);
    setAvailableTables([]);
    if (existingSource) {
      setSourceType(existingSource.source_type);
      if (existingSource.source_type === 'azure_blob') {
        setBlobConfig({
          connection_string: existingSource.connection_config?.connection_string || '',
          container: existingSource.connection_config?.container || '',
          table_name: existingSource.table_name || '',
          file_format: existingSource.file_format || 'csv',
        });
        setSelectedTable(existingSource.table_name || '');
      } else {
        setDbConfig({
          host: existingSource.connection_config?.host || '',
          port: existingSource.connection_config?.port || 3306,
          db: existingSource.connection_config?.database || existingSource.connection_config?.db || '',
          user: existingSource.connection_config?.user || '',
          password: existingSource.connection_config?.password || '',
        });
        setSelectedTable(existingSource.table_name || '');
      }
    } else {
      setSourceType('azure_mysql');
      setDbConfig({ host: '', port: 3306, db: '', user: '', password: '' });
      setBlobConfig({ connection_string: '', container: '', table_name: '', file_format: 'csv' });
      setSelectedTable('');
    }
  }, [flowId, existingSource]);

  // ── Handlers ─────────────────────────────────────────────────────────────

  const handleLoadSavedConnection = (conn) => {
    setSourceType(conn.source_type);
    if (conn.source_type === 'azure_blob') {
      setBlobConfig({
        connection_string: conn.connection_config?.connection_string || '',
        container: conn.connection_config?.container || '',
        table_name: '',
        file_format: 'csv',
      });
    } else {
      setDbConfig({
        host: conn.connection_config?.host || '',
        port: conn.connection_config?.port || 3306,
        db: conn.connection_config?.database || conn.connection_config?.db || '',
        user: conn.connection_config?.user || '',
        password: conn.connection_config?.password || '',
      });
    }
    setTestResult(null);
    setAvailableTables([]);
    setSelectedTable('');
    setShowSavedPanel(false);
  };

  const handleSaveConnection = async () => {
    if (!saveConnName.trim()) {
      setSaveConnError('Connection name is required.');
      return;
    }
    setIsSavingConn(true);
    setSaveConnError('');
    try {
      const connConfig = sourceType === 'azure_blob'
        ? { connection_string: blobConfig.connection_string, container: blobConfig.container }
        : { host: dbConfig.host, port: Number(dbConfig.port), database: dbConfig.db, user: dbConfig.user, password: dbConfig.password };

      await createConnection({
        name: saveConnName.trim(),
        description: saveConnDesc.trim() || null,
        source_type: sourceType,
        connection_config: connConfig,
      });
      refetchConns();
      setShowSaveModal(false);
      setSaveConnName('');
      setSaveConnDesc('');
    } catch (err) {
      setSaveConnError(err?.response?.data?.detail || err.message || 'Failed to save connection.');
    } finally {
      setIsSavingConn(false);
    }
  };

  // Delete modal state & handlers
  const [deleteModal, setDeleteModal] = useState({
    isOpen: false,
    connId: null,
    connName: '',
    isDeleting: false,
  });

  const openDeleteConfirm = (conn) => {
    setDeleteModal({
      isOpen: true,
      connId: conn.id,
      connName: conn.name,
      isDeleting: false,
    });
  };

  const handleConfirmDelete = async () => {
    if (!deleteModal.connId) return;
    setDeleteModal((prev) => ({ ...prev, isDeleting: true }));
    try {
      await deleteConnection(deleteModal.connId);
      await refetchConns();
      setDeleteModal({ isOpen: false, connId: null, connName: '', isDeleting: false });
    } catch (err) {
      console.error('Failed to delete connection:', err);
      setDeleteModal((prev) => ({ ...prev, isDeleting: false }));
    }
  };

  const handleTestConnection = async () => {
    setIsTesting(true);
    setTestResult(null);
    try {
      let payload;
      if (sourceType === 'azure_blob') {
        payload = {
          source_type: sourceType,
          connection_string: blobConfig.connection_string,
          container: blobConfig.container,
        };
      } else {
        payload = {
          source_type: sourceType,
          host: dbConfig.host,
          port: Number(dbConfig.port),
          db: dbConfig.db,
          user: dbConfig.user,
          password: dbConfig.password,
        };
      }
      const res = await testConnection(payload);
      setTestResult(res);
      if (res.success) fetchTables();
    } catch (err) {
      setTestResult({
        success: false,
        message: err?.response?.data?.detail || err.message || 'Connection test failed.',
      });
    } finally {
      setIsTesting(false);
    }
  };

  const fetchTables = async () => {
    setIsFetchingTables(true);
    try {
      if (sourceType === 'azure_blob') {
        const res = await listBlobs({
          connection_string: blobConfig.connection_string,
          container: blobConfig.container,
        });
        setAvailableTables(res.items || []);
      } else {
        const res = await listTables({
          source_type: sourceType,
          host: dbConfig.host,
          port: Number(dbConfig.port),
          db: dbConfig.db,
          user: dbConfig.user,
          password: dbConfig.password,
        });
        setAvailableTables(res.items || []);
      }
    } catch (err) {
      console.error('Error fetching tables:', err);
      setAvailableTables([]);
    } finally {
      setIsFetchingTables(false);
    }
  };

  const handleSaveAndContinue = async () => {
    setIsSaving(true);
    try {
      let payload;
      if (sourceType === 'azure_blob') {
        payload = {
          source_type: sourceType,
          connection_config: {
            connection_string: blobConfig.connection_string,
            container: blobConfig.container,
          },
          table_name: selectedTable || blobConfig.table_name,
          file_format: blobConfig.file_format,
        };
      } else {
        payload = {
          source_type: sourceType,
          connection_config: {
            host: dbConfig.host,
            port: Number(dbConfig.port),
            database: dbConfig.db,
            user: dbConfig.user,
            password: dbConfig.password,
          },
          table_name: selectedTable,
        };
      }

      await saveSource(flowId, payload);
      queryClient.invalidateQueries({ queryKey: ['source', flowId] });
      queryClient.invalidateQueries({ queryKey: ['flow', flowId] });
      navigate(`/flows/${flowId}/staging`);
    } catch (err) {
      alert('Error saving source: ' + (err?.response?.data?.detail || err.message));
    } finally {
      setIsSaving(false);
    }
  };

  // ── Helper: filtered saved connections ───────────────────────────────────
  const savedItems = savedConns?.items || [];
  const filteredSaved = savedItems.filter(
    (c) => !sourceType || c.source_type === sourceType
  );

  return (
    <div className="p-8 max-w-5xl mx-auto flex flex-col gap-6">
      {/* Wizard Steps Header */}
      <FlowStepBar currentStep={1} flowId={flowId} wizardStatus={flow?.wizard_status} />

      <PageHeader
        title="Configure Data Source"
        subtitle="Connect to databases or Azure Blob Storage to ingest raw, messy datasets."
      />

      {/* 1. Source Type Selector Cards */}
      <div className="flex flex-col gap-2">
        <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          Select Source Type
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
          {SOURCE_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const isSelected = sourceType === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setSourceType(opt.id);
                  setTestResult(null);
                }}
                className={clsx(
                  'p-4 rounded-lg border text-left flex flex-col justify-between gap-3 transition-all',
                  isSelected
                    ? 'border-blue-600 bg-blue-50/30 ring-1 ring-blue-600 shadow-sm'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                )}
              >
                <div className="flex items-center justify-between w-full">
                  <div
                    className={clsx(
                      'p-2 rounded-md',
                      isSelected ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'
                    )}
                  >
                    <Icon size={18} />
                  </div>
                  {isSelected && <Check size={16} className="text-blue-600" />}
                </div>
                <div>
                  <span className="font-semibold text-xs text-slate-800 block">{opt.name}</span>
                  <span className="text-[11px] text-slate-500 block mt-0.5">{opt.desc}</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. Connection Form */}
      <div className="bg-white border border-slate-200 rounded-lg p-6 shadow-sm flex flex-col gap-5">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 className="font-semibold text-slate-800 text-sm">
            Connection Credentials
          </h3>
          <div className="flex items-center gap-2">
            {/* Use Saved Connection */}
            <button
              type="button"
              onClick={() => setShowSavedPanel(!showSavedPanel)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-md transition-colors"
            >
              <Library size={13} />
              Use Saved Connection
              <ChevronDown size={12} className={clsx('transition-transform', showSavedPanel && 'rotate-180')} />
            </button>

            {/* Save Current as New */}
            <button
              type="button"
              onClick={() => setShowSaveModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-md transition-colors"
            >
              <BookmarkPlus size={13} />
              Save Connection
            </button>
          </div>
        </div>

        {/* Saved Connections Panel */}
        {showSavedPanel && (
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-semibold text-slate-700 uppercase tracking-wider">
                Saved Connections {filteredSaved.length > 0 && `(${filteredSaved.length})`}
              </h4>
              <button
                type="button"
                onClick={() => setShowSavedPanel(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X size={14} />
              </button>
            </div>

            {filteredSaved.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">
                No saved connections for this source type. Use "Save Connection" to save the current configuration.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto">
                {filteredSaved.map((conn) => (
                  <div
                    key={conn.id}
                    className="bg-white border border-slate-200 rounded-md p-3 hover:border-blue-400 hover:shadow-sm transition-all cursor-pointer group relative"
                    onClick={() => handleLoadSavedConnection(conn)}
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-semibold text-slate-800 truncate">{conn.name}</p>
                        {conn.description && (
                          <p className="text-[11px] text-slate-500 mt-0.5 truncate">{conn.description}</p>
                        )}
                        <div className="flex items-center gap-2 mt-1.5">
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                            {conn.source_type}
                          </span>
                          {conn.last_test_success !== null && (
                            <span className={clsx(
                              'text-[10px] px-1.5 py-0.5 rounded font-medium',
                              conn.last_test_success
                                ? 'bg-green-50 text-green-700 border border-green-200'
                                : 'bg-red-50 text-red-700 border border-red-200'
                            )}>
                              {conn.last_test_success ? 'Verified' : 'Failed'}
                            </span>
                          )}
                          {conn.connection_config?.host && (
                            <span className="text-[10px] font-mono text-slate-400 truncate">
                              {conn.connection_config.host}
                            </span>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); openDeleteConfirm(conn); }}
                        className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors ml-2 shrink-0 cursor-pointer"
                        title={`Delete saved connection "${conn.name}"`}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Credential Fields */}
        {sourceType === 'azure_blob' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Azure Storage Connection String *
              </label>
              <input
                type="password"
                placeholder="DefaultEndpointsProtocol=https;AccountName=...;AccountKey=...;EndpointSuffix=core.windows.net"
                value={blobConfig.connection_string}
                onChange={(e) => setBlobConfig({ ...blobConfig, connection_string: e.target.value })}
                className="w-full text-xs py-2 px-3 font-mono bg-white border border-slate-300 rounded-md focus:ring-1 focus:ring-blue-500 outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Container Name *
              </label>
              <input
                type="text"
                placeholder="e.g. data-lake-raw"
                value={blobConfig.container}
                onChange={(e) => setBlobConfig({ ...blobConfig, container: e.target.value })}
                className="w-full text-xs py-2 px-3 bg-white border border-slate-300 rounded-md focus:ring-1 focus:ring-blue-500 outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                File Format *
              </label>
              <select
                value={blobConfig.file_format}
                onChange={(e) => setBlobConfig({ ...blobConfig, file_format: e.target.value })}
                className="w-full text-xs py-2 px-3 bg-white border border-slate-300 rounded-md focus:ring-1 focus:ring-blue-500 outline-none"
              >
                <option value="csv">CSV (Comma-Separated)</option>
                <option value="parquet">Apache Parquet (Columnar)</option>
                <option value="json">JSON (Lines / Records)</option>
              </select>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Host / Endpoint *</label>
              <input
                type="text"
                placeholder="e.g. my-server.mysql.database.azure.com"
                value={dbConfig.host}
                onChange={(e) => setDbConfig({ ...dbConfig, host: e.target.value })}
                className="w-full text-xs py-2 px-3 font-mono bg-white border border-slate-300 rounded-md focus:ring-1 focus:ring-blue-500 outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Port</label>
              <input
                type="number"
                value={dbConfig.port}
                onChange={(e) => setDbConfig({ ...dbConfig, port: e.target.value })}
                className="w-full text-xs py-2 px-3 font-mono bg-white border border-slate-300 rounded-md focus:ring-1 focus:ring-blue-500 outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Database Name *</label>
              <input
                type="text"
                placeholder="e.g. enterprise_db"
                value={dbConfig.db}
                onChange={(e) => setDbConfig({ ...dbConfig, db: e.target.value })}
                className="w-full text-xs py-2 px-3 bg-white border border-slate-300 rounded-md focus:ring-1 focus:ring-blue-500 outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Username *</label>
              <input
                type="text"
                placeholder="e.g. admin"
                value={dbConfig.user}
                onChange={(e) => setDbConfig({ ...dbConfig, user: e.target.value })}
                className="w-full text-xs py-2 px-3 bg-white border border-slate-300 rounded-md focus:ring-1 focus:ring-blue-500 outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Password</label>
              <input
                type="password"
                placeholder="••••••••"
                value={dbConfig.password}
                onChange={(e) => setDbConfig({ ...dbConfig, password: e.target.value })}
                className="w-full text-xs py-2 px-3 bg-white border border-slate-300 rounded-md focus:ring-1 focus:ring-blue-500 outline-none"
              />
            </div>
          </div>
        )}

        {/* Test Connection Button & Status */}
        <div className="flex items-center gap-3 pt-2">
          <button
            type="button"
            onClick={handleTestConnection}
            disabled={isTesting}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors disabled:opacity-50"
          >
            {isTesting && <Loader2 size={13} className="animate-spin" />}
            Test Connection
          </button>

          {testResult && (
            <div
              className={clsx(
                'text-xs flex items-center gap-1.5 font-medium px-2.5 py-1 rounded-md',
                testResult.success
                  ? 'text-green-700 bg-green-50 border border-green-200'
                  : 'text-red-700 bg-red-50 border border-red-200'
              )}
            >
              {testResult.success ? <Check size={14} /> : <AlertCircle size={14} />}
              {testResult.message}
            </div>
          )}
        </div>

        {/* 3. Table / Blob Browser */}
        <div className="pt-4 border-t border-slate-100 flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              {sourceType === 'azure_blob' ? 'Select File / Blob' : 'Select Source Table'} *
            </label>
            <button
              type="button"
              onClick={fetchTables}
              className="text-[11px] text-blue-600 hover:underline"
            >
              Refresh tables
            </button>
          </div>

          {availableTables.length > 0 ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 max-h-48 overflow-y-auto p-2 bg-slate-50 border border-slate-200 rounded-md">
              {availableTables.map((tbl) => (
                <button
                  key={tbl}
                  type="button"
                  onClick={() => setSelectedTable(tbl)}
                  className={clsx(
                    'px-3 py-2 text-xs font-mono text-left rounded border transition-colors truncate',
                    selectedTable === tbl
                      ? 'bg-blue-600 text-white border-blue-600 font-semibold shadow-sm'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                  )}
                  title={tbl}
                >
                  {tbl}
                </button>
              ))}
            </div>
          ) : (
            <input
              type="text"
              placeholder={sourceType === 'azure_blob' ? 'e.g. data/transactions_2024.csv' : 'e.g. raw_transactions'}
              value={selectedTable}
              onChange={(e) => setSelectedTable(e.target.value)}
              className="w-full text-xs py-2 px-3 font-mono bg-white border border-slate-300 rounded-md focus:ring-1 focus:ring-blue-500 outline-none"
            />
          )}
        </div>
      </div>

      {/* Navigation Footer */}
      <div className="flex items-center justify-between pt-2">
        <button
          type="button"
          onClick={() => navigate('/dashboard')}
          className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-md transition-colors"
        >
          Cancel
        </button>

        <button
          type="button"
          onClick={handleSaveAndContinue}
          disabled={isSaving || !selectedTable}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-md transition-colors shadow-sm"
        >
          {isSaving ? 'Saving...' : 'Save & Continue to Staging'}
          <ArrowRight size={14} />
        </button>
      </div>

      {/* ── Save Connection Modal ────────────────────────────────────────── */}
      {showSaveModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 w-full max-w-md p-6 flex flex-col gap-4 relative">
            <button
              type="button"
              onClick={() => { setShowSaveModal(false); setSaveConnError(''); }}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600"
            >
              <X size={16} />
            </button>

            <div>
              <h3 className="font-semibold text-slate-800 text-sm">Save Connection</h3>
              <p className="text-xs text-slate-500 mt-1">
                Save the current credentials so you can reuse them in future flows.
              </p>
            </div>

            <div className="flex flex-col gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Connection Name *</label>
                <input
                  type="text"
                  placeholder="e.g. Production Azure MySQL"
                  value={saveConnName}
                  onChange={(e) => setSaveConnName(e.target.value)}
                  className="w-full text-xs py-2 px-3 bg-white border border-slate-300 rounded-md focus:ring-1 focus:ring-blue-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Description (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Read-only access for analytics team"
                  value={saveConnDesc}
                  onChange={(e) => setSaveConnDesc(e.target.value)}
                  className="w-full text-xs py-2 px-3 bg-white border border-slate-300 rounded-md focus:ring-1 focus:ring-blue-500 outline-none"
                />
              </div>

              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span className="font-mono px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                  {sourceType}
                </span>
                {sourceType !== 'azure_blob' && dbConfig.host && (
                  <span className="font-mono text-slate-400">{dbConfig.host}:{dbConfig.port}</span>
                )}
                {sourceType === 'azure_blob' && blobConfig.container && (
                  <span className="font-mono text-slate-400">container: {blobConfig.container}</span>
                )}
              </div>

              {saveConnError && (
                <div className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-md px-3 py-2">
                  {saveConnError}
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => { setShowSaveModal(false); setSaveConnError(''); }}
                className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-md transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveConnection}
                disabled={isSavingConn}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-md transition-colors"
              >
                {isSavingConn ? (
                  <>
                    <Loader2 size={13} className="animate-spin" />
                    Saving...
                  </>
                ) : (
                  <>
                    <BookmarkPlus size={13} />
                    Save Connection
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Saved Connection Modal */}
      <ConfirmationModal
        isOpen={deleteModal.isOpen}
        onClose={() => setDeleteModal({ isOpen: false, connId: null, connName: '', isDeleting: false })}
        onConfirm={handleConfirmDelete}
        title="Delete Saved Connection"
        message="Are you sure you want to delete this saved connection? This action permanently removes it from your connection library."
        itemName={deleteModal.connName}
        confirmText="Delete Connection"
        variant="danger"
        isLoading={deleteModal.isDeleting}
      />
    </div>
  );
}