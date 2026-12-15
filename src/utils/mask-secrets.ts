// Redacts credential-like values before including text in a diagnostic export.
// Patterns stay tight on purpose: false positives would hide useful debug info.
const SECRET_PATTERNS: Array<[RegExp, string]> = [
  // Subscription tokens in query strings: ?token=xxx&key=yyy
  [/([?&](?:token|key|access_token)=)[^&\s"'<>]+/gi, '$1***'],
  // XBoard-style path tokens: /s/<hex>
  [/(\/s\/)[0-9a-f]{16,}/gi, '$1***'],
  // Proxy URIs carrying credentials before '@': ss://<b64>@host, vless://<uuid>@host
  [
    /((?:vless|vmess|trojan|tuic|hysteria2?|ss|ssr):\/\/)[^@\s"'<>]+@/gi,
    '$1***@',
  ],
  // UUID fields: "uuid": "<uuid>" (JSON) or uuid: <uuid> (YAML)
  [/("uuid"\s*:\s*")[0-9a-f-]{8,}(")/gi, '$1***$2'],
  [
    /(^|\s)uuid\s*:\s*[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gim,
    '$1uuid: ***',
  ],
  // Password-like fields: "password": "x" (JSON) or password: x (YAML)
  [/("(?:password|passwd|psk|secret)"\s*:\s*")[^"]+(")/gi, '$1***$2'],
  [/(^|\s)(password|passwd|psk|secret)\s*:\s*\S+/gim, '$1$2: ***'],
]

/** Replace credential-like values in `input` with `***`. Idempotent. */
export function maskSecrets(input: string): string {
  let out = input
  for (const [pattern, replacement] of SECRET_PATTERNS) {
    out = out.replace(pattern, replacement)
  }
  return out
}
