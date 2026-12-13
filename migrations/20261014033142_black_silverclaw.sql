CREATE TABLE `jev_usage` (
	`visitor` text NOT NULL,
	`day` text NOT NULL,
	`count` integer NOT NULL,
	CONSTRAINT `jev_usage_pk` PRIMARY KEY(`visitor`, `day`)
);
--> statement-breakpoint
CREATE INDEX `jev_usage_day_idx` ON `jev_usage` (`day`);