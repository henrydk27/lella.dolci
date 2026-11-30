import Link from "next/link";
import * as produtos from "@/lib/produtos";
import * as embalagensLib from "@/lib/embalagens";
import * as configCaixas from "@/lib/configCaixas";
import { Tabela, TabelaCabecalhoOrdenavel, TabelaLinha, TabelaCelula, TabelaVazia } from "@/components/ui/Tabela";
import { Botao } from "@/components/ui/Botao";
import { Cartao } from "@/components/ui/Cartao";
import { CampoSelect } from "@/components/ui/Campo";
import { configurarOrdenacao, ordenarLista, gerarHrefOrdenar } from "@/lib/ordenacao";
import { BarraBusca, correspondeBusca } from "@/components/ui/BarraBusca";
import { CampoEstoqueInline } from "@/components/ui/CampoInlineForm";
import { definirEstoqueProduzido, salvarConfiguracaoCaixasAction } from "./actions";
import { OPCOES_CAIXA } from "@/lib/caixas";

type Produto = Awaited<ReturnType<typeof produtos.listarProdutos>>[number];

const COLUNAS_ORDENAVEIS: { campo: string; rotulo: string }[] = [
  { campo: "nome", rotulo: "Nome" },
  { campo: "preco", rotulo: "Preço" },
  { campo: "custo", rotulo: "Custo" },
  { campo: "lucro", rotulo: "Lucro" },
  { campo: "estoque", rotulo: "Estoque pronto" },
];
const CAMPOS_VALIDOS = COLUNAS_ORDENAVEIS.map((c) => c.campo);

function criarValorOrdenavel(custos: Map<number, produtos.CustoResumoProduto>) {
  return function valorOrdenavel(p: Produto, campo: string): string | number {
  switch (campo) {
    case "nome":
      return p.nome.toLowerCase();
    case "preco":
      return p.preco;
    case "custo":
      return custos.get(p.id)?.custoTotal ?? 0;
    case "lucro":
      return custos.get(p.id)?.margemReais ?? 0;
    case "estoque":
      return p.estoqueProduzido;
    default:
      return "";
  }
  };
}

