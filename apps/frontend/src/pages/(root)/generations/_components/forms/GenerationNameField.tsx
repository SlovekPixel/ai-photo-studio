import { Form, Input } from 'antd';
import { GENERATION_NAME_MAX_LENGTH } from 'constants/generations';
import { generationNameRules } from '../../_constants';

/** Своё название генерации — по нему её узнают в истории и в галерее, им же назван архив результатов. */
export const GenerationNameField = () => (
  <Form.Item name="name" label="Название" rules={generationNameRules}>
    <Input
      maxLength={GENERATION_NAME_MAX_LENGTH}
      autoComplete="off"
      placeholder="тест гипотезы 1"
    />
  </Form.Item>
);
