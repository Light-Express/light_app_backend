import { createHmac } from 'node:crypto';
import { toTransaction, type RawTransaction } from './paystack.mapping';
import {
  type CheckoutSession,
  type InitializeRequest,
  PaystackClient,
  type PaystackTransaction,
} from './paystack.port';

const API_URL = 'https://api.paystack.co';
const TIMEOUT_MS = 10_000;

interface Envelope<T> {
  status: boolean;
  message?: string;
  data?: T;
}

/** The real Paystack API. The secret key never appears in errors or logs. */
export class PaystackHttpClient extends PaystackClient {
  constructor(
    private readonly secretKey: string,
    readonly publicKey: string,
  ) {
    super();
  }

  async initialize(request: InitializeRequest): Promise<CheckoutSession> {
    const data = await this.call<{
      access_code: string;
      authorization_url: string;
    }>('POST', '/transaction/initialize', {
      email: request.email,
      amount: request.amountKobo,
      reference: request.reference,
      currency: 'NGN',
      metadata: request.metadata,
    });
    return {
      accessCode: data.access_code,
      authorizationUrl: data.authorization_url,
    };
  }

  async verify(reference: string): Promise<PaystackTransaction> {
    const data = await this.call<RawTransaction>(
      'GET',
      `/transaction/verify/${encodeURIComponent(reference)}`,
    );
    return toTransaction(data);
  }

  async chargeAuthorization(
    request: InitializeRequest & { authorizationCode: string },
  ): Promise<PaystackTransaction> {
    const data = await this.call<RawTransaction>(
      'POST',
      '/transaction/charge_authorization',
      {
        email: request.email,
        amount: request.amountKobo,
        reference: request.reference,
        currency: 'NGN',
        authorization_code: request.authorizationCode,
        metadata: request.metadata,
      },
    );
    return toTransaction(data);
  }

  async refund(reference: string, amountKobo: number): Promise<void> {
    await this.call('POST', '/refund', {
      transaction: reference,
      amount: amountKobo,
    });
  }

  async deactivateAuthorization(authorizationCode: string): Promise<void> {
    await this.call('POST', '/customer/deactivate_authorization', {
      authorization_code: authorizationCode,
    });
  }

  signatureFor(rawBody: Buffer): string {
    return createHmac('sha512', this.secretKey).update(rawBody).digest('hex');
  }

  private async call<T>(
    method: 'GET' | 'POST',
    path: string,
    body?: object,
  ): Promise<T> {
    const init: RequestInit = {
      method,
      headers: {
        Authorization: `Bearer ${this.secretKey}`,
        'Content-Type': 'application/json',
      },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    };
    if (method === 'POST' && body) init.body = JSON.stringify(body);
    const response = await fetch(`${API_URL}${path}`, init);
    const envelope = (await response.json()) as Envelope<T>;
    if (!response.ok || !envelope.status || envelope.data === undefined) {
      throw new Error(
        `Paystack ${method} ${path.split('/').slice(0, 3).join('/')} failed: HTTP ${response.status} ${envelope.message ?? ''}`.trim(),
      );
    }
    return envelope.data;
  }
}
