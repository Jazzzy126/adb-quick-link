use crate::adb::{CommandResult, new_adb_command, resolve_adb_executable};
use serde::{Deserialize, Serialize};
use std::process::Stdio;
use std::sync::Arc;
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::Duration;
use tauri::{AppHandle, Emitter, State};
use tokio::io::{AsyncBufReadExt, BufReader};
use tokio::process::Child;
use tokio::sync::Mutex;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LogcatEntry {
    pub id: u64,
    pub timestamp: String,
    pub pid: String,
    pub tid: String,
    pub level: String, // "V" | "D" | "I" | "W" | "E" | "F"
    pub tag: String,
    pub message: String,
    pub raw: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LogcatStatusEvent {
    pub running: bool,
    pub serial: String,
    pub message: String,
}

#[derive(Default)]
pub struct LogcatState {
    pub session_id: u64,
    pub active_serial: Option<String>,
    pub child: Option<Child>,
    pub reader_task: Option<tauri::async_runtime::JoinHandle<()>>,
}

pub type SharedLogcat = Arc<Mutex<LogcatState>>;

static NEXT_ENTRY_ID: AtomicU64 = AtomicU64::new(1);

async fn stop_logcat_inner(state: &mut LogcatState) {
    state.session_id = state.session_id.wrapping_add(1);
    state.active_serial = None;

    if let Some(handle) = state.reader_task.take() {
        handle.abort();
    }
    if let Some(mut child) = state.child.take() {
        let _ = child.kill().await;
    }
}

pub fn kill_logcat_sync(shared: &SharedLogcat) {
    if let Ok(mut guard) = shared.try_lock() {
        guard.session_id = guard.session_id.wrapping_add(1);
        guard.active_serial = None;
        if let Some(handle) = guard.reader_task.take() {
            handle.abort();
        }
        if let Some(mut child) = guard.child.take() {
            let _ = child.start_kill();
        }
    }
}

fn normalize_level(lvl: &str) -> Option<&'static str> {
    match lvl {
        "V" => Some("V"),
        "D" => Some("D"),
        "I" => Some("I"),
        "W" => Some("W"),
        "E" => Some("E"),
        "F" | "A" => Some("F"),
        _ => None,
    }
}

fn parse_threadtime_line(raw: &str) -> LogcatEntry {
    let id = NEXT_ENTRY_ID.fetch_add(1, Ordering::Relaxed);
    let trimmed = raw.trim_end_matches(&['\r', '\n'][..]);

    if let Some(parsed) = try_parse_threadtime(id, trimmed) {
        return parsed;
    }

    LogcatEntry {
        id,
        timestamp: String::new(),
        pid: String::new(),
        tid: String::new(),
        level: "I".to_string(),
        tag: String::new(),
        message: trimmed.to_string(),
        raw: trimmed.to_string(),
    }
}

fn try_parse_threadtime(id: u64, line: &str) -> Option<LogcatEntry> {
    let mut rest = line.trim_start();
    let (date, r) = split_ws_token(rest)?;
    if !date.contains('-') {
        return None;
    }
    rest = r;
    let (time, r) = split_ws_token(rest)?;
    if !time.contains(':') {
        return None;
    }
    rest = r;
    let (pid, r) = split_ws_token(rest)?;
    rest = r;
    let (tid, r) = split_ws_token(rest)?;
    rest = r;
    let (lvl_tok, r) = split_ws_token(rest)?;
    let level = normalize_level(lvl_tok)?;

    let (tag, message) = if let Some(colon_idx) = r.find(':') {
        let t = r[..colon_idx].trim();
        let after = &r[colon_idx + 1..];
        let msg = after.strip_prefix(' ').unwrap_or(after);
        (t.to_string(), msg.to_string())
    } else {
        (String::new(), r.to_string())
    };

    Some(LogcatEntry {
        id,
        timestamp: format!("{date} {time}"),
        pid: pid.to_string(),
        tid: tid.to_string(),
        level: level.to_string(),
        tag,
        message,
        raw: line.to_string(),
    })
}

fn split_ws_token(input: &str) -> Option<(&str, &str)> {
    let s = input.trim_start();
    if s.is_empty() {
        return None;
    }
    match s.find(char::is_whitespace) {
        Some(idx) => Some((&s[..idx], s[idx..].trim_start())),
        None => Some((s, "")),
    }
}

