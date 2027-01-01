import { LOGO_CID } from '../brand/logo';
import { invoiceEmail, type InvoiceEmailView } from './invoice.template';
import { BRAND } from './layout';
import { paymentStatusEmail } from './payment-status.template';

const invoice: InvoiceEmailView = {
  invoiceNumber: 'LX-INV-000123',
  issuedAt: new Date('2026-12-31T20:17:00Z'),
  paidAt: new Date('2026-12-31T20:16:40Z'),
  billedToName: 'Ada <Obi>',
  billedToEmail: 'ada@example.com',
  purposeLabel: 'Delivery',
  reference: 'LX-ORD-9EC95419D4EB641D',
  orderCode: 'LX-10254',
  lines: [
    { description: 'Drop 1: Ewet Housing, Uyo', amount: 2000 },
    { description: 'Promo LIGHT10', amount: -200 },
  ],
  total: 1800,
  paidWith: 'Card via Paystack',
  supportEmail: 'help@example.com',
};

describe('invoiceEmail', () => {
  const email = invoiceEmail(invoice);

  it('names the invoice in the subject', () => {
    expect(email.subject).toBe('Your Light Express invoice LX-INV-000123');
  });

  it('shows the amounts, lines and details in Lagos time', () => {
    expect(email.html).toContain('₦1,800');
    expect(email.html).toContain('Drop 1: Ewet Housing, Uyo');
    expect(email.html).toContain('&minus;₦200');
    expect(email.html).toContain('LX-10254');
    expect(email.html).toContain('LX-ORD-9EC95419D4EB641D');
    expect(email.html).toContain('31 Dec 2026, 9:16 PM');
  });

  it("uses the app's colours and the inline logo", () => {
    expect(email.html).toContain(BRAND.lime);
    expect(email.html).toContain(BRAND.navy);
    expect(email.html).toContain(`cid:${LOGO_CID}`);
  });

  it('escapes what customers typed', () => {
    expect(email.html).toContain('Ada &#60;Obi&#62;');
    expect(email.html).not.toContain('Ada <Obi>');
  });

  it('has a plain-text version', () => {
    expect(email.text).toContain('Paid ₦1,800 on 31 Dec 2026, 9:16 PM');
    expect(email.text).toContain('Promo LIGHT10: -₦200');
  });

  it('lists the details in order: billed to, invoice, issued, type, order, reference', () => {
    expect(email.text).toContain(
      [
        'Billed To: Ada <Obi>',
        'ada@example.com',
        'Invoice: LX-INV-000123',
        'Issued: 31 Dec 2026, 9:17 PM',
        'Type: Delivery',
        'Order: LX-10254',
        'Reference: LX-ORD-9EC95419D4EB641D',
      ].join('\n'),
    );
    const order = [
      'Billed To:',
      'Invoice:',
      'Issued:',
      'Type:',
      'Order:',
      'Reference:',
    ];
    const positions = order.map((label) => email.html.indexOf(`${label}</td>`));
    expect(positions.every((at) => at > 0)).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
  });

  it('leaves out the order when there is none', () => {
    const topUp = invoiceEmail({
      ...invoice,
      orderCode: undefined,
      purposeLabel: 'Credit top-up',
    });
    expect(topUp.text).toContain('Type: Credit top-up\nReference:');
    expect(topUp.html).not.toContain('Order:');
  });
});

describe('paymentStatusEmail', () => {
  const view = {
    firstName: 'Ada',
    amount: 2000,
    reference: 'LX-ORD-9EC95419D4EB641D',
    purposeLabel: 'Delivery',
    orderCode: 'LX-10254',
    at: new Date('2026-12-31T20:16:40Z'),
    supportEmail: 'help@example.com',
  };

  it('explains a failed payment with the reference', () => {
    const email = paymentStatusEmail({ ...view, status: 'FAILED' });
    expect(email.subject).toBe("Your payment didn't go through");
    expect(email.html).toContain('PAYMENT FAILED');
    expect(email.html).toContain(BRAND.danger);
    expect(email.text).toContain(
      "We couldn't take your payment of ₦2,000 for delivery (order LX-10254).",
    );
    expect(email.text).toContain(
      'Transaction reference: LX-ORD-9EC95419D4EB641D',
    );
  });

  it('explains a reversed payment', () => {
    const email = paymentStatusEmail({ ...view, status: 'REVERSED' });
    expect(email.subject).toBe('Your payment was reversed');
    expect(email.html).toContain(BRAND.warning);
    expect(email.text).toContain('going back to your card');
  });

  it('points to the support address instead of asking for a reply', () => {
    for (const status of ['FAILED', 'REVERSED'] as const) {
      const email = paymentStatusEmail({ ...view, status });
      expect(email.text).toContain('email help@example.com with the reference');
      expect(email.html).toContain('mailto:help@example.com');
      expect(`${email.html} ${email.text}`).not.toMatch(/reply/i);
    }
    const bill = invoiceEmail(invoice);
    expect(bill.text).toContain('Email our support team at help@example.com.');
    expect(`${bill.html} ${bill.text}`).not.toMatch(/reply/i);
  });
});
