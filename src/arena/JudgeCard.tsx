import { judgeLine } from './banter';
import { talk } from '../../data/ratings';
import { roster } from '../fighters';
import type { FightResult, Selection } from './api';
import {
  callStrength,
  decisionNote,
  decisionLabel,
  formatTime,
  modes,
  percent,
  priorities,
  requirementNames,
} from './labels';
import { providerIssue } from '../contribute';

const marks = {
  fits: ['✓', 'fits'],
  fails: ['✗', 'fails'],
  uncertain: ['?', 'unknown'],
} as Record<string, [string, string]>;

function Receipt({
  name,
  champ,
  provider,
}: {
  name: string;
  champ: boolean;
  provider: FightResult['providers']['A'];
}) {
  return (
    <section className="fn-receipt" aria-label={`Receipt for ${name}`}>
      <p className="fn-receipt-center">
        {name.toUpperCase()}
        {champ && ' · CHAMP'}
      </p>
      <p className="fn-receipt-rule" aria-hidden="true" />
      <p>{provider.plan && 'Pricing example · ' + provider.plan}</p>
      {provider.cost && (
        <>
          <strong>
            {provider.cost.monthly === undefined
              ? 'Estimate unavailable'
              : '$' + provider.cost.monthly.toFixed(2) + ' / month'}
          </strong>
          <p>{provider.cost.benchmark}</p>
          <p>
            <b>How we priced it</b>
          </p>
          <p>{provider.cost.detail}</p>
        </>
      )}
      {provider.vibes_tier !== undefined && <p>House vibes · {provider.vibes_tier} tier</p>}
      {provider.shit_talk_penalty !== undefined && (
        <p>
          House shit-talk penalty · {provider.shit_talk_penalty} ({talk[provider.shit_talk_penalty]}
          )
        </p>
      )}
      {provider.receipt ? (
        <p>{provider.receipt}</p>
      ) : (
        !provider.cost &&
        provider.vibes_tier === undefined &&
        provider.shit_talk_penalty === undefined && (
          <p>Archived fight. The original profile has been retired.</p>
        )
      )}
      <p className="fn-receipt-rule" aria-hidden="true" />
      {provider.caveats?.length ? (
        <details>
          <summary>Details and restrictions</summary>
          {provider.caveats.map((note) => (
            <p key={note}>{note}</p>
          ))}
        </details>
      ) : null}
      {provider.sources?.map((url, index) => (
        <a key={url} href={url} target="_blank" rel="noreferrer">
          {index + 1}. {new URL(url).hostname} ↗{' '}
        </a>
      ))}
    </section>
  );
}

