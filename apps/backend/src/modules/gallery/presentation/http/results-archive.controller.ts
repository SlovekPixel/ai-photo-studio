import {
  Body,
  Controller,
  Get,
  HttpStatus,
  Post,
  Query,
  Res,
  StreamableFile,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { ZodResponse } from 'nestjs-zod';
import type { AuthUserType } from 'types/auth';
import type { ResultRunArchiveTicketType } from 'types/gallery';
import { Public } from '~/core/auth/presentation/http/decorators/public.decorator';
import { CurrentUser } from '~/core/auth/presentation/http/decorators/current-user.decorator';
import { setLogComment } from '~/core/logger/presentation/http/helpers/request-log';
import type { IResultsArchiveControllerPort } from '~/modules/gallery/application/port/results-archive.controller.port';
import { CreateResultsArchiveTicketUseCase } from '~/modules/gallery/application/use-cases/create-results-archive-ticket.use-case';
import { GetResultsArchiveUseCase } from '~/modules/gallery/application/use-cases/get-results-archive.use-case';
import { CreateResultsArchiveTicketDto } from '~/modules/gallery/presentation/http/dto/create-results-archive-ticket.dto';
import { ResultRunArchiveQueryDto } from '~/modules/gallery/presentation/http/dto/result-run-archive-query.dto';
import { ResultRunArchiveTicketDto } from '~/modules/gallery/presentation/http/dto/result-run-archive-ticket.dto';
import {
  CreateResultsArchiveTicketSwagger,
  GetResultsArchiveSwagger,
} from '~/modules/gallery/presentation/http/swagger/results-archive.swagger';
import { toDownloadResponse } from '~/shared/http/file-response';

/** Выбранные результаты любых генераций одним архивом — например, из ленты последних генераций. */
@ApiTags('Gallery')
@Controller('results')
export class ResultsArchiveController implements IResultsArchiveControllerPort {
  constructor(
    private readonly createTicketUseCase: CreateResultsArchiveTicketUseCase,
    private readonly getArchiveUseCase: GetResultsArchiveUseCase,
  ) {}

  @Post('archive-ticket')
  @CreateResultsArchiveTicketSwagger()
  @ZodResponse({ status: HttpStatus.CREATED, type: ResultRunArchiveTicketDto })
  createTicket(
    @Body() { fileIds }: CreateResultsArchiveTicketDto,
    @CurrentUser() user: AuthUserType,
  ): Promise<ResultRunArchiveTicketType> {
    return this.createTicketUseCase.execute(fileIds, user);
  }

  // Браузер качает по обычной ссылке, без access-токена: доступ — по одноразовому пропуску
  @Public()
  @Get('archive')
  @GetResultsArchiveSwagger()
  async getArchive(
    @Query() { ticket }: ResultRunArchiveQueryDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const archive = await this.getArchiveUseCase.execute(ticket);

    // запись появится, только если архив ушёл целиком
    setLogComment(
      response,
      `Архив результатов скачал ${archive.downloadedBy}: генераций ${archive.runsCount}, результатов ${archive.filesCount}`,
    );

    return toDownloadResponse(response, archive);
  }
}
