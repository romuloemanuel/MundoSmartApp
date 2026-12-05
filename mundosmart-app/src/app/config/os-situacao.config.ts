import { LOJA_OS_MOCOCA, normalizarLojaOs } from './os-loja.config';
import { agoraDatetimeLocalBrasil } from '../utils/horario-brasil.util';
import { environment } from '../../environments/environment';

export const SITUACAO_OS_ABERTO = 'Aberto';
export const SITUACAO_OS_EM_TRANSPORTE = 'Em transporte';
/** Aparelho na oficina — a partir daqui o tempo de urgência/SLA começa. */
export const SITUACAO_OS_NA_ASSISTENCIA = 'Na assistência';
/** Técnico começou a mexer no aparelho. */
export const SITUACAO_OS_NA_BANCADA = 'Na bancada';
/** @deprecated use SITUACAO_OS_NA_ASSISTENCIA */
export const SITUACAO_OS_EM_ANDAMENTO = SITUACAO_OS_NA_ASSISTENCIA;
/** Serviço em teste / QA — exige técnico responsável. */
export const SITUACAO_OS_EM_TESTE = 'Em teste';
/** Aguardando peça externa chegar — exige prazo. */
export const SITUACAO_OS_AGUARDANDO_PECA = 'Aguardando Peça';
/** Aguardando o cliente aprovar orçamento / serviço. */
export const SITUACAO_OS_AGUARDANDO_APROVACAO = 'Aguardando aprovação do cliente';
/** Aparelho pronto indo/aguardando retorno à loja de origem — exige técnico. */
export const SITUACAO_OS_AGUARDANDO_RETORNO_LOJA = 'Aguardando Retorno a Loja';
/** Serviço pronto — aguardando o cliente retirar o aparelho. */
export const SITUACAO_OS_AGUARDANDO_CLIENTE = 'Aguardando Cliente Retirar';
/** Cliente já retirou o aparelho e o pagamento ainda está pendente. */
export const SITUACAO_OS_RETIRADO_AGUARDANDO_PAGAMENTO = 'Retirado aguardando pagamento';
/**
 * Reparo especializado de placa.
 * Fica fora do filtro padrão da lista e é atribuído ao técnico Rômulo.
 */
export const SITUACAO_OS_REPARO_AVANCADO_PLACA = 'Reparo avançado em placa';
export const TECNICO_OS_REPARO_AVANCADO_PLACA = 'Rômulo';
/**
 * Situação legada. Aparelho da loja passa a ser identificado pelo cliente Mundo Smart.
 * Permanece válida para OS antigas; não entra mais no filtro da lista.
 */
export const SITUACAO_OS_CELULAR_DA_LOJA = 'Celular da loja';
/**
 * Aparelho da loja que não será arrumado agora.
 * Sai da fila e das listas, sem concluir. Dá para voltar a Na assistência.
 */
export const SITUACAO_OS_NAO_ARRUMAR_AGORA = 'Não arrumar agora';
export const SITUACAO_OS_CANCELADO = 'Cancelado';
export const SITUACAO_OS_CONCLUIDO = 'Concluído';

/** Nome do cadastro da própria loja nas OS de aparelho para venda. */
export const NOME_CLIENTE_LOJA_MUNDO_SMART = 'Mundo Smart';

/** IDs do cadastro Mundo Smart (local e, quando informado, produção). */
export const CONTATO_IDS_LOJA_MUNDO_SMART: readonly number[] =
  environment.contatoIdsLojaMundoSmart ?? [];

/** Valor do filtro de lista: em andamento, sem Concluído, Cancelado e placa. */
export const SITUACAO_OS_FILTRO_EXCETO_CONCLUIDO = '__exceto_concluido__';
/** O filtro padrão, também sem retirada do cliente e sem pagamento pendente. */
export const SITUACAO_OS_FILTRO_EXCETO_RETIRADA = '__exceto_retirada__';


/** Padrão das lojas que enviam o aparelho. Mococa abre já em Na assistência. */
export const SITUACAO_OS_PADRAO = SITUACAO_OS_ABERTO;

