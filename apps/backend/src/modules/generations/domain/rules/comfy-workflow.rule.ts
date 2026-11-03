import type { ComfyWorkflowType } from '~/modules/generations/domain/types/comfy.type';

/** В шаблонах NBP четыре одинаковые ветки — наследие пакетов по 4 из Python-версии. */
export const NBP_BRANCH_COUNT = 4;

/**
 * Ветка шаблона для задачи с этим номером: в Python-версии i-я картинка пакета шла по i-й ветке,
 * а пакеты начинались с кратных 4. Ветки почти одинаковы, но не совсем (в обложках у первой
 * aspect_ratio «auto», у остальных «3:4») — так картинка получает те же настройки, что и раньше.
 */
export const nbpBranchOf = (index: number): number => index % NBP_BRANCH_COUNT;

/** Шаблон не меняется: каждый запуск правит свою копию. */
export const cloneWorkflow = (template: ComfyWorkflowType): ComfyWorkflowType =>
  structuredClone(template);

export const setNodeInput = (
  workflow: ComfyWorkflowType,
  nodeId: string,
  input: string,
  value: unknown,
): void => {
  const node = workflow[nodeId];
  // ID узлов зашиты в код вместе с шаблоном — расхождение означает ошибку в шаблоне
  if (!node) throw new Error(`В шаблоне workflow нет узла ${nodeId}`);

  node.inputs[input] = value;
};

export const removeNodes = (workflow: ComfyWorkflowType, nodeIds: Iterable<string>): void => {
  for (const nodeId of nodeIds) delete workflow[nodeId];
};

/** Оставляет в workflow одну ветку: узлы остальных удаляются целиком. */
export const keepOnlyBranch = <T extends Record<string, string>>(
  workflow: ComfyWorkflowType,
  branches: readonly T[],
  branch: number,
): T => {
  const kept = branches[branch];
  if (!kept) throw new Error(`В шаблоне нет ветки ${branch}`);

  branches.forEach((other, index) => {
    if (index !== branch) removeNodes(workflow, Object.values(other));
  });

  return kept;
};
