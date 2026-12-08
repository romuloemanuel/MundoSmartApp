import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

export interface InventarioPessoa {
  id: string;
  nome: string;
}

export interface InventarioResumo {
  id: string;
  nome: string;
  status: string;
  abertoEm?: string;
  finalizadoEm?: string;
  finalizadoPor?: string;
}

export interface InventarioAberto {
  id: string;
  nome: string;
  status: string;
  abertoEm: string;
  finalizadoEm?: string;
  finalizadoPor?: string;
  participantes: InventarioPessoa[];
}

export interface InventarioLoteEscolha {
  peca: string;
  itemId: string;
  pedido: string;
  entrada: string;
  restante: number;
  validadoPor?: string;
}

export interface InventarioEtapaCard {
  id: string;
  titulo: string;
  marca: string;
  grupo: string;
  emAndamento: boolean;
  contando: string[];
  lotes: InventarioLoteEscolha[];
  fechadaEm?: string;
}

export interface InventarioLinha {
  id: string;
  nome: string;
  modelos: string;
  sistema: number;
  encontrada?: number;
  categoria?: string;
  tipoTela: string;
  cor?: string;
}

export interface InventarioFilaItem {
  id: string;
  nome: string;
  modelos: string;
  feito: boolean;
}

export interface InventarioContagem {
  etapaId: string;
  titulo: string;
  telas: boolean;
  baterias: boolean;
  contando: string[];
  grade: InventarioGradeTipo[];
  fase: 'contando' | 'zerados';
  faltam: number;
  atual?: InventarioLinha;
  fila: InventarioFilaItem[];
  zerados: InventarioLinha[];
  editadas: InventarioLinha[];
  totalZerados: number;
}

export interface InventarioMapaEtapa {
  id: string;
  titulo: string;
  status: string;
  responsavelNome?: string;
  desde?: string;
  fechadaEm?: string;
  diferencas: number;
}

export interface InventarioMapaMarca {
  marca: string;
  tipos: { tipo: string; etapas: InventarioMapaEtapa[] }[];
}

export interface InventarioMudanca {
  pecaNome: string;
  cor?: string;
  modelos: string;
  marca: string;
  tipo: string;
  lote: string;
  sistema: number;
  contado: number;
  diferenca: number;
  quem: string;
  ajustado: boolean;
  movimentoDepois: boolean;
}

export interface InventarioFora {
  modeloId: string;
  nome: string;
  marca: string;
}

export interface InventarioPainel {
  admin: boolean;
  participante: boolean;
  pessoas: InventarioPessoa[];
  aberto?: InventarioAberto;
  finalizados: InventarioResumo[];
  mensagem?: string;
  contandoAgora: number;
  limiteContando: number;
  sugestao?: InventarioEtapaCard;
  livres: InventarioEtapaCard[];
  concluidas: InventarioEtapaCard[];
  contagem?: InventarioContagem;
  progresso?: {
    fechadas: number;
    total: number;
    faltam: number;
    podeFinalizar: boolean;
    motivo?: string;
  };
  mapa: InventarioMapaMarca[];
  mudancas: InventarioMudanca[];
  fora: InventarioFora[];
}

export interface InventarioGradeTipo {
  tipo: string;
  modelo: string;
  rotulo: string;
  total: number;
  itemId: string;
  feito: boolean;
  encontrada?: number;
  diferenca?: number;
  lotes: InventarioLoteLinha[];
}

export interface InventarioLoteLinha {
  id: string;
  pedido: string;
  fornecedor: string;
  marca: string;
  modelo: string;
  cor?: string;
  garantiaMeses: number;
  garantiaAte: string;
  entrada: string;
  restante: number;
  inicial: number;
  custo: number;
  fechado: boolean;
  validado: boolean;
  validadoPor?: string;
}

export interface InventarioLotes {
  saldo: number;
  lotes: InventarioLoteLinha[];
}

export interface InventarioOsOpcao {
  id: string;
  numero: string;
  modelo: string;
  cliente: string;
  situacao: string;
  imei: string;
  tecnico: string;
  entrada: string;
  pecasUsadas: number;
  pecas: string;
}

export interface InventarioContarResposta {
  precisaDecisao: boolean;
  sistema: number;
  encontrada: number;
  painel?: InventarioPainel;
}

export interface InventarioEtapaDetalhe {
  id: string;
  titulo: string;
  status: string;
  itens: {
    pecaNome: string;
    cor?: string;
    modelos: string;
    sistemaAtual: number;
    ultima?: {
      quem: string;
      quando: string;
      sistema: number;
      encontrada: number;
      diferenca: number;
      ajustado: boolean;
      origem: string;
    };
    historico: {
      quem: string;
      quando: string;
      sistema: number;
      encontrada: number;
      diferenca: number;
      ajustado: boolean;
      origem: string;
    }[];
  }[];
}

