import { useEffect, useId, useState } from 'react';
import { ratingRules } from '../../data/ratings';
import { assumptions } from '../../data/cost';
import type { Catalog, Selection } from './api';
import { groups, modes, priorities, requirementNames } from './labels';

type Priority = Selection['priorities'][number];
type Requirement = Selection['hardRequirements'][number];

const tips: Record<string, string> = {
  'claimed-speed':
    'Speed comes from vendor claims. Providers may measure different parts of startup.',
  vibes_tier: 'We rank vibes from S (best) through A, B, C, D and F (worst).',
  shit_talk_penalty:
    'Less shit-talk wins. We rate it 0 for none, 1 for reasonable, and 2 for annoying.',
};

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
  const tipId = useId();
  const [tip, setTip] = useState<{ id: string; anchor: HTMLElement; pinned?: boolean } | null>(
    null,
  );
  useEffect(() => {
    if (!tip) return;
    const dismiss = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setTip(null);
      }
    };
    const outside = (event: PointerEvent) => {
      if (!tip.anchor.contains(event.target as Node)) setTip(null);
    };
    document.addEventListener('keydown', dismiss);
    document.addEventListener('pointerdown', outside);
    return () => {
      document.removeEventListener('keydown', dismiss);
      document.removeEventListener('pointerdown', outside);
    };
  }, [tip]);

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
            const help = tips[id];
            const open = tip?.id === id;
            const description = tipId + id;
            const button = (
              <button
                key={id}
                title={help ? undefined : label}
                aria-describedby={help ? description : undefined}
                className={`toggle ${on ? 'on' : ''}`}
                aria-pressed={on}
                disabled={selection.priorities.length === 2 && !on}
                onClick={() => togglePriority(id as Priority)}
              >
                {priorities[id] ?? label}
              </button>
            );
            if (!help) return button;
            return (
              <div
                key={id}
                className="priority-with-tip"
                onPointerEnter={(e) => {
                  if (e.pointerType === 'mouse') setTip({ id, anchor: e.currentTarget });
                }}
                onPointerLeave={(e) => {
                  if (e.pointerType === 'mouse' && open && !tip.pinned) setTip(null);
                }}
                onFocus={(e) => {
                  if (e.target.matches(':focus-visible')) setTip({ id, anchor: e.currentTarget });
                }}
                onBlur={(e) => {
                  if (open && !e.currentTarget.contains(e.relatedTarget)) setTip(null);
                }}
              >
                {button}
                <button
                  type="button"
                  className="priority-help"
                  aria-label={`Explain ${priorities[id]}`}
                  aria-describedby={description}
                  aria-expanded={open}
                  aria-controls={description}
                  onClick={(e) =>
                    setTip(
                      open && tip.pinned
                        ? null
                        : { id, anchor: e.currentTarget.parentElement!, pinned: true },
                    )
                  }
                >
                  ?
                </button>
                <span
                  role="tooltip"
                  id={description}
                  hidden={!open}
                  style={
                    open
                      ? {
                          left: `clamp(0px, ${tip.anchor.offsetLeft + tip.anchor.offsetWidth / 2}px - 118px, 100% - 236px)`,
                          bottom: `calc(100% - ${tip.anchor.offsetTop}px)`,
                        }
                      : undefined
                  }
                >
                  {help}
                </span>
              </div>
            );
          })}
        </div>
        {(selection.priorities.includes('cost-efficiency') ||
          selection.priorities.length === 2) && (
          <p className="muted fine">
            {selection.priorities.includes('cost-efficiency') && (
              <>Monthly estimate · {assumptions(selection.workload)}. Within 5% counts as a tie. </>
            )}
            {selection.priorities.length === 2 && ' Deselect a priority to swap it.'}
          </p>
        )}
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
