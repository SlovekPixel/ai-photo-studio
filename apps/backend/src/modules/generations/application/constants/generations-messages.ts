import type { ComfyErrorCodeType } from '~/modules/generations/domain/errors/comfy.error';

export const GENERATIONS_MESSAGES = {
  apiKeyMissing: 'Не задан ключ ComfyUI',
  apiKeyMissingDetails: 'Генерация недоступна, пока администратор не задаст ключ в «Настройках»',
  apiKeyRejectedDetails: 'Ключ не сохранён — проверьте, что скопировали его целиком',
  keyCheckFailedDetails: 'Ключ не сохранён — попробуйте ещё раз позже',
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
  pickedPhotosGone: 'Отобранных фото больше нет в наборе',
  mixedPhotosGone: 'Некоторые фото из подборки больше недоступны. Обновите выбор в библиотеке',
  conflictingPhotoSections: 'Нельзя смешивать фото из разных разделов в одной подборке',
  conflictingPhotoFilters: 'Выберите один способ отбора исходных фото',
  galleryImageGone: 'Изображения из галереи больше нет',
  galleryImageGoneDetails: 'Его удалили — выберите другое',

  // перезапуск задачи с другим промптом
  notRerunManager: 'Перезапускать задачи генерации может её автор или администратор',
  rerunJobActive: 'Генерация ещё не закончилась',
  rerunJobActiveDetails: 'Перезапускать её задачи можно, когда она закончится',
  rerunNoPrompt: 'У этого сценария нет промпта — перезапускать с другим нечего',
  rerunItemNotFound: 'Такой задачи у генерации нет',
  rerunNoSources: 'У задачи не записан вход',
  rerunNoSourcesDetails: 'Генерация записана до появления истории — перезапустите её целиком',
  rerunSourceJobGone: 'Генерация, задачу которой перезапускают, удалена',
  rerunSourceJobGoneDetails: 'Вместе с ней удалена и её папка с результатами',
  rerunPhotoGone: (name: string, setName: string) =>
    `Фото «${name}» больше нет в наборе «${setName}»`,
  rerunInputGone: 'Изображения из формы исходной генерации больше нет',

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
      hint: 'Администратор может заменить ключ в «Настройках». Ключ создаётся на platform.comfy.org',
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
