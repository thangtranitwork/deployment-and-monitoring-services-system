import React, { useState, useEffect, useCallback } from 'react';
import { X, Save, Plus, Trash2, Folder, Server, ChevronDown, Settings as SettingsIcon, RefreshCw } from 'lucide-react';
import { Settings, WorkspaceItem, ServiceConfig } from '../../types';

interface GlobalSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: Settings;
  onSaveSettings: (newSettings: Settings) => void;
}

export const GlobalSettingsModal: React.FC<GlobalSettingsModalProps> = ({
  isOpen,
  onClose,
  settings,
  onSaveSettings
}) => {
  const [activeTab, setActiveTab] = useState<'core' | 'deploy'>('core');
  const [localSettings, setLocalSettings] = useState<Settings>(settings);
  const [selectedWsId, setSelectedWsId] = useState<string>('');
  const [isAddingWs, setIsAddingWs] = useState<boolean>(false);
  const [newWsPath, setNewWsPath] = useState<string>('');
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [scanNotice, setScanNotice] = useState<string>('');

  useEffect(() => {
    if (isOpen) {
      setLocalSettings(settings);
      const initialWsId = settings.active_workspace_id || (settings.workspaces?.[0]?.id ?? 'default');
      setSelectedWsId(initialWsId);
      setIsAddingWs(false);
      setNewWsPath('');
      setScanNotice('');
    }
  }, [isOpen, settings]);

  const activeWs = localSettings.workspaces?.find(w => w.id === selectedWsId) || localSettings.workspaces?.[0];

  const scanWorkspaceFolders = useCallback(async (ws: WorkspaceItem | undefined, showNoChangeNotice = false) => {
    if (!ws || !ws.path) return;
    setIsScanning(true);
    try {
      const res = await fetch(`/api/workspace-folders?workspace_url=${encodeURIComponent(ws.path)}`);
      if (!res.ok) return;
      const folders: string[] = (await res.json()) || [];
      if (!Array.isArray(folders) || folders.length === 0) return;

      let addedCount = 0;
      setLocalSettings(prev => ({
        ...prev,
        workspaces: (prev.workspaces || []).map(w => {
          if (w.id !== ws.id) return w;
          const existing = (w.services && w.services.length > 0) ? w.services : (prev.services || []);
          const existingFolders = new Set(existing.map(s => (s.folder || s.name).trim()).filter(Boolean));
          const newEntries: ServiceConfig[] = [];

          for (const folderName of folders) {
            if (!existingFolders.has(folderName)) {
              newEntries.push({
                name: folderName,
                folder: folderName,
                enabled: true,
                show: true,
                dev_cmd: './deploy-dev.sh',
                stg_cmd: './deploy-stg.sh',
                show_production: false,
                prod_cmd: './deploy-prod.sh',
                prod_pwd: '',
                pre_deploy_cmd: ''
              });
            }
          }

          if (newEntries.length === 0) return w;
          addedCount = newEntries.length;
          return {
            ...w,
            services: [...existing, ...newEntries]
          };
        })
      }));

      if (addedCount > 0) {
        setScanNotice(`Added ${addedCount} new ${addedCount === 1 ? 'folder' : 'folders'}`);
      } else if (showNoChangeNotice) {
        setScanNotice('Up to date');
      }
    } catch {
      // ignore
    } finally {
      setIsScanning(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen && activeTab === 'deploy' && activeWs?.path) {
      scanWorkspaceFolders(activeWs, false);
    }
  }, [isOpen, activeTab, activeWs?.id, activeWs?.path, scanWorkspaceFolders]);

  useEffect(() => {
    if (!scanNotice) return;
    const t = setTimeout(() => setScanNotice(''), 3500);
    return () => clearTimeout(t);
  }, [scanNotice]);

  if (!isOpen) return null;

  const handleSave = () => {
    const finalSettings = {
      ...localSettings,
      active_workspace_id: selectedWsId || localSettings.active_workspace_id
    };
    onSaveSettings(finalSettings);
    onClose();
  };

  const handleSelectWorkspace = (wsId: string) => {
    setSelectedWsId(wsId);
    setScanNotice('');
    setLocalSettings(prev => ({
      ...prev,
      active_workspace_id: wsId
    }));
  };

  const handleUpdateWsAgentUrl = (field: 'dev_agent_url' | 'stg_agent_url' | 'prod_agent_url', val: string) => {
    if (!activeWs) return;
    setLocalSettings(prev => ({
      ...prev,
      workspaces: (prev.workspaces || []).map(w => w.id === activeWs.id ? { ...w, [field]: val } : w)
    }));
  };

  const handleUpdateServiceField = (svcIdx: number, field: string, value: any) => {
    if (!activeWs) return;
    setLocalSettings(prev => ({
      ...prev,
      workspaces: (prev.workspaces || []).map(w => {
        if (w.id !== activeWs.id) return w;
        const currentServices = (w.services && w.services.length > 0) ? w.services : (prev.services || []);
        const svcs = [...currentServices];
        if (svcs[svcIdx]) {
          const updated: any = { ...svcs[svcIdx], [field]: value };
          if (field === 'show' || field === 'enabled') {
            updated.enabled = Boolean(value);
            updated.show = Boolean(value);
          }
          if (field === 'pre_deploy' || field === 'pre_deploy_cmd') {
            updated.pre_deploy_cmd = value;
            updated.pre_deploy = value;
          }
          if (field === 'dev_cmd') updated.dev_script = value;
          if (field === 'stg_cmd') updated.stg_script = value;
          if (field === 'prod_cmd') updated.prod_script = value;

          svcs[svcIdx] = updated;
        }
        return { ...w, services: svcs };
      })
    }));
  };

  const handleAddCustomServiceRow = () => {
    if (!activeWs) return;
    const newSvc: ServiceConfig = {
      name: 'new-service',
      folder: 'new-service',
      enabled: true,
      show: true,
      dev_cmd: './deploy-dev.sh',
      stg_cmd: './deploy-stg.sh',
      show_production: false,
      prod_cmd: './deploy-prod.sh',
      prod_pwd: '',
      pre_deploy_cmd: ''
    };

    setLocalSettings(prev => ({
      ...prev,
      workspaces: (prev.workspaces || []).map(w => {
        if (w.id !== activeWs.id) return w;
        const currentServices = (w.services && w.services.length > 0) ? w.services : (prev.services || []);
        return { ...w, services: [...currentServices, newSvc] };
      })
    }));
  };

  const handleDeleteServiceRow = (svcIdx: number) => {
    if (!activeWs) return;
    setLocalSettings(prev => ({
      ...prev,
      workspaces: (prev.workspaces || []).map(w => {
        if (w.id !== activeWs.id) return w;
        const currentServices = (w.services && w.services.length > 0) ? w.services : (prev.services || []);
        const svcs = [...currentServices];
        svcs.splice(svcIdx, 1);
        return { ...w, services: svcs };
      })
    }));
  };

  const handleConfirmAddWorkspace = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newWsPath.trim();
    if (!trimmed) return;
    const name = trimmed.split('/').filter(Boolean).pop() || 'Workspace';
    const newWs: WorkspaceItem = {
      id: Date.now().toString(),
      name,
      path: trimmed,
      dev_agent_url: 'http://localhost:8555',
      stg_agent_url: 'http://localhost:8555',
      prod_agent_url: 'http://localhost:8555',
      services: []
    };
    setLocalSettings(prev => ({
      ...prev,
      workspaces: [...(prev.workspaces || []), newWs],
      active_workspace_id: newWs.id
    }));
    setSelectedWsId(newWs.id);
    setNewWsPath('');
    setIsAddingWs(false);
  };

  const handleDeleteWorkspace = (wsId: string) => {
    setLocalSettings(prev => {
      const filtered = (prev.workspaces || []).filter(w => w.id !== wsId);
      const nextWsId = filtered[0]?.id || '';
      if (selectedWsId === wsId) {
        setSelectedWsId(nextWsId);
      }
      return {
        ...prev,
        workspaces: filtered,
        active_workspace_id: nextWsId
      };
    });
  };

  const servicesToEdit: ServiceConfig[] = (activeWs?.services && activeWs.services.length > 0)
    ? activeWs.services
    : (localSettings.services || []);

  return (
    <div className="fixed inset-0 z-[1000] bg-[var(--modal-overlay)] backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-[var(--bg-card)] border border-[var(--border)] rounded-xl w-[94vw] max-w-[1380px] h-[88vh] max-h-[900px] flex flex-col overflow-hidden text-[var(--text-main)] font-sans shadow-2xl">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[var(--border)] bg-[var(--bg-card)] flex justify-between items-center shrink-0">
          <h2 className="text-sm font-semibold text-[var(--text-main)] flex items-center gap-2">
            <SettingsIcon className="w-4 h-4 text-[var(--text-dim)]" />
            Global Settings
          </h2>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 rounded-md hover:bg-[var(--bg-hover)] text-[var(--text-dim)] hover:text-[var(--text-main)] transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="px-6 py-3 border-b border-[var(--border)] bg-[var(--bg-elevated)] flex justify-between items-center shrink-0">
          <div className="flex items-center gap-1.5 p-1 bg-[var(--bg-card)] border border-[var(--border)] rounded-lg">
            <button
              type="button"
              onClick={() => setActiveTab('core')}
              className={`px-4 py-1.5 text-xs font-semibold rounded-md transition cursor-pointer ${
                activeTab === 'core'
                  ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]'
                  : 'text-[var(--text-dim)] hover:text-[var(--text-main)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              Workspaces
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('deploy')}
              className={`px-4 py-1.5 text-xs font-semibold rounded-md transition cursor-pointer ${
                activeTab === 'deploy'
                  ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]'
                  : 'text-[var(--text-dim)] hover:text-[var(--text-main)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              Deployment Scripts
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6 min-h-0 bg-[var(--bg-body)]">
          {activeTab === 'core' ? (
            <div className="max-w-4xl mx-auto space-y-6">
              {/* Profile & Shell */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-[11px] font-semibold text-[var(--text-dim)] uppercase tracking-wider block mb-1.5">
                    Name
                  </label>
                  <input
                    type="text"
                    value={localSettings.user_name || ''}
                    onChange={(e) => setLocalSettings(prev => ({ ...prev, user_name: e.target.value }))}
                    placeholder="Developer"
                    className="w-full h-9 text-xs px-3 bg-[var(--bg-elevated)] border border-[var(--border)] rounded-md text-[var(--text-main)] outline-none focus:border-[var(--border-strong)] transition"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-[var(--text-dim)] uppercase tracking-wider block mb-1.5">
                    Git Bash Path
                  </label>
                  <input
                    type="text"
                    value={localSettings.git_bash_path || ''}
                    onChange={(e) => setLocalSettings(prev => ({ ...prev, git_bash_path: e.target.value }))}
                    placeholder="C:\Program Files\Git\bin\bash.exe"
                    className="w-full h-9 text-xs px-3 bg-[var(--bg-elevated)] border border-[var(--border)] rounded-md text-[var(--text-main)] font-mono outline-none focus:border-[var(--border-strong)] transition"
                  />
                </div>
              </div>

              {/* Workspaces */}
              <div className="space-y-2.5">
                <div className="flex justify-between items-center">
                  <span className="text-[11px] font-semibold text-[var(--text-dim)] uppercase tracking-wider">
                    Workspaces
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsAddingWs(prev => !prev)}
                    className="text-xs px-3 h-8 rounded-md bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] font-semibold flex items-center gap-1.5 hover:bg-[var(--btn-primary-hover)] cursor-pointer transition"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add
                  </button>
                </div>

                {isAddingWs && (
                  <form
                    onSubmit={handleConfirmAddWorkspace}
                    className="p-3 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-card)] flex items-center gap-2"
                  >
                    <input
                      type="text"
                      value={newWsPath}
                      onChange={(e) => setNewWsPath(e.target.value)}
                      placeholder="/path/to/workspace"
                      autoFocus
                      className="flex-1 h-8 text-xs px-3 bg-[var(--bg-elevated)] border border-[var(--border)] rounded-md text-[var(--text-main)] font-mono outline-none focus:border-[var(--border-strong)]"
                    />
                    <button
                      type="submit"
                      className="h-8 px-3 text-xs font-semibold rounded-md bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-[var(--btn-primary-text)] cursor-pointer transition"
                    >
                      Confirm
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsAddingWs(false);
                        setNewWsPath('');
                      }}
                      className="h-8 px-3 text-xs rounded-md border border-[var(--border)] text-[var(--text-dim)] hover:text-[var(--text-main)] cursor-pointer transition"
                    >
                      Cancel
                    </button>
                  </form>
                )}

                <div className="border border-[var(--border)] rounded-lg overflow-hidden bg-[var(--bg-card)]">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--text-dim)] font-semibold">
                        <th className="p-3 w-14 text-center">Active</th>
                        <th className="p-3">Name</th>
                        <th className="p-3">Path</th>
                        <th className="p-3 w-16 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {localSettings.workspaces?.map((ws) => {
                        const isSelected = selectedWsId === ws.id || activeWs?.id === ws.id;
                        return (
                          <tr
                            key={ws.id}
                            onClick={() => handleSelectWorkspace(ws.id)}
                            className={`border-b border-[var(--border)] last:border-b-0 cursor-pointer transition ${
                              isSelected ? 'bg-[var(--bg-elevated)] font-semibold text-[var(--text-main)]' : 'hover:bg-[var(--bg-elevated)]/60 text-[var(--text-dim)]'
                            }`}
                          >
                            <td className="p-3 text-center">
                              <input
                                type="radio"
                                name="active_ws"
                                checked={isSelected}
                                onChange={() => handleSelectWorkspace(ws.id)}
                                className="accent-emerald-500 cursor-pointer"
                              />
                            </td>
                            <td className="p-3 font-semibold text-[var(--text-main)]">
                              <div className="flex items-center gap-2">
                                <Folder className="w-4 h-4 text-[var(--text-dim)] shrink-0" />
                                <span>{ws.name}</span>
                              </div>
                            </td>
                            <td className="p-3 font-mono text-[var(--text-dim)] truncate max-w-[360px]">{ws.path}</td>
                            <td className="p-3 text-right">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDeleteWorkspace(ws.id);
                                }}
                                aria-label="Delete workspace"
                                className="p-1.5 rounded-md hover:bg-rose-500/15 text-rose-400 transition cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Agent URLs */}
              {activeWs && (
                <div className="p-4 rounded-lg border border-[var(--border)] bg-[var(--bg-card)] space-y-3">
                  <div className="text-xs font-semibold text-[var(--text-main)] flex items-center gap-2">
                    <Server className="w-4 h-4 text-[var(--text-dim)]" />
                    <span>Agent URLs — {activeWs.name}</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="text-[11px] font-semibold text-[var(--text-dim)] uppercase block mb-1">Dev Agent</label>
                      <input
                        type="text"
                        value={activeWs.dev_agent_url || ''}
                        onChange={(e) => handleUpdateWsAgentUrl('dev_agent_url', e.target.value)}
                        placeholder="http://localhost:8555"
                        className="w-full h-9 text-xs px-3 bg-[var(--bg-elevated)] border border-[var(--border)] rounded-md text-[var(--text-main)] font-mono outline-none focus:border-[var(--border-strong)] transition"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-semibold text-[var(--text-dim)] uppercase block mb-1">Staging Agent</label>
                      <input
                        type="text"
                        value={activeWs.stg_agent_url || ''}
                        onChange={(e) => handleUpdateWsAgentUrl('stg_agent_url', e.target.value)}
                        placeholder="http://localhost:8555"
                        className="w-full h-9 text-xs px-3 bg-[var(--bg-elevated)] border border-[var(--border)] rounded-md text-[var(--text-main)] font-mono outline-none focus:border-[var(--border-strong)] transition"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-semibold text-[var(--text-dim)] uppercase block mb-1">Prod Agent</label>
                      <input
                        type="text"
                        value={activeWs.prod_agent_url || ''}
                        onChange={(e) => handleUpdateWsAgentUrl('prod_agent_url', e.target.value)}
                        placeholder="http://localhost:8555"
                        className="w-full h-9 text-xs px-3 bg-[var(--bg-elevated)] border border-[var(--border)] rounded-md text-[var(--text-main)] font-mono outline-none focus:border-[var(--border-strong)] transition"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4 flex flex-col h-full min-h-0">
              {/* Workspace selector & Actions */}
              <div className="flex flex-wrap justify-between items-center gap-3 shrink-0 bg-[var(--bg-card)] p-3 px-4 rounded-lg border border-[var(--border)]">
                <div className="flex items-center gap-3 flex-1 min-w-0">
                  <span className="text-xs font-medium text-[var(--text-dim)] shrink-0">Workspace:</span>
                  <div className="relative flex items-center bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border)] rounded-md px-3 h-8 transition">
                    <select
                      value={selectedWsId}
                      onChange={(e) => handleSelectWorkspace(e.target.value)}
                      className="bg-transparent text-xs font-semibold text-[var(--text-main)] font-mono outline-none border-none appearance-none pr-5 cursor-pointer"
                    >
                      {localSettings.workspaces?.map((w) => (
                        <option key={w.id} value={w.id} className="bg-[var(--bg-card)] text-[var(--text-main)]">{w.name}</option>
                      ))}
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-[var(--text-dim)] pointer-events-none absolute right-2" />
                  </div>

                  <span className="text-xs text-[var(--text-dim)] font-mono truncate">
                    {activeWs?.path}
                  </span>

                  {scanNotice && (
                    <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 shrink-0">
                      {scanNotice}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => scanWorkspaceFolders(activeWs, true)}
                    disabled={isScanning}
                    className="px-3 h-8 text-xs font-medium rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] hover:border-[var(--border-strong)] text-[var(--text-main)] flex items-center gap-1.5 cursor-pointer transition disabled:opacity-50"
                    title="Scan workspace for new folders"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isScanning ? 'animate-spin' : ''}`} />
                    Scan
                  </button>
                  <button
                    type="button"
                    onClick={handleAddCustomServiceRow}
                    className="px-3.5 h-8 text-xs font-semibold rounded-md bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-[var(--btn-primary-text)] flex items-center gap-1.5 cursor-pointer transition"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Row
                  </button>
                </div>
              </div>

              {/* Deployment Scripts Table */}
              <div className="flex-1 border border-[var(--border)] rounded-lg overflow-auto bg-[var(--bg-card)] min-h-0">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--text-dim)] font-semibold sticky top-0 z-10">
                      <th className="p-2.5 w-12 text-center">Show</th>
                      <th className="p-2.5 min-w-[165px]">Folder</th>
                      <th className="p-2.5 min-w-[165px]">Service</th>
                      <th className="p-2.5 min-w-[140px]">Dev</th>
                      <th className="p-2.5 min-w-[140px]">Staging</th>
                      <th className="p-2.5 w-12 text-center">Prod</th>
                      <th className="p-2.5 min-w-[140px]">Prod Cmd</th>
                      <th className="p-2.5 min-w-[110px]">Prod Pwd</th>
                      <th className="p-2.5 min-w-[130px]">Pre-deploy</th>
                      <th className="p-2.5 w-10 text-center"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {servicesToEdit.map((svc, idx) => {
                      const isEnabled = svc.enabled !== false && svc.show !== false;
                      return (
                        <tr key={`${svc.folder || svc.name}-${idx}`} className="border-b border-[var(--border)] last:border-b-0 hover:bg-[var(--bg-elevated)]/60 transition">
                          <td className="p-2 text-center">
                            <input
                              type="checkbox"
                              checked={isEnabled}
                              onChange={(e) => handleUpdateServiceField(idx, 'enabled', e.target.checked)}
                              className="accent-emerald-500 cursor-pointer w-4 h-4"
                            />
                          </td>

                          <td className="p-2">
                            <input
                              type="text"
                              value={svc.folder || svc.name}
                              onChange={(e) => handleUpdateServiceField(idx, 'folder', e.target.value)}
                              className="w-full h-8 text-xs px-2.5 bg-[var(--bg-elevated)] border border-[var(--border)] rounded-md text-[var(--text-main)] font-mono outline-none focus:border-[var(--border-strong)] transition"
                            />
                          </td>

                          <td className="p-2">
                            <input
                              type="text"
                              value={svc.name}
                              onChange={(e) => handleUpdateServiceField(idx, 'name', e.target.value)}
                              className="w-full h-8 text-xs px-2.5 bg-[var(--bg-elevated)] border border-[var(--border)] rounded-md text-[var(--text-main)] font-semibold outline-none focus:border-[var(--border-strong)] transition"
                            />
                          </td>

                          <td className="p-2">
                            <input
                              type="text"
                              value={svc.dev_cmd || svc.dev_script || ''}
                              onChange={(e) => handleUpdateServiceField(idx, 'dev_cmd', e.target.value)}
                              placeholder="./deploy-dev.sh"
                              className="w-full h-8 text-xs px-2.5 bg-[var(--bg-elevated)] border border-[var(--border)] rounded-md text-[var(--text-main)] font-mono outline-none focus:border-[var(--border-strong)] transition"
                            />
                          </td>

                          <td className="p-2">
                            <input
                              type="text"
                              value={svc.stg_cmd || svc.stg_script || ''}
                              onChange={(e) => handleUpdateServiceField(idx, 'stg_cmd', e.target.value)}
                              placeholder="./deploy-stg.sh"
                              className="w-full h-8 text-xs px-2.5 bg-[var(--bg-elevated)] border border-[var(--border)] rounded-md text-[var(--text-main)] font-mono outline-none focus:border-[var(--border-strong)] transition"
                            />
                          </td>

                          <td className="p-2 text-center">
                            <input
                              type="checkbox"
                              checked={svc.show_production === true}
                              onChange={(e) => handleUpdateServiceField(idx, 'show_production', e.target.checked)}
                              className="accent-emerald-500 cursor-pointer w-4 h-4"
                            />
                          </td>

                          <td className="p-2">
                            <input
                              type="text"
                              value={svc.prod_cmd || svc.prod_script || ''}
                              onChange={(e) => handleUpdateServiceField(idx, 'prod_cmd', e.target.value)}
                              placeholder="./deploy-prod.sh"
                              className="w-full h-8 text-xs px-2.5 bg-[var(--bg-elevated)] border border-[var(--border)] rounded-md text-[var(--text-main)] font-mono outline-none focus:border-[var(--border-strong)] transition"
                            />
                          </td>

                          <td className="p-2">
                            <input
                              type="password"
                              value={svc.prod_pwd || svc.prod_password_hash || ''}
                              onChange={(e) => handleUpdateServiceField(idx, 'prod_pwd', e.target.value)}
                              placeholder="Password"
                              className="w-full h-8 text-xs px-2.5 bg-[var(--bg-elevated)] border border-[var(--border)] rounded-md text-[var(--text-main)] font-mono outline-none focus:border-[var(--border-strong)] transition"
                            />
                          </td>

                          <td className="p-2">
                            <input
                              type="text"
                              value={svc.pre_deploy_cmd || svc.pre_deploy || ''}
                              onChange={(e) => handleUpdateServiceField(idx, 'pre_deploy_cmd', e.target.value)}
                              placeholder="go mod tidy"
                              className="w-full h-8 text-xs px-2.5 bg-[var(--bg-elevated)] border border-[var(--border)] rounded-md text-[var(--text-main)] font-mono outline-none focus:border-[var(--border-strong)] transition"
                            />
                          </td>

                          <td className="p-2 text-center">
                            <button
                              type="button"
                              onClick={() => handleDeleteServiceRow(idx)}
                              className="p-1.5 rounded-md hover:bg-rose-500/15 text-rose-400 transition cursor-pointer"
                              title="Delete Row"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-[var(--border)] flex justify-end gap-3 bg-[var(--bg-card)] shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 h-9 text-xs font-medium rounded-md border border-[var(--border)] text-[var(--text-dim)] hover:text-[var(--text-main)] hover:bg-[var(--bg-hover)] transition cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="px-5 h-9 text-xs font-semibold rounded-md bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-[var(--btn-primary-text)] flex items-center gap-2 transition cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" /> Save
          </button>
        </div>
      </div>
    </div>
  );
};
