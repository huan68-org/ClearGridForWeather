namespace ClearGrid.API.Models;
public class WeatherLog
{
    public int Id { get; set; }
    public int StationId { get; set; }
    public DateTime Timestamp { get; set; }
    public double RawRainfall { get; set; }
    public double CleanedRainfall { get; set; }
    public bool IsAnomaly { get; set; }

    public Station? Station { get; set; }
}