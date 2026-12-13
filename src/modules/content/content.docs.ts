import { applyDecorators } from '@nestjs/common';
import { ApiOkResponse, ApiOperation } from '@nestjs/swagger';
import { FaqDto, LegalDto } from './dto/content.response';

/** OpenAPI docs for `ContentController`, one decorator per route. */

export const ApiListFaqs = () =>
  applyDecorators(
    ApiOperation({ summary: 'Published FAQs, in display order' }),
    ApiOkResponse({ type: FaqDto, isArray: true }),
  );

export const ApiGetLegal = () =>
  applyDecorators(
    ApiOperation({ summary: 'Terms of Service and Privacy Policy' }),
    ApiOkResponse({ type: LegalDto }),
  );
