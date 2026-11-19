import { describe, expect, it } from 'vitest';
import { parseStoredInput, rerunOf } from '~/modules/generations/domain/rules/stored-input.rule';

describe('parseStoredInput', () => {
  it('Должен приводить перезапуск одной задачи, записанный раньше, к списку задач', () => {
    const input = parseStoredInput(
      JSON.stringify({ rerun: { jobId: 'job-id', itemIndex: 2, taskIndex: 1 }, prompt: 'p' }),
    );

    expect(input).toEqual({
      rerun: { jobId: 'job-id', tasks: [{ itemIndex: 2, taskIndex: 1 }] },
      prompt: 'p',
    });
    expect(rerunOf(input)).toEqual({ jobId: 'job-id', itemIndexes: [2] });
  });

  it('Должен оставлять как есть обычный вход и перезапуск со списком задач', () => {
    const covers = { setId: 'set-id', prompt: 'p' };
    const rerun = {
      rerun: { jobId: 'job-id', tasks: [{ itemIndex: 0, taskIndex: 0 }] },
      prompt: 'p',
    };

    expect(parseStoredInput(JSON.stringify(covers))).toEqual(covers);
    expect(parseStoredInput(JSON.stringify(rerun))).toEqual(rerun);
  });
});
