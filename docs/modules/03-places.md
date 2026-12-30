# Module 03 – `places` (geocoding, distance)

Server-side address search so the app never holds a geocoding key. Also owns the **distance/ETA service** that `orders` uses.

## Endpoints (require auth, `@OptionalAuth()` is fine for autocomplete if you prefer)

| Method | Path | Query | Response |
| ------ | ---- | ----- | -------- |
| GET | `/places/autocomplete` | `q`, `sessionToken?`, `country?` (default `ng`) | `{ predictions: PlacePrediction[] }` |
| GET | `/places/reverse` | `lat`, `lng` | `{ place: { address, lat, lng } }` |

```ts
interface PlacePrediction { placeId: string; primary: string; secondary: string; address: string; lat: number; lng: number }
```

## Provider

Default provider: **MapTiler Geocoding** (OpenStreetMap data). Env `MAPTILER_API_KEY` (add to `src/config/env.ts`, optional in
dev, required in production). Behaviour copied from the app's `features/location/api/location.mock.ts` (read it):

- Forward: `GET https://api.maptiler.com/geocoding/{q}.json?key=…&country=ng&language=en&limit=8&proximity={lng},{lat}&bbox={w,s,e,n}`
  where bbox is the service area (centre/radius from `AppSettingsService`) with a 1.0 margin and proximity is the centre.
  Map each feature: `placeId = feature.id`, `address = place_name` minus trailing `, Nigeria`, `primary = feature.text`,
  `secondary` = the rest of the comma-separated address (or the area name), `lat = center[1]`, `lng = center[0]`.
  **Filter out results farther than `radiusKm × 1.5` from the service-area centre.**
- Reverse: `GET …/geocoding/{lng},{lat}.json?key=…&language=en` → first feature's `place_name`. If nothing: return
  `Pinned location (lat, lng)` with 4 decimals.
- Timeout 6 s. On provider failure return `{ predictions: [] }` (autocomplete) – never 5xx the app for a search.
- `q` shorter than 2 chars → `{ predictions: [] }`. Cache identical queries for 5 minutes in memory.
- Define an interface `GeocodingProvider` with `search`, `reverse`; implement `MapTilerProvider` and a `StaticProvider`
  (the app's `MOCK_PLACES` list of Uyo places, for dev/test without a key). Pick via env.
- Rate limit these routes (30/min/user) to protect the key.

## Distance service (exported, used by orders)

`DistanceService.drivingKm(a, b): Promise<number>`: haversine × **1.3**, rounded to 1 decimal (same as the app's
`estimatedDrivingKm`). Keep it behind an interface so a routing API (OSRM/Mapbox) can replace it later without touching orders.
Also export `haversineKm`, `isInServiceArea(point, area)` from `src/common/geo.ts` (pure, no Nest) – port from the app's
`shared/utils/geo.ts`.
ETA: Standard promise "Within 3 hours" (150 min shown), Express 45 min; per-leg ETA while riding = `km / 25 km/h`.

## Tests

Unit: haversine, service-area check, feature→prediction mapping, provider failure returns empty. No network in tests (mock fetch).

## Flip the app

`path.startsWith('/places/')` → live; remove `location.mock.ts` registration. Then the app's own MapTiler geocoding calls in
that mock disappear (the MapTiler *map tiles* key stays in the app; that one is public by design).

## Landmarks (curated places) and the search order

Map data for Uyo lacks many places people search for (campuses, markets, plazas), so we keep our own list in the
`landmarks` table. Search order for `/places/autocomplete`:

1. **`landmarks`** (name or alias match, inside the service area; never cached, the list itself is cached for 60 s)
2. **MapTiler**, then **Photon** (`PHOTON_URL`, free, OpenStreetMap data) only when MapTiler finds nothing or fails

A map result within 100 m of a landmark is dropped as a duplicate. `/places/reverse` names a pin after a landmark within
80 m (the landmark's `address`), otherwise asks the map providers, otherwise answers `Pinned location (lat, lng)`.

### Coordinates: rules

- WGS84 decimal degrees, `lat` first. **Uyo is lat ≈ 5.0, lng ≈ 7.9.** GeoJSON (MapTiler, Photon) is `[lng, lat]`: the swap is
  done once, inside each adapter, and tested. Seeded landmarks are tested to be inside the service area.
- Store the **entrance a rider drives to**, not the middle of a big site. One row per gate or campus.
- Get the point on site (phone GPS at the gate) or from satellite imagery, then set `verified_at`. Rows with an empty
  `verified_at` are approximate.
- Orders copy the coordinates at order time: editing a landmark never moves past orders.

### Adding or fixing a landmark (until Light Admin has an editor)

```sql
INSERT INTO landmarks (name, aliases, address, lat, lng, category, verified_at, notes)
VALUES ('Itam Market', ARRAY['itam', 'itam main market'], 'Itam Market, Itu Road, Uyo',
        5.0000, 7.9000, 'market', now(), 'Checked at the main gate on <date>');

UPDATE landmarks SET lat = 5.0001, lng = 7.9001, verified_at = now() WHERE name = 'Itam Market';
UPDATE landmarks SET is_active = false WHERE name = 'Itam Market';   -- hide without deleting
```

Changes appear in the app within about a minute. The first four rows come from OpenStreetMap and are **not verified**.
