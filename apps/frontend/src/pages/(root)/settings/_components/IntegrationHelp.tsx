import type { IntegrationName } from 'constants/settings';

const List = ({ children }: { children: React.ReactNode }) => (
  <ol style={{ margin: 0, paddingInlineStart: 20 }}>{children}</ol>
);

/** Где взять ключ — подсказка у знака вопроса рядом с полем. */
export const IntegrationHelp = ({ name }: { name: IntegrationName }) =>
  name === 'comfyui' ? (
    <List>
      <li>Войдите на platform.comfy.org под аккаунтом компании.</li>
      <li>
        Откройте platform.comfy.org/profile/api-keys и создайте ключ. Он показывается один раз —
        скопируйте его сюда.
      </li>
      <li>Кредиты и подписка Comfy Cloud должны быть на том же аккаунте.</li>
    </List>
  ) : (
    <List>
      <li>
        Войдите в аккаунт владельца Диска и создайте приложение «Для доступа к API или отладки».
        Укажите название и контактную почту.{' '}
        <a href="https://oauth.yandex.ru/client/new/" target="_blank" rel="noreferrer">
          Создать приложение
        </a>
      </li>
      <li>
        В доступах выберите «Чтение всего Диска» (cloud_api:disk.read) и «Запись в любом месте на
        Диске» (cloud_api:disk.write). Скопируйте ClientID созданного приложения.
      </li>
      <li>
        Подставьте свой ClientID в адрес{' '}
        <code>https://oauth.yandex.ru/authorize?response_type=token&amp;client_id=CLIENT_ID</code>.
        Откройте его под тем же аккаунтом и подтвердите доступ.
      </li>
      <li>
        Скопируйте значение access_token в «Настройки» и сохраните. Срок действия указан в
        expires_in в секундах. Когда токен истечёт, получите новый.{' '}
        <a
          href="https://yandex.ru/dev/yandex-360/disk/rest/ru/concepts/quickstart"
          target="_blank"
          rel="noreferrer"
        >
          Инструкция Яндекса
        </a>
      </li>
    </List>
  );
