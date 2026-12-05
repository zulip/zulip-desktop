import test from "tape";

import {formatServerUrl} from "../app/common/url-util.ts";

test("formatServerUrl trims whitespace and handles empty input", (t) => {
  t.equal(formatServerUrl(""), "");
  t.equal(formatServerUrl("   \t\n "), "");
  t.equal(formatServerUrl("  foo  "), "https://foo.zulipchat.com");
  t.end();
});

test("formatServerUrl preserves explicit http:// and https:// URLs", (t) => {
  t.equal(
    formatServerUrl("https://foo.zulipchat.com"),
    "https://foo.zulipchat.com",
  );
  /* eslint-disable unicorn/prefer-https -- intentionally testing explicit http:// preservation */
  t.equal(
    formatServerUrl("http://chat.company.com"),
    "http://chat.company.com",
  );
  /* eslint-enable unicorn/prefer-https */
  t.equal(formatServerUrl("HTTP://localhost:9991"), "HTTP://localhost:9991");
  t.equal(
    formatServerUrl("HTTPS://foo.zulipchat.com"),
    "HTTPS://foo.zulipchat.com",
  );
  t.end();
});

test("formatServerUrl resolves local loopback hosts to http://", (t) => {
  t.equal(formatServerUrl("localhost"), "http://localhost");
  t.equal(formatServerUrl("localhost:9991"), "http://localhost:9991");
  t.equal(formatServerUrl("127.0.0.1"), "http://127.0.0.1");
  t.equal(formatServerUrl("127.0.0.1:9991"), "http://127.0.0.1:9991");
  t.equal(formatServerUrl("[::1]:9991"), "http://[::1]:9991");
  // Domain containing "localhost" is not treated as loopback.
  t.equal(formatServerUrl("localhost.com"), "https://localhost.com");
  t.end();
});

test("formatServerUrl expands valid Zulip Cloud subdomains in lowercase", (t) => {
  t.equal(formatServerUrl("foo"), "https://foo.zulipchat.com");
  t.equal(formatServerUrl("Foo"), "https://foo.zulipchat.com");
  t.equal(formatServerUrl("foo-bar"), "https://foo-bar.zulipchat.com");
  t.equal(formatServerUrl("a"), "https://a.zulipchat.com");
  t.equal(
    formatServerUrl("a".repeat(63)),
    `https://${"a".repeat(63)}.zulipchat.com`,
  );
  t.end();
});

test("formatServerUrl prepends https:// for valid self-hosted domains and IPs", (t) => {
  t.equal(formatServerUrl("chat.company.com"), "https://chat.company.com");
  t.equal(
    formatServerUrl("chat.company.com:8443/zulip"),
    "https://chat.company.com:8443/zulip",
  );
  t.equal(formatServerUrl("192.168.1.10"), "https://192.168.1.10");
  t.equal(formatServerUrl("192.168.1.10:8080"), "https://192.168.1.10:8080");
  t.equal(formatServerUrl("intranet:8080"), "https://intranet:8080");
  t.equal(formatServerUrl("[2001:db8::1]:8443"), "https://[2001:db8::1]:8443");
  t.end();
});

test("formatServerUrl returns malformed or unsupported inputs unchanged", (t) => {
  for (const invalid of [
    "-foo",
    "foo-",
    ".",
    "..",
    "foo.",
    ".foo",
    "foo..bar",
    "-foo.com",
    "foo_bar",
    "foo bar",
    "foo/bar",
    "a".repeat(64),
    "999.999.999.999",
    "192.168.1.10:99999",
    "localhost:99999",
    "user@chat.company.com",
    "ftp://foo",
    "data:text/html,test",
    "mailto:user@example.com",
  ]) {
    t.equal(formatServerUrl(invalid), invalid, `leaves ${invalid} unchanged`);
  }

  t.end();
});
