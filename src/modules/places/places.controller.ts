import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { AutocompleteQueryDto, ReverseQueryDto } from './dto/places.dto';
import { ApiAutocomplete, ApiReverse } from './places.docs';
import { PlacesRateLimitGuard } from './places.rate-limit';
import { PlacesService } from './places.service';

@ApiTags('places')
@UseGuards(PlacesRateLimitGuard)
@Controller('places')
export class PlacesController {
  constructor(private readonly places: PlacesService) {}

  @Get('autocomplete')
  @ApiAutocomplete()
  async autocomplete(@Query() query: AutocompleteQueryDto) {
    const country = (query.country ?? 'ng').toLowerCase();
    const predictions = await this.places.autocomplete(query.q ?? '', country);
    return { predictions };
  }

  @Get('reverse')
  @ApiReverse()
  async reverse(@Query() query: ReverseQueryDto) {
    const place = await this.places.reverse({ lat: query.lat, lng: query.lng });
    return { place };
  }
}
