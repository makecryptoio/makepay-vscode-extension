import { createHmac, timingSafeEqual } from 'node:crypto';

export interface MakePayCredentials {
  keyId: string;
  keySecret: string;
}

export interface MakePayClientOptions extends MakePayCredentials {
  baseUrl?: string;
  fetchImpl?: typeof fetch;
}

export type JsonObject = Record<string, unknown>;

export class MakePayClient {
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;

  public constructor(private readonly options: MakePayClientOptions) {
    this.baseUrl = (options.baseUrl || 'https://www.makecrypto.io').replace(/\/+$/, '');
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  public createPaymentLink(payload: JsonObject, sendPaymentRequestEmail = true): Promise<JsonObject> {
    return this.request('POST', '/api/partner/v1/makepay/payment-links', {
      status: 'active',
      sendPaymentRequestEmail,
      payload,
    });
  }

  public getPaymentLink(uid: string): Promise<JsonObject> {
    return this.request('GET', `/api/partner/v1/makepay/payment-links/${encodeURIComponent(uid)}`);
  }

  public createCustomer(customer: JsonObject): Promise<JsonObject> {
    return this.request('POST', '/api/partner/v1/makepay/customers', customer);
  }

  public createBookkeepingInvoice(invoice: JsonObject): Promise<JsonObject> {
    return this.request('POST', '/api/partner/v1/makepay/bookkeeping/invoices', invoice);
  }

  public createInvoicePaymentLink(invoiceId: string, sendPaymentRequestEmail = true): Promise<JsonObject> {
    return this.request(
      'POST',
      `/api/partner/v1/makepay/bookkeeping/invoices/${encodeURIComponent(invoiceId)}/payment-link`,
      {
        status: 'active',
        sendPaymentRequestEmail,
      },
    );
  }

  public async request(method: string, path: string, body?: JsonObject): Promise<JsonObject> {
    if (!this.options.keyId || !this.options.keySecret) {
      throw new Error('MakePay key ID and key secret are required.');
    }

    const response = await this.fetchImpl(`${this.baseUrl}${path}`, {
      method,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'X-MakeCrypto-Key-Id': this.options.keyId,
        'X-MakeCrypto-Key-Secret': this.options.keySecret,
      },
      body: body ? JSON.stringify(body) : undefined,
    });

    const text = await response.text();
    const payload = text ? parseJson(text) : {};
    if (!response.ok) {
      throw new Error(`MakePay API returned HTTP ${response.status}: ${JSON.stringify(payload)}`);
    }

    return payload;
  }
}

export function verifyWebhookSignature(
  rawBody: string,
  signatureHeader: string,
  secret: string,
  nowSeconds = Math.floor(Date.now() / 1000),
  toleranceSeconds = 300,
): boolean {
  if (!rawBody || !signatureHeader || !secret) {
    return false;
  }

  const parts = parseSignatureHeader(signatureHeader);
  const timestamp = Number(parts.t);
  const signature = parts.v1?.toLowerCase() ?? '';

  if (!Number.isFinite(timestamp) || timestamp <= 0 || !/^[0-9a-f]+$/i.test(signature)) {
    return false;
  }

  if (Math.abs(nowSeconds - timestamp) > toleranceSeconds) {
    return false;
  }

  const expected = createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex');
  const expectedBuffer = Buffer.from(expected, 'hex');
  const signatureBuffer = Buffer.from(signature, 'hex');

  return expectedBuffer.length === signatureBuffer.length && timingSafeEqual(expectedBuffer, signatureBuffer);
}

export function parseSignatureHeader(signatureHeader: string): Record<string, string> {
  return Object.fromEntries(
    signatureHeader
      .split(',')
      .map((part) => part.trim().split('=', 2))
      .filter((part): part is [string, string] => part.length === 2 && part[0].length > 0),
  );
}

export function extractPaymentLinkUrl(response: JsonObject): string | undefined {
  const link = (response.paymentLink && typeof response.paymentLink === 'object'
    ? (response.paymentLink as JsonObject)
    : response) as JsonObject;

  for (const key of ['url', 'checkoutUrl', 'paymentUrl', 'href', 'link']) {
    const value = link[key];
    if (typeof value === 'string' && /^https?:\/\//.test(value)) {
      return value;
    }
  }

  return undefined;
}

export function createEnvSnippet(): string {
  return [
    'MAKEPAY_KEY_ID=',
    'MAKEPAY_KEY_SECRET=',
    'MAKEPAY_WEBHOOK_SECRET=',
    'MAKEPAY_BASE_URL=https://www.makecrypto.io',
    '',
  ].join('\n');
}

function parseJson(text: string): JsonObject {
  try {
    return JSON.parse(text) as JsonObject;
  } catch (error) {
    return { raw: text, parseError: error instanceof Error ? error.message : 'Invalid JSON' };
  }
}
