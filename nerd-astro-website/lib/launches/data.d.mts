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
  /** archive only: number of videos known before the details are loaded, and whether they are loaded */
  videoCount?: number; loaded?: boolean;
};
export type PackedIndex = { agencies: Agency[]; rockets: Rocket[]; pads: Pad[]; types: string[]; orbits: string[]; programs: string[]; rows: unknown[][] };
export type PackedText = { by: string[]; rows: unknown[][] };
export function youtubeId(url: string): string;
export function fromApi(record: unknown): Launch;
export function pack(launches: Launch[]): { index: PackedIndex; text: PackedText };
export function expand(index: PackedIndex, text?: PackedText | null): Launch[];
