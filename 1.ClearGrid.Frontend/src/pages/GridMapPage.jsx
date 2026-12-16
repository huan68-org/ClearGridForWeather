import React, { useEffect, useMemo, useState } from 'react';
import { MapContainer, TileLayer, Rectangle, CircleMarker, Popup } from 'react-leaflet';
import { fetchGrids, fetchStations } from '../services/apiClient';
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
    Database
} from 'lucide-react';

const SCENARIO_META = [
    {
        id: 'NORMAL',
        shortLabel: 'Mưa nhỏ',
        title: '1. Chạy mưa nhỏ bình thường (Không nhiễu)',
        desc: 'Lượng mưa đồng đều 25 mm/h, toàn bộ 9 ô lưới thông thoáng.',
        icon: CloudRain,
        activeClass: 'border-emerald-500/60 bg-emerald-500/15 text-emerald-200 ring-1 ring-emerald-500/40',
        iconClass: 'text-emerald-400 bg-emerald-500/15'
    },
    {
        id: 'NOISY',
        shortLabel: 'Nhiễu 15%',
        title: '2. Tiêm 15% nhiễu cảm biến (ST03 vọt 215mm/h)',
        desc: 'Bộ lọc 4 quy tắc cách ly mẫu lỗi ST03, tính nội suy IDW từ các trạm sạch.',
        icon: Zap,
        activeClass: 'border-amber-500/60 bg-amber-500/15 text-amber-200 ring-1 ring-amber-500/40',
        iconClass: 'text-amber-400 bg-amber-500/15'
    },
    {
        id: 'HEAVY_RAIN',
        shortLabel: 'Mưa lớn 95mm/h',
        title: '3. Mô phỏng mưa lớn 95mm/h gây ngập Cầu Giấy',
        desc: 'Kiểm chứng cảnh báo ngập cục bộ & chỉ số rủi ro WTII theo địa hình.',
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

export default function GridMapPage() {
    const [grids, setGrids] = useState([]);
    const [stations, setStations] = useState([]);
    const [dataSource, setDataSource] = useState('api');
    const [loadedScenario, setLoadedScenario] = useState('');
    const [scenario, setScenario] = useState('NOISY');
    const [basemap, setBasemap] = useState('DARK');
    const [selectedGridCode, setSelectedGridCode] = useState('G05');
    const loading = loadedScenario !== scenario;

    useEffect(() => {
        let active = true;
        fetchStations().then(({ data }) => {
            if (active) setStations(data);
        });
        return () => {
            active = false;
        };
    }, []);

    useEffect(() => {
        let active = true;
        fetchGrids(scenario).then(({ grids: nextGrids, source }) => {
            if (!active) return;
            setGrids(nextGrids);
            setDataSource(source);
            setLoadedScenario(scenario);
        });
        return () => {
            active = false;
        };
    }, [scenario]);

    const stats = useMemo(() => {
        if (grids.length === 0) {
            return { safe: 0, warning: 0, danger: 0, maxGrid: null };
        }
        const safe = grids.filter((g) => g.alertLevel === 'SAFE').length;
        const warning = grids.filter((g) => g.alertLevel === 'WARNING').length;
        const danger = grids.filter((g) => g.alertLevel === 'DANGER').length;
        const maxGrid = grids.reduce(
            (best, curr) => (curr.wtiiScore > best.wtiiScore ? curr : best),
            grids[0]
        );
        return { safe, warning, danger, maxGrid };
    }, [grids]);

    const selectedGrid = useMemo(
        () => grids.find((g) => g.gridCode === selectedGridCode) || grids[0] || null,
        [grids, selectedGridCode]
    );

    const activeScenarioMeta = SCENARIO_META.find((s) => s.id === scenario);
    const activeTile = BASEMAPS[basemap];
    const selectedStyle = getAlertStyle(selectedGrid?.alertLevel);

    return (
        <div className="space-y-5">
            {/* Top Grid Summary Strip */}
            <section aria-label="Thống kê trạng thái 9 ô lưới" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-slate-900/90 border border-slate-800/90 p-4 rounded-2xl shadow-panel flex items-center justify-between gap-3">
                    <div>
                        <p className="text-xs text-slate-400">Ô lưới An toàn</p>
                        <p className="font-mono text-2xl font-bold text-emerald-400 mt-1 tabular-nums">
                            {stats.safe}{' '}
                            <span className="text-xs font-sans font-normal text-slate-400">/ {grids.length || 9} ô</span>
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
                            <span className="text-xs font-sans font-normal text-slate-400">/ {grids.length || 9} ô</span>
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
                            <span className="text-xs font-sans font-normal text-slate-400">/ {grids.length || 9} ô</span>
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

            {/* Main Geospatial Workspace */}
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
                {/* Left Map Column */}
                <section className="xl:col-span-8 bg-slate-900/90 border border-slate-800/90 rounded-2xl p-4 flex flex-col h-[560px] sm:h-[660px] shadow-panel">
                    <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                        <div className="flex flex-wrap items-center gap-2 min-w-0">
                            <h3 className="text-sm sm:text-base font-semibold text-white truncate">
                                Bản đồ Lưới 3×3 (9 Ô IDW) · ĐH GTVT - Cầu Giấy
                            </h3>
                            <span className="hidden sm:inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full bg-sky-500/15 text-sky-300 border border-sky-500/30 font-medium">
                                Kịch bản: {activeScenarioMeta?.shortLabel}
                            </span>
                            <span
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium border ${
                                    dataSource === 'api'
                                        ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                                        : 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                                }`}
                            >
                                <Database className="w-3 h-3" aria-hidden="true" />
                                {dataSource === 'api' ? 'IDW Live · SQL Server' : 'Mock Fallback'}
                            </span>
                        </div>

                        <div
                            className="flex items-center gap-1 bg-slate-950 border border-slate-800 rounded-xl p-1"
                            role="group"
                            aria-label="Chọn lớp nền bản đồ"
                        >
                            <Layers className="w-3.5 h-3.5 text-slate-400 ml-2 mr-1" aria-hidden="true" />
                            {Object.entries(BASEMAPS).map(([key, cfg]) => (
                                <button
                                    key={key}
                                    type="button"
                                    onClick={() => setBasemap(key)}
                                    className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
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

                    <div
                        className={`relative flex-1 rounded-xl overflow-hidden border border-slate-800 ${
                            activeTile.darkFilter ? 'map-basemap-dark' : ''
                        }`}
                    >
                        <MapContainer center={[21.03, 105.802]} zoom={14} scrollWheelZoom={true}>
                            <TileLayer attribution={activeTile.attribution} url={activeTile.url} />

                            {grids.map((g) => {
                                const style = getAlertStyle(g.alertLevel);
                                const isSelected = g.gridCode === selectedGridCode;
                                return (
                                    <Rectangle
                                        key={g.id}
                                        bounds={g.bounds}
                                        eventHandlers={{
                                            click: () => setSelectedGridCode(g.gridCode)
                                        }}
                                        pathOptions={{
                                            color: isSelected ? '#F8FAFC' : style.hex,
                                            fillColor: style.hex,
                                            weight: isSelected ? 3 : 1.75,
                                            fillOpacity: isSelected ? 0.45 : 0.28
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

                            {stations.map((st) => (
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
                                Trạm nhiễu (ST03)
                            </span>
                        </div>
                    </div>
                </section>

                {/* Right Simulator & Spatial Inspector Column */}
                <aside className="xl:col-span-4 space-y-4">
                    {/* Simulator Panel */}
                    <section className="bg-slate-900/90 border border-slate-800/90 rounded-2xl p-4 sm:p-5 space-y-3 shadow-panel">
                        <div className="flex items-center justify-between gap-2">
                            <h3 className="text-sm font-semibold text-white">
                                Bộ điều khiển Giả lập (Simulator)
                            </h3>
                            <span className="text-[11px] font-mono text-sky-300 bg-sky-500/10 border border-sky-500/25 px-2 py-0.5 rounded-md">
                                {scenario}
                            </span>
                        </div>
                        <p className="text-xs text-slate-400">
                            Chọn kịch bản mô phỏng để kiểm chứng bộ lọc nhiễu 4 quy tắc và nội suy IDW:
                        </p>

                        <div className="space-y-2">
                            {SCENARIO_META.map((item) => {
                                const Icon = item.icon;
                                const isActive = scenario === item.id;
                                return (
                                    <button
                                        key={item.id}
                                        type="button"
                                        disabled={loading}
                                        onClick={() => setScenario(item.id)}
                                        aria-pressed={isActive}
                                        className={`w-full text-left p-3 rounded-xl border transition-all flex items-start gap-3 disabled:opacity-60 ${
                                            isActive
                                                ? item.activeClass
                                                : 'bg-slate-950/60 border-slate-800 text-slate-300 hover:bg-slate-800/60 hover:border-slate-700'
                                        }`}
                                    >
                                        <div className={`p-2 rounded-lg shrink-0 ${item.iconClass}`}>
                                            <Icon className="w-4 h-4" aria-hidden="true" />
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

                    {/* Selected Grid Telemetry Inspector */}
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
                                Đang tải dữ liệu 9 ô lưới IDW...
                            </p>
                        )}

                        {/* Mini 3x3 Spatial Selector Matrix */}
                        <div className="pt-1">
                            <div className="flex items-center justify-between mb-2">
                                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                                    Ma trận không gian 3×3 (Chọn ô để soi)
                                </span>
                                <span className="text-[11px] text-slate-500">G01 → G09</span>
                            </div>
                            <div className="grid grid-cols-3 gap-1.5">
                                {grids.map((g) => {
                                    const st = getAlertStyle(g.alertLevel);
                                    const active = g.gridCode === selectedGridCode;
                                    return (
                                        <button
                                            key={g.id}
                                            type="button"
                                            onClick={() => setSelectedGridCode(g.gridCode)}
                                            className={`p-2 rounded-lg border text-left transition-all ${st.cell} ${
                                                active ? 'ring-2 ring-white/80 scale-[1.02]' : ''
                                            }`}
                                        >
                                            <div className="flex items-center justify-between">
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
