// Tiện ích tính toán & dựng hình không gian độ phân giải cao cho ClearGrid UTC:
// 1. Mặt nội suy liên tục IDW (Smooth Raster + Contour giống ArcMap)
// 2. Các đoạn tuyến đường thực tế khu vực Cầu Giấy - ĐH GTVT (Polyline giống Google Maps)
// 3. Đồ thị giao thông & Bộ giải tìm đường né ngập Dijkstra cho AI Harness

export const SURFACE_BOUNDS = [
    [21.018, 105.790], // South-West
    [21.042, 105.814]  // North-East
];

export function haversineKm(lat1, lon1, lat2, lon2) {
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
        return [16, 185, 129, 70];
    }
    if (depthMm < 15.0) {
        const t = (depthMm - 1.0) / 14.0;
        const r = Math.round(16 + t * (217 - 16));
        const g = Math.round(185 + t * (205 - 185));
        const b = Math.round(129 + t * (40 - 129));
        const a = Math.round(90 + t * 50);
        return [r, g, b, a];
    }
    if (depthMm < 40.0) {
        const t = (depthMm - 15.0) / 25.0;
        const r = Math.round(245 + t * (239 - 245));
        const g = Math.round(180 + t * (92 - 180));
        const b = Math.round(11 + t * (32 - 11));
        const a = Math.round(145 + t * 40);
        return [r, g, b, a];
    }
    const t = Math.min(1.0, (depthMm - 40.0) / 55.0);
    const r = Math.round(239 + t * (195 - 239));
    const g = Math.round(68 + t * (20 - 68));
    const b = Math.round(68 + t * (38 - 68));
    const a = Math.round(185 + t * 35);
    return [r, g, b, a];
}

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

