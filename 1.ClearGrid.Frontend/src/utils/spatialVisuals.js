// Tiện ích tính toán & dựng hình không gian độ phân giải cao cho ClearGrid UTC:
// 1. Mặt nội suy liên tục IDW (Smooth Raster + Contour giống ArcMap)
// 2. Các đoạn tuyến đường thực tế khu vực Cầu Giấy - ĐH GTVT (Polyline giống Google Maps)

export const SURFACE_BOUNDS = [
    [21.018, 105.790], // South-West
    [21.042, 105.814]  // North-East
];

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

function idwValueAt(lat, lon, points, valueGetter) {
    if (!points || points.length === 0) return 0;
    let num = 0;
    let den = 0;
    for (let i = 0; i < points.length; i++) {
        const pt = points[i];
        const d = haversineKm(lat, lon, pt.lat, pt.lon);
        if (d < 0.002) return valueGetter(pt);
        const w = 1.0 / (d * d);
        num += w * valueGetter(pt);
        den += w;
    }
    return den > 0 ? num / den : 0;
}

// Chuyển đổi độ sâu ngập (mm) sang màu RGBA liên tục kiểu thủy văn / ArcMap
function floodDepthToRgba(depthMm) {
    if (depthMm <= 1.0) {
        return [16, 185, 129, 70]; // Xanh ngọc nhạt (thông thoáng)
    }
    if (depthMm < 15.0) {
        // Chuyển mượt Xanh ngọc (#10B981) -> Vàng chanh (#A3E635)
        const t = (depthMm - 1.0) / 14.0;
        const r = Math.round(16 + t * (217 - 16));
        const g = Math.round(185 + t * (205 - 185));
        const b = Math.round(129 + t * (40 - 129));
        const a = Math.round(90 + t * 50);
        return [r, g, b, a];
    }
    if (depthMm < 40.0) {
        // Chuyển mượt Vàng (#F59E0B) -> Cam đậm (#EA580C)
        const t = (depthMm - 15.0) / 25.0;
        const r = Math.round(245 + t * (239 - 245));
        const g = Math.round(180 + t * (92 - 180));
        const b = Math.round(11 + t * (32 - 11));
        const a = Math.round(145 + t * 40);
        return [r, g, b, a];
    }
    // >= 40mm: Đỏ cảnh báo (#EF4444) -> Đỏ thẫm (#B91C1C)
    const t = Math.min(1.0, (depthMm - 40.0) / 55.0);
    const r = Math.round(239 + t * (195 - 239));
    const g = Math.round(68 + t * (20 - 68));
    const b = Math.round(68 + t * (38 - 68));
    const a = Math.round(185 + t * 35);
    return [r, g, b, a];
}

/**
 * Sinh ảnh Raster nội suy IDW liên tục + đường đồng mức (contour 15mm & 40mm)
 * bằng Offscreen Canvas, trả về Data URL để gắn lên Leaflet ImageOverlay.
 */
