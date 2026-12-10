const COMMANDS: &[&str] = &["create", "show", "hide", "destroy", "loadurl", "inject"];

fn main() {
  tauri_plugin::Builder::new(COMMANDS)
    .android_path("android")
    .build();
}
