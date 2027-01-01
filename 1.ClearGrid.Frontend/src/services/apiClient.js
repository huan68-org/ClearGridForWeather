import axios from 'axios';
import mockUsers from '../mocks/mockUsers.json';
import mockStations from '../mocks/mockStations.json';
import mockSeries from '../mocks/mockWeatherSeries.json';
import mockGridCells from '../mocks/mockGridCells.json';
import {
    evaluateRoadSegments,
    findSafeRouteDijkstra,
    parseRouteIntentFromText
} from '../utils/spatialVisuals';

// Đã nối với Backend .NET 8 tại http://localhost:5080/api (tự fallback sang Mock / Telemetry Sandbox nếu Backend chưa bật)
export const USE_MOCK = false;
const LIVE_TELEMETRY_KEY = 'cleargrid_live_telemetry_v1';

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

// ==================== REAL-TIME TELEMETRY & VIRTUAL SENSOR HELPERS ====================

export function formatClockHms(date = new Date()) {
    const d = date instanceof Date ? date : new Date(date);
    const pad = (n) => String(n).padStart(2, '0');
    return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export function formatFullDateTime(date = new Date()) {
    const d = date instanceof Date ? date : new Date(date);
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function loadLiveTelemetry() {
    try {
        const raw = localStorage.getItem(LIVE_TELEMETRY_KEY);
        if (!raw) return null;
        return JSON.parse(raw);
    } catch {
        return null;
    }
}

function saveLiveTelemetry(state) {
    try {
        if (!state) {
            localStorage.removeItem(LIVE_TELEMETRY_KEY);
        } else {
            localStorage.setItem(LIVE_TELEMETRY_KEY, JSON.stringify(state));
        }
    } catch {
        // Bỏ qua nếu localStorage bị đầy
    }
}

/**
 * Bộ lọc 4 luật đồng bộ 100% thông số với DataCleansingService.cs (dùng làm fallback khi BE offline)
 */
export function cleansePointWith4Rules(stationCode, rawValue, history = [], temperature = 27.5, date = new Date()) {
    const raw = Number(rawValue);
    const recentClean = history
        .map((h) => Number(h.cleanedRainfall ?? h.rawRainfall))
        .filter((v) => Number.isFinite(v));
    const prevClean = recentClean.length > 0 ? recentClean[recentClean.length - 1] : Math.max(0, Math.min(300, raw));

    let cleaned = raw;
    let isAnomaly = false;
    let anomalyType = 'None';
    let anomalyReason = '';

    // Rule 1: Range check [0, 300]
    if (raw < 0) {
        isAnomaly = true;
        anomalyType = 'NegativeValue';
        cleaned = recentClean.length > 0 ? prevClean : 0;
        anomalyReason = `Giá trị âm phi vật lý (${raw} mm/h < 0). Đã nội suy về ${cleaned.toFixed(1)} mm/h.`;
    } else if (raw > 300) {
        isAnomaly = true;
        anomalyType = 'OverCeiling';
        cleaned = recentClean.length > 0 ? prevClean : 60;
        anomalyReason = `Vượt trần vật lý (${raw} mm/h > 300). Đã khử nhiễu về ${cleaned.toFixed(1)} mm/h.`;
    } else if (history.length >= 3 && history.slice(-3).every((h) => Math.abs(Number(h.rawRainfall) - raw) < 0.01)) {
        // Rule 3: Flatline (4 điểm liên tiếp giống hệt nhau)
        isAnomaly = true;
        anomalyType = 'Flatline';
        cleaned = prevClean;
        anomalyReason = `Cảm biến đóng băng 4 lần liên tiếp tại ${raw.toFixed(1)} mm/h (Flatline).`;
    } else if (history.length > 0) {
        // Rule 2: Derivative (> 25 mm/h mỗi phút hoặc bước nhảy cực lớn khi test thủ công)
        const prevDate = history[history.length - 1]?.fullTimestamp
            ? new Date(history[history.length - 1].fullTimestamp.replace(' ', 'T'))
            : null;
        const elapsedMin = prevDate && !Number.isNaN(prevDate.getTime())
            ? Math.max(1, (date.getTime() - prevDate.getTime()) / 60000)
            : 1;
        const derivative = Math.abs(raw - prevClean) / Math.min(elapsedMin, 2);

        if (derivative > 25.0) {
            isAnomaly = true;
            anomalyType = 'Spike';
            cleaned = prevClean;
            anomalyReason = `Đột biến dP/dt = ${derivative.toFixed(1)} mm/h/phút (> 25). Giữ giá trị ổn định ${cleaned.toFixed(1)} mm/h.`;
        } else if (recentClean.length >= 4) {
            // Rule 4: Z-Score cửa sổ trượt 5 phần tử
            const win = recentClean.slice(-5);
            const mean = win.reduce((acc, v) => acc + v, 0) / win.length;
            const variance = win.reduce((acc, v) => acc + (v - mean) ** 2, 0) / win.length;
            const std = Math.sqrt(variance);
            if (std > 0.5 && Math.abs(raw - mean) / std > 3.0) {
                isAnomaly = true;
                anomalyType = 'StatisticalOutlier';
                cleaned = +mean.toFixed(1);
                anomalyReason = `Bất thường Z-Score > 3.0 quanh trung vị cửa sổ ${mean.toFixed(1)} mm/h.`;
            }
        }
    }

    return {
        id: Date.now() + Math.floor(Math.random() * 1000),
        stationCode,
        timestamp: formatClockHms(date),
        fullTimestamp: formatFullDateTime(date),
        rawRainfall: +raw.toFixed(1),
        cleanedRainfall: +Math.max(0, cleaned).toFixed(1),
        temperature: +Number(temperature ?? 27.5).toFixed(1),
        isAnomaly,
        anomalyType,
        anomalyReason
    };
}

function appendPointToLiveStore(stationCode, record, mode = 'MANUAL') {
    const prev = loadLiveTelemetry() || {
        active: true,
        offlineOverride: true,
        mode,
        stationsOverride: {},
        seriesByStation: {}
    };
    const nextSeries = [...(prev.seriesByStation[stationCode] || []), record].slice(-48);
    const next = {
        ...prev,
        active: true,
        offlineOverride: true,
        mode,
        stationsOverride: {
            ...prev.stationsOverride,
            [stationCode]: {
                lastRawRain: record.rawRainfall,
                lastCleanRain: record.cleanedRainfall,
                hasAnomaly: record.isAnomaly,
                lastUpdated: record.fullTimestamp
            }
        },
        seriesByStation: {
            ...prev.seriesByStation,
            [stationCode]: nextSeries
        }
    };
    saveLiveTelemetry(next);
    return next;
}

function normalizeSeriesRow(row, stationCode) {
    const rawTs = row.timestamp || formatClockHms();
    const todayPrefix = formatFullDateTime().slice(0, 10);
    return {
        ...row,
        stationCode: row.stationCode || stationCode,
        timestamp: rawTs,
        fullTimestamp: row.fullTimestamp || (rawTs.length <= 8 ? `${todayPrefix} ${rawTs}` : rawTs),
        rawRainfall: Number(row.rawRainfall ?? 0),
        cleanedRainfall: Number(row.cleanedRainfall ?? 0),
        temperature: Number(row.temperature ?? 27.5),
        isAnomaly: Boolean(row.isAnomaly),
        anomalyType: row.anomalyType || 'None',
        anomalyReason: row.anomalyReason || ''
    };
}

export async function ingestManualWeatherApi({ stationCode, rawRainfall, temperature = 27.5, timestamp = new Date() }) {
    const date = timestamp instanceof Date ? timestamp : new Date(timestamp);
    if (!USE_MOCK) {
        try {
            const res = await apiClient.post('/weather/ingest', {
                stationCode,
                rawRainfall: Number(rawRainfall),
                timestamp: date.toISOString()
            });
            const normalized = normalizeSeriesRow(res.data || {}, stationCode);
            normalized.temperature = Number(temperature ?? 27.5);
            normalized.fullTimestamp = formatFullDateTime(date);
            // Xoá offlineOverride nếu BE ghi nhận thành công
            const live = loadLiveTelemetry();
            if (live?.offlineOverride) {
                saveLiveTelemetry({ ...live, offlineOverride: false, mode: 'MANUAL' });
            }
            return { record: normalized, source: 'api' };
        } catch (err) {
            if (err.response?.status === 401 || err.response?.status === 403) {
                throw new Error('Chỉ tài khoản Admin mới có quyền nạp dữ liệu cảm biến ảo.', { cause: err });
            }
        }
    }

    const live = loadLiveTelemetry();
    const existingHistory = live?.seriesByStation?.[stationCode] || [];
    const record = cleansePointWith4Rules(stationCode, rawRainfall, existingHistory, temperature, date);
    appendPointToLiveStore(stationCode, record, 'MANUAL');
    return { record, source: 'virtual-sensor' };
}

export async function syncOpenMeteoApi(mode = 'LIVE') {
    const normalizedMode = mode === 'YAGI_ARCHIVE' ? 'YAGI_ARCHIVE' : 'LIVE';
    if (!USE_MOCK) {
        try {
            const res = await apiClient.post('/weather/sync-openmeteo', { mode: normalizedMode });
            if (res.data) {
                const live = loadLiveTelemetry();
                if (live?.offlineOverride) {
                    saveLiveTelemetry({ ...live, offlineOverride: false, mode: normalizedMode });
                }
                return { ...res.data, source: 'api' };
            }
        } catch (err) {
            if (err.response?.status === 401 || err.response?.status === 403) {
                throw new Error('Chỉ tài khoản Admin mới có quyền đồng bộ Open-Meteo.', { cause: err });
            }
            // Backend chưa triển khai /weather/sync-openmeteo (404) hoặc offline -> gọi thẳng Open-Meteo API
        }
    }

    const stationRes = await fetchStations();
    const activeStations = (stationRes.data || mockStations).filter((s) => s.isActive);
    const stationOffsets = { ST01: 0, ST02: 1.4, ST03: 3.2, ST04: 2.1, ST05: 0.8, ST06: 0.4 };

    let baseRain;
    let baseTemp;
    let yagiHours = [];
    let openMeteoLabel = 'Open-Meteo Live (Cầu Giấy, Hà Nội)';

    if (normalizedMode === 'YAGI_ARCHIVE') {
        openMeteoLabel = 'Open-Meteo Archive — Siêu bão Yagi (07/09/2024)';
        const url =
            'https://archive-api.open-meteo.com/v1/archive?latitude=21.0281&longitude=105.8034&start_date=2024-09-07&end_date=2024-09-08&hourly=temperature_2m,rain&timezone=Asia%2FBangkok';
        const resp = await fetch(url);
        if (!resp.ok) {
            throw new Error(`Open-Meteo Archive trả về lỗi HTTP ${resp.status}`);
        }
        const json = await resp.json();
        const times = json?.hourly?.time || [];
        const rains = json?.hourly?.rain || [];
        const temps = json?.hourly?.temperature_2m || [];
        // Lấy 12 giờ đỉnh mưa bão Yagi (từ 12:00 đến 23:00 ngày 2024-09-07)
        yagiHours = times
            .map((t, i) => ({
                time: t,
                rain: Number(rains[i] ?? 0),
                temp: Number(temps[i] ?? 26.0)
            }))
            .slice(12, 24);
        if (yagiHours.length === 0) {
            throw new Error('Không lấy được dữ liệu lịch sử bão Yagi từ Open-Meteo Archive.');
        }
        const latest = yagiHours[yagiHours.length - 1];
        baseRain = latest.rain;
        baseTemp = latest.temp;
    } else {
        const url =
            'https://api.open-meteo.com/v1/forecast?latitude=21.0281&longitude=105.8034&current=temperature_2m,rain,precipitation&hourly=temperature_2m,rain&timezone=Asia%2FBangkok';
        const resp = await fetch(url);
        if (!resp.ok) {
            throw new Error(`Open-Meteo Live trả về lỗi HTTP ${resp.status}`);
        }
        const json = await resp.json();
        baseRain = Number(json?.current?.rain ?? json?.current?.precipitation ?? 0);
        baseTemp = Number(json?.current?.temperature_2m ?? 27.5);
    }

    let recordsIngested = 0;
    let lastRecords = [];

    if (normalizedMode === 'YAGI_ARCHIVE') {
        const prev = {
            active: true,
            offlineOverride: true,
            mode: 'OPEN_METEO_YAGI',
            stationsOverride: {},
            seriesByStation: {}
        };
        for (const st of activeStations) {
            const offset = baseRain > 0 ? (stationOffsets[st.stationCode] ?? 1.0) : 0;
            const series = [];
            for (const pt of yagiHours) {
                const rainVal = +(pt.rain * 3.2 + (pt.rain > 1 ? offset * 2.5 : 0)).toFixed(1);
                const dateObj = new Date(pt.time);
                const rec = cleansePointWith4Rules(st.stationCode, rainVal, series, pt.temp, dateObj);
                series.push(rec);
                recordsIngested++;
            }
            const tail = series[series.length - 1];
            prev.seriesByStation[st.stationCode] = series;
            prev.stationsOverride[st.stationCode] = {
                lastRawRain: tail.rawRainfall,
                lastCleanRain: tail.cleanedRainfall,
                hasAnomaly: tail.isAnomaly,
                lastUpdated: tail.fullTimestamp
            };
            lastRecords.push(tail);
        }
        saveLiveTelemetry(prev);
        return {
            label: openMeteoLabel,
            mode: normalizedMode,
            baseRain,
            baseTemp,
            stationsUpdated: activeStations.length,
            recordsIngested,
            sampleRecords: lastRecords,
            source: 'open-meteo-archive'
        };
    }

    // LIVE mode: đẩy từng trạm (thử qua /api/weather/ingest trước, nếu BE tắt tự lưu vào Live Store)
    const now = new Date();
    for (const st of activeStations) {
        const microRain = +(baseRain + (baseRain > 0.2 ? stationOffsets[st.stationCode] ?? 0.5 : 0)).toFixed(1);
        const res = await ingestManualWeatherApi({
            stationCode: st.stationCode,
            rawRainfall: microRain,
            temperature: baseTemp,
            timestamp: now
        });
        lastRecords.push(res.record);
        recordsIngested++;
    }

    return {
        label: openMeteoLabel,
        mode: normalizedMode,
        baseRain,
        baseTemp,
        stationsUpdated: activeStations.length,
        recordsIngested,
        sampleRecords: lastRecords,
        source: 'open-meteo-live'
    };
}

export async function runAutoStreamTickApi() {
    const { data: stations } = await fetchStations();
    const activeStations = (stations || mockStations).filter((s) => s.isActive);
    const now = new Date();
    const results = [];

    for (const st of activeStations) {
        const prevVal = Number(st.lastCleanRain ?? 20);
        const delta = +(Math.random() * 8 - 3.5).toFixed(1);
        const nextVal = Math.max(0, Math.min(130, +(prevVal + delta).toFixed(1)));
        const res = await ingestManualWeatherApi({
            stationCode: st.stationCode,
            rawRainfall: nextVal,
            temperature: 27.2,
            timestamp: now
        });
        results.push(res.record);
    }

    return {
        timestamp: formatClockHms(now),
        stationsUpdated: activeStations.length,
        records: results
    };
}

export async function resetWeatherSessionApi() {
    saveLiveTelemetry(null);
    if (!USE_MOCK) {
        try {
            await apiClient.delete('/weather/reset-session');
            return { reset: true, source: 'api' };
        } catch (err) {
            if (err.response?.status === 401 || err.response?.status === 403) {
                throw new Error('Chỉ tài khoản Admin mới có quyền reset phiên đo.', { cause: err });
            }
        }
    }
    return { reset: true, source: 'client' };
}

export function getTelemetryStatusMeta() {
    const live = loadLiveTelemetry();
    if (!live?.active) {
        return { active: false, mode: 'BASELINE', lastUpdated: null };
    }
    const overrides = Object.values(live.stationsOverride || {});
    const latest = overrides[overrides.length - 1]?.lastUpdated || null;
    return { active: true, mode: live.mode || 'LIVE', lastUpdated: latest };
}

// ==================== STATIONS APIS ====================

function applyLiveOverridesToStations(list) {
    const live = loadLiveTelemetry();
    if (!live?.offlineOverride || !live.stationsOverride) return list;
    return list.map((s) => {
        const ov = live.stationsOverride[s.stationCode];
        if (!ov) return s;
        return {
            ...s,
            lastRawRain: ov.lastRawRain,
            lastCleanRain: ov.lastCleanRain,
            hasAnomaly: ov.hasAnomaly
        };
    });
}

export async function fetchStations() {
    const live = loadLiveTelemetry();
    if (USE_MOCK || live?.offlineOverride) {
        return {
            data: applyLiveOverridesToStations(mockStations),
            source: live?.offlineOverride ? 'virtual-sensor' : 'mock'
        };
    }
    try {
        const res = await apiClient.get('/stations');
        const list = Array.isArray(res.data) ? res.data : [];
        return {
            data: applyLiveOverridesToStations(
                list.map((s) => ({
                    ...s,
                    lastRawRain: Number(s.lastRawRain ?? 0),
                    lastCleanRain: Number(s.lastCleanRain ?? 0),
                    hasAnomaly: Boolean(s.hasAnomaly)
                }))
            ),
            source: 'api'
        };
    } catch {
        return {
            data: applyLiveOverridesToStations(mockStations),
            source: live?.active ? 'virtual-sensor' : 'mock'
        };
    }
}

export async function toggleStationById(id, source = 'api') {
    if (USE_MOCK || source === 'mock' || source === 'virtual-sensor') {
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
    if (USE_MOCK || source === 'mock' || source === 'virtual-sensor') {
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
    const live = loadLiveTelemetry();
    if (live?.offlineOverride && live.seriesByStation?.[stationCode]?.length > 0) {
        return {
            data: live.seriesByStation[stationCode].map((r) => normalizeSeriesRow(r, stationCode)),
            source: 'virtual-sensor'
        };
    }
    if (USE_MOCK) {
        return { data: mockSeries.map((r) => normalizeSeriesRow(r, stationCode)), source: 'mock' };
    }
    try {
        const res = await apiClient.get('/weather/series', {
            params: { stationCode }
        });
        const rows = Array.isArray(res.data) ? res.data : [];
        return {
            data: rows.map((r) => normalizeSeriesRow(r, stationCode)),
            source: 'api'
        };
    } catch {
        if (live?.seriesByStation?.[stationCode]?.length > 0) {
            return {
                data: live.seriesByStation[stationCode].map((r) => normalizeSeriesRow(r, stationCode)),
                source: 'virtual-sensor'
            };
        }
        return { data: mockSeries.map((r) => normalizeSeriesRow(r, stationCode)), source: 'mock' };
    }
}

export async function downloadExperimentCsv(stationCode, fallbackSeries = []) {
    const stamp = formatFullDateTime().replace(/[: ]/g, '-');
    const fileName = `experiment_data_${stationCode || 'all'}_${stamp}.csv`;
    const live = loadLiveTelemetry();

    if (!USE_MOCK && !live?.offlineOverride) {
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
            // Fallback tạo CSV phía client với đầy đủ cột thời gian thực
        }
    }

    const activeSeries =
        live?.seriesByStation?.[stationCode]?.length > 0
            ? live.seriesByStation[stationCode]
            : fallbackSeries;

    const headers =
        '\uFEFFStationCode,FullTimestamp,Timestamp,RawRainfall,CleanedRainfall,Temperature,IsAnomaly,AnomalyType,AnomalyReason\n';
    const rows = activeSeries
        .map((r) => {
            const norm = normalizeSeriesRow(r, stationCode || 'ST03');
            const reasonSafe = `"${String(norm.anomalyReason || '').replace(/"/g, '""')}"`;
            return `${norm.stationCode},${norm.fullTimestamp},${norm.timestamp},${norm.rawRainfall},${norm.cleanedRainfall},${norm.temperature},${norm.isAnomaly},${norm.anomalyType},${reasonSafe}`;
        })
        .join('\n');
    const blob = new Blob([headers + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
    return live?.offlineOverride ? 'virtual-sensor' : 'mock';
}

export async function fetchGrids(scenario = 'NOISY', resolution = '3x3', stationsOverride = null) {
    const live = loadLiveTelemetry();
    if (!USE_MOCK && !live?.offlineOverride) {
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

    const fallbackStations = stationsOverride || applyLiveOverridesToStations(mockStations);
    const templates = generateGridTemplates(resolution, mockGridCells);
    return {
        grids: evaluateGridMetrics(templates, fallbackStations, { scenario, useRaw: false }),
        activeStationsUsed: fallbackStations.filter((s) => s.isActive).length,
        source: live?.offlineOverride ? 'virtual-sensor' : 'mock'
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

// ==================== AI HARNESS ROUTE ADVISOR APIS ====================

const VEHICLE_THRESHOLDS = {
    MOTORBIKE: { label: 'Xe máy', safeLimitMm: 15 },
    EBIKE: { label: 'Xe đạp điện / Đi bộ', safeLimitMm: 10 },
    CAR: { label: 'Ô tô', safeLimitMm: 35 },
    WALK: { label: 'Đi bộ', safeLimitMm: 8 }
};

export async function askRouteAdvisorApi({
    message,
    vehicleType = 'MOTORBIKE',
    stations = null,
    scenario = 'NOISY'
}) {
    const trimmed = String(message || '').trim();
    if (!trimmed) {
        throw new Error('Vui lòng nhập điểm xuất phát và điểm đến cần tư vấn.');
    }

    if (!USE_MOCK) {
        try {
            const res = await apiClient.post('/chat/route-advice', {
                message: trimmed,
                vehicleType
            });
            if (res.data?.replyText) {
                return { ...res.data, source: 'api' };
            }
        } catch {
            // Backend chưa triển khai /api/chat/route-advice -> dùng Harness nội suy + Dijkstra thời gian thực phía client
        }
    }

    const stList = stations && stations.length > 0 ? stations : (await fetchStations()).data;
    const roadSegments = evaluateRoadSegments({
        stations: stList,
        scenario,
        useRaw: false
    });

    const intent = parseRouteIntentFromText(trimmed, vehicleType);
    const route = findSafeRouteDijkstra({
        originId: intent.originId,
        destId: intent.destId,
        vehicleType: intent.vehicleType,
        roadSegments
    });

    const vehicleMeta = VEHICLE_THRESHOLDS[intent.vehicleType] || VEHICLE_THRESHOLDS.MOTORBIKE;
    const streetPath = route.pathSegments.map((s) => s.roadSegmentName).join(' -> ');
    const dangerOrWarningAvoided = route.avoidedSegments.slice(0, 3);

    const statusSummary =
        route.maxFloodMm >= vehicleMeta.safeLimitMm
            ? `Cảnh báo: Ngập sâu nhất dọc tuyến đạt ${route.maxFloodMm} mm/h (vượt ngưỡng an toàn ${vehicleMeta.safeLimitMm} mm của ${vehicleMeta.label}).`
            : `Tuyến tối ưu có độ sâu ngập đỉnh chỉ ${route.maxFloodMm} mm/h (nằm trong ngưỡng an toàn ${vehicleMeta.safeLimitMm} mm cho ${vehicleMeta.label}).`;

    const avoidedText =
        dangerOrWarningAvoided.length > 0
            ? `\nCác đoạn cần tránh (đã loại khỏi lộ trình): ${dangerOrWarningAvoided
                  .map((s) => `${s.roadSegmentName} (${s.floodDepthMm} mm - ${s.alertLevel})`)
                  .join('; ')}.`
            : '\nHiện không có điểm ngập nặng nào cắt ngang hành lang di chuyển chính.';

    const replyText = [
        `Lộ trình đề xuất cho ${vehicleMeta.label} (${route.originLabel} -> ${route.destLabel}):`,
        `Tuyến đi: ${streetPath} (Tổng ~${route.totalDistanceKm} km).`,
        statusSummary,
        avoidedText
    ]
        .join('\n')
        .trim();

    const dangerCount = roadSegments.filter((r) => r.alertLevel === 'DANGER').length;
    const warningCount = roadSegments.filter((r) => r.alertLevel === 'WARNING').length;

    const toolTrace = [
        {
            tool: 'intent_parser',
            summary: `Nhận diện: ${route.originLabel} -> ${route.destLabel} | Phương tiện: ${vehicleMeta.label} (ngưỡng ${vehicleMeta.safeLimitMm} mm)`
        },
        {
            tool: 'gis_flood_inspector',
            summary: `Quét ${roadSegments.length} đoạn đường Cầu Giấy theo dữ liệu IDW sạch: ${dangerCount} DANGER, ${warningCount} WARNING.`
        },
        {
            tool: 'dijkstra_safe_router',
            summary: `Chọn [${route.bestRouteIds.join(', ')}] (${route.totalDistanceKm} km, ngập max ${route.maxFloodMm} mm), tránh ${route.avoidedSegments.length} đoạn ngập.`
        }
    ];

    return {
        originId: route.originId,
        destId: route.destId,
        originLabel: route.originLabel,
        destLabel: route.destLabel,
        vehicleType: intent.vehicleType,
        bestRouteIds: route.bestRouteIds,
        avoidedIds: route.avoidedSegments.map((s) => s.id),
        pathSegments: route.pathSegments,
        avoidedSegments: route.avoidedSegments,
        totalDistanceKm: route.totalDistanceKm,
        maxFloodMm: route.maxFloodMm,
        replyText,
        toolTrace,
        source: 'client-harness'
    };
}

export default apiClient;