export function buildContinuousIdwOverlay({
    stations = [],
    grids = [],
    scenario = 'NOISY',
    useRaw = false,
    isReplay = false,
    width = 160,
    height = 160
}) {
    if (typeof document === 'undefined') return '';

    const activeStations = stations
        .filter((s) => s.isActive !== false)
        .map((s) => ({
            lat: Number(s.latitude),
            lon: Number(s.longitude),
            rain: Math.max(0, Number(useRaw ? s.lastRawRain ?? 0 : s.lastCleanRain ?? 0))
        }));

    const anchorCells = grids.map((g) => ({
        lat: Number(g.centerLat),
        lon: Number(g.centerLon),
        alpha: Number(g.terrainAlpha ?? 1.2),
        cap: Number(g.drainageCapacity ?? 40.0)
    }));

    const mode = (scenario || 'NOISY').toUpperCase();
    const [[south, west], [north, east]] = SURFACE_BOUNDS;

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';

    const imgData = ctx.createImageData(width, height);
    const data = imgData.data;
    const depthGrid = new Float32Array(width * height);

    for (let py = 0; py < height; py++) {
        // py = 0 ở phía Bắc (north)
        const lat = north - ((py + 0.5) / height) * (north - south);
        for (let px = 0; px < width; px++) {
            const lon = west + ((px + 0.5) / width) * (east - west);

            const rain =
                !isReplay && mode === 'NORMAL'
                    ? 25.0
                    : !isReplay && mode === 'HEAVY_RAIN'
                        ? (useRaw ? 128.0 : 95.0)
                        : idwValueAt(lat, lon, activeStations, (p) => p.rain);

            const localAlpha =
                anchorCells.length > 0
                    ? idwValueAt(lat, lon, anchorCells, (p) => p.alpha)
                    : 1.25;
            const localCap =
                anchorCells.length > 0
                    ? idwValueAt(lat, lon, anchorCells, (p) => p.cap)
                    : 40.0;

            const depth = Math.max(0, localAlpha * rain - localCap);
            const idx = py * width + px;
            depthGrid[idx] = depth;

            const [r, g, b, a] = floodDepthToRgba(depth);
            const offset = idx * 4;
            data[offset] = r;
            data[offset + 1] = g;
            data[offset + 2] = b;
            data[offset + 3] = a;
        }
    }

    // Vẽ đường đồng mức (Iso-contour) mảnh tại 2 ngưỡng 15mm (Vàng) và 40mm (Đỏ)
    for (let py = 1; py < height - 1; py++) {
        for (let px = 1; px < width - 1; px++) {
            const idx = py * width + px;
            const d = depthGrid[idx];
            const neighbors = [
                depthGrid[idx - 1],
                depthGrid[idx + 1],
                depthGrid[idx - width],
                depthGrid[idx + width]
            ];

            const crosses40 = d >= 40.0 && neighbors.some((n) => n < 40.0);
            const crosses15 = d >= 15.0 && neighbors.some((n) => n < 15.0);

            if (crosses40 || crosses15) {
                const offset = idx * 4;
                if (crosses40) {
                    data[offset] = 254;
                    data[offset + 1] = 202;
                    data[offset + 2] = 202;
                    data[offset + 3] = 235;
                } else {
                    data[offset] = 254;
                    data[offset + 1] = 240;
                    data[offset + 2] = 138;
                    data[offset + 3] = 215;
                }
            }
        }
    }

    ctx.putImageData(imgData, 0, 0);
    return canvas.toDataURL('image/png');
}

// Tập các đoạn đường thực tế quanh ĐH GTVT - Cầu Giấy (mỗi đoạn ~180-350m)
// Đã gắn hệ số địa hình alpha thực tế theo từng đoạn (trục trũng vs đoạn cao)
const CAU_GIAY_ROAD_SEGMENTS = [
    // Trục Xuân Thủy - Cầu Giấy - Kim Mã (Tây -> Đông)
    { id: 'R01', corridor: 'Xuân Thủy - Cầu Giấy', name: 'Xuân Thủy (ĐH Quốc Gia)', coords: [[21.0368, 105.7895], [21.0363, 105.7932]], alpha: 1.15 },
    { id: 'R02', corridor: 'Xuân Thủy - Cầu Giấy', name: 'Nút giao Xuân Thủy - Cầu Giấy', coords: [[21.0363, 105.7932], [21.0342, 105.7965]], alpha: 1.25 },
    { id: 'R03', corridor: 'Xuân Thủy - Cầu Giấy', name: 'Đường Cầu Giấy (Chùa Hà)', coords: [[21.0342, 105.7965], [21.0314, 105.7998]], alpha: 1.32 },
    { id: 'R04', corridor: 'Xuân Thủy - Cầu Giấy', name: 'Nút giao Cầu Giấy - ĐH GTVT', coords: [[21.0314, 105.7998], [21.0285, 105.8035]], alpha: 1.44 },
    { id: 'R05', corridor: 'Xuân Thủy - Cầu Giấy', name: 'Kim Mã - Voi Phục (Thủ Lệ)', coords: [[21.0285, 105.8035], [21.0298, 105.8090], [21.0306, 105.8135]], alpha: 1.15 },

    // Trục Hoàng Quốc Việt (Tây -> Đông)
    { id: 'R06', corridor: 'Hoàng Quốc Việt', name: 'Hoàng Quốc Việt - Phạm Văn Đồng', coords: [[21.0462, 105.7888], [21.0454, 105.7945]], alpha: 1.08 },
    { id: 'R07', corridor: 'Hoàng Quốc Việt', name: 'Hoàng Quốc Việt - Nghĩa Tân', coords: [[21.0454, 105.7945], [21.0442, 105.8005]], alpha: 1.12 },
    { id: 'R08', corridor: 'Hoàng Quốc Việt', name: 'Nút giao Bưởi - Hoàng Quốc Việt', coords: [[21.0442, 105.8005], [21.0422, 105.8058]], alpha: 1.02 },

    // Trục Đường Bưởi (Bắc -> Nam)
    { id: 'R09', corridor: 'Đường Bưởi', name: 'Đường Bưởi (Vĩnh Phúc)', coords: [[21.0422, 105.8058], [21.0365, 105.8065]], alpha: 1.05 },
    { id: 'R10', corridor: 'Đường Bưởi', name: 'Đường Bưởi - Đội Cấn', coords: [[21.0365, 105.8065], [21.0320, 105.8050], [21.0285, 105.8035]], alpha: 1.12 },

    // Trục Nguyễn Khang dọc sông Tô Lịch (Bắc -> Nam) - Điểm nóng ngập
    { id: 'R11', corridor: 'Nguyễn Khang', name: 'Nguyễn Khang (Đầu Cầu Giấy)', coords: [[21.0314, 105.7998], [21.0272, 105.7990]], alpha: 1.35 },
    { id: 'R12', corridor: 'Nguyễn Khang', name: 'Nguyễn Khang - Cầu 361', coords: [[21.0272, 105.7990], [21.0225, 105.7988]], alpha: 1.48 },
    { id: 'R13', corridor: 'Nguyễn Khang', name: 'Nguyễn Khang - Cầu Hòa Mục', coords: [[21.0225, 105.7988], [21.0176, 105.8002]], alpha: 1.52 },

    // Trục Đường Láng (Bắc -> Nam)
    { id: 'R14', corridor: 'Đường Láng', name: 'Đường Láng - Cầu Giấy', coords: [[21.0285, 105.8035], [21.0252, 105.8022]], alpha: 1.28 },
    { id: 'R15', corridor: 'Đường Láng', name: 'Đường Láng - Chùa Láng', coords: [[21.0252, 105.8022], [21.0220, 105.8045]], alpha: 1.24 },
    { id: 'R16', corridor: 'Đường Láng', name: 'Đường Láng - Nguyễn Chí Thanh', coords: [[21.0220, 105.8045], [21.0180, 105.8085]], alpha: 1.18 },

    // Trục Chùa Láng - Nguyễn Chí Thanh & Trung Kính
    { id: 'R17', corridor: 'Chùa Láng - NCT', name: 'Phố Chùa Láng (ĐH Ngoại Thương)', coords: [[21.0252, 105.8022], [21.0235, 105.8085], [21.0218, 105.8128]], alpha: 1.16 },
    { id: 'R18', corridor: 'Yên Hòa - Trung Kính', name: 'Trung Kính - Yên Hòa', coords: [[21.0265, 105.7928], [21.0222, 105.7945], [21.0180, 105.7955]], alpha: 1.32 }
];

