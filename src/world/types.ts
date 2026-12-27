import type { P2 } from '../util';

export type StyleId = 'villa' | 'shop' | 'yangok' | 'hanok' | 'slate' | 'apt' | 'church';
export type RoofKind = 'flat' | 'gable' | 'hip';
export interface House { id: number; type: 'house'; style: StyleId; x: number; z: number; rot: number; nx: number; nz: number; floors: number; piloti: boolean; roof: RoofKind; pal: number; light: boolean; seed: number }
export interface Path { id: number; type: 'path'; kind: PathKind; w: number; pts: P2[] }
export interface Wall { id: number; type: 'wall'; kind: WallKind; pts: P2[] }
export interface Stream { id: number; type: 'stream'; w: number; pts: P2[] }
export interface Pond { id: number; type: 'pond'; x: number; z: number; r: number }
export interface Plant { id: number; type: 'plant'; k: string; x: number; z: number; rot: number; s: number }
export interface Prop { id: number; type: 'prop'; k: string; x: number; z: number; rot: number }
export interface Critter { id: number; type: 'critter'; k: string; x: number; z: number; rot: number; c: number }
export type Obj = House | Path | Wall | Stream | Pond | Plant | Prop | Critter;
export type PathKind = 'asphalt' | 'cement' | 'paver' | 'dirt';
export type WallKind = 'wbrick' | 'wblock' | 'wfence' | 'wstone';
type Bare<T> = T extends unknown ? Omit<T, 'id'> : never;
export type NewObj = Bare<Obj>;
