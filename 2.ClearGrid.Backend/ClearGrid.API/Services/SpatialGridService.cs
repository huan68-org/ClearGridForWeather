using ClearGrid.API.Models;

namespace ClearGrid.API.Services;

public sealed record StationRainReading(
    string StationCode,
    double Latitude,
    double Longitude,
    double CleanRain
);

public sealed record GridEvaluationResult(
    int Id,
    string GridCode,
    string RoadSegmentName,
    double CenterLat,
    double CenterLon,
    double[][] Bounds,
    double TerrainAlpha,
    double DrainageCapacity,
    double InterpolatedRain,
    double FloodDepthMm,
    double WtiiScore,
    string AlertLevel,
    string Recommendation
);

/// <summary>
/// Dịch vụ tính khoảng cách Haversine, nội suy không gian IDW và mô hình hóa độ sâu ngập / chỉ số WTII.
/// </summary>
public class SpatialGridService
{
    private const double EarthRadiusKm = 6371.0;
    private const double IdwPower = 2.0;

    private static readonly Dictionary<string, (double CenterLat, double CenterLon, double[][] Bounds)> GridGeometry = new()
    {
        ["G01"] = (21.038, 105.794, [[21.034, 105.790], [21.042, 105.798]]),
        ["G02"] = (21.038, 105.802, [[21.034, 105.798], [21.042, 105.806]]),
        ["G03"] = (21.038, 105.810, [[21.034, 105.806], [21.042, 105.814]]),
        ["G04"] = (21.030, 105.794, [[21.026, 105.790], [21.034, 105.798]]),
        ["G05"] = (21.030, 105.802, [[21.026, 105.798], [21.034, 105.806]]),
        ["G06"] = (21.030, 105.810, [[21.026, 105.806], [21.034, 105.814]]),
        ["G07"] = (21.022, 105.794, [[21.018, 105.790], [21.026, 105.798]]),
        ["G08"] = (21.022, 105.802, [[21.018, 105.798], [21.026, 105.806]]),
        ["G09"] = (21.022, 105.810, [[21.018, 105.806], [21.026, 105.814]])
    };

    public IReadOnlyList<GridEvaluationResult> EvaluateGrids(
        IEnumerable<GridCell> cells,
        IReadOnlyCollection<StationRainReading> stationReadings,
        string scenario = "NOISY")
    {
        var mode = (scenario ?? "NOISY").Trim().ToUpperInvariant();
        var results = new List<GridEvaluationResult>();

        foreach (var cell in cells)
        {
            var geom = GridGeometry.TryGetValue(cell.GridCode, out var g)
                ? g
                : (CenterLat: 21.030, CenterLon: 105.802, Bounds: new[] { new[] { 21.026, 105.798 }, new[] { 21.034, 105.806 } });

            var interpolatedRain = mode switch
            {
                "NORMAL" => 25.0,
                "HEAVY_RAIN" => 95.0,
                _ => ComputeIdw(geom.CenterLat, geom.CenterLon, stationReadings)
            };

            var floodDepthMm = Math.Max(0.0, Math.Round(cell.TerrainAlpha * interpolatedRain - cell.DrainageCapacity, 1));
            var wtiiScore = Math.Min(100.0, Math.Round((0.55 * (floodDepthMm / 60.0) + 0.45 * (interpolatedRain / 90.0)) * 100.0, 1));
            var alertLevel = floodDepthMm >= 40.0 ? "DANGER" : floodDepthMm >= 15.0 ? "WARNING" : "SAFE";
            var recommendation = alertLevel switch
            {
                "DANGER" => "Ngập cục bộ sâu! Khuyến nghị phân luồng tránh nút giao",
                "WARNING" => "Mặt đường trơn trượt, hạn chế xe gầm thấp & giảm tốc độ",
                _ => "Lưu thông an toàn bình thường"
            };

            results.Add(new GridEvaluationResult(
                cell.Id,
                cell.GridCode,
                cell.RoadSegmentName,
                geom.CenterLat,
                geom.CenterLon,
                geom.Bounds,
                cell.TerrainAlpha,
                cell.DrainageCapacity,
                Math.Round(interpolatedRain, 1),
                floodDepthMm,
                wtiiScore,
                alertLevel,
                recommendation
            ));
        }

        return results;
    }

    public double ComputeIdw(double targetLat, double targetLon, IEnumerable<StationRainReading> points)
    {
        var numerator = 0.0;
        var denominator = 0.0;

        foreach (var pt in points)
        {
            var distKm = HaversineKm(targetLat, targetLon, pt.Latitude, pt.Longitude);
            if (distKm < 0.001)
                return pt.CleanRain;

            var weight = 1.0 / Math.Pow(distKm, IdwPower);
            numerator += weight * pt.CleanRain;
            denominator += weight;
        }

        return denominator > 0 ? numerator / denominator : 0.0;
    }

    public static double HaversineKm(double lat1, double lon1, double lat2, double lon2)
    {
        var dLat = (lat2 - lat1) * Math.PI / 180.0;
        var dLon = (lon2 - lon1) * Math.PI / 180.0;
        var a = Math.Sin(dLat / 2) * Math.Sin(dLat / 2) +
                Math.Cos(lat1 * Math.PI / 180.0) * Math.Cos(lat2 * Math.PI / 180.0) *
                Math.Sin(dLon / 2) * Math.Sin(dLon / 2);
        var c = 2 * Math.Atan2(Math.Sqrt(a), Math.Sqrt(1 - a));
        return EarthRadiusKm * c;
    }
}
