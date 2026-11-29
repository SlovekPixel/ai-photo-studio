import ThunderboltOutlined from '@ant-design/icons/es/icons/ThunderboltOutlined';
import { Button, Card, Col, Flex, Row, Typography } from 'antd';
import { useState } from 'react';
import { useOutletContext } from 'react-router';
import { PhotoPicker } from '~/components/photos/PhotoPicker';
import { SamplePreview } from './_components/SamplePreview';
import {
  describeLogoSelection,
  type LogoSelectionType,
  logoSelectionError,
  toLogoSelection,
} from './_helpers/logoSelection';
import type { LogoWorkspaceContextType } from './_page';

const LogoRoute = () => {
  const { generating, generate } = useOutletContext<LogoWorkspaceContextType>();
  const [selection, setSelection] = useState<LogoSelectionType | null>(null);
  const selectionError = selection ? logoSelectionError(selection) : null;
  const canGenerate =
    !generating && selection !== null && selection.files.length > 0 && !selectionError;

  const handleGenerate = async () => {
    if (!canGenerate) return;
    if (await generate(selection.files, selection.skipped)) setSelection(null);
  };

  return (
    <Row gutter={[24, 24]}>
      <Col xs={24} xl={12}>
        <Card title="1. Пример фото">
          <SamplePreview />
        </Card>
      </Col>
      <Col xs={24} xl={12}>
        <Card title="2. Фото для обработки">
          <Flex vertical gap="middle" align="start">
            <PhotoPicker
              disabled={generating}
              onChange={(files) => setSelection(toLogoSelection(files))}
            />
            <Typography.Text type={selectionError ? 'danger' : 'secondary'}>
              {selection ? (selectionError ?? describeLogoSelection(selection)) : 'Фото не выбраны'}
            </Typography.Text>
            <Button
              type="primary"
              icon={<ThunderboltOutlined aria-hidden />}
              disabled={!canGenerate}
              onClick={() => void handleGenerate()}
            >
              Сгенерировать
            </Button>
          </Flex>
        </Card>
      </Col>
    </Row>
  );
};

export default LogoRoute;
