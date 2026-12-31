import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Roles } from '../../common/decorators/auth.decorators';
import { PageQueryDto } from '../../common/pagination/page';
import { ApiAdminCreateRider, ApiAdminListRiders } from './admin.docs';
import { CreateRiderDto } from './dto/rider.dto';
import { RidersService } from './riders.service';

/** Light Admin's rider routes (minimal and provisional until that app is specced). */
@ApiTags('admin')
@Roles('ADMIN')
@Controller('admin/riders')
export class AdminRidersController {
  constructor(private readonly riders: RidersService) {}

  @Get()
  @ApiAdminListRiders()
  list(@Query() query: PageQueryDto) {
    return this.riders.list(query.page);
  }

  @Post()
  @ApiAdminCreateRider()
  create(@Body() body: CreateRiderDto) {
    return this.riders.create(body);
  }
}
