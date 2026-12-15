export type Group = 'dwarf' | 'tno' | 'centaur' | 'belt' | 'trojan' | 'neo' | 'impactor' | 'comet' | 'interstellar';
export const BODIES: { des: string; group: Group }[];
export const PASSES: [des: string, day: string][];
