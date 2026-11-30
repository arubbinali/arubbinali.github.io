use crate::{database::Result, model::Settings};

#[derive(Debug, Clone, Copy)]
pub enum Capability {
    LaunchApplications,
    OpenTerminals,
    OpenLinks,
}

/// Enforced at the native execution boundary, including calls that bypass UI
/// controls. Permission to run a terminal does not replace command review.
pub fn require(settings: &Settings, capability: Capability) -> Result<()> {
    let (allowed, label) = match capability {
        Capability::LaunchApplications => (
            settings.permissions.launch_applications,
            "Opening applications",
        ),
        Capability::OpenTerminals => (
            settings.permissions.open_terminals,
            "Opening terminals and running commands",
        ),
        Capability::OpenLinks => (settings.permissions.open_links, "Opening web links"),
    };
    if allowed {
        Ok(())
    } else {
        Err(format!(
            "{label} is disabled in Settings. Enable this permission before trying again."
        ))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::model::Permissions;

    #[test]
    fn legacy_settings_keep_existing_capabilities() {
        let settings: Settings = serde_json::from_str(
            r#"{"roots":[],"exclusions":[],"theme":"oled","scale":135,"reduceMotion":false,"recordActivity":true,"shell":"powershell"}"#,
        )
        .unwrap();
        assert_eq!(settings.permissions, Permissions::default());
        for capability in [
            Capability::LaunchApplications,
            Capability::OpenTerminals,
            Capability::OpenLinks,
        ] {
            assert!(require(&settings, capability).is_ok());
        }
    }

    #[test]
    fn partial_permission_settings_use_defaults_and_round_trip() {
        let mut json = serde_json::to_value(Settings::default()).unwrap();
        json["permissions"] = serde_json::json!({ "openTerminals": false });
        let settings: Settings = serde_json::from_value(json).unwrap();
        assert!(settings.permissions.launch_applications);
        assert!(!settings.permissions.open_terminals);
        assert!(settings.permissions.open_links);
        let saved = serde_json::to_value(&settings).unwrap();
        assert_eq!(saved["permissions"]["openTerminals"], false);
        assert_eq!(saved["permissions"]["launchApplications"], true);
        assert_eq!(saved["permissions"]["openLinks"], true);
        let restored: Settings = serde_json::from_value(saved).unwrap();
        assert_eq!(restored.permissions, settings.permissions);
    }

    #[test]
    fn each_permission_is_enforced_independently() {
        let mut settings = Settings::default();
        settings.permissions.launch_applications = false;
        assert!(require(&settings, Capability::LaunchApplications).is_err());
        assert!(require(&settings, Capability::OpenTerminals).is_ok());
        assert!(require(&settings, Capability::OpenLinks).is_ok());
        settings.permissions.open_terminals = false;
        assert!(require(&settings, Capability::OpenTerminals).is_err());
        settings.permissions.open_links = false;
        assert!(require(&settings, Capability::OpenLinks).is_err());
    }
}
