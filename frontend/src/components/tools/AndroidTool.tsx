import React, { useState, useEffect } from 'react';
import {
  Smartphone,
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
    <div className="flex-1 flex flex-col space-y-4 w-full h-full min-h-0 overflow-hidden text-slate-200">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 shrink-0 bg-white/5 border border-white/10 p-3.5 rounded-2xl backdrop-blur-md">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500/20 to-teal-500/20 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shadow-[0_0_15px_rgba(16,185,129,0.2)]">
            <Smartphone className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold text-white tracking-wide">
                Android Wireless Debugging & Scrcpy Manager
              </h2>
              <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                ADB Studio
              </span>
            </div>
            <p className="text-[11px] text-slate-400">
              Kết nối gỡ lỗi không dây, chiếu màn hình và điều khiển điện thoại từ xa bằng Scrcpy.
            </p>
          </div>
        </div>

        {/* Global Status Pills & Actions */}
        <div className="flex items-center gap-2">
          {/* ADB badge */}
          <div
            className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg flex items-center gap-1.5 border ${
              adbInstalled
                ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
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
                ? 'bg-teal-500/10 text-teal-400 border-teal-500/30'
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
            className={`px-3 py-1.5 text-xs font-semibold rounded-xl border flex items-center gap-1.5 transition-all cursor-pointer ${
              autoRefresh
                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 shadow-[0_0_10px_rgba(16,185,129,0.2)]'
                : 'bg-white/5 text-slate-400 border-white/10 hover:text-white hover:bg-white/10'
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
            className="px-3 py-1.5 text-xs font-semibold rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Làm mới
          </button>

          {/* Guide toggle */}
          <button
            type="button"
            onClick={() => setShowGuide(!showGuide)}
            className="px-2.5 py-1.5 text-xs font-semibold rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 flex items-center gap-1 transition-all cursor-pointer"
            title="Xem hướng dẫn kết nối"
          >
            <Info className="w-3.5 h-3.5 text-teal-400" />
            Hướng dẫn
          </button>
        </div>
      </div>

      {/* Feedback Alert Toast */}
      {feedback && (
        <div
          className={`px-4 py-2.5 rounded-xl border text-xs font-medium flex items-center justify-between shrink-0 transition-all ${
            feedback.isError
              ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
              : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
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
        <div className="bg-[#0b0f19] border border-teal-500/30 p-4 rounded-2xl shrink-0 text-xs text-slate-300 space-y-2 relative">
          <div className="flex justify-between items-center text-teal-400 font-bold">
            <span className="flex items-center gap-1.5">
              <Zap className="w-4 h-4" /> Hướng dẫn kết nối Wireless Debugging trên Android 11+
            </span>
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="text-slate-400 hover:text-white text-xs cursor-pointer"
            >
              Đóng
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
            <div className="p-2.5 rounded-xl bg-white/5 border border-white/10">
              <div className="font-bold text-white mb-1">1. Bật Gỡ lỗi không dây</div>
              <p className="text-[11px] text-slate-400">
                Vào <span className="text-teal-300 font-mono">Cài đặt</span> → <span className="text-teal-300 font-mono">Tùy chọn nhà phát triển</span> → Bật mục <span className="text-teal-300 font-mono">Gỡ lỗi không dây (Wireless Debugging)</span>.
              </p>
            </div>
            <div className="p-2.5 rounded-xl bg-white/5 border border-white/10">
              <div className="font-bold text-white mb-1">2. Ghép nối (Pairing) lần đầu</div>
              <p className="text-[11px] text-slate-400">
                Nhấn vào <span className="text-teal-300 font-mono">Ghép nối thiết bị bằng mã ghép nối</span>. Nhập IP:Port và mã 6 số vào tab <b>Ghép nối (Pair)</b> bên dưới.
              </p>
            </div>
            <div className="p-2.5 rounded-xl bg-white/5 border border-white/10">
              <div className="font-bold text-white mb-1">3. Kết nối & Chiếu Scrcpy</div>
              <p className="text-[11px] text-slate-400">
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
          <div className="bg-[#070a12]/90 border border-white/10 rounded-2xl p-4 flex flex-col space-y-3 shrink-0">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Radio className="w-4 h-4 text-emerald-400" />
                <h3 className="text-xs font-bold text-white uppercase tracking-wider">
                  Thiết Bị Đang Kết Nối ({devices.length})
                </h3>
              </div>
              {selectedDevice?.is_wireless && (
                <span className="px-2 py-0.5 text-[10px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 rounded-full flex items-center gap-1">
                  <Wifi className="w-3 h-3" /> Wi-Fi Debugging
                </span>
              )}
            </div>

            {devices.length === 0 ? (
              <div className="p-6 text-center border border-dashed border-white/10 rounded-xl bg-white/[0.02]">
                <Smartphone className="w-8 h-8 mx-auto text-slate-500 mb-2 opacity-50" />
                <div className="text-xs font-semibold text-slate-300">Chưa có thiết bị nào kết nối</div>
                <p className="text-[11px] text-slate-500 mt-1 max-w-xs mx-auto">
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
                      className={`p-3 rounded-xl border transition-all cursor-pointer flex flex-col space-y-2 ${
                        isSelected
                          ? 'bg-gradient-to-r from-emerald-500/15 to-teal-500/15 border-emerald-500/50 shadow-[0_0_20px_rgba(16,185,129,0.15)]'
                          : 'bg-white/5 border-white/10 hover:border-white/20 hover:bg-white/[0.07]'
                      }`}
                    >
                      <div className="flex items-start justify-between">
                        <div className="flex items-center gap-2.5">
                          <div
                            className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                              dev.state === 'device'
                                ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                                : 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                            }`}
                          >
                            <Smartphone className="w-4 h-4" />
                          </div>
                          <div>
                            <div className="text-xs font-bold text-white flex items-center gap-1.5">
                              <span>{dev.market_name || dev.model || dev.serial}</span>
                              {dev.manufacturer && (
                                <span className="text-[10px] text-slate-400 font-normal">
                                  ({dev.manufacturer})
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] font-mono text-emerald-400/90 flex items-center gap-1">
                              {dev.is_wireless ? <Wifi className="w-3 h-3 text-teal-400" /> : null}
                              {dev.serial}
                            </div>
                          </div>
                        </div>

                        {/* Status Badge */}
                        <div className="flex flex-col items-end gap-1">
                          <span
                            className={`px-2 py-0.5 text-[10px] font-bold rounded-full border ${
                              dev.state === 'device'
                                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                                : 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                            }`}
                          >
                            {dev.state === 'device' ? 'ONLINE' : dev.state.toUpperCase()}
                          </span>

                          {dev.scrcpy_running && (
                            <span className="px-2 py-0.5 text-[9px] font-bold rounded-full bg-teal-500/20 text-teal-300 border border-teal-500/40 flex items-center gap-1 animate-pulse">
                              <Monitor className="w-2.5 h-2.5" /> Scrcpy Live
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Device Specs Pills */}
                      <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-white/5 text-[10px] text-slate-400">
                        {dev.android_version && (
                          <span className="bg-white/5 px-2 py-0.5 rounded border border-white/5">
                            Android {dev.android_version}
                          </span>
                        )}
                        {dev.battery_level !== undefined && dev.battery_level > 0 && (
                          <span className="bg-white/5 px-2 py-0.5 rounded border border-white/5 flex items-center gap-1 text-slate-300">
                            <BatteryCharging className="w-3 h-3 text-emerald-400" />
                            {dev.battery_level}%
                          </span>
                        )}
                        {dev.product && (
                          <span className="bg-white/5 px-2 py-0.5 rounded border border-white/5 font-mono">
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
          <div className="bg-[#070a12]/90 border border-white/10 rounded-2xl p-4 flex flex-col space-y-3 flex-1 min-h-[260px]">
            {/* Sub Tabs */}
            <div className="flex p-1 bg-black/40 rounded-xl border border-white/10 shrink-0">
              <button
                type="button"
                onClick={() => setActiveSubTab('connect')}
                className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                  activeSubTab === 'connect'
                    ? 'bg-gradient-to-r from-emerald-500 to-teal-600 text-white shadow-md'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Kết Nối (Connect)
              </button>
              <button
                type="button"
                onClick={() => setActiveSubTab('pair')}
                className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                  activeSubTab === 'pair'
                    ? 'bg-gradient-to-r from-emerald-500 to-teal-600 text-white shadow-md'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Ghép Đôi (Pair Code)
              </button>
              <button
                type="button"
                onClick={() => setActiveSubTab('tcpip')}
                className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                  activeSubTab === 'tcpip'
                    ? 'bg-gradient-to-r from-emerald-500 to-teal-600 text-white shadow-md'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                USB → Wi-Fi
              </button>
            </div>

            {/* Sub Tab: Connect */}
            {activeSubTab === 'connect' && (
              <form onSubmit={handleConnect} className="space-y-3 flex flex-col flex-1 justify-between">
                <div className="space-y-2">
                  <label className="text-[11px] font-bold text-slate-300 uppercase tracking-wider block">
                    Địa chỉ IP & Cổng (Wireless Debugging IP:Port)
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      value={connectAddress}
                      onChange={e => setConnectAddress(e.target.value)}
                      placeholder="vd: 192.168.0.148:37633"
                      className="w-full px-3.5 py-2.5 bg-black/50 border border-white/15 rounded-xl text-white font-mono text-xs focus:outline-none focus:border-emerald-500/60"
                    />
                    <Wifi className="w-4 h-4 text-emerald-400 absolute right-3 top-3 opacity-60" />
                  </div>
                  <p className="text-[10px] text-slate-500">
                    Nhập địa chỉ IP và Port hiển thị tại mục <b>Gỡ lỗi không dây</b> trên điện thoại.
                  </p>
                </div>

                <div className="flex gap-2 pt-2">
                  <button
                    type="submit"
                    disabled={actionLoading}
                    className="flex-1 py-2.5 px-4 text-xs font-bold rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white hover:brightness-110 active:scale-[0.99] transition-all cursor-pointer shadow-[0_4px_15px_rgba(16,185,129,0.3)] disabled:opacity-50 flex items-center justify-center gap-2"
                  >
                    <Wifi className="w-4 h-4" />
                    {actionLoading ? 'Đang kết nối...' : 'Kết Nối Ngay (adb connect)'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDisconnect()}
                    disabled={actionLoading}
                    className="py-2.5 px-3 text-xs font-semibold rounded-xl bg-white/5 hover:bg-rose-500/20 text-slate-300 hover:text-rose-300 border border-white/10 hover:border-rose-500/30 transition-all cursor-pointer"
                    title="Ngắt kết nối tất cả thiết bị"
                  >
                    Ngắt
                  </button>
                </div>
              </form>
            )}

            {/* Sub Tab: Pair */}
            {activeSubTab === 'pair' && (
              <form onSubmit={handlePair} className="space-y-3 flex flex-col flex-1 justify-between">
                <div className="space-y-2">
                  <div>
                    <label className="text-[11px] font-bold text-slate-300 uppercase tracking-wider block mb-1">
                      Địa chỉ ghép nối (Pairing IP:Port)
                    </label>
                    <input
                      type="text"
                      value={pairAddress}
                      onChange={e => setPairAddress(e.target.value)}
                      placeholder="vd: 192.168.0.148:38891"
                      className="w-full px-3.5 py-2 bg-black/50 border border-white/15 rounded-xl text-white font-mono text-xs focus:outline-none focus:border-teal-500/60"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-slate-300 uppercase tracking-wider block mb-1">
                      Mã ghép nối Wi-Fi (6 chữ số)
                    </label>
                    <input
                      type="text"
                      maxLength={6}
                      value={pairCode}
                      onChange={e => setPairCode(e.target.value)}
                      placeholder="vd: 849201"
                      className="w-full px-3.5 py-2 bg-black/50 border border-white/15 rounded-xl text-white font-mono text-xs tracking-widest text-center text-emerald-400 text-sm focus:outline-none focus:border-emerald-500/60"
                    />
                  </div>
                  <p className="text-[10px] text-slate-500">
                    Lấy IP & mã 6 số từ popup: <b>Ghép nối thiết bị bằng mã ghép nối</b>.
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={actionLoading}
                  className="w-full py-2.5 px-4 text-xs font-bold rounded-xl bg-gradient-to-r from-teal-500 to-emerald-600 text-white hover:brightness-110 active:scale-[0.99] transition-all cursor-pointer shadow-[0_4px_15px_rgba(20,184,166,0.3)] disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  <Check className="w-4 h-4" />
                  {actionLoading ? 'Đang ghép nối...' : 'Xác Nhận Ghép Đôi (adb pair)'}
                </button>
              </form>
            )}

            {/* Sub Tab: USB to Wi-Fi TCP/IP */}
            {activeSubTab === 'tcpip' && (
              <div className="space-y-3 flex flex-col flex-1 justify-between">
                <div className="space-y-2">
                  <div className="p-3 bg-white/5 rounded-xl border border-white/10 text-xs text-slate-300 space-y-1">
                    <div className="font-bold text-white flex items-center gap-1.5">
                      <Zap className="w-4 h-4 text-amber-400" /> Chuyển thiết bị USB sang Wi-Fi
                    </div>
                    <p className="text-[11px] text-slate-400">
                      Nếu điện thoại đang cắm cáp USB, bấm nút dưới để mở cổng TCP port 5555. Sau đó Ngài có thể rút cáp và kết nối qua địa chỉ IP của máy mà không cần ghép nối lại.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleTcpip}
                  disabled={actionLoading || !selectedSerial}
                  className="w-full py-2.5 px-4 text-xs font-bold rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 text-white hover:brightness-110 active:scale-[0.99] transition-all cursor-pointer shadow-[0_4px_15px_rgba(245,158,11,0.3)] disabled:opacity-50 flex items-center justify-center gap-2"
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
          <div className="bg-[#070a12]/90 border border-white/10 rounded-2xl p-4 flex flex-col space-y-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-teal-500/20 text-teal-400 border border-teal-500/30 flex items-center justify-center">
                  <Monitor className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-xs font-bold text-white uppercase tracking-wider">
                    Scrcpy Screen Mirroring
                  </h3>
                  <p className="text-[10px] text-slate-400">
                    Chiếu màn hình độ trễ cực thấp (&lt; 30ms) và điều khiển điện thoại bằng chuột/phím
                  </p>
                </div>
              </div>

              {selectedDevice && (
                <div className="text-right">
                  <div className="text-[11px] font-bold text-emerald-400 font-mono">
                    {selectedDevice.serial}
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {selectedDevice.market_name || selectedDevice.model || 'Target Device'}
                  </div>
                </div>
              )}
            </div>

            {/* Launch / Stop Main Action Button */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={handleLaunchScrcpy}
                disabled={scrcpyStarting || !selectedDevice}
                className={`py-3.5 px-5 rounded-2xl text-xs font-extrabold flex items-center justify-center gap-2.5 transition-all cursor-pointer shadow-lg active:scale-[0.98] ${
                  selectedDevice?.scrcpy_running
                    ? 'bg-gradient-to-r from-teal-500 to-emerald-600 text-white shadow-emerald-500/25 ring-2 ring-emerald-400/50'
                    : 'bg-gradient-to-r from-emerald-500 via-teal-500 to-cyan-500 text-white hover:brightness-110 shadow-emerald-500/30'
                } disabled:opacity-50`}
              >
                <Play className="w-4 h-4 fill-current" />
                <span>
                  {selectedDevice?.scrcpy_running
                    ? 'Mở Thêm / Tải lại Scrcpy'
                    : 'Mở Màn Hình (Launch Scrcpy)'}
                </span>
              </button>

              <button
                type="button"
                onClick={handleStopScrcpy}
                disabled={scrcpyStarting || !selectedDevice}
                className="py-3.5 px-5 rounded-2xl text-xs font-bold bg-white/5 hover:bg-rose-500/20 text-slate-300 hover:text-rose-300 border border-white/10 hover:border-rose-500/40 flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50 active:scale-[0.98]"
              >
                <Square className="w-4 h-4 fill-current text-rose-400" />
                <span>Dừng / Đóng Cửa Sổ Scrcpy</span>
              </button>
            </div>

            {/* Scrcpy Options Grid */}
            <div className="bg-black/30 border border-white/10 rounded-xl p-3 space-y-2.5">
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                <Sliders className="w-3.5 h-3.5 text-teal-400" /> Tùy chọn cấu hình Scrcpy nâng cao
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                {/* Switch: Turn screen off */}
                <label className="flex items-center justify-between p-2 rounded-lg bg-white/5 border border-white/5 hover:bg-white/[0.08] cursor-pointer">
                  <span className="text-[11px] text-slate-300">Tắt màn hình điện thoại (-S)</span>
                  <input
                    type="checkbox"
                    checked={turnScreenOff}
                    onChange={e => setTurnScreenOff(e.target.checked)}
                    className="accent-emerald-500 w-4 h-4 cursor-pointer"
                  />
                </label>

                {/* Switch: Stay awake */}
                <label className="flex items-center justify-between p-2 rounded-lg bg-white/5 border border-white/5 hover:bg-white/[0.08] cursor-pointer">
                  <span className="text-[11px] text-slate-300">Giữ máy luôn sáng (-w)</span>
                  <input
                    type="checkbox"
                    checked={stayAwake}
                    onChange={e => setStayAwake(e.target.checked)}
                    className="accent-emerald-500 w-4 h-4 cursor-pointer"
                  />
                </label>

                {/* Switch: No Audio */}
                <label className="flex items-center justify-between p-2 rounded-lg bg-white/5 border border-white/5 hover:bg-white/[0.08] cursor-pointer">
                  <span className="text-[11px] text-slate-300">Tắt âm thanh (--no-audio)</span>
                  <input
                    type="checkbox"
                    checked={noAudio}
                    onChange={e => setNoAudio(e.target.checked)}
                    className="accent-emerald-500 w-4 h-4 cursor-pointer"
                  />
                </label>

                {/* Switch: Always on top */}
                <label className="flex items-center justify-between p-2 rounded-lg bg-white/5 border border-white/5 hover:bg-white/[0.08] cursor-pointer">
                  <span className="text-[11px] text-slate-300">Ghim lên trên cùng</span>
                  <input
                    type="checkbox"
                    checked={alwaysOnTop}
                    onChange={e => setAlwaysOnTop(e.target.checked)}
                    className="accent-emerald-500 w-4 h-4 cursor-pointer"
                  />
                </label>
              </div>

              {/* Bitrate & Resolution selectors */}
              <div className="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="text-[10px] text-slate-400 uppercase font-semibold block mb-1">
                    Chất lượng Bitrate
                  </label>
                  <select
                    value={bitRate}
                    onChange={e => setBitRate(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-black/60 border border-white/15 rounded-lg text-xs text-white focus:outline-none"
                  >
                    <option value="4M">4 Mbps (Tối ưu mạng yếu)</option>
                    <option value="8M">8 Mbps (Mặc định - Mượt mà)</option>
                    <option value="16M">16 Mbps (Rõ nét cao)</option>
                  </select>
                </div>

                <div>
                  <label className="text-[10px] text-slate-400 uppercase font-semibold block mb-1">
                    Độ phân giải tối đa
                  </label>
                  <select
                    value={maxSize}
                    onChange={e => setMaxSize(Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 bg-black/60 border border-white/15 rounded-lg text-xs text-white focus:outline-none"
                  >
                    <option value="0">Nguyên bản (Màn hình gốc)</option>
                    <option value="1080">1080p Max</option>
                    <option value="720">720p Max (Cực nhẹ)</option>
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* Card 4: Quick Actions & Hardware Controls */}
          <div className="bg-[#070a12]/90 border border-white/10 rounded-2xl p-4 flex flex-col space-y-3 flex-1">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Zap className="w-4 h-4 text-amber-400" />
                <h3 className="text-xs font-bold text-white uppercase tracking-wider">
                  Thao Tác Nhanh (Remote ADB Controls)
                </h3>
              </div>
              <button
                type="button"
                onClick={handleCaptureScreenshot}
                disabled={screenshotLoading || !selectedDevice}
                className="px-2.5 py-1 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer transition-all disabled:opacity-50"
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
                className="p-2 rounded-xl bg-white/5 hover:bg-white/15 border border-white/10 text-white text-xs font-semibold flex flex-col items-center gap-1 cursor-pointer transition-all active:scale-95"
              >
                <div className="w-4 h-4 rounded-full border-2 border-emerald-400 flex items-center justify-center text-[8px]" />
                <span>Home</span>
              </button>

              <button
                type="button"
                onClick={() => handleSendAction('back')}
                disabled={cmdLoading !== null}
                className="p-2 rounded-xl bg-white/5 hover:bg-white/15 border border-white/10 text-white text-xs font-semibold flex flex-col items-center gap-1 cursor-pointer transition-all active:scale-95"
              >
                <span className="text-xs font-bold text-teal-400">◁</span>
                <span>Back</span>
              </button>

              <button
                type="button"
                onClick={() => handleSendAction('wake')}
                disabled={cmdLoading !== null}
                className="p-2 rounded-xl bg-white/5 hover:bg-white/15 border border-white/10 text-white text-xs font-semibold flex flex-col items-center gap-1 cursor-pointer transition-all active:scale-95"
              >
                <Zap className="w-4 h-4 text-amber-400" />
                <span>Mở Sáng</span>
              </button>

              <button
                type="button"
                onClick={() => handleSendAction('power')}
                disabled={cmdLoading !== null}
                className="p-2 rounded-xl bg-white/5 hover:bg-white/15 border border-white/10 text-white text-xs font-semibold flex flex-col items-center gap-1 cursor-pointer transition-all active:scale-95"
              >
                <Power className="w-4 h-4 text-rose-400" />
                <span>Khóa/Bật</span>
              </button>

              <button
                type="button"
                onClick={() => handleSendAction('volume_up')}
                disabled={cmdLoading !== null}
                className="p-2 rounded-xl bg-white/5 hover:bg-white/15 border border-white/10 text-white text-xs font-semibold flex flex-col items-center gap-1 cursor-pointer transition-all active:scale-95"
              >
                <Volume2 className="w-4 h-4 text-cyan-400" />
                <span>Tăng Âm</span>
              </button>

              <button
                type="button"
                onClick={() => handleSendAction('volume_down')}
                disabled={cmdLoading !== null}
                className="p-2 rounded-xl bg-white/5 hover:bg-white/15 border border-white/10 text-white text-xs font-semibold flex flex-col items-center gap-1 cursor-pointer transition-all active:scale-95"
              >
                <VolumeX className="w-4 h-4 text-slate-400" />
                <span>Giảm Âm</span>
              </button>
            </div>

            {/* Open Deep Link / URL in Device Browser */}
            <div className="space-y-1.5 pt-1">
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                Mở Đường Dẫn Web / Deep-link trên điện thoại:
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={deepLinkUrl}
                  onChange={e => setDeepLinkUrl(e.target.value)}
                  placeholder="https://... hoặc vnd.youtube://..."
                  className="flex-1 px-3 py-2 bg-black/50 border border-white/15 rounded-xl text-white font-mono text-xs focus:outline-none focus:border-teal-500/60"
                />
                <button
                  type="button"
                  onClick={() => handleSendAction('open_url', deepLinkUrl)}
                  disabled={cmdLoading !== null || !selectedDevice}
                  className="px-4 py-2 bg-teal-500/20 hover:bg-teal-500/30 text-teal-300 border border-teal-500/40 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all disabled:opacity-50"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Mở Ngay
                </button>
              </div>
            </div>

            {/* Screenshot Live Preview Modal/Card if captured */}
            {screenshotUrl && (
              <div className="mt-2 p-3 bg-black/60 border border-white/15 rounded-xl space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-emerald-400 flex items-center gap-1">
                    <Camera className="w-3.5 h-3.5" /> Ảnh chụp màn hình máy thật
                  </span>
                  <div className="flex items-center gap-2">
                    <a
                      href={screenshotUrl}
                      download={`screenshot-${selectedDevice?.serial}-${Date.now()}.png`}
                      className="px-2.5 py-1 text-[11px] bg-white/10 hover:bg-white/20 text-white rounded-lg flex items-center gap-1 transition-colors"
                    >
                      <Download className="w-3 h-3" /> Tải về
                    </a>
                    <button
                      type="button"
                      onClick={() => setScreenshotUrl(null)}
                      className="text-slate-400 hover:text-white text-xs cursor-pointer"
                    >
                      ✕
                    </button>
                  </div>
                </div>
                <div className="max-h-56 overflow-hidden rounded-lg border border-white/10 flex justify-center bg-black/80">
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
