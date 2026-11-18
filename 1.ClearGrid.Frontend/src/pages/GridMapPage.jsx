import React, { useState } from 'react';
import { MapContainer, TileLayer, Rectangle, CircleMarker, Popup } from 'react-leaflet';
import initialGrids from '../mocks/mockGridCells.json';
import mockStations from '../mocks/mockStations.json';
import { CloudRain, Zap, ShieldAlert } from 'lucide-react';

export default function GridMapPage() {
    const [grids, setGrids] = useState(initialGrids);
    const [scenario, setScenario] = useState('NORMAL');

    const triggerScenario = (mode) => {
        setScenario(mode);
        if (mode === 'NORMAL') {
            setGrids(
                initialGrids.map((g) => ({
                    ...g,
                    interpolatedRain: 25.0,
                    floodDepthMm: 5.0,
                    wtiiScore: 18.0,
                    alertLevel: 'SAFE',
                    recommendation: 'Lưu thông an toàn bình thường'
                }))
            );
        } else if (mode === 'NOISY') {
            setGrids(initialGrids);
        } else if (mode === 'HEAVY_RAIN') {
            setGrids(
                initialGrids.map((g) => {
                    const rain = 95.0;
                    const flood = Math.max(0, +(g.terrainAlpha * rain - g.drainageCapacity).toFixed(1));
                    const wtii = Math.min(100, +((0.55 * (flood / 60) + 0.45 * (rain / 90)) * 100).toFixed(1));
                    const level = flood >= 40 ? 'DANGER' : flood >= 15 ? 'WARNING' : 'SAFE';
                    return {
                        ...g,
                        interpolatedRain: rain,
                        floodDepthMm: flood,
                        wtiiScore: wtii,
                        alertLevel: level,
                        recommendation:
                            level === 'DANGER'
                                ? 'Ngập cục bộ sâu! Khuyến nghị phân luồng tránh nút giao'
                                : 'Đường trơn trượt, giảm tốc độ'
                    };
                })
            );
        }
    };

    const getColor = (level) => {
        if (level === 'DANGER') return '#EF4444';
        if (level === 'WARNING') return '#F59E0B';
        return '#10B981';
    };

    return (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-col h-[620px]">
                <div className="flex items-center justify-between mb-3">
                    <h3 className="text-sm font-semibold text-white">
                        BẢN ĐỒ LƯỚI 3x3 (9 Ô LƯỚI IDW) CẢNH BÁO NGẬP KHU VỰC ĐH GTVT - CẦU GIẤY
                    </h3>
                    <span className="text-xs px-2.5 py-1 rounded bg-blue-500/20 text-blue-300">
                        Kịch bản: {scenario}
                    </span>
                </div>
                <div className="flex-1 rounded-xl overflow-hidden border border-slate-800">
                    <MapContainer center={[21.030, 105.802]} zoom={14} scrollWheelZoom={true}>
                        {/* Đổi sang CartoDB Dark Matter để tải mượt mà và khớp giao diện tối */}
                        {/* Sử dụng máy chủ Esri miễn phí, hiển thị rõ tên đường tiếng Việt và không cần API Key */}
                        <TileLayer
                            attribution='Tiles &copy; Esri &mdash; Source: Esri, DeLorme, NAVTEQ, USGS, Intermap, iPC, NRCAN, METI, TomTom'
                            url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}"
                        />
                        {grids.map((g) => (
                            <Rectangle
                                key={g.id}
                                bounds={g.bounds}
                                pathOptions={{
                                    color: getColor(g.alertLevel),
                                    weight: 2,
                                    fillOpacity: 0.35
                                }}
                            >
                                <Popup>
                                    <div className="text-xs space-y-1 text-slate-900">
                                        <p className="font-bold text-sm">
                                            {g.gridCode} - {g.roadSegmentName}
                                        </p>
                                        <p>Lượng mưa nội suy IDW: <b>{g.interpolatedRain} mm/h</b></p>
                                        <p>Độ sâu ngập ước tính: <b>{g.floodDepthMm} mm</b></p>
                                        <p>Chỉ số rủi ro WTII: <b>{g.wtiiScore} / 100</b></p>
                                        <p className="font-semibold text-rose-600">{g.recommendation}</p>
                                    </div>
                                </Popup>
                            </Rectangle>
                        ))}
                        {mockStations.map((st) => (
                            <CircleMarker
                                key={st.id}
                                center={[st.latitude, st.longitude]}
                                radius={8}
                                pathOptions={{
                                    color: st.hasAnomaly ? '#EF4444' : '#2563EB',
                                    fillColor: st.hasAnomaly ? '#EF4444' : '#3B82F6',
                                    fillOpacity: 0.9
                                }}
                            >
                                <Popup>
                                    <div className="text-xs text-slate-900">
                                        <p className="font-bold">{st.stationCode} - {st.name}</p>
                                        <p>Mưa thô: {st.lastRawRain} mm/h</p>
                                        <p>Mưa sau lọc: {st.lastCleanRain} mm/h</p>
                                        <p className="font-semibold">
                                            {st.hasAnomaly ? '⚠️ Trạm lỗi (Đã cách ly khỏi IDW)' : '✅ Trạm hợp lệ'}
                                        </p>
                                    </div>
                                </Popup>
                            </CircleMarker>
                        ))}
                    </MapContainer>
                </div>
            </div>

            <div className="lg:col-span-4 space-y-4">
                <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
                    <h3 className="text-sm font-semibold text-white">
                        BẢNG ĐIỀU KHIỂN BỘ GIẢ LẬP (SIMULATOR PANEL)
                    </h3>
                    <p className="text-xs text-slate-400">
                        Kích hoạt các kịch bản mô phỏng để kiểm chứng thuật toán lọc nhiễu và nội suy IDW:
                    </p>
                    <button
                        onClick={() => triggerScenario('NORMAL')}
                        className="w-full flex items-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition"
                    >
                        <CloudRain className="w-4 h-4" />
                        1. Chạy mưa nhỏ bình thường (Không nhiễu)
                    </button>
                    <button
                        onClick={() => triggerScenario('NOISY')}
                        className="w-full flex items-center gap-2 px-4 py-2.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold transition"
                    >
                        <Zap className="w-4 h-4" />
                        2. Tiêm 15% nhiễu cảm biến (Trạm ST03 lỗi vọt 215mm/h)
                    </button>
                    <button
                        onClick={() => triggerScenario('HEAVY_RAIN')}
                        className="w-full flex items-center gap-2 px-4 py-2.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold transition"
                    >
                        <ShieldAlert className="w-4 h-4" />
                        3. Mô phỏng mưa lớn 95mm/h gây ngập cục bộ Cầu Giấy
                    </button>
                </div>

                <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 max-h-[350px] overflow-y-auto space-y-2.5">
                    <h4 className="text-xs font-semibold uppercase text-slate-400">
                        Trạng thái 9 Ô lưới giao thông (IDW)
                    </h4>
                    {grids.map((g) => (
                        <div
                            key={g.id}
                            className="p-3 rounded-lg bg-slate-950 border border-slate-800 flex items-center justify-between gap-3 text-xs"
                        >
                            <div className="flex-1 min-w-0">
                                <p className="font-semibold text-white truncate">
                                    {g.gridCode} - {g.roadSegmentName}
                                </p>
                                <p className="text-slate-400 mt-0.5 truncate">{g.recommendation}</p>
                            </div>
                            <span
                                className={`px-2.5 py-1 rounded font-bold whitespace-nowrap flex-shrink-0 ${g.alertLevel === 'DANGER'
                                        ? 'bg-rose-500/20 text-rose-400'
                                        : g.alertLevel === 'WARNING'
                                            ? 'bg-amber-500/20 text-amber-400'
                                            : 'bg-emerald-500/20 text-emerald-400'
                                    }`}
                            >
                                {g.floodDepthMm} mm
                            </span>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}