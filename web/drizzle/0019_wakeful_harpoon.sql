ALTER TABLE `pedidos` ADD `data_pagamento` text;
--> statement-breakpoint
-- Para pedidos ja marcados como pago antes dessa coluna existir, usa a data
-- do pagamento mais recente lancado (melhor aproximacao disponivel, ja que
-- a troca de status em si nunca guardou data).
UPDATE `pedidos`
SET `data_pagamento` = (
  SELECT MAX(`data`) FROM `pagamentos` WHERE `pagamentos`.`pedido_id` = `pedidos`.`id`
)
WHERE `status` = 'pago' AND `data_pagamento` IS NULL;