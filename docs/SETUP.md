# Setup

1. Install the extension from a packaged VSIX or from the marketplace once
   published.
2. Run `MakePay: Configure Credentials`.
3. Store the MakePay key ID, key secret, and webhook secret when prompted.
4. Set `makepay.defaultCurrency` and `makepay.defaultReturnUrl` if useful.
5. Run `MakePay: Create Payment Link` or `MakePay: Verify Webhook Signature`
   from the command palette.

Credentials are stored through VS Code SecretStorage and are not written to
workspace files.
