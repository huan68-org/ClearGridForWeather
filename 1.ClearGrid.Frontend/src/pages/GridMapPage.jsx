import React, { useEffect, useMemo, useState } from 'react';
import { MapContainer, TileLayer, Rectangle, CircleMarker, Popup } from 'react-leaflet';
import {
    fetchGridAblation,
    fetchGridHistory,
    fetchGrids,
    fetchStations,
    runSimulationApi
} from '../services/apiClient';
import {
    CloudRain,
    Zap,
    ShieldAlert,
    CheckCircle2,
    AlertTriangle,
    Layers,
    Gauge,
    Droplets,
    Navigation,
    Database,
    Play,
    Pause,
    SkipBack,
    SkipForward,
    RotateCcw,
    ShieldCheck,
    ShieldOff,
    Route,
    Lock,
    Loader2
} from 'lucide-react';

const SCENARIO_META = [
    {
        id: 'NORMAL',
        shortLabel: 'Mưa nhỏ',
        title: '1. Chạy mưa nhỏ bình thường (Không nhiễu)',
        desc: 'Sinh mưa chuông nhỏ (~25 mm/h), toàn bộ các ô lưới thông thoáng.',
        icon: CloudRain,
        activeClass: 'border-emerald-500/60 bg-emerald-500/15 text-emerald-200 ring-1 ring-emerald-500/40',
        iconClass: 'text-emerald-400 bg-emerald-500/15'
    },
    {
        id: 'NOISY',
        shortLabel: 'Nhiễu 15%',
        title: '2. Tiêm 15% nhiễu cảm biến (Spike & OutOfRange)',
        desc: 'Bộ lọc 4 quy tắc cách ly mẫu lỗi, nội suy IDW chính xác và lưu DB.',
        icon: Zap,
        activeClass: 'border-amber-500/60 bg-amber-500/15 text-amber-200 ring-1 ring-amber-500/40',
        iconClass: 'text-amber-400 bg-amber-500/15'
    },
    {
        id: 'HEAVY_RAIN',
        shortLabel: 'Mưa lớn 95mm/h',
        title: '3. Mô phỏng mưa lớn gây ngập cục bộ Cầu Giấy',
        desc: 'Kiểm chứng cảnh báo ngập sâu & chỉ số rủi ro WTII theo địa hình.',
        icon: ShieldAlert,
        activeClass: 'border-rose-500/60 bg-rose-500/15 text-rose-200 ring-1 ring-rose-500/40',
        iconClass: 'text-rose-400 bg-rose-500/15'
    }
];

const BASEMAPS = {
    DARK: {
        label: 'Bản đồ tối',
        url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
        attribution: 'Tiles &copy; Esri &mdash; Source: Esri, DeLorme, NAVTEQ',
        darkFilter: true
    },
    STREET: {
        label: 'Đường phố',
        url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
        attribution: 'Tiles &copy; Esri &mdash; Source: Esri, DeLorme, NAVTEQ',
        darkFilter: false
    }
};

function getAlertStyle(level) {
    if (level === 'DANGER') {
        return {
            hex: '#EF4444',
            label: 'Nguy hiểm',
            badge: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
            bar: 'bg-rose-500',
            cell: 'bg-rose-500/20 border-rose-500/50 text-rose-200 hover:bg-rose-500/30'
        };
    }
    if (level === 'WARNING') {
        return {
            hex: '#F59E0B',
            label: 'Cảnh báo',
            badge: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
            bar: 'bg-amber-500',
            cell: 'bg-amber-500/20 border-amber-500/50 text-amber-200 hover:bg-amber-500/30'
        };
    }
    return {
        hex: '#10B981',
        label: 'An toàn',
        badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
        bar: 'bg-emerald-500',
        cell: 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200 hover:bg-emerald-500/25'
    };
}

