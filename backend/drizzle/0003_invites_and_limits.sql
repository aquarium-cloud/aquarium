CREATE TABLE `invitations` (
	`id` text PRIMARY KEY NOT NULL,
	`digest` text NOT NULL,
	`email` text,
	`limits` text NOT NULL,
	`expires_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `invitations_digest_unique` ON `invitations` (`digest`);--> statement-breakpoint
CREATE UNIQUE INDEX `invitations_email_unique` ON `invitations` (`email`);--> statement-breakpoint
CREATE TABLE `members` (
	`user_id` text PRIMARY KEY NOT NULL,
	`owner` integer DEFAULT false NOT NULL,
	`limits` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_projects` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`name` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
INSERT INTO `__new_projects`("id", "owner", "name", "created_at") SELECT "id", "owner", "name", "created_at" FROM `projects`;--> statement-breakpoint
DROP TABLE `projects`;--> statement-breakpoint
ALTER TABLE `__new_projects` RENAME TO `projects`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE UNIQUE INDEX `owner_name` ON `projects` (`owner`,`name`);--> statement-breakpoint
DROP INDEX `project_payment`;--> statement-breakpoint
ALTER TABLE `events` DROP COLUMN `amount`;--> statement-breakpoint
ALTER TABLE `events` DROP COLUMN `payment_key`;--> statement-breakpoint
ALTER TABLE `resources` DROP COLUMN `region`;--> statement-breakpoint
ALTER TABLE `resources` DROP COLUMN `next_plan`;--> statement-breakpoint
ALTER TABLE `resources` DROP COLUMN `paid_until`;