// Tập các đoạn đường thực tế quanh ĐH GTVT - Cầu Giấy kèm kết nối nút đồ thị (from -> to)
export const CAU_GIAY_ROAD_SEGMENTS = [
    // Trục Xuân Thủy - Cầu Giấy - Kim Mã (Tây -> Đông)
    { id: 'R01', from: 'DHQG', to: 'XUAN_THUY', corridor: 'Xuân Thủy - Cầu Giấy', name: 'Xuân Thủy (ĐH Quốc Gia)', coords: [[21.0368, 105.7895], [21.0363, 105.7932]], alpha: 1.15 },
    { id: 'R02', from: 'XUAN_THUY', to: 'CHUA_HA', corridor: 'Xuân Thủy - Cầu Giấy', name: 'Nút giao Xuân Thủy - Cầu Giấy', coords: [[21.0363, 105.7932], [21.0342, 105.7965]], alpha: 1.25 },
    { id: 'R03', from: 'CHUA_HA', to: 'CAU_GIAY', corridor: 'Xuân Thủy - Cầu Giấy', name: 'Đường Cầu Giấy (Chùa Hà)', coords: [[21.0342, 105.7965], [21.0314, 105.7998]], alpha: 1.32 },
    { id: 'R04', from: 'CAU_GIAY', to: 'UTC', corridor: 'Xuân Thủy - Cầu Giấy', name: 'Nút giao Cầu Giấy - ĐH GTVT', coords: [[21.0314, 105.7998], [21.0285, 105.8035]], alpha: 1.44 },
    { id: 'R05', from: 'UTC', to: 'KIM_MA', corridor: 'Xuân Thủy - Cầu Giấy', name: 'Kim Mã - Voi Phục (Thủ Lệ)', coords: [[21.0285, 105.8035], [21.0298, 105.8090], [21.0306, 105.8135]], alpha: 1.15 },

    // Trục Hoàng Quốc Việt (Tây -> Đông)
    { id: 'R06', from: 'PHAM_VAN_DONG', to: 'NGHIA_TAN', corridor: 'Hoàng Quốc Việt', name: 'Hoàng Quốc Việt - Phạm Văn Đồng', coords: [[21.0462, 105.7888], [21.0454, 105.7945]], alpha: 1.08 },
    { id: 'R07', from: 'NGHIA_TAN', to: 'BUOI_HQV', corridor: 'Hoàng Quốc Việt', name: 'Hoàng Quốc Việt - Nghĩa Tân', coords: [[21.0454, 105.7945], [21.0442, 105.8005]], alpha: 1.12 },
    { id: 'R08', from: 'BUOI_HQV', to: 'BUOI_NORTH', corridor: 'Hoàng Quốc Việt', name: 'Nút giao Bưởi - Hoàng Quốc Việt', coords: [[21.0442, 105.8005], [21.0422, 105.8058]], alpha: 1.02 },

    // Trục Đường Bưởi (Bắc -> Nam)
    { id: 'R09', from: 'BUOI_NORTH', to: 'BUOI_MID', corridor: 'Đường Bưởi', name: 'Đường Bưởi (Vĩnh Phúc)', coords: [[21.0422, 105.8058], [21.0365, 105.8065]], alpha: 1.05 },
    { id: 'R10', from: 'BUOI_MID', to: 'UTC', corridor: 'Đường Bưởi', name: 'Đường Bưởi - Đội Cấn', coords: [[21.0365, 105.8065], [21.0320, 105.8050], [21.0285, 105.8035]], alpha: 1.12 },

    // Trục Nguyễn Khang dọc sông Tô Lịch (Bắc -> Nam)
    { id: 'R11', from: 'CAU_GIAY', to: 'CAU_361', corridor: 'Nguyễn Khang', name: 'Nguyễn Khang (Đầu Cầu Giấy)', coords: [[21.0314, 105.7998], [21.0272, 105.7990]], alpha: 1.35 },
    { id: 'R12', from: 'CAU_361', to: 'NGUYEN_KHANG_MID', corridor: 'Nguyễn Khang', name: 'Nguyễn Khang - Cầu 361', coords: [[21.0272, 105.7990], [21.0225, 105.7988]], alpha: 1.48 },
    { id: 'R13', from: 'NGUYEN_KHANG_MID', to: 'HOA_MUC', corridor: 'Nguyễn Khang', name: 'Nguyễn Khang - Cầu Hòa Mục', coords: [[21.0225, 105.7988], [21.0176, 105.8002]], alpha: 1.52 },

    // Trục Đường Láng (Bắc -> Nam)
    { id: 'R14', from: 'UTC', to: 'LANG_CHUA_LANG', corridor: 'Đường Láng', name: 'Đường Láng - Cầu Giấy', coords: [[21.0285, 105.8035], [21.0252, 105.8022]], alpha: 1.28 },
    { id: 'R15', from: 'LANG_CHUA_LANG', to: 'LANG_MID', corridor: 'Đường Láng', name: 'Đường Láng - Chùa Láng', coords: [[21.0252, 105.8022], [21.0220, 105.8045]], alpha: 1.24 },
    { id: 'R16', from: 'LANG_MID', to: 'NGUYEN_CHI_THANH', corridor: 'Đường Láng', name: 'Đường Láng - Nguyễn Chí Thanh', coords: [[21.0220, 105.8045], [21.0180, 105.8085]], alpha: 1.18 },

    // Các tuyến kết nối ngang (Chùa Láng, Trần Thái Tông - Trung Kính, Nguyễn Phong Sắc, Nghĩa Tân)
    { id: 'R17', from: 'LANG_CHUA_LANG', to: 'CHUA_LANG_EAST', corridor: 'Chùa Láng - NCT', name: 'Phố Chùa Láng (ĐH Ngoại Thương)', coords: [[21.0252, 105.8022], [21.0235, 105.8085], [21.0218, 105.8128]], alpha: 1.16 },
    { id: 'R18', from: 'TRUNG_KINH_NORTH', to: 'YEN_HOA', corridor: 'Yên Hòa - Trung Kính', name: 'Trung Kính - Yên Hòa', coords: [[21.0265, 105.7928], [21.0222, 105.7945], [21.0180, 105.7955]], alpha: 1.32 },

    // Các đoạn nối hoàn chỉnh đồ thị đi vòng (Trần Thái Tông, Nguyễn Phong Sắc, Láng - Hòa Mục, Trung Hòa)
    { id: 'R19', from: 'XUAN_THUY', to: 'TRUNG_KINH_NORTH', corridor: 'Trần Thái Tông', name: 'Trần Thái Tông - Duy Tân', coords: [[21.0363, 105.7932], [21.0265, 105.7928]], alpha: 1.18 },
    { id: 'R20', from: 'CHUA_HA', to: 'NGHIA_TAN', corridor: 'Nguyễn Phong Sắc', name: 'Nguyễn Phong Sắc - Chùa Hà', coords: [[21.0342, 105.7965], [21.0454, 105.7945]], alpha: 1.14 },
    { id: 'R21', from: 'DHQG', to: 'PHAM_VAN_DONG', corridor: 'Phạm Văn Đồng', name: 'Phạm Văn Đồng (Mai Dịch - HQV)', coords: [[21.0368, 105.7895], [21.0462, 105.7888]], alpha: 1.10 },
    { id: 'R22', from: 'YEN_HOA', to: 'HOA_MUC', corridor: 'Trung Hòa - Yên Hòa', name: 'Yên Hòa - Cầu Hòa Mục', coords: [[21.0180, 105.7955], [21.0176, 105.8002]], alpha: 1.36 },
    { id: 'R23', from: 'HOA_MUC', to: 'NGUYEN_CHI_THANH', corridor: 'Đường Láng Nam', name: 'Đường Láng (Hòa Mục - NCT)', coords: [[21.0176, 105.8002], [21.0180, 105.8085]], alpha: 1.22 },
    { id: 'R24', from: 'KIM_MA', to: 'CHUA_LANG_EAST', corridor: 'Nguyễn Chí Thanh', name: 'Nguyễn Chí Thanh - Kim Mã', coords: [[21.0306, 105.8135], [21.0218, 105.8128]], alpha: 1.10 }
];

