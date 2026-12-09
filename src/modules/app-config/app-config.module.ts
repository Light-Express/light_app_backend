import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppConfigController } from './app-config.controller';
import { AppSettingsService } from './app-settings.service';
import { AppSetting } from './entities/app-setting.entity';

/** Owns GET /app/config: minimum app version, feature flags, service area, hours, support contacts. */
@Module({
  imports: [TypeOrmModule.forFeature([AppSetting])],
  controllers: [AppConfigController],
  providers: [AppSettingsService],
  exports: [AppSettingsService],
})
export class AppConfigModule {}
