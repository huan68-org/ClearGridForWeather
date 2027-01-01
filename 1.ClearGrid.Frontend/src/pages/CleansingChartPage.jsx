import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    Chart as ChartJS,
    CategoryScale,
    LinearScale,
    PointElement,
    LineElement,
    Filler,
    Title,
    Tooltip,
    Legend
} from 'chart.js';
import { Line } from 'react-chartjs-2';
import { downloadExperimentCsv, fetchStations, fetchWeatherSeries } from '../services/apiClient';
import {
    Download,
    Activity,
    ShieldAlert,
    Thermometer,
    Zap,
    AlertOctagon,
    CheckCircle2,
    Database,
    Radio,
    Timer
} from 'lucide-react';

ChartJS.register(
    CategoryScale,
    LinearScale,
    PointElement,
    LineElement,
    Filler,
    Title,
    Tooltip,
    Legend
);

const ANOMALY_FILTERS = ['ALL', 'Spike', 'OutOfRange', 'Flatline'];

export default function CleansingChartPage({ user, telemetryVersion = 0, onOpenTelemetryModal }) {
    const isAdmin = user?.role === 'Admin';
    const [stations, setStations] = useState([]);
    const [selectedStation, setSelectedStation] = useState('ST03');
    const [series, setSeries] = useState([]);
    const [dataSource, setDataSource] = useState('api');
    const [loadedKey, setLoadedKey] = useState('');
    const [showRaw, setShowRaw] = useState(true);
    const [showClean, setShowClean] = useState(true);
    const [showTemp, setShowTemp] = useState(false);
    const [anomalyFilter, setAnomalyFilter] = useState('ALL');
    const [autoRefresh, setAutoRefresh] = useState(false);
    const requestKey = `${selectedStation}__${telemetryVersion}`;
    const loading = loadedKey !== requestKey;

    const refreshData = useCallback(async () => {
        const [{ data: stList }, { data: srData, source }] = await Promise.all([
            fetchStations(),
            fetchWeatherSeries(selectedStation)
        ]);
        setStations(stList);
        setSeries(srData);
        setDataSource(source);
        setLoadedKey(requestKey);
    }, [selectedStation, requestKey]);

    useEffect(() => {
        let active = true;
        Promise.all([fetchStations(), fetchWeatherSeries(selectedStation)]).then(
            ([{ data: stList }, { data: srData, source }]) => {
                if (!active) return;
                setStations(stList);
                setSeries(srData);
                setDataSource(source);
                setLoadedKey(requestKey);
            }
        );
        return () => {
            active = false;
        };
    }, [selectedStation, requestKey]);

    useEffect(() => {
        if (!autoRefresh) return;
        const timer = setInterval(() => {
            refreshData();
        }, 5000);
        return () => clearInterval(timer);
    }, [autoRefresh, refreshData]);

    const anomalies = useMemo(() => series.filter((d) => d.isAnomaly), [series]);

    const summary = useMemo(() => {
        const peakAnomaly =
            anomalies.length > 0
                ? anomalies.reduce(
                      (max, curr) =>
                          Math.abs(curr.rawRainfall) > Math.abs(max.rawRainfall) ? curr : max,
                      anomalies[0]
                  )
                : null;
        const avgTemp =
            series.length > 0
                ? (
                      series.reduce((acc, item) => acc + Number(item.temperature ?? 26.5), 0) /
                      series.length
                  ).toFixed(1)
                : '0.0';
        const anomalyRate =
            series.length > 0 ? Math.round((anomalies.length / series.length) * 100) : 0;

        return {
            totalSamples: series.length,
            anomalyCount: anomalies.length,
            anomalyRate,
            peakAnomaly,
            avgTemp
        };
    }, [series, anomalies]);

    const filteredAnomalies = useMemo(() => {
        if (anomalyFilter === 'ALL') return anomalies;
        if (anomalyFilter === 'OutOfRange') {
            return anomalies.filter((item) =>
                ['OutOfRange', 'NegativeValue', 'OverCeiling'].includes(item.anomalyType)
            );
        }
        return anomalies.filter((item) => item.anomalyType === anomalyFilter);
    }, [anomalies, anomalyFilter]);

    const chartData = useMemo(() => {
        const datasets = [];

        if (showRaw) {
            datasets.push({
                label: 'Lượng mưa thô (RawRainfall)',
                data: series.map((d) => d.rawRainfall),
                borderColor: '#FB7185',
                backgroundColor: 'rgba(251, 113, 133, 0.25)',
                borderWidth: 2,
                borderDash: [6, 4],
                tension: 0.2,
                yAxisID: 'y',
                pointStyle: series.map((d) => (d.isAnomaly ? 'triangle' : 'circle')),
                pointRadius: series.map((d) => (d.isAnomaly ? 7 : 3.5)),
                pointHoverRadius: series.map((d) => (d.isAnomaly ? 9 : 6)),
                pointBackgroundColor: series.map((d) => (d.isAnomaly ? '#F43F5E' : '#FB7185')),
                pointBorderColor: series.map((d) => (d.isAnomaly ? '#FFF1F2' : '#FB7185')),
                pointBorderWidth: series.map((d) => (d.isAnomaly ? 2 : 1))
            });
        }

        if (showClean) {
            datasets.push({
                label: 'Sau lọc ClearGrid (CleanedRainfall)',
                data: series.map((d) => d.cleanedRainfall),
                borderColor: '#38BDF8',
                backgroundColor: 'rgba(56, 189, 248, 0.14)',
                borderWidth: 2.5,
                fill: true,
                tension: 0.3,
                yAxisID: 'y',
                pointRadius: 4,
                pointHoverRadius: 6,
                pointBackgroundColor: '#38BDF8',
                pointBorderColor: '#0F172A',
                pointBorderWidth: 1.5
            });
        }

        if (showTemp) {
            datasets.push({
                label: 'Nhiệt độ (°C)',
                data: series.map((d) => Number(d.temperature ?? 26.5)),
                borderColor: '#F59E0B',
                backgroundColor: 'rgba(245, 158, 11, 0.15)',
                borderWidth: 2,
                borderDash: [2, 3],
                tension: 0.35,
                yAxisID: 'y1',
                pointRadius: 3.5,
                pointHoverRadius: 5.5
            });
        }

        return {
            labels: series.map((d) => d.timestamp),
            datasets
        };
    }, [series, showRaw, showClean, showTemp]);

    const chartOptions = useMemo(
        () => ({
            responsive: true,
            maintainAspectRatio: false,
            interaction: {
                mode: 'index',
                intersect: false
            },
            scales: {
                y: {
                    type: 'linear',
                    position: 'left',
                    title: {
                        display: true,
                        text: 'Lượng mưa (mm/h)',
                        color: '#94A3B8',
                        font: { family: '"Fira Sans", sans-serif', size: 11 }
                    },
                    grid: { color: 'rgba(30, 41, 59, 0.8)' },
                    ticks: {
                        color: '#94A3B8',
                        font: { family: '"Fira Code", monospace', size: 11 }
                    }
                },
                y1: {
                    type: 'linear',
                    position: 'right',
                    display: showTemp,
                    title: {
                        display: showTemp,
                        text: 'Nhiệt độ (°C)',
                        color: '#FBBF24',
                        font: { family: '"Fira Sans", sans-serif', size: 11 }
                    },
                    grid: { drawOnChartArea: false },
                    ticks: {
                        color: '#FBBF24',
                        font: { family: '"Fira Code", monospace', size: 11 }
                    }
                },
                x: {
                    grid: { color: 'rgba(30, 41, 59, 0.5)' },
                    ticks: {
                        color: '#94A3B8',
                        font: { family: '"Fira Code", monospace', size: 11 }
                    }
                }
            },
            plugins: {
                legend: {
                    position: 'top',
                    align: 'end',
                    labels: {
                        color: '#E2E8F0',
                        usePointStyle: true,
                        padding: 16,
                        font: { family: '"Fira Sans", sans-serif', size: 12 }
                    }
                },
                tooltip: {
                    backgroundColor: 'rgba(15, 23, 42, 0.96)',
                    titleColor: '#F8FAFC',
                    bodyColor: '#CBD5E1',
                    borderColor: '#334155',
                    borderWidth: 1,
                    padding: 12,
                    cornerRadius: 10,
                    callbacks: {
                        afterBody: (items) => {
                            if (!items.length) return '';
                            const idx = items[0].dataIndex;
                            const row = series[idx];
                            if (!row) return '';
                            const lines = [`Nhiệt độ: ${row.temperature ?? 26.5} °C`];
                            if (row.isAnomaly && row.anomalyReason) {
                                lines.push(`Cảnh báo [${row.anomalyType}]: ${row.anomalyReason}`);
                            }
                            return lines;
                        }
                    }
                }
            }
        }),
        [series, showTemp]
    );

    const exportCsvForRStudio = async () => {
        await downloadExperimentCsv(selectedStation, series);
    };

    const currentStationObj = stations.find((s) => s.stationCode === selectedStation);

    return (
        <div className="space-y-6">
            {/* Summary Metrics Strip */}
            <section aria-label="Thống kê chuỗi thời gian lọc nhiễu" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="bg-slate-900/90 border border-slate-800/90 p-4 rounded-2xl shadow-panel">
                    <p className="text-xs text-slate-400">Số mẫu quan trắc</p>
                    <p className="font-mono text-2xl font-bold text-white mt-1 tabular-nums">
                        {summary.totalSamples}{' '}
                        <span className="text-xs font-sans font-normal text-slate-400">điểm đo</span>
                    </p>
                </div>

                <div className="bg-slate-900/90 border border-slate-800/90 p-4 rounded-2xl shadow-panel">
                    <div className="flex items-center justify-between">
                        <p className="text-xs text-slate-400">Dị thường bị chặn</p>
                        <ShieldAlert className="w-4 h-4 text-rose-400" aria-hidden="true" />
                    </div>
                    <p className="font-mono text-2xl font-bold text-rose-400 mt-1 tabular-nums">
                        {summary.anomalyCount}{' '}
                        <span className="text-xs font-sans font-normal text-slate-400">
                            điểm ({summary.anomalyRate}% mẫu)
                        </span>
                    </p>
                </div>

                <div className="bg-slate-900/90 border border-slate-800/90 p-4 rounded-2xl shadow-panel">
                    <div className="flex items-center justify-between">
                        <p className="text-xs text-slate-400">Đỉnh nhiễu lớn nhất</p>
                        <Activity className="w-4 h-4 text-sky-400" aria-hidden="true" />
                    </div>
                    {summary.peakAnomaly ? (
                        <p className="font-mono text-xl font-bold text-white mt-1 tabular-nums">
                            <span className="text-rose-400">{summary.peakAnomaly.rawRainfall}</span>
                            <span className="text-slate-500 mx-1.5">→</span>
                            <span className="text-emerald-400">{summary.peakAnomaly.cleanedRainfall}</span>{' '}
                            <span className="text-xs font-sans font-normal text-slate-400">mm/h</span>
                        </p>
                    ) : (
                        <p className="text-sm font-semibold text-emerald-400 mt-2">
                            Không phát hiện nhiễu
                        </p>
                    )}
                </div>

                <div className="bg-slate-900/90 border border-slate-800/90 p-4 rounded-2xl shadow-panel">
                    <div className="flex items-center justify-between">
                        <p className="text-xs text-slate-400">Nhiệt độ trung bình</p>
                        <Thermometer className="w-4 h-4 text-amber-400" aria-hidden="true" />
                    </div>
                    <p className="font-mono text-2xl font-bold text-amber-400 mt-1 tabular-nums">
                        {summary.avgTemp} <span className="text-sm font-normal text-slate-400">°C</span>
                    </p>
                </div>
            </section>

            {/* Controls Bar */}
            <section className="bg-slate-900/90 border border-slate-800/90 p-4 rounded-2xl flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-panel">
                <div className="flex flex-wrap items-center gap-3">
                    <label htmlFor="station-select" className="text-xs text-slate-300 font-medium">
                        Trạm quan trắc:
                    </label>
                    <select
                        id="station-select"
                        value={selectedStation}
                        onChange={(e) => setSelectedStation(e.target.value)}
                        className="bg-slate-950 border border-slate-700/80 rounded-xl px-3.5 py-2 text-sm text-white focus:border-sky-500 focus:outline-none"
                    >
                        {stations.map((s) => (
                            <option key={s.stationCode} value={s.stationCode}>
                                {s.stationCode} - {s.name}
                            </option>
                        ))}
                    </select>

                    <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium border ${
                            dataSource === 'api'
                                ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                                : dataSource === 'virtual-sensor'
                                    ? 'bg-cyan-500/10 text-cyan-300 border-cyan-500/30'
                                    : 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                        }`}
                    >
                        <Database className="w-3 h-3" aria-hidden="true" />
                        {dataSource === 'api'
                            ? 'SQL Server API'
                            : dataSource === 'virtual-sensor'
                                ? 'Virtual Sensor (Live)'
                                : 'Mock Fallback'}
                    </span>

                    <button
                        type="button"
                        onClick={() => setAutoRefresh((v) => !v)}
                        aria-pressed={autoRefresh}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors cursor-pointer ${
                            autoRefresh
                                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                                : 'bg-slate-950 text-slate-400 border-slate-700 hover:text-slate-200'
                        }`}
                    >
                        <Timer className="w-3 h-3" aria-hidden="true" />
                        {autoRefresh ? 'Live 5s: Bật' : 'Live 5s'}
                    </button>

                    {currentStationObj?.hasAnomaly && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-rose-500/15 text-rose-300 border border-rose-500/30">
                            <Zap className="w-3.5 h-3.5 text-rose-400" aria-hidden="true" />
                            Trạm đang có nhiễu Spike
                        </span>
                    )}
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                    <div className="flex flex-wrap items-center gap-1.5 bg-slate-950 border border-slate-800 rounded-xl p-1">
                        <button
                            type="button"
                            aria-pressed={showRaw}
                            onClick={() => setShowRaw((v) => !v)}
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                                showRaw
                                    ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                            }`}
                        >
                            Mưa thô (Raw)
                        </button>
                        <button
                            type="button"
                            aria-pressed={showClean}
                            onClick={() => setShowClean((v) => !v)}
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                                showClean
                                    ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                            }`}
                        >
                            Sau lọc (Clean)
                        </button>
                        <button
                            type="button"
                            aria-pressed={showTemp}
                            onClick={() => setShowTemp((v) => !v)}
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                                showTemp
                                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                            }`}
                        >
                            Nhiệt độ (°C)
                        </button>
                    </div>

                    {isAdmin && onOpenTelemetryModal && (
                        <button
                            type="button"
                            onClick={onOpenTelemetryModal}
                            className="inline-flex items-center gap-1.5 bg-cyan-600/20 hover:bg-cyan-600/30 border border-cyan-500/40 text-cyan-300 text-xs font-semibold px-3.5 py-2.5 rounded-xl transition-colors cursor-pointer"
                        >
                            <Radio className="w-4 h-4" aria-hidden="true" />
                            Cảm biến Ảo / Open-Meteo
                        </button>
                    )}

                    <button
                        type="button"
                        disabled={series.length === 0}
                        onClick={exportCsvForRStudio}
                        className="inline-flex items-center gap-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold px-4 py-2.5 rounded-xl transition-colors shadow-lg shadow-emerald-600/20"
                    >
                        <Download className="w-4 h-4" aria-hidden="true" />
                        Xuất experiment_data.csv (RStudio)
                    </button>
                </div>
            </section>

            {/* Line Chart Container */}
            <section className="bg-slate-900/90 border border-slate-800/90 p-5 sm:p-6 rounded-2xl shadow-panel">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
                    <div>
                        <h3 className="text-sm sm:text-base font-semibold text-white">
                            Biểu đồ đối chiếu tín hiệu trước và sau Pipeline lọc nhiễu 4 quy tắc ({selectedStation})
                        </h3>
                        <p className="text-xs text-slate-400 mt-0.5">
                            Điểm tam giác đỏ đánh dấu mẫu bất thường (Spike / OutOfRange) đã được thay thế bằng giá trị sạch.
                        </p>
                    </div>
                    <span className="inline-flex items-center gap-1.5 text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 px-2.5 py-1 rounded-lg self-start sm:self-auto">
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        Ngưỡng hợp lệ: [0, 300] mm/h
                    </span>
                </div>
                <div className="h-80 sm:h-96">
                    {loading ? (
                        <div className="h-full flex items-center justify-center text-sm text-slate-400">
                            Đang tải chuỗi thời gian của trạm {selectedStation}...
                        </div>
                    ) : series.length === 0 ? (
                        <div className="h-full flex items-center justify-center border border-dashed border-slate-800 rounded-xl text-sm text-slate-400">
                            Trạm {selectedStation} chưa có log dữ liệu mưa trong CSDL.
                        </div>
                    ) : !showRaw && !showClean && !showTemp ? (
                        <div className="h-full flex flex-col items-center justify-center border border-dashed border-slate-800 rounded-xl text-center p-6">
                            <p className="text-sm text-slate-300 font-medium">
                                Tất cả chuỗi dữ liệu đang bị ẩn.
                            </p>
                            <button
                                type="button"
                                onClick={() => {
                                    setShowRaw(true);
                                    setShowClean(true);
                                }}
                                className="mt-3 px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold"
                            >
                                Hiện lại Raw &amp; Clean
                            </button>
                        </div>
                    ) : (
                        <Line data={chartData} options={chartOptions} />
                    )}
                </div>
            </section>

            {/* Anomaly Quarantine Table */}
            <section className="bg-slate-900/90 border border-slate-800/90 rounded-2xl overflow-hidden shadow-panel">
                <div className="p-5 border-b border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                        <h3 className="text-sm sm:text-base font-semibold text-rose-300 flex items-center gap-2">
                            <AlertOctagon className="w-4 h-4 text-rose-400" aria-hidden="true" />
                            Nhật ký phát hiện và cách ly dữ liệu bất thường (IS_ANOMALY = TRUE)
                        </h3>
                        <p className="text-xs text-slate-400 mt-0.5">
                            Hiển thị chi tiết các mẫu bị bộ lọc 4 quy tắc chặn tại trạm {selectedStation}.
                        </p>
                    </div>

                    <div className="flex items-center gap-1 bg-slate-950 border border-slate-800 rounded-xl p-1 self-start sm:self-auto">
                        {ANOMALY_FILTERS.map((type) => (
                            <button
                                key={type}
                                type="button"
                                onClick={() => setAnomalyFilter(type)}
                                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                                    anomalyFilter === type
                                        ? 'bg-rose-600 text-white'
                                        : 'text-slate-400 hover:text-slate-200'
                                }`}
                            >
                                {type === 'ALL' ? 'Tất cả' : type}
                            </button>
                        ))}
                    </div>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full min-w-[760px] text-left text-sm">
                        <thead>
                            <tr className="bg-slate-950/70 text-slate-400 text-[11px] uppercase tracking-wider border-b border-slate-800/80">
                                <th className="py-3.5 px-5 font-semibold">Thời điểm</th>
                                <th className="py-3.5 px-4 font-semibold">Giá trị lỗi (Raw)</th>
                                <th className="py-3.5 px-4 font-semibold">Khôi phục (Clean)</th>
                                <th className="py-3.5 px-4 font-semibold">Loại nhiễu</th>
                                <th className="py-3.5 px-5 font-semibold">Lý do bị bộ lọc chặn (AnomalyReason)</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/70">
                            {filteredAnomalies.length === 0 ? (
                                <tr>
                                    <td colSpan={5} className="py-10 px-6 text-center text-sm text-slate-400">
                                        Trạm {selectedStation} không ghi nhận điểm nhiễu phù hợp bộ lọc hiện tại.
                                    </td>
                                </tr>
                            ) : (
                                filteredAnomalies.map((item, idx) => (
                                    <tr key={idx} className="hover:bg-slate-800/35 transition-colors">
                                        <td className="py-3.5 px-5 font-mono text-slate-200 tabular-nums">
                                            <div>{item.timestamp}</div>
                                            {item.fullTimestamp && (
                                                <div className="text-[10px] text-slate-500">{item.fullTimestamp}</div>
                                            )}
                                        </td>
                                        <td className="py-3.5 px-4 font-mono font-bold text-rose-400 tabular-nums">
                                            {item.rawRainfall} mm/h
                                        </td>
                                        <td className="py-3.5 px-4 font-mono font-bold text-emerald-400 tabular-nums">
                                            {item.cleanedRainfall} mm/h
                                        </td>
                                        <td className="py-3.5 px-4">
                                            <span
                                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-full border ${
                                                    item.anomalyType === 'Spike'
                                                        ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                                                        : 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                                                }`}
                                            >
                                                {item.anomalyType === 'Spike' ? (
                                                    <Zap className="w-3 h-3" aria-hidden="true" />
                                                ) : (
                                                    <AlertOctagon className="w-3 h-3" aria-hidden="true" />
                                                )}
                                                {item.anomalyType || 'Anomaly'}
                                            </span>
                                        </td>
                                        <td className="py-3.5 px-5 text-slate-200">
                                            {item.anomalyReason || 'Phát hiện dị thường bởi bộ lọc'}
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </section>
        </div>
    );
}
