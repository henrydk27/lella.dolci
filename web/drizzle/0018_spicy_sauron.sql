ALTER TABLE `pedido_itens` ADD `preco_referencia` real;
--> statement-breakpoint
UPDATE `pedido_itens`
SET `preco_referencia` = (SELECT `preco` FROM `produtos` WHERE `produtos`.`id` = `pedido_itens`.`produto_id`)
WHERE `preco_referencia` IS NULL;