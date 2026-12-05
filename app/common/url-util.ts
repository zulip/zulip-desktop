// RFC 1123 / Zulip subdomain label rules: 1-63 alphanumeric chars, internal hyphens allowed.
const dnsLabelPattern = /^[0-9a-z](?:[\-0-9a-z]{0,61}[0-9a-z])?$/iv;

// Loopback hosts used for local Zulip development servers (http:// by default).
const loopbackHostPattern =
  /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?(?:\/.*)?$/iv;

function isValidUrl(url: string): boolean {
  try {
    return Boolean(new URL(url));
  } catch {
    return false;
  }
}

function isValidSelfHostedInput(domain: string): boolean {
  // Reject whitespace or non-HTTP schemes (e.g. ftp://) before prepending https://.
  if (/\s/v.test(domain) || /^[a-z][+\-.0-9a-z]*:\/\//iv.test(domain)) {
    return false;
  }

  let parsed: URL;
  try {
    parsed = new URL(`https://${domain}`);
  } catch {
    return false;
  }

  // Reject embedded credentials (e.g. user@host) and empty hostnames.
  if (
    parsed.username !== "" ||
    parsed.password !== "" ||
    parsed.hostname === ""
  ) {
    return false;
  }

  if (parsed.hostname.startsWith("[")) {
    return true;
  }

  const labels = parsed.hostname.split(".");
  // Require either a multi-label domain/IP (dot) or an explicit :port.
  return (
    labels.every((label) => dnsLabelPattern.test(label)) &&
    (labels.length >= 2 || parsed.port !== "")
  );
}

// Normalize user-entered organization URLs or Zulip Cloud subdomains.
// Malformed inputs are returned unchanged so downstream validation rejects them.
export function formatServerUrl(rawDomain: string): string {
  const domain = rawDomain.trim();
  if (domain === "") {
    return "";
  }

  if (/^https?:\/\//iv.test(domain)) {
    return domain;
  }

  if (loopbackHostPattern.test(domain)) {
    const candidate = `http://${domain}`;
    return isValidUrl(candidate) ? candidate : domain;
  }

  if (dnsLabelPattern.test(domain)) {
    return `https://${domain.toLowerCase()}.zulipchat.com`;
  }

  return isValidSelfHostedInput(domain) ? `https://${domain}` : domain;
}
