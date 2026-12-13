import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import Sprite from './Sprite';
import { roster } from './fighters';
import type { FighterPose, JevPose } from './fighters';
import { arenas } from './arena-backgrounds';
import {
  ApiError,
  FALLBACK_CATALOG,
  getCatalog,
  getFight,
  interpretText,
  submitFight,
} from './arena/api';
import type {
  Catalog,
  FightInput,
  FightResult,
  Interpretation,
  Selection,
  TapeEntry,
} from './arena/api';
import RulesControls from './arena/RulesControls';
import Combat, { enableAudio, loadCombat, combatPair } from './arena/Combat';
import { cinematicWinner, featuredWinner } from './arena/choreography';
import Stage from './arena/Stage';
import type { Beat } from './arena/Stage';
import JudgeCard from './arena/JudgeCard';
import FightStats from './arena/FightStats';
import { modes, outcomeTitle, priorities, requirementNames, rulesLine } from './arena/labels';
import belt from './arena/assets/belt.png?url';
import './arena/arena.css';
import './arena/fight-night.css';
import { providerIssue } from './contribute';
import Footer from './Footer';

type Step = 'rules' | 'select' | 'fight' | 'result';
type Phase = 'combat' | 'versus';
const initial: Selection = {
  workload: 'short-agents',
  priorities: ['cost-efficiency'],
  hardRequirements: [],
};
const quickPicks: { label: string; selection: Selection }[] = [
  {
    label: 'Shared agent workspace',
    selection: {
      workload: 'long-agents',
      priorities: ['cost-efficiency', 'workspace-recovery'],
      hardRequirements: ['shared_filesystem'],
    },
  },
  {
    label: 'Low-cost coding agent with memory snapshots or live resume',
    selection: {
      workload: 'long-agents',
      priorities: ['cost-efficiency'],
      hardRequirements: ['memory_snapshot_or_live_resume'],
    },
  },
  {
    label: 'Cost-efficient RL with workspace recovery',
    selection: {
      workload: 'rl',
      priorities: ['cost-efficiency', 'workspace-recovery'],
      hardRequirements: [],
    },
  },
  {
    label: 'Cost-efficient long-running agent with a public HTTPS preview',
    selection: {
      workload: 'long-agents',
      priorities: ['cost-efficiency'],
      hardRequirements: ['exposed_https_service'],
    },
  },
  {
    label: 'Fast one-shot scripts in custom container images',
    selection: {
      workload: 'one-shot',
      priorities: ['claimed-speed'],
      hardRequirements: ['custom_images'],
    },
  },
];
const tapeRows = [
  ['network_isolation', 'Block egress'],
  ['snapshots', 'Snapshots'],
  ['gpu_availability', 'GPU'],
  ['max_session_duration', 'Session'],
  ['plan', 'Pricing example'],
] as const;
const randomArena = (exclude?: string) => {
  const options = arenas.filter((arena) => arena.id !== exclude);
  return options[Math.floor(Math.random() * options.length)] ?? arenas[0];
};
const copySelection = (value: Selection): Selection => ({
  ...value,
  priorities: [...value.priorities],
  hardRequirements: [...value.hardRequirements],
});
const sameSelection = (a: Selection, b: Selection) =>
  a.workload === b.workload &&
  [...a.priorities].sort().join() === [...b.priorities].sort().join() &&
  [...a.hardRequirements].sort().join() === [...b.hardRequirements].sort().join();
function tapeText(entry: TapeEntry | undefined) {
  if (!entry || entry.status === 'unknown') return 'Not in docs';
  if (entry.status === 'unsupported')
    return entry.value && entry.value !== 'None' ? `No · ${entry.value}` : 'No';
  return entry.value ?? 'Documented';
}
const shareUrlFor = (id: string) => `${location.origin}/arena?fight=${id}`;

