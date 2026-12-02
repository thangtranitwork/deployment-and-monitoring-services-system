import React from 'react';
import {
  Wrench,
  Activity,
  Zap,
  GitCompare,
  GitBranch,
  Shield,
  Keyboard,
  Sun,
  Moon,
  Settings,
  RefreshCw,
  Terminal
} from 'lucide-react';

interface HeaderBarProps {
  isLightMode: boolean;
  vpnState?: string;
  onToggleTheme: () => void;
  onOpenSettings: () => void;
  onOpenMultiDeploy: () => void;
  onOpenCompare: () => void;
  onToggleGit: () => void;
  onToggleVPN: () => void;
  onOpenTools: () => void;
  onOpenHealth: () => void;
  onOpenShortcuts: () => void;
  onRefresh: () => void;
}

export const HeaderBar: React.FC<HeaderBarProps> = ({
  isLightMode,
  vpnState = 'disconnected',
  onToggleTheme,
  onOpenSettings,
  onOpenMultiDeploy,
  onOpenCompare,
  onToggleGit,
  onToggleVPN,
  onOpenTools,
  onOpenHealth,
  onOpenShortcuts,
  onRefresh
}) => {
  const isConnected = vpnState === 'connected';
  const isConnecting = vpnState === 'connecting';
  const isError = vpnState === 'error';

  const btnClass =
    'p-1.5 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] hover:border-[var(--border-strong)] text-[var(--text-dim)] hover:text-[var(--text-main)] transition flex items-center justify-center cursor-pointer';
  const iconBtnClass = btnClass;

  return (
    <header className="relative z-50 h-12 px-4 flex justify-between items-center border-b border-[var(--border)] bg-[var(--header-bg)] shrink-0 pointer-events-auto">
      <div className="flex items-center gap-2.5">
        <div className="w-6 h-6 rounded bg-[var(--bg-elevated)] border border-[var(--border-strong)] flex items-center justify-center text-[var(--text-main)]">
          <Terminal className="w-3.5 h-3.5" />
        </div>
        <span className="text-sm font-semibold tracking-tight text-[var(--text-main)]">
          Internal Deploy System
        </span>
        <span className="text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded bg-[var(--bg-elevated)] text-[var(--text-dim)] border border-[var(--border)]">
          v2.5.0
        </span>
      </div>

      <div className="flex items-center gap-1.5">
        <button type="button" onClick={onOpenTools} title="Developer Tools Suite" aria-label="Tools" className={btnClass}>
          <Wrench className="w-3.5 h-3.5" />
        </button>

        <button type="button" onClick={onOpenHealth} title="Server Health Monitor" aria-label="Health" className={btnClass}>
          <Activity className="w-3.5 h-3.5" />
        </button>

        <button type="button" onClick={onOpenMultiDeploy} title="Multi-Service Deploy (Alt+Shift+M)" aria-label="Multi Deploy" className={btnClass}>
          <Zap className="w-3.5 h-3.5" />
        </button>

        <button type="button" onClick={onOpenCompare} title="Compare Branch Differences" aria-label="Compare" className={btnClass}>
          <GitCompare className="w-3.5 h-3.5" />
        </button>

        <button type="button" onClick={onToggleGit} title="Git Management (Alt+Shift+G)" aria-label="Git" className={btnClass}>
          <GitBranch className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={onToggleVPN}
          title={`VPN Control (${vpnState}) — Alt+Shift+U: bật/tắt nhanh`}
          aria-label={`VPN ${vpnState}`}
          className={`px-2 py-1.5 rounded-md border transition flex items-center gap-1.5 cursor-pointer ${
            isConnected
              ? 'border-[var(--border-strong)] bg-[var(--bg-active)] text-[var(--text-main)]'
              : isConnecting
              ? 'border-amber-500/60 bg-[var(--bg-elevated)] text-amber-500 animate-pulse'
              : isError
              ? 'border-rose-500/60 bg-[var(--bg-elevated)] text-rose-500'
              : 'border-[var(--border)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] hover:border-[var(--border-strong)] text-[var(--text-dim)] hover:text-[var(--text-main)]'
          }`}
        >
          <span
            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
              isConnected
                ? 'bg-emerald-500'
                : isConnecting
                ? 'bg-amber-500 animate-ping'
                : isError
                ? 'bg-rose-500'
                : 'bg-[var(--text-muted)]'
            }`}
          />
          <Shield className="w-3.5 h-3.5" />
        </button>

        <div className="w-px h-4 bg-[var(--border)] mx-1" />

        <button type="button" onClick={onOpenShortcuts} title="Shortcut: Alt+Shift+H" className={iconBtnClass}>
          <Keyboard className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          title={isLightMode ? 'Switch to Dark Monochrome (Alt+Shift+T)' : 'Switch to Light Monochrome (Alt+Shift+T)'}
          className={iconBtnClass}
        >
          {isLightMode ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
        </button>

        <button type="button" onClick={onOpenSettings} title="Shortcut: Alt+Shift+I" className={iconBtnClass}>
          <Settings className="w-3.5 h-3.5" />
        </button>

        <button type="button" onClick={onRefresh} title="Shortcut: Alt+Shift+R" className={iconBtnClass}>
          <RefreshCw className="w-3.5 h-3.5" />
        </button>
      </div>
    </header>
  );
};
