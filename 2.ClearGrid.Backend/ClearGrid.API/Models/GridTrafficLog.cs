namespace ClearGrid.API.Models;

public class GridTrafficLog
{
    public long Id { get; set; }
    public int GridCellId { get; set; }
    public DateTime Timestamp { get; set; }
    public double InterpolatedRain { get; set; }
    public double FloodDepthMm { get; set; }
    public double WtiiScore { get; set; }
    public string AlertLevel { get; set; } = "SAFE"; // SAFE | WARNING | DANGER
    public string Recommendation { get; set; } = string.Empty;

    public GridCell? GridCell { get; set; }
}