export default function JudgeCard({
  result,
  pair,
  selection,
  champ = null,
  flipped,
  onFlip,
  onStats,
}: {
  result: FightResult;
  pair: [string, string];
  selection: Selection;
  // Which corner held the belt going into this bout; null for an untitled bout.
  champ?: 0 | 1 | null;
  flipped: boolean;
  onFlip: () => void;
  onStats: () => void;
}) {
  const sideFor = (id: string) => (result.providers.A.fighterId === id ? 'A' : 'B');
  const name = (id: string) => roster[id]?.name ?? id;
  const bout = result.fight.id.slice(0, 4).toUpperCase();
  const winnerId = result.winnerFighterId;
  const winnerSide = winnerId ? sideFor(winnerId) : null;
  const shaky = winnerSide
    ? selection.hardRequirements.filter(
        (id) => result.requirements[winnerSide][id]?.choice !== 'fits',
      )
    : [];
  const stamp =
    result.winner === 'tie'
      ? 'Draw'
      : result.winner === 'neither'
        ? 'Double K.O.'
        : result.winner === 'insufficient'
          ? result.decision?.reason === 'split' || result.decision?.reason === 'too-close'
            ? 'Split decision'
            : 'No contest'
          : `${name(winnerId!)}${shaky.length ? '*' : ''}`;
  const policyNote = decisionNote(result);
  if (flipped)
    return (
      <article className="fn-card fn-card-back" aria-labelledby="card-back-title">
        <header className="fn-card-head">
          <h2 id="card-back-title">Back of card · Bout #{bout} · Receipts</h2>
          <button className="fn-card-link" onClick={onFlip}>
            ↻ Flip back
          </button>
        </header>
        <div className="fn-receipts">
          {pair.map((id, index) => (
            <Receipt
              key={id}
              name={name(id)}
              champ={champ === index}
              provider={result.providers[sideFor(id)]}
            />
          ))}
        </div>
        <footer className="fn-card-foot">
          <p>Features cover all tiers. Prices and limits use the example plan.</p>
          <a
            href={providerIssue({
              change: 'Report incorrect provider data',
              affected: `Bout #${bout}: https://sandboxwars.dev/arena?fight=${result.fight.id}`,
            })}
            target="_blank"
            rel="noreferrer"
          >
            Wrong receipt? Fix the data ↗
          </a>
        </footer>
      </article>
    );
  return (
    <article className="fn-card" aria-labelledby="card-title">
      <header className="fn-card-head">
        <h2 id="card-title">Sandbox Wars · Scorecard</h2>
        <span>Bout #{bout}</span>
      </header>
      <dl className="fn-card-facts">
        <div>
          <dt>Corner</dt>
          <dd>
            {name(pair[0])}
            {champ === 0 ? ' (champ)' : ''} vs {name(pair[1])}
            {champ === 1 ? ' (champ)' : ''}
          </dd>
        </div>
        <div>
          <dt>Workload</dt>
          <dd>{modes[selection.workload]?.[0]}</dd>
        </div>
        <div>
          <dt>Priorities</dt>
          <dd>{selection.priorities.map((id) => priorities[id]).join(' + ')}</dd>
        </div>
        {(['vibes_tier', 'shit_talk_penalty'] as const).map(
          (field) =>
            result.providers.A[field] !== undefined && (
              <div key={field}>
                <dt>{field === 'vibes_tier' ? 'Vibes' : 'Shit-talk'}</dt>
                <dd>
                  {pair
                    .map((id) => {
                      const p = result.providers[sideFor(id)];
                      return (
                        name(id) +
                        ' ' +
                        (field === 'vibes_tier'
                          ? p.vibes_tier
                          : p.shit_talk_penalty + ' (' + talk[p.shit_talk_penalty!] + ')')
                      );
                    })
                    .join(' · ')}
                </dd>
              </div>
            ),
        )}
        {result.providers.A.cost && (
          <div>
            <dt>Est. monthly</dt>
            <dd>
              {pair
                .map((id) => {
                  const amount = result.providers[sideFor(id)].cost?.monthly;
                  return name(id) + ' ' + (amount === undefined ? 'N/A' : '$' + amount.toFixed(2));
                })
                .join(' · ')}
            </dd>
          </div>
        )}
        {selection.hardRequirements.length === 0 && (
          <div>
            <dt>House rules</dt>
            <dd>None. Open weight.</dd>
          </div>
        )}
      </dl>
      {selection.hardRequirements.length > 0 && (
        <table className="fn-card-rules">
          <caption>Must-haves · ✓ meets rule, ✗ misses</caption>
          <thead>
            <tr>
              <th scope="col">House rule</th>
              {pair.map((id) => (
                <th scope="col" key={id}>
                  {name(id)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {selection.hardRequirements.map((rule) => (
              <tr key={rule}>
                <th scope="row">{requirementNames[rule]}</th>
                {pair.map((id) => {
                  const choice = result.requirements[sideFor(id)][rule]?.choice ?? 'uncertain';
                  const [mark, word] = marks[choice] ?? marks.uncertain;
                  const circled = id === winnerId && choice !== 'fits';
                  return (
                    <td key={id} className={`mark-${word} ${circled ? 'circled' : ''}`}>
                      <span aria-hidden="true">{mark}</span>
                      <span className="sr-only">{word}</span>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <div className="fn-decision">
        <span>{winnerId ? 'Winner' : 'Result'}</span>
        <strong className="fn-stamp">{stamp}</strong>
        <span className={`fn-ruling ${result.cache.hit ? 'replay' : ''}`}>
          {result.cache.hit
            ? `▶ Instant replay · ruled ${formatTime(result.cache.createdAt)}`
            : decisionLabel(result)}
        </span>
      </div>
      <p className="fn-quip">Jev says “{judgeLine(result)}”</p>
      {policyNote && <p className="fn-method">{policyNote}</p>}
      {shaky.length > 0 && (
        <p className="fn-asterisk">
          *Jev picked {name(winnerId!)}, but {shaky.map((id) => requirementNames[id]).join(', ')}{' '}
          {shaky.length > 1 ? 'aren’t' : 'isn’t'} confirmed for them. Check before you bet on it.
        </p>
      )}
      {result.rawWinner && !result.decision?.review && (
        <p className="fn-card-note">
          Verdict confidence {percent(result.rawWinner.confidence)} (
          {callStrength(result.rawWinner.confidence).toLowerCase()}).
        </p>
      )}
      <footer className="fn-card-foot">
        <span className="fn-card-links">
          <button className="fn-card-link red" onClick={onFlip}>
            ↻ View sources
          </button>
          <button className="fn-card-link" onClick={onStats}>
            ▤ Fight stats
          </button>
        </span>
        <span className="fn-signature">— {result.rawWinner ? 'Jev' : 'The house'}</span>
      </footer>
    </article>
  );
}
