import { useEffect, useRef, useState } from 'react';
import {
  fighterFrame,
  judgeFrames,
  judgePoseLabels,
  portraitSheets,
  roster,
  sheets,
} from './fighters';
import type { FighterPose, JevPose } from './fighters';

const images = new Map<string, Promise<HTMLImageElement>>();
function loadImage(url: string) {
  let promise = images.get(url);
  if (!promise) {
    promise = new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => {
        images.delete(url);
        reject(new Error('Artwork unavailable'));
      };
      image.src = url;
    });
    images.set(url, promise);
  }
  return promise;
}

export default function Sprite({
  id,
  portrait = false,
  mirror = false,
  paused = false,
  lazy = false,
  pose = 'idle',
  jevPose = 'studying',
}: {
  id: string;
  portrait?: boolean;
  mirror?: boolean;
  paused?: boolean;
  lazy?: boolean;
  pose?: FighterPose;
  jevPose?: JevPose;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [visible, setVisible] = useState(!lazy);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const name = id === 'jev' ? 'Judge Jev' : (roster[id]?.name ?? id);
  const poseLabel = portrait
    ? 'portrait'
    : id === 'jev'
      ? judgePoseLabels[jevPose].toLowerCase()
      : `${pose} pose`;

  useEffect(() => {
    if (!lazy) {
      setVisible(true);
      return;
    }
    if (!canvas.current) return;
    if (typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setVisible(true);
        observer.disconnect();
      }
    });
    observer.observe(canvas.current);
    return () => observer.disconnect();
  }, [lazy]);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    let timer: ReturnType<typeof setInterval> | undefined;
    let tick = 0;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const context = canvas.current?.getContext('2d');
    if (!context) return;
    setStatus('loading');
    context.clearRect(0, 0, 480, 480);
    const character = roster[id];
    const url = portrait ? (portraitSheets[id] ?? sheets[id]) : sheets[id];
    if (!url || (id !== 'jev' && !character)) {
      setStatus('error');
      return;
    }
    let loaded: HTMLImageElement | undefined;
    function draw() {
      if (!context || !loaded || cancelled) return;
      context.clearRect(0, 0, 480, 480);
      context.imageSmoothingEnabled = false;
      context.save();
      if (mirror) {
        context.translate(480, 0);
        context.scale(-1, 1);
      }
      if (id === 'jev') {
        const box = judgeFrames[jevPose];
        const scale = 470 / Math.max(box.w, box.h);
        context.drawImage(
          loaded,
          box.x,
          box.y,
          box.w,
          box.h,
          (480 - box.w * scale) / 2,
          480 - box.h * scale,
          box.w * scale,
          box.h * scale,
        );
      } else if (portrait && character.portrait) {
        const p = character.portrait;
        const box = p.box ?? character.frames[8];
        const scale = Math.min(120 / (p.chinY - p.eyeY), 216 / (p.eyeY - box.y));
        context.drawImage(
          loaded,
          box.x,
          box.y,
          box.w,
          box.h,
          264 - (p.faceX - box.x) * scale,
          236 - (p.eyeY - box.y) * scale,
          box.w * scale,
          box.h * scale,
        );
      } else if (portrait) {
        const box = character.frames[8];
        const scale = 456 / Math.max(box.w, box.h);
        context.drawImage(
          loaded,
          box.x,
          box.y,
          box.w,
          box.h,
          (480 - box.w * scale) / 2,
          480 - box.h * scale,
          box.w * scale,
          box.h * scale,
        );
      } else {
        const box = fighterFrame(character, pose, tick);
        const height = Math.max(...character.frames.slice(0, 6).map((frame) => frame.h));
        // Defeat keeps the idle body scale; the standing victory fills the same stage height.
        const scale = Math.min(436 / (pose === 'victory' ? box.h : height), 460 / box.w);
        context.drawImage(
          loaded,
          box.x,
          box.y,
          box.w,
          box.h,
          240 - (box.anchorX ?? box.w / 2) * scale,
          458 - box.h * scale,
          box.w * scale,
          box.h * scale,
        );
      }
      context.restore();
    }
    function synchronize() {
      clearInterval(timer);
      timer = undefined;
      if (
        document.hidden ||
        paused ||
        reduced.matches ||
        portrait ||
        id === 'jev' ||
        pose !== 'idle'
      ) {
        draw();
        return;
      }
      timer = setInterval(() => {
        tick++;
        draw();
      }, character.idleFrameMs ?? 200);
    }
    loadImage(url)
      .then((image) => {
        if (cancelled) return;
        loaded = image;
        setStatus('ready');
        draw();
        synchronize();
      })
      .catch(() => {
        if (!cancelled) setStatus('error');
      });
    document.addEventListener('visibilitychange', synchronize);
    reduced.addEventListener('change', synchronize);
    return () => {
      cancelled = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', synchronize);
      reduced.removeEventListener('change', synchronize);
    };
  }, [id, mirror, portrait, paused, visible, pose, jevPose]);

  return (
    <div
      className={`sprite-wrap ${status} ${portrait ? 'sprite-portrait' : id === 'jev' ? `sprite-jev-${jevPose}` : `sprite-${pose}`}`}
    >
      <canvas
        ref={canvas}
        width={480}
        height={480}
        role="img"
        aria-label={`${name} ${poseLabel}`}
      />
      {status !== 'ready' && (
        <span className="asset-status">
          {status === 'error' ? 'Artwork unavailable' : 'Loading artwork…'}
        </span>
      )}
    </div>
  );
}
