import { useSearchParams } from 'react-router';
import { GenerationPage } from './_page';
import { GenerationJobPage } from './history/_jobPage';

/** Апскейл (SeedVR2): пункт «Генерация изображений» в бургер-меню. */
const UpscalePage = () => {
  const [search] = useSearchParams();
  const resultId = search.get('result');

  return resultId ? (
    <GenerationJobPage key={resultId} id={resultId} upscale />
  ) : (
    <GenerationPage workflow="seedvr2-upscale" />
  );
};

export default UpscalePage;
