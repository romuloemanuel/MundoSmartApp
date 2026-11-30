import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

export type ColunaTarefa = string;
export type PrioridadeTarefa = 'emergencia' | 'critico' | 'normal';

export interface Tarefa {
  id?: string;
  titulo: string;
  descricao?: string;
  donoId?: string | null;
  donoNome?: string | null;
  sobreOs?: boolean;
  coluna: ColunaTarefa;
  prioridade: PrioridadeTarefa;
  prazo?: string | null;
  ordem: number;
  criadoEm?: string;
  atualizadoEm?: string;
  criadoPor?: string | null;
}

export interface TarefaSalvar {
  titulo: string;
  descricao?: string;
  donoId?: string | null;
  donoNome?: string | null;
  sobreOs?: boolean;
  coluna: ColunaTarefa;
  prioridade: PrioridadeTarefa;
  prazo?: string | null;
  ordem?: number;
}

export interface TarefaOrdem {
  id: string;
  coluna: ColunaTarefa;
  ordem: number;
}

@Injectable({ providedIn: 'root' })
export class TarefasService {
  private readonly apiUrl = `${environment.apiUrl}/tarefas`;

  constructor(private http: HttpClient) {}

  listar(donoId?: string): Observable<Tarefa[]> {
    let params = new HttpParams();
    if (donoId) params = params.set('donoId', donoId);
    return this.http.get<Tarefa[]>(this.apiUrl, { params });
  }

  criar(body: TarefaSalvar): Observable<Tarefa> {
    return this.http.post<Tarefa>(this.apiUrl, body);
  }

  atualizar(id: string, body: TarefaSalvar): Observable<Tarefa> {
    return this.http.put<Tarefa>(`${this.apiUrl}/${id}`, body);
  }

  reordenar(itens: TarefaOrdem[]): Observable<void> {
    return this.http.post<void>(`${this.apiUrl}/reordenar`, { itens });
  }

  excluir(id: string): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/${id}`);
  }
}