export default function GridMapPage({ user }) {
    const isAdmin = user?.role === 'Admin';

    const [grids, setGrids] = useState([]);
    const [rawGrids, setRawGrids] = useState([]);
    const [stations, setStations] = useState([]);
    const [dataSource, setDataSource] = useState('api');

    const [scenario, setScenario] = useState('NOISY');
    const [resolution, setResolution] = useState('3x3'); // '3x3' | '4x4'
    const [loadedKey, setLoadedKey] = useState('');
    const [basemap, setBasemap] = useState('DARK');
    const [selectedGridCode, setSelectedGridCode] = useState('G05');

    // Ablation toggle: false = Đã lọc ClearGrid, true = Không lọc (Raw IDW)
    const [ablationRawMode, setAblationRawMode] = useState(false);

    // Simulation state
    const [simRunning, setSimRunning] = useState(false);
    const [simMessage, setSimMessage] = useState('');
    const [simError, setSimError] = useState('');

    // Timeline Replay state
    const [historyFrames, setHistoryFrames] = useState([]);
    const [replayIndex, setReplayIndex] = useState(null); // null = Live
    const [isPlaying, setIsPlaying] = useState(false);

    const requestKey = `${scenario}:${resolution}`;
    const loading = loadedKey !== requestKey;

    useEffect(() => {
        let active = true;
        Promise.all([fetchStations(), fetchGrids(scenario, resolution)]).then(
            async ([stRes, gridRes]) => {
                if (!active) return;
                setStations(stRes.data);
                setGrids(gridRes.grids);
                setDataSource(gridRes.source);

                const [ablationRes, historyRes] = await Promise.all([
                    fetchGridAblation(scenario, resolution, stRes.data, gridRes.grids),
                    fetchGridHistory(stRes.data, resolution, scenario)
                ]);
                if (!active) return;
                setRawGrids(ablationRes.rawGrids || []);
                setHistoryFrames(historyRes.frames || []);
                setLoadedKey(requestKey);
            }
        );
        return () => {
            active = false;
        };
    }, [scenario, resolution, requestKey]);

    // Tự động chạy Timeline Replay mỗi 1.1s khi bấm Play
    useEffect(() => {
        if (!isPlaying || historyFrames.length === 0) return;
        const timer = setInterval(() => {
            setReplayIndex((prev) => {
                const current = prev === null ? 0 : prev;
                if (current >= historyFrames.length - 1) {
                    setIsPlaying(false);
                    return current;
                }
                return current + 1;
            });
        }, 1100);
        return () => clearInterval(timer);
    }, [isPlaying, historyFrames.length]);

    const handleRunSimulation = async (mode) => {
        if (!isAdmin) return;
        setSimError('');
        setSimMessage('');
        setIsPlaying(false);
        setReplayIndex(null);
        setScenario(mode);
        setSimRunning(true);

        try {
            const simRes = await runSimulationApi(mode, resolution);
            setGrids(simRes.grids);
            setStations(simRes.stations);
            setDataSource(simRes.source);

            const [ablationRes, historyRes] = await Promise.all([
                fetchGridAblation(mode, resolution, simRes.stations, simRes.grids),
                fetchGridHistory(simRes.stations, resolution, mode)
            ]);
            setRawGrids(ablationRes.rawGrids || []);
            setHistoryFrames(historyRes.frames || []);
            setLoadedKey(`${mode}:${resolution}`);
            setSimMessage(
                `Đã chạy mô phỏng ${simRes.scenarioMode} (${simRes.source === 'api' ? 'ghi SQL Server' : 'Mock'}): ${simRes.stationsProcessed} trạm, phát hiện & cách ly ${simRes.anomaliesDetected} mẫu nhiễu.`
            );
        } catch (err) {
            setSimError(err.message || 'Không thể chạy kịch bản Simulator.');
        } finally {
            setSimRunning(false);
        }
    };

    const handleResolutionChange = (nextRes) => {
        setIsPlaying(false);
        setReplayIndex(null);
        setResolution(nextRes);
        setSelectedGridCode(nextRes === '4x4' ? 'G07' : 'G05');
    };

    const handleTogglePlay = () => {
        if (historyFrames.length === 0) return;
        if (replayIndex === null || replayIndex >= historyFrames.length - 1) {
            setReplayIndex(0);
            setIsPlaying(true);
        } else {
            setIsPlaying((p) => !p);
        }
    };

    const currentReplayFrame =
        replayIndex !== null && historyFrames[replayIndex] ? historyFrames[replayIndex] : null;

    const displayedGrids = useMemo(() => {
        if (currentReplayFrame) {
            return ablationRawMode
                ? currentReplayFrame.rawGrids || currentReplayFrame.grids
                : currentReplayFrame.grids;
        }
        return ablationRawMode && rawGrids.length > 0 ? rawGrids : grids;
    }, [currentReplayFrame, ablationRawMode, rawGrids, grids]);

    const displayedStations = currentReplayFrame?.stations || stations;

    // Đếm số ô bị báo động giả khi tắt bộ lọc (so sánh Raw vs Clean)
    const falseAlarmDiff = useMemo(() => {
        const cleanSource = currentReplayFrame ? currentReplayFrame.grids : grids;
        const rawSource = currentReplayFrame ? currentReplayFrame.rawGrids : rawGrids;
        if (!cleanSource?.length || !rawSource?.length) return 0;

        let count = 0;
        for (let i = 0; i < Math.min(cleanSource.length, rawSource.length); i++) {
            const c = cleanSource[i].alertLevel;
            const r = rawSource[i].alertLevel;
            if (r !== c && (r === 'DANGER' || r === 'WARNING')) {
                count++;
            }
        }
        return count;
    }, [currentReplayFrame, grids, rawGrids]);

    const stats = useMemo(() => {
        if (displayedGrids.length === 0) {
            return { safe: 0, warning: 0, danger: 0, maxGrid: null };
        }
        const safe = displayedGrids.filter((g) => g.alertLevel === 'SAFE').length;
        const warning = displayedGrids.filter((g) => g.alertLevel === 'WARNING').length;
        const danger = displayedGrids.filter((g) => g.alertLevel === 'DANGER').length;
        const maxGrid = displayedGrids.reduce(
            (best, curr) => (curr.wtiiScore > best.wtiiScore ? curr : best),
            displayedGrids[0]
        );
        return { safe, warning, danger, maxGrid };
    }, [displayedGrids]);

    const selectedGrid = useMemo(
        () =>
            displayedGrids.find((g) => g.gridCode === selectedGridCode) ||
            displayedGrids[0] ||
            null,
        [displayedGrids, selectedGridCode]
    );

    // Gợi ý lộ trình né ngập dựa trên các ô DANGER/WARNING & các ô SAFE lân cận
    const routeAdvice = useMemo(() => {
        if (displayedGrids.length === 0) return null;
        const dangerCells = displayedGrids.filter((g) => g.alertLevel === 'DANGER');
        const warningCells = displayedGrids.filter((g) => g.alertLevel === 'WARNING');
        const safeCells = displayedGrids.filter((g) => g.alertLevel === 'SAFE');

        if (dangerCells.length === 0 && warningCells.length === 0) {
            return {
                status: 'CLEAR',
                avoidText: 'Không có điểm ngập cục bộ',
                detourText: 'Toàn bộ các trục Hoàng Quốc Việt, Xuân Thủy, Cầu Giấy, Đường Láng lưu thông bình thường.'
            };
        }

        const avoidList = (dangerCells.length > 0 ? dangerCells : warningCells)
            .slice(0, 3)
            .map((c) => `${c.roadSegmentName} (${c.gridCode})`);
        const safeList = safeCells
            .slice(0, 3)
            .map((c) => `${c.roadSegmentName} (${c.gridCode})`);

        return {
            status: dangerCells.length > 0 ? 'DANGER' : 'WARNING',
            avoidText: `Né khu vực: ${avoidList.join(', ')}`,
            detourText:
                safeList.length > 0
                    ? `Đi vòng theo tuyến an toàn: ${safeList.join(' / ')}`
                    : 'Mưa lớn trên diện rộng toàn khu vực Cầu Giấy — hạn chế di chuyển qua vùng trũng và giảm tốc độ.'
        };
    }, [displayedGrids]);

    const activeScenarioMeta = SCENARIO_META.find((s) => s.id === scenario);
    const activeTile = BASEMAPS[basemap];
    const selectedStyle = getAlertStyle(selectedGrid?.alertLevel);
    const totalGridCount = displayedGrids.length || (resolution === '4x4' ? 16 : 9);

    return (
        <div className="space-y-5">
            {/* Top Grid Summary Strip */}
            <section aria-label="Thống kê trạng thái ô lưới" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-slate-900/90 border border-slate-800/90 p-4 rounded-2xl shadow-panel flex items-center justify-between gap-3">
                    <div>
                        <p className="text-xs text-slate-400">Ô lưới An toàn</p>
                        <p className="font-mono text-2xl font-bold text-emerald-400 mt-1 tabular-nums">
                            {stats.safe}{' '}
                            <span className="text-xs font-sans font-normal text-slate-400">/ {totalGridCount} ô</span>
                        </p>
                    </div>
                    <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                        <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
                    </div>
                </div>

                <div className="bg-slate-900/90 border border-slate-800/90 p-4 rounded-2xl shadow-panel flex items-center justify-between gap-3">
                    <div>
                        <p className="text-xs text-slate-400">Ô lưới Cảnh báo</p>
                        <p className="font-mono text-2xl font-bold text-amber-400 mt-1 tabular-nums">
                            {stats.warning}{' '}
                            <span className="text-xs font-sans font-normal text-slate-400">/ {totalGridCount} ô</span>
                        </p>
                    </div>
                    <div className="p-2.5 rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/20">
                        <AlertTriangle className="w-5 h-5" aria-hidden="true" />
                    </div>
                </div>

                <div className="bg-slate-900/90 border border-slate-800/90 p-4 rounded-2xl shadow-panel flex items-center justify-between gap-3">
                    <div>
                        <p className="text-xs text-slate-400">Ô lưới Nguy hiểm</p>
                        <p className="font-mono text-2xl font-bold text-rose-400 mt-1 tabular-nums">
                            {stats.danger}{' '}
                            <span className="text-xs font-sans font-normal text-slate-400">/ {totalGridCount} ô</span>
                        </p>
                    </div>
                    <div className="p-2.5 rounded-xl bg-rose-500/10 text-rose-400 border border-rose-500/20">
                        <ShieldAlert className="w-5 h-5" aria-hidden="true" />
                    </div>
                </div>

                <div className="bg-slate-900/90 border border-slate-800/90 p-4 rounded-2xl shadow-panel flex items-center justify-between gap-3">
                    <div className="min-w-0">
                        <p className="text-xs text-slate-400">Đỉnh rủi ro WTII</p>
                        <p className="font-mono text-2xl font-bold text-sky-400 mt-1 tabular-nums">
                            {stats.maxGrid ? stats.maxGrid.wtiiScore : '--'}
                            <span className="text-xs font-normal text-slate-400"> / 100</span>
                        </p>
                        <p className="text-[11px] text-slate-400 truncate">
                            {stats.maxGrid
                                ? `Tại ${stats.maxGrid.gridCode} (${stats.maxGrid.floodDepthMm} mm)`
                                : 'Đang tính toán IDW...'}
                        </p>
                    </div>
                    <div className="p-2.5 rounded-xl bg-sky-500/10 text-sky-400 border border-sky-500/20 shrink-0">
                        <Gauge className="w-5 h-5" aria-hidden="true" />
                    </div>
                </div>
            </section>

            {/* Ablation Warning Banner when viewing Unfiltered Raw IDW */}
            {ablationRawMode && (
                <div
                    role="status"
                    className="p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-200 flex flex-wrap items-center justify-between gap-3"
                >
                    <div className="flex items-center gap-2.5">
                        <ShieldOff className="w-4 h-4 text-rose-400 shrink-0" aria-hidden="true" />
                        <span>
                            <strong>Đang tắt bộ lọc ClearGrid (Raw IDW):</strong> Dữ liệu thô từ cảm biến lỗi đi thẳng vào phép nội suy!
                            {falseAlarmDiff > 0
                                ? ` Phát hiện ${falseAlarmDiff}/${totalGridCount} ô lưới bị BÁO ĐỘNG GIẢ sai thực tế.`
                                : ' Bật kịch bản "Nhiễu 15%" hoặc tua tới mốc có gai nhiễu (14:15 / 14:45) để thấy rõ sai lệch.'}
                        </span>
                    </div>
                    <button
                        type="button"
                        onClick={() => setAblationRawMode(false)}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold transition-colors"
                    >
                        Bật lại Bộ lọc ClearGrid
                    </button>
                </div>
            )}

            {/* Main Geospatial Workspace */}
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
                {/* Left Map + Timeline Replay Column */}
                <div className="xl:col-span-8 space-y-4">
                    <section className="bg-slate-900/90 border border-slate-800/90 rounded-2xl p-4 flex flex-col h-[540px] sm:h-[600px] shadow-panel">
                        <div className="flex flex-wrap items-center justify-between gap-2.5 mb-3">
                            <div className="flex flex-wrap items-center gap-2 min-w-0">
                                <h3 className="text-sm sm:text-base font-semibold text-white truncate">
                                    Bản đồ Lưới {resolution} ({totalGridCount} Ô IDW) · ĐH GTVT
                                </h3>
                                <span
                                    className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium border ${
                                        dataSource === 'api'
                                            ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                                            : 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                                    }`}
                                >
                                    <Database className="w-3 h-3" aria-hidden="true" />
                                    {dataSource === 'api' ? 'SQL Server' : 'Mock'}
                                </span>
                                {currentReplayFrame && (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-sky-500/20 text-sky-300 border border-sky-500/40">
                                        Replay {currentReplayFrame.timestamp}
                                    </span>
                                )}
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                                {/* Công tắc So sánh Không lọc vs Đã lọc ClearGrid */}
                                <div
                                    className="flex items-center gap-1 bg-slate-950 border border-slate-800 rounded-xl p-1"
                                    role="group"
                                    aria-label="Chế độ lọc dữ liệu"
                                >
                                    <button
                                        type="button"
                                        onClick={() => setAblationRawMode(false)}
                                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
                                            !ablationRawMode
                                                ? 'bg-emerald-600 text-white'
                                                : 'text-slate-400 hover:text-slate-200'
                                        }`}
                                    >
                                        <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                                        Đã lọc ClearGrid
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setAblationRawMode(true)}
                                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
                                            ablationRawMode
                                                ? 'bg-rose-600 text-white'
                                                : 'text-slate-400 hover:text-slate-200'
                                        }`}
                                    >
                                        <ShieldOff className="w-3.5 h-3.5" aria-hidden="true" />
                                        Không lọc (Raw)
                                    </button>
                                </div>

                                {/* Chuyển lưới 3x3 <-> 4x4 */}
                                <div
                                    className="flex items-center gap-1 bg-slate-950 border border-slate-800 rounded-xl p-1"
                                    role="group"
                                    aria-label="Chọn mật độ lưới"
                                >
                                    {['3x3', '4x4'].map((res) => (
                                        <button
                                            key={res}
                                            type="button"
                                            onClick={() => handleResolutionChange(res)}
                                            className={`px-2.5 py-1 rounded-lg text-xs font-mono font-semibold transition-colors ${
                                                resolution === res
                                                    ? 'bg-sky-600 text-white'
                                                    : 'text-slate-400 hover:text-slate-200'
                                            }`}
                                        >
                                            {res}
                                        </button>
                                    ))}
                                </div>

                                {/* Basemap Switcher */}
                                <div
                                    className="flex items-center gap-1 bg-slate-950 border border-slate-800 rounded-xl p-1"
                                    role="group"
                                    aria-label="Chọn lớp nền bản đồ"
                                >
                                    <Layers className="w-3.5 h-3.5 text-slate-400 ml-1.5 mr-0.5" aria-hidden="true" />
                                    {Object.entries(BASEMAPS).map(([key, cfg]) => (
                                        <button
                                            key={key}
                                            type="button"
                                            onClick={() => setBasemap(key)}
                                            className={`px-2 py-1 rounded-lg text-xs font-medium transition-colors ${
                                                basemap === key
                                                    ? 'bg-sky-600 text-white'
                                                    : 'text-slate-400 hover:text-slate-200'
                                            }`}
                                        >
                                            {cfg.label}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </div>

                        <div
                            className={`relative flex-1 rounded-xl overflow-hidden border border-slate-800 ${
                                activeTile.darkFilter ? 'map-basemap-dark' : ''
                            }`}
                        >
                            <MapContainer center={[21.03, 105.802]} zoom={14} scrollWheelZoom={true}>
                                <TileLayer attribution={activeTile.attribution} url={activeTile.url} />

                                {displayedGrids.map((g) => {
                                    const style = getAlertStyle(g.alertLevel);
                                    const isSelected = g.gridCode === selectedGridCode;
                                    return (
                                        <Rectangle
                                            key={`${resolution}-${g.gridCode}`}
                                            bounds={g.bounds}
                                            eventHandlers={{
                                                click: () => setSelectedGridCode(g.gridCode)
                                            }}
                                            pathOptions={{
                                                color: isSelected ? '#F8FAFC' : style.hex,
                                                fillColor: style.hex,
                                                weight: isSelected ? 3 : 1.75,
                                                fillOpacity: isSelected ? 0.48 : 0.28
                                            }}
                                        >
                                            <Popup>
                                                <div className="text-xs space-y-1.5 min-w-[210px]">
                                                    <div className="flex items-center justify-between gap-2">
                                                        <span className="font-mono font-bold text-sky-300">
                                                            {g.gridCode}
                                                        </span>
                                                        <span className="font-semibold text-slate-100">
                                                            {style.label}
                                                        </span>
                                                    </div>
                                                    <p className="font-semibold text-sm text-white">
                                                        {g.roadSegmentName}
                                                    </p>
                                                    <div className="grid grid-cols-2 gap-1.5 pt-1 text-[11px] font-mono">
                                                        <div className="bg-slate-800/80 rounded px-2 py-1">
                                                            <span className="text-slate-400 block font-sans">Mưa IDW</span>
                                                            <span className="text-sky-300 font-semibold">
                                                                {g.interpolatedRain} mm/h
                                                            </span>
                                                        </div>
                                                        <div className="bg-slate-800/80 rounded px-2 py-1">
                                                            <span className="text-slate-400 block font-sans">Độ ngập</span>
                                                            <span className="text-amber-300 font-semibold">
                                                                {g.floodDepthMm} mm
                                                            </span>
                                                        </div>
                                                    </div>
                                                    <p className="text-[11px] text-slate-300">
                                                        Chỉ số WTII: <b className="text-white">{g.wtiiScore} / 100</b>
                                                    </p>
                                                    <p className="text-[11px] font-medium text-rose-300 pt-0.5">
                                                        {g.recommendation}
                                                    </p>
                                                </div>
                                            </Popup>
                                        </Rectangle>
                                    );
                                })}

                                {displayedStations.map((st) => (
                                    <CircleMarker
                                        key={st.id}
                                        center={[st.latitude, st.longitude]}
                                        radius={st.hasAnomaly ? 9 : 7}
                                        pathOptions={{
                                            color: st.hasAnomaly ? '#FDA4AF' : '#E0F2FE',
                                            weight: 2,
                                            fillColor: !st.isActive
                                                ? '#64748B'
                                                : st.hasAnomaly
                                                    ? '#EF4444'
                                                    : '#0EA5E9',
                                            fillOpacity: 0.95
                                        }}
                                    >
                                        <Popup>
                                            <div className="text-xs space-y-1 min-w-[200px]">
                                                <p className="font-bold text-white">
                                                    <span className="font-mono text-sky-300">{st.stationCode}</span> —{' '}
                                                    {st.name}
                                                </p>
                                                <p className="text-slate-300 font-mono">
                                                    Mưa thô: <span className="text-rose-300">{st.lastRawRain} mm/h</span>
                                                </p>
                                                <p className="text-slate-300 font-mono">
                                                    Sau lọc: <span className="text-emerald-300">{st.lastCleanRain} mm/h</span>
                                                </p>
                                                <p
                                                    className={`font-semibold pt-1 ${
                                                        st.hasAnomaly ? 'text-rose-300' : 'text-emerald-300'
                                                    }`}
                                                >
                                                    {st.hasAnomaly
                                                        ? 'Trạm phát hiện nhiễu (Đã cách ly khỏi IDW)'
                                                        : st.isActive
                                                            ? 'Trạm hợp lệ (Đang tham gia IDW)'
                                                            : 'Trạm đang tắt'}
                                                </p>
                                            </div>
                                        </Popup>
                                    </CircleMarker>
                                ))}
                            </MapContainer>

                            {/* Floating Translucent Legend */}
                            <div className="pointer-events-none absolute bottom-3 left-3 z-[400] bg-slate-950/85 backdrop-blur-md border border-slate-800/90 rounded-xl px-3 py-2 text-[11px] text-slate-200 flex flex-wrap items-center gap-x-3.5 gap-y-1.5 shadow-lg">
                                <span className="inline-flex items-center gap-1.5">
                                    <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" aria-hidden="true" />
                                    An toàn (&lt;15mm)
                                </span>
                                <span className="inline-flex items-center gap-1.5">
                                    <span className="w-2.5 h-2.5 rounded-sm bg-amber-500" aria-hidden="true" />
                                    Cảnh báo (15–39mm)
                                </span>
                                <span className="inline-flex items-center gap-1.5">
                                    <span className="w-2.5 h-2.5 rounded-sm bg-rose-500" aria-hidden="true" />
                                    Nguy hiểm (≥40mm)
                                </span>
                                <span className="inline-flex items-center gap-1.5">
                                    <span className="w-2.5 h-2.5 rounded-full bg-sky-500 ring-1 ring-white/70" aria-hidden="true" />
                                    Trạm sạch
                                </span>
                                <span className="inline-flex items-center gap-1.5">
                                    <span className="w-2.5 h-2.5 rounded-full bg-rose-500 ring-1 ring-rose-200" aria-hidden="true" />
                                    Trạm nhiễu
                                </span>
                            </div>
                        </div>
                    </section>

                    {/* Timeline Replay Control Bar */}
                    <section
                        aria-label="Thanh tua thời gian mưa và ngập"
                        className="bg-slate-900/90 border border-slate-800/90 rounded-2xl p-4 shadow-panel space-y-3"
                    >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                                <h4 className="text-xs sm:text-sm font-semibold text-white">
                                    Tua diễn biến ngập theo thời gian (Timeline Replay · 14:00 → 14:55)
                                </h4>
                                <p className="text-[11px] text-slate-400">
                                    Quan sát cơn mưa lan truyền và sự khác biệt giữa bật/tắt bộ lọc ClearGrid qua từng mốc 5 phút.
                                </p>
                            </div>

                            <div className="flex items-center gap-1.5">
                                <button
                                    type="button"
                                    disabled={historyFrames.length === 0}
                                    onClick={() => {
                                        setIsPlaying(false);
                                        setReplayIndex((p) => (p === null ? 0 : Math.max(0, p - 1)));
                                    }}
                                    aria-label="Lùi 1 mốc thời gian"
                                    className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 disabled:opacity-50"
                                >
                                    <SkipBack className="w-4 h-4" aria-hidden="true" />
                                </button>
                                <button
                                    type="button"
                                    disabled={historyFrames.length === 0}
                                    onClick={handleTogglePlay}
                                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white text-xs font-semibold transition-colors"
                                >
                                    {isPlaying ? (
                                        <>
                                            <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                                            Tạm dừng
                                        </>
                                    ) : (
                                        <>
                                            <Play className="w-3.5 h-3.5" aria-hidden="true" />
                                            Phát Replay
                                        </>
                                    )}
                                </button>
                                <button
                                    type="button"
                                    disabled={historyFrames.length === 0}
                                    onClick={() => {
                                        setIsPlaying(false);
                                        setReplayIndex((p) =>
                                            p === null ? 0 : Math.min(historyFrames.length - 1, p + 1)
                                        );
                                    }}
                                    aria-label="Tiến 1 mốc thời gian"
                                    className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 disabled:opacity-50"
                                >
                                    <SkipForward className="w-4 h-4" aria-hidden="true" />
                                </button>
                                {replayIndex !== null && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setIsPlaying(false);
                                            setReplayIndex(null);
                                        }}
                                        className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-slate-700 text-xs font-medium"
                                    >
                                        <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                                        Live
                                    </button>
                                )}
                            </div>
                        </div>

                        {historyFrames.length > 0 && (
                            <div className="space-y-1.5">
                                <input
                                    type="range"
                                    min={0}
                                    max={historyFrames.length - 1}
                                    value={replayIndex ?? historyFrames.length - 1}
                                    onChange={(e) => {
                                        setIsPlaying(false);
                                        setReplayIndex(Number(e.target.value));
                                    }}
                                    aria-label="Chọn mốc thời gian Replay"
                                    className="w-full accent-sky-500 cursor-pointer"
                                />
                                <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 overflow-x-auto gap-1">
                                    {historyFrames.map((f, idx) => (
                                        <button
                                            key={f.timestamp}
                                            type="button"
                                            onClick={() => {
                                                setIsPlaying(false);
                                                setReplayIndex(idx);
                                            }}
                                            className={`px-1.5 py-0.5 rounded transition-colors ${
                                                replayIndex === idx
                                                    ? 'bg-sky-500/25 text-sky-300 font-bold'
                                                    : 'hover:text-slate-200'
                                            }`}
                                        >
                                            {f.timestamp}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        )}
                    </section>
                </div>

                {/* Right Simulator, Route Advice & Spatial Inspector Column */}
                <aside className="xl:col-span-4 space-y-4">
                    {/* Simulator Panel */}
                    <section className="bg-slate-900/90 border border-slate-800/90 rounded-2xl p-4 sm:p-5 space-y-3 shadow-panel">
                        <div className="flex items-center justify-between gap-2">
                            <h3 className="text-sm font-semibold text-white">
                                Bộ điều khiển Giả lập (Simulator)
                            </h3>
                            <span className="text-[11px] font-mono text-sky-300 bg-sky-500/10 border border-sky-500/25 px-2 py-0.5 rounded-md">
                                {activeScenarioMeta?.shortLabel || scenario}
                            </span>
                        </div>

                        {!isAdmin ? (
                            <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-200 flex items-center gap-2">
                                <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-hidden="true" />
                                <span>Chế độ chỉ xem (Viewer): Chỉ Admin mới được kích hoạt Simulator ghi SQL Server.</span>
                            </div>
                        ) : (
                            <p className="text-xs text-slate-400">
                                Kích hoạt <code>POST /api/simulation/run</code> để sinh mưa Gauss, lọc nhiễu &amp; lưu SQL Server:
                            </p>
                        )}

                        {simMessage && (
                            <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-[11px] text-emerald-200">
                                {simMessage}
                            </div>
                        )}
                        {simError && (
                            <div role="alert" className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-[11px] text-rose-200">
                                {simError}
                            </div>
                        )}

                        <div className="space-y-2">
                            {SCENARIO_META.map((item) => {
                                const Icon = item.icon;
                                const isActive = scenario === item.id;
                                return (
                                    <button
                                        key={item.id}
                                        type="button"
                                        disabled={!isAdmin || loading || simRunning}
                                        onClick={() => handleRunSimulation(item.id)}
                                        aria-pressed={isActive}
                                        title={isAdmin ? item.title : 'Chế độ chỉ xem (Chỉ Admin được chạy Simulator)'}
                                        className={`w-full text-left p-3 rounded-xl border transition-all flex items-start gap-3 disabled:opacity-55 disabled:cursor-not-allowed ${
                                            isActive
                                                ? item.activeClass
                                                : 'bg-slate-950/60 border-slate-800 text-slate-300 hover:bg-slate-800/60 hover:border-slate-700'
                                        }`}
                                    >
                                        <div className={`p-2 rounded-lg shrink-0 ${item.iconClass}`}>
                                            {simRunning && isActive ? (
                                                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                                            ) : (
                                                <Icon className="w-4 h-4" aria-hidden="true" />
                                            )}
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <p className="text-xs font-semibold leading-snug">{item.title}</p>
                                            <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                                                {item.desc}
                                            </p>
                                        </div>
                                    </button>
                                );
                            })}
                        </div>
                    </section>

                    {/* Route Avoidance Box */}
                    {routeAdvice && (
                        <section className="bg-slate-900/90 border border-slate-800/90 rounded-2xl p-4 sm:p-5 space-y-2.5 shadow-panel">
                            <div className="flex items-center gap-2">
                                <Route className="w-4 h-4 text-sky-400" aria-hidden="true" />
                                <h4 className="text-sm font-semibold text-white">
                                    Gợi ý Lộ trình né ngập (Cầu Giấy)
                                </h4>
                            </div>
                            <p
                                className={`text-xs font-semibold px-3 py-2 rounded-xl border ${
                                    routeAdvice.status === 'DANGER'
                                        ? 'bg-rose-500/10 border-rose-500/30 text-rose-200'
                                        : routeAdvice.status === 'WARNING'
                                            ? 'bg-amber-500/10 border-amber-500/30 text-amber-200'
                                            : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                                }`}
                            >
                                {routeAdvice.avoidText}
                            </p>
                            <p className="text-xs text-slate-300 leading-relaxed">
                                {routeAdvice.detourText}
                            </p>
                        </section>
                    )}

                    {/* Selected Grid Telemetry Inspector + Spatial Matrix */}
                    <section className="bg-slate-900/90 border border-slate-800/90 rounded-2xl p-4 sm:p-5 space-y-3.5 shadow-panel">
                        {selectedGrid ? (
                            <>
                                <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0">
                                        <div className="flex items-center gap-2">
                                            <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30">
                                                {selectedGrid.gridCode}
                                            </span>
                                            <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${selectedStyle.badge}`}>
                                                {selectedStyle.label}
                                            </span>
                                        </div>
                                        <h4 className="text-sm font-semibold text-white mt-1.5 truncate">
                                            {selectedGrid.roadSegmentName}
                                        </h4>
                                    </div>
                                    <Navigation className="w-4 h-4 text-slate-500 shrink-0 mt-1" aria-hidden="true" />
                                </div>

                                <div className="grid grid-cols-3 gap-2">
                                    <div className="p-2.5 rounded-xl bg-slate-950/75 border border-slate-800/80">
                                        <p className="text-[10px] text-slate-400 flex items-center gap-1">
                                            <Droplets className="w-3 h-3 text-sky-400" aria-hidden="true" />
                                            Mưa IDW
                                        </p>
                                        <p className="font-mono text-sm font-bold text-white mt-0.5 tabular-nums">
                                            {selectedGrid.interpolatedRain}
                                            <span className="text-[10px] font-normal text-slate-400 ml-0.5">mm/h</span>
                                        </p>
                                    </div>
                                    <div className="p-2.5 rounded-xl bg-slate-950/75 border border-slate-800/80">
                                        <p className="text-[10px] text-slate-400">Độ ngập</p>
                                        <p className="font-mono text-sm font-bold text-amber-300 mt-0.5 tabular-nums">
                                            {selectedGrid.floodDepthMm}
                                            <span className="text-[10px] font-normal text-slate-400 ml-0.5">mm</span>
                                        </p>
                                    </div>
                                    <div className="p-2.5 rounded-xl bg-slate-950/75 border border-slate-800/80">
                                        <p className="text-[10px] text-slate-400">Địa hình α</p>
                                        <p className="font-mono text-sm font-bold text-slate-200 mt-0.5 tabular-nums">
                                            ×{selectedGrid.terrainAlpha}
                                        </p>
                                    </div>
                                </div>

                                <div>
                                    <div className="flex items-center justify-between text-xs mb-1">
                                        <span className="text-slate-400">Chỉ số rủi ro WTII</span>
                                        <span className="font-mono font-bold text-white tabular-nums">
                                            {selectedGrid.wtiiScore} / 100
                                        </span>
                                    </div>
                                    <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
                                        <div
                                            className={`h-full rounded-full transition-all duration-300 ${selectedStyle.bar}`}
                                            style={{ width: `${Math.min(100, selectedGrid.wtiiScore)}%` }}
                                        />
                                    </div>
                                </div>

                                <p className="text-xs text-slate-300 bg-slate-950/75 border border-slate-800/80 rounded-xl px-3 py-2">
                                    {selectedGrid.recommendation}
                                </p>
                            </>
                        ) : (
                            <p className="text-xs text-slate-400 py-6 text-center">
                                Đang tải dữ liệu ô lưới IDW...
                            </p>
                        )}

                        {/* Mini Spatial Selector Matrix (3x3 or 4x4) */}
                        <div className="pt-1">
                            <div className="flex items-center justify-between mb-2">
                                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                                    Ma trận không gian {resolution} (Chọn ô soi)
                                </span>
                                <span className="text-[11px] text-slate-500">
                                    G01 → G{String(totalGridCount).padStart(2, '0')}
                                </span>
                            </div>
                            <div
                                className={`grid gap-1.5 ${
                                    resolution === '4x4' ? 'grid-cols-4' : 'grid-cols-3'
                                }`}
                            >
                                {displayedGrids.map((g) => {
                                    const st = getAlertStyle(g.alertLevel);
                                    const active = g.gridCode === selectedGridCode;
                                    return (
                                        <button
                                            key={g.gridCode}
                                            type="button"
                                            onClick={() => setSelectedGridCode(g.gridCode)}
                                            className={`p-2 rounded-lg border text-left transition-all ${st.cell} ${
                                                active ? 'ring-2 ring-white/80 scale-[1.02]' : ''
                                            }`}
                                        >
                                            <div className="flex items-center justify-between gap-1">
                                                <span className="font-mono text-[11px] font-bold">{g.gridCode}</span>
                                                <span className="font-mono text-[10px] tabular-nums">
                                                    {g.floodDepthMm}mm
                                                </span>
                                            </div>
                                            <p className="text-[10px] opacity-85 truncate mt-0.5">
                                                {g.roadSegmentName}
                                            </p>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    </section>
                </aside>
            </div>
        </div>
    );
}
