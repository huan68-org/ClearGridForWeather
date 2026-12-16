using ClearGrid.API.Data;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace ClearGrid.API.Controllers;

[ApiController]
[Route("api/[controller]")]
public class StationsController : ControllerBase
{
    private readonly ClearGridDbContext _context;

    public StationsController(ClearGridDbContext context)
    {
        _context = context;
    }

    // GET: /api/stations
    [HttpGet]
    public async Task<IActionResult> GetStations()
    {
        var stations = await _context.Stations
            .Include(s => s.WeatherLogs)
            .OrderBy(s => s.Id)
            .ToListAsync();

        var result = stations.Select(s =>
        {
            var latestLog = s.WeatherLogs
                .OrderByDescending(w => w.Timestamp)
                .FirstOrDefault();
            var latestAnomaly = s.WeatherLogs
                .Where(w => w.IsAnomaly)
                .OrderByDescending(w => w.Timestamp)
                .FirstOrDefault();

            // Nếu trạm có bất thường trong phiên đo gần nhất, ưu tiên hiển thị mẫu dị thường để cảnh báo trực quan
            var displayLog = latestAnomaly ?? latestLog;
            var hasAnomaly = s.IsActive && s.WeatherLogs.Any(w => w.IsAnomaly);

            return new
            {
                s.Id,
                s.StationCode,
                s.Name,
                s.Latitude,
                s.Longitude,
                s.IsActive,
                lastRawRain = s.IsActive ? (displayLog?.RawRainfall ?? 0.0) : 0.0,
                lastCleanRain = s.IsActive ? (displayLog?.CleanedRainfall ?? 0.0) : 0.0,
                hasAnomaly
            };
        });

        return Ok(result);
    }

    // PUT: /api/stations/{id}/toggle
    [HttpPut("{id}/toggle")]
    public async Task<IActionResult> ToggleStation(int id)
    {
        var station = await _context.Stations.FindAsync(id);
        if (station == null)
            return NotFound(new { message = $"Không tìm thấy trạm có Id = {id}" });

        station.IsActive = !station.IsActive;
        await _context.SaveChangesAsync();

        return Ok(new
        {
            station.Id,
            station.StationCode,
            station.Name,
            station.IsActive
        });
    }
}
