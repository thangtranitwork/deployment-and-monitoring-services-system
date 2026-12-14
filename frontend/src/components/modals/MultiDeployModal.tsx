import React, { useState, useEffect, useMemo, useRef } from 'react';
import { CheckSquare, Trash2, Play, RefreshCw, Search, Sparkles, ArrowLeft, ArrowRight, Layers, ShieldAlert, X } from 'lucide-react';
import { Service } from '../../types';
import { ProdPasswordModal } from './ProdPasswordModal';

interface MultiDeployModalProps {
  isOpen: boolean;
  onClose: () => void;
  services: Service[];
  onTriggerMultiDeploy?: (selectedServices: string[], env: string, msg: string, gitResetMode?: string) => void;
  activeWorkspaceId?: string;
  onDeployComplete?: () => void;
  initialSelectedServices?: string[];
  autoStart?: boolean;
}

export const MultiDeployModal: React.FC<MultiDeployModalProps> = ({
  isOpen,
  onClose,
  services,
  onTriggerMultiDeploy,
  activeWorkspaceId,
  onDeployComplete,
  initialSelectedServices,
  autoStart
}) => {
  const [selectedServices, setSelectedServices] = useState<string[]>([]);
  const [targetEnv, setTargetEnv] = useState<string>('Development');
  const [deployMsg, setDeployMsg] = useState<string>('');
  const [searchFilter, setSearchFilter] = useState<string>('');
  const [msgIdx, setMsgIdx] = useState<number>(-1);
  const [gitResetMode, setGitResetMode] = useState<string>('none');

  // Live Console state - always starts as false (Selection View) when modal is opened
  const [showConsoleGrid, setShowConsoleGrid] = useState<boolean>(false);
  const [deployingServices, setDeployingServices] = useState<string[]>([]);
  const [serviceLogs, setServiceLogs] = useState<Record<string, { status: 'pending' | 'deploying' | 'success' | 'failed'; log: string }>>({});

  // Production password gate state
  const [isProdPassOpen, setIsProdPassOpen] = useState<boolean>(false);
  const [prodPassword, setProdPassword] = useState<string>('');
  const [pendingProdBatch, setPendingProdBatch] = useState<{ services: string[]; env: string; msg: string; resetMode: string; isRetry?: boolean } | null>(null);

  const servicesRef = useRef<Service[]>(services);
  useEffect(() => {
    servicesRef.current = services;
  }, [services]);

  // Initialize selection/env from localStorage and handle Auto-Start atomically when modal opens
  useEffect(() => {
    if (!isOpen) return;

    const selectedKey = activeWorkspaceId ? `ids_multi_deploy_selected_${activeWorkspaceId}` : 'ids_multi_deploy_selected';
    const envKey = activeWorkspaceId ? `ids_multi_deploy_env_${activeWorkspaceId}` : 'ids_multi_deploy_env';

    const savedEnv = localStorage.getItem(envKey);
    const resolvedEnv = savedEnv || 'Development';
    setTargetEnv(resolvedEnv);

    const savedMode = localStorage.getItem('lastGitResetMode');
    const resolvedMode = savedMode || 'none';
    setGitResetMode(resolvedMode);

    let resolvedSelected: string[] = [];
    const saved = localStorage.getItem(selectedKey);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          resolvedSelected = parsed.filter(name => servicesRef.current.some(s => s.name === name));
        }
      } catch {
        // ignore
      }
    }

    if (initialSelectedServices && initialSelectedServices.length > 0 && autoStart) {
      console.log('🚀 [MultiDeployModal] Auto-Start triggered with 5-worker pool for:', initialSelectedServices, 'env:', resolvedEnv);
      setSelectedServices(initialSelectedServices);
      startBatchExecution(initialSelectedServices, resolvedEnv, deployMsg, resolvedMode, prodPassword);
    } else {
      setSelectedServices(resolvedSelected);
      setShowConsoleGrid(false);
    }
  }, [isOpen, activeWorkspaceId, initialSelectedServices, autoStart]);

  const handleTargetEnvChange = (env: string) => {
    setTargetEnv(env);
    const envKey = activeWorkspaceId ? `ids_multi_deploy_env_${activeWorkspaceId}` : 'ids_multi_deploy_env';
    localStorage.setItem(envKey, env);
  };

  const commitSuggestions = useMemo(() => {
    const list: string[] = [];
    services.forEach(s => {
      if (s.last_commit && !list.includes(s.last_commit)) {
        list.push(s.last_commit);
      }
    });
    return list;
  }, [services]);

  const handleNextSuggestMsg = () => {
    if (commitSuggestions.length === 0) return;
    const nextIndex = (msgIdx + 1) % commitSuggestions.length;
    setMsgIdx(nextIndex);
    setDeployMsg(commitSuggestions[nextIndex]);
  };

  const handlePrevSuggestMsg = () => {
    if (commitSuggestions.length === 0) return;
    const prevIndex = (msgIdx - 1 + commitSuggestions.length) % commitSuggestions.length;
    setMsgIdx(prevIndex);
    setDeployMsg(commitSuggestions[prevIndex]);
  };

  const filteredServices = useMemo(() => {
    if (!searchFilter.trim()) return services;
    const q = searchFilter.toLowerCase();
    return services.filter(s =>
      s.name.toLowerCase().includes(q) ||
      (s.branch && s.branch.toLowerCase().includes(q)) ||
      (s.last_commit && s.last_commit.toLowerCase().includes(q))
    );
  }, [services, searchFilter]);

  const isEligible = (s: Service, env: string) => {
    if (env === 'Development') return s.has_dev;
    if (env === 'Staging') return s.has_stg;
    if (env === 'Production') return s.has_prod;
    return true;
  };

  const eligibleFilteredServices = useMemo(() => {
    return filteredServices.filter(s => isEligible(s, targetEnv));
  }, [filteredServices, targetEnv]);

  const toggleSelectService = (name: string, eligible: boolean) => {
    if (!eligible) return;
    setSelectedServices(prev => {
      const next = prev.includes(name) ? prev.filter(n => n !== name) : [...prev, name];
      const selectedKey = activeWorkspaceId ? `ids_multi_deploy_selected_${activeWorkspaceId}` : 'ids_multi_deploy_selected';
      localStorage.setItem(selectedKey, JSON.stringify(next));
      return next;
    });
  };

  const handleSelectAllEligible = () => {
    const eligibleNames = eligibleFilteredServices.map(s => s.name);
    const combined = Array.from(new Set([...selectedServices, ...eligibleNames]));
    setSelectedServices(combined);
    const selectedKey = activeWorkspaceId ? `ids_multi_deploy_selected_${activeWorkspaceId}` : 'ids_multi_deploy_selected';
    localStorage.setItem(selectedKey, JSON.stringify(combined));
  };

  const handleClearAll = () => {
    setSelectedServices([]);
    const selectedKey = activeWorkspaceId ? `ids_multi_deploy_selected_${activeWorkspaceId}` : 'ids_multi_deploy_selected';
    localStorage.removeItem(selectedKey);
  };

  const handleToggleGitResetMode = (mode: string) => {
    const nextMode = gitResetMode === mode ? 'none' : mode;
    setGitResetMode(nextMode);
    localStorage.setItem('lastGitResetMode', nextMode);
  };

  const isDeployErrorLog = (content: string) =>
    content.includes('[ERROR]') ||
    content.includes('Aborting') ||
    content.includes('[STATUS] Failed') ||
    content.includes('[Deploy FAILED') ||
    content.includes('[Deploy error') ||
    content.includes('❌');

  const startBatchExecution = (
    serviceList: string[],
    env: string,
    msg: string,
    resetMode: string,
    password?: string,
    isRetry: boolean = false
  ) => {
    const isNoDeploy = resetMode === 'reset_staging_no_deploy' || resetMode === 'reset_main_no_deploy';
    if (env === 'Production' && !isNoDeploy && !password) {
      setPendingProdBatch({ services: serviceList, env, msg, resetMode, isRetry });
      setIsProdPassOpen(true);
      return;
    }

    if (!isRetry) {
      setDeployingServices(serviceList);
      const initialLogs: Record<string, { status: 'pending' | 'deploying' | 'success' | 'failed'; log: string }> = {};
      serviceList.forEach(name => {
        initialLogs[name] = {
          status: 'pending',
          log: `⏳ [${new Date().toLocaleTimeString()}] Queued [${name}] (Git Mode: ${resetMode}) — Waiting for build worker...\n`
        };
      });
      setServiceLogs(initialLogs);
      setShowConsoleGrid(true);

      if (onTriggerMultiDeploy) {
        onTriggerMultiDeploy(serviceList, env, msg, resetMode);
      }
    } else {
      serviceList.forEach(name => {
        setServiceLogs(prev => ({
          ...prev,
          [name]: {
            status: 'pending',
            log: `[QUEUED] [${new Date().toLocaleTimeString()}] Re-queued [${name}] — Waiting for build worker...\n`
          }
        }));
      });
    }

    runBatchDeployWithWorkerLimit(serviceList, env, msg, resetMode, password).then(() => {
      onDeployComplete?.();
    });
  };

  // ── 5-Worker Concurrency Pool Handler ──────────────────────────────────
  const runBatchDeployWithWorkerLimit = async (
    serviceList: string[],
    env: string,
    message: string,
    resetMode: string,
    password?: string
  ) => {
    if (serviceList.length === 0) return;

    const MAX_WORKERS = 5;
    const queue = [...serviceList];
    let activeWorkers = 0;

    return new Promise<void>((resolve) => {
      const processNext = () => {
        if (queue.length === 0 && activeWorkers === 0) {
          resolve();
          return;
        }

        while (queue.length > 0 && activeWorkers < MAX_WORKERS) {
          const serviceName = queue.shift()!;
          activeWorkers++;

          let slotReleased = false;
          const releaseSlot = () => {
            if (!slotReleased) {
              slotReleased = true;
              activeWorkers--;
              processNext(); // Immediately trigger next queued service
            }
          };

          deploySingleService(
            serviceName,
            env,
            message,
            resetMode,
            password,
            /* onVerificationStarted */ () => {
              releaseSlot();
            }
          ).finally(() => {
            releaseSlot();
          });
        }
      };

      processNext();
    });
  };

  const deploySingleService = async (
    name: string,
    env: string,
    message: string,
    resetMode: string,
    password?: string,
    onVerificationStarted?: () => void
  ) => {
    const isNoDeploy = resetMode === 'reset_staging_no_deploy' || resetMode === 'reset_main_no_deploy';
    setServiceLogs(prev => ({
      ...prev,
      [name]: {
        status: 'deploying',
        log: `[START] [${new Date().toLocaleTimeString()}] Starting ${isNoDeploy ? 'Git Reset' : 'deployment'} for [${name}] on ${env}...\n`
      }
    }));

    try {
      const res = await fetch('/api/deploy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          service: name,
          env: env,
          message: message,
          password: password || undefined,
          git_reset_mode: resetMode !== 'none' ? resetMode : undefined,
          reset_staging: resetMode === 'reset_staging_deploy',
          workspace_id: activeWorkspaceId
        })
      });

      if (res.status === 401) {
        setProdPassword('');
        setServiceLogs(prev => ({
          ...prev,
          [name]: {
            status: 'failed',
            log: (prev[name]?.log || '') + '\n[ERROR] Access Denied: Invalid production password.\n'
          }
        }));
        return;
      }

      if (!res.ok) {
        const errText = await res.text();
        setServiceLogs(prev => ({
          ...prev,
          [name]: {
            status: 'failed',
            log: (prev[name]?.log || '') + `\n[ERROR] ${errText || 'Action failed.'}\n`
          }
        }));
        return;
      }

      if (!res.body) {
        setServiceLogs(prev => ({
          ...prev,
          [name]: {
            status: 'failed',
            log: (prev[name]?.log || '') + '\n[ERROR] Failed to read deployment stream.\n'
          }
        }));
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let sseBuffer = '';
      let hasError = false;

      const processEvent = (event: string) => {
        const trimmed = event.trimStart();
        if (!trimmed.startsWith('data: ')) return;
        const content = trimmed.slice(6);
        if (isDeployErrorLog(content)) {
          hasError = true;
        }

        // If build finished & reached verification / healthcheck step, release build worker slot immediately
        if (
          content.includes('[Deploy script finished') ||
          content.includes('[Verification]') ||
          content.includes('Waiting 5 seconds')
        ) {
          if (onVerificationStarted) {
            onVerificationStarted();
          }
        }

        if (content.trim() !== '[EOF]') {
          setServiceLogs(prev => ({
            ...prev,
            [name]: {
              status: hasError ? 'failed' : 'deploying',
              log: (prev[name]?.log || '') + content + '\n'
            }
          }));
        }
      };

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        sseBuffer += decoder.decode(value, { stream: true });
        const events = sseBuffer.split('\n\n');
        sseBuffer = events.pop() || '';
        for (const event of events) {
          processEvent(event);
        }
      }
      if (sseBuffer.trim()) {
        processEvent(sseBuffer);
      }

      setServiceLogs(prev => ({
        ...prev,
        [name]: {
          status: hasError ? 'failed' : 'success',
          log: (prev[name]?.log || '') + (hasError ? '\n[ERROR] Finished with errors.' : '\n[DONE] Process completed successfully!')
        }
      }));
    } catch (err: any) {
      setServiceLogs(prev => ({
        ...prev,
        [name]: {
          status: 'failed',
          log: (prev[name]?.log || '') + `\n[ERROR] Network Error: ${err.message || 'Request failed'}\n`
        }
      }));
    }
  };

  const handleStartDeploy = () => {
    if (selectedServices.length === 0) return;
    startBatchExecution(selectedServices, targetEnv, deployMsg, gitResetMode, prodPassword, false);
  };

  const handleRetrySingle = (name: string) => {
    startBatchExecution([name], targetEnv, deployMsg, gitResetMode, prodPassword, true);
  };

  const handleRetryAllFailed = () => {
    const failedNames = Object.keys(serviceLogs).filter(name => serviceLogs[name]?.status === 'failed');
    if (failedNames.length === 0) return;
    startBatchExecution(failedNames, targetEnv, deployMsg, gitResetMode, prodPassword, true);
  };

  const handleConfirmProdPassword = (password: string) => {
    setProdPassword(password);
    setIsProdPassOpen(false);
    if (pendingProdBatch) {
      const { services: svcList, env, msg, resetMode, isRetry } = pendingProdBatch;
      setPendingProdBatch(null);
      startBatchExecution(svcList, env, msg, resetMode, password, isRetry);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] bg-black/80 flex items-center justify-center p-4">
      {!showConsoleGrid ? (
        <div className="relative w-[96vw] max-w-[1640px] h-[92vh] max-h-[92vh] bg-[var(--bg-card)] border border-[var(--border)] rounded-lg flex flex-col overflow-hidden text-[var(--text-main)]">
          
          {/* Header Bar */}
          <div className="px-5 py-3 border-b border-[var(--border)] flex justify-between items-center bg-[var(--bg-card)] shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="w-6 h-6 rounded bg-[var(--bg-elevated)] border border-[var(--border)] flex items-center justify-center text-[var(--text-main)]">
                <Sparkles className="w-3.5 h-3.5" />
              </div>
              <h2 className="text-sm font-semibold text-[var(--text-main)] tracking-tight">
                Multi-Service Deployment
              </h2>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-md hover:bg-[var(--bg-hover)] text-[var(--text-dim)] hover:text-[var(--text-main)] flex items-center justify-center transition cursor-pointer"
              title="Close"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Top Control Panel */}
          <div className="p-4 border-b border-[var(--border)] bg-[var(--bg-card)] space-y-3 shrink-0">
            <div className="grid grid-cols-12 gap-4 items-end">
              
              {/* Environment Selector */}
              <div className="col-span-3">
                <label className="text-[10px] font-mono font-bold text-[var(--text-muted)] uppercase tracking-wider block mb-1.5">Target Environment</label>
                <div className="flex p-0.5 bg-[var(--bg-elevated)] rounded-md border border-[var(--border)] gap-0.5">
                  {['Development', 'Staging', 'Production'].map(env => (
                    <button
                      key={env}
                      type="button"
                      onClick={() => handleTargetEnvChange(env)}
                      className={`flex-1 py-1.5 text-xs font-medium rounded transition cursor-pointer ${
                        targetEnv === env
                          ? env === 'Production'
                            ? 'bg-rose-600 text-white font-semibold'
                            : 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] font-semibold'
                          : 'bg-transparent text-[var(--text-dim)] hover:text-[var(--text-main)] hover:bg-[var(--bg-hover)]'
                      }`}
                    >
                      {env}
                    </button>
                  ))}
                </div>
              </div>

              {/* Deploy Message Input */}
              <div className="col-span-5">
                <label className="text-[10px] font-mono font-bold text-[var(--text-muted)] uppercase tracking-wider block mb-1.5">Deploy Description / Commit</label>
                <div className="flex gap-1.5 items-center">
                  <button
                    type="button"
                    onClick={handleNextSuggestMsg}
                    className="w-9 h-9 border border-[var(--border)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] hover:border-[var(--border-strong)] text-[var(--text-dim)] hover:text-[var(--text-main)] rounded-md text-xs flex items-center justify-center cursor-pointer transition shrink-0"
                    title="Newer Commit Suggestion"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                  </button>
                  <input
                    type="text"
                    value={deployMsg}
                    onChange={e => setDeployMsg(e.target.value)}
                    placeholder="Enter deployment description or select commit..."
                    className="flex-1 h-9 text-xs px-3 bg-[var(--bg-elevated)] border border-[var(--border)] focus:border-[var(--border-strong)] rounded-md text-[var(--text-main)] placeholder-[var(--text-muted)] focus:outline-none transition font-mono"
                  />
                  <button
                    type="button"
                    onClick={handlePrevSuggestMsg}
                    className="w-9 h-9 border border-[var(--border)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] hover:border-[var(--border-strong)] text-[var(--text-dim)] hover:text-[var(--text-main)] rounded-md text-xs flex items-center justify-center cursor-pointer transition shrink-0"
                    title="Older Commit Suggestion"
                  >
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Search Services */}
              <div className="col-span-4">
                <label className="text-[10px] font-mono font-bold text-[var(--text-muted)] uppercase tracking-wider block mb-1.5">Filter Services</label>
                <div className="relative flex items-center">
                  <input
                    type="text"
                    value={searchFilter}
                    onChange={e => setSearchFilter(e.target.value)}
                    placeholder="Search by service name, branch or commit..."
                    className="w-full h-9 text-xs pl-9 pr-3 bg-[var(--bg-elevated)] border border-[var(--border)] focus:border-[var(--border-strong)] rounded-md text-[var(--text-main)] placeholder-[var(--text-muted)] focus:outline-none transition font-mono"
                  />
                  <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 pointer-events-none" />
                </div>
              </div>
            </div>

            {/* Git Reset Modes & Selection Toolbar */}
            <div className="flex justify-between items-center pt-3 border-t border-[var(--border)] flex-wrap gap-2">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[10px] font-mono font-bold text-[var(--text-muted)] uppercase tracking-wider mr-1">Git Actions:</span>
                <button
                  type="button"
                  onClick={() => handleToggleGitResetMode('reset_staging_deploy')}
                  className={`h-7 px-2.5 text-[11px] font-medium rounded-md border transition cursor-pointer flex items-center gap-1 ${
                    gitResetMode === 'reset_staging_deploy'
                      ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] border-[var(--btn-primary-bg)] font-semibold'
                      : 'bg-[var(--bg-elevated)] border-[var(--border)] text-[var(--text-dim)] hover:text-[var(--text-main)] hover:bg-[var(--bg-hover)] hover:border-[var(--border-strong)]'
                  }`}
                  title="Reset Staging branch and deploy"
                >
                  Deploy Staging
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleGitResetMode('reset_staging_no_deploy')}
                  className={`h-7 px-2.5 text-[11px] font-medium rounded-md border transition cursor-pointer flex items-center gap-1 ${
                    gitResetMode === 'reset_staging_no_deploy'
                      ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] border-[var(--btn-primary-bg)] font-semibold'
                      : 'bg-[var(--bg-elevated)] border-[var(--border)] text-[var(--text-dim)] hover:text-[var(--text-main)] hover:bg-[var(--bg-hover)] hover:border-[var(--border-strong)]'
                  }`}
                  title="Reset Staging branch without deploying"
                >
                  Reset Staging
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleGitResetMode('reset_main_deploy')}
                  className={`h-7 px-2.5 text-[11px] font-medium rounded-md border transition cursor-pointer flex items-center gap-1 ${
                    gitResetMode === 'reset_main_deploy'
                      ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] border-[var(--btn-primary-bg)] font-semibold'
                      : 'bg-[var(--bg-elevated)] border-[var(--border)] text-[var(--text-dim)] hover:text-[var(--text-main)] hover:bg-[var(--bg-hover)] hover:border-[var(--border-strong)]'
                  }`}
                  title="Reset Main branch and deploy"
                >
                  Deploy Main
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleGitResetMode('reset_main_no_deploy')}
                  className={`h-7 px-2.5 text-[11px] font-medium rounded-md border transition cursor-pointer flex items-center gap-1 ${
                    gitResetMode === 'reset_main_no_deploy'
                      ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] border-[var(--btn-primary-bg)] font-semibold'
                      : 'bg-[var(--bg-elevated)] border-[var(--border)] text-[var(--text-dim)] hover:text-[var(--text-main)] hover:bg-[var(--bg-hover)] hover:border-[var(--border-strong)]'
                  }`}
                  title="Reset Main branch without deploying"
                >
                  Reset Main
                </button>
                {gitResetMode !== 'none' && (
                  <button
                    type="button"
                    onClick={() => handleToggleGitResetMode(gitResetMode)}
                    className="text-[10px] font-mono text-rose-400 hover:text-rose-300 px-2 py-1 rounded-md bg-rose-500/10 border border-rose-500/30 cursor-pointer"
                    title="Clear Git Mode"
                  >
                    ✕ Clear
                  </button>
                )}
              </div>

              {/* Selection Controls */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSelectAllEligible}
                  className="h-8 px-3 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] hover:border-[var(--border-strong)] text-[var(--text-main)] text-xs font-medium flex items-center gap-1.5 cursor-pointer transition"
                >
                  <CheckSquare className="w-3.5 h-3.5" /> Select All Eligible
                </button>
                {selectedServices.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearAll}
                    className="h-8 px-3 rounded-md border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 text-xs font-medium flex items-center gap-1.5 cursor-pointer transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Clear
                  </button>
                )}
                <span className="text-xs text-[var(--text-dim)] font-mono pl-1">
                  Selected: <strong className="text-[var(--text-main)] font-bold">{selectedServices.length}</strong> / {services.length}
                </span>
              </div>
            </div>
          </div>

          {/* Cards Grid */}
          <div className="flex-1 overflow-y-auto p-4 grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-2.5 bg-[var(--bg-body)] custom-scrollbar">
            {filteredServices.map(svc => {
              const eligible = isEligible(svc, targetEnv);
              const isSelected = selectedServices.includes(svc.name);
              const hasSuggest = (svc.ahead || 0) > 0 || (svc.ahead_staging || 0) > 0;

              return (
                <div
                  key={svc.name}
                  onClick={() => toggleSelectService(svc.name, eligible)}
                  className={`group relative p-3 rounded-md border transition flex flex-col justify-between select-none ${
                    !eligible
                      ? 'opacity-45 border-[var(--border)] bg-[var(--bg-body)] cursor-not-allowed'
                      : isSelected
                      ? 'border-[var(--border-strong)] bg-[var(--bg-active)] cursor-pointer'
                      : 'border-[var(--border)] bg-[var(--bg-card)] hover:bg-[var(--bg-elevated)] hover:border-[var(--border-strong)] cursor-pointer'
                  }`}
                >
                  {/* Card Header */}
                  <div className="flex justify-between items-start gap-1">
                    <span className="font-semibold text-xs text-[var(--text-main)] truncate">
                      {svc.name}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      {hasSuggest && (
                        <span
                          className="text-[9px] font-mono font-semibold px-1.5 py-0.5 rounded bg-[var(--bg-elevated)] text-[var(--text-main)] border border-[var(--border-strong)]"
                          title={`Has un-deployed changes (+${svc.ahead || 0})`}
                        >
                          +{Math.max(svc.ahead || 0, svc.ahead_staging || 0)}
                        </span>
                      )}
                      {!eligible && (
                        <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-[var(--bg-elevated)] text-[var(--text-muted)] border border-[var(--border)]">
                          No {targetEnv}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Branch & Commit details */}
                  <div className="my-2 space-y-1">
                    <div className="flex justify-between items-center text-[10.5px]">
                      <span className="font-mono text-[var(--text-dim)] truncate">
                        {svc.branch}
                      </span>
                      {svc.staged_changes ? (
                        <span className="text-[9px] font-mono bg-[var(--bg-elevated)] text-[var(--text-main)] border border-[var(--border)] px-1 rounded">
                          S:{svc.staged_changes}
                        </span>
                      ) : null}
                    </div>
                    <div className="text-[10px] text-[var(--text-muted)] truncate font-sans line-clamp-1">
                      {svc.last_commit || '—'}
                    </div>
                  </div>

                  {/* Selection Indicator */}
                  <div className="pt-2 border-t border-[var(--border)] flex justify-between items-center text-[10px] font-mono">
                    <span className={`font-semibold ${isSelected ? 'text-[var(--text-main)]' : 'text-[var(--text-muted)]'}`}>
                      {isSelected ? 'Selected' : eligible ? 'Ready' : 'Disabled'}
                    </span>

                    <div className={`w-4 h-4 rounded border flex items-center justify-center transition ${
                      isSelected ? 'border-[var(--btn-primary-bg)] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]' : 'border-[var(--border-strong)] bg-[var(--bg-elevated)]'
                    }`}>
                      {isSelected && <span className="text-[10px] font-bold">✓</span>}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Modal Footer */}
          <div className="px-5 py-3 border-t border-[var(--border)] flex justify-between items-center bg-[var(--bg-card)] shrink-0">
            <button
              onClick={onClose}
              className="px-4 py-1.5 text-xs font-medium rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] hover:border-[var(--border-strong)] text-[var(--text-dim)] hover:text-[var(--text-main)] transition cursor-pointer"
            >
              Cancel
            </button>

            <button
              type="button"
              disabled={selectedServices.length === 0}
              onClick={handleStartDeploy}
              className="px-5 py-2 text-xs font-semibold rounded-md flex items-center gap-2 bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-[var(--btn-primary-text)] border border-[var(--btn-primary-bg)] transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <span>
                {gitResetMode === 'reset_staging_no_deploy'
                  ? `Reset Staging Only (${selectedServices.length})`
                  : gitResetMode === 'reset_main_no_deploy'
                  ? `Reset Main Only (${selectedServices.length})`
                  : gitResetMode === 'reset_staging_deploy'
                  ? `Deploy Staging + Reset (${selectedServices.length})`
                  : gitResetMode === 'reset_main_deploy'
                  ? `Deploy Main + Reset (${selectedServices.length})`
                  : `Deploy Selected (${selectedServices.length})`}
              </span>
            </button>
          </div>
        </div>
      ) : (
        /* View 2: Live Multi-Deploy Console Modal */
        <div className="relative w-[96vw] max-w-[1800px] h-[92vh] max-h-[92vh] bg-[var(--bg-card)] border border-[var(--border)] rounded-lg flex flex-col overflow-hidden text-[var(--text-main)]">
          <div className="px-5 py-3 border-b border-[var(--border)] flex justify-between items-center bg-[var(--bg-card)] shrink-0">
            <div className="flex items-center gap-3">
              <span className="text-sm font-semibold text-[var(--text-main)]">Live Multi-Deploy Matrix Console</span>
              <span className="text-[11px] px-2 py-0.5 rounded bg-[var(--bg-elevated)] border border-[var(--border)] text-[var(--text-dim)] font-mono">
                {deployingServices.length} Services
              </span>
              <span className="text-[11px] px-2 py-0.5 rounded bg-[var(--bg-elevated)] border border-[var(--border)] text-[var(--text-dim)] font-mono">
                Max 5 Concurrent
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleRetryAllFailed}
                className="px-3 py-1.5 text-xs font-medium bg-[var(--bg-elevated)] border border-[var(--border)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)] text-[var(--text-main)] rounded-md cursor-pointer transition"
              >
                Retry Failed
              </button>

              <button
                type="button"
                onClick={() => setShowConsoleGrid(false)}
                className="px-3 py-1.5 text-xs font-medium bg-[var(--bg-elevated)] border border-[var(--border)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)] text-[var(--text-main)] rounded-md cursor-pointer transition"
              >
                ← Selection View
              </button>

              <button onClick={onClose} className="w-7 h-7 rounded-md bg-[var(--bg-elevated)] border border-[var(--border)] hover:bg-[var(--bg-hover)] text-[var(--text-dim)] hover:text-[var(--text-main)] flex items-center justify-center transition cursor-pointer text-xs">
                ✕
              </button>
            </div>
          </div>

          <div className={`flex-1 p-4 ${
            deployingServices.length <= 1
              ? 'grid grid-cols-1 h-full gap-3'
              : deployingServices.length === 2
              ? 'grid grid-cols-1 md:grid-cols-2 h-full gap-3'
              : deployingServices.length === 3
              ? 'grid grid-cols-1 md:grid-cols-3 h-full gap-3'
              : deployingServices.length === 4
              ? 'grid grid-cols-1 md:grid-cols-2 md:grid-rows-2 h-full gap-3'
              : deployingServices.length === 5 || deployingServices.length === 6
              ? 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 md:grid-rows-2 h-full gap-3'
              : deployingServices.length <= 8
              ? 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 md:grid-rows-2 h-full gap-3'
              : 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 auto-rows-[280px] gap-3 overflow-y-auto'
          } bg-[var(--bg-body)] overflow-hidden custom-scrollbar`}>
            {deployingServices.map(name => {
              const item = serviceLogs[name] || { status: 'deploying', log: '' };
              return (
                <div key={name} className="border border-[var(--border)] rounded-md bg-[var(--bg-body)] flex flex-col overflow-hidden h-full min-h-[220px]">
                  <div className="px-3 py-2 bg-[var(--bg-card)] border-b border-[var(--border)] flex justify-between items-center font-mono text-xs shrink-0">
                    <span className="font-semibold text-[var(--text-main)] truncate">{name}</span>
                    <div className="flex items-center gap-2">
                      <span className={`text-[9.5px] font-bold px-2 py-0.5 rounded uppercase ${
                        item.status === 'success' ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' :
                        item.status === 'failed' ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30' : 'bg-amber-500/20 text-amber-400 border border-amber-500/30 animate-pulse'
                      }`}>
                        {item.status}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRetrySingle(name)}
                        className="p-1 rounded hover:bg-[var(--bg-hover)] text-[var(--text-dim)] hover:text-[var(--text-main)] cursor-pointer"
                        title="Retry deploy"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <pre className="flex-1 p-3 font-mono text-[11px] text-[var(--text-dim)] overflow-y-auto whitespace-pre-wrap leading-relaxed bg-[var(--bg-body)] custom-scrollbar">
                    {item.log || 'Waiting for output logs...'}
                  </pre>
                </div>
              );
            })}
          </div>

          <div className="px-5 py-3 border-t border-[var(--border)] flex justify-between items-center bg-[var(--bg-card)] shrink-0">
            <span className="text-xs text-[var(--text-dim)] font-mono">Press <kbd className="px-1.5 py-0.5 rounded bg-[var(--bg-elevated)] border border-[var(--border)] font-mono text-[var(--text-main)] text-[11px]">Esc</kbd> to close.</span>
            <button onClick={onClose} className="px-4 py-1.5 text-xs font-semibold rounded-md bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-[var(--btn-primary-text)] cursor-pointer transition">
              Close Console View
            </button>
          </div>
        </div>
      )}

      <ProdPasswordModal
        isOpen={isProdPassOpen}
        onClose={() => {
          setIsProdPassOpen(false);
          setPendingProdBatch(null);
        }}
        onConfirm={handleConfirmProdPassword}
        targetAction={pendingProdBatch ? `Multi-Deploy (${pendingProdBatch.services.length} services)` : 'Multi-Deploy'}
      />
    </div>
  );
};
