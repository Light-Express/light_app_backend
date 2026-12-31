/**
 * Who the rider on an order is and where they are. `orders` reads it to fill `Order.rider` and
 * `Order.riderLocation`; `riders` provides it. Until riders exists, orders shows no rider.
 */
export const RIDER_DIRECTORY = Symbol('RIDER_DIRECTORY');

/** The app's `Rider`. */
export interface RiderProfile {
  id: string;
  name: string;
  phone: string;
  photoUrl: string | null;
  vehicle: string;
  plateNumber: string;
  rating: number;
}

/** The app's `RiderLocation`: the latest GPS fix. */
export interface RiderFix {
  lat: number;
  lng: number;
  heading?: number;
  at: string;
}

export interface RiderView {
  profile: RiderProfile;
  location: RiderFix | null;
}

export interface RiderDirectory {
  /** Every rider asked for that still exists, by id. */
  views(riderIds: string[]): Promise<Map<string, RiderView>>;
}
