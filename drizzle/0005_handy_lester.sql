CREATE TABLE `survey_leads` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`phone` text NOT NULL,
	`business` text NOT NULL,
	`platform` text NOT NULL,
	`license` text DEFAULT '' NOT NULL,
	`social` text DEFAULT '' NOT NULL,
	`site_type` text NOT NULL,
	`budget` text NOT NULL,
	`timeline` text DEFAULT '' NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE TABLE `survey_rate_limits` (
	`key` text PRIMARY KEY NOT NULL,
	`attempts` integer DEFAULT 1 NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL
);
