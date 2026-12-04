import { Form, Modal, Radio, Select } from 'antd';
import type { GallerySectionName } from 'constants/gallery';
import {
  GENERATION_WORKFLOW_TITLES,
  GENERATION_WORKFLOWS,
  type GenerationWorkflowName,
} from 'constants/generations';
import {
  GENERATION_SLOTS,
  type GalleryPhotoRefType,
  type GenerationSlotName,
  type GenerationSlotType,
} from '~/helpers/generationDraft';
import { useNavigate } from '~/router/router';
import { applyGalleryPhotosToDraft } from '../../generations/_helpers/workflowDrafts';

interface SendToGenerationModalProps {
  open: boolean;
  photos: GalleryPhotoRefType[];
  section: GallerySectionName;
  onClose: () => void;
}

interface FormValuesType {
  workflow: GenerationWorkflowName;
  slot: GenerationSlotName;
}

const fits = (slot: GenerationSlotType, count: number, section: GallerySectionName) =>
  (!slot.section || slot.section === section) &&
  (slot.maxPhotos === undefined || count <= slot.maxPhotos);

const firstFittingSlot = (
  workflow: GenerationWorkflowName,
  count: number,
  section: GallerySectionName,
) => GENERATION_SLOTS[workflow].find((slot) => fits(slot, count, section))?.slot;

/**
 * Куда отправить выбранные фото: сценарий и поле его формы. Открывается страница сценария
 * с уже подставленными фото — остаётся заполнить остальное.
 */
export const SendToGenerationModal = ({
  open,
  photos,
  section,
  onClose,
}: SendToGenerationModalProps) => {
  const [form] = Form.useForm<FormValuesType>();
  const navigate = useNavigate();
  const workflow = Form.useWatch('workflow', form);
  const count = photos.length;

  const workflowOptions = GENERATION_WORKFLOWS.filter(
    (value) => GENERATION_SLOTS[value].length > 0,
  ).map((value) => ({
    value,
    label: GENERATION_WORKFLOW_TITLES[value],
    // столько фото не принимает ни одно поле сценария
    disabled: firstFittingSlot(value, count, section) === undefined,
  }));
  const initialWorkflow = workflowOptions.find(({ disabled }) => !disabled)?.value;
  const slots = workflow ? GENERATION_SLOTS[workflow] : [];

  // сменили сценарий — поле выбирается заново: у сценариев они разные
  const handleValuesChange = (changed: Partial<FormValuesType>) => {
    if (changed.workflow)
      form.setFieldValue('slot', firstFittingSlot(changed.workflow, count, section));
  };

  const handleFinish = ({ workflow: target, slot }: FormValuesType) => {
    const first = photos[0];
    if (
      !first ||
      !GENERATION_SLOTS[target].some((item) => item.slot === slot && fits(item, count, section))
    )
      return;

    applyGalleryPhotosToDraft({ workflow: target, slot, setId: first.setId, photos });
    navigate(`/generations/${target}`);
  };

  return (
    <Modal
      title="Отправить в генерацию"
      open={open}
      okText="Перейти"
      cancelText="Отмена"
      okButtonProps={{ htmlType: 'submit', form: 'send-to-generation' }}
      onCancel={onClose}
      destroyOnHidden
    >
      <Form<FormValuesType>
        form={form}
        id="send-to-generation"
        name="send-to-generation"
        layout="vertical"
        requiredMark={false}
        initialValues={{
          workflow: initialWorkflow,
          slot: initialWorkflow ? firstFittingSlot(initialWorkflow, count, section) : undefined,
        }}
        onValuesChange={handleValuesChange}
        onFinish={handleFinish}
      >
        <Form.Item
          name="workflow"
          label="Сценарий"
          rules={[{ required: true, message: 'Выберите сценарий' }]}
        >
          <Select options={workflowOptions} />
        </Form.Item>
        <Form.Item name="slot" label="Поле" rules={[{ required: true, message: 'Выберите поле' }]}>
          <Radio.Group
            options={slots.map((slot) => ({
              value: slot.slot,
              label: slot.maxPhotos ? `${slot.label} (до ${slot.maxPhotos})` : slot.label,
              disabled: !fits(slot, count, section),
            }))}
          />
        </Form.Item>
      </Form>
    </Modal>
  );
};
