import { describe, expect, it } from 'vitest';
import {
  chunks,
  range,
  splitPrompts,
  toPromptLabel,
} from '~/modules/generations/domain/rules/batching.rule';

describe('batching.rule', () => {
  it('Должен делить задачи на пакеты по 4, последний — неполный', () => {
    expect(chunks(range(6), 4)).toEqual([
      [0, 1, 2, 3],
      [4, 5],
    ]);
    expect(chunks([], 4)).toEqual([]);
  });

  it('Должен делить промпты по пустой строке, как Python-версия, и отбрасывать пустые', () => {
    const text = 'Первый\n\n  \n\nВторой,\nв две строки\n\n\n   Третий  \n\n';

    expect(splitPrompts(text)).toEqual(['Первый', 'Второй,\nв две строки', 'Третий']);
    expect(splitPrompts('  \n\n ')).toEqual([]);
  });

  it('Должен подписывать задачу-промпт одной строкой не длиннее 80 символов', () => {
    expect(toPromptLabel('Сделай\nфон  белым')).toBe('Сделай фон белым');

    const label = toPromptLabel('а'.repeat(200));
    expect(label).toHaveLength(80);
    expect(label.endsWith('…')).toBe(true);
  });
});
