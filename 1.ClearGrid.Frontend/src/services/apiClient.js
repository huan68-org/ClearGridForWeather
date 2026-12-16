import axios from 'axios';
import mockUsers from '../mocks/mockUsers.json';
import mockStations from '../mocks/mockStations.json';
import mockSeries from '../mocks/mockWeatherSeries.json';
import mockGridCells from '../mocks/mockGridCells.json';

// Đã nối với Backend .NET 8 tại http://localhost:5080/api (tự fallback sang Mock nếu Backend chưa bật)
export const USE_MOCK = false;

const apiClient = axios.create({
    baseURL: 'http://localhost:5080/api',
    timeout: 5000,
    headers: {
        'Content-Type': 'application/json'
    }
});

// Tự động đính kèm JWT token từ localStorage vào mọi request
apiClient.interceptors.request.use((config) => {
    try {
        const raw = localStorage.getItem('cleargrid_user');
        if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed?.token) {
                config.headers = config.headers || {};
                config.headers.Authorization = `Bearer ${parsed.token}`;
            }
        }
    } catch {
        // Bỏ qua nếu localStorage không hợp lệ
    }
    return config;
});

function haversineKm(lat1, lon1, lat2, lon2) {
    const R = 6371.0;
    const toRad = (deg) => (deg * Math.PI) / 180.0;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
        Math.sin(dLat / 2) ** 2 +
        Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function computeIdw(targetLat, targetLon, points, useRaw = false) {
    const active = (points || []).filter((p) => p.isActive !== false);
    if (active.length === 0) return 0;

    let numerator = 0;
    let denominator = 0;
    for (const pt of active) {
        const val = Number(useRaw ? pt.lastRawRain ?? 0 : pt.lastCleanRain ?? 0);
        const dist = haversineKm(targetLat, targetLon, pt.latitude, pt.longitude);
        if (dist < 0.001) return Math.max(0, val);
        const weight = 1.0 / dist ** 2;
        numerator += weight * Math.max(0, val);
        denominator += weight;
    }
    return denominator > 0 ? +(numerator / denominator).toFixed(1) : 0;
}

const ROAD_NAMES_4X4 = [
    'Hoàng Quốc Việt - Phạm Văn Đồng',
    'Hoàng Quốc Việt - Nghĩa Tân',
    'Nút giao Bưởi - HQV',
    'Đường Bưởi - Đội Cấn',
    'Trần Thái Tông - Duy Tân',
    'Xuân Thủy - Dịch Vọng Hậu',
    'Nút giao Cầu Giấy - ĐH GTVT',
    'Kim Mã - Voi Phục',
    'Công viên Cầu Giấy - Thành Thái',
    'Nguyễn Phong Sắc - Chùa Hà',
    'Cầu Giấy - Quan Hoa',
    'Đào Tấn - Liễu Giai',
    'Yên Hòa - Trung Kính',
    'Nguyễn Khang - Cầu 361',
    'Nguyễn Khang - Cầu Hòa Mục',
    'Đường Láng - Nguyễn Chí Thanh'
];

const ALPHA_4X4 = [1.05, 1.1, 1.0, 1.1, 1.15, 1.25, 1.4, 1.15, 1.2, 1.2, 1.35, 1.1, 1.3, 1.45, 1.5, 1.2];

export function generateGridTemplates(resolution = '3x3', baseGrids = mockGridCells) {
    if (resolution !== '4x4') {
        return baseGrids.length > 0 ? baseGrids : mockGridCells;
    }

    const latMin = 21.018;
    const latMax = 21.042;
    const lonMin = 105.790;
    const lonMax = 105.814;
    const stepLat = (latMax - latMin) / 4;
    const stepLon = (lonMax - lonMin) / 4;

    const cells = [];
    let idx = 0;
    for (let row = 0; row < 4; row++) {
        // Hàng 0 ở phía Bắc (latMax -> latMax - stepLat)
        const north = +(latMax - row * stepLat).toFixed(4);
        const south = +(north - stepLat).toFixed(4);
        for (let col = 0; col < 4; col++) {
            const west = +(lonMin + col * stepLon).toFixed(4);
            const east = +(west + stepLon).toFixed(4);
            const code = `G${String(idx + 1).padStart(2, '0')}`;
            cells.push({
                id: idx + 1,
                gridCode: code,
                roadSegmentName: ROAD_NAMES_4X4[idx] || `Khu vực ${code}`,
                centerLat: +((north + south) / 2).toFixed(4),
                centerLon: +((west + east) / 2).toFixed(4),
                bounds: [
                    [south, west],
                    [north, east]
                ],
                terrainAlpha: ALPHA_4X4[idx] ?? 1.2,
                drainageCapacity: 40.0
            });
            idx++;
        }
    }
    return cells;
}

export function evaluateGridMetrics(cells, stations, { scenario = 'NOISY', useRaw = false } = {}) {
    const mode = (scenario || 'NOISY').toUpperCase();
    return cells.map((g) => {
        const rain =
            mode === 'NORMAL'
                ? 25.0
                : mode === 'HEAVY_RAIN'
                    ? (useRaw ? 128.0 : 95.0)
                    : computeIdw(g.centerLat, g.centerLon, stations, useRaw);
        const alpha = Number(g.terrainAlpha ?? 1.2);
        const capacity = Number(g.drainageCapacity ?? 40.0);
        const flood = Math.max(0, +(alpha * rain - capacity).toFixed(1));
        const wtii = Math.min(100, +((0.55 * (flood / 60) + 0.45 * (rain / 90)) * 100).toFixed(1));
        const level = flood >= 40 ? 'DANGER' : flood >= 15 ? 'WARNING' : 'SAFE';
        const recommendation =
            level === 'DANGER'
                ? 'Ngập cục bộ sâu! Khuyến nghị phân luồng tránh nút giao'
                : level === 'WARNING'
                    ? 'Mặt đường trơn trượt, hạn chế xe gầm thấp & giảm tốc độ'
                    : 'Lưu thông an toàn bình thường';

        return {
            ...g,
            interpolatedRain: rain,
            floodDepthMm: flood,
            wtiiScore: wtii,
            alertLevel: level,
            recommendation
        };
    });
}

// ==================== AUTH APIS ====================

export async function loginApi(username, password) {
    if (!USE_MOCK) {
        try {
            const res = await apiClient.post('/auth/login', { username, password });
            return { user: res.data, source: 'api' };
        } catch (err) {
            // Chỉ báo lỗi xác thực khi Backend thực sự có AuthController (400/401); nếu 404 (chưa restart BE mới) hoặc offline thì fallback Mock
            if (err.response && err.response.status !== 404) {
                throw new Error(err.response.data?.message || 'Sai tài khoản hoặc mật khẩu.', { cause: err });
            }
        }
    }

    const found = mockUsers.find(
        (u) => u.username === username.trim() && u.password === password
    );
    if (!found) {
        throw new Error('Sai tài khoản hoặc mật khẩu! Thử: admin_utc / 123 hoặc viewer01 / 123');
    }
    return {
        user: {
            id: found.id,
            username: found.username,
            fullName: found.fullName,
            role: found.role,
            token: 'mock-offline-token'
        },
        source: 'mock'
    };
}

export async function registerApi(username, password, fullName) {
    if (!USE_MOCK) {
        try {
            const res = await apiClient.post('/auth/register', { username, password, fullName });
            return { user: res.data, source: 'api' };
        } catch (err) {
            if (err.response && err.response.status !== 404) {
                throw new Error(err.response.data?.message || 'Đăng ký tài khoản thất bại.', { cause: err });
            }
        }
    }

    const trimmed = username.trim();
    if (!trimmed) throw new Error('Tên đăng nhập không được để trống.');
    return {
        user: {
            id: Date.now(),
            username: trimmed,
            fullName: fullName?.trim() || trimmed,
            role: 'Viewer',
            token: 'mock-offline-token'
        },
        source: 'mock'
    };
}

// ==================== STATIONS APIS ====================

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
    try {
        const res = await apiClient.put(`/stations/${id}/toggle`);
        return res.data;
    } catch (err) {
        if (err.response?.status === 401 || err.response?.status === 403) {
            throw new Error(
                'Bạn không có quyền Admin hoặc phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại bằng tài khoản Admin.',
                { cause: err }
            );
        }
        throw new Error(err.response?.data?.message || 'Không thể cập nhật trạng thái trạm trên Backend.', { cause: err });
    }
}

