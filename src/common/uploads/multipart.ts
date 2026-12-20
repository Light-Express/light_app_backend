import {
  type CallHandler,
  type ExecutionContext,
  HttpStatus,
  Injectable,
  type NestInterceptor,
  UseInterceptors,
} from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import type { Request } from 'express';
import { AppException } from '../errors/app.exception';
import { ErrorCode } from '../errors/error-codes';

/**
 * The app's upload convention (`buildUploadForm`): the JSON body goes in a `payload` part and
 * each file in its own part. After this, the body is the parsed `payload`, so the usual DTO
 * validation applies to JSON and multipart requests alike.
 */
@Injectable()
export class JsonPayloadInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler) {
    const request = context.switchToHttp().getRequest<Request>();
    const body = request.body as { payload?: unknown } | undefined;
    if (
      request.is('multipart/form-data') &&
      typeof body?.payload === 'string'
    ) {
      try {
        request.body = JSON.parse(body.payload) as unknown;
      } catch {
        throw new AppException(
          HttpStatus.UNPROCESSABLE_ENTITY,
          ErrorCode.VALIDATION_ERROR,
          'The payload part must be JSON.',
        );
      }
    }
    return next.handle();
  }
}

const IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
]);

/** Accepts JSON, or multipart with `payload` plus image parts (JPEG, PNG, WebP, HEIC). */
export const ImageUploads = (
  fields: { name: string; maxCount: number }[],
  maxBytes = 5 * 1024 * 1024,
) =>
  UseInterceptors(
    FileFieldsInterceptor(fields, {
      limits: {
        fileSize: maxBytes,
        files: fields.reduce((sum, f) => sum + f.maxCount, 0),
      },
      fileFilter: (_request, file, accept) => {
        if (IMAGE_TYPES.has(file.mimetype)) {
          accept(null, true);
          return;
        }
        accept(
          new AppException(
            HttpStatus.UNPROCESSABLE_ENTITY,
            ErrorCode.VALIDATION_ERROR,
            'Upload a JPEG, PNG, WebP or HEIC photo.',
          ),
          false,
        );
      },
    }),
    JsonPayloadInterceptor,
  );

/** The uploaded files of one part, from `@UploadedFiles()`. */
export type UploadedParts = Partial<Record<string, Express.Multer.File[]>>;
