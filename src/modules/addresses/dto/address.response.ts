import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ADDRESS_LABELS, type AddressLabel } from '../../../domain';
import type { SavedAddressResponse } from '../addresses.types';
import type { Address } from '../entities/address.entity';

/** `undefined` fields are dropped from the JSON, as the app's optional fields expect. */
export function toSavedAddressResponse(row: Address): SavedAddressResponse {
  return {
    id: row.id,
    label: row.label,
    customLabel: row.customLabel ?? undefined,
    notes: row.notes ?? undefined,
    address: row.address,
    lat: row.lat,
    lng: row.lng,
    placeId: row.placeId ?? undefined,
  };
}

/** OpenAPI schema for `SavedAddressResponse`. `implements` keeps them in step. */
export class SavedAddressDto implements SavedAddressResponse {
  @ApiProperty({ type: String, format: 'uuid' })
  id: string;

  @ApiProperty({ enum: ADDRESS_LABELS, example: 'Work' })
  label: AddressLabel;

  @ApiPropertyOptional({ type: String, example: "Mum's house" })
  customLabel?: string;

  @ApiPropertyOptional({ type: String, example: '2nd floor, Suite 4' })
  notes?: string;

  @ApiProperty({ type: String, example: 'Ibom Plaza, Uyo' })
  address: string;

  @ApiProperty({ type: Number, format: 'double', example: 5.0377 })
  lat: number;

  @ApiProperty({ type: Number, format: 'double', example: 7.9128 })
  lng: number;

  @ApiPropertyOptional({ type: String, example: 'p_ibom_plaza' })
  placeId?: string;
}
