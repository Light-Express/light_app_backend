import { Controller, Get, Header } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/decorators/auth.decorators';
import { ContentService } from './content.service';
import { FaqDto, LegalDto } from './dto/content.response';

@ApiTags('content')
@Controller('content')
export class ContentController {
  constructor(private readonly content: ContentService) {}

  /** A bare array, as the app expects. */
  @Get('faqs')
  @Public()
  @Header('Cache-Control', 'public, max-age=60')
  @ApiOperation({ summary: 'Published FAQs, in display order' })
  @ApiOkResponse({ type: FaqDto, isArray: true })
  faqs() {
    return this.content.listFaqs();
  }

  @Get('legal')
  @Public()
  @Header('Cache-Control', 'public, max-age=60')
  @ApiOperation({ summary: 'Terms of Service and Privacy Policy' })
  @ApiOkResponse({ type: LegalDto })
  legal() {
    return this.content.legal();
  }
}
