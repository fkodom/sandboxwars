import freestyle from '../output/fighter-study/freestyle-v6.png?url';
import e2bPortrait from '../output/fighter-study/e2b-portrait-clean-v1.png?url';
import exePortrait from '../output/fighter-study/exe-portrait-clean-v1.png?url';
import daytona from '../output/fighter-study/daytona-v3.png?url';
import e2b from '../output/fighter-study/e2b-v2.png?url';
import tensorlake from '../output/fighter-study/tensorlake-v2.png?url';
import cloudflare from '../output/fighter-study/cloudflare-v1.png?url';
import boxd from '../output/fighter-study/boxd-v1.png?url';
import prime from '../output/fighter-study/prime-intellect-v1.png?url';
import archil from '../output/fighter-study/archil-v1.png?url';
import boat from '../output/fighter-study/boat-v1.png?url';
import aws from '../output/fighter-study/aws-v2.png?url';
import gcp from '../output/fighter-study/gcp-v3.png?url';
import exe from '../output/fighter-study/exe-v2.png?url';
import rosterData from '../output/fighter-study/roster.json';
import jevData from '../output/fighter-study/judge-jev.json';
import modal from '../output/fighter-study/modal-v1.png?url';
import vercel from '../output/fighter-study/vercel-v1.png?url';
import jev from '../output/fighter-study/judge-jev-v2.png?url';
import custom from '../output/fighter-study/custom-sandbox-v2.png?url';

export interface Frame {
  x: number;
  y: number;
  w: number;
  h: number;
  anchorX?: number;
}
export interface Fighter {
  name: string;
  file: string;
  color: string;
  frames: Frame[];
  idleFrames?: number[];
  idleFrameMs?: number;
  portrait?: { file?: string; box?: Frame; faceX: number; eyeY: number; chinY: number };
}
export const roster: Record<string, Fighter> = rosterData;
export const sheets: Record<string, string> = {
  freestyle,
  modal,
  vercel,
  jev,
  daytona,
  e2b,
  tensorlake,
  cloudflare,
  boxd,
  'prime-intellect': prime,
  'custom-sandbox': custom,
  archil,
  boat,
  aws,
  gcp,
  exe,
};
export const portraitSheets: Record<string, string> = { e2b: e2bPortrait, exe: exePortrait };
export const judgeFrame = jevData.frames[1];
export type FighterPose = 'idle' | 'defeat' | 'victory';
export type JevPose =
  | 'neutral'
  | 'studying'
  | 'skeptical'
  | 'impressed'
  | 'deliberating'
  | 'verdict';
export const judgeFrames: Record<JevPose, Frame> = {
  neutral: jevData.frames[0],
  studying: jevData.frames[1],
  skeptical: jevData.frames[2],
  impressed: jevData.frames[3],
  deliberating: jevData.frames[4],
  verdict: jevData.frames[5],
};
export const judgePoseLabels: Record<JevPose, string> = {
  neutral: jevData.poses[0],
  studying: jevData.poses[1],
  skeptical: jevData.poses[2],
  impressed: jevData.poses[3],
  deliberating: jevData.poses[4],
  verdict: jevData.poses[5],
};

export function fighterFrame(character: Fighter, pose: FighterPose, tick = 0): Frame {
  if (pose === 'defeat') return character.frames[6];
  if (pose === 'victory') return character.frames[7];
  const sequence = character.idleFrames ?? [0, 1, 2, 3, 4, 5];
  return character.frames[sequence[tick % sequence.length]];
}
