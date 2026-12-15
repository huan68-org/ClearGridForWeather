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
            .OrderBy(s => s.Id)
            .Select(s => new
            {
                s.Id,
                s.StationCode,
                s.Name,
                s.Latitude,
                s.Longitude,
                s.IsActive
            })
            .ToListAsync();

        return Ok(stations);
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