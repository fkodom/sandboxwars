CREATE TABLE `fights` (
	`id` text PRIMARY KEY,
	`normalized_request` text NOT NULL,
	`fighter_a` text NOT NULL,
	`fighter_b` text NOT NULL,
	`winner_fighter_id` text,
	`outcome` text NOT NULL,
	`workload` text NOT NULL,
	`cache_key` text NOT NULL,
	`dataset_hash` text NOT NULL,
	`response_snapshot` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `fights_created_id_idx` ON `fights` (`created_at`,`id`);--> statement-breakpoint
CREATE INDEX `fights_a_outcome_idx` ON `fights` (`fighter_a`,`outcome`);--> statement-breakpoint
CREATE INDEX `fights_b_outcome_idx` ON `fights` (`fighter_b`,`outcome`);