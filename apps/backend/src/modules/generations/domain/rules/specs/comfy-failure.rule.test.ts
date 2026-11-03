import { describe, expect, it } from 'vitest';
import {
  classifyComfyFailure,
  describeExecutionError,
  extractExecutionError,
  extractPrimaryOutputFile,
} from '~/modules/generations/domain/rules/comfy-failure.rule';

describe('comfy-failure.rule', () => {
  describe('classifyComfyFailure', () => {
    it.each([
      // тексты API-узлов comfy.org (Gemini, GPT)
      [
        'Payment Required: Please add credits to your account to use this node.',
        'insufficient-credits',
      ],
      ['Unauthorized: Please login first to use this node.', 'api-key-invalid'],
      [
        'There is a problem with your account. Please contact support@comfy.org.',
        'account-problem',
      ],
      ['Rate Limit Exceeded: The server returned 429 after all retry attempts.', 'rate-limited'],
      // exception_type в Comfy Cloud
      ['InsufficientFundsError Not enough credits', 'insufficient-credits'],
      ['InactiveSubscriptionError', 'subscription-inactive'],
      ['Invalid API key', 'api-key-invalid'],
      ['torch.OutOfMemoryError: CUDA out of memory', 'execution-failed'],
    ])('«%s» → %s', (text, code) => {
      expect(classifyComfyFailure(text)).toBe(code);
    });
  });

  describe('extractExecutionError', () => {
    const error = {
      node_id: 87,
      node_type: 'GeminiImage2Node',
      exception_type: 'Exception',
      exception_message: 'Payment Required: Please add credits to your account to use this node.\n',
      traceback: ['…'],
    };

    it('Должен находить ошибку в status.messages истории задачи', () => {
      const job = {
        status: {
          status_str: 'error',
          messages: [
            ['execution_start', { prompt_id: 'p1' }],
            ['execution_error', error],
          ],
        },
      };

      expect(extractExecutionError(job)).toEqual({
        node_id: '87',
        node_type: 'GeminiImage2Node',
        exception_type: 'Exception',
        exception_message: error.exception_message,
      });
    });

    it('Должен брать отдельное поле execution_error и ничего не выдумывать без него', () => {
      expect(extractExecutionError({ execution_error: error })).toMatchObject({ node_id: '87' });
      expect(extractExecutionError({ status: { messages: [] } })).toBeNull();
      expect(extractExecutionError({})).toBeNull();
    });

    it('Должен описывать узел и исключение без трейсбека', () => {
      expect(
        describeExecutionError({
          node_id: '87',
          node_type: 'GeminiImage2Node',
          exception_type: 'Exception',
          exception_message: ' Payment Required \n',
        }),
      ).toBe('Узел 87 (GeminiImage2Node)\nException: Payment Required');
    });
  });

  describe('extractPrimaryOutputFile', () => {
    const file = { filename: 'out_00001_.png', subfolder: '', type: 'output' };

    it('Должен брать первый файл узла сохранения', () => {
      expect(
        extractPrimaryOutputFile(
          { outputs: { '11': { images: [file, { filename: 'second.png' }] } }, preview: null },
          '11',
        ),
      ).toEqual(file);
    });

    it('Должен падать на превью, если узел ничего не отдал, и возвращать null без превью', () => {
      expect(extractPrimaryOutputFile({ outputs: { '11': {} }, preview: file }, '11')).toEqual(
        file,
      );
      expect(extractPrimaryOutputFile({ outputs: {}, preview: null }, '11')).toBeNull();
    });
  });
});
