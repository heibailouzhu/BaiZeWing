pub const ITEM_LOCAL: &str = "# Profile Template for BaiZeWing

proxies: []

proxy-groups: []

rules: []
";

pub const ITEM_MERGE: &str = "# Profile Enhancement Merge Template for BaiZeWing

profile:
  store-selected: true
";

pub const ITEM_MERGE_EMPTY: &str = "# Profile Enhancement Merge Template for BaiZeWing

";

pub const ITEM_SCRIPT: &str = "// Baize default rules: direct mainland China and private network traffic.\n// This script runs for every subscription via the default Script slot.\n// Prepend-only and DIRECT-only: never references proxy group names,\n// so it stays valid regardless of the subscription's own groups.\n// Users may edit this script or select another one per profile.\nfunction main(config, profileName) {\n  var directRules = [\n    \"IP-CIDR,192.168.0.0/16,DIRECT,no-resolve\",\n    \"IP-CIDR,10.0.0.0/8,DIRECT,no-resolve\",\n    \"IP-CIDR,172.16.0.0/12,DIRECT,no-resolve\",\n    \"IP-CIDR,127.0.0.0/8,DIRECT,no-resolve\",\n    \"IP-CIDR,100.64.0.0/10,DIRECT,no-resolve\",\n    \"GEOIP,CN,DIRECT,no-resolve\",\n    \"GEOSITE,CN,DIRECT\"\n  ];\n  var rules = config[\"rules\"];\n  if (!Array.isArray(rules)) rules = [];\n  config[\"rules\"] = directRules.concat(rules);\n  return config;\n}\n";

/// The rules `ITEM_SCRIPT` prepends, for the native fast path in
/// `enhance::script`; the test below keeps the two in sync.
pub const ITEM_SCRIPT_DIRECT_RULES: &[&str] = &[
    "IP-CIDR,192.168.0.0/16,DIRECT,no-resolve",
    "IP-CIDR,10.0.0.0/8,DIRECT,no-resolve",
    "IP-CIDR,172.16.0.0/12,DIRECT,no-resolve",
    "IP-CIDR,127.0.0.0/8,DIRECT,no-resolve",
    "IP-CIDR,100.64.0.0/10,DIRECT,no-resolve",
    "GEOIP,CN,DIRECT,no-resolve",
    "GEOSITE,CN,DIRECT",
];

pub const ITEM_RULES: &str = "# Profile Enhancement Rules Template for BaiZeWing

prepend: []

append: []

delete: []
";

pub const ITEM_PROXIES: &str = "# Profile Enhancement Proxies Template for BaiZeWing

prepend: []

append: []

delete: []
";

pub const ITEM_GROUPS: &str = "# Profile Enhancement Groups Template for BaiZeWing

prepend: []

append: []

delete: []
";

#[cfg(test)]
mod tests {
    use super::{ITEM_SCRIPT, ITEM_SCRIPT_DIRECT_RULES};

    #[test]
    fn native_direct_rules_match_the_script_template() {
        for rule in ITEM_SCRIPT_DIRECT_RULES {
            assert!(
                ITEM_SCRIPT.contains(&format!("\"{rule}\"")),
                "rule {rule} missing from ITEM_SCRIPT"
            );
        }
    }
}
