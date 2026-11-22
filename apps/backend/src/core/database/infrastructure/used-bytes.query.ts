/**
 * Сколько всего занято в хранилище: фото наборов, файлы генераций (результаты и изображения форм) и фото
 * с логотипом. Одно число на всё — его показывает шкала в шапке и им ограничена любая запись в бакет.
 */
export const SELECT_USED_BYTES = `
  SELECT (SELECT coalesce(sum(size), 0) FROM photos)
    + (SELECT coalesce(sum(size), 0) FROM result_files)
    + (SELECT coalesce(sum(size), 0) FROM logo_files) AS total
`;
