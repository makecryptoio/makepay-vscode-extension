import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { test } from 'node:test';
import {
  MakePayClient,
  createEnvSnippet,
  extractPaymentLinkUrl,
  verifyWebhookSignature,
} from '../src/makepay';

test('creates MakePay payment link requests with partner headers', async () => {
  const requests: Array<{ url: string; init: RequestInit }> = [];
  const fetchImpl: typeof fetch = async (url, init) => {
    requests.push({ url: String(url), init: init ?? {} });

    return new Response(JSON.stringify({ paymentLink: { uid: 'plink_test', url: 'https://pay.example/plink_test' } }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  };

  const client = new MakePayClient({
    baseUrl: 'https://api.example.test/',
    keyId: 'mk_test',
    keySecret: 'mksec_test',
    fetchImpl,
  });

  const response = await client.createPaymentLink({
    title: 'Pro plan',
    amount: '49.00',
    currency: 'USD',
  });

  assert.equal(extractPaymentLinkUrl(response), 'https://pay.example/plink_test');
  assert.equal(requests[0].url, 'https://api.example.test/api/partner/v1/makepay/payment-links');
  assert.equal(requests[0].init.method, 'POST');
  assert.equal((requests[0].init.headers as Record<string, string>)['X-MakeCrypto-Key-Id'], 'mk_test');
  assert.equal((requests[0].init.headers as Record<string, string>)['X-MakeCrypto-Key-Secret'], 'mksec_test');
  assert.deepEqual(JSON.parse(String(requests[0].init.body)), {
    status: 'active',
    sendPaymentRequestEmail: true,
    payload: {
      title: 'Pro plan',
      amount: '49.00',
      currency: 'USD',
    },
  });
});

test('verifies MakePay webhook signatures', () => {
  const rawBody = '{"id":"evt_test","type":"payment_link.paid"}';
  const timestamp = 1_700_000_000;
  const signature = createHmac('sha256', 'whsec_test').update(`${timestamp}.${rawBody}`).digest('hex');

  assert.equal(verifyWebhookSignature(rawBody, `t=${timestamp},v1=${signature}`, 'whsec_test', timestamp), true);
  assert.equal(
    verifyWebhookSignature('{"id":"evt_tampered"}', `t=${timestamp},v1=${signature}`, 'whsec_test', timestamp),
    false,
  );
});

test('creates env snippet without secret values', () => {
  assert.equal(
    createEnvSnippet(),
    [
      'MAKEPAY_KEY_ID=',
      'MAKEPAY_KEY_SECRET=',
      'MAKEPAY_WEBHOOK_SECRET=',
      'MAKEPAY_BASE_URL=https://www.makecrypto.io',
      '',
    ].join('\n'),
  );
});
