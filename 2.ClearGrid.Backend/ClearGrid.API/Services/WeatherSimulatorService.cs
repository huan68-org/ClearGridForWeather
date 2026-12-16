using ClearGrid.API.Data;
using ClearGrid.API.Models;
using Microsoft.EntityFrameworkCore;

namespace ClearGrid.API.Services;

public class WeatherSimulatorService
{
    private readonly ClearGridDbContext _context;
    private readonly DataCleansingService _cleansingService;
    private readonly SpatialGridService _spatialGridService;

    public WeatherSimulatorService(
        ClearGridDbContext context,
        DataCleansingService cleansingService,
        SpatialGridService spatialGridService)
    {
        _context = context;
        _cleansingService = cleansingService;
        _spatialGridService = spatialGridService;
    }

    public async Task<object> RunSimulationAsync(string scenarioMode)
    {
        var mode = (scenarioMode ?? "NOISY").Trim().ToUpperInvariant();
        var activeStations = await _context.Stations.Where(s => s.IsActive).ToListAsync();
        var cells = await _context.GridCells.OrderBy(g => g.Id).ToListAsync();
        var rng = Random.Shared;

        var activeIds = activeStations.Select(s => s.Id).ToList();
        var oldLogs = await _context.WeatherLogs.Where(w => activeIds.Contains(w.StationId)).ToListAsync();
        _context.WeatherLogs.RemoveRange(oldLogs);

        var baseTime = DateTime.Today.AddHours(14);
        const int pointCount = 12;
        var stationReadings = new List<StationRainReading>();
        var totalLogs = 0;
        var totalAnomalies = 0;

        foreach (var station in activeStations)
        {
            var r0 = mode == "HEAVY_RAIN" ? 25.0 : 8.0;
            var amplitude = mode == "HEAVY_RAIN" ? 85.0 : mode == "NORMAL" ? 20.0 : 58.0;
            var peak = 7.5;
            var sigma = 2.4;

            var rawPoints = new List<CleansingPointInput>(pointCount);
            for (var i = 0; i < pointCount; i++)
            {
                var gauss = r0 + amplitude * Math.Exp(-Math.Pow(i - peak, 2) / (2.0 * sigma * sigma));
                var noise = (rng.NextDouble() * 3.0) - 1.5;
                var val = Math.Max(0.0, Math.Round(gauss + noise, 1));
                rawPoints.Add(new CleansingPointInput(baseTime.AddMinutes(i * 5), val));
            }

            // Tiêm ~15% nhiễu cảm biến khi ở chế độ NOISY
            if (mode == "NOISY")
            {
                var spikeIdx = rng.Next(2, pointCount - 2);
                rawPoints[spikeIdx] = rawPoints[spikeIdx] with { RawRainfall = rawPoints[spikeIdx].RawRainfall + 120.0 };

                var outIdx = (spikeIdx + 3) % (pointCount - 2) + 1;
                var outVal = rng.Next(2) == 0 ? -15.0 : 380.0;
                rawPoints[outIdx] = rawPoints[outIdx] with { RawRainfall = outVal };
            }

            var cleansed = _cleansingService.CleanseSeries(rawPoints);
            foreach (var pt in cleansed)
            {
                _context.WeatherLogs.Add(new WeatherLog
                {
                    StationId = station.Id,
                    Timestamp = pt.Timestamp,
                    RawRainfall = pt.RawRainfall,
                    CleanedRainfall = pt.CleanedRainfall,
                    IsAnomaly = pt.IsAnomaly
                });
                totalLogs++;
                if (pt.IsAnomaly) totalAnomalies++;
            }

            var latestClean = cleansed.Last().CleanedRainfall;
            stationReadings.Add(new StationRainReading(station.StationCode, station.Latitude, station.Longitude, latestClean));
        }

        var evaluatedGrids = _spatialGridService.EvaluateGrids(cells, stationReadings, mode);
        var evalTime = DateTime.Now;

        foreach (var g in evaluatedGrids)
        {
            _context.GridTrafficLogs.Add(new GridTrafficLog
            {
                GridCellId = g.Id,
                Timestamp = evalTime,
                InterpolatedRain = g.InterpolatedRain,
                FloodDepthMm = g.FloodDepthMm,
                WtiiScore = g.WtiiScore,
                AlertLevel = g.AlertLevel,
                Recommendation = g.Recommendation
            });
        }

        await _context.SaveChangesAsync();

        return new
        {
            scenarioMode = mode,
            stationsProcessed = activeStations.Count,
            totalLogsGenerated = totalLogs,
            anomaliesDetected = totalAnomalies,
            grids = evaluatedGrids
        };
    }
}