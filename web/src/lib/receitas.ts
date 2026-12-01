import { eq, asc } from "drizzle-orm";
import { db } from "@/db";
import { receitas, receitaIngredientes, ingredientes, GRUPOS_RECEITA, type GrupoReceita } from "@/db/schema";

export type Receita = typeof receitas.$inferSelect;
export { GRUPOS_RECEITA };
export type { GrupoReceita };

export async function listarReceitas(): Promise<Receita[]> {
  return db.select().from(receitas).orderBy(asc(receitas.nome));
}

export async function buscarReceita(id: number): Promise<Receita | undefined> {
  const rows = await db.select().from(receitas).where(eq(receitas.id, id));
  return rows[0];
}

interface DadosReceita {
  nome: string;
  grupo: GrupoReceita;
  pesoUnidadeGramas?: number | null;
  rendimento: number;
  observacoes?: string | null;
  taxaOverhead?: number;
  corTema?: string | null;
}

export async function adicionarReceita(dados: DadosReceita) {
  const [row] = await db.insert(receitas).values(dados).returning();
  return row;
}

export async function atualizarReceita(id: number, dados: DadosReceita) {
  await db.update(receitas).set(dados).where(eq(receitas.id, id));
}

export async function removerReceita(id: number) {
  await db.delete(receitas).where(eq(receitas.id, id));
}

// Copia a receita inteira (dados + ingredientes) como ponto de partida pra
// uma variacao parecida (ex: trocar so um ingrediente de sabor), sem ter que
// recriar tudo do zero.
export async function duplicarReceita(id: number) {
  const original = await buscarReceita(id);
  if (!original) return null;

  const [copia] = await db
    .insert(receitas)
    .values({
      nome: `${original.nome} (cópia)`,
      grupo: original.grupo,
      pesoUnidadeGramas: original.pesoUnidadeGramas,
      rendimento: original.rendimento,
      observacoes: original.observacoes,
      taxaOverhead: original.taxaOverhead,
      corTema: original.corTema,
    })
    .returning();

  const itens = await db.select().from(receitaIngredientes).where(eq(receitaIngredientes.receitaId, id));
  for (const item of itens) {
    await db.insert(receitaIngredientes).values({
      receitaId: copia.id,
      ingredienteId: item.ingredienteId,
      gramasUsadas: item.gramasUsadas,
    });
  }

  return copia;
}

export async function listarIngredientesDaReceita(receitaId: number) {
  return db
    .select({
      id: receitaIngredientes.id,
      nome: ingredientes.nome,
      gramasUsadas: receitaIngredientes.gramasUsadas,
      precoPorGrama: ingredientes.precoUnitario,
    })
    .from(receitaIngredientes)
    .innerJoin(ingredientes, eq(ingredientes.id, receitaIngredientes.ingredienteId))
    .where(eq(receitaIngredientes.receitaId, receitaId));
}

export async function adicionarIngredienteNaReceita(receitaId: number, ingredienteId: number, gramasUsadas: number) {
  await db.insert(receitaIngredientes).values({ receitaId, ingredienteId, gramasUsadas });
}

export async function removerIngredienteDaReceita(relacaoId: number) {
  await db.delete(receitaIngredientes).where(eq(receitaIngredientes.id, relacaoId));
}

export interface CustoReceita {
  custoIngredientes: number;
  custoOverhead: number;
  custoTotal: number;
  precoPorUnidade: number;
}

// Sempre recalculado na hora a partir do preco ATUAL dos ingredientes -
// nunca guardado - para acompanhar automaticamente qualquer reajuste de
// preco sem precisar editar a receita.
export async function calcularCustoReceita(receitaId: number): Promise<CustoReceita> {
  const itens = await listarIngredientesDaReceita(receitaId);
  const custoIngredientes = itens.reduce((total, i) => total + i.gramasUsadas * i.precoPorGrama, 0);
  const receita = await buscarReceita(receitaId);
  const rendimento = receita?.rendimento ?? 0;
  const taxa = receita?.taxaOverhead ?? 10;
  const custoOverhead = custoIngredientes * (taxa / 100);
  const custoTotal = custoIngredientes + custoOverhead;
  const precoPorUnidade = rendimento > 0 ? custoTotal / rendimento : 0;
  return { custoIngredientes, custoOverhead, custoTotal, precoPorUnidade };
}
