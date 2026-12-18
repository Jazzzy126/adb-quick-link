use futures_util::StreamExt;
use serde::{Deserialize, Serialize};
use std::io::Write;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Emitter, Manager};
use tokio::process::Command;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AdbStatus {
    pub available: bool,
    pub source: String, // "managed" | "system" | "none"
    pub path: Option<String>,
    pub version: Option<String>,
    pub managed_dir: String,
    pub default_download_url: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AdbUpdateProgress {
    pub stage: String, // "downloading" | "extracting" | "done" | "error"
    pub downloaded: u64,
    pub total: Option<u64>,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AdbDevice {
    pub serial: String,
    pub state: String,
    pub model: Option<String>,
    pub product: Option<String>,
    pub device: Option<String>,
    pub transport_id: Option<String>,
    pub is_wireless: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CommandResult {
    pub success: bool,
    pub message: String,
    pub raw_output: String,
}

pub fn default_platform_tools_url() -> &'static str {
    #[cfg(target_os = "windows")]
    {
        "https://dl.google.com/android/repository/platform-tools-latest-windows.zip"
    }
    #[cfg(target_os = "macos")]
    {
        "https://dl.google.com/android/repository/platform-tools-latest-darwin.zip"
    }
    #[cfg(target_os = "linux")]
    {
        "https://dl.google.com/android/repository/platform-tools-latest-linux.zip"
    }
}

pub fn adb_binary_name() -> &'static str {
    #[cfg(target_os = "windows")]
    {
        "adb.exe"
    }
    #[cfg(not(target_os = "windows"))]
    {
        "adb"
    }
}

pub fn managed_platform_tools_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let base = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("无法获取应用数据目录: {e}"))?;
    Ok(base.join("platform-tools"))
}

pub fn resolve_adb_executable(app: &AppHandle) -> (String, String) {
    if let Ok(dir) = managed_platform_tools_dir(app) {
        let managed = dir.join(adb_binary_name());
        if managed.exists() {
            return ("managed".to_string(), managed.to_string_lossy().to_string());
        }
    }
    ("system".to_string(), adb_binary_name().to_string())
}

pub fn new_adb_command(adb_path: &str) -> Command {
    let mut cmd = Command::new(adb_path);
    #[cfg(target_os = "windows")]
    {
        // CREATE_NO_WINDOW
        cmd.creation_flags(0x08000000);
    }
    cmd
}

async fn probe_adb_version(adb_path: &str) -> Option<String> {
    let output = new_adb_command(adb_path)
        .arg("version")
        .output()
        .await
        .ok()?;
    if !output.status.success() {
        return None;
    }
    let text = String::from_utf8_lossy(&output.stdout);
    for line in text.lines() {
        let trimmed = line.trim();
        if let Some(rest) = trimmed.strip_prefix("Version ") {
            let ver = rest.split('-').next().unwrap_or(rest).trim();
            if !ver.is_empty() {
                return Some(ver.to_string());
            }
        }
    }
    if let Some(first) = text.lines().next() {
        let trimmed = first.trim();
        if trimmed.starts_with("Android Debug Bridge version ")
            && let Some(ver) = trimmed.split_whitespace().last()
        {
            return Some(ver.to_string());
        }
        if !trimmed.is_empty() {
            return Some(trimmed.to_string());
        }
    }
    None
}

#[tauri::command]
pub async fn get_adb_status(app: AppHandle) -> Result<AdbStatus, String> {
    let managed_dir = managed_platform_tools_dir(&app)?;
    let managed_bin = managed_dir.join(adb_binary_name());

    if managed_bin.exists() {
        let path_str = managed_bin.to_string_lossy().to_string();
        if let Some(version) = probe_adb_version(&path_str).await {
            return Ok(AdbStatus {
                available: true,
                source: "managed".to_string(),
                path: Some(path_str),
                version: Some(version),
                managed_dir: managed_dir.to_string_lossy().to_string(),
                default_download_url: default_platform_tools_url().to_string(),
            });
        }
    }

    let sys_bin = adb_binary_name();
    if let Some(version) = probe_adb_version(sys_bin).await {
        return Ok(AdbStatus {
            available: true,
            source: "system".to_string(),
            path: Some(sys_bin.to_string()),
            version: Some(version),
            managed_dir: managed_dir.to_string_lossy().to_string(),
            default_download_url: default_platform_tools_url().to_string(),
        });
    }

    Ok(AdbStatus {
        available: false,
        source: "none".to_string(),
        path: None,
        version: None,
        managed_dir: managed_dir.to_string_lossy().to_string(),
        default_download_url: default_platform_tools_url().to_string(),
    })
}

