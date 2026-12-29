import type { Project } from '../domain/model.types';

export type ProjectsProps = {
  projects: Project[];
  create: (name: string) => void;
  open: (project: Project) => void;
  restore: () => void;
};