/** Dias padrão do prazo ao entrar em Aguardando Peça. */
export const PRAZO_AGUARDANDO_PECA_DIAS_PADRAO = 3;

/** Aberto / Em transporte — SLA ainda não inicia. */
export const SITUACOES_OS_PRE_ASSISTENCIA: string[] = [
  SITUACAO_OS_ABERTO,
  SITUACAO_OS_EM_TRANSPORTE,
];

export const SITUACOES_OS: string[] = [
  SITUACAO_OS_ABERTO,
  SITUACAO_OS_EM_TRANSPORTE,
  SITUACAO_OS_NA_ASSISTENCIA,
  SITUACAO_OS_NA_BANCADA,
  SITUACAO_OS_EM_TESTE,
  SITUACAO_OS_AGUARDANDO_PECA,
  SITUACAO_OS_AGUARDANDO_APROVACAO,
  SITUACAO_OS_AGUARDANDO_RETORNO_LOJA,
  SITUACAO_OS_AGUARDANDO_CLIENTE,
  SITUACAO_OS_RETIRADO_AGUARDANDO_PAGAMENTO,
  SITUACAO_OS_REPARO_AVANCADO_PLACA,
  SITUACAO_OS_CELULAR_DA_LOJA,
  SITUACAO_OS_NAO_ARRUMAR_AGORA,
  SITUACAO_OS_CANCELADO,
  SITUACAO_OS_CONCLUIDO,
];

export const SITUACOES_OS_FILTRO: { value: string; label: string }[] = [
  { value: SITUACAO_OS_FILTRO_EXCETO_CONCLUIDO, label: 'Todas (exceto Concluído, Cancelado, placa e não arrumar agora)' },
  { value: SITUACAO_OS_FILTRO_EXCETO_RETIRADA, label: 'Em fila (sem retirada, pagamento, concluído, placa e não arrumar agora)' },
  { value: '', label: 'Todas' },
  ...SITUACOES_OS
    .filter(s => s !== SITUACAO_OS_CELULAR_DA_LOJA)
    .map(s => ({ value: s, label: s })),
];

const ALIASES: Record<string, string> = {
  'em aberto': SITUACAO_OS_ABERTO,
  aberto: SITUACAO_OS_ABERTO,
  'em transporte': SITUACAO_OS_EM_TRANSPORTE,
  transporte: SITUACAO_OS_EM_TRANSPORTE,
  'em andamento': SITUACAO_OS_NA_ASSISTENCIA,
  'na assistencia': SITUACAO_OS_NA_ASSISTENCIA,
  'na assistência': SITUACAO_OS_NA_ASSISTENCIA,
  'na bancada': SITUACAO_OS_NA_BANCADA,
  bancada: SITUACAO_OS_NA_BANCADA,
  assistencia: SITUACAO_OS_NA_ASSISTENCIA,
  assistência: SITUACAO_OS_NA_ASSISTENCIA,
  'em teste': SITUACAO_OS_EM_TESTE,
  teste: SITUACAO_OS_EM_TESTE,
  'aguardando peca': SITUACAO_OS_AGUARDANDO_PECA,
  'aguardando peça': SITUACAO_OS_AGUARDANDO_PECA,
  'aguardando aprovacao do cliente': SITUACAO_OS_AGUARDANDO_APROVACAO,
  'aguardando aprovação do cliente': SITUACAO_OS_AGUARDANDO_APROVACAO,
  'aguardando retorno a loja': SITUACAO_OS_AGUARDANDO_RETORNO_LOJA,
  'aguardando retorno à loja': SITUACAO_OS_AGUARDANDO_RETORNO_LOJA,
  'aguardando retorno loja': SITUACAO_OS_AGUARDANDO_RETORNO_LOJA,
  'retorno a loja': SITUACAO_OS_AGUARDANDO_RETORNO_LOJA,
  'aguardando cliente': SITUACAO_OS_AGUARDANDO_CLIENTE,
  'aguardando cliente retirar': SITUACAO_OS_AGUARDANDO_CLIENTE,
  'aguardando retirada': SITUACAO_OS_AGUARDANDO_CLIENTE,
  'retirado aguardando pagamento': SITUACAO_OS_RETIRADO_AGUARDANDO_PAGAMENTO,
  'retirado aguardando pagto': SITUACAO_OS_RETIRADO_AGUARDANDO_PAGAMENTO,
  'reparo avançado em placa': SITUACAO_OS_REPARO_AVANCADO_PLACA,
  'reparo avancado em placa': SITUACAO_OS_REPARO_AVANCADO_PLACA,
  'reparo em placa': SITUACAO_OS_REPARO_AVANCADO_PLACA,
  'celular da loja': SITUACAO_OS_CELULAR_DA_LOJA,
  'celular loja': SITUACAO_OS_CELULAR_DA_LOJA,
  'sem prioridade': SITUACAO_OS_CELULAR_DA_LOJA,
  'não arrumar agora': SITUACAO_OS_NAO_ARRUMAR_AGORA,
  'nao arrumar agora': SITUACAO_OS_NAO_ARRUMAR_AGORA,
  cancelada: SITUACAO_OS_CANCELADO,
  cancelado: SITUACAO_OS_CANCELADO,
  concluida: SITUACAO_OS_CONCLUIDO,
  concluída: SITUACAO_OS_CONCLUIDO,
  concluido: SITUACAO_OS_CONCLUIDO,
};

