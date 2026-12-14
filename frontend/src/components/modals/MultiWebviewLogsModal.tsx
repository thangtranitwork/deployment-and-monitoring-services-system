import React, { useState, useEffect } from 'react';
import {
  X,
  RefreshCw,
  Grid,
  LayoutList,
  Search,
  Activity,
  CheckSquare,
  Square
} from 'lucide-react';
import { Service } from '../../types';
import { ServiceInspectorPanel, matchesBooleanQuery } from '../ServiceInspectorPanel';

interface MultiWebviewLogsModalProps {
  isOpen: boolean;
  onClose: () => void;
  services: Service[];
  currentEnv: string;
  devAgentUrl?: string;
  stgAgentUrl?: string;
  prodAgentUrl?: string;
  initialFocusService?: string | null;
  targetServiceNames?: string[] | null;
}

export const MultiWebviewLogsModal: React.FC<MultiWebviewLogsModalProps> = ({
  isOpen,
  onClose,
  services,
  currentEnv,
  devAgentUrl,
  stgAgentUrl,
  prodAgentUrl,
  initialFocusService,
  targetServiceNames
}) => {
  const servicesWithLogs = services.filter((svc) => {
    const metric = svc.metrics?.[currentEnv];
    return !!(metric && metric.stats_port && metric.stats_port !== 'N/A');
  });

  const [selectedServices, setSelectedServices] = useState<Set<string>>(new Set());
  const [viewMode, setViewMode] = useState<'grid' | 'tab'>('grid');
  const [activeTabService, setActiveTabService] = useState<string>('');
  const [cols, setCols] = useState<1 | 2 | 3>(2);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [refreshSignal, setRefreshSignal] = useState<number>(Date.now());
  const [maximizedService, setMaximizedService] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      if (initialFocusService) {
        setSelectedServices(new Set([initialFocusService]));
        setActiveTabService(initialFocusService);
        setViewMode('tab');
        setMaximizedService(null);
      } else if (targetServiceNames && targetServiceNames.length > 0) {
        const validSet = new Set(
          targetServiceNames.filter((n) => servicesWithLogs.some((s) => s.name === n))
        );
        setSelectedServices(validSet.size > 0 ? validSet : new Set(servicesWithLogs.map((s) => s.name)));
        setViewMode(validSet.size === 1 ? 'tab' : 'grid');
        setActiveTabService(Array.from(validSet)[0] || servicesWithLogs[0]?.name || '');
        setMaximizedService(null);
      } else {
        setSelectedServices(new Set(servicesWithLogs.map((s) => s.name)));
        setViewMode(servicesWithLogs.length === 1 ? 'tab' : 'grid');
        setActiveTabService(servicesWithLogs[0]?.name || '');
        setMaximizedService(null);
      }
    }
  }, [isOpen, initialFocusService, targetServiceNames, currentEnv]);

  if (!isOpen) return null;

  const toggleService = (name: string) => {
    const next = new Set(selectedServices);
    if (next.has(name)) {
      next.delete(name);
    } else {
      next.add(name);
      if (!activeTabService) setActiveTabService(name);
    }
    setSelectedServices(next);
  };

  const handleSelectAll = () => {
    setSelectedServices(new Set(servicesWithLogs.map((s) => s.name)));
  };

  const handleDeselectAll = () => {
    setSelectedServices(new Set());
  };

  const isSingleMode = Boolean(initialFocusService);
  const singleServicePort = isSingleMode
    ? services.find((s) => s.name === initialFocusService)?.metrics?.[currentEnv]?.stats_port
    : undefined;

  const visibleServiceChips = servicesWithLogs.filter((svc) =>
    matchesBooleanQuery(svc.name, searchQuery)
  );

  const filteredServicesWithLogs = servicesWithLogs.filter(
    (svc) =>
      selectedServices.has(svc.name) &&
      matchesBooleanQuery(svc.name, searchQuery)
  );

  return (
    <div className="fixed inset-0 z-[100] bg-[var(--modal-overlay)] backdrop-blur-xs flex items-center justify-center p-3 md:p-5">
      <div className="relative w-[96vw] max-w-[1560px] h-[92vh] bg-[var(--bg-card)] border border-[var(--border)] rounded-xl shadow-2xl flex flex-col overflow-hidden text-[var(--text-main)] font-sans">
        {/* Header Bar */}
        <div className="px-5 py-3.5 border-b border-[var(--border)] flex flex-wrap justify-between items-center bg-[var(--bg-card)] gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border)] flex items-center justify-center text-[var(--text-main)]">
              <Activity className="w-4 h-4 text-emerald-400" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold text-[var(--text-main)]">
                  {isSingleMode ? initialFocusService : 'Service Logs & Stats'}
                </h2>
                <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-[var(--bg-elevated)] text-[var(--text-dim)] border border-[var(--border)]">
                  {currentEnv}
                </span>
                {isSingleMode && singleServicePort && singleServicePort !== 'N/A' && (
                  <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-[var(--bg-elevated)] text-[var(--text-dim)] border border-[var(--border)]">
                    :{singleServicePort}
                  </span>
                )}
              </div>
              {!isSingleMode && (
                <p className="text-[11px] text-[var(--text-dim)]">
                  {servicesWithLogs.length} active services
                </p>
              )}
            </div>
          </div>

          {/* Action Toolbar */}
          <div className="flex items-center gap-2 flex-wrap">
            {!isSingleMode && (
              <div className="flex items-center bg-[var(--bg-elevated)] border border-[var(--border)] rounded-md p-0.5">
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  className={`px-3 py-1 text-xs font-medium rounded transition flex items-center gap-1.5 cursor-pointer ${
                    viewMode === 'grid'
                      ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] font-semibold'
                      : 'text-[var(--text-dim)] hover:text-[var(--text-main)]'
                  }`}
                >
                  <Grid className="w-3.5 h-3.5" />
                  <span>Grid</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('tab')}
                  className={`px-3 py-1 text-xs font-medium rounded transition flex items-center gap-1.5 cursor-pointer ${
                    viewMode === 'tab'
                      ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] font-semibold'
                      : 'text-[var(--text-dim)] hover:text-[var(--text-main)]'
                  }`}
                >
                  <LayoutList className="w-3.5 h-3.5" />
                  <span>Tabbed</span>
                </button>
              </div>
            )}

            {!isSingleMode && viewMode === 'grid' && (
              <div className="hidden sm:flex items-center bg-[var(--bg-elevated)] border border-[var(--border)] rounded-md p-0.5 text-xs text-[var(--text-dim)]">
                {([1, 2, 3] as const).map(n => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setCols(n)}
                    className={`px-2 py-1 rounded cursor-pointer ${
                      cols === n
                        ? 'text-[var(--text-main)] font-semibold bg-[var(--bg-card)]'
                        : 'hover:text-[var(--text-main)]'
                    }`}
                  >
                    {n} {n === 1 ? 'col' : 'cols'}
                  </button>
                ))}
              </div>
            )}

            {!isSingleMode && (
              <button
                type="button"
                onClick={() => setRefreshSignal(Date.now())}
                title="Refresh all panels"
                className="h-8 px-3 text-xs font-medium rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[var(--text-main)] transition flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5 text-[var(--text-dim)]" />
                <span>Refresh</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="p-1.5 rounded-md hover:bg-[var(--bg-hover)] text-[var(--text-dim)] hover:text-[var(--text-main)] transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Service Selection Bar */}
        {!isSingleMode && servicesWithLogs.length > 0 && (
          <div className="px-5 py-2 bg-[var(--bg-elevated)] border-b border-[var(--border)] flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-1.5 overflow-x-auto flex-1 min-w-0 py-0.5">
              <span className="text-[11px] font-semibold text-[var(--text-dim)] mr-1 shrink-0">Services:</span>
              {visibleServiceChips.map((svc) => {
                const isSelected = selectedServices.has(svc.name);
                return (
                  <button
                    key={svc.name}
                    type="button"
                    onClick={() => toggleService(svc.name)}
                    className={`px-2.5 py-1 rounded text-[11px] font-mono border transition flex items-center gap-1.5 cursor-pointer shrink-0 ${
                      isSelected
                        ? 'bg-[var(--btn-primary-bg)] border-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] font-semibold'
                        : 'bg-[var(--bg-card)] border-[var(--border)] text-[var(--text-dim)] hover:text-[var(--text-main)]'
                    }`}
                  >
                    {isSelected ? <CheckSquare className="w-3 h-3" /> : <Square className="w-3 h-3" />}
                    <span>{svc.name}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter services..."
                  className="h-7 pl-8 pr-2.5 text-xs bg-[var(--bg-card)] border border-[var(--border)] rounded-md text-[var(--text-main)] placeholder-[var(--text-muted)] focus:outline-none focus:border-[var(--border-strong)] w-36 sm:w-44"
                />
              </div>
              <button
                type="button"
                onClick={handleSelectAll}
                className="text-[11px] text-[var(--text-main)] hover:underline cursor-pointer font-medium"
              >
                All
              </button>
              <button
                type="button"
                onClick={handleDeselectAll}
                className="text-[11px] text-[var(--text-dim)] hover:text-[var(--text-main)] cursor-pointer font-medium"
              >
                None
              </button>
            </div>
          </div>
        )}

        {/* Content Area */}
        <div className="flex-1 overflow-y-auto p-4 bg-[var(--bg-body)] min-h-0">
          {isSingleMode && initialFocusService ? (
            <div className="h-full min-h-0">
              <ServiceInspectorPanel
                serviceName={initialFocusService}
                currentEnv={currentEnv}
                statsPort={singleServicePort}
                devAgentUrl={devAgentUrl}
                stgAgentUrl={stgAgentUrl}
                prodAgentUrl={prodAgentUrl}
                refreshSignal={refreshSignal}
                hideHeader
              />
            </div>
          ) : servicesWithLogs.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-[var(--text-dim)] p-8 text-center">
              <Activity className="w-10 h-10 text-[var(--text-muted)] mb-3" />
              <div className="text-sm font-semibold text-[var(--text-main)] mb-1">
                No Active Services
              </div>
              <p className="text-xs text-[var(--text-dim)]">
                No services have an active stats port in {currentEnv}.
              </p>
            </div>
          ) : filteredServicesWithLogs.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-[var(--text-dim)]">
              <p className="text-xs mb-3">No services selected.</p>
              <button
                type="button"
                onClick={handleSelectAll}
                className="px-4 py-1.5 text-xs font-semibold rounded-md bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] cursor-pointer"
              >
                Select All
              </button>
            </div>
          ) : viewMode === 'grid' ? (
            <div
              className={`grid gap-4 w-full pb-4 ${
                maximizedService
                  ? 'grid-cols-1 h-full'
                  : cols === 1
                  ? 'grid-cols-1'
                  : cols === 3
                  ? 'grid-cols-1 lg:grid-cols-2 xl:grid-cols-3'
                  : 'grid-cols-1 lg:grid-cols-2'
              }`}
            >
              {filteredServicesWithLogs
                .filter((svc) => (maximizedService ? svc.name === maximizedService : true))
                .map((svc) => {
                  const metric = svc.metrics?.[currentEnv];
                  const isMax = maximizedService === svc.name;

                  return (
                    <div key={svc.name} className={isMax ? 'h-full' : 'h-[560px]'}>
                      <ServiceInspectorPanel
                        serviceName={svc.name}
                        currentEnv={currentEnv}
                        statsPort={metric?.stats_port}
                        devAgentUrl={devAgentUrl}
                        stgAgentUrl={stgAgentUrl}
                        prodAgentUrl={prodAgentUrl}
                        refreshSignal={refreshSignal}
                        isExpanded={isMax}
                        onToggleExpand={() => setMaximizedService(isMax ? null : svc.name)}
                        compact={!isMax}
                      />
                    </div>
                  );
                })}
            </div>
          ) : (
            <div className="flex flex-col h-full">
              {filteredServicesWithLogs.length > 1 && (
                <div className="flex items-center gap-1 overflow-x-auto pb-2 shrink-0">
                  {filteredServicesWithLogs.map((svc) => {
                    const isActive =
                      activeTabService === svc.name ||
                      (!activeTabService && svc.name === filteredServicesWithLogs[0].name);
                    return (
                      <button
                        key={svc.name}
                        type="button"
                        onClick={() => setActiveTabService(svc.name)}
                        className={`px-3 py-1.5 text-xs font-mono font-medium rounded-md border flex items-center gap-1.5 transition cursor-pointer shrink-0 ${
                          isActive
                            ? 'bg-[var(--btn-primary-bg)] border-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] font-semibold'
                            : 'bg-[var(--bg-card)] border-[var(--border)] text-[var(--text-dim)] hover:text-[var(--text-main)]'
                        }`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${isActive ? 'bg-emerald-500' : 'bg-[var(--text-muted)]'}`} />
                        <span>{svc.name}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="flex-1 min-h-0">
                {(() => {
                  const targetSvc =
                    filteredServicesWithLogs.find((s) => s.name === activeTabService) ||
                    filteredServicesWithLogs[0];
                  if (!targetSvc) return null;

                  return (
                    <ServiceInspectorPanel
                      serviceName={targetSvc.name}
                      currentEnv={currentEnv}
                      statsPort={targetSvc.metrics?.[currentEnv]?.stats_port}
                      devAgentUrl={devAgentUrl}
                      stgAgentUrl={stgAgentUrl}
                      prodAgentUrl={prodAgentUrl}
                      refreshSignal={refreshSignal}
                    />
                  );
                })()}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
