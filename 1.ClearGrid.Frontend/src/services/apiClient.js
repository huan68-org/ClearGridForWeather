import axios from 'axios';
import mockStations from '../mocks/mockStations.json';
import mockSeries from '../mocks/mockWeatherSeries.json';
import mockGridCells from '../mocks/mockGridCells.json';

// Đã nối với Backend .NET 8 tại http://localhost:5080/api (tự fallback sang Mock nếu Backend chưa bật)
export const USE_MOCK = false;

const apiClient = axios.create({
    baseURL: 'http://localhost:5080/api',
    timeout: 4000,
    headers: {
        'Content-Type': 'application/json'
    }
});

function buildMockGrids(scenario) {
    const mode = (scenario || 'NOISY').toUpperCase();
    if (mode === 'NORMAL') {
        return mockGridCells.map((g) => ({
            ...g,
            interpolatedRain: 25.0,
            floodDepthMm: 5.0,
            wtiiScore: 18.0,
            alertLevel: 'SAFE',
            recommendation: 'Lưu thông an toàn bình thường'
        }));
    }
    if (mode === 'HEAVY_RAIN') {
        return mockGridCells.map((g) => {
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
        });
    }
    return mockGridCells;
}

export async function fetchStations() {
    if (USE_MOCK) {
        return { data: mockStations, source: 'mock' };
    }
    try {
        const res = await apiClient.get('/stations');
        const list = Array.isArray(res.data) ? res.data : [];
        return {
            data: list.map((s) => ({
                ...s,
                lastRawRain: Number(s.lastRawRain ?? 0),
                lastCleanRain: Number(s.lastCleanRain ?? 0),
                hasAnomaly: Boolean(s.hasAnomaly)
            })),
            source: 'api'
        };
    } catch {
        return { data: mockStations, source: 'mock' };
    }
}

export async function toggleStationById(id, source = 'api') {
    if (USE_MOCK || source === 'mock') {
        return null;
    }
    const res = await apiClient.put(`/stations/${id}/toggle`);
    return res.data;
}

export async function fetchWeatherSeries(stationCode) {
    if (USE_MOCK) {
        return { data: mockSeries, source: 'mock' };
    }
    try {
        const res = await apiClient.get('/weather/series', {
            params: { stationCode }
        });
        return {
            data: Array.isArray(res.data) ? res.data : [],
            source: 'api'
        };
    } catch {
        return { data: mockSeries, source: 'mock' };
    }
}

export async function fetchGrids(scenario = 'NOISY') {
    if (USE_MOCK) {
        return {
            grids: buildMockGrids(scenario),
            activeStationsUsed: mockStations.filter((s) => s.isActive).length,
            source: 'mock'
        };
    }
    try {
        const res = await apiClient.get('/grids', {
            params: { scenario }
        });
        const payload = res.data || {};
        return {
            grids: Array.isArray(payload.grids) ? payload.grids : [],
            activeStationsUsed: payload.activeStationsUsed ?? 0,
            source: 'api'
        };
    } catch {
        return {
            grids: buildMockGrids(scenario),
            activeStationsUsed: mockStations.filter((s) => s.isActive).length,
            source: 'mock'
        };
    }
}

export async function downloadExperimentCsv(stationCode, fallbackSeries = []) {
    const fileName = `experiment_data_${stationCode || 'all'}.csv`;
    if (!USE_MOCK) {
        try {
            const res = await apiClient.get('/weather/export-csv', {
                params: stationCode ? { stationCode } : undefined,
                responseType: 'blob'
            });
            const url = URL.createObjectURL(res.data);
            const a = document.createElement('a');
            a.href = url;
            a.download = fileName;
            a.click();
            URL.revokeObjectURL(url);
            return 'api';
        } catch {
            // Fallback tạo CSV phía client nếu Backend chưa bật
        }
    }

    const headers = 'StationCode,Timestamp,RawRainfall,CleanedRainfall,Temperature,IsAnomaly,AnomalyType\n';
    const rows = fallbackSeries
        .map(
            (r) =>
                `${stationCode || 'ST03'},${r.timestamp},${r.rawRainfall},${r.cleanedRainfall},${r.temperature ?? 26.5},${r.isAnomaly},${r.anomalyType ?? 'None'}`
        )
        .join('\n');
    const blob = new Blob([headers + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
    return 'mock';
}

export default apiClient;
