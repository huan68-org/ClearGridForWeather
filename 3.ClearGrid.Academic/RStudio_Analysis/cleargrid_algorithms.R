# ==============================================================================
# ClearGrid UTC - Core Scientific Algorithms (Tiến - Algorithm & RStudio Lead)
# Bao gồm:
#   1. Pipeline lọc nhiễu cảm biến 4 quy tắc (OutOfRange, Spike, Flatline, ZScore)
#   2. Khoảng cách Haversine & Nội suy không gian IDW (Inverse Distance Weighting)
#   3. Mô hình hóa độ sâu ngập lụt (FloodDepth) & Chỉ số rủi ro giao thông (WTII)
#   4. Các hàm đánh giá định lượng: Confusion Matrix, Precision, Recall, F1, RMSE, MAE
# ==============================================================================

cleanse_4_rules <- function(
  raw_rainfall,
  timestamps = NULL,
  dt_minutes = 5,
  min_rain = 0.0,
  max_rain = 300.0,
  max_deriv_per_min = 25.0,
  flatline_streak = 4L,
  window_size = 5L,
  z_threshold = 3.0
) {
  n <- length(raw_rainfall)
  if (n == 0) {
    return(data.frame(
      Timestamp = character(0),
      RawRainfall = numeric(0),
      CleanedRainfall = numeric(0),
      IsAnomaly = logical(0),
      AnomalyType = character(0),
      AnomalyReason = character(0),
      stringsAsFactors = FALSE
    ))
  }

  if (is.null(timestamps)) {
    timestamps <- sprintf("14:%02d", seq(0, by = dt_minutes, length.out = n))
  }

  cleaned <- numeric(n)
  is_anomaly <- logical(n)
  anomaly_type <- rep("None", n)
  anomaly_reason <- rep("", n)

  clean_window <- numeric(0)
  prev_clean <- 0.0
  has_valid_prev <- FALSE
  same_positive_streak <- 1L
  last_positive_raw <- NA_real_

  for (i in seq_len(n)) {
    raw <- as.numeric(raw_rainfall[i])
    flagged <- FALSE
    atype <- "None"
    areason <- ""

    # Quy tắc 1: Kiểm tra ngưỡng vật lý [0, 300] mm/h
    if (is.na(raw)) {
      flagged <- TRUE
      atype <- "OutOfRange"
      areason <- "Giá trị bị thiếu (NA) không hợp lệ"
    } else if (raw < min_rain) {
      flagged <- TRUE
      atype <- "OutOfRange"
      areason <- sprintf("Giá trị âm (%.1f mm/h) vi phạm ngưỡng vật lý [0, 300]", raw)
    } else if (raw > max_rain) {
      flagged <- TRUE
      atype <- "OutOfRange"
      areason <- sprintf("Vượt trần cảm biến %.1f mm/h > %.0f mm/h", raw, max_rain)
    }

    # Quy tắc 2: Kiểm tra bước nhảy đột ngột (Đạo hàm bậc 1 theo thời gian)
    if (!flagged && has_valid_prev) {
      max_jump <- max_deriv_per_min * dt_minutes
      delta <- raw - prev_clean
      if (abs(delta) > max_jump) {
        flagged <- TRUE
        atype <- "Spike"
        areason <- sprintf(
          "Nhảy vọt %+.1f mm/h vượt ngưỡng đạo hàm (%.0f mm/h/phút)",
          delta,
          max_deriv_per_min
        )
      }
    }

    # Quy tắc 3: Phát hiện kẹt cảm biến (Flatline khi giá trị mưa > 0.5 mm/h đứng im)
    if (!flagged && raw > 0.5) {
      if (!is.na(last_positive_raw) && abs(raw - last_positive_raw) < 1e-6) {
        same_positive_streak <- same_positive_streak + 1L
      } else {
        same_positive_streak <- 1L
        last_positive_raw <- raw
      }
      if (same_positive_streak >= flatline_streak) {
        flagged <- TRUE
        atype <- "Flatline"
        areason <- sprintf("Kẹt cảm biến tại %.1f mm/h liên tiếp %d chu kỳ", raw, same_positive_streak)
      }
    } else if (!flagged) {
      same_positive_streak <- 1L
      last_positive_raw <- NA_real_
    }

    # Quy tắc 4: Kiểm tra ngoại lai thống kê Z-Score trượt
    if (!flagged && length(clean_window) >= window_size) {
      mu <- mean(clean_window)
      sigma <- sqrt(mean((clean_window - mu)^2))
      if (sigma > 2.5) {
        z_val <- abs(raw - mu) / sigma
        if (z_val > z_threshold) {
          flagged <- TRUE
          atype <- "ZScore"
          areason <- sprintf("Ngoại lai thống kê Z-Score = %.2f > %.1f", z_val, z_threshold)
        }
      }
    }

    clean_val <- if (flagged) (if (has_valid_prev) prev_clean else 0.0) else raw

    if (!flagged) {
      prev_clean <- clean_val
      has_valid_prev <- TRUE
      clean_window <- c(clean_window, clean_val)
      if (length(clean_window) > window_size) {
        clean_window <- tail(clean_window, window_size)
      }
    }

    cleaned[i] <- round(clean_val, 2)
    is_anomaly[i] <- flagged
    anomaly_type[i] <- atype
    anomaly_reason[i] <- areason
  }

  data.frame(
    Timestamp = as.character(timestamps),
    RawRainfall = raw_rainfall,
    CleanedRainfall = cleaned,
    IsAnomaly = is_anomaly,
    AnomalyType = anomaly_type,
    AnomalyReason = anomaly_reason,
    stringsAsFactors = FALSE
  )
}

