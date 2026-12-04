import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Observable, of } from 'rxjs';
import { map } from 'rxjs/operators';
import { AparelhosService } from '../../../services/aparelhos';
import { PrecificacaoService } from '../../../services/precificacao.service';
import { MarcaAparelho, ModeloAparelho } from '../../../models/bling.models';
import { MODELO_LIMITE_LISTA } from '../../../config/aparelhos.config';
import { AutocompleteCriavel, AutocompleteItem } from '../../../components/autocomplete-criavel/autocomplete-criavel';
import { avisarErroUsuario, avisarSucessoUsuario } from '../../../services/user-feedback.service';
import {
  AvariaPreco,
  DepreciacaoModelo,
  PrecoModelo,
  RegrasPrecificacao,
  chavePreco,
  clonarRegras,
  depreciacaoDoModelo,
  mesclarAvarias,
  normalizarCadastro,
  numeroDe,
  regrasPadrao,
} from '../../../config/precificacao.config';

@Component({
  selector: 'app-precos-aparelho',
  standalone: true,
  imports: [CommonModule, FormsModule, AutocompleteCriavel],
  templateUrl: './precos.html',
  styleUrl: './precos.scss',
})
export class PrecosAparelhoPage implements OnInit {
  readonly configuracoes = ['16 GB', '32 GB', '64 GB', '128 GB', '256 GB', '512 GB', '1 TB', '2 TB'];

  marcas: MarcaAparelho[] = [];
  modelos: ModeloAparelho[] = [];
  marcaId = '';
  modelo: AutocompleteItem | null = null;
  modeloKey = 0;
  configuracao = '128 GB';
  valorCadastro = '';
  rascunho: RegrasPrecificacao = regrasPadrao();
  precos: PrecoModelo[] = [];
  depMarcaId = '';
  depModelo: AutocompleteItem | null = null;
  depModeloKey = 0;
  depModelos: ModeloAparelho[] = [];
  depRascunho: RegrasPrecificacao = regrasPadrao();
  depAvarias: AvariaPreco[] = mesclarAvarias();
  depreciacoes: DepreciacaoModelo[] = [];
  carregando = true;
  salvando = false;

  buscarModeloFn = (termo: string): Observable<AutocompleteItem[]> => {
    if (!this.marcaId) return of([]);
    const filtrar = (lista: ModeloAparelho[]) => {
      const partes = this.tokens(termo);
      return lista
        .filter(item => partes.every(parte => this.normalizar(item.nome).includes(parte)))
        .map(item => ({ id: item.id, nome: item.nome, marcaId: item.marcaId, marcaNome: item.marcaNome }));
    };
    if (this.modelos.length) return of(filtrar(this.modelos));
    return this.aparelhos.listarModelos({
      marcaId: this.marcaId,
      tipoDispositivo: 'Celular',
      limite: MODELO_LIMITE_LISTA,
    }).pipe(map(lista => filtrar(lista ?? [])));
  };

  buscarModeloDepFn = (termo: string): Observable<AutocompleteItem[]> => {
    if (!this.depMarcaId) return of([]);
    const filtrar = (lista: ModeloAparelho[]) => {
      const partes = this.tokens(termo);
      return lista
        .filter(item => partes.every(parte => this.normalizar(item.nome).includes(parte)))
        .map(item => ({ id: item.id, nome: item.nome, marcaId: item.marcaId, marcaNome: item.marcaNome }));
    };
    if (this.depModelos.length) return of(filtrar(this.depModelos));
    return this.aparelhos.listarModelos({
      marcaId: this.depMarcaId,
      tipoDispositivo: 'Celular',
      limite: MODELO_LIMITE_LISTA,
    }).pipe(map(lista => filtrar(lista ?? [])));
  };

  constructor(
    private aparelhos: AparelhosService,
    private precificacao: PrecificacaoService,
  ) {}

  ngOnInit(): void {
    this.precificacao.obter().subscribe({
      next: doc => this.aplicar(doc),
      error: () => {
        this.carregando = false;
        avisarErroUsuario('Não foi possível carregar o cadastro de preço.');
      },
    });
    this.aparelhos.listarMarcas(undefined, 'Celular').subscribe({
      next: lista => { this.marcas = lista ?? []; },
      error: () => avisarErroUsuario('Não foi possível carregar as marcas.'),
    });
  }

  get precoAtual(): PrecoModelo | null {
    if (!this.modelo?.id) return null;
    const id = chavePreco(this.modelo.id, this.configuracao);
    return this.precos.find(preco => preco.id === id) ?? null;
  }

  get precosOrdenados(): PrecoModelo[] {
    return [...this.precos].sort((a, b) =>
      `${a.marca} ${a.modelo} ${a.configuracao}`.localeCompare(
        `${b.marca} ${b.modelo} ${b.configuracao}`,
        'pt-BR',
      ));
  }