@Injectable({ providedIn: 'root' })
export class InventarioService {
  private readonly base = `${environment.apiUrl}/inventario`;

  constructor(private http: HttpClient) {}

  painel(): Observable<InventarioPainel> {
    return this.http.get<InventarioPainel>(this.base);
  }

  consultar(id: string): Observable<InventarioPainel> {
    return this.http.get<InventarioPainel>(`${this.base}/${id}`);
  }

  abrir(nome: string): Observable<InventarioPainel> {
    return this.http.post<InventarioPainel>(this.base, { nome });
  }

  finalizar(id: string): Observable<InventarioPainel> {
    return this.http.post<InventarioPainel>(`${this.base}/${id}/finalizar`, {});
  }

  comecar(inventarioId: string, etapaId: string): Observable<InventarioPainel> {
    return this.http.post<InventarioPainel>(`${this.base}/${inventarioId}/etapas/${etapaId}/comecar`, {});
  }

  devolver(inventarioId: string, etapaId: string): Observable<InventarioPainel> {
    return this.http.post<InventarioPainel>(`${this.base}/${inventarioId}/etapas/${etapaId}/devolver`, {});
  }

  sair(inventarioId: string, etapaId: string): Observable<InventarioPainel> {
    return this.http.post<InventarioPainel>(`${this.base}/${inventarioId}/etapas/${etapaId}/sair`, {});
  }

  reabrir(inventarioId: string, etapaId: string): Observable<InventarioPainel> {
    return this.http.post<InventarioPainel>(`${this.base}/${inventarioId}/etapas/${etapaId}/reabrir`, {});
  }

  contar(inventarioId: string, itemId: string, quantidade: number, origem: string, ajustar?: boolean, sistemaAntes?: number): Observable<InventarioContarResposta> {
    return this.http.post<InventarioContarResposta>(`${this.base}/${inventarioId}/itens/${itemId}/contar`, {
      quantidade,
      origem,
      ajustar: ajustar ?? null,
      sistemaAntes: sistemaAntes ?? null,
    });
  }

  lotes(inventarioId: string, itemId: string): Observable<InventarioLotes> {
    return this.http.get<InventarioLotes>(`${this.base}/${inventarioId}/itens/${itemId}/lotes`);
  }

  osRetirada(inventarioId: string, itemId: string, loteId: string): Observable<InventarioOsOpcao[]> {
    const params = new HttpParams().set('loteId', loteId);
    return this.http.get<InventarioOsOpcao[]>(`${this.base}/${inventarioId}/itens/${itemId}/os`, { params });
  }

  incluirLote(inventarioId: string, itemId: string, loteId: string): Observable<InventarioLotes> {
    return this.http.post<InventarioLotes>(`${this.base}/${inventarioId}/itens/${itemId}/lotes/${loteId}/incluir`, {});
  }

  diminuirLote(inventarioId: string, itemId: string, loteId: string): Observable<InventarioLotes> {
    return this.http.post<InventarioLotes>(`${this.base}/${inventarioId}/itens/${itemId}/lotes/${loteId}/diminuir`, {});
  }

  validarLote(inventarioId: string, itemId: string, loteId: string): Observable<InventarioPainel> {
    return this.http.post<InventarioPainel>(`${this.base}/${inventarioId}/itens/${itemId}/lotes/${loteId}/ok`, {});
  }

  validarZeradas(inventarioId: string, etapaId: string): Observable<InventarioPainel> {
    return this.http.post<InventarioPainel>(`${this.base}/${inventarioId}/etapas/${etapaId}/zeradas/validar`, {});
  }

  retirarLote(inventarioId: string, itemId: string, loteId: string, osId: string): Observable<InventarioLotes> {
    return this.http.post<InventarioLotes>(`${this.base}/${inventarioId}/itens/${itemId}/lotes/${loteId}/retirar`, { osId });
  }

  confirmarZerados(inventarioId: string, etapaId: string): Observable<InventarioPainel> {
    return this.http.post<InventarioPainel>(`${this.base}/${inventarioId}/etapas/${etapaId}/zerados`, {});
  }

  detalhe(inventarioId: string, etapaId: string): Observable<InventarioEtapaDetalhe> {
    return this.http.get<InventarioEtapaDetalhe>(`${this.base}/${inventarioId}/etapas/${etapaId}`);
  }

  alterarFora(modeloId: string, fora: boolean): Observable<InventarioPainel> {
    return this.http.post<InventarioPainel>(`${this.base}/fora`, { modeloId, fora });
  }

  buscarModelos(termo: string): Observable<{ modeloId: string; nome: string; marca: string }[]> {
    const params = new HttpParams().set('termo', termo);
    return this.http.get<{ modeloId: string; nome: string; marca: string }[]>(`${this.base}/busca-modelos`, { params });
  }
}
