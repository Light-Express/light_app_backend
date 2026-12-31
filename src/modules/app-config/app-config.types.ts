/** The app's `AppConfig` type (GET /app/config). */
export interface LatLng {
  lat: number;
  lng: number;
}

export interface ServiceArea {
  name: string;
  center: LatLng;
  radiusKm: number;
}

export interface FeatureFlags {
  payOnDelivery: boolean;
  promoBanner: boolean;
  subscriptions: boolean;
}

export interface PromoBanner {
  title: string;
  subtitle: string;
  code?: string;
}

/** "HH:mm" in Africa/Lagos. */
export interface OperatingHours {
  start: string;
  end: string;
}

export interface SupportContacts {
  phone: string;
  whatsapp: string;
  email: string;
}

/** How riders are found for an order (server only, never sent to the app). */
export interface DispatchSettings {
  /** Riders this far from the pickup are offered the order. */
  radiusKm: number;
  /** How long a rider has to accept an offer. */
  offerSeconds: number;
  /** Offers per round; after that the order waits a minute and starts again. */
  maxOffersPerRound: number;
  /** With no rider by then, the order goes UNASSIGNED and admins are alerted. */
  unassignedAfterMinutes: number;
  /** Riders whose last location is older are treated as away. */
  freshLocationSeconds: number;
}

/** One `app_settings` row per key. */
export interface AppSettings {
  minAppVersion: string;
  storeUrl: string;
  featureFlags: FeatureFlags;
  promoBanner: PromoBanner | null;
  serviceArea: ServiceArea;
  operatingHours: OperatingHours;
  support: SupportContacts;
  dispatch: DispatchSettings;
}

export type AppSettingKey = keyof AppSettings;

export interface AppConfig extends Omit<
  AppSettings,
  'promoBanner' | 'dispatch'
> {
  promoBanner?: PromoBanner;
}

/**
 * Launch values. The migration seeds the same values; these are only used when a row is
 * missing, so a deleted row degrades to the launch default instead of breaking app start-up.
 */
export const DEFAULT_APP_SETTINGS: AppSettings = {
  minAppVersion: '1.0.0',
  storeUrl: 'https://lightexpress.ng/download',
  featureFlags: {
    payOnDelivery: false,
    promoBanner: true,
    subscriptions: true,
  },
  promoBanner: {
    title: 'Get 10% off your next delivery',
    subtitle: 'Use code LIGHT10 at checkout',
    code: 'LIGHT10',
  },
  serviceArea: {
    name: 'Uyo',
    center: { lat: 5.0377, lng: 7.9128 },
    radiusKm: 15,
  },
  operatingHours: { start: '07:00', end: '21:00' },
  support: {
    phone: '+2348000000000',
    whatsapp: '+2348000000000',
    email: 'support@lightexpress.ng',
  },
  dispatch: {
    radiusKm: 5,
    offerSeconds: 30,
    maxOffersPerRound: 5,
    unassignedAfterMinutes: 10,
    freshLocationSeconds: 60,
  },
};
