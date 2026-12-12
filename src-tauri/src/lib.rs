mod commands;

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .invoke_handler(tauri::generate_handler![
            commands::load_model,
            commands::save_model,
            commands::generate_sql,
            commands::save_text,
            commands::read_file_hex,
            commands::reverse_engineer_sqlite,
            commands::query_sqlite,
            commands::sync_sqlite,
            commands::save_blob,
            commands::mysql_query,
            commands::mysql_reverse_engineer,
            commands::sync_mysql,
            commands::load_connections,
            commands::save_connections,
            commands::read_file_base64,
            commands::update_blob_sqlite,
            commands::query_odbc,
            commands::reverse_engineer_odbc,
            commands::html_report,
            commands::read_text_file,
            commands::csv_to_inserts,
            commands::simple_web_front,
            commands::serialize_model,
            commands::save_model_sqlite,
            commands::list_models_sqlite,
            commands::load_model_from_db
        ])
        .run(tauri::generate_context!())
        .expect("error while running DBDRust");
}
