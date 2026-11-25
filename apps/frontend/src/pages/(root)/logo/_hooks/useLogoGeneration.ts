import { useMemoizedFn } from 'ahooks';
import { useEffect, useRef, useState } from 'react';
import type { RejectedPhotoType } from 'types/gallery';
import type { LogoRunType } from 'types/logo-overlay';
import { useStorageUsageStore } from '~/stores/storageUsageStore';
import {
  addLogoPhotos,
  createLogoRun,
  createSvgRun,
  deleteLogoRun,
  finishLogoRun,
  getLogoRun,
  type SvgRunInputType,
} from '../_api';
import { toLogoBatches } from '../_helpers/logoSelection';

export interface LogoProgressType {
  total: number;
  done: number;
}

export type LogoOutcomeType = 'done' | 'cancelled' | 'failed';

export interface LogoReportType {
  /** null — ни одно фото не обработано, и пустой запуск удалён. */
  runId: string | null;
  runName: string;
  outcome: LogoOutcomeType;
  total: number;
  processed: number;
  rejected: RejectedPhotoType[];
}

interface LogoGenerationHandlersType {
  /** Запуск заведён — пока пустой. */
  onRunCreated: (run: LogoRunType) => void;
  /** В запуске прибавились фото. */
  onRunChanged: (run: LogoRunType) => void;
  onRunDeleted: (id: string) => void;
}

/**
 * «Сгенерировать»: новый запуск и фото в него частями — каждая сразу получает логотип на бэкенде,
 * исходники нигде не хранятся. Отмена прерывает текущую часть; обработанное остаётся в архиве.
 */
export const useLogoGeneration = ({
  onRunCreated,
  onRunChanged,
  onRunDeleted,
}: LogoGenerationHandlersType) => {
  const [progress, setProgress] = useState<LogoProgressType | null>(null);
  const [report, setReport] = useState<LogoReportType | null>(null);
  const controllerRef = useRef<AbortController | null>(null);
  const setUsage = useStorageUsageStore((state) => state.setUsage);

  // ушли со страницы — ход некому показывать, прерываем
  useEffect(() => () => controllerRef.current?.abort(), []);

  /** skipped — файлы, отсеянные при выборе и включённые в отчёт. */
  const start = useMemoizedFn(
    async (files: File[], skipped: RejectedPhotoType[] = [], svg?: SvgRunInputType) => {
      if (controllerRef.current) return null;

      setReport(null);
      const controller = new AbortController();
      controllerRef.current = controller;
      setProgress({ total: files.length, done: 0 });

      let run: LogoRunType;
      try {
        run = await (svg ? createSvgRun(svg) : createLogoRun());
      } catch {
        // текст ошибки уже показан глобальным toast из apiInstance
        controllerRef.current = null;
        setProgress(null);
        return null;
      }
      onRunCreated(run);

      const rejected: RejectedPhotoType[] = [...skipped];
      let processed = 0;
      let outcome: LogoOutcomeType = 'done';

      try {
        for (const batch of toLogoBatches(files)) {
          controller.signal.throwIfAborted();
          const result = await addLogoPhotos(run.id, batch, controller.signal);

          processed += result.processed.length;
          rejected.push(...result.rejected);
          onRunChanged(result.run);
          setUsage(result.usage);
          setProgress((current) => current && { ...current, done: current.done + batch.length });
        }
      } catch {
        // отмена тоже приходит исключением из fetch; текст ошибки сервера уже показал глобальный toast
        outcome = controller.signal.aborted ? 'cancelled' : 'failed';
      }

      // После отмены сервер может сохранить фото из последней части, пока закрывается запуск.
      const closed = await finishLogoRun(run.id).then(
        () => true,
        () => false,
      );
      const latest =
        outcome !== 'done' && closed ? await getLogoRun(run.id).catch(() => null) : null;
      if (latest && latest.filesCount > processed) {
        processed = latest.filesCount;
        onRunChanged(latest);
      }

      // пустой запуск никому не нужен
      const removed =
        processed === 0 &&
        (outcome === 'done' || latest !== null) &&
        (await deleteLogoRun(run.id).then(
          () => true,
          () => false,
        ));
      if (removed) onRunDeleted(run.id);

      const finished: LogoReportType = {
        runId: removed ? null : run.id,
        runName: run.name,
        outcome,
        total: files.length + skipped.length,
        processed,
        rejected,
      };
      controllerRef.current = null;
      setProgress(null);
      setReport(finished);

      return finished;
    },
  );

  const cancel = useMemoizedFn(() => controllerRef.current?.abort());
  const dismissReport = useMemoizedFn(() => setReport(null));

  return { progress, report, start, cancel, dismissReport };
};
