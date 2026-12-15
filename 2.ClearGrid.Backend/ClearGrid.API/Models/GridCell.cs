namespace ClearGrid.API.Models;

public class GridCell
{
    public int Id { get; set; }
    public string GridCode { get; set; } = string.Empty;
    public string RoadSegmentName { get; set; } = string.Empty;
    public double TerrainAlpha { get; set; } = 1.0;
    public double DrainageCapacity { get; set; } = 40.0;
}