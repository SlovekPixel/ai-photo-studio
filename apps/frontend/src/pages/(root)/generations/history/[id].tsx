import { useParams } from '~/router/router';
import { GenerationJobPage } from './_jobPage';

/** Генерация из истории: что было на входе каждой задачи и что получилось. */
const HistoryJobPage = () => {
  const { id } = useParams('/generations/history/:id');
  return <GenerationJobPage id={id} />;
};

export default HistoryJobPage;
