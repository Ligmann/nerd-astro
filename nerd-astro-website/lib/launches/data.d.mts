export type Status = 'go' | 'tbd' | 'tbc' | 'hold' | 'flight' | 'deployed' | 'success' | 'partial' | 'failure';
export type Precision = 'second' | 'minute' | 'hour' | 'day' | 'week' | 'month' | 'quarter' | 'half' | 'year';
export type Agency = { id: number; name: string; abbrev: string; kind: string; countries: string[] };
export type Rocket = { id: number; name: string; family: string; maker: string; length: number; diameter: number; stages: number; leo: number; reusable: boolean };
export type Pad = { id: number; name: string; place: string; country: string };
/** yt: YouTube video id, empty when the video lives elsewhere */
export type Video = { yt: string; url: string; kind: 'official' | 'other' | 'recap'; lang: string; by: string; live: boolean };
export type Launch = {
  id: string; name: string; mission: string;
  /** planned or actual time, seconds since 1970; how exact it is says `prec` */
  net: number; prec: Precision; status: Status; type: string; orbit: string;
  agency: Agency; rocket: Rocket; pad: Pad; programs: string[]; live: boolean;
  /** original English text of the mission description, '' when the source has none */
  desc: string; fail: string; videos: Video[]; links: string[]; craft: string[]; crew: string[];
  payloads: { name: string; amount: number; by: string }[]; reused: boolean;
  /** archive only: number of videos known before the details are loaded; loaded is false until then */
  videoCount?: number; loaded?: boolean;
  /** archive only: films.json has a film about this launch */ film?: boolean;
};
export type PackedList = {
  ids: string; missions: string[]; net: number[]; prec: string; status: string; videos: string; type: number[]; orbit: number[]; agency: number[]; rocket: number[]; pad: number[];
  program: Record<string, number[]>; craft: Record<string, string[]>; agencies: Agency[]; rockets: Rocket[]; pads: Pad[]; types: string[]; orbits: string[]; programs: string[];
};
export type YearFile = { by: string[]; rows: Record<string, unknown[]> };
type Flat = { words: string; at: string };
export type PackedWords = { size: number; version?: string; names: Flat; texts: Flat };
export function youtubeId(url: string): string;
export function yearOf(l: Launch): number;
export const SPELLINGS: Record<string, string>;
export function fold(s: string): string;
export function wordsOf(text: string): string[];
export function fromApi(record: unknown): Launch;
export function pack(launches: Launch[]): { list: PackedList; years: Record<string, YearFile>; words: PackedWords };
export function expand(list: PackedList): Launch[];
export function detail(l: Launch, year?: YearFile | null): Launch;
