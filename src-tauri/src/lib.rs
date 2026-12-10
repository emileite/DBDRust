mod commands;

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .invoke_handler(tauri::generate_handler![
            commands::load_model,
            commands::save_model,
            commands::generate_sql,
            commands::save_text
        ])
        .run(tauri::generate_context!())
        .expect("error while running DBDRust");
}
