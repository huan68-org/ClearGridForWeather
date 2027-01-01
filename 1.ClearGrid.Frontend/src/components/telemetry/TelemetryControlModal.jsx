import React, { useEffect, useState } from 'react';
import {
    Activity,
    AlertTriangle,
    CheckCircle2,
    Clock,
    CloudLightning,
    CloudRain,
    Radio,
    RotateCcw,
    Send,
    Sliders,
    X
} from 'lucide-react';
import {
    formatFullDateTime,
    getTelemetryStatusMeta,
    ingestManualWeatherApi,
    resetWeatherSessionApi,
    syncOpenMeteoApi
} from '../../services/apiClient';

const PRESETS = [
    { label: 'Mưa nhẹ (22)', value: 22, tone: 'slate' },
    { label: 'Mưa lớn (85)', value: 85, tone: 'cyan' },
    { label: 'Spike (+215)', value: 215, tone: 'amber' },
    { label: 'Âm (-15)', value: -15, tone: 'red' },
    { label: 'Vượt trần (+345)', value: 345, tone: 'red' }
];

export default function TelemetryControlModal({
    isOpen,
    onClose,
    stations = [],
    autoStreamEnabled = false,
    onToggleAutoStream,
    onTelemetryUpdated
}) {
    const [activeTab, setActiveTab] = useState('sandbox');
    const [selectedCode, setSelectedCode] = useState('ST03');
    const [rawInput, setRawInput] = useState('85');
    const [tempInput, setTempInput] = useState('27.5');
    const [clockNow, setClockNow] = useState(() => formatFullDateTime());
    const [submitting, setSubmitting] = useState(false);
    const [errorMsg, setErrorMsg] = useState('');
    const [feedback, setFeedback] = useState(null);
    const [syncSummary, setSyncSummary] = useState(null);

    const statusMeta = getTelemetryStatusMeta();
    const availableStations = stations.length > 0 ? stations : [{ stationCode: 'ST03', name: 'Đường Nguyễn Khang (Cầu 361)' }];
    const effectiveCode = availableStations.some((s) => s.stationCode === selectedCode)
        ? selectedCode
        : availableStations[0].stationCode;

    // Cập nhật đồng hồ thời gian thực mỗi giây khi modal mở
    useEffect(() => {
        if (!isOpen) return;
        const timer = setInterval(() => {
            setClockNow(formatFullDateTime());
        }, 1000);
        return () => clearInterval(timer);
    }, [isOpen]);

    // Hỗ trợ phím Escape đóng modal
    useEffect(() => {
        if (!isOpen) return;
        const handleKey = (e) => {
            if (e.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', handleKey);
        return () => window.removeEventListener('keydown', handleKey);
    }, [isOpen, onClose]);

    if (!isOpen) return null;

    const handleManualIngest = async (valOverride = null) => {
        const val = valOverride !== null ? Number(valOverride) : Number(rawInput);
        if (!Number.isFinite(val)) {
            setErrorMsg('Vui lòng nhập giá trị lượng mưa hợp lệ (mm/h).');
            return;
        }
        setSubmitting(true);
        setErrorMsg('');
        setFeedback(null);
        try {
            const { record, source } = await ingestManualWeatherApi({
                stationCode: effectiveCode,
                rawRainfall: val,
                temperature: Number(tempInput) || 27.5,
                timestamp: new Date()
            });
            setFeedback({
                type: 'single',
                record,
                source
            });
            onTelemetryUpdated?.(effectiveCode);
        } catch (err) {
            setErrorMsg(err.message || 'Không thể nạp dữ liệu cảm biến ảo.');
        } finally {
            setSubmitting(false);
        }
    };

    const handleFlatlineTest = async () => {
        setSubmitting(true);
        setErrorMsg('');
        setFeedback(null);
        try {
            let lastResult = null;
            const now = Date.now();
            for (let i = 0; i < 4; i++) {
                lastResult = await ingestManualWeatherApi({
                    stationCode: effectiveCode,
                    rawRainfall: 42.0,
                    temperature: Number(tempInput) || 27.5,
                    timestamp: new Date(now + i * 1000)
                });
            }
            if (lastResult) {
                setRawInput('42');
                setFeedback({
                    type: 'flatline',
                    record: lastResult.record,
                    source: lastResult.source
                });
                onTelemetryUpdated?.(effectiveCode);
            }
        } catch (err) {
            setErrorMsg(err.message || 'Không thể chạy kiểm thử Flatline.');
        } finally {
            setSubmitting(false);
        }
    };

    const handleOpenMeteoSync = async (mode) => {
        setSubmitting(true);
        setErrorMsg('');
        setSyncSummary(null);
        try {
            const result = await syncOpenMeteoApi(mode);
            setSyncSummary(result);
            onTelemetryUpdated?.(effectiveCode);
        } catch (err) {
            setErrorMsg(err.message || 'Không thể đồng bộ dữ liệu từ Open-Meteo.');
        } finally {
            setSubmitting(false);
        }
    };

    const handleResetSession = async () => {
        setSubmitting(true);
        setErrorMsg('');
        setFeedback(null);
        setSyncSummary(null);
        try {
            await resetWeatherSessionApi();
            onTelemetryUpdated?.(effectiveCode);
        } catch (err) {
            setErrorMsg(err.message || 'Không thể reset phiên đo.');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div
            className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={(e) => {
                if (e.target === e.currentTarget) onClose();
            }}
        >
            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="telemetry-modal-title"
                className="w-full max-w-2xl bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
            >
                {/* Header */}
                <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between bg-slate-900/95">
                    <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
                            <Radio className="w-5 h-5" />
                        </div>
                        <div>
                            <h2 id="telemetry-modal-title" className="text-base font-bold text-slate-100">
                                Cảm biến Ảo & Dữ liệu Thực (Open-Meteo + Fault Sandbox)
                            </h2>
                            <div className="flex items-center gap-3 text-[11px] text-slate-400 mt-0.5">
                                <span className="inline-flex items-center gap-1 tabular-nums text-cyan-300 font-mono">
                                    <Clock className="w-3 h-3" /> {clockNow}
                                </span>
                                <span>
                                    Trạng thái: <strong className="text-slate-200">{statusMeta.mode}</strong>
                                </span>
                            </div>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Đóng hộp thoại cảm biến ảo"
                        className="p-2 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>

                {/* Tabs */}
                <div className="px-5 pt-3 border-b border-slate-800 flex items-center gap-2 bg-slate-900/70">
                    <button
                        type="button"
                        onClick={() => setActiveTab('sandbox')}
                        className={`px-3.5 py-2 text-xs font-semibold rounded-t-lg border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
                            activeTab === 'sandbox'
                                ? 'border-cyan-400 text-cyan-300 bg-slate-800/60'
                                : 'border-transparent text-slate-400 hover:text-slate-200'
                        }`}
                    >
                        <Sliders className="w-3.5 h-3.5" /> Kiểm thử Thủ công (Judge Sandbox)
                    </button>
                    <button
                        type="button"
                        onClick={() => setActiveTab('openmeteo')}
                        className={`px-3.5 py-2 text-xs font-semibold rounded-t-lg border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
                            activeTab === 'openmeteo'
                                ? 'border-emerald-400 text-emerald-300 bg-slate-800/60'
                                : 'border-transparent text-slate-400 hover:text-slate-200'
                        }`}
                    >
                        <CloudRain className="w-3.5 h-3.5" /> Open-Meteo Hà Nội & Bão Yagi
                    </button>
                    <button
                        type="button"
                        onClick={() => setActiveTab('stream')}
                        className={`px-3.5 py-2 text-xs font-semibold rounded-t-lg border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
                            activeTab === 'stream'
                                ? 'border-amber-400 text-amber-300 bg-slate-800/60'
                                : 'border-transparent text-slate-400 hover:text-slate-200'
                        }`}
                    >
                        <Activity className="w-3.5 h-3.5" /> Auto-Stream & Phiên đo
                    </button>
                </div>

                {/* Body */}
                <div className="p-5 overflow-y-auto space-y-4">
                    {errorMsg && (
                        <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300 flex items-center gap-2">
                            <AlertTriangle className="w-4 h-4 shrink-0" />
                            <span>{errorMsg}</span>
                        </div>
                    )}

                    {activeTab === 'sandbox' && (
                        <div className="space-y-4">
                            <p className="text-xs text-slate-400 leading-relaxed">
                                Nhập trực tiếp thông số lượng mưa giả lập (hoặc bơm nhiễu Spike / Âm / Vượt trần / Flatline) vào một trạm với mốc thời gian thực để kiểm chứng tức thì 4 luật lọc của hệ thống.
                            </p>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <div className="sm:col-span-2">
                                    <label htmlFor="sandbox-station" className="block text-[11px] font-semibold text-slate-300 mb-1.5">
                                        Trạm tiếp nhận Telemetry
                                    </label>
                                    <select
                                        id="sandbox-station"
                                        value={effectiveCode}
                                        onChange={(e) => setSelectedCode(e.target.value)}
                                        className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-cyan-500"
                                    >
                                        {availableStations.map((st) => (
                                            <option key={st.stationCode} value={st.stationCode}>
                                                {st.stationCode} — {st.name}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label htmlFor="sandbox-temp" className="block text-[11px] font-semibold text-slate-300 mb-1.5">
                                        Nhiệt độ (°C)
                                    </label>
                                    <input
                                        id="sandbox-temp"
                                        type="number"
                                        step="0.1"
                                        value={tempInput}
                                        onChange={(e) => setTempInput(e.target.value)}
                                        className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100 tabular-nums focus:outline-none focus:border-cyan-500"
                                    />
                                </div>
                            </div>

                            <div>
                                <label htmlFor="sandbox-rain" className="block text-[11px] font-semibold text-slate-300 mb-1.5">
                                    Lượng mưa thô bơm vào trạm (mm/h)
                                </label>
                                <div className="flex flex-col sm:flex-row gap-2">
                                    <input
                                        id="sandbox-rain"
                                        type="number"
                                        step="0.1"
                                        value={rawInput}
                                        onChange={(e) => setRawInput(e.target.value)}
                                        placeholder="VD: 85 hoặc 215 để test Spike..."
                                        className="flex-1 px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm font-mono text-slate-100 tabular-nums focus:outline-none focus:border-cyan-500"
                                    />
                                    <button
                                        type="button"
                                        disabled={submitting}
                                        onClick={() => handleManualIngest(null)}
                                        className="px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-xs font-semibold text-white flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                                    >
                                        <Send className="w-3.5 h-3.5" />
                                        {submitting ? 'Đang xử lý...' : 'Nạp & Kiểm định 4 Luật'}
                                    </button>
                                </div>
                            </div>

                            <div>
                                <div className="text-[11px] font-semibold text-slate-400 mb-2">
                                    Bơm nhanh kịch bản lỗi phần cứng cho Giám khảo:
                                </div>
                                <div className="flex flex-wrap gap-2">
                                    {PRESETS.map((p) => {
                                        const colorCls =
                                            p.tone === 'red'
                                                ? 'border-red-500/30 bg-red-500/10 text-red-300 hover:bg-red-500/20'
                                                : p.tone === 'amber'
                                                    ? 'border-amber-500/30 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20'
                                                    : p.tone === 'cyan'
                                                        ? 'border-cyan-500/30 bg-cyan-500/10 text-cyan-300 hover:bg-cyan-500/20'
                                                        : 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700';
                                        return (
                                            <button
                                                key={p.label}
                                                type="button"
                                                disabled={submitting}
                                                onClick={() => {
                                                    setRawInput(String(p.value));
                                                    handleManualIngest(p.value);
                                                }}
                                                className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${colorCls}`}
                                            >
                                                {p.label}
                                            </button>
                                        );
                                    })}
                                    <button
                                        type="button"
                                        disabled={submitting}
                                        onClick={handleFlatlineTest}
                                        className="px-2.5 py-1.5 rounded-lg border border-purple-500/30 bg-purple-500/10 text-purple-300 hover:bg-purple-500/20 text-xs font-semibold transition-colors cursor-pointer"
                                    >
                                        4× Flatline (42.0)
                                    </button>
                                </div>
                            </div>

                            {feedback?.record && (
                                <div
                                    className={`p-3.5 rounded-xl border text-xs space-y-1.5 ${
                                        feedback.record.isAnomaly
                                            ? 'bg-amber-500/10 border-amber-500/35 text-amber-100'
                                            : 'bg-emerald-500/10 border-emerald-500/35 text-emerald-100'
                                    }`}
                                >
                                    <div className="flex items-center justify-between font-semibold">
                                        <span className="flex items-center gap-1.5">
                                            {feedback.record.isAnomaly ? (
                                                <AlertTriangle className="w-4 h-4 text-amber-400" />
                                            ) : (
                                                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                                            )}
                                            {feedback.record.isAnomaly
                                                ? `Đã bắt lỗi: ${feedback.record.anomalyType}`
                                                : 'Dữ liệu sạch hợp lệ (Pass 4 Luật)'}
                                        </span>
                                        <span className="font-mono tabular-nums text-[11px] opacity-80">
                                            {feedback.record.fullTimestamp}
                                        </span>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-4 text-[11px] tabular-nums">
                                        <span>
                                            Trạm: <strong>{feedback.record.stationCode}</strong>
                                        </span>
                                        <span>
                                            Thô (Raw): <strong className="text-red-300">{feedback.record.rawRainfall} mm/h</strong>
                                        </span>
                                        <span>
                                            Sau lọc (Clean): <strong className="text-emerald-300">{feedback.record.cleanedRainfall} mm/h</strong>
                                        </span>
                                    </div>
                                    {feedback.record.anomalyReason && (
                                        <div className="text-[11px] text-amber-200/90 pt-0.5">
                                            Lý do thuật toán: {feedback.record.anomalyReason}
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    )}

                    {activeTab === 'openmeteo' && (
                        <div className="space-y-4">
                            <p className="text-xs text-slate-400 leading-relaxed">
                                Kết nối trực tiếp tới nguồn khí tượng thực tế <strong>Open-Meteo</strong> cho tọa độ quận Cầu Giấy (21.0281°N, 105.8034°E) — không phụ thuộc phần cứng ngoài.
                            </p>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 space-y-3">
                                    <div className="flex items-center gap-2 text-emerald-400 font-semibold text-sm">
                                        <CloudRain className="w-4 h-4" /> Thời tiết Hà Nội Hiện tại
                                    </div>
                                    <p className="text-xs text-slate-400">
                                        Đồng bộ lượng mưa & nhiệt độ trực tiếp ngay thời điểm hiện tại cho 5 trạm đang hoạt động.
                                    </p>
                                    <button
                                        type="button"
                                        disabled={submitting}
                                        onClick={() => handleOpenMeteoSync('LIVE')}
                                        className="w-full py-2 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-xs font-semibold text-white transition-colors cursor-pointer"
                                    >
                                        {submitting ? 'Đang kết nối Open-Meteo...' : 'Đồng bộ Open-Meteo Hà Nội (LIVE)'}
                                    </button>
                                </div>

                                <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 space-y-3">
                                    <div className="flex items-center gap-2 text-cyan-400 font-semibold text-sm">
                                        <CloudLightning className="w-4 h-4" /> Lịch sử Siêu bão Yagi
                                    </div>
                                    <p className="text-xs text-slate-400">
                                        Nạp chuỗi 12 giờ đỉnh mưa lịch sử tại Hà Nội ngày <strong>07/09/2024</strong> từ Open-Meteo Archive để thử nghiệm ngập nặng.
                                    </p>
                                    <button
                                        type="button"
                                        disabled={submitting}
                                        onClick={() => handleOpenMeteoSync('YAGI_ARCHIVE')}
                                        className="w-full py-2 px-3 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-xs font-semibold text-white transition-colors cursor-pointer"
                                    >
                                        {submitting ? 'Đang tải dữ liệu Yagi...' : 'Tải kịch bản Siêu bão Yagi (07/09/2024)'}
                                    </button>
                                </div>
                            </div>

                            {syncSummary && (
                                <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/35 text-xs text-emerald-100 space-y-1">
                                    <div className="font-semibold flex items-center gap-1.5 text-emerald-300">
                                        <CheckCircle2 className="w-4 h-4" /> {syncSummary.label}
                                    </div>
                                    <div className="text-[11px] text-slate-200 tabular-nums">
                                        Đã đồng bộ <strong>{syncSummary.recordsIngested}</strong> bản ghi cho{' '}
                                        <strong>{syncSummary.stationsUpdated}</strong> trạm hoạt động | Mưa tham chiếu: <strong>{syncSummary.baseRain} mm</strong> | Nhiệt độ: <strong>{syncSummary.baseTemp}°C</strong>.
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                    {activeTab === 'stream' && (
                        <div className="space-y-4">
                            <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 flex items-center justify-between gap-4">
                                <div>
                                    <div className="text-sm font-semibold text-slate-100">
                                        Luồng Cảm biến Nền Tự động (Auto-Stream 5s)
                                    </div>
                                    <p className="text-xs text-slate-400 mt-1">
                                        Tự động đẩy dữ liệu lượng mưa biến thiên thời gian thực mỗi 5 giây khi bạn trình chiếu biểu đồ hoặc bản đồ.
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => onToggleAutoStream?.()}
                                    className={`px-4 py-2 rounded-lg text-xs font-semibold shrink-0 transition-colors cursor-pointer ${
                                        autoStreamEnabled
                                            ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                                            : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600'
                                    }`}
                                >
                                    {autoStreamEnabled ? 'Đang chạy Auto-Stream' : 'Bật Auto-Stream 5s'}
                                </button>
                            </div>

                            <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 flex items-center justify-between gap-4">
                                <div>
                                    <div className="text-sm font-semibold text-slate-100">
                                        Làm mới Phiên đo (Reset Telemetry)
                                    </div>
                                    <p className="text-xs text-slate-400 mt-1">
                                        Xoá các điểm đo sandbox đang lưu tạm để quay về trạng thái mặc định trước khi bắt đầu một phiên thí nghiệm hoặc xuất CSV mới.
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    disabled={submitting}
                                    onClick={handleResetSession}
                                    className="px-4 py-2 rounded-lg bg-red-500/15 hover:bg-red-500/25 border border-red-500/35 text-xs font-semibold text-red-300 flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
                                >
                                    <RotateCcw className="w-3.5 h-3.5" /> Reset Phiên đo
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
