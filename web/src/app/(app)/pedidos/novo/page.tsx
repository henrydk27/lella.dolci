import * as produtos from "@/lib/produtos";
import * as clientes from "@/lib/clientes";
import { NovoPedidoForm } from "./NovoPedidoForm";

export default async function NovoPedidoPage() {
  const listaProdutos = await produtos.listarProdutos();
  const listaClientes = await clientes.listarClientes();
  const mapaCusto = await produtos.mapaCustoDeTodosProdutos();

  return (
    <NovoPedidoForm
      produtos={listaProdutos.map((p) => ({
        id: p.id,
        nome: p.nome,
        preco: p.preco,
        custo: mapaCusto.get(p.id)?.custoTotal ?? 0,
        estoqueProduzido: p.estoqueProduzido,
        disponivelNaCaixa: p.disponivelNaCaixa,
      }))}
      nomesClientes={listaClientes.map((c) => c.nome)}
    />
  );
}
