import * as vscode from 'vscode';
import {
  MakePayClient,
  MakePayCredentials,
  createEnvSnippet,
  extractPaymentLinkUrl,
  verifyWebhookSignature,
} from './makepay';

const keyIdSecret = 'makepay.keyId';
const keySecretSecret = 'makepay.keySecret';
const webhookSecretSecret = 'makepay.webhookSecret';

export function activate(context: vscode.ExtensionContext): void {
  context.subscriptions.push(
    vscode.commands.registerCommand('makepay.configureCredentials', () => configureCredentials(context)),
    vscode.commands.registerCommand('makepay.createPaymentLink', () => createPaymentLink(context)),
    vscode.commands.registerCommand('makepay.inspectPaymentLink', () => inspectPaymentLink(context)),
    vscode.commands.registerCommand('makepay.verifyWebhookSignature', () => verifyActiveWebhook(context)),
    vscode.commands.registerCommand('makepay.generateEnvSnippet', () => generateEnvSnippet()),
    vscode.commands.registerCommand('makepay.clearCredentials', () => clearCredentials(context)),
    vscode.commands.registerCommand('makepay.openDocs', () =>
      vscode.env.openExternal(vscode.Uri.parse('https://github.com/makecryptoio/makepay-openapi')),
    ),
  );
}

export function deactivate(): void {
  // No resources to dispose.
}

async function configureCredentials(context: vscode.ExtensionContext): Promise<void> {
  const keyId = await promptSecret('MakePay Key ID', await context.secrets.get(keyIdSecret));
  if (keyId === undefined) {
    return;
  }

  const keySecret = await promptSecret('MakePay Key Secret', undefined, true);
  if (keySecret === undefined) {
    return;
  }

  const webhookSecret = await promptSecret('MakePay Webhook Secret', undefined, true);
  if (webhookSecret === undefined) {
    return;
  }

  await context.secrets.store(keyIdSecret, keyId);
  await context.secrets.store(keySecretSecret, keySecret);
  await context.secrets.store(webhookSecretSecret, webhookSecret);
  vscode.window.showInformationMessage('MakePay credentials saved in VS Code SecretStorage.');
}

async function clearCredentials(context: vscode.ExtensionContext): Promise<void> {
  await context.secrets.delete(keyIdSecret);
  await context.secrets.delete(keySecretSecret);
  await context.secrets.delete(webhookSecretSecret);
  vscode.window.showInformationMessage('MakePay credentials cleared.');
}

async function createPaymentLink(context: vscode.ExtensionContext): Promise<void> {
  const client = await clientFromContext(context);
  if (!client) {
    return;
  }

  const config = vscode.workspace.getConfiguration('makepay');
  const title = await requiredInput('Payment link title');
  if (!title) {
    return;
  }

  const amount = await requiredInput('Amount, for example 49.00');
  if (!amount) {
    return;
  }

  const currency = await requiredInput('Currency', config.get<string>('defaultCurrency', 'USD'));
  if (!currency) {
    return;
  }

  const customerEmail = await vscode.window.showInputBox({ prompt: 'Customer email', ignoreFocusOut: true });
  const returnUrl = await vscode.window.showInputBox({
    prompt: 'Return URL',
    value: config.get<string>('defaultReturnUrl', ''),
    ignoreFocusOut: true,
  });

  const response = await withProgress('Creating MakePay payment link', () =>
    client.createPaymentLink({
      title,
      amount,
      currency,
      customerEmail: customerEmail || undefined,
      returnUrl: returnUrl || undefined,
      successUrl: returnUrl || undefined,
      failureUrl: returnUrl || undefined,
      metadata: {
        source: 'vscode',
      },
    }),
  );

  const url = extractPaymentLinkUrl(response);
  const paymentLink = response.paymentLink && typeof response.paymentLink === 'object'
    ? (response.paymentLink as Record<string, unknown>)
    : response;
  const uidValue = paymentLink.uid ?? paymentLink.id;
  const uid = typeof uidValue === 'string' ? uidValue : 'created';

  if (url) {
    await vscode.env.clipboard.writeText(url);
    vscode.window.showInformationMessage(`MakePay payment link ${uid} copied to clipboard.`);

    if (config.get<boolean>('openPaymentLinkAfterCreate', true)) {
      await vscode.env.openExternal(vscode.Uri.parse(url));
    }
  } else {
    await openJsonDocument(response, 'makepay-payment-link.json');
  }
}