#[tauri::command]
pub async fn start_logcat(
    app: AppHandle,
    state: State<'_, SharedLogcat>,
    serial: String,
    pid: Option<String>,
    buffer: Option<String>,
) -> Result<(), String> {
    let serial = serial.trim().to_string();
    if serial.is_empty() {
        return Err("设备序列号不能为空".to_string());
    }

    let (_, adb_path) = resolve_adb_executable(&app);
    let mut cmd = new_adb_command(&adb_path);
    cmd.args(["-s", &serial, "logcat", "-v", "threadtime", "-T", "300"]);

    if let Some(ref buf) = buffer {
        let b = buf.trim();
        if matches!(b, "all" | "main" | "system" | "crash" | "events" | "radio") {
            cmd.args(["-b", b]);
        }
    }

    if let Some(ref p) = pid {
        let p_trimmed = p.trim();
        if !p_trimmed.is_empty() {
            cmd.arg(format!("--pid={p_trimmed}"));
        }
    }

    cmd.stdout(Stdio::piped()).stderr(Stdio::piped());

    let mut guard = state.lock().await;
    stop_logcat_inner(&mut guard).await;

    let mut child = cmd
        .spawn()
        .map_err(|e| format!("启动 adb logcat 失败: {e}"))?;

    let stdout = child
        .stdout
        .take()
        .ok_or_else(|| "无法读取 adb logcat 标准输出".to_string())?;

    let current_session = guard.session_id;
    guard.active_serial = Some(serial.clone());
    guard.child = Some(child);

    let shared_clone = state.inner().clone();
    let app_clone = app.clone();
    let serial_clone = serial.clone();

    let handle = tauri::async_runtime::spawn(async move {
        let mut lines = BufReader::new(stdout).lines();
        let mut batch: Vec<LogcatEntry> = Vec::with_capacity(100);
        let mut ticker = tokio::time::interval(Duration::from_millis(80));
        ticker.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);

        loop {
            tokio::select! {
                line_res = lines.next_line() => {
                    match line_res {
                        Ok(Some(line)) => {
                            if line.is_empty() {
                                continue;
                            }
                            batch.push(parse_threadtime_line(&line));
                            if batch.len() >= 100 {
                                let to_emit = std::mem::take(&mut batch);
                                let _ = app_clone.emit("logcat-batch", to_emit);
                            }
                        }
                        Ok(None) | Err(_) => {
                            if !batch.is_empty() {
                                let to_emit = std::mem::take(&mut batch);
                                let _ = app_clone.emit("logcat-batch", to_emit);
                            }
                            break;
                        }
                    }
                }
                _ = ticker.tick() => {
                    if !batch.is_empty() {
                        let to_emit = std::mem::take(&mut batch);
                        let _ = app_clone.emit("logcat-batch", to_emit);
                    }
                }
            }
        }

        let mut g = shared_clone.lock().await;
        if g.session_id == current_session {
            if let Some(mut c) = g.child.take() {
                let _ = c.kill().await;
            }
            g.active_serial = None;
            g.reader_task = None;
            let _ = app_clone.emit(
                "logcat-status",
                LogcatStatusEvent {
                    running: false,
                    serial: serial_clone,
                    message: "日志流已停止（设备可能已断开）".to_string(),
                },
            );
        }
    });

    guard.reader_task = Some(handle);
    let _ = app.emit(
        "logcat-status",
        LogcatStatusEvent {
            running: true,
            serial,
            message: "正在接收实时日志".to_string(),
        },
    );

    Ok(())
}

#[tauri::command]
pub async fn stop_logcat(state: State<'_, SharedLogcat>) -> Result<(), String> {
    let mut guard = state.lock().await;
    stop_logcat_inner(&mut guard).await;
    Ok(())
}

#[tauri::command]
pub async fn clear_logcat_buffer(app: AppHandle, serial: String) -> Result<CommandResult, String> {
    let (_, adb_path) = resolve_adb_executable(&app);
    let output = new_adb_command(&adb_path)
        .args(["-s", serial.trim(), "logcat", "-c"])
        .output()
        .await
        .map_err(|e| format!("清空设备日志失败: {e}"))?;

    let raw = String::from_utf8_lossy(&output.stderr).trim().to_string();
    Ok(CommandResult {
        success: output.status.success(),
        message: if output.status.success() {
            "已清空设备端日志缓冲区".to_string()
        } else {
            format!("清空设备端日志失败: {raw}")
        },
        raw_output: raw,
    })
}

