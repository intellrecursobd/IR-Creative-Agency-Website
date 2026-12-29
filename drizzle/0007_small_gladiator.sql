ALTER TABLE `survey_leads` ADD `request_key` text;--> statement-breakpoint
ALTER TABLE `survey_leads` ADD `sheets_synced_at` text;--> statement-breakpoint
ALTER TABLE `survey_leads` ADD `sheets_sync_error` text;--> statement-breakpoint
CREATE UNIQUE INDEX `survey_leads_request_key_unique` ON `survey_leads` (`request_key`);