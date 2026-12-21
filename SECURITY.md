# Security Policy

## Supported Versions

| Version | Supported |
| ------- | --------- |
| `2.6.x` (`main`) | Yes |
| `< 2.6.0` | No |

## Reporting a Vulnerability

Please **do not** open public GitHub issues for suspected security vulnerabilities (such as DOM XSS, regular-expression denial of service, or API key handling bugs).

Use **GitHub Private Vulnerability Reporting** to submit a confidential report directly to the maintainer:

- **Private Advisory Submission**: https://github.com/ModernOps888/humaniser/security/advisories/new

Include a minimal reproduction input, browser/runtime version, and affected module (`js/detector.js`, `js/humaniser.js`, `js/app.js`, or local server scripts). Reports are acknowledged within 72 hours.

## Security Architecture

- **Zero-Dependency Local Quick Fix**: The deterministic detection and rewrite pipeline runs client-side in the browser with zero third-party npm runtime dependencies and makes no network requests.
- **Optional BYOK Deep Rewrite**: Text is sent to an external LLM endpoint only when the user explicitly triggers Deep Rewrite and supplies their own API key. Never use untrusted shared machines when entering personal API keys.
- **DOM & ReDoS Hardening**: Untrusted user prose is rendered through escaped/DOM-safe sinks and bounded regular expressions to prevent script injection and catastrophic backtracking.