fn emit_progress(app: &AppHandle, stage: &str, downloaded: u64, total: Option<u64>, message: &str) {
    let _ = app.emit(
        "adb-update-progress",
        AdbUpdateProgress {
            stage: stage.to_string(),
            downloaded,
            total,
            message: message.to_string(),
        },
    );
}

#[tauri::command]
pub async fn update_platform_tools(
    app: AppHandle,
    source_url: Option<String>,
) -> Result<AdbStatus, String> {
    let url = source_url
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| default_platform_tools_url().to_string());

    let managed_dir = managed_platform_tools_dir(&app)?;
    let parent_dir = managed_dir
        .parent()
        .ok_or_else(|| "无效的数据目录".to_string())?
        .to_path_buf();
    tokio::fs::create_dir_all(&parent_dir)
        .await
        .map_err(|e| format!("创建目录失败: {e}"))?;

    emit_progress(&app, "downloading", 0, None, "正在连接下载源...");

    let client = reqwest::Client::builder()
        .user_agent("adb-quick-link/0.1")
        .build()
        .map_err(|e| format!("初始化 HTTP 客户端失败: {e}"))?;

    let resp = client
        .get(&url)
        .send()
        .await
        .map_err(|e| format!("请求下载源失败: {e}"))?;

    if !resp.status().is_success() {
        return Err(format!("下载失败，HTTP 状态码: {}", resp.status()));
    }

    let total = resp.content_length();
    let zip_path = parent_dir.join("platform-tools-download.zip");
    let mut file =
        std::fs::File::create(&zip_path).map_err(|e| format!("创建临时压缩包失败: {e}"))?;

    let mut downloaded: u64 = 0;
    let mut stream = resp.bytes_stream();
    let mut last_emit = 0u64;

    while let Some(chunk) = stream.next().await {
        let bytes = chunk.map_err(|e| format!("读取下载流失败: {e}"))?;
        file.write_all(&bytes)
            .map_err(|e| format!("写入压缩包失败: {e}"))?;
        downloaded += bytes.len() as u64;
        if downloaded - last_emit >= 256 * 1024 || total.is_some_and(|t| downloaded >= t) {
            last_emit = downloaded;
            emit_progress(
                &app,
                "downloading",
                downloaded,
                total,
                "正在下载 platform-tools...",
            );
        }
    }
    drop(file);

    emit_progress(
        &app,
        "extracting",
        downloaded,
        total,
        "正在停止旧版 ADB 并解压...",
    );

    // Stop any running managed adb server so adb.exe is not locked on Windows
    let managed_bin = managed_dir.join(adb_binary_name());
    if managed_bin.exists() {
        let _ = new_adb_command(&managed_bin.to_string_lossy())
            .arg("kill-server")
            .output()
            .await;
        tokio::time::sleep(std::time::Duration::from_millis(300)).await;
    }

    let target_dir = managed_dir.clone();
    let zip_path_clone = zip_path.clone();
    tokio::task::spawn_blocking(move || extract_platform_tools_zip(&zip_path_clone, &target_dir))
        .await
        .map_err(|e| format!("解压任务异常: {e}"))??;

    let _ = tokio::fs::remove_file(&zip_path).await;

    emit_progress(&app, "done", downloaded, total, "ADB 更新完成");
    get_adb_status(app).await
}

