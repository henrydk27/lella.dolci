CREATE TABLE `configuracao_caixas` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`caixa_fisica_4_id` integer,
	`caixa_fisica_6_id` integer,
	`fita_id` integer,
	FOREIGN KEY (`caixa_fisica_4_id`) REFERENCES `embalagens`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`caixa_fisica_6_id`) REFERENCES `embalagens`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`fita_id`) REFERENCES `embalagens`(`id`) ON UPDATE no action ON DELETE set null
);
