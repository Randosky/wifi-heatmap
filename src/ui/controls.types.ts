import type { ReactNode } from 'react';
import type {
  Project,
  Settings,
  Plan,
  Series,
  MapResult,
  Filter,
  Page,
} from '../domain/model.types';

export type ChoiceProps<T extends string> = {
  items: T[];
  active: T;
  select: (value: T) => void;
};
export type NavigationProps = ChoiceProps<Page> & { more: Page[] };
export type PanelProps = { children: ReactNode };
export type EditorProps = {
  plan: Plan;
  change: (plan: Plan) => void;
  run: (task: () => Promise<void>) => void;
};
export type AnalysisProps = {
  series: Series;
  map: MapResult;
  filter: Filter;
  setFilter: (filter: Filter) => void;
  opacity: number;
  run: (task: () => Promise<void>) => void;
  page: Page;
};
export type SurveyProps = {
  project: Project;
  settings: Settings;
  save: (series: Series) => void;
  exit: () => void;
  full: boolean;
  setFull: (value: boolean) => void;
};
