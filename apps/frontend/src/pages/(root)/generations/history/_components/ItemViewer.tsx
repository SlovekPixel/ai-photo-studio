import ArrowRightOutlined from '@ant-design/icons/es/icons/ArrowRightOutlined';
import { Alert, Col, Empty, Flex, Row, Tag, Typography } from 'antd';
import { GENERATION_INPUT_TITLES } from 'constants/generations';
import type { GenerationJobType, GenerationSourceType } from 'types/generations';
import { ITEM_STATUS_META } from '../../_constants';
import { type NumberedItemType, toResultPath, toSourcePath } from '../_helpers/historyItems';
import { AuthImage } from './AuthImage';

interface ItemViewerProps {
  job: GenerationJobType;
  item: NumberedItemType;
}

const STAGE_HEIGHT = 360;

/** Подпись исходника: имя фото и набор или поле формы и имя файла у пользователя. */
const SourceCaption = ({
  job,
  source,
}: {
  job: GenerationJobType;
  source: GenerationSourceType;
}) =>
  source.kind === 'photo' ? (
    <>
      <Typography.Text strong ellipsis={{ tooltip: source.name }}>
        {source.name}
      </Typography.Text>
      <Typography.Text type="secondary">набор «{source.setName}»</Typography.Text>
    </>
  ) : (
    <>
      <Typography.Text strong>{GENERATION_INPUT_TITLES[source.field]}</Typography.Text>
      <Typography.Text type="secondary" ellipsis>
        {job.inputs.find(({ field }) => field === source.field)?.name ?? ''}
      </Typography.Text>
    </>
  );

const sourceAlt = (source: GenerationSourceType) =>
  source.kind === 'photo' ? source.name : GENERATION_INPUT_TITLES[source.field];

/** Что вместо результата: ещё не готов, не получился или не запускался. */
const NoResult = ({ item }: { item: NumberedItemType }) => {
  if (item.status === 'failed' && item.error)
    return (
      <Alert
        type="error"
        showIcon
        title={item.error.message}
        description={
          item.error.details ? (
            <span style={{ whiteSpace: 'pre-wrap' }}>{item.error.details}</span>
          ) : undefined
        }
      />
    );
  if (item.status === 'skipped')
    return <Empty description="Не запускалась: генерацию остановили или она прервалась" />;
  if (item.status === 'done') return <Empty description="Файл результата не записан в историю" />;

  return (
    <Empty
      description={
        <>
          Ещё не готово:{' '}
          <Tag color={ITEM_STATUS_META[item.status].color}>
            {ITEM_STATUS_META[item.status].label}
          </Tag>
        </>
      }
    />
  );
};

/** Одна задача: что ушло на вход (фото, изображения формы, промпт) → что получилось. */
export const ItemViewer = ({ job, item }: ItemViewerProps) => {
  const prompt = item.prompt ?? job.prompt;
  const fileId = item.result?.fileId;

  return (
    <Row gutter={[24, 24]} align="stretch">
      <Col xs={24} lg={11}>
        <Flex vertical gap="small" role="group" aria-label="Вход">
          <Typography.Title level={5} style={{ margin: 0 }}>
            Вход
          </Typography.Title>
          <Flex gap="middle">
            {item.sources.map((source) => (
              <Flex
                key={source.kind === 'photo' ? source.photoId : source.field}
                vertical
                gap={4}
                style={{ flex: 1, minWidth: 0 }}
              >
                <AuthImage
                  path={toSourcePath(job.id, source)}
                  alt={sourceAlt(source)}
                  height={item.sources.length > 1 ? STAGE_HEIGHT / 1.5 : STAGE_HEIGHT}
                  missingText={
                    source.kind === 'photo'
                      ? 'Фото удалено вместе с набором'
                      : 'Изображения уже нет'
                  }
                />
                <SourceCaption job={job} source={source} />
              </Flex>
            ))}
          </Flex>
          {prompt ? (
            <>
              <Typography.Text type="secondary">
                {item.prompt ? 'Промпт этой задачи' : 'Промпт'}
              </Typography.Text>
              <Typography.Paragraph
                copyable
                ellipsis={{ rows: 6, expandable: 'collapsible' }}
                style={{ marginBottom: 0, whiteSpace: 'pre-wrap' }}
              >
                {prompt}
              </Typography.Paragraph>
            </>
          ) : null}
          {job.width !== null ? (
            <Typography.Text type="secondary">Ширина не меньше {job.width} px</Typography.Text>
          ) : null}
        </Flex>
      </Col>

      <Col xs={0} lg={2}>
        <Flex align="center" justify="center" style={{ height: '100%' }}>
          <ArrowRightOutlined style={{ fontSize: 28 }} aria-hidden />
        </Flex>
      </Col>

      <Col xs={24} lg={11}>
        <Flex vertical gap="small" role="group" aria-label="Результат">
          <Typography.Title level={5} style={{ margin: 0 }}>
            Результат
          </Typography.Title>
          {fileId ? (
            <>
              <AuthImage
                path={toResultPath(job, fileId)}
                alt={item.result!.name}
                height={STAGE_HEIGHT}
                missingText="Результат удалён вместе с набором"
              />
              <Typography.Text strong ellipsis={{ tooltip: item.result!.name }}>
                {item.result!.name}
              </Typography.Text>
            </>
          ) : (
            <NoResult item={item} />
          )}
        </Flex>
      </Col>
    </Row>
  );
};
