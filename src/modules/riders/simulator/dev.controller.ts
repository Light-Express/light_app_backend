import { Controller, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import { ApiAcceptedResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../../../common/decorators/auth.decorators';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import type { RequestUser } from '../../../common/request-user';
import { ApiErrors } from '../../../common/swagger/api-error';
import { SimulatorService } from './simulator.service';

/** Development only: answers 404 in production. */
@ApiTags('dev')
@Roles('CUSTOMER', 'ADMIN')
@Controller('dev/orders')
export class DevController {
  constructor(private readonly simulator: SimulatorService) {}

  @Post(':id/simulate')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({
    summary: 'Play a rider through your order (development only)',
    description:
      'For an order waiting for a rider: a simulated rider takes it, rides to the pickup and every drop, and delivers with the real codes. Watch it in the app. Not available in production.',
  })
  @ApiAcceptedResponse({ description: '`{ riderId }`' })
  @ApiErrors({
    401: ['UNAUTHORIZED', 'TOKEN_EXPIRED'],
    403: ['FORBIDDEN'],
    404: ['NOT_FOUND'],
    409: ['CONFLICT', 'RIDER_BUSY'],
  })
  simulate(@CurrentUser() user: RequestUser, @Param('id') id: string) {
    return this.simulator.start(user, id);
  }
}
