import { Card } from 'antd';
import { useOutletContext } from 'react-router';
import { SvgLogoForm } from '../_components/SvgLogoForm';
import type { LogoWorkspaceContextType } from '../_page';

const SvgRoute = () => {
  const { generating, generate } = useOutletContext<LogoWorkspaceContextType>();

  return (
    <Card title="SVG и фото для обработки">
      <SvgLogoForm generating={generating} onGenerate={generate} />
    </Card>
  );
};

export default SvgRoute;
