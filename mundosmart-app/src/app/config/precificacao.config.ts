import { MARGEM_LIMITE_PERCENTUAL } from '../utils/margem-limite';

export type FaixaDesvalorizacao = 'pouco' | 'mais' | 'mais-ainda';

export interface CaracteristicaPreco {
  id: string;
  nome: string;
  detalhe: string;
  faixa: FaixaDesvalorizacao;
  percentual: number;
}

export interface LinhaDesconto {
  id: string;
  nome: string;
  percentual: number;
  valor: number;
}

export interface ResultadoPrecificacao {
  base: number;
  linhas: LinhaDesconto[];
  desconto: number;
  venda: number;
  pagar: number;
}

export interface PrecoModelo {
  id: string;
  marcaId: string;
  marca: string;
  modeloId: string;
  modelo: string;
  configuracao: string;
  valorBom: number;
}

export interface RegrasPrecificacao {
  percentualPorPonto: number;
  adicionalNaoOriginal: number;
  itens: CaracteristicaPreco[];
}

export interface DepreciacaoModelo extends RegrasPrecificacao {
  id: string;
  marcaId: string;
  marca: string;
  modeloId: string;
  modelo: string;
}

export interface PrecificacaoCadastro extends RegrasPrecificacao {
  precos: PrecoModelo[];
  depreciacoes: DepreciacaoModelo[];
}

export const FAIXAS_PRECIFICACAO: { id: FaixaDesvalorizacao; titulo: string }[] = [
  { id: 'pouco', titulo: 'Tira um pouco' },
  { id: 'mais', titulo: 'Tira mais' },
  { id: 'mais-ainda', titulo: 'Tira mais ainda' },
];

const ITENS_PADRAO: CaracteristicaPreco[] = [
  { id: 'tampa', nome: 'Tampa trincada', detalhe: 'Traseira rachada ou quebrada', faixa: 'mais', percentual: 15 },
  { id: 'tela-nao-original', nome: 'Tela não original', detalhe: 'Display paralelo', faixa: 'mais-ainda', percentual: 25 },
  { id: 'tela-trincada', nome: 'Tela trincada', detalhe: 'Vidro ou display rachado', faixa: 'mais-ainda', percentual: 32 },
];

export function regrasPadrao(): RegrasPrecificacao {
  return {
    percentualPorPonto: 0.5,
    adicionalNaoOriginal: 10,
    itens: ITENS_PADRAO.map(item => ({ ...item })),
  };
}

export function clonarRegras(regras: RegrasPrecificacao): RegrasPrecificacao {
  return {
    percentualPorPonto: regras.percentualPorPonto,
    adicionalNaoOriginal: regras.adicionalNaoOriginal,
    itens: regras.itens.map(item => ({ ...item })),
  };
}

export function normalizarCadastro(doc: Partial<PrecificacaoCadastro> | null | undefined): PrecificacaoCadastro {
  const base = regrasPadrao();
  const itensRecebidos = doc?.itens ?? [];
  return {
    percentualPorPonto: limitar(Number(doc?.percentualPorPonto ?? base.percentualPorPonto), 5),
    adicionalNaoOriginal: limitar(Number(doc?.adicionalNaoOriginal ?? base.adicionalNaoOriginal), 80),
    itens: base.itens.map(item => {
      const salvo = itensRecebidos.find(entrada => entrada.id === item.id);
      const faixa = faixaDe(salvo?.faixa ?? item.faixa);
      return {
        ...item,
        faixa,
        percentual: salvo ? limitar(Number(salvo.percentual), 80) : item.percentual,
      };
    }),
    precos: (doc?.precos ?? []).map(preco => ({
      id: preco.id,
      marcaId: preco.marcaId ?? '',
      marca: preco.marca ?? '',
      modeloId: preco.modeloId,
      modelo: preco.modelo,
      configuracao: preco.configuracao,
      valorBom: Number(preco.valorBom) || 0,
    })),
    depreciacoes: (doc?.depreciacoes ?? [])
      .filter(item => !!item.modeloId?.trim())
      .map(item => ({
        id: item.modeloId.trim(),
        marcaId: item.marcaId ?? '',
        marca: item.marca ?? '',
        modeloId: item.modeloId.trim(),
        modelo: item.modelo ?? '',
        percentualPorPonto: limitar(Number(item.percentualPorPonto ?? base.percentualPorPonto), 5),
        adicionalNaoOriginal: limitar(Number(item.adicionalNaoOriginal ?? base.adicionalNaoOriginal), 80),
        itens: base.itens.map(padrao => {
          const salvo = (item.itens ?? []).find(entrada => entrada.id === padrao.id);
          const faixa = faixaDe(salvo?.faixa ?? padrao.faixa);
          return {
            ...padrao,
            faixa,
            percentual: salvo ? limitar(Number(salvo.percentual), 80) : padrao.percentual,
          };
        }),
      })),
  };
}

