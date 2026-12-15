export type Dest = 'moon' | 'mercury' | 'venus' | 'mars' | 'outer' | 'small' | 'sun' | 'space';
export type Result = 'fail' | 'stuck' | 'lost' | 'miss' | 'part' | 'ok' | 'way';
export type Kind = 'launch' | 'flyby' | 'orbit' | 'land' | 'crash' | 'impact' | 'entry' | 'lost' | 'end' | 'return' | 'sample' | 'depart' | 'reentry' | 'point' | 'near' | 'shock' | 'edge' | 'plan-flyby' | 'plan-orbit' | 'plan-land' | 'plan-return';
export interface Entry { id: string; name: string; tag: string; dest: Dest; by: string; result: Result; state: 'active' | 'unknown' | 'ended'; events: { kind: Kind; body?: string; km?: number; t: string }[] }
export const CATALOG: Entry[];
export const TABLE: string;
