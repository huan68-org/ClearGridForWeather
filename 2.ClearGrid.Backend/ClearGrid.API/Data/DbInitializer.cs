using ClearGrid.API.Models;

namespace ClearGrid.API.Data;

public static class DbInitializer
{
    public static void Seed(ClearGridDbContext context)
    {
        if (!context.Stations.Any())
        {
            context.Stations.AddRange(
                new Station { StationCode = "ST01", Name = "Trạm Cổng ĐH Giao thông Vận tải", Latitude = 21.0281, Longitude = 105.8034, IsActive = true },
                new Station { StationCode = "ST02", Name = "Trạm Nút giao Cầu Giấy - Xuân Thủy", Latitude = 21.0355, Longitude = 105.7938, IsActive = true },
                new Station { StationCode = "ST03", Name = "Trạm Đường Nguyễn Khang (Cầu 361)", Latitude = 21.0215, Longitude = 105.7985, IsActive = true },
                new Station { StationCode = "ST04", Name = "Trạm Đường Láng (Chùa Láng)", Latitude = 21.0238, Longitude = 105.8085, IsActive = true },
                new Station { StationCode = "ST05", Name = "Trạm Công viên Thủ Lệ (Kim Mã)", Latitude = 21.0298, Longitude = 105.8112, IsActive = true },
                new Station { StationCode = "ST06", Name = "Trạm Đường Bưởi - Hoàng Quốc Việt", Latitude = 21.0412, Longitude = 105.8050, IsActive = false }
            );
            context.SaveChanges();
        }

        if (!context.GridCells.Any())
        {
            context.GridCells.AddRange(
                new GridCell { GridCode = "G01", RoadSegmentName = "Hoàng Quốc Việt - Phạm Văn Đồng", TerrainAlpha = 1.1, DrainageCapacity = 40.0 },
                new GridCell { GridCode = "G02", RoadSegmentName = "Nút giao Bưởi - Hoàng Quốc Việt", TerrainAlpha = 1.0, DrainageCapacity = 40.0 },
                new GridCell { GridCode = "G03", RoadSegmentName = "Đường Bưởi - Đội Cấn", TerrainAlpha = 1.1, DrainageCapacity = 40.0 },
                new GridCell { GridCode = "G04", RoadSegmentName = "Xuân Thủy - Dịch Vọng Hậu", TerrainAlpha = 1.25, DrainageCapacity = 40.0 },
                new GridCell { GridCode = "G05", RoadSegmentName = "Nút giao Cầu Giấy - ĐH GTVT", TerrainAlpha = 1.4, DrainageCapacity = 40.0 },
                new GridCell { GridCode = "G06", RoadSegmentName = "Kim Mã - Voi Phục", TerrainAlpha = 1.15, DrainageCapacity = 40.0 },
                new GridCell { GridCode = "G07", RoadSegmentName = "Yên Hòa - Trung Kính", TerrainAlpha = 1.3, DrainageCapacity = 40.0 },
                new GridCell { GridCode = "G08", RoadSegmentName = "Nguyễn Khang - Cầu Hòa Mục", TerrainAlpha = 1.5, DrainageCapacity = 40.0 },
                new GridCell { GridCode = "G09", RoadSegmentName = "Đường Láng - Nguyễn Chí Thanh", TerrainAlpha = 1.2, DrainageCapacity = 40.0 }
            );
            context.SaveChanges();
        }

        if (!context.WeatherLogs.Any())
        {
            var st03 = context.Stations.First(s => s.StationCode == "ST03");
            var baseTime = DateTime.Today.AddHours(14);
            context.WeatherLogs.AddRange(
                new WeatherLog { StationId = st03.Id, Timestamp = baseTime.AddMinutes(0),  RawRainfall = 12.0,  CleanedRainfall = 12.0, IsAnomaly = false },
                new WeatherLog { StationId = st03.Id, Timestamp = baseTime.AddMinutes(5),  RawRainfall = 18.5,  CleanedRainfall = 18.5, IsAnomaly = false },
                new WeatherLog { StationId = st03.Id, Timestamp = baseTime.AddMinutes(10), RawRainfall = 28.0,  CleanedRainfall = 28.0, IsAnomaly = false },
                new WeatherLog { StationId = st03.Id, Timestamp = baseTime.AddMinutes(15), RawRainfall = 185.0, CleanedRainfall = 28.0, IsAnomaly = true },
                new WeatherLog { StationId = st03.Id, Timestamp = baseTime.AddMinutes(20), RawRainfall = 42.0,  CleanedRainfall = 42.0, IsAnomaly = false },
                new WeatherLog { StationId = st03.Id, Timestamp = baseTime.AddMinutes(25), RawRainfall = 58.0,  CleanedRainfall = 58.0, IsAnomaly = false },
                new WeatherLog { StationId = st03.Id, Timestamp = baseTime.AddMinutes(30), RawRainfall = -15.0, CleanedRainfall = 58.0, IsAnomaly = true },
                new WeatherLog { StationId = st03.Id, Timestamp = baseTime.AddMinutes(35), RawRainfall = 68.5,  CleanedRainfall = 68.5, IsAnomaly = false },
                new WeatherLog { StationId = st03.Id, Timestamp = baseTime.AddMinutes(40), RawRainfall = 72.0,  CleanedRainfall = 72.0, IsAnomaly = false },
                new WeatherLog { StationId = st03.Id, Timestamp = baseTime.AddMinutes(45), RawRainfall = 345.0, CleanedRainfall = 72.0, IsAnomaly = true },
                new WeatherLog { StationId = st03.Id, Timestamp = baseTime.AddMinutes(50), RawRainfall = 55.0,  CleanedRainfall = 55.0, IsAnomaly = false },
                new WeatherLog { StationId = st03.Id, Timestamp = baseTime.AddMinutes(55), RawRainfall = 38.0,  CleanedRainfall = 38.0, IsAnomaly = false }
            );
            context.SaveChanges();
        }
    }
}