export function depreciacaoDoModelo(
  depreciacoes: DepreciacaoModelo[],
  modeloId: string | null | undefined,
): DepreciacaoModelo | null {
  if (!modeloId) return null;
  return depreciacoes.find(item => item.modeloId === modeloId) ?? null;
}

export function chavePreco(modeloId: string, configuracao: string): string {
  return `${modeloId.trim()}|${configuracao.replace(/\s+/g, '').toUpperCase()}`;
}

export function numeroDe(texto: string): number {
  const limpo = texto.trim().replace(/\s/g, '');
  if (!limpo) return 0;
  let normal = limpo;
  if (limpo.includes(',')) normal = limpo.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(limpo)) normal = limpo.replace(/\./g, '');
  const n = Number(normal);
  return Number.isFinite(n) ? n : 0;
}

export function calcularPrecificacao(entrada: {
  base: number;
  caracteristicas: CaracteristicaPreco[];
  marcadas: ReadonlySet<string>;
  saudeBateria: number | null;
  bateriaOriginal: boolean;
  percentualPorPonto: number;
  adicionalNaoOriginal: number;
}): ResultadoPrecificacao | null {
  const valor = round2(entrada.base);
  if (!(valor > 0)) return null;

  const linhas = [
    ...linhasBateria(valor, entrada.saudeBateria, entrada.bateriaOriginal, entrada.percentualPorPonto, entrada.adicionalNaoOriginal),
    ...entrada.caracteristicas
      .filter(item => entrada.marcadas.has(item.id) && item.percentual > 0)
      .map(item => ({
        id: item.id,
        nome: item.nome,
        percentual: item.percentual,
        valor: round2(valor * item.percentual / 100),
      })),
  ];

  const desconto = round2(Math.min(valor, linhas.reduce((soma, linha) => soma + linha.valor, 0)));
  const venda = round2(valor - desconto);
  const pagar = round2(venda / (1 + MARGEM_LIMITE_PERCENTUAL / 100));

  return { base: valor, linhas, desconto, venda, pagar };
}

function linhasBateria(
  base: number,
  saude: number | null,
  original: boolean,
  porPonto: number,
  extra: number,
): LinhaDesconto[] {
  if (saude == null || !Number.isFinite(saude)) return [];
  const saudeLimitada = Math.min(100, Math.max(0, Math.round(saude)));
  const pontos = Math.max(0, 100 - saudeLimitada);
  const percentualSaude = round2(pontos * Math.max(0, porPonto));
  const linhas: LinhaDesconto[] = [{
    id: 'bateria-saude',
    nome: original ? `Bateria original ${saudeLimitada}%` : `Bateria ${saudeLimitada}%`,
    percentual: percentualSaude,
    valor: round2(base * percentualSaude / 100),
  }];
  if (!original) {
    const percentual = round2(Math.max(0, extra));
    linhas.push({
      id: 'bateria-nao-original',
      nome: 'Bateria não original',
      percentual,
      valor: round2(base * percentual / 100),
    });
  }
  return linhas;
}

function faixaDe(valor: string): FaixaDesvalorizacao {
  if (valor === 'pouco' || valor === 'mais' || valor === 'mais-ainda') return valor;
  return 'mais';
}

function limitar(valor: number, maximo: number): number {
  if (!Number.isFinite(valor) || valor < 0) return 0;
  return Math.min(maximo, Math.round(valor * 100) / 100);
}

function round2(valor: number): number {
  return Math.round((valor + Number.EPSILON) * 100) / 100;
}
