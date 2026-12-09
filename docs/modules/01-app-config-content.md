# Module 01 – `app-config` and `content`

Static-ish data the app loads at start. Small, no dependencies. Good first module to learn the conventions.

## Endpoints

| Method | Path | Access | Response |
| ------ | ---- | ------ | -------- |
| GET | `/app/config` | `@Public()` | `AppConfig` |
| GET | `/content/faqs` | `@Public()` | `Faq[]` (bare array) |
| GET | `/content/legal` | `@Public()` | `{ terms: string, privacy: string }` |

```ts
interface AppConfig {
  minAppVersion: string;            // "1.0.0" (semver; app forces update when lower)
  storeUrl: string;
  featureFlags: { payOnDelivery: boolean; promoBanner: boolean; subscriptions: boolean };
  promoBanner?: { title: string; subtitle: string; code?: string };
  serviceArea: { name: string; center: { lat: number; lng: number }; radiusKm: number };
  operatingHours: { start: string; end: string };   // "07:00" - "21:00", Africa/Lagos
  support: { phone: string; whatsapp: string; email: string };
}
interface Faq { id: string; question: string; answer: string }
```

Legal text format (the app renders it): `# title`, `## heading`, `- bullet`, blank line between paragraphs.

## Tables

- `app_settings` – single row (`id = 1`) or key/value JSONB rows. Recommended: key/value (`key text pk, value jsonb`), keys
  `minAppVersion`, `storeUrl`, `featureFlags`, `promoBanner`, `serviceArea`, `operatingHours`, `support`.
- `faqs` – `id uuid, question, answer, sort_order int, is_published bool`.
- `legal_documents` – `kind enum(TERMS, PRIVACY) pk, body text, updated_at`.

## Rules

- **Seed values** (migration or `src/database/seeds`, idempotent): serviceArea `{ name: "Uyo", center: {5.0377, 7.9128},
  radiusKm: 15 }`; operatingHours `07:00`–`21:00`; featureFlags `{ payOnDelivery: false, promoBanner: true, subscriptions: true }`;
  promoBanner `{ title: "Get 10% off your next delivery", subtitle: "Use code LIGHT10 at checkout", code: "LIGHT10" }`;
  minAppVersion `1.0.0`; storeUrl `https://lightexpress.ng/download`; support phone/whatsapp `+2348000000000`,
  email `support@lightexpress.ng`.
- Seed the 7 FAQs and the two legal documents from the app's `shared/api/mock/seedData.ts` (`MOCK_FAQS`, `MOCK_LEGAL`).
  Mark the legal text "Draft for legal review"; a Nigerian lawyer must approve before launch.
- Responses are cacheable: set `Cache-Control: public, max-age=60` on all three.
- Export `AppSettingsService.get<T>(key)` (in-memory cache, 60 s TTL) for other modules (`orders` reads `serviceArea` and
  `operatingHours`, `pricing` reads nothing from here).
- Admin editing endpoints are out of scope until the admin app is specced; seed + SQL is fine for launch.

## Tests

Unit: settings service returns seeded defaults. E2E: the three endpoints are reachable without a token and match the shapes.

## Flip the app

Add `path.startsWith('/app/')` and `path.startsWith('/content/')` to `isLiveRoute`; remove `config.mock.ts` and the content
part of `support.mock.ts` registrations.
