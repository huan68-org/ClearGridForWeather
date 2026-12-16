namespace ClearGrid.API.Services;

public sealed record CleansingPointInput(DateTime Timestamp, double RawRainfall);

public sealed record CleansingPointResult(
    DateTime Timestamp,
    double RawRainfall,
    double CleanedRainfall,
    bool IsAnomaly,
    string AnomalyType,
    string AnomalyReason
);

/// <summary>
/// Pipeline lọc nhiễu cảm biến 4 quy tắc (Ngưỡng vật lý, Đạo hàm Spike, Kẹt cảm biến Flatline, Z-Score trượt).
/// </summary>
public class DataCleansingService
{
    public const double MinPhysicalRain = 0.0;
    public const double MaxPhysicalRain = 300.0;
    public const double MaxDerivativePerMinute = 25.0; // 25 mm/h/phút => 125 mm/h cho bước 5 phút
    public const int FlatlineStreakThreshold = 4;
    public const int SlidingWindowSize = 5;
    public const double ZScoreThreshold = 3.0;

    public IReadOnlyList<CleansingPointResult> CleanseSeries(IEnumerable<CleansingPointInput> rawSeries)
    {
        var ordered = rawSeries.OrderBy(x => x.Timestamp).ToList();
        var results = new List<CleansingPointResult>(ordered.Count);
        var cleanWindow = new Queue<double>();

        double prevClean = 0.0;
        var hasValidPrev = false;
        var samePositiveStreak = 1;
        double? lastPositiveRaw = null;

        for (var i = 0; i < ordered.Count; i++)
        {
            var point = ordered[i];
            var raw = point.RawRainfall;
            var isAnomaly = false;
            var anomalyType = "None";
            var anomalyReason = string.Empty;

            // Quy tắc 1: Kiểm tra ngưỡng vật lý [0, 300] mm/h
            if (raw < MinPhysicalRain)
            {
                isAnomaly = true;
                anomalyType = "OutOfRange";
                anomalyReason = $"Giá trị âm ({raw} mm/h) vi phạm ngưỡng vật lý [0, 300]";
            }
            else if (raw > MaxPhysicalRain)
            {
                isAnomaly = true;
                anomalyType = "OutOfRange";
                anomalyReason = $"Vượt trần cảm biến {raw} mm/h > 300 mm/h";
            }

            // Quy tắc 2: Kiểm tra bước nhảy đột ngột (Đạo hàm bậc 1 theo thời gian)
            if (!isAnomaly && hasValidPrev)
            {
                var dtMinutes = Math.Max(1.0, (point.Timestamp - ordered[i - 1].Timestamp).TotalMinutes);
                var maxAllowedJump = MaxDerivativePerMinute * dtMinutes;
                var delta = raw - prevClean;
                if (Math.Abs(delta) > maxAllowedJump)
                {
                    isAnomaly = true;
                    anomalyType = "Spike";
                    var sign = delta >= 0 ? "+" : "";
                    anomalyReason = $"Nhảy vọt {sign}{Math.Round(delta, 1)} mm/h vượt ngưỡng đạo hàm ({MaxDerivativePerMinute} mm/h/phút)";
                }
            }

            // Quy tắc 3: Kiểm tra kẹt cảm biến (Flatline khi giá trị mưa > 0.5 mm/h đứng im nhiều chu kỳ)
            if (!isAnomaly && raw > 0.5)
            {
                if (lastPositiveRaw.HasValue && Math.Abs(raw - lastPositiveRaw.Value) < 1e-6)
                {
                    samePositiveStreak++;
                }
                else
                {
                    samePositiveStreak = 1;
                    lastPositiveRaw = raw;
                }

                if (samePositiveStreak >= FlatlineStreakThreshold)
                {
                    isAnomaly = true;
                    anomalyType = "Flatline";
                    anomalyReason = $"Kẹt cảm biến tại {raw} mm/h liên tiếp {samePositiveStreak} chu kỳ";
                }
            }
            else if (!isAnomaly)
            {
                samePositiveStreak = 1;
                lastPositiveRaw = null;
            }

            // Quy tắc 4: Kiểm tra ngoại lai thống kê Z-Score trượt
            if (!isAnomaly && cleanWindow.Count >= SlidingWindowSize)
            {
                var mean = cleanWindow.Average();
                var variance = cleanWindow.Sum(v => Math.Pow(v - mean, 2)) / cleanWindow.Count;
                var stdDev = Math.Sqrt(variance);
                if (stdDev > 2.5)
                {
                    var z = Math.Abs(raw - mean) / stdDev;
                    if (z > ZScoreThreshold)
                    {
                        isAnomaly = true;
                        anomalyType = "ZScore";
                        anomalyReason = $"Ngoại lai thống kê Z-Score = {Math.Round(z, 2)} > {ZScoreThreshold}";
                    }
                }
            }

            var cleaned = isAnomaly ? (hasValidPrev ? prevClean : 0.0) : raw;

            if (!isAnomaly)
            {
                prevClean = cleaned;
                hasValidPrev = true;
                cleanWindow.Enqueue(cleaned);
                if (cleanWindow.Count > SlidingWindowSize)
                {
                    cleanWindow.Dequeue();
                }
            }

            results.Add(new CleansingPointResult(
                point.Timestamp,
                raw,
                Math.Round(cleaned, 2),
                isAnomaly,
                anomalyType,
                anomalyReason
            ));
        }

        return results;
    }
}
