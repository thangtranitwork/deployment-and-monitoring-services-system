import React, { useState, useEffect } from 'react';
import { RefreshCw, Zap, ChevronDown, ChevronRight, Search, AlertTriangle, CheckCircle2, FileText, GitCommit, RotateCcw, GitCompare, Package, X } from 'lucide-react';
import { Service } from '../../types';
import { CyberLoader } from '../CyberLoader';

interface CompareModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenMultiDeploy?: () => void;
  services?: Service[];
}

interface CompareCommit {
  hash: string;
  subject: string;
  author: string;
  date: string;
}

interface CompareFile {
  path: string;
  status: string; // 'Modified' | 'Added' | 'Deleted' | 'Renamed'
}

interface CompareResultItem {
  name: string;
  local_branch: string;
  target_branch?: string;
  ahead?: number;
  behind?: number;
  commits?: CompareCommit[];
  files?: CompareFile[];
  error?: string;
}

export const CompareModal: React.FC<CompareModalProps> = ({
  isOpen,
  onClose,
  onOpenMultiDeploy
}) => {
  const [targetBranch, setTargetBranch] = useState<string>('origin/staging');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [restoreOriginalBranch, setRestoreOriginalBranch] = useState<boolean>(true);
  const [results, setResults] = useState<CompareResultItem[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [updatingStaging, setUpdatingStaging] = useState<string>('');
  const [statusMsg, setStatusMsg] = useState<string>('');
  const [confirmUpdateAll, setConfirmUpdateAll] = useState<boolean>(false);
  const [expandedMap, setExpandedMap] = useState<Record<string, boolean>>({});

  const fetchComparison = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/git/compare-all?target=${encodeURIComponent(targetBranch)}`);
      if (res.ok) {
        const data = await res.json();
        const list: CompareResultItem[] = Array.isArray(data) ? data : (data.results || []);
        setResults(list);

        // Auto expand cards with diffs
        const autoExpanded: Record<string, boolean> = {};
        list.forEach(item => {
          const hasCommits = (item.commits && item.commits.length > 0);
          const hasFiles = (item.files && item.files.length > 0);
          if ((hasCommits || hasFiles) && !item.error) {
            autoExpanded[item.name] = true;
          }
        });
        setExpandedMap(autoExpanded);
      }
    } catch (e) {
      setResults([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchComparison();
    }
  }, [isOpen, targetBranch]);

  if (!isOpen) return null;

  const toggleExpand = (name: string) => {
    setExpandedMap(prev => ({
      ...prev,
      [name]: !prev[name]
    }));
  };

  // Helper to fetch current active branch name
  const getCurrentBranch = async (serviceName: string): Promise<string> => {
    try {
      const res = await fetch(`/api/git/branches/${encodeURIComponent(serviceName)}`);
      if (res.ok) {
        const data = await res.json();
        const list = Array.isArray(data) ? data : (data.branches || []);
        for (const b of list) {
          if (typeof b === 'string' && b.startsWith('*')) {
            return b.replace('*', '').trim();
          } else if (typeof b === 'object' && (b.is_current || b.current)) {
            return (b.name || '').replace('*', '').trim();
          }
        }
      }
    } catch (e) {}
    return '';
  };

  // Single service update staging with optional auto-restore
  const handleUpdateStagingSingle = async (serviceName: string) => {
    setUpdatingStaging(serviceName);
    setStatusMsg(`Checking out & pulling staging for ${serviceName}...`);
    try {
      const origBranch = await getCurrentBranch(serviceName);

      // 1. Stash changes if any
      await fetch(`/api/git/stash-push/${encodeURIComponent(serviceName)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: 'Auto stash before staging update' })
      });

      // 2. Checkout staging
      await fetch(`/api/git/checkout/${encodeURIComponent(serviceName)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ branch: 'staging' })
      });

      // 3. Pull origin/staging
      await fetch(`/api/git/pull/${encodeURIComponent(serviceName)}`, {
        method: 'POST'
      });

      // 4. Restore original branch if option enabled
      if (restoreOriginalBranch && origBranch && origBranch !== 'staging' && origBranch !== 'HEAD') {
        setStatusMsg(`Restoring ${serviceName} back to original branch [${origBranch}]...`);
        await fetch(`/api/git/checkout/${encodeURIComponent(serviceName)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ branch: origBranch })
        });
        await fetch(`/api/git/stash-pop/${encodeURIComponent(serviceName)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ index: 0 })
        });
        setStatusMsg(`Staging updated and restored to ${origBranch}.`);
      } else {
        setStatusMsg(`${serviceName} updated to staging.`);
      }

      await fetchComparison();
    } catch (e: any) {
      setStatusMsg(`Error updating ${serviceName}: ${e.message}`);
    } finally {
      setUpdatingStaging('');
    }
  };

  // All services update staging handler
  const handleUpdateStagingAll = async () => {
    if (!confirmUpdateAll) {
      setConfirmUpdateAll(true);
      return;
    }
    setConfirmUpdateAll(false);
    setUpdatingStaging('all');
    setStatusMsg("Updating all services to staging...");
    try {
      for (const item of results) {
        const origBranch = await getCurrentBranch(item.name);

        await fetch(`/api/git/stash-push/${encodeURIComponent(item.name)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ message: 'Auto stash before staging update' })
        });

        await fetch(`/api/git/checkout/${encodeURIComponent(item.name)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ branch: 'staging' })
        });

        await fetch(`/api/git/pull/${encodeURIComponent(item.name)}`, {
          method: 'POST'
        });

        if (restoreOriginalBranch && origBranch && origBranch !== 'staging' && origBranch !== 'HEAD') {
          await fetch(`/api/git/checkout/${encodeURIComponent(item.name)}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ branch: origBranch })
          });
          await fetch(`/api/git/stash-pop/${encodeURIComponent(item.name)}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ index: 0 })
          });
        }
      }
      setStatusMsg(restoreOriginalBranch ? "All services updated to staging and restored to original branches." : "All services updated to staging.");
      await fetchComparison();
    } catch (e: any) {
      setStatusMsg(`Error updating services: ${e.message}`);
    } finally {
      setUpdatingStaging('');
    }
  };

  // Filter results by search query
  const filteredResults = results.filter(item => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase().trim();
    return (
      item.name.toLowerCase().includes(q) ||
      (item.local_branch && item.local_branch.toLowerCase().includes(q))
    );
  });

  return (
    <div className="fixed inset-0 z-[100] bg-black/80  flex items-center justify-center p-4">
      <div className="bg-[var(--bg-card)] border border-[var(--border)] rounded-lg w-[94vw] max-w-6xl h-[88vh] max-h-[900px] flex flex-col  overflow-hidden text-[var(--text-main)] font-sans">
        
        {/* Header Bar */}
        <div className="px-6 py-4 border-b border-[var(--border)] bg-[var(--bg-body)]/95 flex justify-between items-center shrink-0">
          <div className="flex items-center gap-2 font-bold text-sm text-[var(--text-main)] tracking-wide">
            <GitCompare className="w-4 h-4 text-[var(--text-dim)]" />
            <span>Workspace Branch Comparison</span>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md hover:bg-[var(--bg-hover)] text-[var(--text-dim)] hover:text-[var(--text-main)] transition cursor-pointer"
            title="Close"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Subheader Toolbar with Search Bar & Update Staging Actions */}
        <div className="px-6 py-3 border-b border-[var(--border)] bg-[var(--bg-elevated)] flex justify-between items-center flex-wrap gap-3 shrink-0">
          {/* Search Service Input */}
          <div className="relative flex items-center min-w-[260px]">
            <Search className="w-3.5 h-3.5 text-[var(--text-dim)] absolute left-3 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search service or branch..."
              className="w-full text-xs pl-9 pr-7 py-1.5 bg-[var(--bg-card)] border border-[var(--border)] rounded-md text-[var(--text-main)] placeholder-[var(--text-muted)] focus:outline-none focus:border-[var(--border-strong)] transition"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 text-[var(--text-dim)] hover:text-[var(--text-main)] cursor-pointer"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Action Controls */}
          <div className="flex items-center gap-2.5 flex-wrap">
            {/* Auto Restore Checkbox Toggle */}
            <label className="flex items-center gap-1.5 text-[11px] text-[var(--text-dim)] cursor-pointer select-none bg-[var(--bg-card)] border border-[var(--border)] px-3 py-1.5 rounded-md hover:bg-[var(--bg-hover)] transition">
              <input
                type="checkbox"
                checked={restoreOriginalBranch}
                onChange={(e) => setRestoreOriginalBranch(e.target.checked)}
                className="w-3.5 h-3.5 accent-emerald-500 cursor-pointer"
              />
              <RotateCcw className="w-3 h-3 text-[var(--text-main)]" />
              <span>Restore original branch</span>
            </label>

            {confirmUpdateAll ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleUpdateStagingAll}
                  disabled={updatingStaging !== ''}
                  className="px-3 py-1.5 text-xs font-semibold rounded-md bg-amber-600 hover:bg-amber-500 text-white cursor-pointer transition"
                >
                  Confirm Update All
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmUpdateAll(false)}
                  className="px-2.5 py-1.5 text-xs rounded-md border border-[var(--border)] bg-[var(--bg-card)] text-[var(--text-dim)] hover:text-[var(--text-main)] cursor-pointer transition"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleUpdateStagingAll}
                disabled={updatingStaging !== ''}
                className="px-3 py-1.5 text-xs font-semibold rounded-md bg-amber-500/15 border border-amber-500/30 text-amber-300 hover:bg-amber-500/25 flex items-center gap-1.5 cursor-pointer transition"
                title="Checkout staging, pull origin/staging, and restore original branch"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-amber-400 ${updatingStaging === 'all' ? 'animate-spin' : ''}`} />
                {updatingStaging === 'all' ? 'Updating Staging...' : 'Update Staging'}
              </button>
            )}

            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-[var(--text-dim)]">Target:</span>
              <select
                value={targetBranch}
                onChange={(e) => setTargetBranch(e.target.value)}
                className="bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border)] rounded-md px-3 py-1.5 text-xs text-[var(--text-main)] font-mono focus:outline-none focus:border-[var(--border-strong)] cursor-pointer"
              >
                <option value="origin/staging" className="bg-[var(--bg-card)] text-[var(--text-main)]">origin/staging</option>
                <option value="staging" className="bg-[var(--bg-card)] text-[var(--text-main)]">staging</option>
                <option value="origin/master" className="bg-[var(--bg-card)] text-[var(--text-main)]">origin/master</option>
                <option value="origin/main" className="bg-[var(--bg-card)] text-[var(--text-main)]">origin/main</option>
                <option value="master" className="bg-[var(--bg-card)] text-[var(--text-main)]">master</option>
                <option value="main" className="bg-[var(--bg-card)] text-[var(--text-main)]">main</option>
              </select>
            </div>

            <button
              type="button"
              onClick={fetchComparison}
              disabled={loading}
              className="px-4 py-1.5 text-xs font-semibold rounded-md bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] hover:bg-[var(--btn-primary-hover)] flex items-center gap-1.5 cursor-pointer shadow-md transition-all active:scale-95"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
            </button>
          </div>
        </div>

        {/* Real-time Action Status Notification Bar */}
        {statusMsg && (
          <div className="px-6 py-2 bg-[var(--bg-elevated)] border-b border-[var(--border-strong)] text-xs font-mono text-[var(--text-main)] flex justify-between items-center shrink-0">
            <span>{statusMsg}</span>
            <button type="button" onClick={() => setStatusMsg('')} className="text-[var(--text-dim)] hover:text-[var(--text-main)] cursor-pointer" aria-label="Dismiss">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Services Comparison Accordion List */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4 bg-[var(--bg-body)]">
          {loading && results.length === 0 ? (
            <div className="py-12 flex justify-center items-center">
              <CyberLoader size="lg" title="COMPARING WORKSPACE BRANCHES..." subtitle="Scanning git diffs and un-deployed commit logs across microservices" />
            </div>
          ) : filteredResults.length === 0 ? (
            <div className="p-12 text-center text-xs font-mono text-[var(--text-dim)]">
              {searchQuery ? `No services matching "${searchQuery}"` : 'No services found in workspace.'}
            </div>
          ) : (
            filteredResults.map((item) => {
              const commits = item.commits || [];
              const files = item.files || [];
              const hasDiff = commits.length > 0 || files.length > 0;
              const hasError = !!item.error;
              const isExpanded = !!expandedMap[item.name];
              const isUpdating = updatingStaging === item.name;

              return (
                <div
                  key={item.name}
                  className={`rounded-lg border transition-all duration-200 overflow-hidden bg-[var(--bg-elevated)] ${
                    hasDiff
                      ? 'border-[var(--border-strong)] shadow-sm'
                      : 'border-[var(--border)]'
                  }`}
                >
                  {/* Card Header */}
                  <div
                    onClick={() => toggleExpand(item.name)}
                    className="p-4 px-5 flex justify-between items-center cursor-pointer hover:bg-[var(--bg-elevated)] transition-all select-none"
                  >
                    <div className="flex items-center gap-3 flex-wrap">
                      <span className="font-bold text-sm text-[var(--text-main)] flex items-center gap-2">
                        <Package className="w-3.5 h-3.5 text-[var(--text-dim)]" />
                        <span>{item.name}</span>
                      </span>
                      <span className="text-[11px] font-mono text-[var(--text-dim)] bg-[var(--bg-elevated)] border border-[var(--border)] px-2.5 py-0.5 rounded-full">
                        branch: <span className="text-[var(--text-main)] font-bold">{item.local_branch || 'unknown'}</span>
                      </span>

                      {/* Single Service Update Staging Action Button */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleUpdateStagingSingle(item.name);
                        }}
                        disabled={isUpdating}
                        className="px-2.5 py-1 text-[10.5px] font-semibold rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-strong)] text-[var(--text-main)] hover:bg-[var(--btn-primary-hover)]/20 flex items-center gap-1 cursor-pointer transition-all active:scale-95 ml-1"
                        title={`Checkout 'staging', pull origin/staging and restore original branch`}
                      >
                        <RefreshCw className={`w-3 h-3 ${isUpdating ? 'animate-spin' : ''}`} />
                        {isUpdating ? 'Updating...' : 'Update Staging'}
                      </button>

                      {hasError && (
                        <span className="text-[10.5px] font-semibold px-2.5 py-0.5 rounded-full bg-rose-500/15 text-rose-400 border border-rose-500/30 flex items-center gap-1">
                          <AlertTriangle className="w-3 h-3" /> Target branch {targetBranch} not found
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-3">
                      {!hasError && hasDiff ? (
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-[var(--bg-elevated)] text-[var(--text-main)] border border-[var(--border-strong)] font-mono">
                            {commits.length} ahead
                          </span>
                          <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-[var(--bg-elevated)] text-[var(--text-dim)] border border-[var(--border)] font-mono">
                            {files.length} files
                          </span>
                        </div>
                      ) : !hasError ? (
                        <span className="text-xs font-bold text-[var(--text-main)] flex items-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Up-to-date
                        </span>
                      ) : null}

                      <span className="text-[var(--text-dim)]">
                        {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                      </span>
                    </div>
                  </div>

                  {/* Expanded Content Body */}
                  {isExpanded && (
                    <div className="p-5 border-t border-[var(--border)] bg-[var(--bg-elevated)] grid grid-cols-1 md:grid-cols-2 gap-6">
                      {/* Left Column: Commits */}
                      <div className="space-y-3">
                        <div className="flex justify-between items-center pb-2 border-b border-[var(--border)] text-xs font-bold text-[var(--text-main)] uppercase tracking-wider">
                          <span className="flex items-center gap-1.5">
                            <GitCommit className="w-3.5 h-3.5" /> COMMITS TO BE DEPLOYED
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-[var(--bg-elevated)] border border-[var(--border)] text-[var(--text-main)] font-mono text-[10px]">
                            {commits.length}
                          </span>
                        </div>

                        <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                          {commits.length === 0 ? (
                            <div className="p-4 text-center text-xs text-[var(--text-dim)] font-mono">
                              No un-deployed commits found.
                            </div>
                          ) : (
                            commits.map((c, idx) => (
                              <div key={idx} className="p-3 rounded-md bg-[var(--bg-elevated)] border border-[var(--border)] text-xs space-y-1">
                                <div className="flex justify-between items-center font-mono text-[11px]">
                                  <span className="font-bold text-[var(--text-main)]">{c.hash}</span>
                                  <span className="text-[10px] text-[var(--text-dim)]">{c.date}</span>
                                </div>
                                <div className="font-semibold text-[var(--text-main)] truncate">{c.subject}</div>
                                <div className="text-[10px] text-[var(--text-dim)]">by {c.author}</div>
                              </div>
                            ))
                          )}
                        </div>
                      </div>

                      {/* Right Column: Changed Files */}
                      <div className="space-y-3">
                        <div className="flex justify-between items-center pb-2 border-b border-[var(--border)] text-xs font-bold text-[var(--text-dim)] uppercase tracking-wider">
                          <span className="flex items-center gap-1.5">
                            <FileText className="w-3.5 h-3.5" /> CHANGED FILES
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-[var(--bg-elevated)] border border-[var(--border)] text-[var(--text-main)] font-mono text-[10px]">
                            {files.length}
                          </span>
                        </div>

                        <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                          {files.length === 0 ? (
                            <div className="p-4 text-center text-xs text-[var(--text-dim)] font-mono">
                              No changed files.
                            </div>
                          ) : (
                            files.map((f, idx) => {
                              const isAdd = f.status === 'Added';
                              const isDel = f.status === 'Deleted';
                              return (
                                <div key={idx} className="p-2.5 px-3 rounded-md bg-[var(--bg-elevated)] border border-[var(--border)] text-xs flex justify-between items-center font-mono">
                                  <span className="truncate text-[var(--text-main)] flex-1 mr-2" title={f.path}>{f.path}</span>
                                  <span className={`text-[9px] font-bold px-2 py-0.5 rounded-md uppercase ${
                                    isAdd ? 'bg-[var(--bg-elevated)] text-[var(--text-main)] border border-[var(--border-strong)]' :
                                    isDel ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30' :
                                    'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                                  }`}>
                                    {f.status || 'MODIFIED'}
                                  </span>
                                </div>
                              );
                            })
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Modal Footer Bar */}
        <div className="px-6 py-4 border-t border-[var(--border)] flex justify-end gap-3 bg-[var(--bg-body)]/95 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 text-xs font-semibold rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--text-dim)] hover:text-[var(--text-main)] hover:bg-[var(--bg-hover)] transition-all cursor-pointer"
          >
            Close
          </button>

          {onOpenMultiDeploy && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenMultiDeploy();
              }}
              className="px-6 py-2 text-xs font-bold rounded-md bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] hover:bg-[var(--btn-primary-hover)] flex items-center gap-2 cursor-pointer  transition-all active:scale-95"
            >
              <Zap className="w-4 h-4 fill-white" /> Go to Multi Deploy
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
