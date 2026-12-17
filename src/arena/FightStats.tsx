import { useEffect, useState } from 'react';
import { roster } from '../fighters';
import { ApiError, getCaseFile } from './api';
import type { CaseFile, FightResult, Packet, Selection } from './api';
import {
  callStrength,
  decisionNote,
  decisionLabel,
  factLabel,
  formatTime,
  modes,
  percent,
  priorities,
  requirementNames,
} from './labels';

function Bars({ rows }: { rows: { label: string; value: number; lead?: boolean }[] }) {
  return (
    <div className="fn-bars">
      {rows.map((row) => (
        <div className={`fn-bar ${row.lead ? 'lead' : ''}`} key={row.label}>
          <span className="fn-bar-label">{row.label}</span>
          <span className="fn-bar-track" aria-hidden="true">
            <span style={{ width: `${Math.round(row.value * 100)}%` }} />
          </span>
          <span className="fn-bar-value">{percent(row.value)}</span>
        </div>
      ))}
    </div>
  );
}

function displayFact(value: Packet['facts'][string]) {
  if (value == null) return '—';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  return Array.isArray(value) ? value.join(', ').replaceAll('_', ' ') : String(value);
}
export default function FightStats({
  result,
  pair,
  selection,
  arenaName,
  shareUrl,
}: {
  result: FightResult;
  pair: [string, string];
  selection: Selection;
  arenaName: string;
  shareUrl: string;
}) {
  const [caseFile, setCaseFile] = useState<CaseFile | null>(null);
  const [caseError, setCaseError] = useState<ApiError | null>(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    const request = new AbortController();
    setCaseFile(null);
    setCaseError(null);
    getCaseFile(result.fight.id, request.signal)
      .then(setCaseFile)
      .catch((failure) => {
        if (!request.signal.aborted)
          setCaseError(failure instanceof ApiError ? failure : new ApiError(0, 'network'));
      });
    return () => request.abort();
  }, [result.fight.id]);
  const sideFor = (id: string) => (result.providers.A.fighterId === id ? 'A' : 'B');
  const name = (id: string) => roster[id]?.name ?? id;
  const review = result.decision?.review;
  const voteRows = (ballot: NonNullable<FightResult['rawWinner']>) =>
    Object.entries(ballot.probabilities).map(([key, value]) => ({
      label: key === 'A' || key === 'B' ? name(result.providers[key].fighterId) : key,
      value,
      lead: key === ballot.choice,
    }));
  async function copy() {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }
  return (
    <div className="fn-stats">
      <div className="fn-stats-row">
        <section className="hud">
          {result.rawWinner && review ? (
            <>
              <h3>{decisionLabel(result)}</h3>
              <p>First pick</p>
              <Bars rows={voteRows(result.rawWinner)} />
              <p>Reversed order</p>
              <Bars rows={voteRows(review)} />
              <p className="fn-stats-note">
                Below 65% on the first pick, Jev checks again with the fighters swapped.
              </p>
            </>
          ) : result.rawWinner ? (
            <>
              <h3>Jev’s pick</h3>
              <Bars rows={voteRows(result.rawWinner)} />
              <p className="fn-stats-note">
                <span className="fn-strength">{callStrength(result.rawWinner.confidence)}</span>{' '}
                Verdict confidence {percent(result.rawWinner.confidence)}. Confidence measures how
                strongly Jev favored one answer.
              </p>
            </>
          ) : (
            <>
              <h3>{decisionLabel(result)}</h3>
              <p>{decisionNote(result)}</p>
            </>
          )}
        </section>
        <section className="hud">
          <h3>The bout</h3>
          <dl className="fn-bout">
            <div>
              <dt>Ruling</dt>
              <dd>
                {result.cache.hit
                  ? `Instant replay, first ruled ${formatTime(result.cache.createdAt)}`
                  : decisionLabel(result)}
              </dd>
            </div>
            <div>
              <dt>Fought</dt>
              <dd>
                {formatTime(result.fight.createdAt)} · {arenaName}
              </dd>
            </div>
            {result.rawWinner && (
              <div>
                <dt>Jev read</dt>
                <dd>
                  {result.usage.input_tokens.toLocaleString()} tokens, wrote{' '}
                  {result.usage.output_tokens.toLocaleString()}
                </dd>
              </div>
            )}
            <div>
              <dt>Judge</dt>
              <dd>
                {result.rawWinner ? result.cache.model : 'House rules'} ·{' '}
                {result.cache.promptVersion}
              </dd>
            </div>
            <div>
              <dt>Evidence set</dt>
              <dd>{result.cache.datasetHash.slice(0, 8)}…</dd>
            </div>
            <div>
              <dt>Share</dt>
              <dd className="fn-share">
                <code>{shareUrl.replace(/^https?:\/\//, '')}</code>
                <button className="toggle" onClick={copy}>
                  {copied ? 'Copied' : 'Copy'}
                </button>
              </dd>
            </div>
          </dl>
        </section>
      </div>

      <section className="fn-case" aria-labelledby="case-title">
        <h3 id="case-title">The case file</h3>
        <p className="muted">
          Comparison details for this matchup. Vibes and shit-talk are house opinions.
        </p>
        <div className="fn-case-paper">
          <div>
            <p className="fn-case-label">The question</p>
            <p>
              Which is the better pick for{' '}
              <b>{caseFile?.scenario.workload ?? modes[selection.workload]?.[0]}</b>, weighing{' '}
              <b>{selection.priorities.map((id) => priorities[id]).join(' and ')}</b>
              {selection.priorities.length > 1 ? ' equally' : ''}?{' '}
              {selection.hardRequirements.length
                ? `Must have: ${selection.hardRequirements.map((id) => requirementNames[id]).join(', ')}.`
                : 'No must-haves.'}
            </p>
          </div>
          <div>
            <p className="fn-case-label">How to read the plans</p>
            <ul>
              <li>Features cover the product across plans.</li>
              <li>Prices and limits use the named plan. Some features cost extra.</li>
              <li>
                Cost includes recurring plan allowances. Free tier filters providers separately.
              </li>
            </ul>
          </div>
        </div>
        {caseFile ? (
          <table className="fn-packet-list" aria-label="Provider comparison">
            <thead>
              <tr>
                <th scope="col">Selected facts</th>
                {pair.map((id) => (
                  <th scope="col" key={id}>
                    {name(id)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">Example plan</th>
                {pair.map((id) => (
                  <td key={id}>{caseFile.providers[sideFor(id)].plan}</td>
                ))}
              </tr>
              {[
                ...new Set(Object.values(caseFile.providers).flatMap((p) => Object.keys(p.facts))),
              ].map((field) => (
                <tr key={field}>
                  <th scope="row">{factLabel(field)}</th>
                  {pair.map((id) => (
                    <td key={id}>{displayFact(caseFile.providers[sideFor(id)].facts[field])}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        ) : caseError ? (
          <p className="inline-error">
            {caseError.reason === 'gone'
              ? 'The research has been updated since this fight, so its original file is retired.'
              : 'The case file could not be loaded.'}
          </p>
        ) : (
          <p className="muted">Pulling the file…</p>
        )}
      </section>
    </div>
  );
}
