using ClearGrid.API.Models;
using Microsoft.EntityFrameworkCore;

namespace ClearGrid.API.Data;

public class ClearGridDbContext : DbContext
{
    public ClearGridDbContext(DbContextOptions<ClearGridDbContext> options) : base(options) { }

    public DbSet<Station> Stations => Set<Station>();
    public DbSet<WeatherLog> WeatherLogs => Set<WeatherLog>();
    public DbSet<GridCell> GridCells => Set<GridCell>();
}