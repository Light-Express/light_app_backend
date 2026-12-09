import { Controller, Get, Header } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/decorators/auth.decorators';
import { AppSettingsService } from './app-settings.service';
import { AppConfigDto } from './dto/app-config.response';

@ApiTags('app-config')
@Controller('app')
export class AppConfigController {
  constructor(private readonly settings: AppSettingsService) {}

  @Get('config')
  @Public()
  @Header('Cache-Control', 'public, max-age=60')
  @ApiOperation({
    summary: 'Start-up config',
    description:
      'Minimum app version, feature flags, service area, operating hours and support contacts. Cacheable for 60 s.',
  })
  @ApiOkResponse({ type: AppConfigDto })
  config() {
    return this.settings.appConfig();
  }
}
