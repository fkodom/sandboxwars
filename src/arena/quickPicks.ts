import type { Selection } from './api';

export const quickPicks: { label: string; description: string; selection: Selection }[] = [
  {
    label: 'Just Run My Damn Code',
    description: 'Cheap one-shot scripts',
    selection: { workload: 'one-shot', priorities: ['cost-efficiency'], hardRequirements: [] },
  },
  {
    label: 'Vibe Coding',
    description: 'Long sessions with HTTPS previews',
    selection: {
      workload: 'long-agents',
      priorities: ['cost-efficiency'],
      hardRequirements: ['exposed_https_service'],
    },
  },
  {
    label: 'Ralph Wiggum Loop',
    description: 'Memory snapshots or live resume',
    selection: {
      workload: 'long-agents',
      priorities: ['cost-efficiency'],
      hardRequirements: ['memory_snapshot_or_live_resume'],
    },
  },
  {
    label: 'Infinite Interns',
    description: 'Fast, low-cost short agents',
    selection: {
      workload: 'short-agents',
      priorities: ['cost-efficiency', 'claimed-speed'],
      hardRequirements: [],
    },
  },
  {
    label: 'Trust No One',
    description: 'Block outbound traffic and manage secrets',
    selection: {
      workload: 'short-agents',
      priorities: ['outbound-network-control'],
      hardRequirements: ['network_isolation', 'secrets_management'],
    },
  },
  {
    label: 'GPU Goes Brrr',
    description: 'GPU access with custom environments',
    selection: {
      workload: 'long-agents',
      priorities: ['custom-environments'],
      hardRequirements: ['gpu'],
    },
  },
  {
    label: 'The Agent Swarm',
    description: 'Share a writable filesystem',
    selection: {
      workload: 'long-agents',
      priorities: ['cost-efficiency', 'workspace-recovery'],
      hardRequirements: ['shared_filesystem'],
    },
  },
  {
    label: 'Broke Founder',
    description: 'Free tier and low paid rates',
    selection: {
      workload: 'short-agents',
      priorities: ['cost-efficiency'],
      hardRequirements: ['free_tier'],
    },
  },
  {
    label: 'Bring Your Own Everything',
    description: 'Your cloud and container images',
    selection: {
      workload: 'long-agents',
      priorities: ['custom-environments'],
      hardRequirements: ['byoc', 'custom_images'],
    },
  },
  {
    label: 'Reinforcement Learning',
    description: 'Low-cost CPU rollouts with recovery',
    selection: {
      workload: 'rl',
      priorities: ['cost-efficiency', 'workspace-recovery'],
      hardRequirements: [],
    },
  },
  {
    label: 'Cold Start Olympics',
    description: 'Fast starts with custom images',
    selection: {
      workload: 'one-shot',
      priorities: ['claimed-speed'],
      hardRequirements: ['custom_images'],
    },
  },
  {
    label: 'Oops, I Crashed',
    description: 'Persistent files and recovery',
    selection: {
      workload: 'long-agents',
      priorities: ['workspace-recovery'],
      hardRequirements: ['persistent_filesystem'],
    },
  },
];
