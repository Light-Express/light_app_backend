import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ContentController } from './content.controller';
import { ContentService } from './content.service';
import { Faq } from './entities/faq.entity';
import { LegalDocument } from './entities/legal-document.entity';

/** Owns /content/faqs and /content/legal. */
@Module({
  imports: [TypeOrmModule.forFeature([Faq, LegalDocument])],
  controllers: [ContentController],
  providers: [ContentService],
})
export class ContentModule {}
