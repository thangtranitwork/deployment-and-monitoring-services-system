import React, { useState } from 'react';
import { ShieldAlert } from 'lucide-react';

interface ProdPasswordModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (password: string) => void;
  targetAction: string;
}

export const ProdPasswordModal: React.FC<ProdPasswordModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  targetAction
}) => {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!password.trim()) {
      setError('Password cannot be empty');
      return;
    }
    onConfirm(password);
    setPassword('');
    setError('');
  };

  return (
    <div className="fixed inset-0 z-[110] bg-black/80 flex items-center justify-center p-4">
      <div className="bg-[var(--bg-card)] border border-[var(--border)] rounded-lg w-full max-w-md p-5 text-[var(--text-main)] space-y-4">
        <div className="flex items-center gap-2.5 text-rose-400 font-semibold text-sm border-b border-[var(--border)] pb-3">
          <ShieldAlert className="w-5 h-5" />
          <span>Production Security Password Verification</span>
        </div>

        <p className="text-xs text-[var(--text-dim)] leading-relaxed">
          You are triggering a sensitive operation on <strong className="text-rose-400">PRODUCTION — {targetAction}</strong>. Please verify your administrative password to proceed.
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="text-[10px] font-mono font-bold text-[var(--text-muted)] uppercase block mb-1.5">Production Password</label>
            <input
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="Enter master production password"
              autoFocus
              className="w-full text-xs py-2 px-3 bg-[var(--bg-elevated)] border border-[var(--border)] rounded-md text-[var(--text-main)] focus:outline-none focus:border-[var(--border-strong)] font-mono"
            />
            {error && <div className="text-[11px] text-rose-400 font-medium mt-1">{error}</div>}
          </div>

          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2 text-xs font-medium rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[var(--text-dim)] hover:text-[var(--text-main)] cursor-pointer transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-1 py-2 text-xs font-semibold rounded-md bg-rose-600 hover:bg-rose-500 text-white cursor-pointer transition"
            >
              Confirm & Execute
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
