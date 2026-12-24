use parking_lot::RwLock;
use tauri::{State, command};

use crate::Platform;

/// 获取应用的运行时间（毫秒）
#[command]
#[specta::specta]
pub fn get_app_uptime(state: State<'_, RwLock<Platform>>) -> Result<u128, String> {
    Ok(state.inner().read().appinfo.app_startup_time.elapsed().as_millis())
}
