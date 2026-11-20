/**
 * Файл, уже скачанный fetch'ем (фото для просмотра идут с access-токеном), — на диск под своим именем:
 * временная ссылка на blob с атрибутом download.
 */
export const saveBlob = (blob: Blob, fileName: string): void => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  // ссылка нужна только на время клика
  setTimeout(() => URL.revokeObjectURL(url), 0);
};
