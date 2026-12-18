use crate::adb::{CommandResult, new_adb_command, resolve_adb_executable};
use serde::{Deserialize, Serialize};
use tauri::AppHandle;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DeviceDetails {
    pub brand: String,
    pub model: String,
    pub device_codename: String,
    pub soc: String,
    pub android_version: String,
    pub sdk_version: String,
    pub security_patch: String,
    pub build_id: String,
    pub kernel_version: String,
    pub uptime_seconds: Option<u64>,
    pub selinux: String,
    pub abi: String,
    pub abi_list: String,
    pub resolution: String,
    pub density: String,
    pub refresh_rate: Option<f32>,
    pub battery_level: Option<u8>,
    pub battery_charging: bool,
    pub battery_charge_type: String,
    pub battery_temp_c: Option<f32>,
    pub battery_voltage_mv: Option<u32>,
    pub battery_health: String,
    pub ram_total_kb: Option<u64>,
    pub ram_available_kb: Option<u64>,
    pub storage_total_kb: Option<u64>,
    pub storage_used_kb: Option<u64>,
    pub storage_avail_kb: Option<u64>,
    pub wifi_ip: Option<String>,
    pub wifi_ssid: Option<String>,
    pub wifi_rssi: Option<i32>,
    pub hardware_serial: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DebugToggleState {
    pub layout_bounds: bool,
    pub pointer_location: bool,
    pub show_touches: bool,
    pub dark_mode: bool,
    pub animation_scale: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RemoteFileEntry {
    pub name: String,
    pub path: String,
    pub is_dir: bool,
    pub size: Option<u64>,
}

async fn run_adb_shell(adb_path: &str, serial: &str, args: &[&str]) -> Result<String, String> {
    let mut cmd = new_adb_command(adb_path);
    cmd.arg("-s").arg(serial).arg("shell").args(args);
    let output = cmd
        .output()
        .await
        .map_err(|e| format!("执行 adb shell 失败: {e}"))?;
    let stdout = String::from_utf8_lossy(&output.stdout).trim().to_string();
    let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
    if !output.status.success() && stdout.is_empty() {
        return Err(if stderr.is_empty() {
            "adb shell 命令执行失败".to_string()
        } else {
            stderr
        });
    }
    Ok(stdout)
}

fn parse_prop_value(props: &str, key: &str) -> Option<String> {
    let prefix = format!("[{key}]: [");
    for line in props.lines() {
        if let Some(rest) = line.strip_prefix(&prefix)
            && let Some(val) = rest.strip_suffix(']')
        {
            let trimmed = val.trim();
            if !trimmed.is_empty() {
                return Some(trimmed.to_string());
            }
        }
    }
    None
}

fn parse_wm_value(output: &str, label: &str) -> String {
    let mut override_val: Option<String> = None;
    let mut physical_val: Option<String> = None;
    for line in output.lines() {
        let l = line.trim();
        if let Some(v) = l.strip_prefix(&format!("Override {label}:")) {
            override_val = Some(v.trim().to_string());
        } else if let Some(v) = l.strip_prefix(&format!("Physical {label}:")) {
            physical_val = Some(v.trim().to_string());
        }
    }
    match (override_val, physical_val) {
        (Some(o), Some(p)) if o != p => format!("{o} (物理: {p})"),
        (Some(o), _) => o,
        (_, Some(p)) => p,
        _ => "-".to_string(),
    }
}

struct BatteryInfo {
    level: Option<u8>,
    charging: bool,
    charge_type: String,
    temp_c: Option<f32>,
    voltage_mv: Option<u32>,
    health: String,
}

fn parse_battery(output: &str) -> BatteryInfo {
    let mut level: Option<u8> = None;
    let mut charging = false;
    let mut charge_type = "未充电".to_string();
    let mut temp_c: Option<f32> = None;
    let mut voltage_mv: Option<u32> = None;
    let mut health = "-".to_string();

    for line in output.lines() {
        let trimmed = line.trim();
        if let Some(v) = trimmed.strip_prefix("level:") {
            level = v.trim().parse::<u8>().ok();
        } else if let Some(v) = trimmed.strip_prefix("AC powered:") {
            if v.trim() == "true" {
                charging = true;
                charge_type = "AC 充电".to_string();
            }
        } else if let Some(v) = trimmed.strip_prefix("USB powered:") {
            if v.trim() == "true" {
                charging = true;
                if charge_type == "未充电" {
                    charge_type = "USB 充电".to_string();
                }
            }
        } else if let Some(v) = trimmed.strip_prefix("Wireless powered:") {
            if v.trim() == "true" {
                charging = true;
                if charge_type == "未充电" {
                    charge_type = "无线充电".to_string();
                }
            }
        } else if let Some(v) = trimmed.strip_prefix("temperature:") {
            if let Ok(raw) = v.trim().parse::<f32>() {
                temp_c = Some((raw / 10.0 * 10.0).round() / 10.0);
            }
        } else if let Some(v) = trimmed.strip_prefix("voltage:") {
            if let Ok(raw) = v.trim().parse::<u32>() {
                voltage_mv = Some(if raw > 100_000 { raw / 1000 } else { raw });
            }
        } else if let Some(v) = trimmed.strip_prefix("health:") {
            health = match v.trim() {
                "2" => "良好",
                "3" => "过热",
                "4" => "损坏",
                "5" => "过压",
                "6" => "未知故障",
                "7" => "过冷",
                _ => "-",
            }
            .to_string();
        }
    }

    BatteryInfo {
        level,
        charging,
        charge_type,
        temp_c,
        voltage_mv,
        health,
    }
}

fn parse_meminfo(output: &str) -> (Option<u64>, Option<u64>) {
    let mut total: Option<u64> = None;
    let mut available: Option<u64> = None;
    let mut free: Option<u64> = None;

    for line in output.lines() {
        let trimmed = line.trim();
        if let Some(rest) = trimmed.strip_prefix("MemTotal:") {
            total = rest.split_whitespace().next().and_then(|s| s.parse::<u64>().ok());
        } else if let Some(rest) = trimmed.strip_prefix("MemAvailable:") {
            available = rest.split_whitespace().next().and_then(|s| s.parse::<u64>().ok());
        } else if let Some(rest) = trimmed.strip_prefix("MemFree:") {
            free = rest.split_whitespace().next().and_then(|s| s.parse::<u64>().ok());
        }
    }

    (total, available.or(free))
}

fn parse_df_data(output: &str) -> (Option<u64>, Option<u64>, Option<u64>) {
    let mut last_line: Option<&str> = None;
    for line in output.lines() {
        let trimmed = line.trim();
        if !trimmed.is_empty() && !trimmed.starts_with("Filesystem") {
            last_line = Some(trimmed);
        }
    }
    let Some(line) = last_line else {
        return (None, None, None);
    };
    let cols: Vec<&str> = line.split_whitespace().collect();
    if cols.len() >= 4 {
        let total = cols[1].parse::<u64>().ok();
        let used = cols[2].parse::<u64>().ok();
        let avail = cols[3].parse::<u64>().ok();
        return (total, used, avail);
    }
    (None, None, None)
}

fn parse_uptime(output: &str) -> Option<u64> {
    let first = output.split_whitespace().next()?;
    first.parse::<f64>().ok().map(|v| v.max(0.0) as u64)
}

fn parse_wifi_status(cmd_out: &str, dumpsys_out: &str) -> (Option<String>, Option<i32>) {
    let mut ssid: Option<String> = None;
    let mut rssi: Option<i32> = None;

    for src in [cmd_out, dumpsys_out] {
        for line in src.lines() {
            if ssid.is_none()
                && let Some(idx) = line.find("SSID:")
            {
                let after = line[idx + 5..].trim();
                let raw = if let Some(stripped) = after.strip_prefix('"') {
                    stripped.split('"').next().unwrap_or("")
                } else {
                    after.split(',').next().unwrap_or(after).trim()
                };
                if !raw.is_empty() && raw != "<unknown ssid>" && raw != "null" {
                    ssid = Some(raw.to_string());
                }
            }
            if rssi.is_none()
                && let Some(idx) = line.find("RSSI:")
            {
                let after = line[idx + 5..].trim();
                let token = after
                    .split(|c: char| c.is_whitespace() || c == ',')
                    .next()
                    .unwrap_or("");
                if let Ok(val) = token.parse::<i32>()
                    && val > -127
                    && val < 0
                {
                    rssi = Some(val);
                }
            }
        }
    }

    (ssid, rssi)
}

fn parse_refresh_rate(peak_out: &str, display_out: &str) -> Option<f32> {
    for line in display_out.lines() {
        let trimmed = line.trim();
        if (trimmed.contains("mActiveMode") || trimmed.contains("renderFrameRate") || trimmed.contains("fps="))
            && let Some(idx) = trimmed.find("fps=")
        {
            let after = &trimmed[idx + 4..];
            let num_str: String = after
                .chars()
                .take_while(|c| c.is_ascii_digit() || *c == '.')
                .collect();
            if let Ok(fps) = num_str.parse::<f32>()
                && (30.0..=240.0).contains(&fps)
            {
                return Some(fps);
            }
        }
    }
    if let Ok(peak) = peak_out.trim().parse::<f32>()
        && (30.0..=240.0).contains(&peak)
    {
        return Some(peak);
    }
    None
}

fn parse_wifi_ip(route_out: &str, addr_out: &str) -> Option<String> {
    for line in route_out.lines() {
        let parts: Vec<&str> = line.split_whitespace().collect();
        if let Some(pos) = parts.iter().position(|&p| p == "src")
            && let Some(ip) = parts.get(pos + 1)
            && ip.contains('.')
        {
            return Some((*ip).to_string());
        }
    }
    for line in addr_out.lines() {
        let trimmed = line.trim();
        if let Some(rest) = trimmed.strip_prefix("inet ")
            && let Some(ip_cidr) = rest.split_whitespace().next()
        {
            let ip = ip_cidr.split('/').next().unwrap_or(ip_cidr);
            if ip != "127.0.0.1" {
                return Some(ip.to_string());
            }
        }
    }
    None
}

#[tauri::command]
pub async fn get_device_details(app: AppHandle, serial: String) -> Result<DeviceDetails, String> {
    let (_, adb_path) = resolve_adb_executable(&app);
    let (
        (props_res, size_res, density_res, battery_res, route_res, addr_res),
        (mem_res, df_res, uname_res, uptime_res, selinux_res, wifi_res, peak_fps_res, display_res),
    ) = tokio::join!(
        async {
            tokio::join!(
                run_adb_shell(&adb_path, &serial, &["getprop"]),
                run_adb_shell(&adb_path, &serial, &["wm", "size"]),
                run_adb_shell(&adb_path, &serial, &["wm", "density"]),
                run_adb_shell(&adb_path, &serial, &["dumpsys", "battery"]),
                run_adb_shell(&adb_path, &serial, &["ip", "route"]),
                run_adb_shell(
                    &adb_path,
                    &serial,
                    &["ip", "-f", "inet", "addr", "show", "wlan0"]
                ),
            )
        },
        async {
            tokio::join!(
                run_adb_shell(&adb_path, &serial, &["cat", "/proc/meminfo"]),
                run_adb_shell(&adb_path, &serial, &["df", "-k", "/data"]),
                run_adb_shell(&adb_path, &serial, &["uname", "-r"]),
                run_adb_shell(&adb_path, &serial, &["cat", "/proc/uptime"]),
                run_adb_shell(&adb_path, &serial, &["getenforce"]),
                run_adb_shell(&adb_path, &serial, &["cmd", "wifi", "status"]),
                run_adb_shell(
                    &adb_path,
                    &serial,
                    &["settings", "get", "system", "peak_refresh_rate"]
                ),
                run_adb_shell(&adb_path, &serial, &["dumpsys", "display"]),
            )
        }
    );

    let props = props_res.unwrap_or_default();
    let size_out = size_res.unwrap_or_default();
    let density_out = density_res.unwrap_or_default();
    let battery_out = battery_res.unwrap_or_default();
    let route_out = route_res.unwrap_or_default();
    let addr_out = addr_res.unwrap_or_default();

    let mem_out = mem_res.unwrap_or_default();
    let df_out = df_res.unwrap_or_default();
    let uname_out = uname_res.unwrap_or_default();
    let uptime_out = uptime_res.unwrap_or_default();
    let selinux_out = selinux_res.unwrap_or_default();
    let wifi_out = wifi_res.unwrap_or_default();
    let peak_fps_out = peak_fps_res.unwrap_or_default();
    let display_out = display_res.unwrap_or_default();

    let battery = parse_battery(&battery_out);
    let (ram_total_kb, ram_available_kb) = parse_meminfo(&mem_out);
    let (storage_total_kb, storage_used_kb, storage_avail_kb) = parse_df_data(&df_out);
    let (wifi_ssid, wifi_rssi) = parse_wifi_status(&wifi_out, "");

    let abi = parse_prop_value(&props, "ro.product.cpu.abi").unwrap_or_else(|| "-".into());
    let abi_list =
        parse_prop_value(&props, "ro.product.cpu.abilist").unwrap_or_else(|| abi.clone());
    let soc = parse_prop_value(&props, "ro.soc.model")
        .or_else(|| parse_prop_value(&props, "ro.hardware.chipname"))
        .or_else(|| parse_prop_value(&props, "ro.board.platform"))
        .or_else(|| parse_prop_value(&props, "ro.hardware"))
        .unwrap_or_else(|| "-".into());

    Ok(DeviceDetails {
        brand: parse_prop_value(&props, "ro.product.brand").unwrap_or_else(|| "-".into()),
        model: parse_prop_value(&props, "ro.product.model").unwrap_or_else(|| "-".into()),
        device_codename: parse_prop_value(&props, "ro.product.device")
            .unwrap_or_else(|| "-".into()),
        soc,
        android_version: parse_prop_value(&props, "ro.build.version.release")
            .unwrap_or_else(|| "-".into()),
        sdk_version: parse_prop_value(&props, "ro.build.version.sdk").unwrap_or_else(|| "-".into()),
        security_patch: parse_prop_value(&props, "ro.build.version.security_patch")
            .unwrap_or_else(|| "-".into()),
        build_id: parse_prop_value(&props, "ro.build.display.id")
            .or_else(|| parse_prop_value(&props, "ro.build.id"))
            .unwrap_or_else(|| "-".into()),
        kernel_version: if uname_out.is_empty() {
            "-".into()
        } else {
            uname_out
        },
        uptime_seconds: parse_uptime(&uptime_out),
        selinux: if selinux_out.is_empty() {
            "-".into()
        } else {
            selinux_out
        },
        abi,
        abi_list,
        resolution: parse_wm_value(&size_out, "size"),
        density: parse_wm_value(&density_out, "density"),
        refresh_rate: parse_refresh_rate(&peak_fps_out, &display_out),
        battery_level: battery.level,
        battery_charging: battery.charging,
        battery_charge_type: battery.charge_type,
        battery_temp_c: battery.temp_c,
        battery_voltage_mv: battery.voltage_mv,
        battery_health: battery.health,
        ram_total_kb,
        ram_available_kb,
        storage_total_kb,
        storage_used_kb,
        storage_avail_kb,
        wifi_ip: parse_wifi_ip(&route_out, &addr_out),
        wifi_ssid,
        wifi_rssi,
        hardware_serial: parse_prop_value(&props, "ro.serialno").unwrap_or_else(|| serial.clone()),
    })
}

#[tauri::command]
pub async fn get_debug_toggles(app: AppHandle, serial: String) -> Result<DebugToggleState, String> {
    let (_, adb_path) = resolve_adb_executable(&app);
    let (layout_res, pointer_res, touches_res, night_res, anim_res) = tokio::join!(
        run_adb_shell(&adb_path, &serial, &["getprop", "debug.layout"]),
        run_adb_shell(
            &adb_path,
            &serial,
            &["settings", "get", "system", "pointer_location"]
        ),
        run_adb_shell(
            &adb_path,
            &serial,
            &["settings", "get", "system", "show_touches"]
        ),
        run_adb_shell(&adb_path, &serial, &["cmd", "uimode", "night"]),
        run_adb_shell(
            &adb_path,
            &serial,
            &["settings", "get", "global", "window_animation_scale"]
        ),
    );

    let anim_raw = anim_res.unwrap_or_else(|_| "1.0".into());
    let anim_clean = if anim_raw == "null" || anim_raw.is_empty() {
        "1.0".to_string()
    } else {
        anim_raw
    };

    Ok(DebugToggleState {
        layout_bounds: layout_res.unwrap_or_default().eq_ignore_ascii_case("true"),
        pointer_location: pointer_res.unwrap_or_default().trim() == "1",
        show_touches: touches_res.unwrap_or_default().trim() == "1",
        dark_mode: night_res.unwrap_or_default().to_lowercase().contains("yes"),
        animation_scale: anim_clean,
    })
}

#[tauri::command]
pub async fn set_debug_toggle(
    app: AppHandle,
    serial: String,
    key: String,
    value: String,
) -> Result<CommandResult, String> {
    let (_, adb_path) = resolve_adb_executable(&app);

    let msg = match key.as_str() {
        "layout_bounds" => {
            let enabled = value == "true" || value == "1";
            run_adb_shell(
                &adb_path,
                &serial,
                &[
                    "setprop",
                    "debug.layout",
                    if enabled { "true" } else { "false" },
                ],
            )
            .await?;
            // Poke SurfaceFlinger/ActivityManager to refresh UI bounds immediately
            let _ = run_adb_shell(
                &adb_path,
                &serial,
                &["service", "call", "activity", "1599295570"],
            )
            .await;
            if enabled {
                "已开启布局边界（部分页面需重新绘制生效）"
            } else {
                "已关闭布局边界"
            }
        }
        "pointer_location" => {
            let v = if value == "true" || value == "1" {
                "1"
            } else {
                "0"
            };
            run_adb_shell(
                &adb_path,
                &serial,
                &["settings", "put", "system", "pointer_location", v],
            )
            .await?;
            if v == "1" {
                "已开启指针位置"
            } else {
                "已关闭指针位置"
            }
        }
        "show_touches" => {
            let v = if value == "true" || value == "1" {
                "1"
            } else {
                "0"
            };
            run_adb_shell(
                &adb_path,
                &serial,
                &["settings", "put", "system", "show_touches", v],
            )
            .await?;
            if v == "1" {
                "已开启显示触摸点"
            } else {
                "已关闭显示触摸点"
            }
        }
        "dark_mode" => {
            let mode = if value == "true" || value == "1" {
                "yes"
            } else {
                "no"
            };
            run_adb_shell(&adb_path, &serial, &["cmd", "uimode", "night", mode]).await?;
            if mode == "yes" {
                "已切换为深色模式"
            } else {
                "已切换为浅色模式"
            }
        }
        "animation_scale" => {
            let scale = match value.as_str() {
                "0" | "0.0" => "0",
                "0.5" => "0.5",
                "1" | "1.0" => "1",
                "2" | "2.0" => "2",
                "5" | "5.0" => "5",
                _ => return Err("不支持的动画缩放比例".to_string()),
            };
            for setting in [
                "window_animation_scale",
                "transition_animation_scale",
                "animator_duration_scale",
            ] {
                run_adb_shell(
                    &adb_path,
                    &serial,
                    &["settings", "put", "global", setting, scale],
                )
                .await?;
            }
            return Ok(CommandResult {
                success: true,
                message: format!("已将系统动画缩放设为 {scale}x"),
                raw_output: scale.to_string(),
            });
        }
        _ => return Err(format!("未知调试开关: {key}")),
    };

    Ok(CommandResult {
        success: true,
        message: msg.to_string(),
        raw_output: String::new(),
    })
}

#[tauri::command]
pub async fn run_device_action(
    app: AppHandle,
    serial: String,
    action: String,
) -> Result<CommandResult, String> {
    let (_, adb_path) = resolve_adb_executable(&app);

    match action.as_str() {
        "foreground_activity" => {
            let out = run_adb_shell(&adb_path, &serial, &["dumpsys", "window", "displays"]).await?;
            let mut found: Option<String> = None;
            for line in out.lines() {
                let t = line.trim();
                if t.contains("mCurrentFocus=") || t.contains("mFocusedApp=") {
                    found = Some(t.to_string());
                    if t.contains("mCurrentFocus=") {
                        break;
                    }
                }
            }
            let summary =
                found.unwrap_or_else(|| "未能解析当前前台窗口（可能处于锁屏状态）".into());
            Ok(CommandResult {
                success: true,
                message: summary.clone(),
                raw_output: summary,
            })
        }
        "wakeup" => {
            run_adb_shell(&adb_path, &serial, &["input", "keyevent", "KEYCODE_WAKEUP"]).await?;
            Ok(CommandResult {
                success: true,
                message: "已发送唤醒屏幕指令".into(),
                raw_output: String::new(),
            })
        }
        "sleep" => {
            run_adb_shell(&adb_path, &serial, &["input", "keyevent", "KEYCODE_SLEEP"]).await?;
            Ok(CommandResult {
                success: true,
                message: "已发送息屏指令".into(),
                raw_output: String::new(),
            })
        }
        "key_home" => {
            run_adb_shell(&adb_path, &serial, &["input", "keyevent", "KEYCODE_HOME"]).await?;
            Ok(CommandResult {
                success: true,
                message: "已发送 Home 键".into(),
                raw_output: String::new(),
            })
        }
        "key_back" => {
            run_adb_shell(&adb_path, &serial, &["input", "keyevent", "KEYCODE_BACK"]).await?;
            Ok(CommandResult {
                success: true,
                message: "已发送返回键".into(),
                raw_output: String::new(),
            })
        }
        "reboot" => {
            let output = new_adb_command(&adb_path)
                .arg("-s")
                .arg(&serial)
                .arg("reboot")
                .output()
                .await
                .map_err(|e| format!("重启设备失败: {e}"))?;
            if output.status.success() {
                Ok(CommandResult {
                    success: true,
                    message: "已发送重启设备指令".into(),
                    raw_output: String::new(),
                })
            } else {
                Err(String::from_utf8_lossy(&output.stderr).trim().to_string())
            }
        }
        "restart_adb" => {
            let _ = new_adb_command(&adb_path).arg("kill-server").output().await;
            let output = new_adb_command(&adb_path)
                .arg("start-server")
                .output()
                .await
                .map_err(|e| format!("重启 ADB 服务失败: {e}"))?;
            if output.status.success() {
                Ok(CommandResult {
                    success: true,
                    message: "ADB 服务已重启".into(),
                    raw_output: String::from_utf8_lossy(&output.stdout).trim().to_string(),
                })
            } else {
                Err(String::from_utf8_lossy(&output.stderr).trim().to_string())
            }
        }
        _ => Err(format!("未知快捷指令: {action}")),
    }
}

fn quote_posix_arg(s: &str) -> String {
    format!("'{}'", s.replace('\'', "'\\''"))
}

#[tauri::command]
pub async fn list_remote_files(
    app: AppHandle,
    serial: String,
    path: String,
) -> Result<Vec<RemoteFileEntry>, String> {
    let (_, adb_path) = resolve_adb_executable(&app);
    let normalized = if path.trim().is_empty() {
        "/sdcard".to_string()
    } else {
        path.trim().trim_end_matches('/').to_string()
    };
    let target = if normalized.is_empty() {
        "/"
    } else {
        &normalized
    };

    // Use `ls -la` with posix-quoted path
    let quoted = quote_posix_arg(target);
    let out = run_adb_shell(&adb_path, &serial, &[&format!("ls -la {quoted}")]).await?;

    let mut entries: Vec<RemoteFileEntry> = Vec::new();
    for line in out.lines() {
        let trimmed = line.trim();
        if trimmed.is_empty() || trimmed.starts_with("total ") {
            continue;
        }
        let first_char = trimmed.chars().next().unwrap_or(' ');
        if first_char != 'd' && first_char != '-' && first_char != 'l' {
            continue;
        }

        // Clean extra whitespace between fields by splitting tokens properly
        let tokens: Vec<&str> = trimmed.split_whitespace().collect();
        if tokens.len() < 8 {
            continue;
        }

        let is_dir = first_char == 'd';
        let size = if is_dir {
            None
        } else {
            tokens.get(4).and_then(|s| s.parse::<u64>().ok())
        };

        // Reconstruct name from after the time token (token[6], e.g. HH:MM)
        let time_token = tokens[6];
        let name_part: String = if let Some(idx) = trimmed.find(time_token) {
            trimmed[idx + time_token.len()..].trim().to_string()
        } else {
            tokens[7..].join(" ").trim().to_string()
        };

        let raw_name = name_part.split(" -> ").next().unwrap_or(&name_part).trim();
        if raw_name.is_empty() || raw_name == "." || raw_name == ".." {
            continue;
        }

        let full_path = if target == "/" {
            format!("/{raw_name}")
        } else {
            format!("{target}/{raw_name}")
        };

        entries.push(RemoteFileEntry {
            name: raw_name.to_string(),
            path: full_path,
            is_dir,
            size,
        });
    }

    entries.sort_by(|a, b| {
        b.is_dir
            .cmp(&a.is_dir)
            .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
    });
    Ok(entries)
}

#[tauri::command]
pub async fn push_file(
    app: AppHandle,
    serial: String,
    local_path: String,
    remote_dir: String,
) -> Result<CommandResult, String> {
    let (_, adb_path) = resolve_adb_executable(&app);
    let dest = if remote_dir.trim().is_empty() {
        "/sdcard/Download/".to_string()
    } else {
        remote_dir.trim().to_string()
    };

    let output = new_adb_command(&adb_path)
        .arg("-s")
        .arg(&serial)
        .arg("push")
        .arg(&local_path)
        .arg(&dest)
        .output()
        .await
        .map_err(|e| format!("执行 adb push 失败: {e}"))?;

    let stdout = String::from_utf8_lossy(&output.stdout).trim().to_string();
    let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
    let raw = if stdout.is_empty() {
        stderr.clone()
    } else {
        stdout.clone()
    };

    if output.status.success() {
        Ok(CommandResult {
            success: true,
            message: format!("已推送到 {dest}"),
            raw_output: raw,
        })
    } else {
        Ok(CommandResult {
            success: false,
            message: if raw.is_empty() {
                "推送失败".into()
            } else {
                raw.clone()
            },
            raw_output: raw,
        })
    }
}

#[tauri::command]
pub async fn pull_file(
    app: AppHandle,
    serial: String,
    remote_path: String,
    local_path: String,
) -> Result<CommandResult, String> {
    let (_, adb_path) = resolve_adb_executable(&app);
    let output = new_adb_command(&adb_path)
        .arg("-s")
        .arg(&serial)
        .arg("pull")
        .arg(&remote_path)
        .arg(&local_path)
        .output()
        .await
        .map_err(|e| format!("执行 adb pull 失败: {e}"))?;

    let stdout = String::from_utf8_lossy(&output.stdout).trim().to_string();
    let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
    let raw = if stdout.is_empty() {
        stderr.clone()
    } else {
        stdout.clone()
    };

    if output.status.success() {
        Ok(CommandResult {
            success: true,
            message: format!("已下载到 {local_path}"),
            raw_output: raw,
        })
    } else {
        Ok(CommandResult {
            success: false,
            message: if raw.is_empty() {
                "下载失败".into()
            } else {
                raw.clone()
            },
            raw_output: raw,
        })
    }
}
