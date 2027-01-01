// The four heroes. A leaf module: progress.ts re-exports these, and catalog.ts and events.ts import them
// here so that progress.ts can depend on event rules without a runtime import cycle.
export const roles=['knight','mage','rogue','barbarian'] as const
export type Role=typeof roles[number]