#[tauri::command]
pub async fn list_installed_packages(
    app: AppHandle,
    serial: String,
) -> Result<Vec<String>, String> {
    let (_, adb_path) = resolve_adb_executable(&app);
    let output = new_adb_command(&adb_path)
        .args(["-s", serial.trim(), "shell", "pm", "list", "packages", "-3"])
        .output()
        .await
        .map_err(|e| format!("获取应用包名失败: {e}"))?;

    if !output.status.success() {
        let err = String::from_utf8_lossy(&output.stderr).trim().to_string();
        return Err(format!("获取应用包名失败: {err}"));
    }

    let stdout = String::from_utf8_lossy(&output.stdout);
    let mut packages: Vec<String> = stdout
        .lines()
        .filter_map(|line| {
            line.trim()
                .strip_prefix("package:")
                .map(|s| s.trim().to_string())
        })
        .filter(|s| !s.is_empty())
        .collect();
    packages.sort();
    Ok(packages)
}

#[tauri::command]
pub async fn resolve_app_pid(
    app: AppHandle,
    serial: String,
    package_name: String,
) -> Result<Option<String>, String> {
    let pkg = package_name.trim();
    if pkg.is_empty() {
        return Ok(None);
    }
    let (_, adb_path) = resolve_adb_executable(&app);
    let output = new_adb_command(&adb_path)
        .args(["-s", serial.trim(), "shell", "pidof", "-s", pkg])
        .output()
        .await
        .map_err(|e| format!("查询 PID 失败: {e}"))?;

    if !output.status.success() {
        return Ok(None);
    }
    let pid = String::from_utf8_lossy(&output.stdout).trim().to_string();
    if pid.is_empty() {
        Ok(None)
    } else {
        Ok(Some(pid))
    }
}

#[tauri::command]
pub async fn clear_app_data(
    app: AppHandle,
    serial: String,
    package_name: String,
) -> Result<CommandResult, String> {
    let pkg = package_name.trim();
    if pkg.is_empty() {
        return Err("请先指定应用包名".to_string());
    }
    let (_, adb_path) = resolve_adb_executable(&app);
    let output = new_adb_command(&adb_path)
        .args(["-s", serial.trim(), "shell", "pm", "clear", pkg])
        .output()
        .await
        .map_err(|e| format!("清除应用数据失败: {e}"))?;

    let stdout = String::from_utf8_lossy(&output.stdout).trim().to_string();
    let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
    let success = output.status.success() && stdout.contains("Success");
    Ok(CommandResult {
        success,
        message: if success {
            format!("已清除 {pkg} 数据")
        } else {
            format!("清除失败: {stdout} {stderr}").trim().to_string()
        },
        raw_output: format!("{stdout}\n{stderr}").trim().to_string(),
    })
}

#[tauri::command]
pub async fn restart_app(
    app: AppHandle,
    serial: String,
    package_name: String,
) -> Result<CommandResult, String> {
    let pkg = package_name.trim();
    if pkg.is_empty() {
        return Err("请先指定应用包名".to_string());
    }
    let (_, adb_path) = resolve_adb_executable(&app);
    let _ = new_adb_command(&adb_path)
        .args(["-s", serial.trim(), "shell", "am", "force-stop", pkg])
        .output()
        .await;

    let output = new_adb_command(&adb_path)
        .args([
            "-s",
            serial.trim(),
            "shell",
            "monkey",
            "-p",
            pkg,
            "-c",
            "android.intent.category.LAUNCHER",
            "1",
        ])
        .output()
        .await
        .map_err(|e| format!("重启应用失败: {e}"))?;

    let stdout = String::from_utf8_lossy(&output.stdout).trim().to_string();
    let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
    let ok = output.status.success() && !stdout.contains("No activities found");
    Ok(CommandResult {
        success: ok,
        message: if ok {
            format!("已重启 {pkg}")
        } else {
            format!("重启失败: {stdout} {stderr}").trim().to_string()
        },
        raw_output: format!("{stdout}\n{stderr}").trim().to_string(),
    })
}

#[tauri::command]
pub async fn save_text_file(path: String, content: String) -> Result<(), String> {
    tokio::fs::write(&path, content.as_bytes())
        .await
        .map_err(|e| format!("保存文件失败: {e}"))
}
