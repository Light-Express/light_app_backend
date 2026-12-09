/**
 * Launch content, copied from the mobile app (`shared/api/mock/seedData.ts`: MOCK_FAQS, MOCK_LEGAL).
 * Used once by the CreateContentTables migration. Edit live content in the database, not here.
 * The legal text is a DRAFT: a Nigerian lawyer must approve it before launch.
 */
export interface FaqSeed {
  id: string;
  question: string;
  answer: string;
}

export interface LegalSeed {
  terms: string;
  privacy: string;
}

export const FAQ_SEED: FaqSeed[] = [
  {
    id: 'f1',
    question: 'How much does a delivery cost?',
    answer:
      'Prices are flat within Uyo. The first (nearest) drop costs the flat rate, and each extra drop adds only a small fixed amount. You see the exact price of every drop before you pay.',
  },
  {
    id: 'f2',
    question: 'What is the difference between Standard and Express?',
    answer:
      'Express orders are offered to riders first and target a faster delivery time. Standard is our everyday option at a lower price.',
  },
  {
    id: 'f3',
    question: 'Why are my drop-offs in a fixed order?',
    answer:
      'To keep deliveries fast, the rider visits drops from nearest to farthest from the pickup. The list re-sorts automatically when you add or remove a drop.',
  },
  {
    id: 'f4',
    question: 'What is the delivery OTP?',
    answer:
      'Each drop has a 6-digit OTP. We send it to the recipient, and they give it to the rider when the package arrives. The rider never sees it in advance.',
  },
  {
    id: 'f5',
    question: 'Can I cancel an order?',
    answer:
      'Yes. Cancelling is free until a rider is assigned. After that a small fee applies. You cannot cancel from the app once the package has been picked up.',
  },
  {
    id: 'f7',
    question: 'What is a Light plan and what is Light Credit?',
    answer:
      'A Light plan is a monthly subscription. The amount you pay is added as Light Credit, which pays for your deliveries at the lower plan rates. Credit is for deliveries only: it cannot be withdrawn, transferred or refunded.',
  },
  {
    id: 'f6',
    question: 'Can I change a drop-off after paying?',
    answer:
      'Not in the app. Please contact support and we will edit it for you.',
  },
];

