mod adb;
mod logcat;
mod mdns;
mod tools;

use logcat::{LogcatState, SharedLogcat, kill_logcat_sync};
use mdns::{MdnsManager, SharedMdns, start_mdns_discovery};
use std::sync::{Arc, Mutex};
use tauri::RunEvent;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let mdns_state: SharedMdns = Arc::new(Mutex::new(MdnsManager::default()));
    let logcat_state: SharedLogcat = Arc::new(tokio::sync::Mutex::new(LogcatState::default()));
    let logcat_on_exit = logcat_state.clone();

    let app = tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .manage(mdns_state.clone())
        .manage(logcat_state)
        .setup(move |app| {
            start_mdns_discovery(app.handle().clone(), mdns_state.clone());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            adb::get_adb_status,
            adb::update_platform_tools,
            adb::list_devices,
            adb::pair_device,
            adb::connect_device,
            adb::disconnect_device,
            adb::enable_tcpip,
            adb::install_apk,
            mdns::get_mdns_devices,
            mdns::create_qr_session,
            logcat::start_logcat,
            logcat::stop_logcat,
            logcat::clear_logcat_buffer,
            logcat::list_installed_packages,
            logcat::resolve_app_pid,
            logcat::clear_app_data,
            logcat::restart_app,
            logcat::save_text_file,
            tools::get_device_details,
            tools::get_debug_toggles,
            tools::set_debug_toggle,
            tools::run_device_action,
            tools::list_remote_files,
            tools::push_file,
            tools::pull_file,
        ])
        .build(tauri::generate_context!())
        .expect("error while running tauri application");

    app.run(move |_app_handle, event| {
        if matches!(event, RunEvent::Exit) {
            kill_logcat_sync(&logcat_on_exit);
        }
    });
}
