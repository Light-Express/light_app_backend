import { ApiProperty } from '@nestjs/swagger';
import type { FaqResponse, LegalResponse } from '../content.service';

/** OpenAPI schemas for /content. `implements` keeps them in step with the service types. */
export class FaqDto implements FaqResponse {
  @ApiProperty({ type: String, format: 'uuid' })
  id: string;

  @ApiProperty({ type: String, example: 'How much does a delivery cost?' })
  question: string;

  @ApiProperty({ type: String })
  answer: string;
}

export class LegalDto implements LegalResponse {
  @ApiProperty({
    type: String,
    description:
      'Light markdown: `# title`, `## heading`, `- bullet`, blank line between paragraphs',
    example: '# Terms of Service\n...',
  })
  terms: string;

  @ApiProperty({ type: String, example: '# Privacy Policy\n...' })
  privacy: string;
}
