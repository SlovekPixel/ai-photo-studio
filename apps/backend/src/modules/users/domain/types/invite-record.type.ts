/**
 * Ссылка-приглашение. Ник и описание задаёт администратор, пароль придумывает сам пользователь.
 * Сам токен ссылки сюда не входит: это секрет, хранилище держит только его хэш.
 */
export interface InviteRecordType {
  login: string;
  description: string;
  createdAt: Date;
  expiresAt: Date;
}
