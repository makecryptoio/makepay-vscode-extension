# Security Policy

## Reporting a Vulnerability

Please report suspected vulnerabilities privately through GitHub security
advisories for this repository.

Do not open public issues for credential exposure, webhook verification bypass,
or request replay concerns.

## Security Notes

- Store MakePay credentials only in VS Code SecretStorage.
- Do not log key secrets, webhook secrets, or full Authorization-like values.
- Verify webhooks with the raw request body, not a reserialized JSON document.
- This extension intentionally avoids webviews and telemetry.
