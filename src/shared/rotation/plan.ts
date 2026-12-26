import type { Step } from './types';

/** Reads a plan written as text: GCDs split by commas or lines, each with the abilities after it. */
export const readPlan = (text: string): Step[] => text.trim().split(/\s*,\s*|\s*\n\s*/).filter(Boolean).map((x) => { const [g, ...o] = x.split(/\s+/); return { g: g!, o }; });
