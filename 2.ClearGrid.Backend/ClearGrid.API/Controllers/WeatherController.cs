using System.Globalization;
using System.Text;
using ClearGrid.API.Data;
using ClearGrid.API.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ClearGrid.API.Models;


namespace ClearGrid.API.Controllers;

[ApiController]
[Route("api/[controller]")]
public class WeatherController : ControllerBase
{
    private readonly ClearGridDbContext _context;
    private readonly DataCleansingService _cleansingService;

    public WeatherController(ClearGridDbContext context, DataCleansingService cleansingService)
    {
        _context = context;
        _cleansingService = cleansingService;
    }

    // GET: /api/weather/series?stationId=3 hoặc ?stationCode=ST03
    [HttpGet("series")]
    public async Task<IActionResult> GetSeries([FromQuery] int? stationId, [FromQuery] string? stationCode)
    {
        var query = _context.WeatherLogs
            .Include(w => w.Station)
            .AsQueryable();

        if (stationId.HasValue)
        {
            query = query.Where(w => w.StationId == stationId.Value);
        }
        else if (!string.IsNullOrWhiteSpace(stationCode))
        {
            var code = stationCode.Trim().ToUpperInvariant();
            query = query.Where(w => w.Station != null && w.Station.StationCode.ToUpper() == code);
        }

        var logs = await query
            .OrderBy(w => w.Timestamp)
            .ToListAsync();

        var cleansed = _cleansingService.CleanseSeries(
            logs.Select(w => new CleansingPointInput(w.Timestamp, w.RawRainfall))
        );

        var result = logs.Select((w, idx) =>
        {
            var evaluated = cleansed[idx];
            var cleanVal = w.CleanedRainfall;
            var temperature = Math.Round(27.6 - Math.Min(2.2, cleanVal * 0.025), 1);

            return new
            {
                w.Id,
                w.StationId,
                stationCode = w.Station?.StationCode ?? string.Empty,
                timestamp = w.Timestamp.ToString("HH:mm"),
                w.RawRainfall,
                cleanedRainfall = cleanVal,
                temperature,
                isAnomaly = w.IsAnomaly || evaluated.IsAnomaly,
                anomalyType = evaluated.AnomalyType,
                anomalyReason = evaluated.AnomalyReason
            };
        });

        return Ok(result);
    }

    // GET: /api/weather/export-csv?stationCode=ST03
    [HttpGet("export-csv")]
    public async Task<IActionResult> ExportCsv([FromQuery] string? stationCode)
    {
        var query = _context.WeatherLogs
            .Include(w => w.Station)
            .AsQueryable();

        if (!string.IsNullOrWhiteSpace(stationCode))
        {
            var code = stationCode.Trim().ToUpperInvariant();
            query = query.Where(w => w.Station != null && w.Station.StationCode.ToUpper() == code);
        }

        var logs = await query
            .OrderBy(w => w.StationId)
            .ThenBy(w => w.Timestamp)
            .ToListAsync();

        var sb = new StringBuilder();
        sb.AppendLine("StationCode,Timestamp,RawRainfall,CleanedRainfall,Temperature,IsAnomaly,AnomalyType");

        foreach (var group in logs.GroupBy(l => l.StationId))
        {
            var ordered = group.OrderBy(x => x.Timestamp).ToList();
            var evaluated = _cleansingService.CleanseSeries(
                ordered.Select(x => new CleansingPointInput(x.Timestamp, x.RawRainfall))
            );

            for (var i = 0; i < ordered.Count; i++)
            {
                var row = ordered[i];
                var ev = evaluated[i];
                var temp = Math.Round(27.6 - Math.Min(2.2, row.CleanedRainfall * 0.025), 1);
                var code = row.Station?.StationCode ?? $"ST{row.StationId:D2}";
                sb.AppendLine(string.Join(",",
                    code,
                    row.Timestamp.ToString("HH:mm"),
                    row.RawRainfall.ToString(CultureInfo.InvariantCulture),
                    row.CleanedRainfall.ToString(CultureInfo.InvariantCulture),
                    temp.ToString(CultureInfo.InvariantCulture),
                    (row.IsAnomaly || ev.IsAnomaly).ToString().ToLowerInvariant(),
                    ev.AnomalyType));
            }
        }

        var bytes = Encoding.UTF8.GetPreamble().Concat(Encoding.UTF8.GetBytes(sb.ToString())).ToArray();
        var fileName = string.IsNullOrWhiteSpace(stationCode)
            ? "experiment_data.csv"
            : $"experiment_data_{stationCode.Trim().ToUpperInvariant()}.csv";

        return File(bytes, "text/csv; charset=utf-8", fileName);
    }

    // POST: /api/weather/cleanse-test
    [HttpPost("cleanse-test")]
    public IActionResult TestCleansingPipeline([FromBody] double[] rawValues)
    {
        if (rawValues == null || rawValues.Length == 0)
            return BadRequest(new { message = "Cần truyền mảng rawValues không rỗng." });

        var start = DateTime.Today.AddHours(14);
        var inputs = rawValues.Select((val, idx) => new CleansingPointInput(start.AddMinutes(idx * 5), val));
        var results = _cleansingService.CleanseSeries(inputs);

        return Ok(new
        {
            totalPoints = results.Count,
            anomalyCount = results.Count(r => r.IsAnomaly),
            points = results.Select(r => new
            {
                timestamp = r.Timestamp.ToString("HH:mm"),
                r.RawRainfall,
                r.CleanedRainfall,
                r.IsAnomaly,
                r.AnomalyType,
                r.AnomalyReason
            })
        });
    }
    public sealed record IngestWeatherRequest(string StationCode, double RawRainfall, DateTime? Timestamp = null);

    // POST: /api/weather/ingest
    [HttpPost("ingest")]
    public async Task<IActionResult> IngestRealData([FromBody] IngestWeatherRequest req)
    {
        var code = req.StationCode.Trim().ToUpperInvariant();
        var station = await _context.Stations.FirstOrDefaultAsync(s => s.StationCode.ToUpper() == code);
        if (station == null)
            return NotFound(new { message = $"Không tìm thấy trạm {code}." });

        var recentLogs = await _context.WeatherLogs
            .Where(w => w.StationId == station.Id)
            .OrderByDescending(w => w.Timestamp)
            .Take(10)
            .OrderBy(w => w.Timestamp)
            .Select(w => new CleansingPointInput(w.Timestamp, w.RawRainfall))
            .ToListAsync();

        var ts = req.Timestamp ?? DateTime.Now;
        recentLogs.Add(new CleansingPointInput(ts, req.RawRainfall));

        var cleansed = _cleansingService.CleanseSeries(recentLogs);
        var latest = cleansed.Last();

        var log = new WeatherLog
        {
            StationId = station.Id,
            Timestamp = latest.Timestamp,
            RawRainfall = latest.RawRainfall,
            CleanedRainfall = latest.CleanedRainfall,
            IsAnomaly = latest.IsAnomaly
        };

        _context.WeatherLogs.Add(log);
        await _context.SaveChangesAsync();

        return Ok(new
        {
            log.Id,
            stationCode = station.StationCode,
            timestamp = log.Timestamp.ToString("HH:mm:ss"),
            log.RawRainfall,
            log.CleanedRainfall,
            log.IsAnomaly,
            latest.AnomalyType,
            latest.AnomalyReason
        });
    }
    
}