export async function createStationApi(payload, source = 'api') {
    if (USE_MOCK || source === 'mock') {
        return {
            id: Date.now(),
            stationCode: payload.stationCode.trim().toUpperCase(),
            name: payload.name.trim(),
            latitude: Number(payload.latitude),
            longitude: Number(payload.longitude),
            isActive: Boolean(payload.isActive),
            lastRawRain: 0,
            lastCleanRain: 0,
            hasAnomaly: false
        };
    }
    try {
        const res = await apiClient.post('/stations', {
            stationCode: payload.stationCode.trim().toUpperCase(),
            name: payload.name.trim(),
            latitude: Number(payload.latitude),
            longitude: Number(payload.longitude),
            isActive: Boolean(payload.isActive)
        });
        return res.data;
    } catch (err) {
        if (err.response?.status === 401 || err.response?.status === 403) {
            throw new Error('Chỉ tài khoản Admin mới có quyền thêm trạm đo mới.', { cause: err });
        }
        throw new Error(err.response?.data?.message || 'Không thể tạo trạm mới.', { cause: err });
    }
}

// ==================== WEATHER & SIMULATION APIS ====================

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

export async function fetchGrids(scenario = 'NOISY', resolution = '3x3', stationsOverride = null) {
    if (!USE_MOCK) {
        try {
            const res = await apiClient.get('/grids', {
                params: { scenario, resolution }
            });
            const payload = res.data || {};
            const apiGrids = Array.isArray(payload.grids) ? payload.grids : [];
            if (resolution === '4x4' && apiGrids.length < 16) {
                const stList = stationsOverride || (await fetchStations()).data;
                const templates4x4 = generateGridTemplates('4x4', apiGrids);
                return {
                    grids: evaluateGridMetrics(templates4x4, stList, { scenario, useRaw: false }),
                    activeStationsUsed: payload.activeStationsUsed ?? stList.filter((s) => s.isActive).length,
                    source: 'api'
                };
            }
            return {
                grids: apiGrids,
                activeStationsUsed: payload.activeStationsUsed ?? 0,
                source: 'api'
            };
        } catch {
            // Fallback
        }
    }

    const templates = generateGridTemplates(resolution, mockGridCells);
    return {
        grids: evaluateGridMetrics(templates, stationsOverride || mockStations, { scenario, useRaw: false }),
        activeStationsUsed: (stationsOverride || mockStations).filter((s) => s.isActive).length,
        source: 'mock'
    };
}