export function normalizarSituacaoOs(situacao?: string | null): string {
  const raw = (situacao || '').trim();
  if (!raw) return SITUACAO_OS_PADRAO;
  const chave = raw.toLowerCase();
  if (ALIASES[chave]) return ALIASES[chave];
  if (SITUACOES_OS.includes(raw)) return raw;
  return raw;
}

export function lojaOsEhMococa(lojaOrigem?: string | null): boolean {
  return normalizarLojaOs(lojaOrigem) === LOJA_OS_MOCOCA;
}

export function situacaoPadraoPorLoja(lojaOrigem?: string | null): string {
  return lojaOsEhMococa(lojaOrigem) ? SITUACAO_OS_NA_ASSISTENCIA : SITUACAO_OS_ABERTO;
}

export function osSituacaoPreAssistencia(situacao?: string | null): boolean {
  const s = normalizarSituacaoOs(situacao);
  return SITUACOES_OS_PRE_ASSISTENCIA.includes(s);
}

export function osSituacaoAguardandoPeca(situacao?: string | null): boolean {
  return normalizarSituacaoOs(situacao) === SITUACAO_OS_AGUARDANDO_PECA;
}

export function osSituacaoAguardandoCliente(situacao?: string | null): boolean {
  return normalizarSituacaoOs(situacao) === SITUACAO_OS_AGUARDANDO_CLIENTE;
}

export function osSituacaoRetiradoAguardandoPagamento(situacao?: string | null): boolean {
  return normalizarSituacaoOs(situacao) === SITUACAO_OS_RETIRADO_AGUARDANDO_PAGAMENTO;
}

export function osSituacaoReparoAvancadoPlaca(situacao?: string | null): boolean {
  return normalizarSituacaoOs(situacao) === SITUACAO_OS_REPARO_AVANCADO_PLACA;
}

export function osSituacaoCelularDaLoja(situacao?: string | null): boolean {
  return normalizarSituacaoOs(situacao) === SITUACAO_OS_CELULAR_DA_LOJA;
}

export function osSituacaoNaoArrumarAgora(situacao?: string | null): boolean {
  return normalizarSituacaoOs(situacao) === SITUACAO_OS_NAO_ARRUMAR_AGORA;
}

/** Cliente da própria loja (cadastro Mundo Smart), não um cliente externo. */
export function clienteEhLojaMundoSmart(nome?: string | null, id?: number | null): boolean {
  if (id != null && CONTATO_IDS_LOJA_MUNDO_SMART.includes(Number(id))) return true;
  const n = semAcento(nome ?? '').trim();
  return n === 'mundo smart' || n === 'mundosmart' || n.startsWith('mundo smart ');
}

