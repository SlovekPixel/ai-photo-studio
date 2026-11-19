/** Откуда брать файлы: фото набора или результаты одной его генерации. */
export const toFilesPath = (setId: string, runId: string | null): string =>
  runId ? `photo-sets/${setId}/runs/${runId}/files` : `photo-sets/${setId}/photos`;
