export type UserRuleType = 'DOMAIN' | 'DOMAIN-SUFFIX' | 'IP-CIDR' | 'IP-CIDR6'

export interface BaizeUserRule {
  uid: string
  rule_type: UserRuleType
  value: string
  /** DIRECT | PROXY (main group) | proxy group name */
  policy: string
  enabled: boolean
}

const DOMAIN_RE =
  /^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/

/** Strip scheme/path/port and a leading wildcard, lowercase. */
export const normalizeDomain = (raw: string): string => {
  let value = raw.trim().toLowerCase()
  value = value.replace(/^[a-z][a-z0-9+.-]*:\/\//, '')
  value = value.split(/[/?#]/)[0]
  value = value.replace(/:\d+$/, '')
  value = value.replace(/^\*\./, '').replace(/^\./, '')
  return value
}

export const isValidDomain = (value: string): boolean =>
  DOMAIN_RE.test(value)

const isValidIpv4 = (value: string): boolean => {
  const parts = value.split('.')
  return (
    parts.length === 4 &&
    parts.every((part) => /^\d{1,3}$/.test(part) && Number(part) <= 255)
  )
}

const isValidIpv6 = (value: string): boolean => {
  if (!value.includes(':')) return false
  try {
    // URL parsing validates IPv6 literals.
    new URL(`http://[${value}]/`)
    return true
  } catch {
    return false
  }
}

/**
 * Normalize an IP / CIDR value: bare IPs gain a host mask.
 * Returns the rule type to store plus the normalized value, or null.
 */
export const normalizeIpRule = (
  raw: string,
): { ruleType: 'IP-CIDR' | 'IP-CIDR6'; value: string } | null => {
  const value = raw.trim()
  const [addr, mask, ...rest] = value.split('/')
  if (rest.length > 0 || !addr) return null
  const isV6 = addr.includes(':')
  if (isV6 ? !isValidIpv6(addr) : !isValidIpv4(addr)) return null
  const maxMask = isV6 ? 128 : 32
  if (mask !== undefined) {
    if (!/^\d+$/.test(mask) || Number(mask) > maxMask) return null
    return {
      ruleType: isV6 ? 'IP-CIDR6' : 'IP-CIDR',
      value: `${addr}/${Number(mask)}`,
    }
  }
  return {
    ruleType: isV6 ? 'IP-CIDR6' : 'IP-CIDR',
    value: `${addr}/${maxMask}`,
  }
}

/** Validate + normalize form input; null means invalid. */
export const normalizeUserRuleInput = (
  kind: 'domain' | 'suffix' | 'ip',
  raw: string,
): { ruleType: UserRuleType; value: string } | null => {
  if (kind === 'ip') {
    const ip = normalizeIpRule(raw)
    return ip && { ruleType: ip.ruleType, value: ip.value }
  }
  const domain = normalizeDomain(raw)
  if (!isValidDomain(domain)) return null
  return {
    ruleType: kind === 'domain' ? 'DOMAIN' : 'DOMAIN-SUFFIX',
    value: domain,
  }
}
