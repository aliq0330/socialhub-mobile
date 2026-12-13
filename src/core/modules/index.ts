export { applyModuleOverrides, resetModulesToDefaults, setModuleEnabled } from './actions';
export {
  useContributions,
  useIsModuleAvailable,
  useModuleRegistryVersion,
  useModuleStates,
  type ModuleState,
} from './hooks';
export { moduleRegistry } from './instance';
export { moduleDescription, moduleName } from './labels';
export { ModuleGate, withModuleGate, withSectionGate } from './ModuleGate';
export { ModuleRegistry } from './registry';
export type * from './types';