export async function runSimulationApi(scenarioMode = 'NOISY', resolution = '3x3') {
    if (!USE_MOCK) {
        try {
            const res = await apiClient.post('/simulation/run', { scenarioMode });
            const payload = res.data || {};
            const { data: latestStations } = await fetchStations();
            let grids = Array.isArray(payload.grids) ? payload.grids : [];
            if (resolution === '4x4' && grids.length < 16) {
                grids = evaluateGridMetrics(generateGridTemplates('4x4', grids), latestStations, {
                    scenario: scenarioMode,
                    useRaw: false
                });
            }
            return {
                scenarioMode: payload.scenarioMode || scenarioMode,
                stationsProcessed: payload.stationsProcessed ?? latestStations.length,
                totalLogsGenerated: payload.totalLogsGenerated ?? 0,
                anomaliesDetected: payload.anomaliesDetected ?? 0,
                grids,
                stations: latestStations,
                source: 'api'
            };
        } catch (err) {
            if (err.response?.status === 401 || err.response?.status === 403) {
                throw new Error('Chỉ tài khoản Admin mới có quyền kích hoạt bộ giả lập Simulation.', { cause: err });
            }
            // Mất kết nối Backend -> fallback
        }
    }

    const templates = generateGridTemplates(resolution, mockGridCells);
    return {
        scenarioMode,
        stationsProcessed: mockStations.filter((s) => s.isActive).length,
        totalLogsGenerated: 60,
        anomaliesDetected: scenarioMode === 'NOISY' ? 3 : 0,
        grids: evaluateGridMetrics(templates, mockStations, { scenario: scenarioMode, useRaw: false }),
        stations: mockStations,
        source: 'mock'
    };
}

