import React, { useState, useEffect } from 'react';
import {
  Smartphone,
  Home,
  Wifi,
  WifiOff,
  Play,
  Square,
  RefreshCw,
  Power,
  Volume2,
  VolumeX,
  Camera,
  Globe,
  Sliders,
  Download,
  Maximize2,
  Check,
  Copy,
  AlertCircle,
  ExternalLink,
  Zap,
  ChevronDown,
  ChevronUp,
  Info,
  Battery,
  BatteryCharging,
  Radio,
  ArrowRight,
  Monitor
} from 'lucide-react';

interface AndroidDevice {
  serial: string;
  state: string;
  product?: string;
  model?: string;
  device?: string;
  transport_id?: string;
  market_name?: string;
  manufacturer?: string;
  android_version?: string;
  battery_level?: number;
  is_wireless: boolean;
  scrcpy_running: boolean;
}

interface AndroidDevicesResponse {
  adb_installed: boolean;
  scrcpy_installed: boolean;
  devices: AndroidDevice[];
  error?: string;
}

export const AndroidTool: React.FC = () => {
  // Device data
  const [devices, setDevices] = useState<AndroidDevice[]>([]);
  const [adbInstalled, setAdbInstalled] = useState<boolean>(true);
  const [scrcpyInstalled, setScrcpyInstalled] = useState<boolean>(true);
  const [loading, setLoading] = useState<boolean>(false);
  const [selectedSerial, setSelectedSerial] = useState<string>('');
  const [autoRefresh, setAutoRefresh] = useState<boolean>(false);

  // Connect & Pair forms
  const [activeSubTab, setActiveSubTab] = useState<'connect' | 'pair' | 'tcpip'>('connect');
  const [connectAddress, setConnectAddress] = useState<string>('192.168.0.148:37633');
  const [pairAddress, setPairAddress] = useState<string>('');
  const [pairCode, setPairCode] = useState<string>('');
  const [actionLoading, setActionLoading] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{ text: string; isError?: boolean } | null>(null);

  // Scrcpy configuration
  const [turnScreenOff, setTurnScreenOff] = useState<boolean>(true);
  const [stayAwake, setStayAwake] = useState<boolean>(true);
  const [noAudio, setNoAudio] = useState<boolean>(false);
  const [readonly, setReadonly] = useState<boolean>(false);
  const [alwaysOnTop, setAlwaysOnTop] = useState<boolean>(false);
  const [fullscreen, setFullscreen] = useState<boolean>(false);
  const [maxSize, setMaxSize] = useState<number>(0);
  const [bitRate, setBitRate] = useState<string>('8M');
  const [scrcpyStarting, setScrcpyStarting] = useState<boolean>(false);

  // Quick command & Screenshot
  const [deepLinkUrl, setDeepLinkUrl] = useState<string>('https://google.com');
  const [cmdLoading, setCmdLoading] = useState<string | null>(null);
  const [screenshotUrl, setScreenshotUrl] = useState<string | null>(null);
  const [screenshotLoading, setScreenshotLoading] = useState<boolean>(false);
  const [showGuide, setShowGuide] = useState<boolean>(false);

  // Fetch devices
  const fetchDevices = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await fetch('/api/tools/android/devices');
      if (res.ok) {
        const data: AndroidDevicesResponse = await res.json();
        setAdbInstalled(data.adb_installed);
        setScrcpyInstalled(data.scrcpy_installed);
        const list = data.devices || [];
        setDevices(list);

        // Auto-select first device or maintain current selection
        if (list.length > 0) {
          if (!selectedSerial || !list.some(d => d.serial === selectedSerial)) {
            setSelectedSerial(list[0].serial);
          }
        } else {
          setSelectedSerial('');
        }
      }
    } catch (err: any) {
      if (!silent) {
        setFeedback({ text: 'Lỗi tải danh sách thiết bị: ' + err.message, isError: true });
      }
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    fetchDevices();
  }, []);

  // Auto refresh interval if enabled
  useEffect(() => {
    if (!autoRefresh) return;
    const interval = setInterval(() => {
      fetchDevices(true);
    }, 4000);
    return () => clearInterval(interval);
  }, [autoRefresh, selectedSerial]);

  const selectedDevice = devices.find(d => d.serial === selectedSerial) || devices[0];

  const showToast = (text: string, isError = false) => {
    setFeedback({ text, isError });
    setTimeout(() => {
      setFeedback(prev => (prev?.text === text ? null : prev));
    }, 4000);
  };

  // Connect handler
  const handleConnect = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!connectAddress.trim()) {
      showToast('Vui lòng nhập địa chỉ IP:Port', true);
      return;
    }
    setActionLoading(true);
    try {
      const res = await fetch('/api/tools/android/connect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ address: connectAddress.trim() })
      });
      const data = await res.json();
      if (data.success) {
        showToast(data.output || 'Kết nối thành công!');
        fetchDevices();
      } else {
        showToast(data.error || 'Kết nối thất bại', true);
      }
    } catch (err: any) {
      showToast('Lỗi mạng: ' + err.message, true);
    } finally {
      setActionLoading(false);
    }
  };

  // Pair handler
  const handlePair = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!pairAddress.trim() || !pairCode.trim()) {
      showToast('Vui lòng nhập đầy đủ địa chỉ IP:Port và Mã ghép nối 6 số', true);
      return;
    }
    setActionLoading(true);
    try {
      const res = await fetch('/api/tools/android/pair', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ address: pairAddress.trim(), code: pairCode.trim() })
      });
      const data = await res.json();
      if (data.success) {
        showToast(data.output || 'Ghép nối thành công! Đang kết nối thiết bị...');
        // Pre-fill connect address
        setConnectAddress(pairAddress.trim());
        setActiveSubTab('connect');
        fetchDevices();
      } else {
        showToast(data.error || 'Ghép nối thất bại', true);
      }
    } catch (err: any) {
      showToast('Lỗi: ' + err.message, true);
    } finally {
      setActionLoading(false);
    }
  };

  // Disconnect handler
  const handleDisconnect = async (address?: string) => {
    setActionLoading(true);
    try {
      const res = await fetch('/api/tools/android/disconnect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ address: address || selectedSerial })
      });
      const data = await res.json();
      showToast(data.output || 'Đã ngắt kết nối');
      fetchDevices();
    } catch (err: any) {
      showToast('Lỗi: ' + err.message, true);
    } finally {
      setActionLoading(false);
    }
  };

  // TCP/IP mode switch
  const handleTcpip = async () => {
    if (!selectedSerial) return;
    setActionLoading(true);
    try {
      const res = await fetch('/api/tools/android/tcpip', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ serial: selectedSerial, port: 5555 })
      });
      const data = await res.json();
      if (data.success) {
        showToast('Đã bật chế độ TCP/IP port 5555! Bạn có thể rút cáp và kết nối qua Wi-Fi.');
      } else {
        showToast(data.error || 'Lỗi bật TCP/IP', true);
      }
    } catch (err: any) {
      showToast('Lỗi: ' + err.message, true);
    } finally {
      setActionLoading(false);
    }
  };

  // Launch Scrcpy
  const handleLaunchScrcpy = async () => {
    if (!selectedDevice) {
      showToast('Chưa chọn thiết bị nào', true);
      return;
    }
    setScrcpyStarting(true);
    try {
      const res = await fetch('/api/tools/android/scrcpy/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          serial: selectedDevice.serial,
          turn_screen_off: turnScreenOff,
          stay_awake: stayAwake,
          no_audio: noAudio,
          readonly: readonly,
          always_on_top: alwaysOnTop,
          fullscreen: fullscreen,
          max_size: Number(maxSize),
          bit_rate: bitRate
        })
      });
      const data = await res.json();
      if (data.success) {
        showToast(data.output || 'Đã khởi chạy cửa sổ Scrcpy trên màn hình!');
        fetchDevices();
      } else {
        showToast(data.error || 'Khởi chạy Scrcpy thất bại', true);
      }
    } catch (err: any) {
      showToast('Lỗi: ' + err.message, true);
    } finally {
      setScrcpyStarting(false);
    }
  };

  // Stop Scrcpy
  const handleStopScrcpy = async () => {
    if (!selectedDevice) return;
    setScrcpyStarting(true);
    try {
      const res = await fetch('/api/tools/android/scrcpy/stop', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ serial: selectedDevice.serial })
      });
      const data = await res.json();
      showToast(data.output || 'Đã dừng Scrcpy');
      fetchDevices();
    } catch (err: any) {
      showToast('Lỗi: ' + err.message, true);
    } finally {
      setScrcpyStarting(false);
    }
  };

  // Quick ADB command (hardware keys, wakeup, url)
  const handleSendAction = async (action: string, value?: string) => {
    if (!selectedDevice) {
      showToast('Vui lòng chọn thiết bị trước', true);
      return;
    }
    setCmdLoading(action);
    try {
      const res = await fetch('/api/tools/android/command', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          serial: selectedDevice.serial,
          action,
          value
        })
      });
      const data = await res.json();
      if (data.success) {
        showToast(`Thao tác [${action}] thành công!`);
      } else {
        showToast(`Lỗi [${action}]: ${data.error || 'Thao tác thất bại'}`, true);
      }
    } catch (err: any) {
      showToast('Lỗi: ' + err.message, true);
    } finally {
      setCmdLoading(null);
    }
  };

  // Capture screenshot
  const handleCaptureScreenshot = () => {
    if (!selectedDevice) {
      showToast('Vui lòng chọn thiết bị', true);
      return;
    }
    setScreenshotLoading(true);
    const url = `/api/tools/android/screenshot?serial=${encodeURIComponent(selectedDevice.serial)}&t=${Date.now()}`;
    const img = new Image();
    img.src = url;
    img.onload = () => {
      setScreenshotUrl(url);
      setScreenshotLoading(false);
      showToast('Đã chụp ảnh màn hình!');
    };
    img.onerror = () => {
      setScreenshotLoading(false);
      showToast('Không thể chụp ảnh màn hình từ thiết bị này', true);
    };
  };

  return (
    <div className="flex-1 flex flex-col space-y-3 w-full h-full min-h-0 overflow-y-auto text-[var(--text-main)] custom-scrollbar pr-1">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 shrink-0 bg-[var(--bg-card)] border border-[var(--border)] px-4 py-2.5 rounded-md">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-md bg-[var(--bg-elevated)] border border-[var(--border)] flex items-center justify-center text-[var(--text-main)]">
            <Smartphone className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xs font-semibold text-[var(--text-main)] tracking-tight">
                Android Wireless Debugging & Scrcpy
              </h2>
              <span className="px-1.5 py-0.5 text-[10px] font-mono rounded bg-[var(--bg-elevated)] text-[var(--text-dim)] border border-[var(--border)]">
                ADB Studio
              </span>
            </div>
            <p className="text-[11px] text-[var(--text-dim)]">
              Kết nối gỡ lỗi không dây, chiếu màn hình và điều khiển thiết bị qua Scrcpy.
            </p>
          </div>
        </div>

        {/* Global Status Pills & Actions */}
        <div className="flex items-center gap-2">
          {/* ADB badge */}
          <div
            className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg flex items-center gap-1.5 border ${
              adbInstalled
                ? 'bg-[var(--bg-elevated)] text-[var(--text-main)] border-[var(--border-strong)]'
                : 'bg-rose-500/10 text-rose-400 border-rose-500/30'
            }`}
          >
            <div className={`w-1.5 h-1.5 rounded-full ${adbInstalled ? 'bg-emerald-400 animate-pulse' : 'bg-rose-400'}`} />
            ADB: {adbInstalled ? 'Ready' : 'Not Found'}
          </div>

          {/* Scrcpy badge */}
          <div
            className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg flex items-center gap-1.5 border ${
              scrcpyInstalled
                ? 'bg-[var(--bg-elevated)] text-[var(--text-dim)] border-[var(--border)]'
                : 'bg-rose-500/10 text-rose-400 border-rose-500/30'
            }`}
          >
            <div className={`w-1.5 h-1.5 rounded-full ${scrcpyInstalled ? 'bg-teal-400' : 'bg-rose-400'}`} />
            Scrcpy: {scrcpyInstalled ? 'Ready' : 'Not Found'}
          </div>

          {/* Auto Refresh Toggle */}
          <button
            type="button"
            onClick={() => setAutoRefresh(!autoRefresh)}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md border flex items-center gap-1.5 transition-all cursor-pointer ${
              autoRefresh
                ? 'bg-[var(--bg-active)] text-[var(--text-main)] border-[var(--border-strong)]'
                : 'bg-[var(--bg-elevated)] text-[var(--text-dim)] border-[var(--border)] hover:text-[var(--text-main)] hover:bg-[var(--bg-hover)]'
            }`}
            title="Tự động làm mới danh sách thiết bị mỗi 4 giây"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${autoRefresh ? 'animate-spin' : ''}`} />
            {autoRefresh ? 'Auto Poll ON' : 'Auto Poll'}
          </button>

          {/* Manual Refresh */}
          <button
            type="button"
            onClick={() => fetchDevices(false)}
            disabled={loading}
            className="px-3 py-1.5 text-xs font-semibold rounded-md bg-[var(--bg-elevated)] hover:bg-[var(--bg-elevated)] border border-[var(--border)] text-[var(--text-main)] flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Làm mới
          </button>

          {/* Guide toggle */}
          <button
            type="button"
            onClick={() => setShowGuide(!showGuide)}
            className="px-2.5 py-1.5 text-xs font-semibold rounded-md bg-[var(--bg-elevated)] hover:bg-[var(--bg-elevated)] border border-[var(--border)] text-[var(--text-main)] flex items-center gap-1 transition-all cursor-pointer"
            title="Xem hướng dẫn kết nối"
          >
            <Info className="w-3.5 h-3.5 text-[var(--text-dim)]" />
            Hướng dẫn
          </button>
        </div>
      </div>

      {/* Feedback Alert Toast */}
      {feedback && (
        <div
          className={`px-4 py-2.5 rounded-md border text-xs font-medium flex items-center justify-between shrink-0 transition-all ${
            feedback.isError
              ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
              : 'bg-[var(--bg-elevated)] text-[var(--text-main)] border-[var(--border-strong)]'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.isError ? <AlertCircle className="w-4 h-4 shrink-0" /> : <Check className="w-4 h-4 shrink-0" />}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs opacity-70 hover:opacity-100 cursor-pointer ml-3"
          >
            ✕
          </button>
        </div>
      )}

      {/* Collapsible Guide */}
      {showGuide && (
        <div className="bg-[var(--bg-card)] border border-[var(--border)] p-4 rounded-lg shrink-0 text-xs text-[var(--text-main)] space-y-2 relative">
          <div className="flex justify-between items-center text-[var(--text-dim)] font-bold">
            <span className="flex items-center gap-1.5">
              <Zap className="w-4 h-4" /> Hướng dẫn kết nối Wireless Debugging trên Android 11+
            </span>
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="text-[var(--text-dim)] hover:text-[var(--text-main)] text-xs cursor-pointer"
            >
              Đóng
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
            <div className="p-2.5 rounded-md bg-[var(--bg-elevated)] border border-[var(--border)]">
              <div className="font-bold text-[var(--text-main)] mb-1">1. Bật Gỡ lỗi không dây</div>
              <p className="text-[11px] text-[var(--text-dim)]">
                Vào <span className="text-[var(--text-dim)] font-mono">Cài đặt</span> → <span className="text-[var(--text-dim)] font-mono">Tùy chọn nhà phát triển</span> → Bật mục <span className="text-[var(--text-dim)] font-mono">Gỡ lỗi không dây (Wireless Debugging)</span>.
              </p>
            </div>
            <div className="p-2.5 rounded-md bg-[var(--bg-elevated)] border border-[var(--border)]">
              <div className="font-bold text-[var(--text-main)] mb-1">2. Ghép nối (Pairing) lần đầu</div>
              <p className="text-[11px] text-[var(--text-dim)]">
                Nhấn vào <span className="text-[var(--text-dim)] font-mono">Ghép nối thiết bị bằng mã ghép nối</span>. Nhập IP:Port và mã 6 số vào tab <b>Ghép nối (Pair)</b> bên dưới.
              </p>
            </div>
            <div className="p-2.5 rounded-md bg-[var(--bg-elevated)] border border-[var(--border)]">
              <div className="font-bold text-[var(--text-main)] mb-1">3. Kết nối & Chiếu Scrcpy</div>
              <p className="text-[11px] text-[var(--text-dim)]">
                Nhập địa chỉ IP & Port chính hiển thị ngoài trang Gỡ lỗi không dây rồi nhấn <b>Kết nối</b>. Sau đó nhấn <b>Mở Màn Hình (Scrcpy)</b>!
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Workspace Layout: Bento Grid */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-4 w-full h-full min-h-0 overflow-y-auto pr-1">
        
        {/* Left Column (5 Cols): Device List & Wireless Connection Hub */}
        <div className="lg:col-span-5 flex flex-col space-y-4 min-h-0">
          
          {/* Card 1: Connected Devices Manager */}
          <div className="bg-[var(--bg-card)] border border-[var(--border)] rounded-lg p-4 flex flex-col space-y-3 shrink-0">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Radio className="w-4 h-4 text-[var(--text-main)]" />
                <h3 className="text-xs font-bold text-[var(--text-main)] uppercase tracking-wider">
                  Thiết bị đang kết nối
                </h3>
              </div>
              {selectedDevice?.is_wireless && (
                <span className="px-2 py-0.5 text-[10px] font-semibold bg-[var(--bg-elevated)] text-[var(--text-main)] border border-[var(--border-strong)] rounded-full flex items-center gap-1">
                  <Wifi className="w-3 h-3" /> Wi-Fi Debugging
                </span>
              )}
            </div>

            {devices.length === 0 ? (
              <div className="p-6 text-center border border-dashed border-[var(--border)] rounded-md bg-white/[0.02]">
                <Smartphone className="w-8 h-8 mx-auto text-[var(--text-dim)] mb-2 opacity-50" />
                <div className="text-xs font-semibold text-[var(--text-main)]">Chưa có thiết bị nào kết nối</div>
                <p className="text-[11px] text-[var(--text-dim)] mt-1 max-w-xs mx-auto">
                  Vui lòng nhập IP:Port bên dưới để kết nối điện thoại qua Wi-Fi hoặc cắm cáp USB.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {devices.map(dev => {
                  const isSelected = dev.serial === selectedDevice?.serial;
                  return (
                    <div
                      key={dev.serial}
                      onClick={() => setSelectedSerial(dev.serial)}
                      className={`p-3 rounded-md border transition-all cursor-pointer flex flex-col space-y-2 ${
                        isSelected
                          ? 'bg-[var(--bg-active)] border-[var(--border-strong)]'
                          : 'bg-[var(--bg-elevated)] border-[var(--border)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)]'
                      }`}
                    >
                      <div className="flex items-start justify-between">
                        <div className="flex items-center gap-2.5">
                          <div
                            className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                              dev.state === 'device'
                                ? 'bg-[var(--bg-elevated)] text-[var(--text-main)] border border-[var(--border-strong)]'
                                : 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                            }`}
                          >
                            <Smartphone className="w-4 h-4" />
                          </div>
                          <div>
                            <div className="text-xs font-bold text-[var(--text-main)] flex items-center gap-1.5">
                              <span>{dev.market_name || dev.model || dev.serial}</span>
                              {dev.manufacturer && (
                                <span className="text-[10px] text-[var(--text-dim)] font-normal">
                                  ({dev.manufacturer})
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] font-mono text-[var(--text-main)]/90 flex items-center gap-1">
                              {dev.is_wireless ? <Wifi className="w-3 h-3 text-[var(--text-dim)]" /> : null}
                              {dev.serial}
                            </div>
                          </div>
                        </div>

                        {/* Status Badge */}
                        <div className="flex flex-col items-end gap-1">
                          <span
                            className={`px-2 py-0.5 text-[10px] font-bold rounded-full border ${
                              dev.state === 'device'
                                ? 'bg-[var(--bg-elevated)] text-[var(--text-main)] border-[var(--border-strong)]'
                                : 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                            }`}
                          >
                            {dev.state === 'device' ? 'ONLINE' : dev.state.toUpperCase()}
                          </span>

                          {dev.scrcpy_running && (
                            <span className="px-2 py-0.5 text-[9px] font-bold rounded-full bg-[var(--bg-elevated)] text-[var(--text-dim)] border border-[var(--border)] flex items-center gap-1 animate-pulse">
                              <Monitor className="w-2.5 h-2.5" /> Scrcpy Live
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Device Specs Pills */}
                      <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[var(--border)] text-[10px] text-[var(--text-dim)]">
                        {dev.android_version && (
                          <span className="bg-[var(--bg-elevated)] px-2 py-0.5 rounded border border-[var(--border)]">
                            Android {dev.android_version}
                          </span>
                        )}
                        {dev.battery_level !== undefined && dev.battery_level > 0 && (
                          <span className="bg-[var(--bg-elevated)] px-2 py-0.5 rounded border border-[var(--border)] flex items-center gap-1 text-[var(--text-main)]">
                            <BatteryCharging className="w-3 h-3 text-[var(--text-main)]" />
                            {dev.battery_level}%
                          </span>
                        )}
                        {dev.product && (
                          <span className="bg-[var(--bg-elevated)] px-2 py-0.5 rounded border border-[var(--border)] font-mono">
                            {dev.product}
                          </span>
                        )}

                        <div className="ml-auto flex items-center gap-1">
                          {dev.is_wireless && (
                            <button
                              type="button"
                              onClick={e => {
                                e.stopPropagation();
                                handleDisconnect(dev.serial);
                              }}
                              className="text-[10px] px-2 py-0.5 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/20 rounded cursor-pointer transition-colors"
                            >
                              Disconnect
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Card 2: Wireless Connection & Pairing Tabs */}
          <div className="bg-[var(--bg-card)] border border-[var(--border)] rounded-md p-4 flex flex-col space-y-3">
            {/* Sub Tabs */}
            <div className="flex p-0.5 bg-[var(--bg-elevated)] rounded-md border border-[var(--border)] shrink-0">
              <button
                type="button"
                onClick={() => setActiveSubTab('connect')}
                className={`flex-1 py-1.5 text-xs font-medium rounded transition cursor-pointer ${
                  activeSubTab === 'connect'
                    ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] font-semibold'
                    : 'text-[var(--text-dim)] hover:text-[var(--text-main)]'
                }`}
              >
                Kết nối
              </button>
              <button
                type="button"
                onClick={() => setActiveSubTab('pair')}
                className={`flex-1 py-1.5 text-xs font-medium rounded transition cursor-pointer ${
                  activeSubTab === 'pair'
                    ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] font-semibold'
                    : 'text-[var(--text-dim)] hover:text-[var(--text-main)]'
                }`}
              >
                Ghép đôi
              </button>
              <button
                type="button"
                onClick={() => setActiveSubTab('tcpip')}
                className={`flex-1 py-1.5 text-xs font-medium rounded transition cursor-pointer ${
                  activeSubTab === 'tcpip'
                    ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] font-semibold'
                    : 'text-[var(--text-dim)] hover:text-[var(--text-main)]'
                }`}
              >
                USB → Wi-Fi
              </button>
            </div>

            {/* Sub Tab: Connect */}
            {activeSubTab === 'connect' && (
              <form onSubmit={handleConnect} className="space-y-3 flex flex-col">
                <div className="space-y-2">
                  <label className="text-[10px] font-mono font-bold text-[var(--text-dim)] uppercase tracking-wider block">
                    Địa chỉ IP & Cổng
                  </label>
                  <div className="relative flex items-center">
                    <input
                      type="text"
                      value={connectAddress}
                      onChange={e => setConnectAddress(e.target.value)}
                      placeholder="192.168.0.148:37633"
                      className="w-full px-3 py-2 pr-9 bg-[var(--bg-elevated)] border border-[var(--border)] rounded-md text-[var(--text-main)] font-mono text-xs focus:outline-none focus:border-[var(--border-strong)]"
                    />
                    <Wifi className="w-3.5 h-3.5 text-[var(--text-muted)] absolute right-3 pointer-events-none" />
                  </div>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Nhập địa chỉ IP và Port hiển thị tại mục <b className="text-[var(--text-dim)]">Gỡ lỗi không dây</b> trên điện thoại.
                  </p>
                </div>

                <div className="flex gap-2 pt-1">
                  <button
                    type="submit"
                    disabled={actionLoading}
                    className="flex-1 h-9 px-4 text-xs font-semibold rounded-md bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-[var(--btn-primary-text)] transition cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2"
                  >
                    <Wifi className="w-3.5 h-3.5" />
                    {actionLoading ? 'Đang kết nối...' : 'Kết nối'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDisconnect()}
                    disabled={actionLoading}
                    className="h-9 px-3 text-xs font-medium rounded-md bg-[var(--bg-elevated)] hover:bg-rose-500/15 text-[var(--text-dim)] hover:text-rose-400 border border-[var(--border)] hover:border-rose-500/40 transition cursor-pointer"
                    title="Ngắt kết nối tất cả thiết bị"
                  >
                    Ngắt
                  </button>
                </div>
              </form>
            )}

            {/* Sub Tab: Pair */}
            {activeSubTab === 'pair' && (
              <form onSubmit={handlePair} className="space-y-3 flex flex-col">
                <div className="space-y-2">
                  <div>
                    <label className="text-[10px] font-mono font-bold text-[var(--text-dim)] uppercase tracking-wider block mb-1">
                      Địa chỉ ghép nối
                    </label>
                    <input
                      type="text"
                      value={pairAddress}
                      onChange={e => setPairAddress(e.target.value)}
                      placeholder="192.168.0.148:38891"
                      className="w-full px-3 py-2 bg-[var(--bg-elevated)] border border-[var(--border)] rounded-md text-[var(--text-main)] font-mono text-xs focus:outline-none focus:border-[var(--border-strong)]"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-mono font-bold text-[var(--text-dim)] uppercase tracking-wider block mb-1">
                      Mã ghép nối 6 chữ số
                    </label>
                    <input
                      type="text"
                      maxLength={6}
                      value={pairCode}
                      onChange={e => setPairCode(e.target.value)}
                      placeholder="849201"
                      className="w-full px-3 py-2 bg-[var(--bg-elevated)] border border-[var(--border)] rounded-md text-[var(--text-main)] font-mono text-sm tracking-widest text-center focus:outline-none focus:border-[var(--border-strong)]"
                    />
                  </div>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Lấy IP và mã 6 số tại mục <b className="text-[var(--text-dim)]">Ghép nối thiết bị bằng mã ghép nối</b>.
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={actionLoading}
                  className="w-full h-9 px-4 text-xs font-semibold rounded-md bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-[var(--btn-primary-text)] transition cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  <Check className="w-3.5 h-3.5" />
                  {actionLoading ? 'Đang ghép nối...' : 'Xác nhận ghép đôi'}
                </button>
              </form>
            )}

            {/* Sub Tab: USB to Wi-Fi TCP/IP */}
            {activeSubTab === 'tcpip' && (
              <div className="space-y-3 flex flex-col flex-1 justify-between">
                <div className="space-y-2">
                  <div className="p-3 bg-[var(--bg-elevated)] rounded-md border border-[var(--border)] text-xs text-[var(--text-main)] space-y-1">
                    <div className="font-bold text-[var(--text-main)] flex items-center gap-1.5">
                      <Zap className="w-4 h-4 text-amber-400" /> Chuyển thiết bị USB sang Wi-Fi
                    </div>
                    <p className="text-[11px] text-[var(--text-dim)]">
                      Nếu điện thoại đang cắm cáp USB, bấm nút dưới để mở cổng TCP port 5555. Sau đó Ngài có thể rút cáp và kết nối qua địa chỉ IP của máy mà không cần ghép nối lại.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleTcpip}
                  disabled={actionLoading || !selectedSerial}
                  className="w-full py-2.5 px-4 text-xs font-bold rounded-md bg-gradient-to-r from-amber-500 to-orange-600 text-[var(--text-main)] hover:brightness-110 active:scale-[0.99] transition-all cursor-pointer shadow-[0_4px_15px_rgba(245,158,11,0.3)] disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  <Zap className="w-4 h-4" />
                  Kích hoạt TCP/IP Port 5555
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Right Column (7 Cols): Scrcpy Control Center & Remote Actions */}
        <div className="lg:col-span-7 flex flex-col space-y-4 min-h-0">
          
          {/* Card 3: Scrcpy Screen Mirroring Hub */}
          <div className="bg-[var(--bg-card)] border border-[var(--border)] rounded-lg p-4 flex flex-col space-y-4">
            <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[var(--bg-elevated)] text-[var(--text-dim)] border border-[var(--border)] flex items-center justify-center">
                  <Monitor className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-xs font-bold text-[var(--text-main)] uppercase tracking-wider">
                    Scrcpy Screen Mirroring
                  </h3>
                  <p className="text-[10px] text-[var(--text-dim)]">
                    Chiếu màn hình và điều khiển thiết bị bằng chuột, bàn phím
                  </p>
                </div>
              </div>

              {selectedDevice && (
                <div className="text-right">
                  <div className="text-[11px] font-bold text-[var(--text-main)] font-mono">
                    {selectedDevice.serial}
                  </div>
                  <div className="text-[10px] text-[var(--text-dim)]">
                    {selectedDevice.market_name || selectedDevice.model || 'Target Device'}
                  </div>
                </div>
              )}
            </div>

            {/* Launch / Stop Main Action Button */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleLaunchScrcpy}
                disabled={scrcpyStarting || !selectedDevice}
                className="h-9 px-4 rounded-md text-xs font-semibold flex items-center justify-center gap-2 transition cursor-pointer bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-[var(--btn-primary-text)] disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>
                  {selectedDevice?.scrcpy_running
                    ? 'Mở thêm Scrcpy'
                    : 'Mở màn hình'}
                </span>
              </button>

              <button
                type="button"
                onClick={handleStopScrcpy}
                disabled={scrcpyStarting || !selectedDevice}
                className="h-9 px-4 rounded-md text-xs font-medium bg-[var(--bg-elevated)] hover:bg-rose-500/15 text-[var(--text-dim)] hover:text-rose-400 border border-[var(--border)] hover:border-rose-500/40 flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Square className="w-3.5 h-3.5 fill-current text-rose-400" />
                <span>Dừng Scrcpy</span>
              </button>
            </div>

            {/* Scrcpy Options Grid */}
            <div className="bg-[var(--bg-elevated)] border border-[var(--border)] rounded-md p-3 space-y-2.5">
              <div className="text-[10px] font-bold text-[var(--text-dim)] uppercase tracking-wider flex items-center gap-1.5">
                <Sliders className="w-3.5 h-3.5 text-[var(--text-dim)]" /> Tùy chọn cấu hình Scrcpy nâng cao
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                {/* Switch: Turn screen off */}
                <label className="flex items-center justify-between p-2 rounded-md bg-[var(--bg-card)] border border-[var(--border)] hover:bg-[var(--bg-hover)] cursor-pointer">
                  <span className="text-[11px] text-[var(--text-main)]">Tắt màn hình điện thoại</span>
                  <input
                    type="checkbox"
                    checked={turnScreenOff}
                    onChange={e => setTurnScreenOff(e.target.checked)}
                    className="w-4 h-4 cursor-pointer"
                  />
                </label>

                {/* Switch: Stay awake */}
                <label className="flex items-center justify-between p-2 rounded-md bg-[var(--bg-card)] border border-[var(--border)] hover:bg-[var(--bg-hover)] cursor-pointer">
                  <span className="text-[11px] text-[var(--text-main)]">Giữ máy luôn sáng</span>
                  <input
                    type="checkbox"
                    checked={stayAwake}
                    onChange={e => setStayAwake(e.target.checked)}
                    className="w-4 h-4 cursor-pointer"
                  />
                </label>

                {/* Switch: No Audio */}
                <label className="flex items-center justify-between p-2 rounded-md bg-[var(--bg-card)] border border-[var(--border)] hover:bg-[var(--bg-hover)] cursor-pointer">
                  <span className="text-[11px] text-[var(--text-main)]">Tắt âm thanh</span>
                  <input
                    type="checkbox"
                    checked={noAudio}
                    onChange={e => setNoAudio(e.target.checked)}
                    className="w-4 h-4 cursor-pointer"
                  />
                </label>

                {/* Switch: Always on top */}
                <label className="flex items-center justify-between p-2 rounded-md bg-[var(--bg-card)] border border-[var(--border)] hover:bg-[var(--bg-hover)] cursor-pointer">
                  <span className="text-[11px] text-[var(--text-main)]">Ghim lên trên cùng</span>
                  <input
                    type="checkbox"
                    checked={alwaysOnTop}
                    onChange={e => setAlwaysOnTop(e.target.checked)}
                    className="w-4 h-4 cursor-pointer"
                  />
                </label>
              </div>

              {/* Bitrate & Resolution selectors */}
              <div className="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="text-[10px] text-[var(--text-dim)] uppercase font-semibold block mb-1">
                    Bitrate
                  </label>
                  <select
                    value={bitRate}
                    onChange={e => setBitRate(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-[var(--bg-card)] border border-[var(--border)] rounded-md text-xs text-[var(--text-main)] focus:outline-none"
                  >
                    <option value="4M">4 Mbps</option>
                    <option value="8M">8 Mbps</option>
                    <option value="16M">16 Mbps</option>
                  </select>
                </div>

                <div>
                  <label className="text-[10px] text-[var(--text-dim)] uppercase font-semibold block mb-1">
                    Độ phân giải tối đa
                  </label>
                  <select
                    value={maxSize}
                    onChange={e => setMaxSize(Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 bg-[var(--bg-card)] border border-[var(--border)] rounded-md text-xs text-[var(--text-main)] focus:outline-none"
                  >
                    <option value="0">Nguyên bản</option>
                    <option value="1080">1080p</option>
                    <option value="720">720p</option>
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* Card 4: Quick Actions & Hardware Controls */}
          <div className="bg-[var(--bg-card)] border border-[var(--border)] rounded-lg p-4 flex flex-col space-y-3 flex-1">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Zap className="w-4 h-4 text-[var(--text-dim)]" />
                <h3 className="text-xs font-bold text-[var(--text-main)] uppercase tracking-wider">
                  Thao tác nhanh
                </h3>
              </div>
              <button
                type="button"
                onClick={handleCaptureScreenshot}
                disabled={screenshotLoading || !selectedDevice}
                className="px-2.5 py-1 bg-[var(--bg-elevated)] hover:bg-[var(--btn-primary-hover)]/20 text-[var(--text-main)] border border-[var(--border-strong)] rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer transition-all disabled:opacity-50"
              >
                <Camera className="w-3.5 h-3.5" />
                {screenshotLoading ? 'Đang chụp...' : 'Chụp Màn Hình'}
              </button>
            </div>

            {/* Virtual Buttons Bar */}
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              <button
                type="button"
                onClick={() => handleSendAction('home')}
                disabled={cmdLoading !== null}
                className="p-2 rounded-md bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border)] text-[var(--text-main)] text-xs font-semibold flex flex-col items-center gap-1 cursor-pointer transition-all active:scale-95"
              >
                <Home className="w-4 h-4 text-[var(--text-main)]" />
                <span>Home</span>
              </button>

              <button
                type="button"
                onClick={() => handleSendAction('back')}
                disabled={cmdLoading !== null}
                className="p-2 rounded-md bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border)] text-[var(--text-main)] text-xs font-semibold flex flex-col items-center gap-1 cursor-pointer transition-all active:scale-95"
              >
                <span className="text-xs font-bold text-[var(--text-dim)]">◁</span>
                <span>Back</span>
              </button>

              <button
                type="button"
                onClick={() => handleSendAction('wake')}
                disabled={cmdLoading !== null}
                className="p-2 rounded-md bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border)] text-[var(--text-main)] text-xs font-semibold flex flex-col items-center gap-1 cursor-pointer transition-all active:scale-95"
              >
                <Zap className="w-4 h-4 text-amber-400" />
                <span>Mở Sáng</span>
              </button>

              <button
                type="button"
                onClick={() => handleSendAction('power')}
                disabled={cmdLoading !== null}
                className="p-2 rounded-md bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border)] text-[var(--text-main)] text-xs font-semibold flex flex-col items-center gap-1 cursor-pointer transition-all active:scale-95"
              >
                <Power className="w-4 h-4 text-rose-400" />
                <span>Khóa/Bật</span>
              </button>

              <button
                type="button"
                onClick={() => handleSendAction('volume_up')}
                disabled={cmdLoading !== null}
                className="p-2 rounded-md bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border)] text-[var(--text-main)] text-xs font-semibold flex flex-col items-center gap-1 cursor-pointer transition-all active:scale-95"
              >
                <Volume2 className="w-4 h-4 text-[var(--text-main)]" />
                <span>Tăng Âm</span>
              </button>

              <button
                type="button"
                onClick={() => handleSendAction('volume_down')}
                disabled={cmdLoading !== null}
                className="p-2 rounded-md bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border)] text-[var(--text-main)] text-xs font-semibold flex flex-col items-center gap-1 cursor-pointer transition-all active:scale-95"
              >
                <VolumeX className="w-4 h-4 text-[var(--text-dim)]" />
                <span>Giảm Âm</span>
              </button>
            </div>

            {/* Open Deep Link / URL in Device Browser */}
            <div className="space-y-1.5 pt-1">
              <label className="text-[10px] font-bold text-[var(--text-dim)] uppercase tracking-wider block">
                Mở Đường Dẫn Web / Deep-link trên điện thoại:
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={deepLinkUrl}
                  onChange={e => setDeepLinkUrl(e.target.value)}
                  placeholder="https://... hoặc vnd.youtube://..."
                  className="flex-1 px-3 py-2 bg-[var(--bg-elevated)] border border-white/15 rounded-md text-[var(--text-main)] font-mono text-xs focus:outline-none focus:border-[var(--border)]"
                />
                <button
                  type="button"
                  onClick={() => handleSendAction('open_url', deepLinkUrl)}
                  disabled={cmdLoading !== null || !selectedDevice}
                  className="px-4 py-2 bg-[var(--bg-elevated)] hover:bg-[var(--bg-elevated)] text-[var(--text-dim)] border border-[var(--border)] rounded-md text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all disabled:opacity-50"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Mở Ngay
                </button>
              </div>
            </div>

            {/* Screenshot Live Preview Modal/Card if captured */}
            {screenshotUrl && (
              <div className="mt-2 p-3 bg-[var(--bg-elevated)] border border-white/15 rounded-md space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-[var(--text-main)] flex items-center gap-1">
                    <Camera className="w-3.5 h-3.5" /> Ảnh chụp màn hình máy thật
                  </span>
                  <div className="flex items-center gap-2">
                    <a
                      href={screenshotUrl}
                      download={`screenshot-${selectedDevice?.serial}-${Date.now()}.png`}
                      className="px-2.5 py-1 text-[11px] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[var(--text-main)] rounded-lg flex items-center gap-1 transition-colors"
                    >
                      <Download className="w-3 h-3" /> Tải về
                    </a>
                    <button
                      type="button"
                      onClick={() => setScreenshotUrl(null)}
                      className="text-[var(--text-dim)] hover:text-[var(--text-main)] text-xs cursor-pointer"
                    >
                      ✕
                    </button>
                  </div>
                </div>
                <div className="max-h-56 overflow-hidden rounded-lg border border-[var(--border)] flex justify-center bg-black/80">
                  <img
                    src={screenshotUrl}
                    alt="Phone Screenshot"
                    className="max-h-56 object-contain rounded"
                  />
                </div>
              </div>
            )}
          </div>

        </div>
      </div>
    </div>
  );
};
