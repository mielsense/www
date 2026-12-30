import { byId, type ProjectId } from '@/data/projects';

export const match = (param: string): param is ProjectId => param in byId;
