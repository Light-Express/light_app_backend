import { Controller, Get, Header } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/decorators/auth.decorators';
import { ApiGetAppConfig } from './app-config.docs';
import { AppSettingsService } from './app-settings.service';

@ApiTags('app-config')
@Controller('app')
export class AppConfigController {
  constructor(private readonly settings: AppSettingsService) {}

  @Get('config')
  @Public()
  @Header('Cache-Control', 'public, max-age=60')
  @ApiGetAppConfig()
  config() {
    return this.settings.appConfig();
  }
}
