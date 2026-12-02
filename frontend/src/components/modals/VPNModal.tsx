import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Eye,
  EyeOff,
  Power,
  RefreshCw,
  Trash2,
  Save,
  Terminal,
  Zap,
  ShieldAlert,
  CheckCircle2,
  AlertTriangle,
  Circle
} from 'lucide-react';

interface VPNAccount {
  id: string;
  label: string;
  username: string;
  password?: string;
}

interface OVPNConfig {
  name: string;
  path: string;
  saved_username?: string;
  saved_password?: string;
}

interface VPNProcessInfo {
  pid: string;
  user: string;
  cpu: string;
  mem: string;
  stat: string;
  start: string;
  command: string;
}

interface VPNDiagnostics {
  process_count: number;
  has_conflict: boolean;
  conflict_message?: string;
  processes: VPNProcessInfo[];
  interfaces: string[];
  routes: string[];
  raw_report: string;
  checked_at: string;
}

interface VPNModalProps {
  isOpen: boolean;
  onClose: () => void;
  onStateChange?: (status: string) => void;
}

interface FeedbackNotice {
  type: 'success' | 'error';
  text: string;
}

export const VPNModal: React.FC<VPNModalProps> = ({ isOpen, onClose, onStateChange }) => {
  const [vpnState, setVpnStateInternal] = useState<'disconnected' | 'connecting' | 'connected'>('disconnected');

  const setVpnState = (val: 'disconnected' | 'connecting' | 'connected') => {
    setVpnStateInternal(val);
    if (onStateChange) {
      onStateChange(val);
    }
  };

  const [configs, setConfigs] = useState<OVPNConfig[]>([]);
  const [selectedProfile, setSelectedProfile] = useState<string>(() => localStorage.getItem('vpn_selected_profile') || '');
  const [accounts, setAccounts] = useState<VPNAccount[]>([]);
  const [selectedAccountId, setSelectedAccountId] = useState<string>(() => localStorage.getItem('vpn_selected_account_id') || '');
  const [username, setUsername] = useState<string>(() => localStorage.getItem('vpn_username') || '');
  const [password, setPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [saveCreds, setSaveCreds] = useState<boolean>(true);
  const [logs, setLogs] = useState<string>('Đang chờ nhật ký kết nối...');
  const [customDir, setCustomDir] = useState<string>(() => localStorage.getItem('vpn_custom_dir') || '');
  const [assignedIp, setAssignedIp] = useState<string>('');
  const [assignedInterface, setAssignedInterface] = useState<string>('');

  // Diagnostics & Process State
  const [diagnostics, setDiagnostics] = useState<VPNDiagnostics | null>(null);
  const [isKilling, setIsKilling] = useState(false);
  const [isActionPending, setIsActionPending] = useState(false);

  // Inline UI states (replacing native alert/confirm/prompt)
  const [feedback, setFeedback] = useState<FeedbackNotice | null>(null);
  const [isSavingPromptOpen, setIsSavingPromptOpen] = useState(false);
  const [accountLabelInput, setAccountLabelInput] = useState('');
  const [confirmAction, setConfirmAction] = useState<'killall' | 'deleteAccount' | null>(null);

  const logContainerRef = useRef<HTMLPreElement>(null);

  useEffect(() => {
    if (logContainerRef.current) {
      logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
    }
  }, [logs]);

  useEffect(() => {
    if (!feedback) return;
    const timer = setTimeout(() => setFeedback(null), 4000);
    return () => clearTimeout(timer);
  }, [feedback]);

  const fetchDiagnostics = async () => {
    try {
      const res = await fetch('/api/vpn/diagnostics');
      if (res.ok) {
        const data: VPNDiagnostics = await res.json();
        setDiagnostics(data);
      }
    } catch {
      // ignore
    }
  };

  const handleKillAll = async () => {
    if (confirmAction !== 'killall') {
      setConfirmAction('killall');
      return;
    }
    setConfirmAction(null);

    try {
      setIsKilling(true);
      setLogs(prev => prev + `\n[${new Date().toLocaleTimeString()}] Đang dừng toàn bộ tiến trình OpenVPN...\n`);
      const res = await fetch('/api/vpn/killall', { method: 'POST' });
      if (res.ok) {
        const data = await res.json();
        setVpnState('disconnected');
        setAssignedIp('');
        setAssignedInterface('');
        if (data.diagnostics) {
          setDiagnostics(data.diagnostics);
        }
        setLogs(prev => prev + `[${new Date().toLocaleTimeString()}] Đã dọn sạch toàn bộ tiến trình OpenVPN. Hệ thống sẵn sàng kết nối.\n`);
        setFeedback({ type: 'success', text: 'Đã dừng toàn bộ tiến trình OpenVPN.' });
      }
    } catch (e: any) {
      setLogs(prev => prev + `[Lỗi] Không thể dọn dẹp tiến trình: ${e.message}\n`);
      setFeedback({ type: 'error', text: `Không thể dọn dẹp tiến trình: ${e.message}` });
    } finally {
      setIsKilling(false);
    }
  };

  const loadVPNData = async () => {
    try {
      const savedProfile = localStorage.getItem('vpn_selected_profile');
      const savedAccId = localStorage.getItem('vpn_selected_account_id');

      let loadedConfigs: OVPNConfig[] = [];
      const cfgRes = await fetch(`/api/configs${customDir ? `?custom_dir=${encodeURIComponent(customDir)}` : ''}`);
      if (cfgRes.ok) {
        loadedConfigs = (await cfgRes.json()) || [];
        setConfigs(loadedConfigs);
        if (loadedConfigs.length > 0) {
          const matched = loadedConfigs.find(c => c.name === savedProfile || c.path === savedProfile);
          if (matched) {
            setSelectedProfile(matched.name);
          } else if (!selectedProfile || !loadedConfigs.some(c => c.name === selectedProfile)) {
            setSelectedProfile(loadedConfigs[0].name);
            localStorage.setItem('vpn_selected_profile', loadedConfigs[0].name);
          }
        }
      }

      const accRes = await fetch('/api/accounts');
      if (accRes.ok) {
        const accData: VPNAccount[] = (await accRes.json()) || [];
        setAccounts(accData);
        if (accData.length > 0) {
          const matchedAcc = accData.find(a => a.id === savedAccId);
          if (matchedAcc) {
            setSelectedAccountId(matchedAcc.id);
            setUsername(matchedAcc.username || '');
            setPassword(matchedAcc.password || '');
            localStorage.setItem('vpn_username', matchedAcc.username || '');
          } else if (savedAccId === '') {
            // User explicitly chose manual credentials
          } else {
            setSelectedAccountId(accData[0].id);
            setUsername(accData[0].username || '');
            setPassword(accData[0].password || '');
            localStorage.setItem('vpn_selected_account_id', accData[0].id);
            localStorage.setItem('vpn_username', accData[0].username || '');
          }
        }
      }

      const statusRes = await fetch('/api/status');
      if (statusRes.ok) {
        const statusData = await statusRes.json();
        if (statusData.status) {
          setVpnState(statusData.status);
        }
        if (statusData.ip_address) setAssignedIp(statusData.ip_address);
        if (statusData.interface) setAssignedInterface(statusData.interface);
      }

      fetchDiagnostics();
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (isOpen) {
      setConfirmAction(null);
      setIsSavingPromptOpen(false);
      loadVPNData();

      const statusInterval = setInterval(async () => {
        try {
          const res = await fetch('/api/status');
          if (res.ok) {
            const data = await res.json();
            if (data && data.status) {
              setVpnState(data.status);
            }
            if (data?.ip_address) setAssignedIp(data.ip_address);
            if (data?.interface) setAssignedInterface(data.interface);
          }
          fetchDiagnostics();
        } catch {
          // ignore
        }
      }, 3000);

      let evtSource: EventSource | null = new EventSource('/api/logs');
      evtSource.onmessage = (e) => {
        if (e.data) {
          setLogs(prev => prev + '\n' + e.data);
        }
      };
      evtSource.onerror = () => {
        if (evtSource) {
          evtSource.close();
          evtSource = null;
        }
        setTimeout(() => {
          if (isOpen) {
            evtSource = new EventSource('/api/logs');
            evtSource.onmessage = (e) => {
              if (e.data) setLogs(prev => prev + '\n' + e.data);
            };
          }
        }, 2000);
      };

      return () => {
        clearInterval(statusInterval);
        if (evtSource) {
          evtSource.close();
        }
      };
    }
  }, [isOpen, customDir]);

  if (!isOpen) return null;

  const handleCustomDirChange = (val: string) => {
    setCustomDir(val);
    localStorage.setItem('vpn_custom_dir', val);
  };

  const handleProfileSelect = (val: string) => {
    setSelectedProfile(val);
    localStorage.setItem('vpn_selected_profile', val);
  };

  const handleAccountSelect = (accId: string) => {
    setSelectedAccountId(accId);
    setConfirmAction(null);
    if (!accId) {
      localStorage.setItem('vpn_selected_account_id', '');
      const matchedCfg = configs.find(c => c.name === selectedProfile || c.path === selectedProfile);
      setUsername(matchedCfg?.saved_username || '');
      setPassword(matchedCfg?.saved_password || '');
      localStorage.removeItem('vpn_username');
      return;
    }
    localStorage.setItem('vpn_selected_account_id', accId);
    const acc = accounts.find(a => a.id === accId);
    if (acc) {
      setUsername(acc.username || '');
      setPassword(acc.password || '');
      localStorage.setItem('vpn_username', acc.username || '');
    }
  };

  const handleUsernameChange = (u: string) => {
    setUsername(u);
    localStorage.setItem('vpn_username', u);
  };

  const handlePasswordChange = (p: string) => {
    setPassword(p);
  };

  const openSaveAccountPrompt = () => {
    if (!username.trim() || !password.trim()) {
      setFeedback({ type: 'error', text: 'Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu trước khi lưu.' });
      return;
    }
    const currentLabel = selectedAccountId
      ? accounts.find(a => a.id === selectedAccountId)?.label || username
      : username;
    setAccountLabelInput(currentLabel);
    setIsSavingPromptOpen(true);
    setConfirmAction(null);
  };

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    const label = accountLabelInput.trim();
    if (!label) {
      setFeedback({ type: 'error', text: 'Vui lòng nhập tên gợi nhớ cho tài khoản.' });
      return;
    }

    try {
      const res = await fetch('/api/accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: selectedAccountId || undefined,
          label,
          username: username.trim(),
          password: password.trim()
        })
      });
      if (res.ok) {
        const updatedAccounts: VPNAccount[] = await res.json();
        setAccounts(updatedAccounts);
        const match = updatedAccounts.find(a => a.username === username.trim() && a.label === label);
        if (match) {
          setSelectedAccountId(match.id);
          localStorage.setItem('vpn_selected_account_id', match.id);
        }
        setIsSavingPromptOpen(false);
        setFeedback({ type: 'success', text: 'Đã lưu tài khoản thành công.' });
      } else {
        const err = await res.json();
        setFeedback({ type: 'error', text: err.error || 'Không thể lưu tài khoản.' });
      }
    } catch (err: any) {
      setFeedback({ type: 'error', text: `Lỗi kết nối: ${err.message}` });
    }
  };

  const handleDeleteAccount = async () => {
    if (!selectedAccountId) return;
    if (confirmAction !== 'deleteAccount') {
      setConfirmAction('deleteAccount');
      return;
    }
    setConfirmAction(null);

    try {
      const res = await fetch('/api/accounts/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: selectedAccountId })
      });
      if (res.ok) {
        setSelectedAccountId('');
        localStorage.setItem('vpn_selected_account_id', '');
        await loadVPNData();
        setFeedback({ type: 'success', text: 'Đã xóa tài khoản khỏi danh sách.' });
      }
    } catch {
      setFeedback({ type: 'error', text: 'Không thể xóa tài khoản.' });
    }
  };

  const handleConnect = async () => {
    if (isActionPending || vpnState === 'connecting' || vpnState === 'connected') return;
    setIsActionPending(true);
    setVpnState('connecting');
    setLogs(`[${new Date().toLocaleTimeString()}] Khởi tạo tiến trình OpenVPN với hồ sơ [${selectedProfile}] cho tài khoản [${username}]...\n`);

    try {
      const selectedCfgObj = configs.find(c => c.name === selectedProfile || c.path === selectedProfile);
      const configPath = selectedCfgObj?.path || selectedProfile;

      const res = await fetch('/api/connect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          config_path: configPath,
          config_name: selectedProfile,
          username,
          password,
          save_credentials: saveCreds
        })
      });

      if (res.ok) {
        setVpnState('connecting');
        setLogs(prev => prev + `[${new Date().toLocaleTimeString()}] Tiến trình OpenVPN đã kích hoạt. Đang lắng nghe nhật ký...\n`);
        fetchDiagnostics();
      } else {
        let errText = '';
        try {
          const errData = await res.json();
          errText = errData.error || errData.message || JSON.stringify(errData);
        } catch {
          errText = await res.text();
        }
        setVpnState('disconnected');
        setLogs(prev => prev + `[Lỗi] Kết nối thất bại: ${errText}\n`);
      }
    } catch (err: any) {
      setTimeout(async () => {
        try {
          const checkRes = await fetch('/api/status');
          if (checkRes.ok) {
            const st = await checkRes.json();
            if (st && (st.status === 'connecting' || st.status === 'connected')) {
              setVpnState(st.status);
              setLogs(prev => prev + `[${new Date().toLocaleTimeString()}] Trạng thái VPN: ${st.status}\n`);
              return;
            }
          }
        } catch {
          // ignore
        }
        setVpnState('disconnected');
        setLogs(prev => prev + `[Lỗi] ${err.message || 'Không thể thực thi kết nối VPN.'}\n`);
      }, 1500);
    } finally {
      setIsActionPending(false);
    }
  };

  const handleDisconnect = async () => {
    if (isActionPending) return;
    setIsActionPending(true);
    try {
      await fetch('/api/disconnect', { method: 'POST' });
      setVpnState('disconnected');
      setAssignedIp('');
      setAssignedInterface('');
      setLogs(prev => prev + `\n[${new Date().toLocaleTimeString()}] Đã ngắt kết nối VPN.\n`);
      fetchDiagnostics();
    } catch {
      setVpnState('disconnected');
    } finally {
      setIsActionPending(false);
    }
  };

  const processCount = diagnostics?.process_count || 0;
  const resolvedInterface =
    assignedInterface ||
    (diagnostics?.interfaces && diagnostics.interfaces.length > 0
      ? diagnostics.interfaces[0]
      : vpnState === 'connected'
      ? 'tun0'
      : '');
  const resolvedIp = assignedIp || (vpnState === 'connected' ? '10.2.x.x' : '');

  return (
    <div className="fixed inset-0 z-[100] bg-[var(--modal-overlay)] backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-[var(--bg-card)] border border-[var(--border)] rounded-xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden text-[var(--text-main)] shadow-2xl">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[var(--border)] flex justify-between items-center bg-[var(--bg-card)] shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border)] text-[var(--text-main)]">
              <Zap className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-main)]">
                Quản lý kết nối VPN
              </h2>
              <p className="text-xs text-[var(--text-dim)]">
                Cấu hình OpenVPN, tài khoản xác thực và giám sát tiến trình
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="p-1.5 rounded-md hover:bg-[var(--bg-hover)] text-[var(--text-dim)] hover:text-[var(--text-main)] transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Conflict Alert Banner */}
        {diagnostics?.has_conflict && (
          <div className="mx-6 mt-4 px-4 py-3 rounded-lg bg-rose-500/10 border border-rose-500/40 text-rose-400 flex items-center justify-between gap-3 text-xs shrink-0">
            <div className="flex items-center gap-2.5 font-medium">
              <ShieldAlert className="w-4 h-4 text-rose-500 shrink-0" />
              <span>
                <strong className="text-rose-300">Cảnh báo xung đột tiến trình:</strong> Phát hiện{' '}
                <strong className="text-[var(--text-main)]">{processCount} tiến trình OpenVPN</strong> đang chạy đồng thời.
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {confirmAction === 'killall' ? (
                <>
                  <button
                    type="button"
                    onClick={handleKillAll}
                    disabled={isKilling}
                    className="px-3 py-1.5 bg-rose-600 hover:bg-rose-500 text-white font-semibold rounded-md cursor-pointer transition text-xs"
                  >
                    {isKilling ? 'Đang dừng...' : 'Xác nhận dừng'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmAction(null)}
                    className="px-2.5 py-1.5 border border-[var(--border)] bg-[var(--bg-card)] hover:bg-[var(--bg-hover)] text-[var(--text-dim)] rounded-md cursor-pointer transition text-xs"
                  >
                    Hủy
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={handleKillAll}
                  disabled={isKilling}
                  className="px-3 py-1.5 bg-rose-600 hover:bg-rose-500 text-white font-semibold rounded-md flex items-center gap-1.5 cursor-pointer transition text-xs"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Dừng toàn bộ
                </button>
              )}
            </div>
          </div>
        )}

        {/* Inline Feedback Notice */}
        {feedback && (
          <div
            className={`mx-6 mt-4 px-3.5 py-2.5 rounded-lg border text-xs flex items-center justify-between gap-2 shrink-0 ${
              feedback.type === 'success'
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                : 'bg-rose-500/10 border-rose-500/30 text-rose-400'
            }`}
          >
            <div className="flex items-center gap-2">
              {feedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0" />
              )}
              <span>{feedback.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="p-0.5 hover:opacity-75 cursor-pointer"
              aria-label="Ẩn thông báo"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Main Content Grid */}
        <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 md:grid-cols-2 gap-5 bg-[var(--bg-elevated)]">
          {/* Left Column: Config & Credentials */}
          <div className="flex flex-col gap-4">
            {/* Section 1: OVPN Configuration */}
            <div className="p-4 rounded-lg border border-[var(--border)] bg-[var(--bg-card)] space-y-3.5">
              <div className="text-[11px] font-semibold text-[var(--text-dim)] uppercase tracking-wider">
                Cấu hình OVPN
              </div>

              <div>
                <label className="text-xs font-medium text-[var(--text-dim)] block mb-1.5">
                  Thư mục cấu hình
                </label>
                <input
                  type="text"
                  value={customDir}
                  onChange={(e) => handleCustomDirChange(e.target.value)}
                  placeholder="/etc/openvpn"
                  className="w-full h-9 text-xs px-3 bg-[var(--bg-elevated)] border border-[var(--border)] rounded-md text-[var(--text-main)] placeholder-[var(--text-muted)] focus:outline-none focus:border-[var(--border-strong)] transition"
                />
              </div>

              <div>
                <label className="text-xs font-medium text-[var(--text-dim)] block mb-1.5">
                  Hồ sơ OVPN
                </label>
                <div className="flex gap-2">
                  <select
                    value={selectedProfile}
                    onChange={(e) => handleProfileSelect(e.target.value)}
                    className="flex-1 h-9 text-xs px-3 bg-[var(--bg-elevated)] border border-[var(--border)] rounded-md text-[var(--text-main)] focus:outline-none focus:border-[var(--border-strong)] cursor-pointer transition"
                  >
                    {configs.length > 0 ? (
                      configs.map(cfg => (
                        <option key={cfg.name} value={cfg.name}>{cfg.name}</option>
                      ))
                    ) : (
                      <option value="">Không tìm thấy tệp cấu hình</option>
                    )}
                  </select>
                  <button
                    type="button"
                    onClick={loadVPNData}
                    className="w-9 h-9 flex items-center justify-center border border-[var(--border)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] hover:border-[var(--border-strong)] rounded-md cursor-pointer transition shrink-0"
                    title="Quét lại danh sách hồ sơ"
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-[var(--text-dim)]" />
                  </button>
                </div>
              </div>
            </div>

            {/* Section 2: Authentication */}
            <div className="p-4 rounded-lg border border-[var(--border)] bg-[var(--bg-card)] space-y-3.5 flex-1">
              <div className="flex justify-between items-center">
                <span className="text-[11px] font-semibold text-[var(--text-dim)] uppercase tracking-wider">
                  Thông tin xác thực
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={openSaveAccountPrompt}
                    className="h-7 px-2.5 text-[11px] font-medium bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border)] hover:border-[var(--border-strong)] text-[var(--text-main)] rounded-md flex items-center gap-1.5 cursor-pointer transition"
                    title="Lưu tài khoản vào danh sách"
                  >
                    <Save className="w-3 h-3" /> Lưu
                  </button>
                  {selectedAccountId && (
                    confirmAction === 'deleteAccount' ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={handleDeleteAccount}
                          className="h-7 px-2.5 text-[11px] font-medium bg-rose-600 hover:bg-rose-500 text-white rounded-md cursor-pointer transition"
                        >
                          Xác nhận xóa
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmAction(null)}
                          className="h-7 px-2 text-[11px] border border-[var(--border)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[var(--text-dim)] rounded-md cursor-pointer transition"
                        >
                          Hủy
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={handleDeleteAccount}
                        className="h-7 px-2.5 text-[11px] font-medium bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-400 rounded-md flex items-center gap-1.5 cursor-pointer transition"
                        title="Xóa tài khoản đã chọn"
                      >
                        <Trash2 className="w-3 h-3" /> Xóa
                      </button>
                    )
                  )}
                </div>
              </div>

              {isSavingPromptOpen && (
                <form
                  onSubmit={handleSaveAccount}
                  className="p-2.5 rounded-md bg-[var(--bg-elevated)] border border-[var(--border-strong)] flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={accountLabelInput}
                    onChange={(e) => setAccountLabelInput(e.target.value)}
                    placeholder="Tên gợi nhớ, ví dụ: VPN Dev"
                    autoFocus
                    className="flex-1 h-8 text-xs px-2.5 bg-[var(--bg-card)] border border-[var(--border)] rounded text-[var(--text-main)] placeholder-[var(--text-muted)] focus:outline-none focus:border-[var(--border-strong)]"
                  />
                  <button
                    type="submit"
                    className="h-8 px-3 text-xs font-medium rounded bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-[var(--btn-primary-text)] cursor-pointer transition"
                  >
                    Xác nhận
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsSavingPromptOpen(false)}
                    className="h-8 px-2.5 text-xs rounded border border-[var(--border)] text-[var(--text-dim)] hover:text-[var(--text-main)] cursor-pointer transition"
                  >
                    Hủy
                  </button>
                </form>
              )}

              <div>
                <label className="text-xs font-medium text-[var(--text-dim)] block mb-1.5">
                  Tài khoản đã lưu
                </label>
                <select
                  value={selectedAccountId}
                  onChange={(e) => handleAccountSelect(e.target.value)}
                  className="w-full h-9 text-xs px-3 bg-[var(--bg-elevated)] border border-[var(--border)] rounded-md text-[var(--text-main)] font-medium focus:outline-none focus:border-[var(--border-strong)] cursor-pointer transition"
                >
                  <option value="">Nhập thủ công</option>
                  {accounts.map(acc => (
                    <option key={acc.id} value={acc.id}>
                      {acc.label && acc.label !== acc.username
                        ? `${acc.label} — ${acc.username}`
                        : acc.username}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-[var(--text-dim)] block mb-1.5">
                    Tên đăng nhập
                  </label>
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => handleUsernameChange(e.target.value)}
                    placeholder="Nhập tên đăng nhập"
                    className="w-full h-9 text-xs px-3 bg-[var(--bg-elevated)] border border-[var(--border)] rounded-md text-[var(--text-main)] placeholder-[var(--text-muted)] focus:outline-none focus:border-[var(--border-strong)] transition"
                  />
                </div>

                <div>
                  <label className="text-xs font-medium text-[var(--text-dim)] block mb-1.5">
                    Mật khẩu
                  </label>
                  <div className="relative flex items-center">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => handlePasswordChange(e.target.value)}
                      placeholder="Nhập mật khẩu"
                      className="w-full h-9 text-xs px-3 pr-9 bg-[var(--bg-elevated)] border border-[var(--border)] rounded-md text-[var(--text-main)] placeholder-[var(--text-muted)] focus:outline-none focus:border-[var(--border-strong)] transition"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(prev => !prev)}
                      aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                      className="absolute right-2 text-[var(--text-dim)] hover:text-[var(--text-main)] p-1 cursor-pointer transition"
                    >
                      {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-[var(--text-dim)] cursor-pointer select-none pt-0.5">
                <input
                  type="checkbox"
                  checked={saveCreds}
                  onChange={(e) => setSaveCreds(e.target.checked)}
                  className="rounded border-[var(--border)] bg-[var(--bg-elevated)] accent-[var(--accent)] cursor-pointer"
                />
                <span>Lưu thông tin đăng nhập</span>
              </label>
            </div>

            {/* Action Buttons */}
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleConnect}
                disabled={isActionPending || vpnState === 'connected' || vpnState === 'connecting'}
                className="flex-1 h-10 text-xs font-semibold rounded-md bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-[var(--btn-primary-text)] flex items-center justify-center gap-2 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer transition"
              >
                <Zap className="w-3.5 h-3.5" />
                {vpnState === 'connecting' ? 'Đang kết nối...' : 'Kết nối'}
              </button>
              <button
                type="button"
                onClick={handleDisconnect}
                disabled={isActionPending || vpnState === 'disconnected'}
                className="flex-1 h-10 text-xs font-semibold rounded-md border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 flex items-center justify-center gap-2 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer transition"
              >
                <Power className="w-3.5 h-3.5" />
                Ngắt kết nối
              </button>
              {confirmAction === 'killall' ? (
                <button
                  type="button"
                  onClick={handleKillAll}
                  disabled={isKilling}
                  className="px-3.5 h-10 text-xs font-semibold rounded-md bg-rose-600 hover:bg-rose-500 text-white flex items-center justify-center gap-1.5 cursor-pointer transition shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  {isKilling ? 'Đang dọn...' : 'Xác nhận dọn'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleKillAll}
                  disabled={isKilling}
                  className="px-3.5 h-10 text-xs font-medium rounded-md border border-[var(--border)] bg-[var(--bg-card)] hover:bg-[var(--bg-hover)] hover:border-[var(--border-strong)] text-[var(--text-main)] flex items-center justify-center gap-1.5 cursor-pointer transition shrink-0"
                  title="Dừng toàn bộ tiến trình OpenVPN đang chạy"
                >
                  <Trash2 className="w-3.5 h-3.5 text-[var(--text-dim)]" />
                  Dọn tiến trình
                </button>
              )}
            </div>
          </div>

          {/* Right Column: Status Cards & Live Logs */}
          <div className="flex flex-col h-full min-h-0 gap-4">
            {/* 4 Status Cards */}
            <div className="grid grid-cols-2 gap-3 shrink-0">
              {/* Card 1: VPN State */}
              <div className="p-3.5 rounded-lg border border-[var(--border)] bg-[var(--bg-card)]">
                <div className="text-[11px] font-medium text-[var(--text-dim)] uppercase tracking-wider">
                  Trạng thái VPN
                </div>
                <div className="flex items-center gap-2 mt-2">
                  <span
                    className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                      vpnState === 'connected'
                        ? 'bg-emerald-500'
                        : vpnState === 'connecting'
                        ? 'bg-amber-400 animate-pulse'
                        : 'bg-rose-500'
                    }`}
                  />
                  <span
                    className={`font-semibold text-xs truncate ${
                      vpnState === 'connected'
                        ? 'text-emerald-400'
                        : vpnState === 'connecting'
                        ? 'text-amber-400'
                        : 'text-rose-400'
                    }`}
                  >
                    {vpnState === 'connected'
                      ? 'Đã kết nối'
                      : vpnState === 'connecting'
                      ? 'Đang kết nối...'
                      : 'Đã ngắt'}
                  </span>
                </div>
                <div className="text-[11px] text-[var(--text-muted)] mt-1 truncate">
                  {vpnState === 'connected' ? 'Tunnel đang hoạt động' : 'Sẵn sàng kết nối'}
                </div>
              </div>

              {/* Card 2: Process Monitor */}
              <div className="p-3.5 rounded-lg border border-[var(--border)] bg-[var(--bg-card)]">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-[var(--text-dim)] uppercase tracking-wider">
                    Tiến trình
                  </span>
                  <button
                    type="button"
                    onClick={fetchDiagnostics}
                    className="p-1 rounded hover:bg-[var(--bg-hover)] text-[var(--text-dim)] hover:text-[var(--text-main)] cursor-pointer transition"
                    title="Quét lại tiến trình"
                  >
                    <RefreshCw className="w-3 h-3" />
                  </button>
                </div>
                <div className="flex items-center gap-2 mt-2">
                  {processCount > 1 ? (
                    <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                  ) : processCount === 1 ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  ) : (
                    <Circle className="w-3 h-3 text-[var(--text-muted)] shrink-0" />
                  )}
                  <span
                    className={`font-semibold text-xs truncate ${
                      processCount > 1
                        ? 'text-rose-400'
                        : processCount === 1
                        ? 'text-[var(--text-main)]'
                        : 'text-[var(--text-dim)]'
                    }`}
                  >
                    {processCount} tiến trình
                  </span>
                </div>
                <div className="text-[11px] text-[var(--text-muted)] mt-1 truncate">
                  {processCount > 1 ? 'Phát hiện xung đột tiến trình' : 'Không có xung đột'}
                </div>
              </div>

              {/* Card 3: Assigned IP */}
              <div className="p-3.5 rounded-lg border border-[var(--border)] bg-[var(--bg-card)]">
                <div className="text-[11px] font-medium text-[var(--text-dim)] uppercase tracking-wider">
                  IP Tunnel
                </div>
                <div
                  className={`font-semibold text-xs mt-2 truncate ${
                    resolvedIp ? 'font-mono text-[var(--text-main)]' : 'text-[var(--text-dim)]'
                  }`}
                >
                  {resolvedIp || 'Chưa cấp'}
                </div>
                <div className="text-[11px] text-[var(--text-muted)] mt-1 truncate">
                  {assignedIp ? 'Đã định tuyến WAN' : 'Chưa có địa chỉ IP'}
                </div>
              </div>

              {/* Card 4: Network Interface */}
              <div className="p-3.5 rounded-lg border border-[var(--border)] bg-[var(--bg-card)]">
                <div className="text-[11px] font-medium text-[var(--text-dim)] uppercase tracking-wider">
                  Giao diện mạng
                </div>
                <div
                  className={`font-semibold text-xs mt-2 truncate ${
                    resolvedInterface ? 'font-mono text-[var(--text-main)]' : 'text-[var(--text-dim)]'
                  }`}
                >
                  {resolvedInterface || 'Chưa gán'}
                </div>
                <div className="text-[11px] text-[var(--text-muted)] mt-1 truncate">
                  {vpnState === 'connected' ? 'Tunnel TUN/TAP' : 'Chưa mở giao diện'}
                </div>
              </div>
            </div>

            {/* Live Logs Terminal Monitor */}
            <div className="border border-[var(--border)] rounded-lg overflow-hidden bg-[var(--terminal-bg)] flex flex-col flex-1 min-h-[260px]">
              <div className="px-3.5 py-2 bg-[var(--bg-card)] border-b border-[var(--border)] flex justify-between items-center text-[11px] text-[var(--text-dim)] shrink-0">
                <span className="font-mono font-semibold text-[var(--text-main)] flex items-center gap-1.5">
                  <Terminal className="w-3.5 h-3.5" /> openvpn.log
                </span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setLogs(`[${new Date().toLocaleTimeString()}] Đã xóa nhật ký.\n`)}
                    className="text-[11px] text-[var(--text-dim)] hover:text-[var(--text-main)] px-2 py-0.5 rounded hover:bg-[var(--bg-hover)] transition cursor-pointer"
                  >
                    Xóa nhật ký
                  </button>
                  <div className="flex items-center gap-1.5">
                    <span className="inline-block w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                    <span>Trực tiếp</span>
                  </div>
                </div>
              </div>
              <pre
                ref={logContainerRef}
                className="flex-1 p-3 font-mono text-[11px] text-[var(--terminal-text)] overflow-y-auto overflow-x-hidden whitespace-pre-wrap break-all leading-relaxed select-text min-h-0"
              >
                {logs}
              </pre>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
