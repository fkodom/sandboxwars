import type { FightResult, Selection } from './api';

// [name, short description, optional hover text]
export const modes: Record<string, [string, string, string?]> = {
  rl: [
    'RL',
    'Reinforcement learning',
    'Lots of sandboxes running practice episodes (rollouts) for an agent in training. The GPU training itself happens elsewhere.',
  ],
  'long-agents': ['Long agents', 'Sessions that wait around'],
  'short-agents': ['Short agents', 'Lots of quick sessions'],
  'one-shot': ['One-shot', 'Run it once, done'],
};
export const priorities: Record<string, string> = {
  'cost-efficiency': 'Cost',
  'claimed-speed': 'Speed*',
  'workspace-recovery': 'Recovery',
  'custom-environments': 'Custom environments',
  'outbound-network-control': 'Outbound control',
};
export const groups = [
  ['Access', ['hosted', 'self_hosted', 'byoc', 'free_tier']],
  ['Gear', ['gpu', 'custom_images']],
  [
    'Save state',
    [
      'persistent_filesystem',
      'shared_filesystem',
      'filesystem_snapshots',
      'memory_snapshot_or_live_resume',
    ],
  ],
  [
    'Network',
    ['egress_allowlist', 'network_isolation', 'exposed_https_service', 'secrets_management'],
  ],
] as const;
export const requirementNames: Record<string, string> = {
  hosted: 'Hosted',
  free_tier: 'Free tier',
  self_hosted: 'Self-hosted',
  byoc: 'BYOC',
  gpu: 'GPU',
  custom_images: 'Custom images',
  shared_filesystem: 'Shared writable mounts',
  persistent_filesystem: 'Persistent disk',
  filesystem_snapshots: 'File snapshots',
  memory_snapshot_or_live_resume: 'Memory snapshots or live resume',
  egress_allowlist: 'Outbound allowlist',
  network_isolation: 'Block outbound traffic',
  exposed_https_service: 'Public HTTPS',
  secrets_management: 'Secrets',
};
export type Outcome = FightResult['winner'];
export type Decision = NonNullable<FightResult['decision']>;
export const outcomeTitle = (outcome: Outcome, winnerName: string, decision?: Decision) =>
  outcome === 'tie'
    ? 'Draw!'
    : outcome === 'neither'
      ? 'Double K.O.'
      : outcome === 'insufficient'
        ? decision?.reason === 'split' || decision?.reason === 'too-close'
          ? 'Split decision'
          : 'No contest'
        : decision?.reason === 'cards'
          ? `${winnerName} wins on the cards!`
          : `${winnerName} wins!`;
export function decisionLabel(result: FightResult) {
  if (result.decision?.review)
    return result.decision.reason === 'split' ? 'Split decision' : 'Confirmed by Jev';
  switch (result.decision?.reason) {
    case 'cost':
      return 'Lower cost';
    case 'cost-tie':
      return 'Within 5%';
    case 'dominance':
      return 'House rules';
    case 'unpriced':
      return 'Price unknown';
    case 'equal':
      return 'Even match';
    case 'feature':
      return 'Feature win';
    case 'requirements':
      return 'House rules';
    default:
      return 'Jev’s pick';
  }
}
export function decisionNote(result: FightResult) {
  const { decision, providers, winner } = result;
  const name = winner === 'A' || winner === 'B' ? providers[winner].name : '';
  if (decision?.review)
    return decision.reason === 'split'
      ? 'Jev picked a different fighter when the order flipped. No winner.'
      : 'Jev picked the same fighter in both orders.';
  switch (decision?.reason) {
    case 'cost':
      return 'Lower estimated monthly bill.';
    case 'cost-tie':
      return 'Within 5% on cost. No other priority breaks the tie.';
    case 'dominance':
      return `${name} leads with no tradeoff.`;
    case 'unpriced':
      return 'No comparable price for this workload. See sources for details.';
    case 'equal':
      return 'The selected facts match. Try another priority to break the tie.';
    case 'feature':
      return `Only ${name} supports ${decision.feature === 'network_isolation' ? 'blocking outbound traffic' : decision.feature === 'egress_allowlist' ? 'outbound allowlists' : 'custom images'}.`;
    case 'requirements':
      return winner === 'neither'
        ? 'Neither fighter meets every must-have. Remove a rule or change fighters.'
        : `Only ${name} meets every must-have.`;
    default:
      return null;
  }
}
export const factLabel = (key: string) =>
  (
    ({
      memory_snapshots: 'Memory snapshots or live resume',
      max_session_hours: 'Session limit (hours)',
      max_concurrency: 'Concurrent sessions',
      estimated_monthly_usd: 'Estimated monthly bill (USD)',
      included_usd: 'Included usage credit (USD)',
      metered_usd: 'Metered after bundled units (USD)',
      summary: 'Pricing',
      startup_claim: 'Startup claim',
      monthly_minimum_usd: 'Monthly minimum (USD)',
      pause_resume: 'Pause and resume',
      models: 'Billing models',
    }) as Record<string, string>
  )[key] ??
  requirementNames[key] ??
  key.replaceAll('_', ' ').replace(/^./, (c) => c.toUpperCase());
// Describes how concentrated an answer was, not whether it is right.
export const callStrength = (confidence: number) =>
  confidence >= 0.75 ? 'One-sided' : confidence >= 0.5 ? 'Mixed' : 'Wide open';
export const percent = (value: number) => `${Math.round(value * 100)}%`;
export const rulesLine = (selection: Selection) =>
  [
    modes[selection.workload]?.[0],
    selection.priorities.map((id) => priorities[id]).join(' + '),
    selection.hardRequirements.length
      ? selection.hardRequirements.map((id) => requirementNames[id]).join(', ')
      : 'Open weight',
  ].join(' · ');
export const formatTime = (iso: string) =>
  new Date(iso).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
