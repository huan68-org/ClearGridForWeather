import React, { useState } from 'react';
import initialStations from '../mocks/mockStations.json';
import { Radio, AlertTriangle, CheckCircle2, Power } from 'lucide-react';

export default function StationManagementPage() {
    const [stations, setStations] = useState(initialStations);

    const toggleStation = (id) => {
        setStations((prev) =>
            prev.map((st) => (st.id === id ? { ...st, isActive: !st.isActive } : st))
        );
    };

    const activeCount = stations.filter((s) => s.isActive).length;
    const anomalyCount = stations.filter((s) => s.hasAnomaly).length;

    return (
        <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl flex items-center justify-between">
                    <div>
                        <p className="text-xs text-slate-400">Tổng số Trạm giả lập (Cầu Giấy)</p>
                        <p className="text-2xl font-bold text-white mt-1">{stations.length} Trạm</p>
                    </div>
                    <Radio className="w-8 h-8 text-blue-400" />
                </div>
                <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl flex items-center justify-between">
                    <div>
                        <p className="text-xs text-slate-400">Trạm đang hoạt động (Online)</p>
                        <p className="text-2xl font-bold text-emerald-400 mt-1">{activeCount} Trạm</p>
                    </div>
                    <CheckCircle2 className="w-8 h-8 text-emerald-400" />
                </div>
                <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl flex items-center justify-between">
                    <div>
                        <p className="text-xs text-slate-400">Trạm phát hiện nhiễu (IsAnomaly)</p>
                        <p className="text-2xl font-bold text-rose-400 mt-1">{anomalyCount} Trạm</p>
                    </div>
                    <AlertTriangle className="w-8 h-8 text-rose-400" />
                </div>
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
                    <h3 className="font-semibold text-white text-sm">
                        DANH SÁCH 6 ĐIỂM ĐO THỜI TIẾT GIẢ LẬP QUANH TRƯỜNG ĐH GTVT
                    </h3>
                </div>
                <table className="w-full text-left border-collapse text-sm">
                    <thead>
                        <tr className="bg-slate-800/60 text-slate-400 text-xs uppercase">
                            <th className="py-3 px-4">Mã Trạm</th>
                            <th className="py-3 px-4">Tên vị trí đặt trạm</th>
                            <th className="py-3 px-4">Tọa độ (Lat, Lon)</th>
                            <th className="py-3 px-4">Mưa thô (Raw)</th>
                            <th className="py-3 px-4">Mưa sau lọc (Clean)</th>
                            <th className="py-3 px-4">Trạng thái lọc</th>
                            <th className="py-3 px-4 text-right">Thao tác</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800">
                        {stations.map((st) => (
                            <tr key={st.id} className="hover:bg-slate-800/30">
                                <td className="py-3 px-4 font-mono font-semibold text-blue-400">{st.stationCode}</td>
                                <td className="py-3 px-4 font-medium text-white">{st.name}</td>
                                <td className="py-3 px-4 font-mono text-xs text-slate-400">
                                    {st.latitude.toFixed(4)}, {st.longitude.toFixed(4)}
                                </td>
                                <td className="py-3 px-4 font-mono text-rose-300">{st.lastRawRain} mm/h</td>
                                <td className="py-3 px-4 font-mono text-emerald-300">{st.lastCleanRain} mm/h</td>
                                <td className="py-3 px-4">
                                    {!st.isActive ? (
                                        <span className="px-2.5 py-1 text-xs rounded-full bg-slate-800 text-slate-400">
                                            Đã tắt
                                        </span>
                                    ) : st.hasAnomaly ? (
                                        <span className="px-2.5 py-1 text-xs rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/30">
                                            Phát hiện nhiễu Spike
                                        </span>
                                    ) : (
                                        <span className="px-2.5 py-1 text-xs rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                                            Tín hiệu sạch
                                        </span>
                                    )}
                                </td>
                                <td className="py-3 px-4 text-right">
                                    <button
                                        onClick={() => toggleStation(st.id)}
                                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 transition"
                                    >
                                        <Power className="w-3.5 h-3.5" />
                                        {st.isActive ? 'Tắt trạm' : 'Bật trạm'}
                                    </button>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
}