export const LEGAL_SEED: LegalSeed = {
  terms: `# Terms of Service
Last updated: 22 October 2026. Draft for legal review.

## 1. About Light Express
Light Express is a courier booking app run by Limelight Couriers ("we", "us") in Uyo, Akwa Ibom State, Nigeria. By creating an account or using the app you agree to these terms.

## 2. Your account
- You must give accurate details and keep your password and verification codes private.
- You are responsible for everything done through your account.
- You can delete your account at any time. Deletion starts a 30-day grace period (see the Privacy Policy).

## 3. Deliveries
- We deliver within our Uyo service area, from one pickup to one or more drop-offs.
- A rider is assigned automatically. You cannot choose the vehicle.
- Do not send illegal goods, weapons, hazardous materials, cash in bulk, or live animals. We may refuse or return any package.
- Declare the value of your package honestly. Claims are reviewed by our support team.

## 4. Prices and payment
- The first (nearest) drop costs the flat rate for the delivery type you choose. Each extra drop costs a small fixed amount. You see the price of every drop before you pay.
- A price quote is valid for 10 minutes. If prices change, you will see the new total before you pay.
- Payments are processed by Paystack. We do not store your card details.
- An order is only confirmed after our server verifies your payment.

## 5. Cancellations and refunds
- Cancelling is free until a rider is assigned. After that a cancellation fee applies. Once the package is picked up, only our support team can cancel.
- Money you paid by card is refunded to the same card, minus any cancellation fee.
- A failed delivery is not refunded automatically. Our support team decides within 24 hours.

## 6. Light plans and Light Credit
- A Light plan is a monthly subscription (Basic, Pro or Premium). The amount you pay is added to your account as Light Credit.
- Plan rates (price per trip and per extra stop) apply to Standard delivery. Express delivery keeps its normal price, which you can still pay with Light Credit.
- Light Credit pays for deliveries only. It is prepaid service credit, not money. It cannot be withdrawn, transferred to anyone, exchanged for cash, or refunded, and it earns no interest. Limelight Couriers is not a bank or a payment service provider.
- When you pay an order with Light Credit, the amount is set aside for that order. If the order is cancelled, it goes back to your Light Credit (less any cancellation fee). When the order is completed it is spent. If your credit is not enough, you can pay the difference with Paystack in the same checkout.
- Renewal opens 7 days before your month ends. A top-up of at least ₦5,000 renews your plan for another month and keeps your unused credit. You can choose another plan only when you renew, and its rates start with the new month.
- After your month ends you have a 3-day grace period to renew. After that your plan ends and unused Light Credit expires.
- You can cancel your plan at any time. It will not renew, and you can use your remaining credit until the month ends. You then pay directly like other customers. Credit that is not used by then is not refundable.
- We may change plan prices or rates with notice. Changes apply from your next renewal.

## 7. Delivery OTPs and proof of delivery
Each drop has a 6-digit OTP that is sent to the recipient. The rider asks for it on arrival and may take a photo as proof of delivery. Share the OTP only with the person receiving the package.

## 8. Ratings and conduct
You can rate your rider within 7 days. Do not abuse riders or staff. We may suspend accounts that break these terms or misuse promotions or Light Credit.

## 9. Our responsibility
We take reasonable care of your package. To the extent the law allows, our liability for a lost or damaged package is limited to its declared value, and we are not liable for indirect losses or delays outside our control.

## 10. Maps and third-party services
Maps use data from OpenStreetMap contributors and are provided by MapTiler. Payments are provided by Paystack. These services have their own terms.

## 11. Changes to these terms
We may update these terms. If a change is important we will tell you in the app. Using the app after a change means you accept it.

## 12. Governing law and contact
These terms are governed by the laws of the Federal Republic of Nigeria. Questions: support@lightexpress.ng.`,

  privacy: `# Privacy Policy
Last updated: 22 October 2026. Draft for legal review.

Limelight Couriers ("we") runs Light Express and respects your privacy. We handle personal data as required by the Nigeria Data Protection Act (NDPA) 2023.

## 1. What we collect
- Account: your name, email address, phone number and password (stored as a secure hash).
- Locations: pickup and drop-off addresses, saved addresses, and your phone's GPS position when you allow location access.
- Orders: package details, recipient names and phone numbers, delivery OTPs, proof-of-delivery photos, ratings and issue reports.
- Payments: Paystack references and the last four digits and brand of saved cards. We never see or store full card numbers.
- Light plans: your plan, month dates, Light Credit balance and a history of top-ups, credit set aside for orders, credit returned and credit spent.
- Photos you choose to add (package, profile, issue reports).
- Device and app data: device type, app version, push notification token, crash reports and usage analytics.
- Support: your tickets and messages.

## 2. How we use it
- To book, price, assign, track and deliver your orders, and to send you receipts and updates.
- To process payments, refunds and Light plan credit, and to prevent fraud.
- To remind you before your Light plan month ends.
- To provide support, improve the app, and keep it secure.
- With your permission, to send offers. You can turn these off in Settings. Order updates cannot be turned off.

## 3. Location and maps
Your location is used to set your pickup and show your position on the map. The map is drawn by MapTiler using OpenStreetMap data. To show the map, your phone requests map tiles from MapTiler, which sees your device's IP address and the area you are viewing, but not your name. Address search and distance calculations are done by our servers.

## 4. Who we share it with
- Riders: your pickup address and contact, and each recipient's name, phone and address, only while an order is active.
- Recipients: a tracking link and delivery OTP for their drop, and the rider's live location for that drop.
- Service providers: Paystack (payments), Firebase (push notifications), MapTiler (maps), and analytics and crash reporting tools, under agreements that protect your data.
- Authorities, when the law requires it.
We do not sell your personal data.

## 5. How long we keep it
We keep account data while your account is open. Order, payment and Light Credit records are kept for as long as financial and tax law requires. After your account deletion is complete we erase or anonymise your personal data, except records we must keep.

## 6. Your rights
- Ask for a copy of your data, or to correct it.
- Delete your account in the app (Settings, then Delete account). It is scheduled for deletion after a 30-day grace period. If you log in during that time you can cancel it.
- Withdraw consent for marketing or location access at any time.
- Complain to the Nigeria Data Protection Commission.
Unused Light Credit is not refunded when an account is deleted.

## 7. Security
We use encrypted connections, store tokens in your phone's secure storage, hash passwords and codes, and limit who can see your data.

## 8. Children
Light Express is not for people under 18.

## 9. Changes and contact
We may update this policy and will tell you about important changes in the app. Contact our data protection team: support@lightexpress.ng.`,
};
