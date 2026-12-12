const COMMANDS: &[&str] = &[
    "create",
    "show",
    "hide",
    "destroy",
    "loadurl",
    "inject",
    "set_cookies",
    "get_cookies",
    "remove_cookies",
];

fn main() {
    tauri_plugin::Builder::new(COMMANDS)
        .android_path("android")
        .build();
}
