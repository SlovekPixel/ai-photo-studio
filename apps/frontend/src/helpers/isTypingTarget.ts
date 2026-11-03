/** Стрелки в полях ввода и в поиске принадлежат им самим — листать по ним нельзя. */
export const isTypingTarget = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));

const CONTROL_SELECTOR =
  'button, a[href], input, select, textarea, [role="button"], [role="checkbox"]';

/** Пробел и Enter на кнопке или флажке нажимают их самих — своё действие на эти клавиши здесь не вешаем. */
export const isControlTarget = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || target.closest(CONTROL_SELECTOR) !== null);
