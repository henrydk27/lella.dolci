import nodemailer from "nodemailer";
import { eq, ne, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { clientes, pedidos, pedidoItens, produtos, pagamentos } from "@/db/schema";

export interface ItemDevido {
  produtoNome: string;
  quantidade: number;
  precoUnitario: number;
  categoria: string | null;
}

export interface PedidoDevido {
  pedidoId: number;
  dataPedido: string;
  caixa: string | null;
  itens: ItemDevido[];
  pendente: number;
}

export interface DevedorDetalhado {
  clienteId: number | null;
  clienteNome: string;
  pedidos: PedidoDevido[];
  totalDevido: number;
}

// Para cada pedido ainda nao marcado como "pago", calcula o saldo realmente
// pendente (total do pedido menos o que ja foi efetivamente recebido via
// pagamentos - cobre pagamentos parciais corretamente) e agrupa por cliente,
// com o detalhe de cada pedido (data + itens). Tudo em poucas consultas em
// lote, sem uma consulta por pedido.
export async function listarDevedoresDetalhado(): Promise<{ devedores: DevedorDetalhado[]; totalGeral: number }> {
  const pedidosAbertos = await db
    .select({
      id: pedidos.id,
      clienteId: pedidos.clienteId,
      clienteNome: clientes.nome,
      dataPedido: pedidos.dataPedido,
      taxaEntrega: pedidos.taxaEntrega,
      caixa: pedidos.caixa,
    })
    .from(pedidos)
    .leftJoin(clientes, eq(clientes.id, pedidos.clienteId))
    .where(ne(pedidos.status, "pago"));

  if (pedidosAbertos.length === 0) return { devedores: [], totalGeral: 0 };

  const ids = pedidosAbertos.map((p) => p.id);

  const itensLinhas = await db
    .select({
      pedidoId: pedidoItens.pedidoId,
      produtoNome: produtos.nome,
      quantidade: pedidoItens.quantidade,
      precoUnitario: pedidoItens.precoUnitario,
      categoria: produtos.categoria,
    })
    .from(pedidoItens)
    .innerJoin(produtos, eq(produtos.id, pedidoItens.produtoId))
    .where(inArray(pedidoItens.pedidoId, ids));

  const pagamentosLinhas = await db
    .select({
      pedidoId: pagamentos.pedidoId,
      total: sql<number>`COALESCE(SUM(${pagamentos.valor}), 0)`,
    })
    .from(pagamentos)
    .where(inArray(pagamentos.pedidoId, ids))
    .groupBy(pagamentos.pedidoId);

  const itensPorPedido = new Map<number, ItemDevido[]>();
  for (const i of itensLinhas) {
    const lista = itensPorPedido.get(i.pedidoId) ?? [];
    lista.push({
      produtoNome: i.produtoNome,
      quantidade: i.quantidade,
      precoUnitario: i.precoUnitario,
      categoria: i.categoria,
    });
    itensPorPedido.set(i.pedidoId, lista);
  }
  const recebidoPorPedido = new Map(pagamentosLinhas.map((p) => [p.pedidoId, p.total]));

  const porCliente = new Map<string, DevedorDetalhado>();

  for (const p of pedidosAbertos) {
    const itens = itensPorPedido.get(p.id) ?? [];
    const totalItens = itens.reduce((soma, i) => soma + i.quantidade * i.precoUnitario, 0);
    const total = totalItens + p.taxaEntrega;
    const recebido = recebidoPorPedido.get(p.id) ?? 0;
    const pendente = total - recebido;
    if (pendente <= 0.009) continue;

    const chave = p.clienteNome ?? `__sem_cliente_${p.id}`;
    let devedor = porCliente.get(chave);
    if (!devedor) {
      devedor = { clienteId: p.clienteId, clienteNome: p.clienteNome ?? "(sem cliente)", pedidos: [], totalDevido: 0 };
      porCliente.set(chave, devedor);
    }
    devedor.pedidos.push({ pedidoId: p.id, dataPedido: p.dataPedido, caixa: p.caixa, itens, pendente });
    devedor.totalDevido += pendente;
  }

  const devedores = Array.from(porCliente.values()).sort((a, b) => b.totalDevido - a.totalDevido);
  for (const d of devedores) {
    d.pedidos.sort((a, b) => a.dataPedido.localeCompare(b.dataPedido));
  }

  const totalGeral = devedores.reduce((soma, d) => soma + d.totalDevido, 0);
  return { devedores, totalGeral };
}

function formatarMoeda(valor: number): string {
  return valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

// Sem espaco entre "R$" e o numero, pro valor colar certinho dentro da
// mensagem pronta (copiar e colar pro cliente).
function formatarMoedaColavel(valor: number): string {
  return `R$${valor.toFixed(2).replace(".", ",")}`;
}

function dataBrCompleta(dataPedido: string): string {
  return dataPedido.slice(0, 10).split("-").reverse().join("/");
}

const CATEGORIA_BRIGADEIRO = "brigadeiro";

// Caixa fechada de brigadeiro vira uma linha so (ex: "Caixa com 6"), sem
// listar cada sabor - o resumo da caixa ja fica guardado em pedidos.caixa.
// Sabores avulsos (fora de caixa) e os demais produtos continuam linha a
// linha, com preco, igual sempre foi.
function formatarItensParaMensagem(itens: ItemDevido[], caixaTexto: string | null): string {
  const brigadeiros = itens.filter((i) => (i.categoria ?? "").trim().toLowerCase() === CATEGORIA_BRIGADEIRO);
  const outros = itens.filter((i) => (i.categoria ?? "").trim().toLowerCase() !== CATEGORIA_BRIGADEIRO);

  const linhas: string[] = [];
  if (brigadeiros.length > 0) {
    const totalBrigadeiros = brigadeiros.reduce((soma, i) => soma + i.quantidade * i.precoUnitario, 0);
    const partes = caixaTexto
      ? caixaTexto.split(",").map((p) => p.trim()).filter(Boolean)
      : [];
    if (partes.length === 1) {
      // Caso comum: uma caixa so nesse pedido - o preco da caixa vai direto na linha dela.
      linhas.push(`- ${partes[0]} - ${formatarMoedaColavel(totalBrigadeiros)}`);
    } else if (partes.length > 1) {
      // Mais de uma caixa no mesmo pedido - nao da pra saber o preco de cada
      // uma separado (nao fica guardado por caixa), entao soma tudo numa linha.
      for (const parte of partes) linhas.push(`- ${parte}`);
      linhas.push(`  (total das caixas: ${formatarMoedaColavel(totalBrigadeiros)})`);
    } else {
      const totalQtd = brigadeiros.reduce((soma, i) => soma + i.quantidade, 0);
      linhas.push(`- ${totalQtd}x Brigadeiro - ${formatarMoedaColavel(totalBrigadeiros)}`);
    }
  }
  for (const i of outros) {
    linhas.push(`- ${i.quantidade}x ${i.produtoNome} - ${formatarMoedaColavel(i.quantidade * i.precoUnitario)}`);
  }
  return linhas.join("\n");
}

// Mensagem pronta pra copiar e mandar direto pro cliente (WhatsApp, etc),
// juntando TODOS os pedidos em aberto desse cliente (nao so um) - cada
// pedido vira uma secao com sua data e seus itens, e o valor no topo e' a
// soma de tudo que ainda esta em aberto.
function montarMensagemConfirmacao(devedor: DevedorDetalhado): string {
  const secoesPedidos = devedor.pedidos
    .map((p) => `${dataBrCompleta(p.dataPedido)}\n${formatarItensParaMensagem(p.itens, p.caixa)}`)
    .join("\n\n");

  return `Oii, tudo bem? 💕

Passando aqui pra confirmar seu${devedor.pedidos.length > 1 ? "s pedidos" : " pedido"} da Lella Dolci:

${devedor.clienteNome} — ${formatarMoedaColavel(devedor.totalDevido)}

${secoesPedidos}

Formas de pagamento: Pix/Dinheiro/crédito
Chave Pix: 11953082863 (Leticia Silva Pires)

Me confirma se está tudo certinho?
Obrigada pela preferência! 🍰

Lella Dolci`;
}

function montarHtmlResumo(devedores: DevedorDetalhado[], totalGeral: number): string {
  const blocosClientes = devedores
    .map(
      (d) =>
        `<pre style="margin:0 0 20px;padding:10px 12px;background:#fdf6ec;border:1px solid #e7d4bc;border-radius:8px;white-space:pre-wrap;font-family:sans-serif;font-size:13px;color:#333">${montarMensagemConfirmacao(d)}</pre>`
    )
    .join("");

  return `
    <div style="font-family:sans-serif;color:#333">
      <h2 style="color:#b5651d">Lella Dolci — pedidos em aberto</h2>
      <p>${
        devedores.length === 0
          ? "Nenhum pedido em aberto no momento."
          : "Segue a mensagem pronta de cada pedido em aberto — e so copiar e mandar pro cliente:"
      }</p>
      ${
        devedores.length > 0
          ? `${blocosClientes}<p style="margin-top:16px;font-weight:bold">Total em aberto: ${formatarMoeda(totalGeral)}</p>`
          : ""
      }
    </div>
  `;
}

export async function enviarAlertaDevedores() {
  const usuario = process.env.GMAIL_USER;
  const senhaApp = process.env.GMAIL_APP_PASSWORD;
  const destinatario = process.env.ALERTA_EMAIL_PARA || usuario;

  if (!usuario || !senhaApp) {
    throw new Error("GMAIL_USER / GMAIL_APP_PASSWORD nao configurados.");
  }

  const { devedores, totalGeral } = await listarDevedoresDetalhado();

  const transportador = nodemailer.createTransport({
    service: "gmail",
    auth: { user: usuario, pass: senhaApp },
  });

  const hoje = new Date().toLocaleDateString("pt-BR");
  await transportador.sendMail({
    from: `"Lella Dolci" <${usuario}>`,
    to: destinatario,
    subject: `Lella Dolci — pedidos em aberto (${hoje})`,
    html: montarHtmlResumo(devedores, totalGeral),
  });

  return { enviados: devedores.length, totalGeral };
}
