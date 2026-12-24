use super::CmdResult;
use crate::{
    core::listener::{ProxyPortSettings, SaveProxyPortsOutcome},
    feat,
};

#[tauri::command]
#[specta::specta]
pub async fn save_proxy_ports(settings: ProxyPortSettings) -> CmdResult<SaveProxyPortsOutcome> {
    feat::save_proxy_ports(settings)
        .await
        .map_err(|error| super::proxy_aware_error(&error))
}
