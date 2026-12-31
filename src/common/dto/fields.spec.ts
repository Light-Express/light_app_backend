import { plainToInstance } from 'class-transformer';
import { IsBoolean, IsNumber, validate } from 'class-validator';
import { ToBoolean, ToNumber } from './fields';

class QueryDto {
  @ToNumber()
  @IsNumber()
  lat: number;

  @ToBoolean()
  @IsBoolean()
  active: boolean;
}

/** Query strings carry text only; these turn it into the declared types. */
const parse = async (query: Record<string, string>) => {
  const dto = plainToInstance(QueryDto, query);
  return { dto, errors: await validate(dto) };
};

describe('ToNumber / ToBoolean', () => {
  it('converts numeric and boolean query strings', async () => {
    const { dto, errors } = await parse({ lat: '5.0377', active: 'false' });
    expect(errors).toEqual([]);
    expect(dto.lat).toBeCloseTo(5.0377);
    expect(dto.active).toBe(false);
  });

  it('leaves invalid input for validation to reject', async () => {
    const { errors } = await parse({ lat: 'abc', active: 'yes' });
    expect(errors.map((e) => e.property)).toEqual(
      expect.arrayContaining(['active', 'lat']),
    );
    expect(errors).toHaveLength(2);
    expect((await parse({ lat: '', active: 'true' })).errors).toHaveLength(1);
  });
});
