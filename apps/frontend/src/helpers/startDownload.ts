/**
 * Скачивание силами браузера: файл идёт прямо на диск, с прогрессом в панели загрузок,
 * а не копится в памяти страницы. Ссылка того же origin с атрибутом download — страница остаётся на месте.
 */
export const startDownload = (url: string): void => {
  const link = document.createElement('a');
  link.href = url;
  link.download = '';
  document.body.append(link);
  link.click();
  link.remove();
};