async function inspectPaymentLink(context: vscode.ExtensionContext): Promise<void> {
  const client = await clientFromContext(context);
  if (!client) {
    return;
  }

  const uid = await requiredInput('Payment Link UID');
  if (!uid) {
    return;
  }

  const response = await withProgress('Fetching MakePay payment link', () => client.getPaymentLink(uid));
  await openJsonDocument(response, `makepay-${uid}.json`);
}

async function verifyActiveWebhook(context: vscode.ExtensionContext): Promise<void> {
  const webhookSecret = await context.secrets.get(webhookSecretSecret);
  if (!webhookSecret) {
    vscode.window.showWarningMessage('Run MakePay: Configure Credentials before verifying webhooks.');
    return;
  }

  const editorText = vscode.window.activeTextEditor?.document.getText() ?? '';
  const rawBody =
    editorText ||
    (await vscode.window.showInputBox({
      prompt: 'Raw webhook JSON body',
      ignoreFocusOut: true,
    }));

  if (!rawBody) {
    return;
  }

  const signatureHeader = await requiredInput('X-MakePay-Signature header');
  if (!signatureHeader) {
    return;
  }

  const valid = verifyWebhookSignature(rawBody, signatureHeader, webhookSecret);
  if (valid) {
    vscode.window.showInformationMessage('MakePay webhook signature is valid.');
  } else {
    vscode.window.showErrorMessage('MakePay webhook signature is invalid.');
  }
}

async function generateEnvSnippet(): Promise<void> {
  const document = await vscode.workspace.openTextDocument({
    content: createEnvSnippet(),
    language: 'dotenv',
  });
  await vscode.window.showTextDocument(document);
}

async function clientFromContext(context: vscode.ExtensionContext): Promise<MakePayClient | undefined> {
  const credentials = await credentialsFromContext(context);
  if (!credentials) {
    vscode.window.showWarningMessage('Run MakePay: Configure Credentials before calling the Partner API.');
    return undefined;
  }

  return new MakePayClient({
    ...credentials,
    baseUrl: vscode.workspace.getConfiguration('makepay').get<string>('baseUrl', 'https://www.makecrypto.io'),
  });
}

async function credentialsFromContext(context: vscode.ExtensionContext): Promise<MakePayCredentials | undefined> {
  const [keyId, keySecret] = await Promise.all([
    context.secrets.get(keyIdSecret),
    context.secrets.get(keySecretSecret),
  ]);

  if (!keyId || !keySecret) {
    return undefined;
  }

  return { keyId, keySecret };
}

async function requiredInput(prompt: string, value?: string): Promise<string | undefined> {
  const result = await vscode.window.showInputBox({ prompt, value, ignoreFocusOut: true });
  return result?.trim() || undefined;
}

async function promptSecret(prompt: string, value?: string, password = false): Promise<string | undefined> {
  const result = await vscode.window.showInputBox({
    prompt,
    value,
    password,
    ignoreFocusOut: true,
  });
  return result?.trim() || undefined;
}

async function openJsonDocument(value: unknown, fileName: string): Promise<void> {
  const document = await vscode.workspace.openTextDocument({
    content: JSON.stringify(value, null, 2),
    language: 'json',
  });
  await vscode.window.showTextDocument(document, { preview: false });
  vscode.window.showInformationMessage(`Opened ${fileName}.`);
}

async function withProgress<T>(title: string, task: () => Promise<T>): Promise<T> {
  return vscode.window.withProgress(
    {
      location: vscode.ProgressLocation.Notification,
      title,
      cancellable: false,
    },
    task,
  );
}
