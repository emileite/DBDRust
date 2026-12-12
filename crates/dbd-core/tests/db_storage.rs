use dbd_core::{list_models_sqlite, load_model_sqlite, save_model_sqlite};

#[test]
fn stores_and_loads_models_in_sqlite() {
    let path = std::env::temp_dir().join(format!("dbdrust_models_{}.sqlite", std::process::id()));
    let _ = std::fs::remove_file(&path);
    let path_str = path.to_string_lossy().to_string();

    save_model_sqlite(&path_str, "model-a", "<a/>").unwrap();
    save_model_sqlite(&path_str, "model-b", "<b/>").unwrap();
    save_model_sqlite(&path_str, "model-a", "<a2/>").unwrap();

    let models = list_models_sqlite(&path_str).unwrap();
    assert_eq!(models.len(), 2);
    assert_eq!(load_model_sqlite(&path_str, "model-a").unwrap(), "<a2/>");
    assert_eq!(load_model_sqlite(&path_str, "model-b").unwrap(), "<b/>");

    let _ = std::fs::remove_file(&path);
}
