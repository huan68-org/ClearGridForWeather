using ClearGrid.API.Data;
using ClearGrid.API.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace ClearGrid.API.Controllers;

[ApiController]
[Route("api/[controller]")]
public class GridsController : ControllerBase
{
    private readonly ClearGridDbContext _context;
    private readonly SpatialGridService _spatialGridService;

    public GridsController(ClearGridDbContext context, SpatialGridService spatialGridService)
    {
        _context = context;
        _spatialGridService = spatialGridService;
    }

    // GET: /api/grids?scenario=NOISY|NORMAL|HEAVY_RAIN
    // Alias: /api/grids/status?scenario=...
    [HttpGet]
    [HttpGet("status")]
    public async Task<IActionResult> GetGrids([FromQuery] string scenario = "NOISY")
    {
        var mode = (scenario ?? "NOISY").Trim().ToUpperInvariant();
        var cells = await _context.GridCells.OrderBy(g => g.Id).ToListAsync();
        var stations = await _context.Stations
            .Include(s => s.WeatherLogs)
            .Where(s => s.IsActive)
            .ToListAsync();

        var stationReadings = stations.Select(s =>
        {
            var latest = s.WeatherLogs.OrderByDescending(w => w.Timestamp).FirstOrDefault();
            return new StationRainReading(
                s.StationCode,
                s.Latitude,
                s.Longitude,
                latest?.CleanedRainfall ?? 0.0
            );
        }).ToList();

        var evaluated = _spatialGridService.EvaluateGrids(cells, stationReadings, mode);

        return Ok(new
        {
            scenario = mode,
            activeStationsUsed = stationReadings.Count,
            grids = evaluated
        });
    }
}
