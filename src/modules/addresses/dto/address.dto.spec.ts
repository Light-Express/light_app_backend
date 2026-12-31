import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateAddressDto, UpdateAddressDto } from './address.dto';

const valid = {
  label: 'Home',
  address: 'Ewet Housing Estate, Uyo',
  lat: 5.0291,
  lng: 7.9302,
};

/** The properties that fail validation, sorted. */
const failing = async (
  type: typeof CreateAddressDto | typeof UpdateAddressDto,
  body: object,
) => {
  const errors = await validate(plainToInstance(type, body));
  return errors
    .map((error) => error.property)
    .sort((a, b) => a.localeCompare(b));
};

describe('CreateAddressDto', () => {
  it('accepts the body the app sends', async () => {
    expect(await failing(CreateAddressDto, valid)).toEqual([]);
    expect(
      await failing(CreateAddressDto, {
        ...valid,
        label: 'Other',
        customLabel: "Mum's house",
        notes: 'Blue gate',
        placeId: 'p_ewet',
      }),
    ).toEqual([]);
  });

  it('rejects coordinates out of range and bad text', async () => {
    expect(
      await failing(CreateAddressDto, {
        label: 'Office',
        address: ' a ',
        lat: 91,
        lng: '7.93',
        notes: 'x'.repeat(201),
        customLabel: 'x'.repeat(41),
      }),
    ).toEqual(['address', 'customLabel', 'label', 'lat', 'lng', 'notes']);
  });

  it('trims text before checking its length', () => {
    const dto = plainToInstance(CreateAddressDto, {
      ...valid,
      address: '  Ibom Plaza  ',
    });
    expect(dto.address).toBe('Ibom Plaza');
  });
});

describe('UpdateAddressDto', () => {
  it('accepts a partial body and null for clearable fields', async () => {
    expect(await failing(UpdateAddressDto, {})).toEqual([]);
    expect(
      await failing(UpdateAddressDto, {
        notes: null,
        customLabel: null,
        placeId: null,
      }),
    ).toEqual([]);
  });

  it('rejects null for fields that cannot be cleared', async () => {
    expect(await failing(UpdateAddressDto, { label: null })).toEqual(['label']);
  });

  it('needs address, lat and lng together', async () => {
    expect(
      await failing(UpdateAddressDto, {
        address: valid.address,
        lat: valid.lat,
        lng: valid.lng,
      }),
    ).toEqual([]);
    expect(await failing(UpdateAddressDto, { lat: 5.03 })).toEqual([
      'address',
      'lng',
    ]);
  });
});