haversine_km <- function(lat1, lon1, lat2, lon2) {
  earth_radius_km <- 6371.0
  deg2rad <- pi / 180.0
  d_lat <- (lat2 - lat1) * deg2rad
  d_lon <- (lon2 - lon1) * deg2rad
  a <- sin(d_lat / 2)^2 +
    cos(lat1 * deg2rad) * cos(lat2 * deg2rad) * sin(d_lon / 2)^2
  c_angle <- 2 * atan2(sqrt(a), sqrt(1 - a))
  earth_radius_km * c_angle
}

idw_interpolate <- function(target_lat, target_lon, stations_df, power = 2.0) {
  active <- stations_df[stations_df$IsActive == TRUE, , drop = FALSE]
  if (nrow(active) == 0) {
    return(0.0)
  }

  dists <- vapply(
    seq_len(nrow(active)),
    function(i) haversine_km(target_lat, target_lon, active$Latitude[i], active$Longitude[i]),
    numeric(1)
  )

  near_idx <- which(dists < 1e-3)
  if (length(near_idx) > 0) {
    return(active$CleanRain[near_idx[1]])
  }

  weights <- 1.0 / (dists^power)
  sum(weights * active$CleanRain) / sum(weights)
}

model_flood_grid <- function(grids_df, stations_df, scenario = "NOISY", power = 2.0) {
  mode <- toupper(trimws(scenario))
  n <- nrow(grids_df)
  interp_rain <- numeric(n)

  for (i in seq_len(n)) {
    if (mode == "NORMAL") {
      interp_rain[i] <- 25.0
    } else if (mode == "HEAVY_RAIN") {
      interp_rain[i] <- 95.0
    } else {
      interp_rain[i] <- idw_interpolate(
        grids_df$CenterLat[i],
        grids_df$CenterLon[i],
        stations_df,
        power = power
      )
    }
  }

  interp_rain <- round(interp_rain, 1)
  flood_depth <- pmax(0.0, round(grids_df$TerrainAlpha * interp_rain - grids_df$DrainageCapacity, 1))
  wtii_score <- pmin(
    100.0,
    round((0.55 * (flood_depth / 60.0) + 0.45 * (interp_rain / 90.0)) * 100.0, 1)
  )
  alert_level <- ifelse(
    flood_depth >= 40.0, "DANGER",
    ifelse(flood_depth >= 15.0, "WARNING", "SAFE")
  )

  data.frame(
    GridCode = grids_df$GridCode,
    RoadSegmentName = grids_df$RoadSegmentName,
    CenterLat = grids_df$CenterLat,
    CenterLon = grids_df$CenterLon,
    TerrainAlpha = grids_df$TerrainAlpha,
    DrainageCapacity = grids_df$DrainageCapacity,
    InterpolatedRain = interp_rain,
    FloodDepthMm = flood_depth,
    WtiScore = wtii_score,
    AlertLevel = alert_level,
    stringsAsFactors = FALSE
  )
}

evaluate_cleansing_metrics <- function(true_rain, raw_rain, cleaned_rain, true_anomaly, pred_anomaly) {
  tp <- sum(true_anomaly & pred_anomaly)
  fp <- sum(!true_anomaly & pred_anomaly)
  fn <- sum(true_anomaly & !pred_anomaly)
  tn <- sum(!true_anomaly & !pred_anomaly)

  precision <- if ((tp + fp) > 0) tp / (tp + fp) else 0.0
  recall <- if ((tp + fn) > 0) tp / (tp + fn) else 0.0
  f1 <- if ((precision + recall) > 0) 2 * precision * recall / (precision + recall) else 0.0

  rmse_before <- sqrt(mean((raw_rain - true_rain)^2))
  rmse_after <- sqrt(mean((cleaned_rain - true_rain)^2))
  mae_before <- mean(abs(raw_rain - true_rain))
  mae_after <- mean(abs(cleaned_rain - true_rain))

  list(
    TP = tp, FP = fp, FN = fn, TN = tn,
    Precision = round(precision, 4),
    Recall = round(recall, 4),
    F1_Score = round(f1, 4),
    RMSE_Before = round(rmse_before, 3),
    RMSE_After = round(rmse_after, 3),
    MAE_Before = round(mae_before, 3),
    MAE_After = round(mae_after, 3)
  )
}
