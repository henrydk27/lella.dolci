import { eq } from "drizzle-orm";
import { db } from "@/db";
import { configuracaoCaixas } from "@/db/schema";
import { calcularCustoUnitario, type Embalagem } from "./embalagens";

export type ConfiguracaoCaixas = typeof configuracaoCaixas.$inferSelect;

// Sempre uma unica linha (a primeira que existir) - nao faz sentido ter mais
// de uma configuracao de caixas no sistema.
export async function buscarConfiguracaoCaixas(): Promise<ConfiguracaoCaixas | null> {
  const [linha] = await db.select().from(configuracaoCaixas);
  return linha ?? null;
}

export async function salvarConfiguracaoCaixas(dados: {
  caixaFisica4Id: number | null;
  caixaFisica6Id: number | null;
  fitaId: number | null;
}) {
  const existente = await buscarConfiguracaoCaixas();
  if (existente) {
    await db.update(configuracaoCaixas).set(dados).where(eq(configuracaoCaixas.id, existente.id));
  } else {
    await db.insert(configuracaoCaixas).values(dados);
  }
}

// Custo fixo de montar uma caixa fechada de um certo tamanho (caixa fisica +
// fita), que soma uma vez por caixa - nao multiplica pela quantidade de
// unidades nem muda com o sabor escolhido.
export function custoFixoPorTamanho(
  config: ConfiguracaoCaixas | null,
  embalagensPorId: Map<number, Embalagem>,
  tamanho: number
): number {
  if (!config) return 0;
  const caixaFisicaId = tamanho === 4 ? config.caixaFisica4Id : tamanho === 6 ? config.caixaFisica6Id : null;
  const caixaFisica = caixaFisicaId ? embalagensPorId.get(caixaFisicaId) : undefined;
  const fita = config.fitaId ? embalagensPorId.get(config.fitaId) : undefined;
  return (caixaFisica ? calcularCustoUnitario(caixaFisica) : 0) + (fita ? calcularCustoUnitario(fita) : 0);
}
