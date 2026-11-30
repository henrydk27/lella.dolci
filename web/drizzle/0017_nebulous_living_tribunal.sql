CREATE TABLE `produto_receitas` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`produto_id` integer NOT NULL,
	`receita_id` integer NOT NULL,
	`quantidade` real DEFAULT 1 NOT NULL,
	FOREIGN KEY (`produto_id`) REFERENCES `produtos`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`receita_id`) REFERENCES `receitas`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
INSERT INTO `produto_receitas` (`produto_id`, `receita_id`, `quantidade`)
SELECT `id`, `receita_id`, 1 FROM `produtos` WHERE `receita_id` IS NOT NULL;
--> statement-breakpoint
ALTER TABLE `produtos` DROP COLUMN `receita_id`;