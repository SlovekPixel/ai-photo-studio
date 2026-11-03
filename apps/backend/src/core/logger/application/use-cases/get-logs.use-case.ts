import { Inject, Injectable } from '@nestjs/common';
import type { LogsPageType, LogsQueryType } from 'types/logs';
import { LOG_STORE_PORT, type ILogStorePort } from '~/core/logger/application/ports/log-store.port';

@Injectable()
export class GetLogsUseCase {
  constructor(
    @Inject(LOG_STORE_PORT)
    private readonly store: ILogStorePort,
  ) {}

  async execute(query: LogsQueryType): Promise<LogsPageType> {
    const { items, total } = await this.store.findPage(query);

    return { items, total, page: query.page, pageSize: query.pageSize };
  }
}
