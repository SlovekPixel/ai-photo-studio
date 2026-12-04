import { HttpStatus, type HttpException } from '@nestjs/common';
import type { FunnelAdaptiveGenerationType } from 'types/generations';
import { describe, expect, it } from 'vitest';
import { storedImagesOf } from '~/modules/generations/domain/rules/stored-input.rule';
import {
  createGenerationsKit,
  MARIA,
  PNG_BYTES,
  photoIdOf,
  SET_IDS,
  uploadedPng,
} from '~/modules/generations/specs/generations-test-kit';

const catchError = (promise: Promise<unknown>) =>
  promise.then(
    () => {
      throw new Error('Ожидалась ошибка');
    },
    (error: unknown) => error as HttpException,
  );

/** Набор фото товара и набор обложек WB, как их отбирают в галерее. */
const setup = async () => {
  const kit = await createGenerationsKit();
  kit.addSet(SET_IDS.photos, 'Осень', 'a.png', 'b.png', 'c.png');
  kit.addSet(SET_IDS.refs, 'Обложки', 'cover.png');
  kit.markAsWbSet(SET_IDS.refs);

  return kit;
};

describe('Отобранные в галерее фото', () => {
  it('Должен генерировать только по отобранным фото набора, в порядке набора', async () => {
    const kit = await setup();

    const job = await kit.run(MARIA, 'gpt-covers', {
      setId: SET_IDS.photos,
      photoIds: [photoIdOf('Осень', 'c.png'), photoIdOf('Осень', 'a.png')],
      prompt: 'Обложка',
      baseImage: uploadedPng(),
    });

    expect(job.items.map(({ label }) => label)).toEqual(['a.png', 'c.png']);
    expect(kit.saved.map(({ name }) => name).sort()).toEqual(['a.png', 'c.png']);
    // отбор — во входе: и при запуске из очереди, и при перезапуске берётся он же
    expect(job.input).toMatchObject({
      photoIds: [photoIdOf('Осень', 'c.png'), photoIdOf('Осень', 'a.png')],
    });
  });

  it('Должен брать отбор и во втором наборе адаптива, и в апскейле', async () => {
    const kit = await setup();

    const adaptive = await kit.run(MARIA, 'gpt-funnel-adaptive', {
      firstSetId: SET_IDS.refs,
      firstPhotoIds: [photoIdOf('Обложки', 'cover.png')],
      secondSetId: SET_IDS.photos,
      secondPhotoIds: [photoIdOf('Осень', 'a.png'), photoIdOf('Осень', 'c.png')],
      prompt: 'Адаптив',
    });
    expect(adaptive.items.map(({ label }) => label)).toEqual([
      'cover.png + a.png',
      'cover.png + c.png',
    ]);

    const upscale = await kit.run(MARIA, 'seedvr2-upscale', {
      setId: SET_IDS.photos,
      photoIds: [photoIdOf('Осень', 'b.png')],
      width: 3000,
    });
    expect(upscale.items.map(({ label }) => label)).toEqual(['b.png']);
  });

  it('Должен объяснять, что отобранных фото больше нет в наборе', async () => {
    const kit = await setup();

    const error = await catchError(
      kit.startGeneration.execute(MARIA, 'seedvr2-upscale', {
        setId: SET_IDS.photos,
        photoIds: ['0b9d6a3e-6f3c-4a59-9a8f-0000000000aa'],
        width: 3000,
      }),
    );

    expect(error.getStatus()).toBe(HttpStatus.BAD_REQUEST);
    expect(error.message).toBe('Отобранных фото больше нет в наборе');
  });

  it('Должен использовать две подборки из разных папок в обоих режимах адаптива', async () => {
    const kit = await setup();
    const wb = 'wb-second';
    const product = 'product-second';
    kit.addSet(wb, 'Слайды', 'slide.png');
    kit.markAsWbSet(wb);
    kit.addSet(product, 'Лето', 'summer.png');
    const input = {
      firstSetId: SET_IDS.refs,
      firstSourcePhotoIds: [photoIdOf('Обложки', 'cover.png'), photoIdOf('Слайды', 'slide.png')],
      secondSetId: SET_IDS.photos,
      secondSourcePhotoIds: [photoIdOf('Осень', 'a.png'), photoIdOf('Лето', 'summer.png')],
      prompt: 'Адаптив',
    };
    const gpt = await kit.run(MARIA, 'gpt-funnel-adaptive', input);
    const nbp = await kit.run(MARIA, 'nbp-funnel-adaptive', input);

    for (const job of [gpt, nbp]) {
      expect(job.items.map(({ label }) => label)).toEqual([
        'cover.png + a.png',
        'cover.png + summer.png',
        'slide.png + a.png',
        'slide.png + summer.png',
      ]);
      expect(job.items[0]!.sources).toMatchObject([
        { setId: SET_IDS.refs },
        { setId: SET_IDS.photos },
      ]);
      expect(job.items[3]!.sources).toMatchObject([{ setId: wb }, { setId: product }]);
    }
    expect(gpt.resultsSet.id).toBe(SET_IDS.refs);
    expect(nbp.resultsSet.id).toBe(SET_IDS.photos);
    expect(
      kit.saveResultFile.execute.mock.calls
        .slice(0, 4)
        .map((args) => args[4])
        .sort(),
    ).toEqual([
      'Исходные фото товара/Поло/Лето',
      'Исходные фото товара/Поло/Лето',
      'Исходные фото товара/Поло/Осень',
      'Исходные фото товара/Поло/Осень',
    ]);
  });

  it('Отклоняет неверный раздел у папки и у отдельных фото адаптива', async () => {
    const kit = await setup();
    const cases: { input: FunnelAdaptiveGenerationType; message: string }[] = [
      {
        input: { firstSetId: SET_IDS.photos, secondSetId: SET_IDS.photos, prompt: 'Адаптив' },
        message: '«Набор 1»',
      },
      {
        input: {
          firstSetId: SET_IDS.refs,
          secondSetId: SET_IDS.photos,
          secondSourcePhotoIds: [photoIdOf('Обложки', 'cover.png'), photoIdOf('Осень', 'a.png')],
          prompt: 'Адаптив',
        },
        message: '«Набор 2»',
      },
    ];
    for (const { input, message } of cases) {
      const error = await catchError(
        kit.startGeneration.execute(MARIA, 'gpt-funnel-adaptive', input),
      );
      expect(error.getStatus()).toBe(HttpStatus.BAD_REQUEST);
      expect(error.message).toContain(message);
    }
  });

  it('Должен отклонять новый запуск с фото из двух разделов в одной подборке', async () => {
    const kit = await setup();
    kit.markAsWbSet(SET_IDS.refs);

    const error = await catchError(
      kit.startGeneration.execute(MARIA, 'seedvr2-upscale', {
        setId: SET_IDS.photos,
        sourcePhotoIds: [photoIdOf('Обложки', 'cover.png'), photoIdOf('Осень', 'a.png')],
        width: 3000,
      }),
    );

    expect(error.getStatus()).toBe(HttpStatus.BAD_REQUEST);
    expect(error.message).toBe('Нельзя смешивать фото из разных разделов в одной подборке');
  });

  it('Должен брать базовое изображение из галереи — копией у генерации, как загруженное', async () => {
    const kit = await setup();

    const job = await kit.run(MARIA, 'nbp-covers', {
      setId: SET_IDS.photos,
      baseImagePhotoId: photoIdOf('Обложки', 'cover.png'),
      prompt: 'Обложка',
    });

    const [base] = storedImagesOf(job.input);
    expect(base).toMatchObject({
      field: 'baseImage',
      image: { originalName: 'cover.png', mimeType: 'image/png', size: PNG_BYTES.length },
    });
    expect(base!.image.key).toMatch(new RegExp(`^generations/${job.id}/input_.+\\.png$`));
    // копия, а не ссылка на галерею: удаление фото из набора историю не заденет
    expect(kit.storage.objects.get(base!.image.key)?.data).toEqual(PNG_BYTES);
    expect(kit.storage.objects.has('upload/Обложки/cover.png')).toBe(true);
    expect(job.status).toBe('completed');
  });

  it('Должен брать изображения воронки из галереи и объяснять, что фото уже удалили', async () => {
    const kit = await setup();

    const job = await kit.run(MARIA, 'nbp-funnel', {
      setId: SET_IDS.photos,
      prompts: 'один',
      image1PhotoId: photoIdOf('Обложки', 'cover.png'),
      image2PhotoId: photoIdOf('Осень', 'a.png'),
    });
    expect(
      storedImagesOf(job.input).map(({ field, image }) => [field, image.originalName]),
    ).toEqual([
      ['firstImage', 'cover.png'],
      ['secondImage', 'a.png'],
    ]);

    const gone = await catchError(
      kit.startGeneration.execute(MARIA, 'nbp-funnel', {
        setId: SET_IDS.photos,
        prompts: 'один',
        image1PhotoId: '0b9d6a3e-6f3c-4a59-9a8f-0000000000aa',
      }),
    );
    expect(gone.getStatus()).toBe(HttpStatus.BAD_REQUEST);
    expect(gone.message).toBe('Изображения из галереи больше нет');
  });
});
