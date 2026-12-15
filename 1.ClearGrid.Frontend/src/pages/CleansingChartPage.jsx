import React, { useMemo, useState } from 'react';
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
import mockSeries from '../mocks/mockWeatherSeries.json';
import mockStations from '../mocks/mockStations.json';
import {
    Download,
    Activity,
    ShieldAlert,
    Thermometer,
    Zap,
    AlertOctagon,
    CheckCircle2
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

const ANOMALY_FILTERS = ['ALL', 'Spike', 'OutOfRange'];

export default function CleansingChartPage() {
    const [selectedStation, setSelectedStation] = useState('ST03');
    const [showRaw, setShowRaw] = useState(true);
    const [showClean, setShowClean] = useState(true);
    const [showTemp, setShowTemp] = useState(false);
    const [anomalyFilter, setAnomalyFilter] = useState('ALL');

    const anomalies = useMemo(() => mockSeries.filter((d) => d.isAnomaly), []);

    const summary = useMemo(() => {
        const peakAnomaly = anomalies.reduce(
            (max, curr) => (Math.abs(curr.rawRainfall) > Math.abs(max.rawRainfall) ? curr : max),
            anomalies[0]
        );
        const avgTemp = (
            mockSeries.reduce((acc, item) => acc + item.temperature, 0) / mockSeries.length
        ).toFixed(1);
        const cleanPeak = Math.max(...mockSeries.map((d) => d.cleanedRainfall));
        return {
            totalSamples: mockSeries.length,
            anomalyCount: anomalies.length,
            anomalyRate: Math.round((anomalies.length / mockSeries.length) * 100),
            peakAnomaly,
            avgTemp,
            cleanPeak
        };
    }, [anomalies]);

    const filteredAnomalies = useMemo(() => {
        if (anomalyFilter === 'ALL') return anomalies;
        return anomalies.filter((item) => item.anomalyType === anomalyFilter);
    }, [anomalies, anomalyFilter]);

    const chartData = useMemo(() => {
        const datasets = [];

        if (showRaw) {
            datasets.push({
                label: 'Lượng mưa thô (RawRainfall)',
                data: mockSeries.map((d) => d.rawRainfall),
                borderColor: '#FB7185',
                backgroundColor: 'rgba(251, 113, 133, 0.25)',
                borderWidth: 2,
                borderDash: [6, 4],
                tension: 0.2,
                yAxisID: 'y',
                pointStyle: mockSeries.map((d) => (d.isAnomaly ? 'triangle' : 'circle')),
                pointRadius: mockSeries.map((d) => (d.isAnomaly ? 7 : 3.5)),
                pointHoverRadius: mockSeries.map((d) => (d.isAnomaly ? 9 : 6)),
                pointBackgroundColor: mockSeries.map((d) => (d.isAnomaly ? '#F43F5E' : '#FB7185')),
                pointBorderColor: mockSeries.map((d) => (d.isAnomaly ? '#FFF1F2' : '#FB7185')),
                pointBorderWidth: mockSeries.map((d) => (d.isAnomaly ? 2 : 1))
            });
        }

        if (showClean) {
            datasets.push({
                label: 'Sau lọc ClearGrid (CleanedRainfall)',
                data: mockSeries.map((d) => d.cleanedRainfall),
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
                data: mockSeries.map((d) => d.temperature),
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
            labels: mockSeries.map((d) => d.timestamp),
            datasets
        };
    }, [showRaw, showClean, showTemp]);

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
                            const row = mockSeries[idx];
                            if (!row) return '';
                            const lines = [`Nhiệt độ: ${row.temperature} °C`];
                            if (row.isAnomaly) {
                                lines.push(`Cảnh báo [${row.anomalyType}]: ${row.anomalyReason}`);
                            }
                            return lines;
                        }
                    }
                }
            }
        }),
        [showTemp]
    );

    const exportCsvForRStudio = () => {
        const headers = 'Timestamp,RawRainfall,CleanedRainfall,Temperature,IsAnomaly,AnomalyType\n';
        const rows = mockSeries
            .map(
                (r) =>
                    `${r.timestamp},${r.rawRainfall},${r.cleanedRainfall},${r.temperature},${r.isAnomaly},${r.anomalyType}`
            )
            .join('\n');
        const blob = new Blob([headers + rows], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `experiment_data_${selectedStation}.csv`;
        a.click();
        URL.revokeObjectURL(url);
    };

    const currentStationObj = mockStations.find((s) => s.stationCode === selectedStation);

    return (
        <div className="space-y-6">
            {/* Summary Metrics Strip */}
            <section aria-label="Thống kê chuỗi thời gian lọc nhiễu" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="bg-slate-900/90 border border-slate-800/90 p-4 rounded-2xl shadow-panel">
                    <p className="text-xs text-slate-400">Số mẫu quan trắc</p>
                    <p className="font-mono text-2xl font-bold text-white mt-1 tabular-nums">
                        {summary.totalSamples}{' '}
                        <span className="text-xs font-sans font-normal text-slate-400">điểm (14:00–14:55)</span>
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
                    <p className="font-mono text-xl font-bold text-white mt-1 tabular-nums">
                        <span className="text-rose-400">{summary.peakAnomaly.rawRainfall}</span>
                        <span className="text-slate-500 mx-1.5">→</span>
                        <span className="text-emerald-400">{summary.peakAnomaly.cleanedRainfall}</span>{' '}
                        <span className="text-xs font-sans font-normal text-slate-400">mm/h</span>
                    </p>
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
                        {mockStations.map((s) => (
                            <option key={s.stationCode} value={s.stationCode}>
                                {s.stationCode} - {s.name}
                            </option>
                        ))}
                    </select>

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

                    <button
                        type="button"
                        onClick={exportCsvForRStudio}
                        className="inline-flex items-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold px-4 py-2.5 rounded-xl transition-colors shadow-lg shadow-emerald-600/20"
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
                            Điểm tam giác đỏ đánh dấu mẫu bất thường (Spike / OutOfRange) đã được thay thế bằng giá trị nội suy sạch.
                        </p>
                    </div>
                    <span className="inline-flex items-center gap-1.5 text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 px-2.5 py-1 rounded-lg self-start sm:self-auto">
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        Ngưỡng hợp lệ: [0, 300] mm/h
                    </span>
                </div>
                <div className="h-80 sm:h-96">
                    {!showRaw && !showClean && !showTemp ? (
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
                            Hiển thị chi tiết các mẫu bị bộ lọc 4 quy tắc chặn và giá trị khôi phục tương ứng.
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
                            {filteredAnomalies.map((item, idx) => (
                                <tr key={idx} className="hover:bg-slate-800/35 transition-colors">
                                    <td className="py-3.5 px-5 font-mono text-slate-200 tabular-nums">
                                        {item.timestamp}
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
                                            {item.anomalyType}
                                        </span>
                                    </td>
                                    <td className="py-3.5 px-5 text-slate-200">{item.anomalyReason}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </section>
        </div>
    );
}
