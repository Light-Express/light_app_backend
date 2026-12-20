import type {
  CardAuthorization,
  PaystackStatus,
  PaystackTransaction,
} from './paystack.port';

/** The parts of Paystack's transaction JSON we read (verify, charge and webhook payloads). */
export interface RawTransaction {
  id?: number | string;
  reference?: string;
  status?: string;
  amount?: number;
  currency?: string;
  channel?: string;
  paid_at?: string | null;
  paidAt?: string | null;
  authorization?: {
    authorization_code?: string;
    last4?: string;
    exp_month?: string;
    exp_year?: string;
    brand?: string;
    card_type?: string;
    signature?: string;
    reusable?: boolean;
  } | null;
}

const KNOWN: PaystackStatus[] = [
  'success',
  'failed',
  'abandoned',
  'reversed',
  'ongoing',
  'pending',
  'processing',
  'queued',
];

function toAuthorization(
  raw: RawTransaction['authorization'],
): CardAuthorization | null {
  if (!raw?.authorization_code || !raw.signature || !raw.last4) return null;
  return {
    authorizationCode: raw.authorization_code,
    last4: raw.last4,
    expMonth: raw.exp_month ?? '',
    expYear: raw.exp_year ?? '',
    brand: (raw.brand ?? raw.card_type ?? 'card').trim(),
    signature: raw.signature,
    reusable: raw.reusable === true,
  };
}

/** Paystack JSON → `PaystackTransaction`. Unknown statuses count as still pending. */
export function toTransaction(raw: RawTransaction): PaystackTransaction {
  const status = KNOWN.find((known) => known === raw.status) ?? 'pending';
  const paidAt = raw.paid_at ?? raw.paidAt ?? null;
  return {
    id: String(raw.id ?? ''),
    reference: raw.reference ?? '',
    status,
    amountKobo: Number(raw.amount ?? 0),
    currency: raw.currency ?? '',
    channel: raw.channel ?? null,
    paidAt: paidAt ? new Date(paidAt) : null,
    authorization: toAuthorization(raw.authorization),
    raw,
  };
}
