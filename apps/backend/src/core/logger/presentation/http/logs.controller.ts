import { Controller, Get, HttpStatus, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';
import type { LogsPageType } from 'types/logs';
import { IsAdmin } from '~/core/auth/presentation/http/decorators/is-admin.decorator';
import type { ILogsControllerPort } from '~/core/logger/application/port/logs.controller.port';
import { GetLogsUseCase } from '~/core/logger/application/use-cases/get-logs.use-case';
import { LogsPageDto } from '~/core/logger/presentation/http/dto/logs-page.dto';
import { LogsQueryDto } from '~/core/logger/presentation/http/dto/logs-query.dto';
import { GetLogsSwagger } from '~/core/logger/presentation/http/swagger/get-logs.swagger';

@ApiTags('Logs')
@Controller('logs')
@IsAdmin()
export class LogsController implements ILogsControllerPort {
  constructor(private readonly getLogsUseCase: GetLogsUseCase) {}

  // Успешное чтение журнала не подписано — в журнал не попадает: иначе каждый просмотр
  // добавлял бы запись и сдвигал страницы. Отказы (401/403) записываются.
  @Get()
  @GetLogsSwagger()
  @ZodResponse({ status: HttpStatus.OK, type: LogsPageDto })
  getLogs(@Query() query: LogsQueryDto): Promise<LogsPageType> {
    return this.getLogsUseCase.execute(query);
  }
}
