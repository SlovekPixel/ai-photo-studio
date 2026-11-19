import { Flex, Progress, Typography } from 'antd';
import type { DiskUploadType } from 'types/yandex-disk';
import { isUploadActive } from '~/stores/diskUploadsStore';

interface DiskUploadDescriptionProps {
  upload: DiskUploadType;
}

const FolderLink = ({ upload }: DiskUploadDescriptionProps) => (
  <Typography.Link href={upload.url} target="_blank" rel="noreferrer">
    {upload.path}
  </Typography.Link>
);

const Failures = ({ upload }: DiskUploadDescriptionProps) =>
  upload.failed > 0 ? (
    <Flex vertical>
      <Typography.Text>Не выгружено: {upload.failed}</Typography.Text>
      {upload.failures.map(({ name, message }, index) => (
        <Typography.Text key={index} type="secondary">
          {name ? `${name} — ${message}` : message}
        </Typography.Text>
      ))}
    </Flex>
  ) : null;

/** Текст уведомления о выгрузке: ход, пока идёт; итог — со ссылкой на папку и тем, что не выгрузилось. */
export const DiskUploadDescription = ({ upload }: DiskUploadDescriptionProps) => {
  const progress = `Выгружено ${upload.uploaded} из ${upload.total}`;

  if (isUploadActive(upload))
    return (
      <Flex vertical gap={4}>
        <FolderLink upload={upload} />
        <Progress
          percent={upload.total > 0 ? ((upload.uploaded + upload.failed) / upload.total) * 100 : 0}
          status="active"
          showInfo={false}
          size="small"
        />
        <Typography.Text type="secondary">
          {upload.status === 'queued' ? 'В очереди' : progress}
        </Typography.Text>
      </Flex>
    );

  if (upload.status === 'failed')
    return (
      <Flex vertical gap={4}>
        {upload.error?.details ? (
          <Typography.Text style={{ whiteSpace: 'pre-wrap' }}>
            {upload.error.details}
          </Typography.Text>
        ) : null}
        <Typography.Text type="secondary">{progress}</Typography.Text>
        {upload.uploaded > 0 ? <FolderLink upload={upload} /> : null}
        <Failures upload={upload} />
      </Flex>
    );

  return (
    <Flex vertical gap={4}>
      <FolderLink upload={upload} />
      <Failures upload={upload} />
    </Flex>
  );
};