export function osEhLojaMundoSmart(os?: {
  contato?: { nome?: string | null; id?: number | null } | null;
} | null): boolean {
  return clienteEhLojaMundoSmart(os?.contato?.nome, os?.contato?.id);
}

/** Fora do filtro padrão da lista (Concluído, Cancelado, placa e não arrumar agora). */
export function osSituacaoForaFiltroPadrao(situacao?: string | null): boolean {
  const s = normalizarSituacaoOs(situacao);
  return (
    s === SITUACAO_OS_CONCLUIDO
    || s === SITUACAO_OS_CANCELADO
    || s === SITUACAO_OS_REPARO_AVANCADO_PLACA
    || s === SITUACAO_OS_NAO_ARRUMAR_AGORA
  );
}

/** Fora da fila ativa: o padrão, mais retirada do cliente e pagamento pendente. */
export function osSituacaoForaFiltroSemRetirada(situacao?: string | null): boolean {
  const s = normalizarSituacaoOs(situacao);
  return osSituacaoForaFiltroPadrao(s)
    || s === SITUACAO_OS_AGUARDANDO_CLIENTE
    || s === SITUACAO_OS_RETIRADO_AGUARDANDO_PAGAMENTO;
}

/** Técnico já definido pela situação. Reparo em placa fica com Rômulo (aceita o nome cadastrado). */
export function tecnicoFixoDaSituacao(situacao?: string | null): string | null {
  return osSituacaoReparoAvancadoPlaca(situacao) ? TECNICO_OS_REPARO_AVANCADO_PLACA : null;
}

export function resolverTecnicoFixo(
  situacao: string | null | undefined,
  tecnicos: Array<{ nome: string }> = [],
): string | null {
  const fixo = tecnicoFixoDaSituacao(situacao);
  if (!fixo) return null;
  const alvo = semAcento(fixo);
  const encontrado = tecnicos.find(t => semAcento(t.nome) === alvo);
  return encontrado?.nome ?? fixo;
}

