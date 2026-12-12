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

export interface AvariaPreco {
  id: string;
  nome: string;
  valor: number;
  aviso: string;
}

export interface ChecklistOpcao {
  id: string;
  nome: string;
  aviso: string;
}

export interface ChecklistGrupo {
  id: string;
  nome: string;
  opcoes: ChecklistOpcao[];
}

export interface ChecklistValor {
  grupoId: string;
  opcaoId: string;
  valor: number;
  aviso: string;
}

export interface AjusteCor {
  cor: string;
  valor: number;
}

export interface DepreciacaoModelo extends RegrasPrecificacao {
  id: string;
  marcaId: string;
  marca: string;
  modeloId: string;
  modelo: string;
  valorDolar: number;
  valorReais: number;
  avarias: AvariaPreco[];
  checklist?: ChecklistValor[];
  cores?: AjusteCor[];
}

export interface CotacaoDolar {
  valor: number;
  competencia: string;
  fonte: string;
  consultadoEm: string;
  dataReferencia: string;
}

export interface IphoneVersao {
  linha: string;
  linhaOrdem: number;
  versao: string;
  versaoOrdem: number;
}

export interface PrecificacaoCadastro extends RegrasPrecificacao {
  precos: PrecoModelo[];
  depreciacoes: DepreciacaoModelo[];
  cotacao: CotacaoDolar;
  grupos: ChecklistGrupo[];
}

export interface VersaoCatalogo {
  modeloId: string;
  nome: string;
  marcaId: string;
  marca: string;
  rotulo: string;
  linha: string;
  linhaOrdem: number;
  versaoOrdem: number;
}

export const FAIXAS_PRECIFICACAO: { id: FaixaDesvalorizacao; titulo: string }[] = [
  { id: 'pouco', titulo: 'Tira um pouco' },
  { id: 'mais', titulo: 'Tira mais' },
  { id: 'mais-ainda', titulo: 'Tira mais ainda' },
];

export const AVARIAS_PADRAO: AvariaPreco[] = [
  { id: 'bateria', nome: 'Trocar bateria', valor: 0, aviso: '' },
  { id: 'camera', nome: 'Câmera com problema', valor: 0, aviso: 'Precisa passar pela assistência' },
  { id: 'tela', nome: 'Tela', valor: 0, aviso: '' },
];

