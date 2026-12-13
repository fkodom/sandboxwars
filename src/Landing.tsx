import { useEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import Sprite from './Sprite';
import { roster } from './fighters';
import { arenas } from './arena-backgrounds';
import Footer from './Footer';
import { CONTRIBUTING } from './contribute';
import './landing.css';

const steps = [
  ['Set the card', 'Choose a workload, priorities and must-haves.'],
  ['Pick two fighters', 'Champ in one corner, challenger in the other.'],
  ['Read the verdict', 'Compare the facts and check the sources on the back.'],
];

export default function Landing() {
  const [paused, setPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(
    () => matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  useEffect(() => {
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReducedMotion(preference.matches);
    preference.addEventListener('change', update);
    return () => preference.removeEventListener('change', update);
  }, []);
  const stage = arenas.find((arena) => arena.id === 'vram-exchange') ?? arenas[0];
  const lineup = Object.entries(roster).filter(([id]) => id !== 'custom-sandbox');
  return (
    <div className={`landing ${paused || reducedMotion ? 'still' : ''}`}>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className="ln-ticker">
        <a className="ln-brand" href="#main" aria-label="Sandbox Wars home">
          <span>Sandbox</span> <b>Wars</b>
        </a>
        <p className="ln-status">
          <i aria-hidden="true" /> Arena open
        </p>
        <nav className="ln-nav" aria-label="Main navigation">
          <a href="/about">About</a>
        </nav>
        <button
          className="ln-motion"
          onClick={() => setPaused(!paused)}
          aria-pressed={paused || reducedMotion}
          disabled={reducedMotion}
        >
          {reducedMotion ? 'Motion reduced' : paused ? '▶ Resume motion' : 'Ⅱ Pause motion'}
        </button>
      </header>
      <main id="main">
        <section
          className="ln-stage"
          aria-labelledby="headline"
          style={{ backgroundImage: `url("${stage.url}")` }}
        >
          <div className="ln-shade" aria-hidden="true" />
          <div className="ln-title">
            <p className="ln-eyebrow">Many sandbox providers. One arena.</p>
            <h1 id="headline">
              Fight night <span>is live</span>
            </h1>
          </div>
          <div
            className="ln-corner ln-corner-0"
            style={{ '--c': roster.vercel.color } as CSSProperties}
          >
            <span>Exhibition</span>
            <strong>{roster.vercel.name}</strong>
          </div>
          <div
            className="ln-corner ln-corner-1"
            style={{ '--c': roster.archil.color } as CSSProperties}
          >
            <span>Exhibition</span>
            <strong>{roster.archil.name}</strong>
          </div>
          <div className="ln-fighter ln-fighter-0">
            <Sprite id="vercel" paused={paused} />
          </div>
          <div className="ln-fighter ln-fighter-1">
            <Sprite id="archil" mirror paused={paused} />
          </div>
          <div className="ln-marquee">
            <p>
              Pick your fighters. <b>Compare sandboxes.</b>
            </p>
            <a className="ln-cta" href="/arena">
              Enter the arena <span aria-hidden="true">↗</span>
            </a>
          </div>
        </section>

        <section className="ln-band" aria-label="How fight night works">
          <article className="ln-card">
            <div className="ln-card-art">
              <Sprite id="jev" paused={paused} jevPose="studying" />
            </div>
            <div className="ln-card-body">
              <p className="ln-card-head">
                <span>Official scorecard</span>
                <span>Judge Jev</span>
              </p>
              <p>
                House rules check your must-haves. Matching facts earn a draw. Jev weighs the
                tradeoffs when there’s no clear winner.
              </p>
              <p className="ln-card-foot">
                {lineup.length} fighters · {(lineup.length * (lineup.length - 1)) / 2} matchups
              </p>
              <span className="ln-stamp">Live</span>
            </div>
          </article>
          <ol className="ln-steps">
            {steps.map(([title, text], index) => (
              <li key={title}>
                <span aria-hidden="true">{index + 1}</span>
                <div>
                  <h2>{title}</h2>
                  <p>{text}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section className="ln-lineup" id="fighters" aria-labelledby="roster-title">
          <div className="ln-heading">
            <p className="ln-eyebrow">The starting lineup</p>
            <h2 id="roster-title">Pick your first fighter</h2>
          </div>
          <ul className="ln-roster" aria-label="Available fighters">
            {lineup.map(([id, fighter]) => (
              <li key={id}>
                <a className="ln-slot" href={`/arena?fighter=${id}`}>
                  <div className="ln-slot-art" aria-hidden="true">
                    <Sprite id={id} portrait paused lazy />
                  </div>
                  <h3>{fighter.name}</h3>
                </a>
              </li>
            ))}
          </ul>
          <p className="ln-note">
            Want your sandbox in the ring?{' '}
            <a href={CONTRIBUTING} target="_blank" rel="noreferrer">
              Add a fighter ↗
            </a>
          </p>
        </section>
      </main>
      <Footer />
    </div>
  );
}