function semAcento(valor: string): string {
  return valor.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

export function osSituacaoEmTeste(situacao?: string | null): boolean {
  return normalizarSituacaoOs(situacao) === SITUACAO_OS_EM_TESTE;
}

export function osSituacaoAguardandoRetornoLoja(situacao?: string | null): boolean {
  return normalizarSituacaoOs(situacao) === SITUACAO_OS_AGUARDANDO_RETORNO_LOJA;
}

/** Situações que exigem técnico responsável cadastrado. */
export function osSituacaoExigeTecnico(situacao?: string | null): boolean {
  const s = normalizarSituacaoOs(situacao);
  return (
    s === SITUACAO_OS_EM_TESTE
    || s === SITUACAO_OS_AGUARDANDO_RETORNO_LOJA
    || s === SITUACAO_OS_AGUARDANDO_CLIENTE
    || s === SITUACAO_OS_REPARO_AVANCADO_PLACA
    || s === SITUACAO_OS_CONCLUIDO
    || s === SITUACAO_OS_CANCELADO
  );
}

/**
 * Abre o modal de técnico só se a situação exige e a OS ainda não tem técnico válido.
 */
export function osPrecisaEscolherTecnico(
  situacao?: string | null,
  tecnicoAtual?: string | null,
  tecnicosAtivos: Array<{ nome: string }> = [],
): boolean {
  if (!osSituacaoExigeTecnico(situacao)) return false;
  const nome = tecnicoAtual?.trim();
  if (!nome) return true;
  return !tecnicosAtivos.some(t => t.nome.toLowerCase() === nome.toLowerCase());
}

/** Situações permitidas (todas as lojas). */
export function situacoesDisponiveisPorLoja(_lojaOrigem?: string | null): string[] {
  return [...SITUACOES_OS];
}

/**
 * "Celular da loja" só permanece na lista quando a OS já está nessa situação,
 * para poder sair dela. Aparelho da loja é o cliente Mundo Smart, não o status.
 */
export function situacoesDisponiveisParaCliente(
  lojaOrigem?: string | null,
  clienteNome?: string | null,
  situacaoAtual?: string | null,
  clienteId?: number | null,
): string[] {
  const todas = situacoesDisponiveisPorLoja(lojaOrigem);
  const loja = clienteEhLojaMundoSmart(clienteNome, clienteId);
  return todas.filter(s => {
    if (s === SITUACAO_OS_CELULAR_DA_LOJA && !osSituacaoCelularDaLoja(situacaoAtual)) return false;
    if (s === SITUACAO_OS_NAO_ARRUMAR_AGORA && !loja && !osSituacaoNaoArrumarAgora(situacaoAtual)) return false;
    return true;
  });
}

/** Normaliza a situação; padrão Aberto quando vazia. */
export function ajustarSituacaoParaLoja(
  situacao: string | null | undefined,
  _lojaOrigem?: string | null,
): string {
  return normalizarSituacaoOs(situacao || SITUACAO_OS_PADRAO);
}

/** Categorias obrigatórias ao cancelar. O id é o valor gravado. */
export const CATEGORIAS_CANCELAMENTO_OS: ReadonlyArray<{ id: string; nome: string }> = [
  { id: 'problema_placa', nome: 'Problema de placa' },
  { id: 'cliente_desistiu', nome: 'Cliente desistiu' },
  { id: 'os_duplicada', nome: 'OS duplicada' },
  { id: 'defeito_nao_confirmou', nome: 'Defeito não se confirmou' },
  { id: 'garantia_nao_concedida', nome: 'Garantia não concedida e cliente desistiu' },
  { id: 'falta_peca', nome: 'Falta de peça nos fornecedores' },
];

/** Categorias obrigatórias ao abrir um retorno. O id é o valor gravado. */
export const CATEGORIAS_RETORNO_OS: ReadonlyArray<{ id: string; nome: string }> = [
  { id: 'sensor_proximidade', nome: 'Sensor de proximidade' },
  { id: 'touch_falhando', nome: 'Touch falhando' },
  { id: 'touch_fantasma', nome: 'Touch fantasma' },
  { id: 'nao_carrega', nome: 'Não carrega' },
  { id: 'nao_segura_carga', nome: 'Não segura carga' },
  { id: 'camera', nome: 'Câmera' },
  { id: 'nfc', nome: 'NFC' },
];

export const DESCRICAO_RETORNO_MAX = 180;

export function labelCategoriaRetorno(id?: string | null): string {
  const texto = id?.trim();
  if (!texto) return '';
  return CATEGORIAS_RETORNO_OS.find(c => c.id === texto)?.nome ?? texto;
}

export function labelCategoriaCancelamento(id?: string | null): string {
  const texto = id?.trim();
  if (!texto) return '';
  return CATEGORIAS_CANCELAMENTO_OS.find(c => c.id === texto)?.nome ?? texto;
}

/** 2d 3h, 5h 10min, 12min ou agora. */
export function formatarDuracaoOs(segundos?: number | null): string {
  const total = Math.max(0, Math.floor(segundos ?? 0));
  const dias = Math.floor(total / 86400);
  const horas = Math.floor((total % 86400) / 3600);
  const minutos = Math.floor((total % 3600) / 60);
  if (dias > 0) return horas > 0 ? `${dias}d ${horas}h` : `${dias}d`;
  if (horas > 0) return minutos > 0 ? `${horas}h ${minutos}min` : `${horas}h`;
  if (minutos > 0) return `${minutos}min`;
  return 'agora';
}

/** Data/hora de Brasília (+N dias) no formato datetime-local. */
export function prazoPecaPadraoDatetimeLocal(
  dias: number = PRAZO_AGUARDANDO_PECA_DIAS_PADRAO,
  base: Date = new Date(),
): string {
  const d = new Date(base.getTime());
  d.setDate(d.getDate() + Math.max(1, dias));
  return agoraDatetimeLocalBrasil(d);
}
