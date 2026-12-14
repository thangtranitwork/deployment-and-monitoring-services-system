import React, { useState, useEffect, useRef } from 'react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import '@xterm/xterm/css/xterm.css';
import { ServiceInspectorPanel } from './ServiceInspectorPanel';

interface TerminalViewProps {
  selectedServiceName?: string;
  pwdPath: string;
  deployLogs: string;
  currentEnv?: string;
  statsPort?: string;
  devAgentUrl?: string;
  stgAgentUrl?: string;
  prodAgentUrl?: string;
  activeTab?: 'pty' | 'deploy' | 'service';
  onTabChange?: (tab: 'pty' | 'deploy' | 'service') => void;
}

export const TerminalView: React.FC<TerminalViewProps> = ({
  selectedServiceName,
  pwdPath: initialPwd,
  deployLogs,
  currentEnv = 'Development',
  statsPort,
  devAgentUrl,
  stgAgentUrl,
  prodAgentUrl,
  activeTab: controlledTab,
  onTabChange
}) => {
  const [internalTab, setInternalTab] = useState<'pty' | 'deploy' | 'service'>('pty');
  const activeTab = controlledTab !== undefined ? controlledTab : internalTab;

  const setActiveTab = (tab: 'pty' | 'deploy' | 'service') => {
    setInternalTab(tab);
    if (onTabChange) onTabChange(tab);
  };
  const terminalRef = useRef<HTMLDivElement | null>(null);
  const [pwdPath, setPwdPath] = useState<string>(initialPwd || '~');
  const [termStatus, setTermStatus] = useState<string>('idle');
  const wsRef = useRef<WebSocket | null>(null);

  const [snippets, setSnippets] = useState<string[]>([
    'git status',
    'docker ps',
    'systemctl status ids',
    'go version'
  ]);

  useEffect(() => {
    if (activeTab !== 'pty' || !terminalRef.current) return;

    const term = new Terminal({
      cursorBlink: true,
      fontFamily: 'JetBrains Mono, monospace',
      fontSize: 13,
      theme: {
        background: '#09090b',
        foreground: '#e4e4e7',
        cursor: '#ffffff'
      }
    });

    const fitAddon = new FitAddon();
    term.loadAddon(fitAddon);

    term.open(terminalRef.current);
    
    const safeFit = () => {
      try {
        if (terminalRef.current && terminalRef.current.clientWidth > 0 && terminalRef.current.clientHeight > 0) {
          fitAddon.fit();
        }
      } catch (e) {
        // ignore
      }
    };

    setTimeout(safeFit, 100);

    const targetService = selectedServiceName || 'default';
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/api/terminal/ws/${encodeURIComponent(targetService)}`;

    setTermStatus('connecting');

    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      setTermStatus('connected');
      try {
        safeFit();
        ws.send(JSON.stringify({ type: 'resize', cols: term.cols, rows: term.rows }));
      } catch (e) {
        // ignore
      }
    };

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.type === 'cwd' && data.path) {
          setPwdPath(data.path);
        } else if (data.data) {
          term.write(data.data);
        }
      } catch (e) {
        term.write(event.data);
      }
    };

    ws.onerror = () => {
      setTermStatus('error');
      term.writeln('\r\n\x1b[1;31mWebSocket connection error. Interactive fallback active.\x1b[0m\r\n');
    };

    ws.onclose = () => {
      setTermStatus('disconnected');
    };

    const dataDisposable = term.onData((data) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'input', data }));
      }
    });

    const handleResize = () => {
      try {
        safeFit();
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'resize', cols: term.cols, rows: term.rows }));
        }
      } catch (e) {
        // ignore
      }
    };
    window.addEventListener('resize', handleResize);

    return () => {
      dataDisposable.dispose();
      window.removeEventListener('resize', handleResize);
      if (wsRef.current) {
        wsRef.current.close();
      }
      term.dispose();
    };
  }, [activeTab, selectedServiceName]);

  const handleAddSnippet = () => {
    const cmd = prompt('Enter command snippet:');
    if (cmd && cmd.trim()) {
      setSnippets(prev => [...prev, cmd.trim()]);
    }
  };

  const handleRunSnippet = (cmd: string) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'input', data: cmd + '\r' }));
    }
  };

  const deployLogsRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (activeTab === 'deploy' && deployLogsRef.current) {
      deployLogsRef.current.scrollTop = deployLogsRef.current.scrollHeight;
    }
  }, [deployLogs, activeTab]);

  return (
    <div className="terminal-view-container flex-1 flex flex-col min-h-[140px] border border-[var(--border)] rounded-lg overflow-hidden bg-[#09090b]">
      {/* Header Tab Group */}
      <div className="px-3 py-2 border-b border-[var(--border)] bg-[var(--bg-card)] flex justify-between items-center shrink-0">
        <div className="flex items-center gap-3">
          <div className="flex gap-1 bg-[var(--bg-elevated)] p-0.5 rounded-md border border-[var(--border)]">
            <button
              type="button"
              onClick={() => setActiveTab('pty')}
              className={`px-2.5 py-1 text-[11px] font-medium rounded transition cursor-pointer ${
                activeTab === 'pty'
                  ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] font-semibold'
                  : 'bg-transparent text-[var(--text-dim)] hover:text-[var(--text-main)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              Interactive Terminal
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('deploy')}
              className={`px-2.5 py-1 text-[11px] font-medium rounded transition cursor-pointer ${
                activeTab === 'deploy'
                  ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] font-semibold'
                  : 'bg-transparent text-[var(--text-dim)] hover:text-[var(--text-main)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              Deploy Logs
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('service')}
              disabled={!selectedServiceName}
              className={`px-2.5 py-1 text-[11px] font-medium rounded transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5 ${
                activeTab === 'service'
                  ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] font-semibold'
                  : 'bg-transparent text-[var(--text-dim)] hover:text-[var(--text-main)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              <span>Service Logs</span>
              {statsPort && statsPort !== 'N/A' && (
                <span className="font-mono text-[10px] opacity-75">:{statsPort}</span>
              )}
            </button>
          </div>

          <div className="font-mono text-xs text-[var(--text-dim)] truncate max-w-[280px]">
            <span>{pwdPath || '~'}</span> <span className="text-[var(--text-main)] font-bold">$</span>
          </div>
        </div>

        <span className="font-mono text-[10px] text-[var(--text-muted)] uppercase tracking-wider font-semibold">
          {termStatus}
        </span>
      </div>

      {/* Terminal View 1: xterm PTY */}
      <div
        ref={terminalRef}
        className={`flex-1 p-2 overflow-hidden bg-[#09090b] ${activeTab === 'pty' ? 'block' : 'hidden'}`}
      />

      {/* Terminal View 2: Deploy Logs Console */}
      <div
        ref={deployLogsRef}
        className={`flex-1 p-3 font-mono text-xs text-zinc-300 bg-[#09090b] overflow-y-auto whitespace-pre-wrap leading-relaxed custom-scrollbar ${
          activeTab === 'deploy' ? 'block' : 'hidden'
        }`}
      >
        {deployLogs || 'No deployment logs available.'}
      </div>

      {/* Terminal View 3: Native Service Logs & Stats */}
      {activeTab === 'service' && (
        <div className="flex-1 min-h-0 flex flex-col bg-[var(--bg-card)]">
          {selectedServiceName ? (
            <ServiceInspectorPanel
              serviceName={selectedServiceName}
              currentEnv={currentEnv}
              statsPort={statsPort}
              devAgentUrl={devAgentUrl}
              stgAgentUrl={stgAgentUrl}
              prodAgentUrl={prodAgentUrl}
              hideHeader
            />
          ) : (
            <div className="flex-1 flex items-center justify-center text-xs text-[var(--text-muted)]">
              Select a service to view logs.
            </div>
          )}
        </div>
      )}

      {/* Snippet Quick Bar */}
      {activeTab !== 'service' && (
      <div className="px-3 py-1.5 bg-[var(--bg-card)] border-t border-[var(--border)] flex items-center gap-2 overflow-x-auto shrink-0 scrollbar-none">
        <span className="text-[10px] font-mono font-bold text-[var(--text-muted)] uppercase tracking-wider shrink-0">
          Snippets:
        </span>
        <div className="flex gap-1.5 items-center flex-1 overflow-x-auto">
          {snippets.map((snip, i) => (
            <button
              key={i}
              type="button"
              onClick={() => handleRunSnippet(snip)}
              className="text-[10px] font-mono px-2 py-0.5 rounded bg-[var(--bg-elevated)] border border-[var(--border)] text-[var(--text-dim)] hover:text-[var(--text-main)] hover:bg-[var(--bg-hover)] hover:border-[var(--border-strong)] transition shrink-0 cursor-pointer"
            >
              {snip}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={handleAddSnippet}
          className="text-[10px] font-mono px-2 py-0.5 rounded bg-[var(--bg-elevated)] border border-dashed border-[var(--border-strong)] text-[var(--text-dim)] hover:text-[var(--text-main)] hover:bg-[var(--bg-hover)] transition shrink-0 cursor-pointer"
        >
          + Add Snippet
        </button>
      </div>
      )}
    </div>
  );
};
