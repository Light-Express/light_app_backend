import { applyDecorators } from '@nestjs/common';
import { ApiOkResponse, ApiOperation } from '@nestjs/swagger';
import { AppConfigDto } from './dto/app-config.response';

/** OpenAPI docs for `AppConfigController`, one decorator per route. */

export const ApiGetAppConfig = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Start-up config',
      description:
        'Minimum app version, feature flags, service area, operating hours and support contacts. Cacheable for 60 s.',
    }),
    ApiOkResponse({ type: AppConfigDto }),
  );