export async function fetchGridAblation(scenario = 'NOISY', resolution = '3x3', stations = [], cleanGrids = []) {
    if (!USE_MOCK) {
        try {
            const res = await apiClient.get('/grids/ablation', {
                params: { scenario, resolution }
            });
            if (res.data?.rawGrids && res.data?.cleanGrids) {
                return { ...res.data, source: 'api' };
            }
        } catch {
            // Backend chưa có /grids/ablation -> tính trực tiếp từ dữ liệu trạm thật
        }
    }

    const stList = stations.length > 0 ? stations : mockStations;
    const templates = generateGridTemplates(resolution, cleanGrids.length > 0 ? cleanGrids : mockGridCells);
    // Nếu ở chế độ NORMAL/HEAVY_RAIN nhưng muốn xem ảnh hưởng nhiễu, vẫn giữ raw từ trạm khi NOISY
    const rawGrids = evaluateGridMetrics(templates, stList, { scenario, useRaw: true });
    const cleaned = cleanGrids.length === templates.length
        ? cleanGrids
        : evaluateGridMetrics(templates, stList, { scenario, useRaw: false });

    return {
        rawGrids,
        cleanGrids: cleaned,
        source: stList === mockStations ? 'mock' : 'computed'
    };
}

export async function fetchGridHistory(stations = [], resolution = '3x3', scenario = 'NOISY') {
    if (!USE_MOCK) {
        try {
            const res = await apiClient.get('/grids/history', {
                params: { resolution }
            });
            if (Array.isArray(res.data?.frames) && res.data.frames.length > 0) {
                return { frames: res.data.frames, source: 'api' };
            }
        } catch {
            // Chưa có /grids/history -> dựng chuỗi 12 mốc 14:00->14:55 từ dữ liệu thật /api/weather/series
        }
    }

    const activeStations = (stations.length > 0 ? stations : mockStations).filter((s) => s.isActive);
    const seriesByCode = {};
    await Promise.all(
        activeStations.map(async (st) => {
            const { data } = await fetchWeatherSeries(st.stationCode);
            seriesByCode[st.stationCode] = data;
        })
    );

    const templates = generateGridTemplates(resolution, mockGridCells);
    const referenceSeries = Object.values(seriesByCode).find((arr) => arr.length > 0) || mockSeries;

    const frames = referenceSeries.map((pt, idx) => {
        const frameStations = activeStations.map((st) => {
            const stSeries = seriesByCode[st.stationCode];
            const row = stSeries?.[idx];
            const factor = scenario === 'HEAVY_RAIN' ? 1.45 : scenario === 'NORMAL' ? 0.45 : 1.0;
            const cleanRain = row ? +(Number(row.cleanedRainfall) * factor).toFixed(1) : st.lastCleanRain;
            const rawRain = row ? +(Number(row.rawRainfall) * factor).toFixed(1) : st.lastRawRain;
            return {
                ...st,
                lastCleanRain: Math.max(0, cleanRain),
                lastRawRain: rawRain,
                hasAnomaly: Boolean(row?.isAnomaly)
            };
        });

        const cleanGrids = evaluateGridMetrics(templates, frameStations, {
            scenario: 'NOISY', // tính IDW theo giá trị frameStations đã scale
            useRaw: false
        });
        const rawGrids = evaluateGridMetrics(templates, frameStations, {
            scenario: 'NOISY',
            useRaw: true
        });

        return {
            timestamp: pt.timestamp,
            stations: frameStations,
            grids: cleanGrids,
            rawGrids
        };
    });

    return { frames, source: 'live-series' };
}

export default apiClient;
