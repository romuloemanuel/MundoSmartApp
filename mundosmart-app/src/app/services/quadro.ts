import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

export type QuadroTipo = 'tarefas' | 'os';

export interface QuadroColuna {
  id?: string;
  nome: string;
  cor: string;
  ordem: number;
  chave?: string | null;
  quadro?: QuadroTipo | null;
}

export interface OsQuadroPosicao {
  id?: string;
  osId: number;
  colunaId: string;
  ordem: number;
  puxada?: boolean;
}

@Injectable({ providedIn: 'root' })
export class QuadroService {
  private readonly apiUrl = `${environment.apiUrl}/quadro`;

  constructor(private http: HttpClient) {}

  listarColunas(quadro: QuadroTipo): Observable<QuadroColuna[]> {
    const params = new HttpParams().set('quadro', quadro);
    return this.http.get<QuadroColuna[]>(`${this.apiUrl}/colunas`, { params });
  }

  criarColuna(nome: string, cor: string, quadro: QuadroTipo): Observable<QuadroColuna> {
    return this.http.post<QuadroColuna>(`${this.apiUrl}/colunas`, { nome, cor, quadro });
  }

  atualizarColuna(id: string, nome: string, cor: string): Observable<QuadroColuna> {
    return this.http.put<QuadroColuna>(`${this.apiUrl}/colunas/${id}`, { nome, cor });
  }

  reordenarColunas(ids: string[]): Observable<void> {
    return this.http.post<void>(`${this.apiUrl}/colunas/reordenar`, { ids });
  }

  excluirColuna(id: string): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/colunas/${id}`);
  }

  listarOs(): Observable<OsQuadroPosicao[]> {
    return this.http.get<OsQuadroPosicao[]>(`${this.apiUrl}/os`);
  }

  reordenarOs(itens: { osId: number; colunaId: string; ordem: number; puxada?: boolean }[]): Observable<void> {
    return this.http.post<void>(`${this.apiUrl}/os/reordenar`, { itens });
  }
}
