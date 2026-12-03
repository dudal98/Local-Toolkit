import type { ComponentType, LazyExoticComponent } from 'react';

export type ToolCategoryId =
  | 'images'
  | 'pdf'
  | 'media'
  | 'data'
  | 'dev'
  | 'text'
  | 'design'
  | 'security'
  | 'files'
  | 'utilities'
  | 'business'
  | 'social';

export interface ToolCategory {
  id: ToolCategoryId;
  label: string;
  description: string;
}

export interface ToolDefinition {
  id: string;
  name: string;
  description: string;
  category: ToolCategoryId;
  keywords: string[];
  component: LazyExoticComponent<ComponentType>;
}
