import { Flex, Modal, Spin } from 'antd';
import { useMemo } from 'react';
import { PhotoGrid } from '~/components/photos/PhotoGrid';
import { SelectionBar } from '~/components/photos/SelectionBar';
import { usePhotoSelection } from '~/hooks/usePhotoSelection';
import { useRunArchiveDownload } from '~/hooks/useRunArchiveDownload';
import { createRunArchiveTicket } from '../_api';
import { jobTitleOf, resultPhotosOf, toResultPath } from '../_helpers/jobResults';
import { loadFileQuietly } from '../_helpers/loadFileQuietly';
import { useJobProgress } from '../_hooks/useJobProgress';

interface GenerationResultsModalProps {
  /** Чьи результаты показать; null — окно закрыто. */
  jobId: string | null;
  onClose: () => void;
}

const NO_RESULTS = 'Результатов пока нет';

/**
 * Результаты генерации — все сразу, крупной сеткой. Идущая генерация дополняется на глазах.
 * Выбранные галочкой скачиваются одним архивом или выгружаются на Яндекс Диск.
 */
export const GenerationResultsModal = ({ jobId, onClose }: GenerationResultsModalProps) => {
  const { job } = useJobProgress(jobId);
  const results = useMemo(() => (job ? resultPhotosOf(job) : []), [job]);
  const selection = usePhotoSelection(jobId, results);
  const archive = useRunArchiveDownload(createRunArchiveTicket);

  return (
    <Modal
      title={job ? jobTitleOf(job) : 'Генерация'}
      open={jobId !== null}
      footer={null}
      width="min(1600px, 96vw)"
      onCancel={onClose}
      destroyOnHidden
    >
      {job ? (
        <Flex vertical gap="small">
          {results.length > 0 ? (
            <SelectionBar
              total={results.length}
              selectedCount={selection.selected.length}
              onSelectAll={selection.selectAll}
              onClear={selection.clear}
              onDownload={() =>
                archive.download(
                  job.results.setId,
                  job.results.runId,
                  selection.selected.map(({ id }) => id),
                )
              }
              downloading={archive.downloading}
              diskUpload={{
                setId: job.results.setId,
                runId: job.results.runId,
                fileIds: selection.selected.map(({ id }) => id),
                defaultFolder: jobTitleOf(job),
              }}
            />
          ) : null}
          <PhotoGrid
            photos={results}
            pathOf={(photo) => toResultPath(job, photo.id)}
            loadFile={loadFileQuietly}
            selection={selection}
            showNames={false}
            emptyText={NO_RESULTS}
          />
        </Flex>
      ) : (
        <Flex justify="center">
          <Spin />
        </Flex>
      )}
    </Modal>
  );
};