export default async function ProdutosPage({
  searchParams,
}: {
  searchParams: Promise<{ ordenar?: string; dir?: string; buscar?: string }>;
}) {
  const { ordenar, dir, buscar } = await searchParams;
  const todos = await produtos.listarProdutos();
  const custos = await produtos.mapaCustoDeTodosProdutos();
  const todasEmbalagens = await embalagensLib.listarEmbalagens();
  const configCaixasAtual = await configCaixas.buscarConfiguracaoCaixas();
  const itens = todos.filter((p) => correspondeBusca(buscar ?? "", p.nome, p.categoria, p.descricao));

  const { campoAtivo, direcao } = configurarOrdenacao(ordenar, dir, "nome", CAMPOS_VALIDOS);
  const itensOrdenados = ordenarLista(itens, campoAtivo, direcao, criarValorOrdenavel(custos));
  const hrefOrdenar = (campo: string) => gerarHrefOrdenar("/produtos", { buscar }, campo, campoAtivo, direcao);

  // Caixas fechadas tem preco fixo (independente do sabor escolhido), entao o
  // preco por unidade dentro da caixa e' sempre menor que o preco avulso do
  // produto - a margem calculada acima (com p.preco) nao vale pra esse caso.
  // Mostra so as duas caixas basicas (4 e 6), direto na tabela de produtos,
  // pra nao precisar de uma tabela separada so pra isso.
  const embalagensPorId = new Map(todasEmbalagens.map((e) => [e.id, e]));
  const opcoesEmbalagens = [
    { valor: "", texto: "Nenhuma" },
    ...todasEmbalagens.map((e) => ({ valor: String(e.id), texto: e.nome })),
  ];
  const caixaDe4 = OPCOES_CAIXA.find((o) => o.valor === "Caixa com 4")!;
  const caixaDe6 = OPCOES_CAIXA.find((o) => o.valor === "Caixa com 6")!;

  function lucroPorUnidadeNaCaixa(custoUnitario: number, caixa: { tamanho: number; precoTotal: number }): number {
    const custoFixo = configCaixas.custoFixoPorTamanho(configCaixasAtual, embalagensPorId, caixa.tamanho);
    return (caixa.precoTotal - custoUnitario * caixa.tamanho - custoFixo) / caixa.tamanho;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="font-titulo text-xl text-terracota-vibrante">Produtos</h2>
        <Link href="/produtos/novo">
          <Botao>+ Novo produto</Botao>
        </Link>
      </div>

      <BarraBusca
        buscar={buscar}
        placeholder="Buscar por nome, categoria ou descrição"
        camposOcultos={{ ordenar, dir }}
      />

      <Tabela>
        <TabelaCabecalhoOrdenavel
          colunas={COLUNAS_ORDENAVEIS}
          campoAtivo={campoAtivo}
          direcao={direcao}
          gerarHref={hrefOrdenar}
          extras={["Lucro c/4", "Lucro c/6", ""]}
        />
        <tbody>
          {itensOrdenados.length === 0 && <TabelaVazia colunas={8} texto="Nenhum produto cadastrado." />}
          {itensOrdenados.map((p) => {
            const custo = custos.get(p.id);
            const custoUnitario = custo?.custoTotal ?? 0;
            const lucro = custo?.margemReais ?? 0;
            const lucroC4 = p.disponivelNaCaixa ? lucroPorUnidadeNaCaixa(custoUnitario, caixaDe4) : null;
            const lucroC6 = p.disponivelNaCaixa ? lucroPorUnidadeNaCaixa(custoUnitario, caixaDe6) : null;
            return (
              <TabelaLinha key={p.id}>
                <TabelaCelula>{p.nome}</TabelaCelula>
                <TabelaCelula>R$ {p.preco.toFixed(2)}</TabelaCelula>
                <TabelaCelula>R$ {custoUnitario.toFixed(2)}</TabelaCelula>
                <TabelaCelula className={lucro < 0 ? "text-alerta" : ""}>R$ {lucro.toFixed(2)}</TabelaCelula>
                <TabelaCelula>
                  <CampoEstoqueInline valorInicial={p.estoqueProduzido} action={definirEstoqueProduzido.bind(null, p.id)} />
                </TabelaCelula>
                <TabelaCelula className={lucroC4 !== null && lucroC4 < 0 ? "text-alerta" : ""}>
                  {lucroC4 !== null ? `R$ ${lucroC4.toFixed(2)}/un` : "-"}
                </TabelaCelula>
                <TabelaCelula className={lucroC6 !== null && lucroC6 < 0 ? "text-alerta" : ""}>
                  {lucroC6 !== null ? `R$ ${lucroC6.toFixed(2)}/un` : "-"}
                </TabelaCelula>
                <TabelaCelula>
                  <Link href={`/produtos/${p.id}`} className="font-bold text-terracota hover:underline">
                    Editar
                  </Link>
                </TabelaCelula>
              </TabelaLinha>
            );
          })}
        </tbody>
      </Tabela>

      <Cartao titulo="Caixa física e fita usadas no cálculo de Lucro c/4 e c/6">
        <form action={salvarConfiguracaoCaixasAction} className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:items-end">
          <CampoSelect
            rotulo="Caixa física (tamanho 4)"
            name="caixaFisica4Id"
            defaultValue={configCaixasAtual?.caixaFisica4Id ? String(configCaixasAtual.caixaFisica4Id) : ""}
            opcoes={opcoesEmbalagens}
          />
          <CampoSelect
            rotulo="Caixa física (tamanho 6)"
            name="caixaFisica6Id"
            defaultValue={configCaixasAtual?.caixaFisica6Id ? String(configCaixasAtual.caixaFisica6Id) : ""}
            opcoes={opcoesEmbalagens}
          />
          <CampoSelect
            rotulo="Fita (mesma para os dois tamanhos)"
            name="fitaId"
            defaultValue={configCaixasAtual?.fitaId ? String(configCaixasAtual.fitaId) : ""}
            opcoes={opcoesEmbalagens}
          />
          <Botao type="submit" variante="fantasma" className="sm:col-span-3">
            Salvar
          </Botao>
        </form>
      </Cartao>
    </div>
  );
}
