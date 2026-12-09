# Module 02 – `addresses`

Saved addresses (Home / Work / Other) for the signed-in user.

## Endpoints (all require auth)

| Method | Path | Body | Response |
| ------ | ---- | ---- | -------- |
| GET | `/me/addresses` | – | `SavedAddress[]` (bare array, oldest first) |
| POST | `/me/addresses` | `SavedAddressInput` | **201** `SavedAddress` |
| PATCH | `/me/addresses/:id` | partial `SavedAddressInput` | `SavedAddress` |
| DELETE | `/me/addresses/:id` | – | **204** |

```ts
interface SavedAddress {
  id: string; label: 'Home' | 'Work' | 'Other'; customLabel?: string; notes?: string;
  address: string; lat: number; lng: number; placeId?: string;
}
```

## Table `addresses`

`id uuid, user_id fk users (on delete cascade), label enum, custom_label text null, notes text null, address text, lat
double precision, lng double precision, place_id text null, created_at, updated_at`. Index `(user_id, created_at)`.

## Rules

- Validate `lat` in [-90, 90], `lng` in [-180, 180], `address` 3–300 chars, `customLabel` ≤ 40 chars, `notes` ≤ 200 chars.
- `customLabel` only meaningful when `label = 'Other'`; drop it otherwise.
- At most **one** `Home` and **one** `Work` per user: creating a second returns the existing-label conflict
  `ADDRESS_LABEL_TAKEN` (409) – or, friendlier and matching the mock, simply allow duplicates. **Default: allow duplicates**
  (the mock does); do not add the constraint unless the product owner asks.
- Max 20 addresses per user (`TOO_MANY_ADDRESSES` 409).
- Scope every query by `user_id`. Another user's id → **404 `NOT_FOUND`**, never 403 (don't leak existence).
- Deleting an address does not affect past orders (orders copy the address text and coordinates).
- Serving area is **not** enforced here (users may save places outside Uyo); it is enforced when quoting.

## Tests

Unit: DTO validation. E2E: CRUD, cross-user isolation (user B gets 404 on user A's id), cap of 20.

## Flip the app

`path.startsWith('/me/addresses')` → live. Remove `addresses.mock.ts` registration.