export const ROAD_LANDMARKS = [
    { id: 'UTC', label: 'Cổng ĐH Giao thông Vận tải (UTC)', aliases: ['utc', 'gtvt', 'giao thong van tai', 'cong truong', 'voi phuc'] },
    { id: 'PHAM_VAN_DONG', label: 'Hoàng Quốc Việt - Phạm Văn Đồng', aliases: ['pham van dong', 'pvd', 'hoang quoc viet', 'hqv', 'mai dich'] },
    { id: 'DHQG', label: 'ĐH Quốc Gia - Xuân Thủy', aliases: ['dhqg', 'quoc gia', 'xuan thuy', 'su pham'] },
    { id: 'BUOI_NORTH', label: 'Nút giao Bưởi - Hoàng Quốc Việt', aliases: ['buoi', 'duong buoi', 'cho buoi'] },
    { id: 'KIM_MA', label: 'Kim Mã - Thủ Lệ', aliases: ['kim ma', 'thu le'] },
    { id: 'CAU_361', label: 'Nguyễn Khang - Cầu 361', aliases: ['nguyen khang', 'cau 361', '361'] },
    { id: 'HOA_MUC', label: 'Cầu Hòa Mục (Cuối Nguyễn Khang)', aliases: ['hoa muc', 'cau hoa muc'] },
    { id: 'CHUA_LANG_EAST', label: 'Phố Chùa Láng (ĐH Ngoại Thương)', aliases: ['chua lang', 'ngoai thuong', 'ftu'] },
    { id: 'NGUYEN_CHI_THANH', label: 'Đường Láng - Nguyễn Chí Thanh', aliases: ['nguyen chi thanh', 'nct', 'duong lang'] },
    { id: 'YEN_HOA', label: 'Trung Kính - Yên Hòa', aliases: ['trung kinh', 'yen hoa', 'duy tan'] }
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

        let distKm = 0;
        for (let i = 0; i < seg.coords.length - 1; i++) {
            distKm += haversineKm(
                seg.coords[i][0],
                seg.coords[i][1],
                seg.coords[i + 1][0],
                seg.coords[i + 1][1]
            );
        }

        return {
            id: idx + 1,
            gridCode: seg.id,
            from: seg.from,
            to: seg.to,
            distanceKm: +distKm.toFixed(2),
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

function stripVietnameseTones(str) {
    return (str || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .replace(/Đ/g, 'D')
        .toLowerCase();
}

export function parseRouteIntentFromText(text, defaultVehicle = 'MOTORBIKE') {
    const clean = stripVietnameseTones(text);

    let vehicleType = defaultVehicle;
    if (clean.includes('o to') || clean.includes('oto') || clean.includes('xe hoi')) {
        vehicleType = 'CAR';
    } else if (clean.includes('xe dap dien') || clean.includes('xe dien') || clean.includes('dap dien')) {
        vehicleType = 'EBIKE';
    } else if (clean.includes('di bo') || clean.includes('bo')) {
        vehicleType = 'WALK';
    } else if (clean.includes('xe may') || clean.includes('gam thap') || clean.includes('xe ga')) {
        vehicleType = 'MOTORBIKE';
    }

    const hits = [];
    for (const lm of ROAD_LANDMARKS) {
        let bestPos = Infinity;
        for (const alias of lm.aliases) {
            const idx = clean.indexOf(alias);
            if (idx !== -1 && idx < bestPos) {
                bestPos = idx;
            }
        }
        if (bestPos !== Infinity) {
            hits.push({ id: lm.id, label: lm.label, pos: bestPos });
        }
    }
    hits.sort((a, b) => a.pos - b.pos);

    const originId = hits[0]?.id || 'UTC';
    let destId = hits[1]?.id || null;
    if (!destId) {
        // Nếu người dùng chỉ nhắc 1 địa điểm (VD: "Đi Nguyễn Khang lúc này ổn không?"), mặc định xuất phát từ UTC
        if (originId !== 'UTC') {
            destId = originId;
            return { originId: 'UTC', destId, vehicleType };
        }
        destId = 'PHAM_VAN_DONG';
    }
    return { originId, destId, vehicleType };
}

export function findSafeRouteDijkstra({
    originId = 'UTC',
    destId = 'PHAM_VAN_DONG',
    vehicleType = 'MOTORBIKE',
    roadSegments = []
}) {
    const segments = roadSegments.length > 0 ? roadSegments : evaluateRoadSegments({});
    const adj = {};

    const penaltyFactor =
        vehicleType === 'EBIKE' || vehicleType === 'WALK'
            ? 14
            : vehicleType === 'MOTORBIKE'
                ? 10
                : 4;

    for (const seg of segments) {
        if (!adj[seg.from]) adj[seg.from] = [];
        if (!adj[seg.to]) adj[seg.to] = [];

        const floodPenalty =
            seg.floodDepthMm >= 40
                ? penaltyFactor * 6
                : seg.floodDepthMm >= 15
                    ? penaltyFactor * 1.8
                    : 1;
        const cost = (seg.distanceKm || 0.3) * floodPenalty;

        adj[seg.from].push({ to: seg.to, seg, cost });
        adj[seg.to].push({ to: seg.from, seg, cost });
    }

    const dist = {};
    const prev = {};
    const visited = new Set();
    const nodes = Object.keys(adj);

    const originLabel = ROAD_LANDMARKS.find((l) => l.id === originId)?.label || originId;
    const destLabel = ROAD_LANDMARKS.find((l) => l.id === destId)?.label || destId;

    for (const n of nodes) dist[n] = Infinity;
    if (!(originId in dist) || !(destId in dist)) {
        return {
            originId,
            destId,
            originLabel,
            destLabel,
            bestRouteIds: [],
            avoidedSegments: segments.filter((s) => s.alertLevel === 'DANGER'),
            pathSegments: [],
            totalDistanceKm: 0,
            maxFloodMm: 0
        };
    }

    dist[originId] = 0;

    while (visited.size < nodes.length) {
        let u = null;
        let bestD = Infinity;
        for (const n of nodes) {
            if (!visited.has(n) && dist[n] < bestD) {
                bestD = dist[n];
                u = n;
            }
        }
        if (u === null || u === destId) break;
        visited.add(u);

        for (const edge of adj[u] || []) {
            if (visited.has(edge.to)) continue;
            const alt = dist[u] + edge.cost;
            if (alt < dist[edge.to]) {
                dist[edge.to] = alt;
                prev[edge.to] = { node: u, seg: edge.seg };
            }
        }
    }

    const pathSegments = [];
    let curr = destId;
    while (prev[curr]) {
        pathSegments.unshift(prev[curr].seg);
        curr = prev[curr].node;
    }

    const bestRouteIds = pathSegments.map((s) => s.gridCode);
    const avoidedSegments = segments.filter(
        (s) => !bestRouteIds.includes(s.gridCode) && (s.alertLevel === 'DANGER' || s.alertLevel === 'WARNING')
    );
    const totalDistanceKm = +pathSegments.reduce((acc, s) => acc + (s.distanceKm || 0), 0).toFixed(2);
    const maxFloodMm =
        pathSegments.length > 0 ? Math.max(...pathSegments.map((s) => s.floodDepthMm)) : 0;

    return {
        originId,
        destId,
        originLabel,
        destLabel,
        bestRouteIds,
        pathSegments,
        avoidedSegments,
        totalDistanceKm,
        maxFloodMm
    };
}
