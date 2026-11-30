"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as produtos from "@/lib/produtos";
import * as configCaixas from "@/lib/configCaixas";

function numero(formData: FormData, campo: string, padrao = 0): number {
  const n = parseFloat(String(formData.get(campo) ?? "").replace(",", "."));
  return Number.isFinite(n) ? n : padrao;
}

function texto(formData: FormData, campo: string): string | null {
  const valor = String(formData.get(campo) ?? "").trim();
  return valor === "" ? null : valor;
}

function categoriaEscolhida(formData: FormData): string | null {
  // "Nova categoria" tem prioridade sobre a selecionada no menu suspenso.
  return texto(formData, "novaCategoria") ?? texto(formData, "categoria");
}

export async function criarProduto(formData: FormData) {
  await produtos.adicionarProduto({
    nome: String(formData.get("nome") ?? "").trim(),
    preco: numero(formData, "preco"),
    descricao: texto(formData, "descricao"),
    categoria: categoriaEscolhida(formData),
    taxaOverhead: numero(formData, "taxaOverhead", 10),
    disponivelNaCaixa: formData.get("disponivelNaCaixa") === "on",
  });
  revalidatePath("/produtos");
  redirect("/produtos");
}

export async function atualizarProduto(id: number, formData: FormData) {
  await produtos.atualizarProduto(id, {
    nome: String(formData.get("nome") ?? "").trim(),
    preco: numero(formData, "preco"),
    descricao: texto(formData, "descricao"),
    categoria: categoriaEscolhida(formData),
    taxaOverhead: numero(formData, "taxaOverhead", 10),
    disponivelNaCaixa: formData.get("disponivelNaCaixa") === "on",
  });
  revalidatePath("/produtos");
  revalidatePath(`/produtos/${id}`);
}

export async function definirEstoqueProduzido(id: number, formData: FormData) {
  const valor = numero(formData, "estoqueProduzido");
  await produtos.definirEstoqueProduzido(id, valor);
  revalidatePath("/produtos");
}

export async function removerProduto(id: number) {
  if (await produtos.produtoTemPedidos(id)) {
    redirect(`/produtos/${id}?erro=tem-pedidos`);
  }
  await produtos.removerProduto(id);
  revalidatePath("/produtos");
  redirect("/produtos");
}

export async function adicionarIngredienteReceita(produtoId: number, formData: FormData) {
  const ingredienteId = Number(formData.get("ingredienteId"));
  const quantidade = numero(formData, "quantidade");
  if (ingredienteId) {
    await produtos.adicionarIngredienteAoProduto(produtoId, ingredienteId, quantidade);
  }
  revalidatePath(`/produtos/${produtoId}`);
}

export async function removerIngredienteReceita(produtoId: number, relacaoId: number) {
  await produtos.removerIngredienteDoProduto(relacaoId);
  revalidatePath(`/produtos/${produtoId}`);
}

export async function adicionarEmbalagemReceita(produtoId: number, formData: FormData) {
  const embalagemId = Number(formData.get("embalagemId"));
  const quantidade = numero(formData, "quantidade", 1);
  if (embalagemId) {
    await produtos.adicionarEmbalagemAoProduto(produtoId, embalagemId, quantidade);
  }
  revalidatePath(`/produtos/${produtoId}`);
}

export async function removerEmbalagemReceita(produtoId: number, relacaoId: number) {
  await produtos.removerEmbalagemDoProduto(relacaoId);
  revalidatePath(`/produtos/${produtoId}`);
}

export async function adicionarReceitaAoProdutoAction(produtoId: number, formData: FormData) {
  const receitaId = Number(formData.get("receitaId"));
  const quantidade = numero(formData, "quantidade", 1);
  if (receitaId) {
    await produtos.adicionarReceitaAoProduto(produtoId, receitaId, quantidade);
  }
  revalidatePath(`/produtos/${produtoId}`);
  revalidatePath("/produtos");
}

export async function removerReceitaDoProdutoAction(produtoId: number, relacaoId: number) {
  await produtos.removerReceitaDoProduto(relacaoId);
  revalidatePath(`/produtos/${produtoId}`);
  revalidatePath("/produtos");
}

function idOuNulo(formData: FormData, campo: string): number | null {
  const valor = String(formData.get(campo) ?? "").trim();
  return valor === "" ? null : Number(valor);
}

export async function salvarConfiguracaoCaixasAction(formData: FormData) {
  await configCaixas.salvarConfiguracaoCaixas({
    caixaFisica4Id: idOuNulo(formData, "caixaFisica4Id"),
    caixaFisica6Id: idOuNulo(formData, "caixaFisica6Id"),
    fitaId: idOuNulo(formData, "fitaId"),
  });
  revalidatePath("/produtos");
}
