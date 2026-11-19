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
        Под аккаунтом Яндекса компании создайте приложение на oauth.yandex.ru/client/new: платформа
        «Веб-сервисы», Redirect URI — https://oauth.yandex.ru/verification_code.
      </li>
      <li>
        В доступах Яндекс Диска отметьте «Чтение всего Диска» и «Запись в любом месте на Диске».
      </li>
      <li>
        Откройте https://oauth.yandex.ru/authorize?response_type=token&amp;client_id=&lt;ClientID
        приложения&gt; и разрешите доступ — Яндекс покажет токен.
      </li>
      <li>Токен действует около года; потом получите новый так же.</li>
    </List>
  );
