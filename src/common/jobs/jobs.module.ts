import { Global, Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { JobRunner } from './job-runner.service';

/** Cron scheduling plus `JobRunner`. Each module keeps its own jobs in a `*.jobs.ts` file. */
@Global()
@Module({
  imports: [ScheduleModule.forRoot()],
  providers: [JobRunner],
  exports: [JobRunner],
})
export class JobsModule {}
