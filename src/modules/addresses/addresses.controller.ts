import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { RequestUser } from '../../common/request-user';
import {
  ApiCreateAddress,
  ApiDeleteAddress,
  ApiListAddresses,
  ApiUpdateAddress,
} from './addresses.docs';
import { AddressesService } from './addresses.service';
import { CreateAddressDto, UpdateAddressDto } from './dto/address.dto';

@ApiTags('addresses')
@Controller('me/addresses')
export class AddressesController {
  constructor(private readonly addresses: AddressesService) {}

  @Get()
  @ApiListAddresses()
  list(@CurrentUser() user: RequestUser) {
    return this.addresses.list(user.id);
  }

  @Post()
  @ApiCreateAddress()
  create(@CurrentUser() user: RequestUser, @Body() body: CreateAddressDto) {
    return this.addresses.create(user.id, body);
  }

  @Patch(':id')
  @ApiUpdateAddress()
  update(
    @CurrentUser() user: RequestUser,
    @Param('id') id: string,
    @Body() body: UpdateAddressDto,
  ) {
    return this.addresses.update(user.id, id, body);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiDeleteAddress()
  remove(@CurrentUser() user: RequestUser, @Param('id') id: string) {
    return this.addresses.remove(user.id, id);
  }
}
