import { Inject, Injectable } from '@nestjs/common';
import { Observable } from 'rxjs';
import type { AuthUserType } from 'types/auth';
import type { GenerationJobEventType } from 'types/generations';
import {
  toGenerationItem,
  toGenerationJob,
  toGenerationJobSummary,
} from '~/modules/generations/application/mappers/generation-job.mapper';
import {
  GENERATION_JOBS_STORE_PORT,
  type IGenerationJobsStorePort,
} from '~/modules/generations/application/ports/generation-jobs-store.port';
import { findJob } from '~/modules/generations/application/services/find-job';
import { isJobActive } from '~/modules/generations/domain/rules/generation-job.rule';
import type { GenerationJobChangeType } from '~/modules/generations/domain/types/generation-job.type';

interface VersionedUpdateType {
  version: number;
  finished: boolean;
  event: GenerationJobEventType;
}

/** Изменение генерации или сдвиг очереди (тогда задачи не меняются, а меняется место в ней). */
const toUpdate = (
  { job, changedItems }: GenerationJobChangeType,
  viewer: AuthUserType,
): VersionedUpdateType => ({
  version: job.version,
  finished: !isJobActive(job.status),
  event: {
    type: 'update',
    job: toGenerationJobSummary(job, viewer),
    items: changedItems.map(({ index, item }) => ({ index, item: toGenerationItem(item) })),
  },
});

/**
 * Ход генерации: снимок целиком, потом изменения — место в очереди, статусы задач, — пока она не закончится.
 * Смотреть можно любую генерацию: история общая.
 * Подписка оформляется до чтения снимка: изменения между ними не теряются,
 * а те, что уже вошли в снимок, отбрасываются по версии.
 */
@Injectable()
export class WatchGenerationJobUseCase {
  constructor(
    @Inject(GENERATION_JOBS_STORE_PORT)
    private readonly jobs: IGenerationJobsStorePort,
  ) {}

  async execute(id: string, user: AuthUserType): Promise<Observable<GenerationJobEventType>> {
    await findJob(this.jobs, id);

    return new Observable<GenerationJobEventType>((subscriber) => {
      let snapshotVersion: number | null = null;
      const queued: VersionedUpdateType[] = [];

      const emit = (update: VersionedUpdateType) => {
        if (snapshotVersion === null || update.version <= snapshotVersion) return;

        subscriber.next(update.event);
        if (update.finished) subscriber.complete();
      };

      const unsubscribe = this.jobs.subscribe(id, (change) => {
        const update = toUpdate(change, user);

        if (snapshotVersion === null) queued.push(update);
        else emit(update);
      });

      this.jobs.findById(id).then(
        (job) => {
          // генерацию успели удалить
          if (!job) return subscriber.complete();

          snapshotVersion = job.version;
          subscriber.next({ type: 'snapshot', job: toGenerationJob(job, user) });

          if (!isJobActive(job.status)) return subscriber.complete();

          for (const update of queued.splice(0)) emit(update);
        },
        (error: unknown) => subscriber.error(error),
      );

      return unsubscribe;
    });
  }
}
