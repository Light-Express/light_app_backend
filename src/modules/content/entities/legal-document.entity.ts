import { Column, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

export const LEGAL_DOCUMENT_KINDS = ['TERMS', 'PRIVACY'] as const;
export type LegalDocumentKind = (typeof LEGAL_DOCUMENT_KINDS)[number];

/**
 * One row per kind. The body is the light markdown the app renders:
 * `# title`, `## heading`, `- bullet`, a blank line between paragraphs.
 */
@Entity('legal_documents')
export class LegalDocument {
  @PrimaryColumn({ type: 'varchar', length: 16 })
  kind: LegalDocumentKind;

  @Column({ type: 'text' })
  body: string;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
