import { PROMPTS_SEPARATOR } from 'constants/generations';

/** Делит список на части по size — как chunks() в Python-версии. */
export const chunks = <T>(list: readonly T[], size: number): T[][] =>
  Array.from({ length: Math.ceil(list.length / size) }, (_, index) =>
    list.slice(index * size, (index + 1) * size),
  );

/** Индексы 0..count-1: задачи генерации адресуются по ним. */
export const range = (count: number): number[] =>
  Array.from({ length: count }, (_, index) => index);

const PROMPT_LABEL_MAX_LENGTH = 80;

/** Подпись задачи-промпта: одной строкой и не длиннее 80 символов. */
export const toPromptLabel = (prompt: string): string => {
  const line = prompt.replace(/\s+/g, ' ').trim();

  return line.length > PROMPT_LABEL_MAX_LENGTH
    ? `${line.slice(0, PROMPT_LABEL_MAX_LENGTH - 1)}…`
    : line;
};

/** Промпты из одного поля: разделитель — пустая строка, пустые куски отбрасываются. */
export const splitPrompts = (text: string): string[] =>
  text
    .split(PROMPTS_SEPARATOR)
    .map((part) => part.trim())
    .filter(Boolean);
