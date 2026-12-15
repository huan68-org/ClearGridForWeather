namespace ClearGrid.API.Models;
public class Station
{
    public int Id { get; set; }
    public string StationCode { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public double Latitude { get; set; }
    public double Longitude { get; set; }
    public bool IsActive { get; set; } = true;

    public ICollection<WeatherLog> WeatherLogs { get; set; } = new List<WeatherLog>();
}