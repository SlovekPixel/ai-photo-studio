import type { ComfyErrorCodeType } from '~/modules/generations/domain/errors/comfy.error';

const COMFY_KEY_HINT = 'Ключ создаётся на platform.comfy.org';

export const GENERATIONS_MESSAGES = {
  apiKeyMissing: 'Не задан API-ключ Comfy',
  apiKeyMissingDetails: `Добавьте COMFYUI_API_KEY в .env и перезапустите бэкенд. ${COMFY_KEY_HINT}`,
  ownerBusy: 'У вас уже есть генерация в очереди или в работе',
  ownerBusyDetails: 'Дождитесь её окончания или остановите её',
  ownerDisabled: 'Учётная запись заблокирована администратором',
  queueUnavailable: 'Очередь генераций недоступна',
  queueUnavailableDetails:
    'Redis не отвечает. Для разработки — docker compose up -d в корне проекта; адрес — REDIS_URL',
  tooManyItems: 'Слишком много задач в одной генерации',
  tooManyItemsDetails: (count: number, max: number) =>
    `Получилось ${count}, можно не больше ${max}. Проверьте выбранные наборы`,
  jobNotFound: 'Генерация не найдена',
  notJobManager: 'Остановить и удалить генерацию может её автор или администратор',
  jobStillActive: 'Генерация ещё не закончилась',
  jobStillActiveDetails: 'Остановите её или дождитесь окончания, потом удаляйте',
  inputNotFound: 'Этого изображения у генерации нет',
  inputFileMissing: 'Файл изображения не найден в хранилище',

  // проверка входных данных
  baseImageRequired: 'Загрузите базовое изображение',
  firstImageRequired: 'Загрузите первое изображение',
  notAnImage: 'Файл не похож на изображение PNG, JPEG или WebP',
  setNotFound: 'Набор не найден',
  setEmpty: 'В наборе нет фото',
  firstSetNotFound: 'Первый набор не найден',
  firstSetEmpty: 'В первом наборе нет фото',
  secondSetNotFound: 'Второй набор не найден',
  secondSetEmpty: 'Во втором наборе нет фото',
  resultsSetNotFound: 'Набор для результатов не найден',
  promptsNotFound: 'Не найдено ни одного промпта',

  // точечная правка результата
  editRunNotFound: 'Генерация с этим результатом не найдена',
  editRunNotFoundDetails: 'Её удалили вместе с результатами или вместе с набором',
  editFileNotFound: 'Результат для правки не найден',
  editFileNotFoundDetails: 'Его удалили из папки генерации',
  notEditManager: 'Править результаты генерации может её автор или администратор',
  editRunActive: 'Генерация ещё не закончилась',
  editRunActiveDetails: 'Править её результаты можно, когда она закончится',

  // ход генерации
  unexpectedError: 'Неожиданная ошибка генерации',
  serverStopping: 'Генерация прервана: сервер останавливается',
  interruptedByRestart: 'Генерация прервана перезапуском сервера',
  interruptedByRestartDetails:
    'Начатые задачи не завершились; сохранённые результаты остались в наборе. Запустите генерацию снова',
  sourceMissing: 'Фото пропало из хранилища',
} as const;

/** Текст ошибки ComfyUI и подсказка, что делать. */
export const COMFY_ERROR_MESSAGES: Record<ComfyErrorCodeType, { message: string; hint?: string }> =
  {
    'api-key-missing': {
      message: GENERATIONS_MESSAGES.apiKeyMissing,
      hint: GENERATIONS_MESSAGES.apiKeyMissingDetails,
    },
    'api-key-invalid': {
      message: 'API-ключ Comfy неверный или отозван',
      hint: `Проверьте COMFYUI_API_KEY в .env и перезапустите бэкенд. ${COMFY_KEY_HINT}`,
    },
    'insufficient-credits': {
      message: 'На аккаунте Comfy закончились кредиты',
      hint: 'Пополните баланс на platform.comfy.org и запустите генерацию снова',
    },
    'subscription-inactive': {
      message: 'Подписка Comfy Cloud неактивна',
      hint: 'Продлите подписку на comfy.org',
    },
    'account-problem': {
      message: 'Проблема с аккаунтом Comfy',
      hint: 'Напишите в поддержку: support@comfy.org',
    },
    'rate-limited': {
      message: 'Comfy временно ограничил число запросов',
      hint: 'Подождите немного и запустите снова',
    },
    'cloud-unavailable': {
      message: 'Comfy Cloud недоступен',
      hint: 'Проверьте интернет и попробуйте позже',
    },
    'request-failed': { message: 'Сбой запроса к ComfyUI' },
    'workflow-rejected': { message: 'ComfyUI отклонил workflow' },
    'execution-failed': { message: 'Workflow завершился с ошибкой' },
    timeout: {
      message: 'ComfyUI не успел выполнить workflow',
      hint: 'Задача могла застрять в очереди ComfyUI',
    },
    'empty-result': { message: 'ComfyUI не вернул изображение' },
  };
