pub const ITEM_LOCAL: &str = "# Profile Template for Clash Verge

proxies: []

proxy-groups: []

rules: []
";

pub const ITEM_MERGE: &str = "# Profile Enhancement Merge Template for Clash Verge

profile:
  store-selected: true
";

pub const ITEM_MERGE_EMPTY: &str = "# Profile Enhancement Merge Template for Clash Verge

";

pub const ITEM_SCRIPT: &str = "// Baize default rules: direct mainland China and private network traffic.\n// This script runs for every subscription via the default Script slot.\n// Prepend-only and DIRECT-only: never references proxy group names,\n// so it stays valid regardless of the subscription's own groups.\n// Users may edit this script or select another one per profile.\nfunction main(config, profileName) {\n  var directRules = [\n    \"IP-CIDR,192.168.0.0/16,DIRECT,no-resolve\",\n    \"IP-CIDR,10.0.0.0/8,DIRECT,no-resolve\",\n    \"IP-CIDR,172.16.0.0/12,DIRECT,no-resolve\",\n    \"IP-CIDR,127.0.0.0/8,DIRECT,no-resolve\",\n    \"IP-CIDR,100.64.0.0/10,DIRECT,no-resolve\",\n    \"GEOIP,CN,DIRECT,no-resolve\",\n    \"GEOSITE,CN,DIRECT\"\n  ];\n  var rules = config[\"rules\"];\n  if (!Array.isArray(rules)) rules = [];\n  config[\"rules\"] = directRules.concat(rules);\n  return config;\n}\n";

pub const ITEM_RULES: &str = "# Profile Enhancement Rules Template for Clash Verge

prepend: []

append: []

delete: []
";

pub const ITEM_PROXIES: &str = "# Profile Enhancement Proxies Template for Clash Verge

prepend: []

append: []

delete: []
";

pub const ITEM_GROUPS: &str = "# Profile Enhancement Groups Template for Clash Verge

prepend: []

append: []

delete: []
";
