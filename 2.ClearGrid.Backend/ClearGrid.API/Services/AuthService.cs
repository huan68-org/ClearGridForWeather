using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using ClearGrid.API.Data;
using ClearGrid.API.Models;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;

namespace ClearGrid.API.Services;

public sealed record AuthResult(int Id, string Username, string FullName, string Role, string Token);

public class AuthService
{
    private readonly ClearGridDbContext _context;
    private readonly IConfiguration _config;

    public AuthService(ClearGridDbContext context, IConfiguration config)
    {
        _context = context;
        _config = config;
    }

    public async Task<(AuthResult? Result, string? Error)> RegisterAsync(string username, string password, string fullName)
    {
        var cleanUser = username.Trim();
        if (string.IsNullOrWhiteSpace(cleanUser) || string.IsNullOrWhiteSpace(password))
            return (null, "Username và Password không được để trống.");

        if (await _context.Users.AnyAsync(u => u.Username == cleanUser))
            return (null, "Tên đăng nhập đã tồn tại.");

        var user = new User
        {
            Username = cleanUser,
            PasswordHash = BCrypt.Net.BCrypt.HashPassword(password),
            FullName = string.IsNullOrWhiteSpace(fullName) ? cleanUser : fullName.Trim(),
            Role = "Viewer"
        };

        _context.Users.Add(user);
        await _context.SaveChangesAsync();

        var token = GenerateJwtToken(user);
        return (new AuthResult(user.Id, user.Username, user.FullName, user.Role, token), null);
    }

    public async Task<(AuthResult? Result, string? Error)> LoginAsync(string username, string password)
    {
        var user = await _context.Users.FirstOrDefaultAsync(u => u.Username == username.Trim());
        if (user == null || !BCrypt.Net.BCrypt.Verify(password, user.PasswordHash))
            return (null, "Sai tài khoản hoặc mật khẩu.");

        var token = GenerateJwtToken(user);
        return (new AuthResult(user.Id, user.Username, user.FullName, user.Role, token), null);
    }

    private string GenerateJwtToken(User user)
    {
        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(_config["Jwt:Key"]!));
        var creds = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);
        var expireMinutes = int.TryParse(_config["Jwt:ExpireMinutes"], out var m) ? m : 1440;

        var claims = new[]
        {
            new Claim(ClaimTypes.NameIdentifier, user.Id.ToString()),
            new Claim(ClaimTypes.Name, user.Username),
            new Claim(ClaimTypes.Role, user.Role)
        };

        var token = new JwtSecurityToken(
            issuer: _config["Jwt:Issuer"],
            audience: _config["Jwt:Audience"],
            claims: claims,
            expires: DateTime.UtcNow.AddMinutes(expireMinutes),
            signingCredentials: creds
        );

        return new JwtSecurityTokenHandler().WriteToken(token);
    }
}