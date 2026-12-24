use crate::utils::tmpl;

use super::field::use_lowercase_owned;
use clash_verge_logging::{Type, logging};
use serde_yaml_ng::{Mapping, Value};
use smartstring::alias::String;

type ScriptResult = (Mapping, Vec<String>, Vec<(String, String)>);

/// The default template only prepends the DIRECT rules; apply that
/// natively. Custom JavaScript enhancement was removed with the script
/// editor, so a stored non-template script is ignored (config returned
/// unchanged) instead of executed.
pub(super) async fn use_script(script: String, config: Mapping, name: String) -> ScriptResult {
    if script == tmpl::ITEM_SCRIPT {
        let mut config = use_lowercase_owned(config);
        let changed_keys = if prepend_default_direct_rules(&mut config) {
            vec!["rules".into()]
        } else {
            vec![]
        };
        return (config, changed_keys, vec![]);
    }

    logging!(
        warn,
        Type::Core,
        "ignoring custom enhancement script for profile {name}: script execution was removed"
    );
    (
        config,
        vec![],
        vec![(
            "exception".into(),
            "custom enhancement scripts are no longer executed".into(),
        )],
    )
}

/// Mirror of `ITEM_SCRIPT`'s prepend. Idempotent because the global and
/// per-profile slots both default to the template and run back to back.
fn prepend_default_direct_rules(config: &mut Mapping) -> bool {
    let direct = tmpl::ITEM_SCRIPT_DIRECT_RULES;
    let existing = match config.get("rules") {
        Some(Value::Sequence(rules)) => rules.clone(),
        _ => Vec::new(),
    };
    let already_prepended = existing.len() >= direct.len()
        && existing[..direct.len()]
            .iter()
            .zip(direct)
            .all(|(rule, expected)| rule.as_str() == Some(expected));
    if already_prepended {
        return false;
    }
    let mut rules: Vec<Value> = direct.iter().map(|rule| Value::from(*rule)).collect();
    rules.extend(existing);
    config.insert("rules".into(), Value::Sequence(rules));
    true
}

#[cfg(test)]
#[allow(clippy::expect_used, clippy::panic, reason = "tests assert by panicking")]
mod tests {
    use super::{Mapping, Value, prepend_default_direct_rules, tmpl, use_script};

    fn config_with_rules(rules: Vec<Value>) -> Mapping {
        let mut config = Mapping::new();
        config.insert("rules".into(), Value::Sequence(rules));
        config
    }

    fn rule_strings(config: &Mapping) -> Vec<&str> {
        config
            .get("rules")
            .and_then(Value::as_sequence)
            .expect("rules should be a sequence")
            .iter()
            .filter_map(Value::as_str)
            .collect()
    }

    #[tokio::test]
    async fn the_default_template_actually_prepends_its_rules() {
        // Regression: the fast path treated the template as identity, so
        // the default CN/private DIRECT rules never reached the config.
        let config = config_with_rules(vec![Value::from("MATCH,PROXY")]);

        let (result, changed_keys, logs) = use_script(tmpl::ITEM_SCRIPT.into(), config, "test".into()).await;

        let rules = rule_strings(&result);
        assert_eq!(
            &rules[..tmpl::ITEM_SCRIPT_DIRECT_RULES.len()],
            tmpl::ITEM_SCRIPT_DIRECT_RULES
        );
        assert_eq!(rules.last(), Some(&"MATCH,PROXY"));
        assert_eq!(changed_keys.len(), 1);
        assert!(logs.is_empty());
    }

    #[test]
    fn prepending_twice_does_not_duplicate() {
        let mut config = config_with_rules(vec![Value::from("MATCH,PROXY")]);

        assert!(prepend_default_direct_rules(&mut config));
        assert!(!prepend_default_direct_rules(&mut config));
        assert_eq!(rule_strings(&config).len(), tmpl::ITEM_SCRIPT_DIRECT_RULES.len() + 1);
    }

    #[test]
    fn missing_or_non_array_rules_are_replaced_like_the_script_does() {
        let mut missing = Mapping::new();
        assert!(prepend_default_direct_rules(&mut missing));
        assert_eq!(rule_strings(&missing), tmpl::ITEM_SCRIPT_DIRECT_RULES);

        let mut non_array = Mapping::new();
        non_array.insert("rules".into(), Value::from("MATCH,PROXY"));
        assert!(prepend_default_direct_rules(&mut non_array));
        assert_eq!(rule_strings(&non_array), tmpl::ITEM_SCRIPT_DIRECT_RULES);
    }
}
