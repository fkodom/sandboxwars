CREATE TABLE `evaluations` (
	`cache_key` text PRIMARY KEY,
	`normalized_request` text NOT NULL,
	`judge_request` text NOT NULL,
	`judge_response` text NOT NULL,
	`dataset_hash` text NOT NULL,
	`prompt_version` text NOT NULL,
	`model` text NOT NULL,
	`cache_epoch` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `evaluations_dataset_created_idx` ON `evaluations` (`dataset_hash`,`created_at`);