fn extract_platform_tools_zip(zip_path: &Path, target_dir: &Path) -> Result<(), String> {
    if target_dir.exists() {
        std::fs::remove_dir_all(target_dir).map_err(|e| {
            format!("清理旧版 platform-tools 失败（请确认无程序占用 adb.exe）: {e}")
        })?;
    }
    std::fs::create_dir_all(target_dir).map_err(|e| format!("创建目标目录失败: {e}"))?;

    let file = std::fs::File::open(zip_path).map_err(|e| format!("打开压缩包失败: {e}"))?;
    let mut archive = zip::ZipArchive::new(file).map_err(|e| format!("解析 ZIP 失败: {e}"))?;

    for i in 0..archive.len() {
        let mut entry = archive
            .by_index(i)
            .map_err(|e| format!("读取 ZIP 条目失败: {e}"))?;
        let Some(enclosed) = entry.enclosed_name() else {
            continue;
        };

        // Strip leading "platform-tools/" prefix if present
        let rel_path = enclosed.strip_prefix("platform-tools").unwrap_or(&enclosed);
        if rel_path.as_os_str().is_empty() {
            continue;
        }

        let out_path = target_dir.join(rel_path);
        if entry.is_dir() {
            std::fs::create_dir_all(&out_path).map_err(|e| format!("创建子目录失败: {e}"))?;
        } else {
            if let Some(parent) = out_path.parent() {
                std::fs::create_dir_all(parent).map_err(|e| format!("创建父目录失败: {e}"))?;
            }
            let mut out_file =
                std::fs::File::create(&out_path).map_err(|e| format!("创建文件失败: {e}"))?;
            std::io::copy(&mut entry, &mut out_file).map_err(|e| format!("解压文件失败: {e}"))?;

            #[cfg(unix)]
            {
                use std::os::unix::fs::PermissionsExt;
                if let Some(mode) = entry.unix_mode() {
                    let _ =
                        std::fs::set_permissions(&out_path, std::fs::Permissions::from_mode(mode));
                }
            }
        }
    }

    Ok(())
}

async fn run_adb(app: &AppHandle, args: &[&str]) -> Result<(bool, String), String> {
    let (_, adb_path) = resolve_adb_executable(app);
    let output = new_adb_command(&adb_path)
        .args(args)
        .output()
        .await
        .map_err(|e| format!("执行 adb 失败（请先在右上角下载/更新 ADB）: {e}"))?;

    let stdout = String::from_utf8_lossy(&output.stdout).trim().to_string();
    let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
    let combined = match (stdout.is_empty(), stderr.is_empty()) {
        (false, false) => format!("{stdout}\n{stderr}"),
        (false, true) => stdout,
        (true, false) => stderr,
        (true, true) => String::new(),
    };

    Ok((output.status.success(), combined))
}

#[tauri::command]
pub async fn list_devices(app: AppHandle) -> Result<Vec<AdbDevice>, String> {
    let (ok, output) = run_adb(&app, &["devices", "-l"]).await?;
    if !ok {
        return Err(if output.is_empty() {
            "获取设备列表失败".to_string()
        } else {
            output
        });
    }

    let mut devices = Vec::new();
    for line in output.lines().skip(1) {
        let trimmed = line.trim();
        if trimmed.is_empty() {
            continue;
        }
        let tokens: Vec<&str> = trimmed.split_whitespace().collect();
        if tokens.len() < 2 {
            continue;
        }
        let state_idx = tokens.iter().position(|&t| {
            matches!(
                t,
                "device"
                    | "offline"
                    | "unauthorized"
                    | "authorizing"
                    | "recovery"
                    | "sideload"
                    | "bootloader"
                    | "host"
            )
        });
        let (serial, state, meta_tokens) = match state_idx {
            Some(idx) if idx >= 1 => (
                tokens[..idx].join(" "),
                tokens[idx].to_string(),
                &tokens[idx + 1..],
            ),
            _ => (tokens[0].to_string(), tokens[1].to_string(), &tokens[2..]),
        };

        let mut model = None;
        let mut product = None;
        let mut device = None;
        let mut transport_id = None;

        for &token in meta_tokens {
            if let Some(v) = token.strip_prefix("model:") {
                model = Some(v.replace('_', " "));
            } else if let Some(v) = token.strip_prefix("product:") {
                product = Some(v.to_string());
            } else if let Some(v) = token.strip_prefix("device:") {
                device = Some(v.to_string());
            } else if let Some(v) = token.strip_prefix("transport_id:") {
                transport_id = Some(v.to_string());
            }
        }

        let is_wireless = serial.contains(':') || serial.contains("_adb-tls-connect");
        devices.push(AdbDevice {
            serial: serial.to_string(),
            state: state.to_string(),
            model,
            product,
            device,
            transport_id,
            is_wireless,
        });
    }

    Ok(devices)
}

#[tauri::command]
pub async fn pair_device(
    app: AppHandle,
    address: String,
    code: String,
) -> Result<CommandResult, String> {
    let addr = address.trim();
    let pin = code.trim();
    if addr.is_empty() || pin.is_empty() {
        return Err("请输入配对地址（IP:端口）和配对码".to_string());
    }
    let (ok, output) = run_adb(&app, &["pair", addr, pin]).await?;
    let success = ok && output.to_lowercase().contains("successfully paired");
    let message = if success {
        format!("配对成功：{addr}")
    } else if output.is_empty() {
        "配对失败，请检查 IP、端口和配对码是否过期".to_string()
    } else {
        format!("配对失败：{output}")
    };
    Ok(CommandResult {
        success,
        message,
        raw_output: output,
    })
}

