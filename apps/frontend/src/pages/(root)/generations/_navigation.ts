import {
  COVERS_WORKFLOWS,
  FUNNEL_ADAPTIVE_WORKFLOWS,
  GENERATION_WORKFLOW_TITLES,
  type GenerationWorkflowName,
} from 'constants/generations';

interface GenerationSectionType {
  title: string;
  workflows: readonly [GenerationWorkflowName, ...GenerationWorkflowName[]];
}

export const GENERATION_SECTIONS: readonly GenerationSectionType[] = [
  { title: 'Обложки', workflows: COVERS_WORKFLOWS },
  { title: 'Адаптив воронки', workflows: FUNNEL_ADAPTIVE_WORKFLOWS },
  { title: 'Креативная воронка', workflows: ['nbp-funnel'] },
  { title: 'Апскейл', workflows: ['seedvr2-upscale'] },
];

export const generationSectionOf = (workflow: GenerationWorkflowName): GenerationSectionType =>
  GENERATION_SECTIONS.find(({ workflows }) => workflows.includes(workflow))!;

export const generationPageTitle = (workflow: GenerationWorkflowName) =>
  workflow === 'seedvr2-upscale'
    ? GENERATION_WORKFLOW_TITLES[workflow]
    : generationSectionOf(workflow).title;

export const generationPath = (workflow: GenerationWorkflowName) =>
  `/generations/${workflow}` as const;

const GENERATION_MENU_PATHS = new Map<string, string>(
  GENERATION_SECTIONS.flatMap(({ workflows: [first, ...others] }) =>
    others.map((workflow) => [generationPath(workflow), generationPath(first)] as const),
  ),
);

export const generationMenuPath = (pathname: string) =>
  GENERATION_MENU_PATHS.get(pathname) ?? pathname;

export const GENERATION_FAMILY_TITLES: Record<GenerationWorkflowName, string> = {
  'nbp-covers': 'Nano Banana',
  'nbp-funnel-adaptive': 'Nano Banana',
  'nbp-funnel': 'Nano Banana',
  'gpt-covers': 'GPT',
  'gpt-funnel-adaptive': 'GPT',
  'seedream-covers': 'Seedream',
  'seedream-funnel-adaptive': 'Seedream',
  'seedvr2-upscale': 'SeedVR2',
};
