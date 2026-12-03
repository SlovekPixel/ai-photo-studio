import ThunderboltOutlined from '@ant-design/icons/es/icons/ThunderboltOutlined';
import { Button, Card, Col, Flex, Row } from 'antd';
import { useOutletContext } from 'react-router';
import { PhotoPicker } from '~/components/photos/PhotoPicker';
import { LogoPhotoSelectionInfo } from './_components/LogoPhotoSelectionInfo';
import { SamplePreview } from './_components/SamplePreview';
import { logoSelectionError } from './_helpers/logoSelection';
import { useLogoPhotoSelection } from './_hooks/useLogoPhotoSelection';
import type { LogoWorkspaceContextType } from './_page';

const LogoRoute = () => {
  const { generating, generate } = useOutletContext<LogoWorkspaceContextType>();
  const { selection, checking, choose, clear } = useLogoPhotoSelection();
  const selectionError = selection ? logoSelectionError(selection) : null;
  const canGenerate =
    !generating && !checking && selection && selection.files.length > 0 && !selectionError;

  const handleGenerate = async () => {
    if (!canGenerate) return;
    if (await generate(selection.files, [...selection.skipped, ...selection.invalidPhotos]))
      clear();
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
            <PhotoPicker disabled={generating} onChange={choose} />
            <LogoPhotoSelectionInfo selection={selection} checking={checking} />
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