  get depreciacaoAtual(): DepreciacaoModelo | null {
    return depreciacaoDoModelo(this.depreciacoes, this.depModelo?.id);
  }

  get depreciacoesOrdenadas(): DepreciacaoModelo[] {
    return [...this.depreciacoes].sort((a, b) =>
      `${a.marca} ${a.modelo}`.localeCompare(`${b.marca} ${b.modelo}`, 'pt-BR'));
  }

  get exemploBateria(): string {
    return this.exemploDe(this.rascunho);
  }

  get exemploDepreciacao(): string {
    return this.exemploDe(this.depRascunho);
  }

  onMarca(id: string): void {
    this.marcaId = id;
    this.modelo = null;
    this.modelos = [];
    this.modeloKey += 1;
    this.valorCadastro = '';
    if (!id) return;
    this.carregarModelos(id);
  }

  onModelo(item: AutocompleteItem | null): void {
    this.modelo = item;
    this.preencherValorCadastro();
  }

  onConfiguracao(valor: string): void {
    this.configuracao = valor;
    this.preencherValorCadastro();
  }

  onDepMarca(id: string): void {
    this.depMarcaId = id;
    this.depModelo = null;
    this.depModelos = [];
    this.depModeloKey += 1;
    this.depRascunho = clonarRegras(this.rascunho);
    this.depAvarias = mesclarAvarias();
    if (!id) return;
    this.carregarModelosDep(id);
  }

  onDepModelo(item: AutocompleteItem | null): void {
    this.depModelo = item;
    this.preencherDepreciacao();
  }

  salvarPreco(): void {
    if (!this.modelo?.id || !this.modelo.nome) {
      avisarErroUsuario('Escolha o modelo.');
      return;
    }
    const valor = numeroDe(this.valorCadastro);
    if (!(valor > 0)) {
      avisarErroUsuario('Informe o valor de um aparelho bom.');
      return;
    }
    const marca = this.marcas.find(item => item.id === this.marcaId)?.nome || this.modelo.marcaNome || '';
    this.salvando = true;
    this.precificacao.salvarPreco({
      marcaId: this.marcaId,
      marca,
      modeloId: this.modelo.id,
      modelo: this.modelo.nome,
      configuracao: this.configuracao,
      valorBom: valor,
    }).subscribe({
      next: doc => {
        this.precos = normalizarCadastro(doc).precos;
        this.salvando = false;
        this.preencherValorCadastro();
        avisarSucessoUsuario('Preço salvo para a loja inteira.');
      },
      error: () => { this.salvando = false; },
    });
  }

  salvarRegras(): void {
    const pedido: RegrasPrecificacao = {
      percentualPorPonto: Number(this.rascunho.percentualPorPonto) || 0,
      adicionalNaoOriginal: Number(this.rascunho.adicionalNaoOriginal) || 0,
      itens: this.rascunho.itens.map(item => ({
        ...item,
        percentual: Number(item.percentual) || 0,
      })),
    };
    this.salvando = true;
    this.precificacao.salvarRegras(pedido).subscribe({
      next: doc => {
        const cadastro = normalizarCadastro(doc);
        this.rascunho = clonarRegras({
          percentualPorPonto: cadastro.percentualPorPonto,
          adicionalNaoOriginal: cadastro.adicionalNaoOriginal,
          itens: cadastro.itens,
        });
        this.salvando = false;
        avisarSucessoUsuario('Padrão da loja salvo.');
        this.preencherDepreciacao();
      },
      error: () => { this.salvando = false; },
    });
  }

  salvarDepreciacao(): void {
    if (!this.depModelo?.id || !this.depModelo.nome) {
      avisarErroUsuario('Escolha o modelo.');
      return;
    }
    const marca = this.marcas.find(item => item.id === this.depMarcaId)?.nome || this.depModelo.marcaNome || '';
    this.salvando = true;
    this.precificacao.salvarDepreciacao({
      marcaId: this.depMarcaId,
      marca,
      modeloId: this.depModelo.id,
      modelo: this.depModelo.nome,
      percentualPorPonto: Number(this.depRascunho.percentualPorPonto) || 0,
      adicionalNaoOriginal: Number(this.depRascunho.adicionalNaoOriginal) || 0,
      itens: this.depRascunho.itens.map(item => ({
        ...item,
        percentual: Number(item.percentual) || 0,
      })),
      valorDolar: depreciacaoDoModelo(this.depreciacoes, this.depModelo.id)?.valorDolar ?? 0,
      valorReais: depreciacaoDoModelo(this.depreciacoes, this.depModelo.id)?.valorReais ?? 0,
      avarias: this.depAvarias.map(item => ({
        ...item,
        valor: Number(item.valor) || 0,
        aviso: (item.aviso || '').trim(),
      })),
    }).subscribe({
      next: doc => {
        this.aplicar(doc);
        avisarSucessoUsuario('Depreciação salva para este modelo.');
      },
      error: () => { this.salvando = false; },
    });
  }

