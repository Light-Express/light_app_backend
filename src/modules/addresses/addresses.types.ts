import type { AddressLabel } from '../../domain';

/** The app's `SavedAddress` type. Empty optional fields are left out, not sent as `null`. */
export interface SavedAddressResponse {
  id: string;
  label: AddressLabel;
  customLabel?: string;
  notes?: string;
  address: string;
  lat: number;
  lng: number;
  placeId?: string;
}
