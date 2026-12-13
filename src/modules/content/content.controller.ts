import { Controller, Get, Header } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/decorators/auth.decorators';
import { ApiGetLegal, ApiListFaqs } from './content.docs';
import { ContentService } from './content.service';

@ApiTags('content')
@Controller('content')
export class ContentController {
  constructor(private readonly content: ContentService) {}

  /** A bare array, as the app expects. */
  @Get('faqs')
  @Public()
  @Header('Cache-Control', 'public, max-age=60')
  @ApiListFaqs()
  faqs() {
    return this.content.listFaqs();
  }

  @Get('legal')
  @Public()
  @Header('Cache-Control', 'public, max-age=60')
  @ApiGetLegal()
  legal() {
    return this.content.legal();
  }
}