export const GRUPOS_CHECKLIST: ChecklistGrupo[] = [
  { id: 'marcas', nome: 'Marcas de uso', opcoes: [
    { id: 'leves', nome: 'Marcas leves', aviso: '' },
    { id: 'moderadas', nome: 'Marcas moderadas', aviso: '' },
    { id: 'severas', nome: 'Marcas severas', aviso: '' },
  ] },
  { id: 'bateria', nome: 'Bateria', opcoes: [
    { id: 'abaixo-90', nome: 'Abaixo de 90%', aviso: '' },
    { id: 'abaixo-80', nome: 'Abaixo de 80%', aviso: '' },
    { id: 'troca', nome: 'Troca com mensagem', aviso: '' },
  ] },
  { id: 'tela', nome: 'Tela', opcoes: [
    { id: 'troca', nome: 'Troca de tela', aviso: '' },
    { id: 'notificacao', nome: 'Notificação de peça', aviso: '' },
  ] },
  { id: 'traseira', nome: 'Traseira', opcoes: [
    { id: 'marcas', nome: 'Marcas ou trinca', aviso: '' },
    { id: 'troca', nome: 'Troca da traseira', aviso: '' },
  ] },
  { id: 'face-id', nome: 'Face ID', opcoes: [
    { id: 'falha', nome: 'Não funciona', aviso: '' },
  ] },
  { id: 'carga', nome: 'Conector de carga', opcoes: [
    { id: 'falha', nome: 'Falha na carga', aviso: '' },
  ] },
  { id: 'camera', nome: 'Câmera', opcoes: [
    { id: 'problema', nome: 'Câmera com problema', aviso: 'Precisa passar pela assistência' },
    { id: 'notificacao', nome: 'Notificação de peça', aviso: '' },
  ] },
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
    cotacao: {
      valor: limitarCotacao(Number(doc?.cotacao?.valor) || 0),
      competencia: /^\d{4}-\d{2}$/.test(doc?.cotacao?.competencia ?? '') ? doc!.cotacao!.competencia : '',
      fonte: (doc?.cotacao?.fonte ?? '').trim().slice(0, 80),
      consultadoEm: (doc?.cotacao?.consultadoEm ?? '').trim().slice(0, 32),
      dataReferencia: (doc?.cotacao?.dataReferencia ?? '').trim().slice(0, 32),
    },
    grupos: gruposDe(doc?.grupos),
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
        valorDolar: limitarDolar(Number(item.valorDolar) || 0),
        valorReais: limitar(Number(item.valorReais) || 0, 100_000),
        avarias: mesclarAvarias(item.avarias),
        checklist: mesclarChecklist(item.checklist, item.avarias, gruposDe(doc?.grupos)),
        cores: mesclarCores(item.cores),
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

export function gruposDe(recebidos?: ChecklistGrupo[] | null): ChecklistGrupo[] {
  if (!recebidos?.length) return GRUPOS_CHECKLIST.map(grupo => ({ ...grupo, opcoes: grupo.opcoes.map(opcao => ({ ...opcao })) }));
  return recebidos
    .filter(grupo => !!grupo.id?.trim() && !!grupo.nome?.trim() && grupo.opcoes?.length)
    .map(grupo => ({
      id: grupo.id.trim(),
      nome: grupo.nome.trim().slice(0, 80),
      opcoes: grupo.opcoes
        .filter(opcao => !!opcao.id?.trim() && !!opcao.nome?.trim())
        .map(opcao => ({
          id: opcao.id.trim(),
          nome: opcao.nome.trim().slice(0, 80),
          aviso: (opcao.aviso ?? '').trim().slice(0, 160),
        })),
    }))
    .filter(grupo => grupo.opcoes.length);
}

export function mesclarChecklist(
  salvos?: ChecklistValor[] | null,
  avarias?: AvariaPreco[] | null,
  grupos: ChecklistGrupo[] = GRUPOS_CHECKLIST,
): ChecklistValor[] {
  return grupos.flatMap(grupo => grupo.opcoes.map(opcao => {
    const salvo = salvos?.find(item => item.grupoId === grupo.id && item.opcaoId === opcao.id);
    const legado = avariaLegada(grupo.id, opcao.id, avarias);
    return {
      grupoId: grupo.id,
      opcaoId: opcao.id,
      valor: limitar(salvo ? Number(salvo.valor) || 0 : Number(legado?.valor) || 0, 100_000),
      aviso: (salvo ? salvo.aviso : (legado?.aviso || opcao.aviso))?.trim().slice(0, 160) || '',
    };
  }));
}

export function mesclarCores(cores?: AjusteCor[] | null): AjusteCor[] {
  const vistos = new Set<string>();
  const lista: AjusteCor[] = [];
  for (const item of cores ?? []) {
    const cor = (item.cor ?? '').trim().slice(0, 40);
    const chave = cor.toLowerCase();
    if (!cor || vistos.has(chave) || lista.length >= 24) continue;
    vistos.add(chave);
    lista.push({ cor, valor: limitarAssinado(Number(item.valor) || 0, 100_000) });
  }
  return lista;
}

export function mesclarAvarias(salvas?: AvariaPreco[] | null): AvariaPreco[] {
  return AVARIAS_PADRAO.map(padrao => {
    const salvo = salvas?.find(item => item.id === padrao.id);
    if (!salvo) return { ...padrao };
    return {
      ...padrao,
      valor: limitar(Number(salvo.valor) || 0, 100_000),
      aviso: (salvo.aviso ?? '').trim().slice(0, 160),
    };
  });
}

export function classificarIphone(nome: string): IphoneVersao | null {
  const limpo = nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase().replace(/\s+/g, ' ');
  const match = limpo.match(/^(?:iphone\s+)?(se(?:\s*\(?\d{4}\)?)?|xr|xs max|xs|x|\d{1,2}e?)(?:\s+(mini|plus|pro max|pro|air))?(?:\s|$)/);
  if (!match) return null;
  let bruto = match[1];
  let versaoBruta = match[2] || 'comum';
  if (/^\d{1,2}e$/.test(bruto)) {
    versaoBruta = 'e';
    bruto = bruto.slice(0, -1);
  }
  const classico: Record<string, [string, number]> = {
    x: ['X', 3000],
    xr: ['XR', 3001],
    xs: ['XS', 3002],
    'xs max': ['XS Max', 3003],
  };
  let linha = classico[bruto]?.[0] ?? bruto.toUpperCase();
  let linhaOrdem = classico[bruto]?.[1] ?? 3000;
  if (/^\d+$/.test(bruto)) {
    linha = bruto;
    linhaOrdem = 1000 - Number(bruto);
  } else if (bruto.startsWith('se')) {
    const ano = bruto.match(/\d{4}/)?.[0];
    linha = ano ? `SE ${ano}` : 'SE';
    linhaOrdem = 4000 - Number(ano || 0);
  }
  const versao = versaoBruta === 'comum'
    ? linha
    : versaoBruta === 'e' ? `${linha}e`
    : versaoBruta === 'pro max' ? 'Pro Max'
    : versaoBruta === 'pro' ? 'Pro'
    : versaoBruta === 'mini' ? 'mini'
    : versaoBruta === 'air' ? 'Air'
    : 'Plus';
  const versaoOrdem = versaoBruta === 'comum' ? 0
    : versaoBruta === 'e' ? 1
    : versaoBruta === 'mini' ? 2
    : versaoBruta === 'air' ? 3
    : versaoBruta === 'plus' ? 4
    : versaoBruta === 'pro' ? 5
    : 6;
  return { linha, linhaOrdem, versao, versaoOrdem };
}

export function agruparIphones(
  modelos: { id?: string; nome: string; marcaId?: string; marcaNome?: string }[],
  marcaId: string,
  marca = 'iPhone',
): VersaoCatalogo[] {
  const porVersao = new Map<string, VersaoCatalogo>();
  for (const item of modelos) {
    const classe = classificarIphone(item.nome);
    if (!classe || !item.id) continue;
    const candidato: VersaoCatalogo = {
      modeloId: item.id,
      nome: item.nome,
      marcaId: item.marcaId || marcaId,
      marca: item.marcaNome || marca,
      rotulo: classe.versao,
      linha: classe.linha,
      linhaOrdem: classe.linhaOrdem,
      versaoOrdem: classe.versaoOrdem,
    };
    const chave = `${classe.linha}|${classe.versao}`;
    const atual = porVersao.get(chave);
    if (!atual || item.nome.length < atual.nome.length) porVersao.set(chave, candidato);
  }
  return [...porVersao.values()];
}

export function iphoneDoExemplo(versao: Pick<VersaoCatalogo, 'linha' | 'rotulo'>): boolean {
  if (versao.linha === '8') return versao.rotulo === 'Plus';
  if (versao.linha === 'X' || versao.linha === 'XR' || versao.linha === 'XS' || versao.linha === 'XS Max') return true;
  const numero = Number(versao.linha);
  return Number.isInteger(numero) && numero >= 11 && numero <= 18;
}

export function nomeDaLinha(linha: string, versoes: VersaoCatalogo[]): string {
  const daLinha = versoes.filter(item => item.linha === linha);
  if (linha === '8' && daLinha.length > 0 && daLinha.every(item => item.rotulo === 'Plus')) return '8 Plus';
  return linha;
}

export function nomeDaVersao(versao: Pick<VersaoCatalogo, 'linha' | 'rotulo'>): string {
  return versao.rotulo === versao.linha ? `iPhone ${versao.linha}` : `iPhone ${versao.linha} ${versao.rotulo}`;
}

export function competenciaBrasil(data = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit' }).format(data).slice(0, 7);
}

export function nomeDoMes(competencia: string): string {
  const [ano, mes] = competencia.split('-').map(Number);
  if (!ano || !mes) return '';
  const nome = new Date(Date.UTC(ano, mes - 1, 1)).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  return nome.charAt(0).toUpperCase() + nome.slice(1);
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

/** Preço de compra: o menor entre o valor em reais do fornecedor e esse valor convertido pelo dólar de agora. */
export function valorDeCompra(valorReais: number, valorDolar: number, cotacao: number): number {
  const fixo = valorReais > 0 ? round2(valorReais) : 0;
  const dolarizado = valorDolar > 0 && cotacao > 0 ? round2(valorDolar * cotacao) : 0;
  if (fixo > 0 && dolarizado > 0) return Math.min(fixo, dolarizado);
  return fixo || dolarizado;
}

export function dolarDoFornecedor(valorReais: number, cotacao: number): number {
  if (!(valorReais > 0) || !(cotacao > 0)) return 0;
  return limitarDolar(valorReais / cotacao);
}

function limitarDolar(valor: number): number {
  if (!Number.isFinite(valor) || valor < 0) return 0;
  return Math.min(100_000, Math.round(valor * 10000) / 10000);
}

function limitarCotacao(valor: number): number {
  if (!Number.isFinite(valor) || valor < 0) return 0;
  return Math.min(100, Math.round(valor * 10000) / 10000);
}

function avariaLegada(grupoId: string, opcaoId: string, avarias?: AvariaPreco[] | null): AvariaPreco | undefined {
  const id = grupoId === 'bateria' && opcaoId === 'troca' ? 'bateria'
    : grupoId === 'camera' && opcaoId === 'problema' ? 'camera'
    : grupoId === 'tela' && opcaoId === 'troca' ? 'tela'
    : '';
  return id ? avarias?.find(item => item.id === id) : undefined;
}

function limitarAssinado(valor: number, maximo: number): number {
  if (!Number.isFinite(valor)) return 0;
  const limitado = Math.min(maximo, Math.max(-maximo, valor));
  return Math.round(limitado * 100) / 100;
}

function limitar(valor: number, maximo: number): number {
  if (!Number.isFinite(valor) || valor < 0) return 0;
  return Math.min(maximo, Math.round(valor * 100) / 100);
}

function round2(valor: number): number {
  return Math.round((valor + Number.EPSILON) * 100) / 100;
}
