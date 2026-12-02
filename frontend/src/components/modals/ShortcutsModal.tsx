import React from 'react';
import { X, Keyboard } from 'lucide-react';

interface ShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ShortcutsModal: React.FC<ShortcutsModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  const shortcuts = [
    { action: 'Search Service', key: '/' },
    { action: 'Navigate Services', key: 'Alt + ↑ / ↓' },
    { action: 'Run Single Deploy', key: 'Ctrl + Enter' },
    { action: 'Multi Deploy Modal', key: 'Alt + Shift + M' },
    { action: 'Fast Multi Deploy (Last Selection)', key: 'Ctrl + Alt + Shift + M' },
    { action: 'Cycle Deploy Messages', key: 'Alt + Shift + ← / →' },
    { action: 'Toggle Git Modal', key: 'Alt + Shift + G' },
    { action: 'Toggle Theme (Dark/Light)', key: 'Alt + Shift + T' },
    { action: 'Toggle VPN Connection', key: 'Alt + Shift + U' },
    { action: 'Global Settings', key: 'Alt + Shift + I' },
    { action: 'Refresh Data', key: 'Alt + Shift + R' },
    { action: 'Keyboard Shortcuts Help', key: 'Alt + Shift + H' },
    { action: 'Close any Modal', key: 'Esc' }
  ];

  return (
    <div className="fixed inset-0 z-[100] bg-black/80 flex items-center justify-center p-4">
      <div className="bg-[var(--bg-card)] border border-[var(--border)] rounded-lg w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden text-[var(--text-main)]">
        <div className="px-5 py-3.5 border-b border-[var(--border)] flex justify-between items-center bg-[var(--bg-card)]">
          <h2 className="text-sm font-semibold text-[var(--text-main)] flex items-center gap-2">
            <Keyboard className="w-4 h-4 text-[var(--text-dim)]" /> Keyboard Shortcuts
          </h2>
          <button onClick={onClose} className="p-1 text-[var(--text-muted)] hover:text-white hover:bg-[var(--bg-elevated)] rounded transition cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 bg-[var(--bg-body)] custom-scrollbar">
          <div className="border border-[var(--border)] rounded-lg overflow-hidden bg-[var(--bg-card)]">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--text-dim)] font-mono text-[11px] uppercase">
                  <th className="p-3">Action Description</th>
                  <th className="p-3 text-right">Shortcut Key</th>
                </tr>
              </thead>
              <tbody>
                {shortcuts.map((s, idx) => (
                  <tr key={idx} className="border-b border-[var(--border)] last:border-b-0 hover:bg-[var(--bg-elevated)]">
                    <td className="p-3 font-medium text-[var(--text-main)]">{s.action}</td>
                    <td className="p-3 text-right">
                      <kbd className="px-2 py-0.5 bg-[var(--bg-elevated)] border border-[var(--border)] rounded font-mono text-[11px] text-[var(--text-main)]">
                        {s.key}
                      </kbd>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="px-5 py-3 border-t border-[var(--border)] flex justify-end bg-[var(--bg-card)]">
          <button onClick={onClose} className="px-3.5 py-1.5 text-xs font-medium rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[var(--text-dim)] hover:text-white cursor-pointer transition">
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
