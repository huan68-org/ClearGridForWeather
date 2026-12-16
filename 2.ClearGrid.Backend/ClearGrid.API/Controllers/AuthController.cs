using ClearGrid.API.Services;
using Microsoft.AspNetCore.Mvc;

namespace ClearGrid.API.Controllers;

public sealed record RegisterRequest(string Username, string Password, string FullName);
public sealed record LoginRequest(string Username, string Password);

[ApiController]
[Route("api/[controller]")]
public class AuthController : ControllerBase
{
    private readonly AuthService _authService;

    public AuthController(AuthService authService)
    {
        _authService = authService;
    }

    [HttpPost("register")]
    public async Task<IActionResult> Register([FromBody] RegisterRequest req)
    {
        var (result, error) = await _authService.RegisterAsync(req.Username, req.Password, req.FullName);
        if (error != null)
            return BadRequest(new { message = error });

        return Ok(result);
    }

    [HttpPost("login")]
    public async Task<IActionResult> Login([FromBody] LoginRequest req)
    {
        var (result, error) = await _authService.LoginAsync(req.Username, req.Password);
        if (error != null)
            return Unauthorized(new { message = error });

        return Ok(result);
    }
}