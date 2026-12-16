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

        var baseTime = DateTime.Today.AddHours(14);
        var stations = context.Stations.ToList();

        // Đảm bảo trạm ST03 luôn có chuỗi mẫu có gai nhiễu (tương thích DB đã seed trước đó)
        var st03 = stations.FirstOrDefault(s => s.StationCode == "ST03");
        if (st03 != null && !context.WeatherLogs.Any(w => w.StationId == st03.Id))
        {
            context.WeatherLogs.AddRange(
                new WeatherLog { StationId = st03.Id, Timestamp = baseTime.AddMinutes(0), RawRainfall = 12.0, CleanedRainfall = 12.0, IsAnomaly = false },
                new WeatherLog { StationId = st03.Id, Timestamp = baseTime.AddMinutes(5), RawRainfall = 18.5, CleanedRainfall = 18.5, IsAnomaly = false },
                new WeatherLog { StationId = st03.Id, Timestamp = baseTime.AddMinutes(10), RawRainfall = 28.0, CleanedRainfall = 28.0, IsAnomaly = false },
                new WeatherLog { StationId = st03.Id, Timestamp = baseTime.AddMinutes(15), RawRainfall = 185.0, CleanedRainfall = 28.0, IsAnomaly = true },
                new WeatherLog { StationId = st03.Id, Timestamp = baseTime.AddMinutes(20), RawRainfall = 42.0, CleanedRainfall = 42.0, IsAnomaly = false },
                new WeatherLog { StationId = st03.Id, Timestamp = baseTime.AddMinutes(25), RawRainfall = 58.0, CleanedRainfall = 58.0, IsAnomaly = false },
                new WeatherLog { StationId = st03.Id, Timestamp = baseTime.AddMinutes(30), RawRainfall = -15.0, CleanedRainfall = 58.0, IsAnomaly = true },
                new WeatherLog { StationId = st03.Id, Timestamp = baseTime.AddMinutes(35), RawRainfall = 68.5, CleanedRainfall = 68.5, IsAnomaly = false },
                new WeatherLog { StationId = st03.Id, Timestamp = baseTime.AddMinutes(40), RawRainfall = 72.0, CleanedRainfall = 72.0, IsAnomaly = false },
                new WeatherLog { StationId = st03.Id, Timestamp = baseTime.AddMinutes(45), RawRainfall = 345.0, CleanedRainfall = 72.0, IsAnomaly = true },
                new WeatherLog { StationId = st03.Id, Timestamp = baseTime.AddMinutes(50), RawRainfall = 55.0, CleanedRainfall = 55.0, IsAnomaly = false },
                new WeatherLog { StationId = st03.Id, Timestamp = baseTime.AddMinutes(55), RawRainfall = 62.5, CleanedRainfall = 62.5, IsAnomaly = false }
            );
            context.SaveChanges();
        }

        // Seed thêm chuỗi thời gian cho các trạm còn lại nếu chưa có dữ liệu
        var cleanProfiles = new Dictionary<string, double[]>
        {
            ["ST01"] = [10.0, 16.0, 24.5, 31.0, 39.5, 48.0, 56.0, 61.5, 64.0, 60.2, 56.8, 54.2],
            ["ST02"] = [9.5, 14.2, 21.0, 28.5, 35.0, 42.0, 49.5, 53.0, 55.2, 52.0, 49.8, 48.0],
            ["ST04"] = [11.0, 17.5, 25.0, 33.2, 40.0, 46.5, 53.0, 58.4, 60.0, 57.1, 53.9, 51.8],
            ["ST05"] = [8.5, 13.0, 19.5, 26.0, 32.8, 39.0, 44.5, 49.0, 51.2, 48.5, 46.8, 45.4],
            ["ST06"] = [0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0]
        };

        var addedAny = false;
        foreach (var (code, values) in cleanProfiles)
        {
            var station = stations.FirstOrDefault(s => s.StationCode == code);
            if (station == null || context.WeatherLogs.Any(w => w.StationId == station.Id))
                continue;

            for (var i = 0; i < values.Length; i++)
            {
                context.WeatherLogs.Add(new WeatherLog
                {
                    StationId = station.Id,
                    Timestamp = baseTime.AddMinutes(i * 5),
                    RawRainfall = values[i],
                    CleanedRainfall = values[i],
                    IsAnomaly = false
                });
            }
            addedAny = true;
        }
        if (!context.Users.Any())
        {
            context.Users.AddRange(
                new User
                {
                    Username = "admin_utc",
                    PasswordHash = BCrypt.Net.BCrypt.HashPassword("123"),
                    FullName = "Bùi Hải Đăng",
                    Role = "Admin"
                },
                new User
                {
                    Username = "viewer01",
                    PasswordHash = BCrypt.Net.BCrypt.HashPassword("123"),
                    FullName = "Người xem UTC",
                    Role = "Viewer"
                }
            );
            context.SaveChanges();
        }

        if (addedAny)
        {
            context.SaveChanges();
        }
    }
}
