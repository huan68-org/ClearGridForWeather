import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { fetchStations, toggleStationById } from '../services/apiClient';
import {
    Radio,
    AlertTriangle,
    CheckCircle2,
    Power,
    Search,
    ShieldAlert,
    Activity,
    RotateCcw,
    MapPin,
    Database,
    RefreshCw
} from 'lucide-react';

const STATUS_FILTERS = [
    { id: 'ALL', label: 'Tất cả' },
    { id: 'ONLINE', label: 'Hoạt động' },
    { id: 'ANOMALY', label: 'Phát hiện nhiễu' },
    { id: 'OFFLINE', label: 'Đã tắt' }
];

export default function StationManagementPage() {
    const [stations, setStations] = useState([]);
    const [dataSource, setDataSource] = useState('api');
    const [loading, setLoading] = useState(true);
    const [togglingId, setTogglingId] = useState(null);
    const [actionError, setActionError] = useState('');
    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState('ALL');

    const loadStations = useCallback(async () => {
        setLoading(true);
        setActionError('');
        const { data, source } = await fetchStations();
        setStations(data);
        setDataSource(source);
        setLoading(false);
    }, []);

    useEffect(() => {
        let active = true;
        fetchStations().then(({ data, source }) => {
            if (!active) return;
            setStations(data);
            setDataSource(source);
            setLoading(false);
        });
        return () => {
            active = false;
        };
    }, []);

    const handleToggleStation = async (st) => {
        setActionError('');
        setTogglingId(st.id);
        try {
            const updated = await toggleStationById(st.id, dataSource);
            if (updated) {
                await loadStations();
            } else {
                setStations((prev) =>
                    prev.map((item) =>
                        item.id === st.id ? { ...item, isActive: !item.isActive } : item
                    )
                );
            }
        } catch {
            setActionError(`Không thể cập nhật trạng thái trạm ${st.stationCode} trên Backend.`);
        } finally {
            setTogglingId(null);
        }
    };

    const resetFilters = () => {
        setSearchQuery('');
        setStatusFilter('ALL');
    };

    const stats = useMemo(() => {
        if (stations.length === 0) {
            return {
                total: 0,
                activeCount: 0,
                onlineRatio: 0,
                anomalyCount: 0,
                maxSpikeStation: null,
                suppressedDelta: 0
            };
        }
        const activeCount = stations.filter((s) => s.isActive).length;
        const anomalyCount = stations.filter((s) => s.hasAnomaly).length;
        const maxSpikeStation = stations.reduce((best, curr) => {
            const currDiff = Math.abs((curr.lastRawRain ?? 0) - (curr.lastCleanRain ?? 0));
            const bestDiff = Math.abs((best.lastRawRain ?? 0) - (best.lastCleanRain ?? 0));
            return currDiff > bestDiff ? curr : best;
        }, stations[0]);

        const suppressedDelta = +(
            (maxSpikeStation.lastRawRain ?? 0) - (maxSpikeStation.lastCleanRain ?? 0)
        ).toFixed(1);

        return {
            total: stations.length,
            activeCount,
            onlineRatio: Math.round((activeCount / stations.length) * 100),
            anomalyCount,
            maxSpikeStation,
            suppressedDelta
        };
    }, [stations]);

    const filteredStations = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return stations.filter((st) => {
            const matchesQuery =
                !q ||
                st.stationCode.toLowerCase().includes(q) ||
                st.name.toLowerCase().includes(q);
            if (!matchesQuery) return false;

            if (statusFilter === 'ONLINE') return st.isActive;
            if (statusFilter === 'ANOMALY') return st.hasAnomaly;
            if (statusFilter === 'OFFLINE') return !st.isActive;
            return true;
        });
    }, [stations, searchQuery, statusFilter]);

    const hasFilters = searchQuery.trim() !== '' || statusFilter !== 'ALL';

    return (
        <div className="space-y-6">
            {/* KPI Summary Row */}
            <section aria-label="Chỉ số tổng quan mạng trạm" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="bg-slate-900/90 border border-slate-800/90 p-5 rounded-2xl shadow-panel">
                    <div className="flex items-start justify-between gap-3">
                        <div>
                            <p className="text-xs font-medium text-slate-400">Tổng số Trạm quan trắc</p>
                            <p className="text-2xl font-bold text-white mt-1.5 font-mono tabular-nums">
                                {stats.total}{' '}
                                <span className="text-sm font-sans font-normal text-slate-400">Trạm</span>
                            </p>
                        </div>
                        <div className="p-2.5 rounded-xl bg-sky-500/10 text-sky-400 border border-sky-500/20">
                            <Radio className="w-5 h-5" aria-hidden="true" />
                        </div>
                    </div>
                    <p className="text-xs text-slate-400 mt-3 flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                        Phủ vùng Quận Cầu Giấy · ĐH GTVT
                    </p>
                </div>

                <div className="bg-slate-900/90 border border-slate-800/90 p-5 rounded-2xl shadow-panel">
                    <div className="flex items-start justify-between gap-3">
                        <div>
                            <p className="text-xs font-medium text-slate-400">Trạm đang hoạt động</p>
                            <p className="text-2xl font-bold text-emerald-400 mt-1.5 font-mono tabular-nums">
                                {stats.activeCount}/{stats.total}{' '}
                                <span className="text-sm font-sans font-normal text-slate-400">Online</span>
                            </p>
                        </div>
                        <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                            <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
                        </div>
                    </div>
                    <div className="mt-3">
                        <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                            <div
                                className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                                style={{ width: `${stats.onlineRatio}%` }}
                            />
                        </div>
                    </div>
                </div>

                <div className="bg-slate-900/90 border border-slate-800/90 p-5 rounded-2xl shadow-panel">
                    <div className="flex items-start justify-between gap-3">
                        <div>
                            <p className="text-xs font-medium text-slate-400">Trạm phát hiện nhiễu</p>
                            <p className="text-2xl font-bold text-rose-400 mt-1.5 font-mono tabular-nums">
                                {stats.anomalyCount}{' '}
                                <span className="text-sm font-sans font-normal text-slate-400">Trạm</span>
                            </p>
                        </div>
                        <div className="p-2.5 rounded-xl bg-rose-500/10 text-rose-400 border border-rose-500/20">
                            <AlertTriangle className="w-5 h-5" aria-hidden="true" />
                        </div>
                    </div>
                    <p className="text-xs text-rose-300/90 mt-3">
                        Đã cách ly mẫu lỗi khỏi phép nội suy IDW
                    </p>
                </div>

                <div className="bg-slate-900/90 border border-slate-800/90 p-5 rounded-2xl shadow-panel">
                    <div className="flex items-start justify-between gap-3">
                        <div>
                            <p className="text-xs font-medium text-slate-400">Biên độ nhiễu đã triệt tiêu</p>
                            <p className="text-2xl font-bold text-amber-400 mt-1.5 font-mono tabular-nums">
                                {stats.suppressedDelta > 0 ? `-${stats.suppressedDelta}` : `${Math.abs(stats.suppressedDelta)}`}{' '}
                                <span className="text-xs font-normal text-slate-400">mm/h</span>
                            </p>
                        </div>
                        <div className="p-2.5 rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/20">
                            <Activity className="w-5 h-5" aria-hidden="true" />
                        </div>
                    </div>
                    <p className="text-xs text-slate-400 mt-3 font-mono tabular-nums">
                        {stats.maxSpikeStation ? (
                            <>
                                {stats.maxSpikeStation.stationCode}: {Number(stats.maxSpikeStation.lastRawRain ?? 0)} →{' '}
                                <span className="text-emerald-400">
                                    {Number(stats.maxSpikeStation.lastCleanRain ?? 0)} mm/h
                                </span>
                            </>
                        ) : (
                            'Đang tải dữ liệu...'
                        )}
                    </p>
                </div>
            </section>

            {actionError && (
                <div
                    role="alert"
                    className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200"
                >
                    {actionError}
                </div>
            )}

            {/* Station List Table Card */}
            <section className="bg-slate-900/90 border border-slate-800/90 rounded-2xl overflow-hidden shadow-panel">
                <div className="p-5 border-b border-slate-800/80 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2.5">
                            <h3 className="font-semibold text-white text-sm sm:text-base">
                                Danh sách {stats.total || 6} điểm đo thời tiết quanh ĐH GTVT
                            </h3>
                            <span
                                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium border ${
                                    dataSource === 'api'
                                        ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                                        : 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                                }`}
                            >
                                <Database className="w-3 h-3" aria-hidden="true" />
                                {dataSource === 'api' ? 'SQL Server API (5080)' : 'Mock Fallback'}
                            </span>
                        </div>
                        <p className="text-xs text-slate-400">
                            Bật/tắt trạm ghi trực tiếp xuống SQL Server để kiểm thử khả năng chịu lỗi của lưới IDW.
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                        <div className="relative flex-1 sm:flex-initial">
                            <Search
                                className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                                aria-hidden="true"
                            />
                            <input
                                type="search"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                placeholder="Tìm mã hoặc tên trạm..."
                                aria-label="Tìm kiếm trạm đo"
                                className="w-full sm:w-52 bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
                            />
                        </div>

                        <div className="flex items-center gap-1 bg-slate-950 border border-slate-800 rounded-xl p-1">
                            {STATUS_FILTERS.map((f) => (
                                <button
                                    key={f.id}
                                    type="button"
                                    onClick={() => setStatusFilter(f.id)}
                                    className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                                        statusFilter === f.id
                                            ? 'bg-sky-600 text-white'
                                            : 'text-slate-400 hover:text-slate-200'
                                    }`}
                                >
                                    {f.label}
                                </button>
                            ))}
                        </div>

                        <button
                            type="button"
                            onClick={loadStations}
                            disabled={loading}
                            aria-label="Làm mới danh sách trạm từ API"
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors disabled:opacity-50"
                        >
                            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
                            Làm mới
                        </button>

                        {hasFilters && (
                            <button
                                type="button"
                                onClick={resetFilters}
                                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors"
                            >
                                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                                Xóa lọc
                            </button>
                        )}
                    </div>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full min-w-[780px] text-left border-collapse text-sm">
                        <thead>
                            <tr className="bg-slate-950/70 text-slate-400 text-[11px] uppercase tracking-wider border-b border-slate-800/80">
                                <th className="py-3.5 px-5 font-semibold">Mã Trạm</th>
                                <th className="py-3.5 px-4 font-semibold">Vị trí đặt trạm</th>
                                <th className="py-3.5 px-4 font-semibold">Tọa độ (Lat, Lon)</th>
                                <th className="py-3.5 px-4 font-semibold">Mưa thô (Raw)</th>
                                <th className="py-3.5 px-4 font-semibold">Mưa sau lọc (Clean)</th>
                                <th className="py-3.5 px-4 font-semibold">Trạng thái lọc</th>
                                <th className="py-3.5 px-5 font-semibold text-right">Điều khiển</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/70">
                            {loading ? (
                                <tr>
                                    <td colSpan={7} className="py-12 px-6 text-center text-sm text-slate-400">
                                        Đang tải danh sách trạm từ máy chủ...
                                    </td>
                                </tr>
                            ) : filteredStations.length === 0 ? (
                                <tr>
                                    <td colSpan={7} className="py-12 px-6 text-center">
                                        <p className="text-sm text-slate-300 font-medium">
                                            Không tìm thấy trạm đo phù hợp với bộ lọc hiện tại.
                                        </p>
                                        <button
                                            type="button"
                                            onClick={resetFilters}
                                            className="mt-3 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold transition-colors"
                                        >
                                            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                                            Xóa bộ lọc
                                        </button>
                                    </td>
                                </tr>
                            ) : (
                                filteredStations.map((st) => {
                                    const rawVal = Number(st.lastRawRain ?? 0);
                                    const cleanVal = Number(st.lastCleanRain ?? 0);
                                    const delta = +(rawVal - cleanVal).toFixed(1);
                                    return (
                                        <tr
                                            key={st.id}
                                            className={`transition-colors ${
                                                !st.isActive
                                                    ? 'bg-slate-950/40 opacity-75 hover:opacity-100'
                                                    : st.hasAnomaly
                                                        ? 'bg-rose-500/[0.04] hover:bg-rose-500/[0.08]'
                                                        : 'hover:bg-slate-800/35'
                                            }`}
                                        >
                                            <td className="py-3.5 px-5">
                                                <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-sky-500/10 border border-sky-500/25 font-mono text-xs font-semibold text-sky-300">
                                                    {st.stationCode}
                                                </span>
                                            </td>
                                            <td className="py-3.5 px-4 font-medium text-slate-100">
                                                {st.name}
                                            </td>
                                            <td className="py-3.5 px-4 font-mono text-xs text-slate-400 tabular-nums">
                                                {Number(st.latitude).toFixed(4)}, {Number(st.longitude).toFixed(4)}
                                            </td>
                                            <td className="py-3.5 px-4 font-mono tabular-nums">
                                                <span
                                                    className={
                                                        st.hasAnomaly
                                                            ? 'font-bold text-rose-400'
                                                            : 'text-slate-200'
                                                    }
                                                >
                                                    {rawVal.toFixed(1)}
                                                </span>
                                                <span className="text-xs text-slate-500 ml-1">mm/h</span>
                                            </td>
                                            <td className="py-3.5 px-4 font-mono tabular-nums">
                                                <div className="flex items-center gap-2">
                                                    <span className="font-semibold text-emerald-400">
                                                        {cleanVal.toFixed(1)}
                                                    </span>
                                                    <span className="text-xs text-slate-500">mm/h</span>
                                                    {delta !== 0 && (
                                                        <span className="text-[11px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/25">
                                                            {delta > 0 ? `-${delta}` : `+${Math.abs(delta)}`}
                                                        </span>
                                                    )}
                                                </div>
                                            </td>
                                            <td className="py-3.5 px-4">
                                                {!st.isActive ? (
                                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-full bg-slate-800 text-slate-300 border border-slate-700">
                                                        <span className="w-1.5 h-1.5 rounded-full bg-slate-500" aria-hidden="true" />
                                                        Đã tắt
                                                    </span>
                                                ) : st.hasAnomaly ? (
                                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-full bg-rose-500/15 text-rose-300 border border-rose-500/30">
                                                        <ShieldAlert className="w-3.5 h-3.5 text-rose-400" aria-hidden="true" />
                                                        Nhiễu · Cách ly
                                                    </span>
                                                ) : (
                                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                                                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                                                        Tín hiệu sạch
                                                    </span>
                                                )}
                                            </td>
                                            <td className="py-3.5 px-5 text-right">
                                                <button
                                                    type="button"
                                                    disabled={togglingId === st.id}
                                                    onClick={() => handleToggleStation(st)}
                                                    aria-pressed={st.isActive}
                                                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors disabled:opacity-50 ${
                                                        st.isActive
                                                            ? 'bg-slate-800/90 hover:bg-rose-500/15 text-slate-200 hover:text-rose-300 border-slate-700 hover:border-rose-500/40'
                                                            : 'bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border-emerald-500/40'
                                                    }`}
                                                >
                                                    <Power className="w-3.5 h-3.5" aria-hidden="true" />
                                                    {st.isActive ? 'Tắt trạm' : 'Bật trạm'}
                                                </button>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>
            </section>
        </div>
    );
}
