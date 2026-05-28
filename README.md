# MakePay for VS Code

VS Code command palette helpers for MakePay developers.

## Features

- Store MakePay key ID, key secret, and webhook secret in VS Code SecretStorage.
- Create hosted MakePay payment links from prompts.
- Inspect a payment link by UID in a JSON editor tab.
- Verify `X-MakePay-Signature` against the active editor payload.
- Generate a local MakePay `.env` snippet.
- Open MakePay docs and integration references.

## Commands

- `MakePay: Configure Credentials`
- `MakePay: Create Payment Link`
- `MakePay: Inspect Payment Link`
- `MakePay: Verify Webhook Signature`
- `MakePay: Generate .env Snippet`
- `MakePay: Clear Stored Credentials`
- `MakePay: Open Docs`

## Settings

```json
{
  "makepay.baseUrl": "https://www.makecrypto.io",
  "makepay.defaultCurrency": "USD",
  "makepay.defaultReturnUrl": "",
  "makepay.openPaymentLinkAfterCreate": true
}
```

## Development

```bash
npm ci
npm test
npm run validate
```

The extension does not use webviews and does not collect telemetry.
