use crate::adb::{new_adb_command, resolve_adb_executable};
use mdns_sd::{ServiceDaemon, ServiceEvent};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Emitter};

const PAIRING_SERVICE: &str = "_adb-tls-pairing._tcp.local.";
const CONNECT_SERVICE: &str = "_adb-tls-connect._tcp.local.";

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DiscoveredMdnsDevice {
    pub fullname: String,
    pub instance_name: String,
    pub service_kind: String, // "pairing" | "connect"
    pub ip: String,
    pub port: u16,
    pub address: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct QrSession {
    pub service_name: String,
    pub password: String,
    pub qr_payload: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct QrPairEvent {
    pub success: bool,
    pub address: String,
    pub message: String,
}

#[derive(Default)]
pub struct MdnsManager {
    devices: HashMap<String, DiscoveredMdnsDevice>,
    active_qr: Option<QrSession>,
}

pub type SharedMdns = Arc<Mutex<MdnsManager>>;

pub fn start_mdns_discovery(app: AppHandle, state: SharedMdns) {
    std::thread::spawn(move || {
        let Ok(daemon) = ServiceDaemon::new() else {
            return;
        };

        let pairing_rx = daemon.browse(PAIRING_SERVICE).ok();
        let connect_rx = daemon.browse(CONNECT_SERVICE).ok();

        let app_pairing = app.clone();
        let state_pairing = state.clone();
        if let Some(rx) = pairing_rx {
            std::thread::spawn(move || {
                while let Ok(event) = rx.recv() {
                    handle_mdns_event(&app_pairing, &state_pairing, "pairing", event);
                }
            });
        }

        if let Some(rx) = connect_rx {
            while let Ok(event) = rx.recv() {
                handle_mdns_event(&app, &state, "connect", event);
            }
        }
    });
}

fn handle_mdns_event(app: &AppHandle, state: &SharedMdns, kind: &str, event: ServiceEvent) {
    match event {
        ServiceEvent::ServiceResolved(info) => {
            let fullname = info.get_fullname().to_string();
            let instance_name = fullname
                .split('.')
                .next()
                .unwrap_or(&fullname)
                .to_string();
            let port = info.get_port();

            // Prefer IPv4 address for reliable adb pair/connect
            let ip_opt = info
                .get_addresses_v4()
                .into_iter()
                .next()
                .map(|ip| ip.to_string())
                .or_else(|| info.get_addresses().iter().next().map(|ip| ip.to_string()));

            let Some(ip) = ip_opt else {
                return;
            };

            let address = format!("{ip}:{port}");
            let device = DiscoveredMdnsDevice {
                fullname: fullname.clone(),
                instance_name: instance_name.clone(),
                service_kind: kind.to_string(),
                ip: ip.clone(),
                port,
                address: address.clone(),
            };

            let mut qr_match: Option<(String, String)> = None;
            let snapshot = {
                let mut guard = state.lock().unwrap();
                guard.devices.insert(fullname, device);

                if kind == "pairing" {
                    if let Some(qr) = &guard.active_qr {
                        if instance_name == qr.service_name
                            || instance_name.starts_with(&qr.service_name)
                        {
                            qr_match = Some((address.clone(), qr.password.clone()));
                            guard.active_qr = None;
                        }
                    }
                }

                let mut list: Vec<_> = guard.devices.values().cloned().collect();
                list.sort_by(|a, b| a.address.cmp(&b.address));
                list
            };

            let _ = app.emit("mdns-devices-updated", snapshot);

            if let Some((pair_addr, password)) = qr_match {
                let app_clone = app.clone();
                tauri::async_runtime::spawn(async move {
                    let (_, adb_path) = resolve_adb_executable(&app_clone);
                    let output = new_adb_command(&adb_path)
                        .args(["pair", &pair_addr, &password])
                        .output()
                        .await;

                    let (success, message) = match output {
                        Ok(out) => {
                            let text = format!(
                                "{} {}",
                                String::from_utf8_lossy(&out.stdout),
                                String::from_utf8_lossy(&out.stderr)
                            );
                            let ok = out.status.success()
                                && text.to_lowercase().contains("successfully paired");
                            let msg = if ok {
                                format!("扫码配对成功：{pair_addr}")
                            } else {
                                format!("扫码配对失败：{}", text.trim())
                            };
                            (ok, msg)
                        }
                        Err(e) => (false, format!("执行 adb pair 失败: {e}")),
                    };

                    let _ = app_clone.emit(
                        "qr-pair-result",
                        QrPairEvent {
                            success,
                            address: pair_addr,
                            message,
                        },
                    );
                });
            }
        }
        ServiceEvent::ServiceRemoved(_ty, fullname) => {
            let snapshot = {
                let mut guard = state.lock().unwrap();
                guard.devices.remove(&fullname);
                let mut list: Vec<_> = guard.devices.values().cloned().collect();
                list.sort_by(|a, b| a.address.cmp(&b.address));
                list
            };
            let _ = app.emit("mdns-devices-updated", snapshot);
        }
        _ => {}
    }
}

#[tauri::command]
pub fn get_mdns_devices(state: tauri::State<SharedMdns>) -> Vec<DiscoveredMdnsDevice> {
    let guard = state.lock().unwrap();
    let mut list: Vec<_> = guard.devices.values().cloned().collect();
    list.sort_by(|a, b| a.address.cmp(&b.address));
    list
}

#[tauri::command]
pub fn create_qr_session(state: tauri::State<SharedMdns>) -> QrSession {
    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(123456);
    let service_name = format!("ADB_WIFI_{}", now % 1_000_000);
    let password = format!("{:06}", (now / 7) % 1_000_000);
    let qr_payload = format!("WIFI:T:ADB;S:{service_name};P:{password};;");

    let session = QrSession {
        service_name,
        password,
        qr_payload,
    };

    let mut guard = state.lock().unwrap();
    guard.active_qr = Some(session.clone());
    session
}
