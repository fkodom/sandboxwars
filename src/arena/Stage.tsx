import { useEffect, useRef, type ReactNode } from 'react';
import { propSheet } from './props';
import { images } from './finish';
import { paintStage } from './scenery';
import { duration } from './choreography';
import Sprite from '../Sprite';
import { roster } from '../fighters';
import type { FighterPose, JevPose } from '../fighters';
import belt from './assets/belt.png?url';

export type Beat = 'combat' | 'select' | 'versus' | 'waiting' | 'result' | 'error';

// One continuous stage: the same scene, fighters and judge carry through select,
// the fight beats and the verdict. Only poses and overlays change.
export default function Stage({
  arena,
  pair,
  beat,
  poses,
  jevPose,
  beltSide,
  labels,
  replay,
  knockedOut,
  paused,
  rules,
  children,
}: {
  arena: { id: string; name: string; url: string };
  pair: [string, string];
  beat: Beat;
  poses: [FighterPose, FighterPose];
  jevPose: JevPose;
  beltSide: 0 | 1 | null;
  // Versus-splash corner labels: Champ / Challenger in a title fight, otherwise P1 / P2.
  labels: [string, string];
  replay: boolean;
  knockedOut: boolean;
  paused: boolean;
  rules: string;
  children?: ReactNode;
}) {
  const fighting = beat === 'versus';
  const layer = useRef<HTMLCanvasElement>(null);
  const damage = beat === 'result' && knockedOut;
  useEffect(() => {
    const el = layer.current,
      c = el?.getContext('2d');
    if (!el || !c) return;
    if (arena.id === 'ramen' && !images.has(propSheet) && !paused) {
      const img = new Image();
      images.set(propSheet, img);
      img.onerror = () => images.delete(propSheet);
      img.src = propSheet;
    }
    let frame = 0,
      last = -100;
    function paint(now: number) {
      if (!el || !c) return;
      if (now - last > 40) {
        last = now;
        const w = el.clientWidth,
          h = el.clientHeight;
        if (el.width !== w || el.height !== h) {
          el.width = w;
          el.height = h;
        }
        c.clearRect(0, 0, w, h);
        paintStage(c, arena.id, w, h, now, damage ? duration : 0, damage);
      }
      if (!paused) frame = requestAnimationFrame(paint);
    }
    paint(performance.now());
    return () => cancelAnimationFrame(frame);
  }, [arena.id, beat, damage, paused]);
  return (
    <div
      className={`fn-stage beat-${beat}`}
      data-arena={arena.id}
      style={{ backgroundImage: `url("${arena.url}")` }}
    >
      {beat !== 'combat' && <canvas ref={layer} aria-hidden="true" className="fn-scenery" />}
      <div className="fn-shade" aria-hidden="true" />
      <div className="fn-fighters">
        {pair.map((id, index) => (
          <div className={`fn-fighter fn-fighter-${index}`} key={`${index}-${id}`}>
            <Sprite id={id} mirror={index === 1} paused={paused} pose={poses[index]} />
          </div>
        ))}
        <div className="fn-judge">
          <Sprite id="jev" paused={paused} jevPose={jevPose} />
        </div>
      </div>
      {beltSide !== null && (
        <img
          className={`fn-belt fn-belt-${beltSide}`}
          src={belt}
          alt={`${roster[pair[beltSide]].name} holds the belt`}
        />
      )}
      {beat === 'versus' && (
        <div className="fn-versus" aria-hidden="true">
          <div className="fn-versus-side fn-versus-0">
            <Sprite id={pair[0]} portrait paused />
            <p>
              <small>{labels[0]}</small>
              {roster[pair[0]].name}
            </p>
          </div>
          <div className="fn-versus-side fn-versus-1">
            <Sprite id={pair[1]} portrait paused mirror />
            <p>
              <small>{labels[1]}</small>
              {roster[pair[1]].name}
            </p>
          </div>
          <span className="fn-vs">VS</span>
          <div className="fn-versus-rules">{rules}</div>
        </div>
      )}
      {replay && fighting && (
        <div className="fn-replay" aria-hidden="true">
          <span>▶ Replay</span>
        </div>
      )}
      <span className="fn-location">Stage · {arena.name}</span>
      {children}
    </div>
  );
}
