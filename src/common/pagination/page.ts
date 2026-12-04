import { Type } from 'class-transformer';
import { IsInt, IsOptional, Min } from 'class-validator';

/** The paged shape the apps expect. */
export interface Page<T> {
  items: T[];
  page: number;
  hasMore: boolean;
}

export class PageQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;
}

export const DEFAULT_PAGE_SIZE = 20;

/** Query options: fetches one extra row so `hasMore` needs no COUNT query. */
export function pageWindow(page: number, size = DEFAULT_PAGE_SIZE) {
  return { skip: (page - 1) * size, take: size + 1 };
}

export function toPage<T>(
  rows: T[],
  page: number,
  size = DEFAULT_PAGE_SIZE,
): Page<T> {
  return { items: rows.slice(0, size), page, hasMore: rows.length > size };
}