#[tauri::command]
pub async fn connect_device(app: AppHandle, address: String) -> Result<CommandResult, String> {
    let addr = address.trim();
    if addr.is_empty() {
        return Err("请输入连接地址（IP:端口）".to_string());
    }
    let (ok, output) = run_adb(&app, &["connect", addr]).await?;
    let lower = output.to_lowercase();
    let success = ok && (lower.contains("connected to") || lower.contains("already connected"));
    let message = if success {
        format!("已连接：{addr}")
    } else if output.is_empty() {
        "连接失败，请确认设备与电脑在同一局域网且已开启无线调试".to_string()
    } else {
        format!("连接失败：{output}")
    };
    Ok(CommandResult {
        success,
        message,
        raw_output: output,
    })
}

#[tauri::command]
pub async fn disconnect_device(
    app: AppHandle,
    address: Option<String>,
) -> Result<CommandResult, String> {
    let (ok, output) = match address.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        Some(addr) => run_adb(&app, &["disconnect", addr]).await?,
        None => run_adb(&app, &["disconnect"]).await?,
    };
    Ok(CommandResult {
        success: ok,
        message: if output.is_empty() {
            "已断开连接".to_string()
        } else {
            output.clone()
        },
        raw_output: output,
    })
}

#[tauri::command]
pub async fn enable_tcpip(
    app: AppHandle,
    serial: String,
    port: Option<u16>,
) -> Result<CommandResult, String> {
    let p = port.unwrap_or(5555).to_string();
    let (ok, output) = run_adb(&app, &["-s", serial.trim(), "tcpip", &p]).await?;
    Ok(CommandResult {
        success: ok,
        message: if ok {
            format!("已为设备开启 TCP/IP 调试端口 {p}，现在可拔掉 USB 线并输入手机 IP:{p} 连接")
        } else {
            format!("开启失败：{output}")
        },
        raw_output: output,
    })
}

fn translate_install_error(raw: &str) -> String {
    if raw.contains("INSTALL_FAILED_UPDATE_INCOMPATIBLE") {
        "签名不一致：手机上已存在不同签名的同名应用，请先卸载旧版本再安装".to_string()
    } else if raw.contains("INSTALL_FAILED_VERSION_DOWNGRADE") {
        "版本降级被拒绝：可勾选「允许降级安装」后重试".to_string()
    } else if raw.contains("INSTALL_FAILED_NO_MATCHING_ABIS") {
        "CPU 架构不匹配：该 APK 不支持当前设备的处理器架构".to_string()
    } else if raw.contains("INSTALL_FAILED_INSUFFICIENT_STORAGE") {
        "设备存储空间不足，请清理空间后重试".to_string()
    } else if raw.contains("INSTALL_FAILED_USER_RESTRICTED") {
        "安装被手机系统拦截：请在手机「开发者选项」中开启「USB 安装 / 允许通过 ADB 安装应用」"
            .to_string()
    } else if raw.contains("INSTALL_PARSE_FAILED") {
        "APK 文件解析失败，请检查安装包是否完整".to_string()
    } else if raw.is_empty() {
        "安装失败，未返回详细信息".to_string()
    } else {
        format!("安装失败：{raw}")
    }
}

#[tauri::command]
pub async fn install_apk(
    app: AppHandle,
    serial: String,
    apk_path: String,
    replace: Option<bool>,
    allow_downgrade: Option<bool>,
) -> Result<CommandResult, String> {
    let target = serial.trim();
    let path = apk_path.trim();
    if target.is_empty() {
        return Err("请先选择要安装到的目标设备".to_string());
    }
    if !Path::new(path).exists() {
        return Err(format!("找不到安装包文件：{path}"));
    }

    let mut args = vec!["-s", target, "install"];
    if replace.unwrap_or(true) {
        args.push("-r");
    }
    if allow_downgrade.unwrap_or(false) {
        args.push("-d");
    }
    args.push(path);

    let (ok, output) = run_adb(&app, &args).await?;
    let success = ok && output.contains("Success");
    let message = if success {
        "安装成功！".to_string()
    } else {
        translate_install_error(&output)
    };

    Ok(CommandResult {
        success,
        message,
        raw_output: output,
    })
}
