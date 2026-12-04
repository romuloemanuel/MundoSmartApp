import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { DepreciacaoModelo, PrecificacaoCadastro, PrecoModelo, RegrasPrecificacao } from '../config/precificacao.config';

@Injectable({ providedIn: 'root' })
export class PrecificacaoService {
  private readonly api = `${environment.apiUrl}/precificacao`;

  constructor(private http: HttpClient) {}

  obter(): Observable<PrecificacaoCadastro> {
    return this.http.get<PrecificacaoCadastro>(this.api);
  }

  salvarRegras(regras: RegrasPrecificacao): Observable<PrecificacaoCadastro> {
    return this.http.put<PrecificacaoCadastro>(`${this.api}/regras`, regras);
  }

  salvarPreco(preco: Omit<PrecoModelo, 'id'>): Observable<PrecificacaoCadastro> {
    return this.http.put<PrecificacaoCadastro>(`${this.api}/precos`, preco);
  }

  excluirPreco(id: string): Observable<PrecificacaoCadastro> {
    return this.http.delete<PrecificacaoCadastro>(`${this.api}/precos`, { params: { id } });
  }

  salvarDepreciacao(depreciacao: Omit<DepreciacaoModelo, 'id'>): Observable<PrecificacaoCadastro> {
    return this.http.put<PrecificacaoCadastro>(`${this.api}/depreciacao`, depreciacao);
  }

  excluirDepreciacao(modeloId: string): Observable<PrecificacaoCadastro> {
    return this.http.delete<PrecificacaoCadastro>(`${this.api}/depreciacao`, { params: { id: modeloId } });
  }

  salvarCotacao(valor: number): Observable<PrecificacaoCadastro> {
    return this.http.put<PrecificacaoCadastro>(`${this.api}/cotacao`, { valor });
  }
}
