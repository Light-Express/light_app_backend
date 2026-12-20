import { Global, Module } from '@nestjs/common';
import { EncryptionService } from './encryption.service';
import { SecurityService } from './security.service';

@Global()
@Module({
  providers: [SecurityService, EncryptionService],
  exports: [SecurityService, EncryptionService],
})
export class SecurityModule {}
