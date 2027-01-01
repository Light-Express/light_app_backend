import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  AutocompleteQueryDto,
  ReverseQueryDto,
  RouteBodyDto,
} from './dto/places.dto';
import {
  ApiAutocomplete,
  ApiLandmarks,
  ApiReverse,
  ApiRoute,
} from './places.docs';
import { PlacesRateLimitGuard } from './places.rate-limit';
import { PlacesService } from './places.service';
import { RoadRoutingService } from './routing/road-routing.service';

@ApiTags('places')
@UseGuards(PlacesRateLimitGuard)
@Controller('places')
export class PlacesController {
  constructor(
    private readonly places: PlacesService,
    private readonly routing: RoadRoutingService,
  ) {}

  @Get('autocomplete')
  @ApiAutocomplete()
  async autocomplete(@Query() query: AutocompleteQueryDto) {
    const country = (query.country ?? 'ng').toLowerCase();
    const predictions = await this.places.autocomplete(query.q ?? '', country);
    return { predictions };
  }

  @Get('landmarks')
  @ApiLandmarks()
  async landmarks() {
    return { landmarks: await this.places.listLandmarks() };
  }

  @Post('route')
  @ApiRoute()
  route(@Body() body: RouteBodyDto) {
    return this.routing.route(body.points);
  }

  @Get('reverse')
  @ApiReverse()
  async reverse(@Query() query: ReverseQueryDto) {
    const place = await this.places.reverse({ lat: query.lat, lng: query.lng });
    return { place };
  }
}
