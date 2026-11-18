import React, { useState } from 'react';
import {
    Chart as ChartJS,
    CategoryScale,
    LinearScale,
    PointElement,
    LineElement,
    Title,
    Tooltip,
    Legend
} from 'chart.js';
import { Line } from 'react-chartjs-2';
import mockSeries from '../mocks/mockWeatherSeries.json';
import mockStations from '../mocks/mockStations.json';
import { Download } from 'lucide-react';

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Title, Tooltip, Legend);

export default function CleansingChartPage() {
    const [selectedStation, setSelectedStation] = useState('ST03');

    const chartData = {
        labels: mockSeries.map((d) => d.timestamp),
        datasets: [
            {
                label: 'Lượng mưa thô (RawRainfall - Có gai nhiễu)',
                data: mockSeries.map((d) => d.rawRainfall),
                borderColor: '#EF4444',
                backgroundColor: 'rgba(239, 68, 68, 0.2)',
                borderDash: [6, 4],
                tension: 0.2,
                pointRadius: 4
            },
            {
                label: 'Lượng mưa sau lọc ClearGrid (CleanedRainfall)',
                data: mockSeries.map((d) => d.cleanedRainfall),
                borderColor: '#3B82F6',
                backgroundColor: 'rgba(59, 130, 246, 0.2)',
                borderWidth: 2.5,
                tension: 0.3,
                pointRadius: 4
            }
        ]
    };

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
        a.download = 'experiment_data.csv';
        a.click();
    };

    const anomalies = mockSeries.filter((d) => d.isAnomaly);

    return (
        <div className="space-y-6">
            <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                    <label className="text-xs text-slate-400 font-medium">Chọn trạm quan trắc:</label>
                    <select
                        value={selectedStation}
                        onChange={(e) => setSelectedStation(e.target.value)}
                        className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none"
                    >
                        {mockStations.map((s) => (
                            <option key={s.stationCode} value={s.stationCode}>
                                {s.stationCode} - {s.name}
                            </option>
                        ))}
                    </select>
                </div>
                <button
                    onClick={exportCsvForRStudio}
                    className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold px-4 py-2.5 rounded-lg transition"
                >
                    <Download className="w-4 h-4" />
                    Xuất file experiment_data.csv cho RStudio (An)
                </button>
            </div>

            <div className="bg-slate-900 border border-slate-800 p-6 rounded-xl">
                <h3 className="text-sm font-semibold text-white mb-4">
                    BIỂU ĐỒ ĐỐI CHIẾU TÍN HIỆU TRƯỚC VÀ SAU KHI QUA PIPELINE LỌC NHIỄU 4 QUY TẮC ({selectedStation})
                </h3>
                <div className="h-80">
                    <Line
                        data={chartData}
                        options={{
                            responsive: true,
                            maintainAspectRatio: false,
                            scales: {
                                y: { grid: { color: '#1E293B' }, ticks: { color: '#94A3B8' } },
                                x: { grid: { color: '#1E293B' }, ticks: { color: '#94A3B8' } }
                            },
                            plugins: {
                                legend: { labels: { color: '#E2E8F0' } }
                            }
                        }}
                    />
                </div>
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-800">
                    <h3 className="text-sm font-semibold text-rose-400">
                        NHẬT KÝ PHÁT HIỆN VÀ CÁCH LY DỮ LIỆU BẤT THƯỜNG (IS_ANOMALY = TRUE)
                    </h3>
                </div>
                <table className="w-full text-left text-sm">
                    <thead>
                        <tr className="bg-slate-800/60 text-slate-400 text-xs uppercase">
                            <th className="py-3 px-4">Thời điểm</th>
                            <th className="py-3 px-4">Giá trị lỗi (Raw)</th>
                            <th className="py-3 px-4">Giá trị khôi phục (Clean)</th>
                            <th className="py-3 px-4">Loại nhiễu (AnomalyType)</th>
                            <th className="py-3 px-4">Lý do bị bộ lọc chặn (AnomalyReason)</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800">
                        {anomalies.map((item, idx) => (
                            <tr key={idx} className="hover:bg-slate-800/30">
                                <td className="py-3 px-4 font-mono text-slate-300">{item.timestamp}</td>
                                <td className="py-3 px-4 font-mono font-bold text-rose-400">{item.rawRainfall} mm/h</td>
                                <td className="py-3 px-4 font-mono font-bold text-emerald-400">{item.cleanedRainfall} mm/h</td>
                                <td className="py-3 px-4">
                                    <span className="px-2.5 py-1 text-xs rounded bg-rose-500/20 text-rose-300 border border-rose-500/30">
                                        {item.anomalyType}
                                    </span>
                                </td>
                                <td className="py-3 px-4 text-slate-300">{item.anomalyReason}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
}