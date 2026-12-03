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
import { MARGEM_LIMITE_PERCENTUAL } from '../../../utils/margem-limite';
import { avisarErroUsuario, avisarSucessoUsuario } from '../../../services/user-feedback.service';
import {
  CaracteristicaPreco,
  FAIXAS_PRECIFICACAO,
  FaixaDesvalorizacao,
  PrecoModelo,
  RegrasPrecificacao,
  DepreciacaoModelo,
  calcularPrecificacao,
  chavePreco,
  depreciacaoDoModelo,
  normalizarCadastro,
  regrasPadrao,
} from '../../../config/precificacao.config';

@Component({
  selector: 'app-precificar-aparelho',
  standalone: true,
  imports: [CommonModule, FormsModule, AutocompleteCriavel],
  templateUrl: './precificar.html',
  styleUrl: './precificar.scss',
})
export class PrecificarAparelhoPage implements OnInit {
  readonly margemPct = MARGEM_LIMITE_PERCENTUAL;
  readonly faixas = FAIXAS_PRECIFICACAO;
  readonly configuracoes = ['16 GB', '32 GB', '64 GB', '128 GB', '256 GB', '512 GB', '1 TB', '2 TB'];

  marcas: MarcaAparelho[] = [];
  modelos: ModeloAparelho[] = [];
  marcaId = '';
  modelo: AutocompleteItem | null = null;
  modeloKey = 0;
  configuracao = '128 GB';
  saudeTexto: string | number | null = '';
  bateriaOriginal: 'sim' | 'nao' = 'sim';
  marcadas = new Set<string>();
  regras: RegrasPrecificacao = regrasPadrao();
  depreciacoes: DepreciacaoModelo[] = [];
  precos: PrecoModelo[] = [];
  carregando = true;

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

  constructor(
    private aparelhos: AparelhosService,
    private precificacao: PrecificacaoService,
  ) {}

  ngOnInit(): void {
    this.precificacao.obter().subscribe({
      next: doc => this.aplicar(doc),
      error: () => {
        this.carregando = false;
        avisarErroUsuario('Não foi possível carregar os preços.');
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

  get faixasVisiveis() {
    return this.faixas.filter(faixa => this.itensDaFaixa(faixa.id).length > 0);
  }

  get saudeInformada(): number | null {
    if (this.saudeTexto == null || this.saudeTexto === '') return null;
    const texto = String(this.saudeTexto).trim().replace(',', '.');
    if (!texto) return null;
    const n = Number(texto);
    if (!Number.isFinite(n)) return null;
    return Math.min(100, Math.max(0, Math.round(n)));
  }

  get depreciacaoPropria(): DepreciacaoModelo | null {
    return depreciacaoDoModelo(this.depreciacoes, this.modelo?.id);
  }

  get regrasEfetivas(): RegrasPrecificacao {
    return this.depreciacaoPropria ?? this.regras;
  }

  get resultado() {
    const preco = this.precoAtual;
    if (!preco) return null;
    const regras = this.regrasEfetivas;
    return calcularPrecificacao({
      base: preco.valorBom,
      caracteristicas: regras.itens,
      marcadas: this.marcadas,
      saudeBateria: this.saudeInformada,
      bateriaOriginal: this.bateriaOriginal === 'sim',
      percentualPorPonto: regras.percentualPorPonto,
      adicionalNaoOriginal: regras.adicionalNaoOriginal,
    });
  }

  get aparelhoRotulo(): string {
    const marca = this.marcas.find(item => item.id === this.marcaId)?.nome || this.modelo?.marcaNome || '';
    return [marca, this.modelo?.nome, this.configuracao].filter(parte => !!parte?.trim()).join(' ');
  }

  get textoRegraBateria(): string {
    const regras = this.regrasEfetivas;
    return `Cada 1% abaixo de 100 tira ${this.percentual(regras.percentualPorPonto)} do valor de um aparelho bom. Bateria não original tira mais ${this.percentual(regras.adicionalNaoOriginal)}.`;
  }

  get origemDepreciacao(): string {
    return this.depreciacaoPropria
      ? 'Usando a depreciação cadastrada deste modelo.'
      : 'Este modelo ainda usa a depreciação padrão da loja.';
  }

  itensDaFaixa(faixa: FaixaDesvalorizacao): CaracteristicaPreco[] {
    return this.regrasEfetivas.itens
      .filter(item => item.faixa === faixa)
      .sort((a, b) => a.percentual - b.percentual);
  }

  marcada(id: string): boolean {
    return this.marcadas.has(id);
  }

  onMarca(id: string): void {
    this.marcaId = id;
    this.modelo = null;
    this.modelos = [];
    this.modeloKey += 1;
    if (!id) return;
    this.carregarModelos(id);
  }

  onModelo(item: AutocompleteItem | null): void {
    this.modelo = item;
  }

  onConfiguracao(valor: string): void {
    this.configuracao = valor;
  }

  alternar(id: string): void {
    const proximo = new Set(this.marcadas);
    if (proximo.has(id)) proximo.delete(id);
    else proximo.add(id);
    this.marcadas = proximo;
  }

  descontoDe(item: CaracteristicaPreco): number {
    return this.resultado?.linhas.find(linha => linha.id === item.id)?.valor ?? 0;
  }

  dinheiro(valor: number): string {
    return valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  }

  async copiar(): Promise<void> {
    const resultado = this.resultado;
    if (!resultado) {
      avisarErroUsuario(this.modelo ? 'Este modelo ainda não tem preço cadastrado.' : 'Escolha o modelo.');
      return;
    }
    const linhas = [
      this.aparelhoRotulo || 'Aparelho',
      `Valor de um aparelho bom: ${this.dinheiro(resultado.base)}`,
      ...resultado.linhas.map(linha => `${linha.nome}: − ${this.dinheiro(linha.valor)} (${this.percentual(linha.percentual)})`),
      `Venda deste aparelho: ${this.dinheiro(resultado.venda)}`,
      `Máximo para pagar: ${this.dinheiro(resultado.pagar)}`,
    ];
    try {
      await navigator.clipboard.writeText(linhas.join('\n'));
      avisarSucessoUsuario('Resumo copiado.');
    } catch {
      avisarErroUsuario('Não foi possível copiar o resumo.');
    }
  }

  percentual(valor: number): string {
    return `${valor.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%`;
  }

  private aplicar(doc: Parameters<typeof normalizarCadastro>[0]): void {
    const cadastro = normalizarCadastro(doc);
    this.regras = {
      percentualPorPonto: cadastro.percentualPorPonto,
      adicionalNaoOriginal: cadastro.adicionalNaoOriginal,
      itens: cadastro.itens,
    };
    this.precos = cadastro.precos;
    this.depreciacoes = cadastro.depreciacoes;
    this.carregando = false;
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

  private normalizar(valor: string): string {
    return valor.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  }

  private tokens(termo: string): string[] {
    return this.normalizar(termo).split(/\s+/).filter(parte => parte.length > 0);
  }
}