  usarPreco(preco: PrecoModelo): void {
    this.marcaId = preco.marcaId || '';
    this.modelo = {
      id: preco.modeloId,
      nome: preco.modelo,
      marcaId: preco.marcaId,
      marcaNome: preco.marca,
    };
    if (this.configuracoes.includes(preco.configuracao)) this.configuracao = preco.configuracao;
    this.modeloKey += 1;
    this.valorCadastro = this.formatarEntrada(preco.valorBom);
    if (this.marcaId) this.carregarModelos(this.marcaId);
  }

  usarDepreciacao(item: DepreciacaoModelo): void {
    this.depMarcaId = item.marcaId || '';
    this.depModelo = {
      id: item.modeloId,
      nome: item.modelo,
      marcaId: item.marcaId,
      marcaNome: item.marca,
    };
    this.depModeloKey += 1;
    this.depRascunho = clonarRegras(item);
    this.depAvarias = mesclarAvarias(item.avarias);
    if (this.depMarcaId) this.carregarModelosDep(this.depMarcaId);
  }

  excluirDepreciacao(item: DepreciacaoModelo): void {
    if (!confirm(`Excluir a depreciação de ${item.modelo}?`)) return;
    this.salvando = true;
    this.precificacao.excluirDepreciacao(item.modeloId).subscribe({
      next: doc => {
        this.aplicar(doc);
        avisarSucessoUsuario('Depreciação excluída. Este modelo volta ao padrão da loja.');
      },
      error: () => { this.salvando = false; },
    });
  }

  excluirPreco(preco: PrecoModelo): void {
    if (!confirm(`Excluir o preço de ${preco.modelo} ${preco.configuracao}?`)) return;
    const eraAtual = this.precoAtual?.id === preco.id;
    this.salvando = true;
    this.precificacao.excluirPreco(preco.id).subscribe({
      next: doc => {
        this.precos = normalizarCadastro(doc).precos;
        this.salvando = false;
        if (eraAtual) this.valorCadastro = '';
        avisarSucessoUsuario('Preço excluído.');
      },
      error: () => { this.salvando = false; },
    });
  }

  dinheiro(valor: number): string {
    return valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  }

  percentual(valor: number): string {
    return `${valor.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%`;
  }

  private aplicar(doc: Parameters<typeof normalizarCadastro>[0]): void {
    const cadastro = normalizarCadastro(doc);
    this.rascunho = clonarRegras({
      percentualPorPonto: cadastro.percentualPorPonto,
      adicionalNaoOriginal: cadastro.adicionalNaoOriginal,
      itens: cadastro.itens,
    });
    this.precos = cadastro.precos;
    this.depreciacoes = cadastro.depreciacoes;
    this.carregando = false;
    this.salvando = false;
    this.preencherValorCadastro();
    this.preencherDepreciacao();
  }

  private preencherValorCadastro(): void {
    const preco = this.precoAtual;
    this.valorCadastro = preco ? this.formatarEntrada(preco.valorBom) : '';
  }

  private preencherDepreciacao(): void {
    const propria = this.depreciacaoAtual;
    this.depRascunho = clonarRegras(propria ?? this.rascunho);
    this.depAvarias = mesclarAvarias(propria?.avarias);
  }

  private exemploDe(regras: RegrasPrecificacao): string {
    const por = Number(regras.percentualPorPonto) || 0;
    const extra = Number(regras.adicionalNaoOriginal) || 0;
    const pct = Math.round((100 - 89) * por * 100) / 100;
    return `Saúde de 89% tira ${this.percentual(pct)} do valor. Se a bateria não for original, soma mais ${this.percentual(extra)}.`;
  }

  private formatarEntrada(valor: number): string {
    return valor.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  private carregarModelos(marcaId: string): void {
    this.aparelhos.listarModelos({
      marcaId,
      tipoDispositivo: 'Celular',
      limite: MODELO_LIMITE_LISTA,
    }).subscribe({
      next: lista => {
        if (this.marcaId === marcaId) this.modelos = lista ?? [];
      },
    });
  }

  private carregarModelosDep(marcaId: string): void {
    this.aparelhos.listarModelos({
      marcaId,
      tipoDispositivo: 'Celular',
      limite: MODELO_LIMITE_LISTA,
    }).subscribe({
      next: lista => {
        if (this.depMarcaId === marcaId) this.depModelos = lista ?? [];
      },
    });
  }

  private normalizar(valor: string): string {
    return valor.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  }

  private tokens(termo: string): string[] {
    return this.normalizar(termo).split(/\s+/).filter(parte => parte.length > 0);
  }
}
