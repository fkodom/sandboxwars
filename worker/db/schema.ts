import { sqliteTable, text, integer, index, primaryKey } from 'drizzle-orm/sqlite-core';

export const evaluations = sqliteTable(
  'evaluations',
  {
    cacheKey: text('cache_key').primaryKey(),
    normalizedRequest: text('normalized_request').notNull(),
    judgeRequest: text('judge_request').notNull(),
    judgeResponse: text('judge_response').notNull(),
    datasetHash: text('dataset_hash').notNull(),
    promptVersion: text('prompt_version').notNull(),
    model: text('model').notNull(),
    cacheEpoch: text('cache_epoch').notNull(),
    createdAt: text('created_at').notNull(),
  },
  (table) => [index('evaluations_dataset_created_idx').on(table.datasetHash, table.createdAt)],
);

export const fights = sqliteTable(
  'fights',
  {
    id: text('id').primaryKey(),
    normalizedRequest: text('normalized_request').notNull(),
    fighterA: text('fighter_a').notNull(),
    fighterB: text('fighter_b').notNull(),
    winnerFighterId: text('winner_fighter_id'),
    outcome: text('outcome', { enum: ['win', 'tie', 'insufficient', 'neither'] }).notNull(),
    workload: text('workload').notNull(),
    cacheKey: text('cache_key').notNull(),
    datasetHash: text('dataset_hash').notNull(),
    responseSnapshot: text('response_snapshot').notNull(),
    createdAt: text('created_at').notNull(),
  },
  (table) => [
    index('fights_created_id_idx').on(table.createdAt, table.id),
    index('fights_a_outcome_idx').on(table.fighterA, table.outcome),
    index('fights_b_outcome_idx').on(table.fighterB, table.outcome),
  ],
);

// Fresh (paid) Jev judgments per visitor per UTC day; visitor is a day-salted IP hash.
export const jevUsage = sqliteTable(
  'jev_usage',
  {
    visitor: text('visitor').notNull(),
    day: text('day').notNull(),
    count: integer('count').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.visitor, table.day] }),
    index('jev_usage_day_idx').on(table.day),
  ],
);
