import { ModuleRegistry } from './registry';

/** The app-wide registry. Feature modules are registered into it by `bootstrap.ts`. */
export const moduleRegistry = new ModuleRegistry();
