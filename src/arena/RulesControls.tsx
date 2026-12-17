import { ratingRules } from '../../data/ratings';
import { assumptions } from '../../data/cost';
import type { Catalog, Selection } from './api';
import { groups, modes, priorities, requirementNames } from './labels';

type Priority = Selection['priorities'][number];
type Requirement = Selection['hardRequirements'][number];

// Manual rule selectors, shared by the first-run rules screen and the
// "Change the card" dialog. `added` marks house rules switched on since the last fight.
export default function RulesControls({
  catalog,
  selection,
  onChange,
  added = [],
}: {
  catalog: Catalog;
  selection: Selection;
  onChange: (next: Selection) => void;
  added?: readonly string[];
}) {
  function ratingFilter(prefix: 'vibes_' | 'talk_', label: string) {
    const options = (Object.keys(ratingRules) as (keyof typeof ratingRules)[]).filter((id) =>
      id.startsWith(prefix),
    );
    const value = selection.hardRequirements.find((id) => id.startsWith(prefix)) ?? '';
    return (
      <label>
        {label}
        <select
          value={value}
          onChange={(event) => {
            const match = options.find((id) => id === event.target.value);
            const rest = selection.hardRequirements.filter((id) => !id.startsWith(prefix));
            onChange({ ...selection, hardRequirements: match ? [...rest, match] : rest });
          }}
        >
          <option value="">Any</option>
          {options.map((id) => (
            <option key={id} value={id}>
              {ratingRules[id]}
            </option>
          ))}
        </select>
      </label>
    );
  }
  const togglePriority = (id: Priority) =>
    onChange({
      ...selection,
      priorities: selection.priorities.includes(id)
        ? selection.priorities.filter((item) => item !== id)
        : selection.priorities.length < 2
          ? [...selection.priorities, id]
          : selection.priorities,
    });
  const toggleRequirement = (id: Requirement) =>
    onChange({
      ...selection,
      hardRequirements: selection.hardRequirements.includes(id)
        ? selection.hardRequirements.filter((item) => item !== id)
        : [...selection.hardRequirements, id],
    });
  return (
    <div className="manual-rules">
      <section className="hud">
        <h2 className="panel-heading">
          Game mode <small>pick one</small>
        </h2>
        <div className="mode-grid" role="group" aria-label="Game mode">
          {Object.entries(catalog.workloads).map(([id, label]) => (
            <button
              key={id}
              className={`toggle mode ${selection.workload === id ? 'on' : ''}`}
              aria-pressed={selection.workload === id}
              title={modes[id]?.[2] ?? label}
              onClick={() => onChange({ ...selection, workload: id as Selection['workload'] })}
            >
              <strong>{modes[id]?.[0] ?? id}</strong>
              <small>{modes[id]?.[1] ?? label}</small>
            </button>
          ))}
        </div>
      </section>
      <section className="hud">
        <h2 className="panel-heading">
          What are we fighting over?{' '}
          <small>{selection.priorities.length} of 2 · equal weight</small>
        </h2>
        <div className="toggle-list priority-options">
          {Object.entries(catalog.priorities).map(([id, label]) => {
            const on = selection.priorities.includes(id as Priority);
            return (
              <button
                key={id}
                title={label}
                className={`toggle ${on ? 'on' : ''}`}
                aria-pressed={on}
                disabled={selection.priorities.length === 2 && !on}
                onClick={() => togglePriority(id as Priority)}
              >
                {priorities[id] ?? label}
              </button>
            );
          })}
        </div>
        <p className="muted fine">
          {selection.priorities.includes('cost-efficiency') && (
            <>Monthly estimate · {assumptions(selection.workload)}. Within 5% counts as a tie. </>
          )}
          *Speed uses vendor claims. S is best. Less shit-talk wins (0 beats 2).
          {selection.priorities.length === 2 && ' Two is the max: tap one off to swap.'}
        </p>
      </section>
      <section className="hud">
        <h2 className="panel-heading">
          House rules <small>optional must-haves</small>
        </h2>
        {groups.map(([name, ids]) => (
          <div className="requirement-group" key={name}>
            <p className="arena-eyebrow">{name}</p>
            <div className="toggle-list">
              {ids
                .filter((id) => id in catalog.hardRequirements)
                .map((id) => {
                  const on = selection.hardRequirements.includes(id);
                  return (
                    <button
                      key={id}
                      title={catalog.hardRequirements[id]}
                      className={`toggle ${on ? 'on' : ''}`}
                      aria-pressed={on}
                      onClick={() => toggleRequirement(id)}
                    >
                      {requirementNames[id]}
                      {on && added.includes(id) && <span className="new-tag">New</span>}
                    </button>
                  );
                })}
            </div>
          </div>
        ))}
        <div className="requirement-group">
          <p className="arena-eyebrow">House ratings</p>
          <div className="rating-filters">
            {ratingFilter('vibes_', 'Vibes')}
            {ratingFilter('talk_', 'Shit-talk')}
          </div>
        </div>
        <p className="muted fine">
          House ratings are our opinions. These must-haves require an exact match. Free tier
          requires ongoing free usage. Trials and one-time credits don’t count. File snapshots
          restore files. Memory snapshots restore running processes. Public HTTPS means exposing a
          service inside the sandbox.
        </p>
      </section>
    </div>
  );
}
