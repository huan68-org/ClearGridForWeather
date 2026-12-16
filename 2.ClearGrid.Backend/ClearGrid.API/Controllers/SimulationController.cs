using ClearGrid.API.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ClearGrid.API.Controllers;

public sealed record SimulationRequest(string ScenarioMode = "NOISY");

[ApiController]
[Route("api/[controller]")]
public class SimulationController : ControllerBase
{
    private readonly WeatherSimulatorService _simulatorService;

    public SimulationController(WeatherSimulatorService simulatorService)
    {
        _simulatorService = simulatorService;
    }

    // POST: /api/simulation/run
    [Authorize(Roles = "Admin")]
    [HttpPost("run")]
    public async Task<IActionResult> RunSimulation([FromBody] SimulationRequest? req)
    {
        var result = await _simulatorService.RunSimulationAsync(req?.ScenarioMode ?? "NOISY");
        return Ok(result);
    }
}