export function evaluateRoadSegments({
    stations = [],
    scenario = 'NOISY',
    useRaw = false,
    isReplay = false
}) {
    const activeStations = stations
        .filter((s) => s.isActive !== false)
        .map((s) => ({
            lat: Number(s.latitude),
            lon: Number(s.longitude),
            rain: Math.max(0, Number(useRaw ? s.lastRawRain ?? 0 : s.lastCleanRain ?? 0))
        }));

    const mode = (scenario || 'NOISY').toUpperCase();

    return CAU_GIAY_ROAD_SEGMENTS.map((seg, idx) => {
        const midIdx = Math.floor(seg.coords.length / 2);
        const [midLat, midLon] = seg.coords[midIdx];

        const rawRain =
            !isReplay && mode === 'NORMAL'
                ? 25.0
                : !isReplay && mode === 'HEAVY_RAIN'
                    ? (useRaw ? 128.0 : 95.0)
                    : idwValueAt(midLat, midLon, activeStations, (p) => p.rain);

        const rain = +rawRain.toFixed(1);
        const floodDepthMm = Math.max(0, +(seg.alpha * rain - 40.0).toFixed(1));
        const wtiiScore = Math.min(
            100,
            +((0.55 * (floodDepthMm / 60) + 0.45 * (rain / 90)) * 100).toFixed(1)
        );
        const alertLevel = floodDepthMm >= 40 ? 'DANGER' : floodDepthMm >= 15 ? 'WARNING' : 'SAFE';
        const recommendation =
            alertLevel === 'DANGER'
                ? 'Ngập sâu trên mặt đường! Khuyến nghị né đoạn này'
                : alertLevel === 'WARNING'
                    ? 'Đường trơn trượt, giảm tốc độ & tránh xe gầm thấp'
                    : 'Đoạn đường lưu thông bình thường';

        return {
            id: idx + 1,
            gridCode: seg.id,
            corridor: seg.corridor,
            roadSegmentName: seg.name,
            coords: seg.coords,
            centerLat: midLat,
            centerLon: midLon,
            terrainAlpha: seg.alpha,
            drainageCapacity: 40.0,
            interpolatedRain: rain,
            floodDepthMm,
            wtiiScore,
            alertLevel,
            recommendation
        };
    });
}