export default function App() {
  const [catalog, setCatalog] = useState<Catalog>(FALLBACK_CATALOG);
  const [catalogState, setCatalogState] = useState<'loading' | 'ready' | 'unavailable'>('loading');
  const [catalogAttempt, setCatalogAttempt] = useState(0);
  const [step, setStep] = useState<Step>('rules');
  const [selection, setSelection] = useState<Selection>(initial);
  // Corner 0 is P1, corner 1 P2. Champ framing starts once someone has won the belt.
  const [pair, setPair] = useState<[string, string]>(() => {
    const id = new URLSearchParams(location.search).get('fighter');
    const first = FALLBACK_CATALOG.providers.find((p) => p.fighterId === id)?.fighterId ?? 'vercel';
    return [first, first === 'archil' ? 'vercel' : 'archil'];
  });

  const [sound, setSound] = useState(false);
  const [slot, setSlot] = useState<0 | 1>(1);
  const [champ, setChamp] = useState<string | null>(null);
  const [defenses, setDefenses] = useState(0);
  const [lockIn, setLockIn] = useState<{ slot: 0 | 1; id: string; sequence: number } | null>(null);
  const lockSequence = useRef(0);
  const [arena, setArena] = useState(() => randomArena());
  const [text, setText] = useState('');
  const [presetApplied, setPresetApplied] = useState(false);
  const [interpretation, setInterpretation] = useState<Interpretation | null>(null);
  const [reading, setReading] = useState(false);
  const [interpretError, setInterpretError] = useState('');
  const [result, setResult] = useState<FightResult | null>(null);
  // `champ` is who held the belt when this bout started (null before the first win).
  const [fought, setFought] = useState<{
    pair: [string, string];
    selection: Selection;
    champ: string | null;
  } | null>(null);
  const [shared, setShared] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [retryAt, setRetryAt] = useState(0);
  const [remaining, setRemaining] = useState(0);
  // Per-minute limits retry within 60 s; the daily allowance resets at midnight UTC.
  const dailyLimit = error?.reason === 'rate-limited' && (error.retryAfter ?? 0) > 60;
  const [phase, setPhase] = useState<Phase>('versus');

  const [presentationDone, setPresentationDone] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const [draft, setDraft] = useState<Selection>(initial);
  const [showboat, setShowboat] = useState(false);
  const [paused, setPaused] = useState(false);
  const [reduced, setReduced] = useState(
    () => matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  const activeFight = useRef<{ input: FightInput; key: string } | null>(null);
  const fightRequest = useRef<AbortController | null>(null);
  const interpretRequest = useRef<AbortController | null>(null);
  const inFlight = useRef(false);
  const settled = useRef<string | null>(null);
  const rulesDialog = useRef<HTMLDialogElement>(null);
  const statsDialog = useRef<HTMLDialogElement>(null);
  const [statsOpen, setStatsOpen] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const request = new AbortController();
    setCatalogState('loading');
    getCatalog(request.signal)
      .then((data) => {
        setCatalog(data);
        setCatalogState('ready');
      })
      .catch(() => {
        if (!request.signal.aborted) setCatalogState('unavailable');
      });
    return () => request.abort();
  }, [catalogAttempt]);
  useEffect(() => {
    const media = matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  // Shared links show the stored card as-is; nothing is re-judged.
  useEffect(() => {
    const id = new URLSearchParams(location.search).get('fight');
    if (!id) return;
    const request = new AbortController();
    getFight(id, request.signal)
      .then(({ input, result: stored }) => {
        const corners: [string, string] = [input.fighterIds[0], input.fighterIds[1]];
        settled.current = stored.fight.id;
        setSelection(copySelection(input.selection));
        setPair(corners);
        setFought({
          pair: corners,
          selection: copySelection(input.selection),
          champ: null,
        });
        setResult(stored);
        setShared(true);
        setPresentationDone(true);
        setStep('result');
      })
      .catch(() => {
        if (!request.signal.aborted) history.replaceState(null, '', '/arena');
      });
    return () => request.abort();
  }, []);
  useEffect(() => {
    heading.current?.focus();
  }, [step]);
  useEffect(() => {
    if (step !== 'fight' || presentationDone) return;
    if (reduced || paused) {
      setPresentationDone(true);
      return;
    }
    if (!combatPair(pair)) {
      setPresentationDone(true);
      return;
    }
    void loadCombat(pair).catch(() => {});
    const timer = setTimeout(() => setPhase('combat'), 950);
    return () => clearTimeout(timer);
  }, [step, presentationDone, reduced, paused, pair]);
  // Reveal only when both the bit has played and Jev has answered.
  useEffect(() => {
    if (step !== 'fight' || !presentationDone || !result || !fought) return;
    if (settled.current !== result.fight.id) {
      settled.current = result.fight.id;
      // The winner takes or keeps the belt; a bout with no winner changes nothing.
      const won = result.winnerFighterId;
      if (won && won === fought.champ) setDefenses((value) => value + 1);
      else if (won) {
        setChamp(won);
        setDefenses(0);
      }
      history.replaceState(null, '', `/arena?fight=${result.fight.id}`);
    }
    setFlipped(false);
    setCopied(false);
    setStep('result');
  }, [step, presentationDone, result, fought]);
  useEffect(() => {
    if (!retryAt) return;
    const update = () => setRemaining(Math.max(0, Math.ceil((retryAt - Date.now()) / 1000)));
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [retryAt]);
  useEffect(() => {
    if (!lockIn) return;
    const timer = setTimeout(() => setLockIn(null), 850);
    return () => clearTimeout(timer);
  }, [lockIn]);

  // Arcade order: a P1 pick moves the cursor on to P2.
  function selectFighter(id: string) {
    if (id === pair[1 - slot]) return;
    if (id !== pair[slot]) {
      setPair(slot === 0 ? [id, pair[1]] : [pair[0], id]);
    }
    setLockIn({ slot, id, sequence: ++lockSequence.current });
    if (slot === 0) setSlot(1);
  }
  function navigateRoster(event: KeyboardEvent<HTMLDivElement>) {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
    const current = event.target instanceof HTMLElement ? event.target.closest('button') : null;
    if (!current || !event.currentTarget.contains(current)) return;
    event.preventDefault();
    const origin = current.getBoundingClientRect();
    const horizontal = event.key === 'ArrowLeft' || event.key === 'ArrowRight';
    const direction = event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 1;
    const candidates = [
      ...event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'),
    ]
      .filter((button) => button !== current)
      .map((button) => {
        const rect = button.getBoundingClientRect();
        return {
          button,
          dx: rect.left + rect.width / 2 - origin.left - origin.width / 2,
          dy: rect.top + rect.height / 2 - origin.top - origin.height / 2,
        };
      })
      .filter((candidate) =>
        horizontal
          ? candidate.dx * direction > 1 && Math.abs(candidate.dy) < origin.height / 2
          : candidate.dy * direction > origin.height / 2,
      )
      .sort((a, b) =>
        horizontal
          ? Math.abs(a.dx) - Math.abs(b.dx)
          : Math.abs(Math.abs(a.dy) - Math.abs(b.dy)) > origin.height / 2
            ? Math.abs(a.dy) - Math.abs(b.dy)
            : Math.abs(a.dx) - Math.abs(b.dx),
      );
    candidates[0]?.button.focus();
  }
  function stopFight() {
    setLockIn(null);
    fightRequest.current?.abort();
    inFlight.current = false;
    activeFight.current = null;
    setError(null);
    setRetryAt(0);
    setShared(false);
  }
  // A fresh pick starts with P1; after a fight the champ stays and P2 picks.
  function goToSelect(nextPair = pair, startSlot: 0 | 1 = 1) {
    stopFight();
    setResult(null);
    setPair(nextPair);
    setSlot(startSlot);
    setArena((current) => randomArena(current.id));
    if (location.search) history.replaceState(null, '', '/arena');
    setStep('select');
  }
  // Whoever holds the belt after this bout, if they were in it.
  function beltHolder(): string | null {
    if (!result || !fought) return null;
    const holder = result.winnerFighterId ?? fought.champ;
    return holder && fought.pair.includes(holder) ? holder : null;
  }
  // The belt holder moves to P1; the other fighter waits as the default challenger.
  function championCorners(): [string, string] {
    if (!result || !fought) return pair;
    const [a, b] = fought.pair;
    return beltHolder() === b ? [b, a] : [a, b];
  }
  function nextChallenger() {
    goToSelect(championCorners(), beltHolder() ? 1 : 0);
  }
  function editRules() {
    stopFight();
    setResult(null);
    if (location.search) history.replaceState(null, '', '/arena');
    setStep('rules');
  }
  function applyPreset(preset: Selection) {
    interpretRequest.current?.abort();
    setReading(false);
    setInterpretation(null);
    setInterpretError('');
    interpretRequest.current = null;
    setText('');
    setSelection(copySelection(preset));
    setPresetApplied(true);
  }
  async function readText() {
    if (reading || !text.trim()) return;
    interpretRequest.current?.abort();
    const request = new AbortController();
    interpretRequest.current = request;
    setReading(true);
    setInterpretError('');
    setInterpretation(null);
    try {
      const response = await interpretText(text, request.signal);
      if (!request.signal.aborted) setInterpretation(response);
    } catch (failure) {
      if (!request.signal.aborted)
        setInterpretError(
          failure instanceof Error
            ? failure.message
            : 'Jev could not read this. Use the selectors below.',
        );
    } finally {
      if (!request.signal.aborted) setReading(false);
    }
  }
  async function startFight(retry = false, fighters = pair, rules = selection) {
    setLockIn(null);
    if (inFlight.current || (retry && remaining > 0)) return;
    if (!retry || !activeFight.current) {
      activeFight.current = {
        input: { fighterIds: [...fighters], selection: copySelection(rules) },
        key: crypto.randomUUID(),
      };
    }
    const pending = activeFight.current;
    setFought({
      pair: [pending.input.fighterIds[0], pending.input.fighterIds[1]],
      selection: pending.input.selection,
      champ,
    });
    fightRequest.current?.abort();
    const request = new AbortController();
    fightRequest.current = request;
    inFlight.current = true;
    setShared(false);
    setError(null);
    setResult(null);
    setRetryAt(0);
    // A retry keeps the existing bout.
    setPresentationDone(reduced || paused || retry);
    setPhase('versus');

    setStep('fight');
    try {
      const response = await submitFight(pending.input, pending.key, request.signal);
      if (!request.signal.aborted) setResult(response);
    } catch (failure) {
      if (!request.signal.aborted) {
        const problem = failure instanceof ApiError ? failure : new ApiError(0, 'network');
        setError(problem);
        if (problem.retryAfter) setRetryAt(Date.now() + problem.retryAfter * 1000);
      }
    } finally {
      if (!request.signal.aborted) inFlight.current = false;
    }
  }
  function randomChallenger() {
    const options = catalog.providers
      .map((provider) => provider.fighterId)
      .filter((id) => roster[id] && id !== pair[0] && id !== pair[1]);
    if (options.length) setPair([pair[0], options[Math.floor(Math.random() * options.length)]]);
  }
  function openRules() {
    setDraft(copySelection(selection));
    rulesDialog.current?.showModal();
  }
  function closeRules(apply: boolean) {
    rulesDialog.current?.close();
    if (!apply) return;
    const next = copySelection(draft);
    setSelection(next);
    if (step === 'result' && fought) {
      const corners = championCorners();
      setPair(corners);
      startFight(false, corners, next);
    }
  }
  function openStats() {
    setStatsOpen(true);
    statsDialog.current?.showModal();
  }
  async function share(id: string) {
    try {
      await navigator.clipboard.writeText(shareUrlFor(id));
      setCopied(true);
    } catch {
      openStats();
    }
  }

  const shown = step === 'result' && fought ? fought.pair : pair;
  const rematch = step === 'result' ? championCorners() : pair;
  const winner = result?.winnerFighterId ?? null;
  // Which corner the belt holder is in (-1: no title on the line, so plain P1 / P2).
  const champCorner = (corners: [string, string], holder: string | null) =>
    holder ? corners.indexOf(holder) : -1;
  const role = (corner: 0 | 1, holderCorner: number) =>
    holderCorner < 0 ? `P${corner + 1}` : corner === holderCorner ? 'Champ' : 'Challenger';
  const selectChamp = champCorner(pair, champ);
  const boutChamp = fought && !shared ? champCorner(fought.pair, fought.champ) : -1;
  const holder = beltHolder();
  const verdict = result
    ? outcomeTitle(result.winner, roster[winner ?? '']?.name ?? '', result.decision)
    : '';
  const beat: Beat =
    step === 'select' || step === 'rules'
      ? 'select'
      : step === 'result' || (presentationDone && result)
        ? 'result'
        : error
          ? 'error'
          : !presentationDone
            ? phase
            : 'waiting';
  const poses: [FighterPose, FighterPose] =
    beat !== 'result' || !result
      ? ['idle', 'idle']
      : result.winner === 'neither'
        ? ['defeat', 'defeat']
        : result.winner === 'tie'
          ? ['victory', 'victory']
          : result.winner === 'insufficient'
            ? ['idle', 'idle']
            : [
                winner === shown[0] ? 'victory' : 'defeat',
                winner === shown[1] ? 'victory' : 'defeat',
              ];
  const jevPose: JevPose =
    beat === 'select'
      ? 'neutral'
      : beat === 'waiting'
        ? 'deliberating'
        : beat === 'error'
          ? 'skeptical'
          : beat === 'result' && result
            ? result.winner === 'tie'
              ? 'impressed'
              : result.winner === 'neither' || result.winner === 'insufficient'
                ? 'skeptical'
                : 'verdict'
            : 'studying';
  // Stored fights keep canonical fighter order, so a shared card can't know who was champ.
  const sharedWinner = shared && winner ? shown.indexOf(winner) : -1;
  const beltSide: 0 | 1 | null =
    beat === 'select'
      ? selectChamp >= 0
        ? (selectChamp as 0 | 1)
        : null
      : beat === 'result'
        ? shared
          ? sharedWinner === 0 || sharedWinner === 1
            ? sharedWinner
            : null
          : holder
            ? (shown.indexOf(holder) as 0 | 1)
            : null
        : null;
  const titleLine =
    beat === 'result' && result && fought
      ? shared
        ? verdict
        : winner && winner === fought.champ
          ? `${roster[winner].name} defends the belt`
          : winner
            ? `New champ! ${roster[winner].name} takes the belt`
            : holder
              ? `${roster[holder].name} keeps the belt`
              : verdict
      : '';
  const provider = (id: string) => catalog.providers.find((p) => p.fighterId === id);
  const added = draft.hardRequirements.filter((id) => !selection.hardRequirements.includes(id));
  const removed = selection.hardRequirements.filter((id) => !draft.hardRequirements.includes(id));
  const changes = [
    draft.workload !== selection.workload && `game mode ${modes[draft.workload]?.[0]}`,
    [...draft.priorities].sort().join() !== [...selection.priorities].sort().join() &&
      `fighting over ${draft.priorities.map((id) => priorities[id]).join(' + ')}`,
    ...added.map((id) => `+ ${requirementNames[id]}`),
    ...removed.map((id) => `− ${requirementNames[id]}`),
  ].filter(Boolean) as string[];

  return (
    <div className={`arena-app ${paused || reduced ? 'motion-disabled' : 'motion-enabled'}`}>
      <a className="arena-skip" href="#arena-main">
        Skip to main content
      </a>
      {step === 'rules' ? (
        <header className="arena-header">
          <a href="/" className="arena-brand">
            <span>Sandbox</span> <b>Wars</b>
          </a>
          <nav aria-label="Main navigation">
            <a href="/about">About</a>
            <a href={providerIssue()} target="_blank" rel="noreferrer">
              Add a fighter ↗
            </a>
          </nav>
        </header>
      ) : (
        <header className="fn-ticker">
          <a href="/" className="arena-brand fn-brand">
            <span>Sandbox</span> <b>Wars</b>
          </a>
          <p className="fn-ticker-rules">
            <span>{modes[selection.workload]?.[0]}</span>
            <span>
              Fighting over {selection.priorities.map((id) => priorities[id]).join(' + ')}
            </span>
            <span>
              {selection.hardRequirements.length
                ? `House rules: ${selection.hardRequirements.map((id) => requirementNames[id]).join(', ')}`
                : 'Open weight · no house rules'}
            </span>
          </p>
          <button
            className="fn-ticker-button"
            onClick={openRules}
            disabled={beat !== 'select' && beat !== 'result'}
          >
            Change the card
          </button>
          <button
            className="fn-ticker-button quiet"
            onClick={() => setPaused((value) => !value)}
            aria-pressed={paused || reduced}
            disabled={reduced}
          >
            {reduced ? 'Reduced motion' : paused ? 'Resume motion' : 'Pause motion'}
          </button>
          <a className="fn-ticker-button quiet fn-ticker-about" href="/about">
            About
          </a>
        </header>
      )}
      {catalogState !== 'ready' && (
        <div className="availability fn-availability" role="status">
          {catalogState === 'loading' ? (
            'Connecting to the arena…'
          ) : (
            <>
              Live arena unavailable. You can explore the lineup and set the card; a verdict needs
              the live service.{' '}
              <button onClick={() => setCatalogAttempt((value) => value + 1)}>Reconnect</button>
            </>
          )}
        </div>
      )}
      <main id="arena-main" className={`arena-main fn-main step-${step}`}>
        {step === 'rules' && (
          <>
            <div className="screen-intro">
              <p className="arena-eyebrow">Step 1 · Match settings</p>
              <h1 ref={heading} tabIndex={-1}>
                What’s the job?
              </h1>
              <p>
                Choose your priorities and must-haves.{' '}
                {new URLSearchParams(location.search).has('fighter')
                  ? `First fighter: ${roster[pair[0]].name}.`
                  : 'Swap fighters after each bout.'}
              </p>
            </div>
            <div className="rules-layout">
              <section className="hud trash-talk">
                <label className="panel-heading" htmlFor="scenario">
                  Trash talk <small>optional</small>
                </label>
                <p className="muted">Tell Jev what you need, then review the suggested rules.</p>
                <textarea
                  id="scenario"
                  value={text}
                  maxLength={2000}
                  placeholder="I need a long-running coding agent with an HTTPS preview and locked-down outbound traffic…"
                  onChange={(event) => {
                    interpretRequest.current?.abort();
                    setReading(false);
                    setInterpretation(null);
                    setText(event.target.value);
                    setPresetApplied(false);
                  }}
                />
                <button className="toggle" disabled={reading || !text.trim()} onClick={readText}>
                  {reading ? 'Jev is translating…' : 'Translate to requirements'}
                </button>
                {interpretError && (
                  <p className="inline-error" role="alert">
                    {interpretError} The manual rules are still available.
                  </p>
                )}
                {interpretation && (
                  <div className="interpret-review">
                    <h2>Suggested requirements</h2>
                    <div className="rules-summary">
                      {interpretation.chips.map((chip) => (
                        <span key={`${chip.kind}-${chip.id}`} title={chip.label}>
                          {chip.kind === 'workload'
                            ? (modes[chip.id]?.[0] ?? chip.label)
                            : chip.kind === 'priority'
                              ? (priorities[chip.id] ?? chip.label)
                              : (requirementNames[chip.id] ?? chip.label)}
                        </span>
                      ))}
                    </div>
                    {interpretation.status !== 'ready' && (
                      <p>
                        {[
                          !interpretation.selection.workload && 'Choose a workload.',
                          (interpretation.selection.priorities.length < 1 ||
                            interpretation.selection.priorities.length > 2) &&
                            'Choose 1–2 priorities.',
                          (interpretation.unsupported ||
                            interpretation.unresolved.some(
                              (item) =>
                                !['workload', 'priorities', 'priority-count'].includes(item),
                            ) ||
                            (interpretation.selection.workload &&
                              interpretation.selection.priorities.length >= 1 &&
                              interpretation.selection.priorities.length <= 2)) &&
                            'Some requirements need clarification.',
                        ]
                          .filter(Boolean)
                          .join(' ')}
                      </p>
                    )}
                    {(interpretation.clarification ||
                      interpretation.unsupported ||
                      interpretation.unresolved.length > 0) && (
                      <details>
                        <summary>Details</summary>
                        <div className="interpret-details">
                          {interpretation.clarification && <p>{interpretation.clarification}</p>}
                          {interpretation.unsupported && (
                            <>
                              <p className="inline-error">{interpretation.unsupported.message}</p>
                              <p>{interpretation.unsupported.originalText}</p>
                            </>
                          )}
                          {interpretation.unresolved.length > 0 && (
                            <ul>
                              {interpretation.unresolved.map((item) => (
                                <li key={item}>{item}</li>
                              ))}
                            </ul>
                          )}
                        </div>
                      </details>
                    )}
                    {interpretation.status === 'ready' && interpretation.selection.workload && (
                      <button
                        className="toggle on"
                        onClick={() => {
                          setSelection({
                            ...interpretation.selection,
                            workload: interpretation.selection.workload!,
                          });
                          setInterpretation(null);
                        }}
                      >
                        Use these rules
                      </button>
                    )}
                  </div>
                )}
                <div className="quick-picks">
                  <p className="arena-eyebrow">Quick picks</p>
                  {quickPicks.map((preset) => (
                    <button
                      className="toggle"
                      key={preset.label}
                      onClick={() => applyPreset(preset.selection)}
                    >
                      {preset.label}
                    </button>
                  ))}
                  {presetApplied && <p role="status">Preset applied. Pick your fighters.</p>}
                </div>
              </section>
              <RulesControls
                catalog={catalog}
                selection={selection}
                onChange={(next) => {
                  setPresetApplied(false);
                  setSelection(next);
                }}
              />
            </div>
            <div className="screen-action">
              <button
                className="fight-button"
                disabled={!selection.priorities.length}
                onClick={() =>
                  goToSelect(pair, new URLSearchParams(location.search).has('fighter') ? 1 : 0)
                }
              >
                Pick fighters ↗
              </button>
            </div>
          </>
        )}
        {step !== 'rules' && (
          <div className={`fn-screen screen-${beat}`}>
            <h1 ref={heading} tabIndex={-1} className="sr-only">
              {step === 'select'
                ? selectChamp >= 0
                  ? `Choose your fighters: ${roster[pair[selectChamp]].name}, the champ, against ${roster[pair[1 - selectChamp]].name}`
                  : `Choose your fighters: ${roster[pair[0]].name} against ${roster[pair[1]].name}`
                : step === 'fight'
                  ? error
                    ? 'No decision'
                    : 'Fight!'
                  : verdict}
            </h1>
            <Stage
              arena={arena}
              pair={shown}
              beat={beat}
              poses={poses}
              jevPose={jevPose}
              beltSide={beltSide}
              labels={[role(0, boutChamp), role(1, boutChamp)]}
              replay={!!result?.cache.hit && step === 'fight'}
              paused={paused || reduced}
              knockedOut={!!winner || result?.winner === 'neither'}
              rules={rulesLine(fought?.selection ?? selection)}
            >
              {beat === 'combat' && fought && combatPair(shown) && (
                <Combat
                  arena={arena.id}
                  featured={cinematicWinner(result, showboat)}
                  pair={shown}
                  ending={
                    !result
                      ? null
                      : winner
                        ? shown[0] === winner
                          ? shown[0]
                          : shown[1]
                        : result.winner === 'tie' || result.winner === 'neither'
                          ? result.winner
                          : 'insufficient'
                  }
                  sound={sound}
                  done={() => setPresentationDone(true)}
                />
              )}
              {beat === 'select' && (
                <>
                  {([0, 1] as const).map((corner) => {
                    const label = role(corner, selectChamp);
                    const who =
                      label === 'Champ'
                        ? 'the champ'
                        : label === 'Challenger'
                          ? 'the challenger'
                          : label;
                    return (
                      <button
                        className={`fn-corner fn-corner-${corner} ${slot === corner ? 'active' : ''} ${lockIn?.slot === corner ? 'locked' : ''}`}
                        onClick={() => setSlot(corner)}
                        aria-pressed={slot === corner}
                        key={`c${corner}-${pair[corner]}`}
                      >
                        <span className={`fn-corner-tag ${corner === 1 ? 'challenger' : ''}`}>
                          {label === 'Champ' && <img src={belt} alt="" />}
                          {label === 'Champ'
                            ? defenses > 0
                              ? `Champ · ${defenses} defense${defenses > 1 ? 's' : ''}`
                              : 'Champ'
                            : label === 'Challenger'
                              ? 'Here comes a new challenger!'
                              : label}
                        </span>
                        <strong className={`fn-name ${corner === 0 ? 'champ' : ''}`}>
                          {roster[pair[corner]].name}
                        </strong>
                        <small>{provider(pair[corner])?.productScope}</small>
                        <span className="fn-corner-hint">
                          {slot === corner ? `Picking ${who}` : `Change ${who}`}
                        </span>
                      </button>
                    );
                  })}
                  {provider(pair[0])?.tape && provider(pair[1])?.tape && (
                    <section className="fn-tape" aria-label="Tale of the tape">
                      <h2>Tale of the tape</h2>
                      <dl>
                        {tapeRows.map(([field, label]) => (
                          <div key={field}>
                            <dd>{tapeText(provider(pair[0])?.tape?.[field])}</dd>
                            <dt>{label}</dt>
                            <dd>{tapeText(provider(pair[1])?.tape?.[field])}</dd>
                          </div>
                        ))}
                      </dl>
                      <p>Features span all plans. Prices and limits use the plan shown.</p>
                    </section>
                  )}
                </>
              )}
              {beat === 'waiting' && (
                <div className="fn-waiting" role="status">
                  <p className="fn-bubble">Hold on. Reading the fine print.</p>
                  <p className="fn-waiting-title">Checking the scorecard…</p>
                </div>
              )}
              {beat === 'error' && error && (
                <section className="fn-error hud" role="alert">
                  <h2>
                    {dailyLimit
                      ? 'Jev’s off the clock'
                      : error.reason === 'rate-limited'
                        ? 'Jev’s on a snack break'
                        : 'The judge’s mic cut out'}
                  </h2>
                  <p>
                    {dailyLimit
                      ? 'That’s all of today’s fresh judgments from your network. Fights Jev has already judged still work. More after midnight UTC.'
                      : error.reason === 'rate-limited'
                        ? 'Too many fights from your network this minute. Your picks are saved.'
                        : 'No decision, so no winner. Run it again: it won’t count twice.'}
                  </p>
                  <div className="toggle-list">
                    <button
                      className="toggle on"
                      disabled={remaining > 0}
                      onClick={() => startFight(true)}
                    >
                      {dailyLimit && remaining > 0
                        ? 'Back after midnight UTC'
                        : remaining > 0
                          ? `Back in 0:${String(remaining).padStart(2, '0')}`
                          : 'Retry this bout'}
                    </button>
                    <button className="toggle" onClick={() => goToSelect()}>
                      Back to fighters
                    </button>
                  </div>
                </section>
              )}
              {beat === 'result' && result && <p className="fn-title-line">{titleLine}</p>}
            </Stage>

            {beat === 'select' && (
              <div className="fn-hud">
                <div className="fn-pickers" role="group" aria-label="Choose who you are picking">
                  {([0, 1] as const).map((corner) => (
                    <button
                      key={corner}
                      className={`fn-picker ${corner === 0 ? 'champ' : 'challenger'}`}
                      aria-pressed={slot === corner}
                      onClick={() => setSlot(corner)}
                    >
                      <b>P{corner + 1}</b>
                      {selectChamp >= 0 && <span>{role(corner, selectChamp)}</span>}
                      <strong>{roster[pair[corner]].name}</strong>
                    </button>
                  ))}
                </div>
                <div
                  className="fn-roster"
                  role="group"
                  aria-label={`Pick ${role(slot, selectChamp)}`}
                  onKeyDown={navigateRoster}
                >
                  {catalog.providers
                    .filter((choice) => roster[choice.fighterId])
                    .map((choice) => {
                      const corner = pair.indexOf(choice.fighterId);
                      const name = roster[choice.fighterId].name;
                      return (
                        <button
                          key={choice.fighterId}
                          className={`fn-slot ${corner === 0 ? 'champ' : corner === 1 ? 'challenger' : ''} ${lockIn?.id === choice.fighterId ? 'locked' : ''}`}
                          aria-pressed={corner >= 0}
                          aria-label={`${name}, ${choice.productScope}${corner >= 0 ? `, ${role(corner as 0 | 1, selectChamp)}` : ''}`}
                          disabled={pair[1 - slot] === choice.fighterId}
                          title={`${name} · ${choice.productScope}`}
                          onClick={() => selectFighter(choice.fighterId)}
                        >
                          <Sprite id={choice.fighterId} portrait paused lazy />
                          {corner >= 0 && (
                            <span className="fn-slot-tag">
                              {role(corner as 0 | 1, selectChamp)}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  <span
                    className="fn-slot locked-slot"
                    role="img"
                    aria-label="Your sandbox, coming later"
                  >
                    <Sprite id="custom-sandbox" portrait paused lazy />
                    <span className="fn-slot-q" aria-hidden="true">
                      ?
                    </span>
                  </span>
                </div>
                <div className="fn-actions">
                  <button className="toggle" onClick={() => setPair([pair[1], pair[0]])}>
                    Swap corners ⇄
                  </button>
                  <button
                    className="fight-button"
                    disabled={!selection.priorities.length}
                    onClick={() => startFight()}
                  >
                    Fight!
                  </button>
                  {!paused && !reduced && pair.some(featuredWinner) && (
                    <button
                      className={`toggle ${showboat ? 'on' : ''}`}
                      aria-pressed={showboat}
                      title="Play the cinematic on any Archil, GCP, Vercel or Cloudflare win. The verdict stays the same."
                      onClick={() => setShowboat((value) => !value)}
                    >
                      Showboat {showboat ? 'on' : 'off'}
                    </button>
                  )}
                  <button className="toggle" onClick={randomChallenger}>
                    Random challenger ⚄
                  </button>
                </div>
              </div>
            )}

            {(beat === 'combat' || beat === 'versus') && (
              <div className="fn-hud fn-hud-fight">
                <button
                  className="toggle"
                  aria-pressed={sound}
                  onClick={() => setSound(!sound && enableAudio())}
                >
                  {sound ? 'Sound on' : 'Sound off'}
                </button>
                <button className="toggle" onClick={() => setPresentationDone(true)}>
                  Skip ▸▸
                </button>
              </div>
            )}

            {beat === 'result' && result && fought && (
              <div className={`fn-hud fn-hud-result ${flipped ? 'flipped' : ''}`}>
                {shared && (
                  <p className="fn-shared" role="status">
                    Shared bout from {new Date(result.fight.createdAt).toLocaleDateString()}. This
                    is the stored card, not a new ruling.
                  </p>
                )}
                <div className="fn-card-wrap">
                  <JudgeCard
                    result={result}
                    pair={fought.pair}
                    selection={fought.selection}
                    champ={boutChamp >= 0 ? (boutChamp as 0 | 1) : null}
                    flipped={flipped}
                    onFlip={() => setFlipped((value) => !value)}
                    onStats={openStats}
                  />
                </div>
                <div className="fn-actions">
                  {!paused && !reduced && (
                    <button
                      className="toggle"
                      onClick={() => {
                        setPhase('versus');
                        setPresentationDone(false);
                        setStep('fight');
                      }}
                    >
                      Replay fight
                    </button>
                  )}
                  <button className="toggle" onClick={() => share(result.fight.id)}>
                    {copied ? 'Link copied' : 'Share card'}
                  </button>
                  <button className="fight-button gold-button" onClick={nextChallenger}>
                    {holder ? `Next challenger vs ${roster[holder].name}` : 'Pick new fighters'}
                  </button>
                  <button className="toggle" onClick={openRules}>
                    Change the card
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </main>
      {/* The fight screens fill the window; only the scrolling rules screen gets the footer. */}
      {step === 'rules' && <Footer />}

      <dialog
        className="fn-dialog fn-rules-dialog"
        ref={rulesDialog}
        aria-labelledby="rules-dialog-title"
        onClick={(event) => {
          if (event.target === event.currentTarget) closeRules(false);
        }}
      >
        <div className="fn-dialog-head">
          <h2 id="rules-dialog-title">Change the card</h2>
          <button className="toggle" aria-label="Close" onClick={() => closeRules(false)}>
            ×
          </button>
        </div>
        <p className="fn-dialog-sub">
          {rematch
            .map(
              (id) =>
                `${roster[id].name}${id === (step === 'result' ? holder : champ) ? ' (champ)' : ''}`,
            )
            .join(' vs ')}{' '}
          · same fighters, new rules
        </p>
        <RulesControls catalog={catalog} selection={draft} onChange={setDraft} added={added} />
        <button
          className="fn-link"
          onClick={() => {
            rulesDialog.current?.close();
            editRules();
          }}
        >
          Rather type it out? Open the full rules screen
        </button>
        <div className="fn-dialog-foot">
          <p>
            {changes.length ? (
              <>
                <b>
                  {changes.length} change{changes.length > 1 ? 's' : ''}:
                </b>{' '}
                {changes.join(', ')}.{step === 'result' ? ' New card, new ruling.' : ''}
              </>
            ) : (
              'No changes yet.'
            )}
          </p>
          <button className="toggle" onClick={() => closeRules(false)}>
            Cancel
          </button>
          <button
            className="fight-button"
            disabled={!draft.priorities.length || sameSelection(draft, selection)}
            onClick={() => closeRules(true)}
          >
            {step === 'result' ? 'Rematch!' : 'Done'}
          </button>
        </div>
      </dialog>

      <dialog
        className="fn-dialog fn-stats-dialog"
        ref={statsDialog}
        aria-labelledby="stats-title"
        onClose={() => setStatsOpen(false)}
        onClick={(event) => {
          if (event.target === event.currentTarget) statsDialog.current?.close();
        }}
      >
        <div className="fn-dialog-head">
          <h2 id="stats-title">
            Fight stats
            {result && (
              <small>
                {' '}
                · Bout #{result.fight.id.slice(0, 4).toUpperCase()} · {verdict}
              </small>
            )}
          </h2>
          <button className="toggle" onClick={() => statsDialog.current?.close()}>
            Back to the card
          </button>
        </div>
        {statsOpen && result && fought && (
          <FightStats
            result={result}
            pair={fought.pair}
            selection={fought.selection}
            arenaName={arena.name}
            shareUrl={shareUrlFor(result.fight.id)}
          />
        )}
      </dialog>
    </div>
  );
}
