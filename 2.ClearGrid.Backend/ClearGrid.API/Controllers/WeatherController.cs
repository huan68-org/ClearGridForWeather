using ClearGrid.API.Data;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace ClearGrid.API.Controllers;

[ApiController]
[Route("api/[controller]")]
public class WeatherController : ControllerBase
{
    private readonly ClearGridDbContext _context;

    public WeatherController(ClearGridDbContext context)
    {
        _context = context;
    }

    // GET: /api/weather/series
    [HttpGet("series")]
    public async Task<IActionResult> GetSeries([FromQuery] int? stationId)
    {
        var query = _context.WeatherLogs.AsQueryable();

        if (stationId.HasValue)
            query = query.Where(w => w.StationId == stationId.Value);

        var series = await query
            .OrderBy(w => w.Timestamp)
            .Select(w => new
            {
                w.Id,
                w.StationId,
                timestamp = w.Timestamp.ToString("HH:mm"),
                w.RawRainfall,
                w.CleanedRainfall,
                w.IsAnomaly
            })
            .ToListAsync();

        return Ok(series);
    }
}