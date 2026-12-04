import { Component, Input, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Observable, of, Subscription } from 'rxjs';
import { map } from 'rxjs/operators';
import { AparelhosService } from '../../../services/aparelhos';
import { AppAuthService } from '../../../services/app-auth';
import { AparelhoLojaItem, AparelhoLojaService } from '../../../services/aparelho-loja.service';
import { PrecificacaoService } from '../../../services/precificacao.service';
import { MarcaAparelho, ModeloAparelho } from '../../../models/bling.models';
import { MODELO_LIMITE_LISTA } from '../../../config/aparelhos.config';
import { AutocompleteCriavel, AutocompleteItem } from '../../../components/autocomplete-criavel/autocomplete-criavel';
import { MARGEM_LIMITE_PERCENTUAL, precoMargemLimite } from '../../../utils/margem-limite';
import { avisarErroUsuario, avisarSucessoUsuario } from '../../../services/user-feedback.service';
import {
  AVARIAS_PADRAO,
  AvariaPreco,
  CaracteristicaPreco,
  CotacaoDolar,
  FAIXAS_PRECIFICACAO,
  FaixaDesvalorizacao,
  PrecoModelo,
  RegrasPrecificacao,
  DepreciacaoModelo,
  VersaoCatalogo,
  agruparIphones,
  calcularPrecificacao,
  chavePreco,
  competenciaBrasil,
  depreciacaoDoModelo,
  mesclarAvarias,
  nomeDaVersao,
  nomeDoMes,
  normalizarCadastro,
  regrasPadrao,
  valorDeCompra,
} from '../../../config/precificacao.config';

@Component({
  selector: 'app-precificar-aparelho',
  standalone: true,
  imports: [CommonModule, FormsModule, AutocompleteCriavel, RouterLink],
  templateUrl: './precificar.html',
  styleUrl: './precificar.scss',
})
export class PrecificarAparelhoPage implements OnInit, OnDestroy {
  @Input() embutido = false;
  private mudou?: Subscription;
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
  readonly avariasPadrao = AVARIAS_PADRAO;
  readonly mesAtual = competenciaBrasil();
  iphones: VersaoCatalogo[] = [];
  linhaAtual = '';
  versaoId = '';
  cotacao: CotacaoDolar = { valor: 0, competencia: '', fonte: '', consultadoEm: '', dataReferencia: '' };
  avariasMarcadas = new Set<string>();
  estoque: AparelhoLojaItem[] = [];
  buscaDesejado = '';
  desejadoId = '';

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
    private loja: AparelhoLojaService,
    public appAuth: AppAuthService,
  ) {}

  ngOnInit(): void {
    this.mudou = this.precificacao.mudou$.subscribe(doc => this.aplicar(doc));
    this.precificacao.obter().subscribe({
      next: doc => this.aplicar(doc),
      error: () => {
        this.carregando = false;
        avisarErroUsuario('Não foi possível carregar os preços.');
      },
    });
    this.aparelhos.listarMarcas(undefined, 'Celular').subscribe({
      next: lista => {
        this.marcas = lista ?? [];
        const iphone = this.marcas.find(marca => this.normalizar(marca.nome) === 'iphone');
        if (iphone?.id) this.carregarIphones(iphone.id);
      },
      error: () => avisarErroUsuario('Não foi possível carregar as marcas.'),
    });
    this.loja.painel().subscribe({
      next: painel => {
        this.estoque = (painel.estoque ?? []).filter(item => item.status === 'em_estoque');
      },
      error: () => avisarErroUsuario('Não foi possível carregar os aparelhos à venda.'),
    });
  }

  ngOnDestroy(): void {
    this.mudou?.unsubscribe();
  }

  get linhasIphone(): string[] {
    return [...new Set(this.iphones.map(item => item.linha))]
      .sort((a, b) => this.ordemLinha(a) - this.ordemLinha(b));
  }

  get versoesDaLinha(): VersaoCatalogo[] {
    return this.iphones
      .filter(item => item.linha === this.linhaAtual)
      .sort((a, b) => a.versaoOrdem - b.versaoOrdem || a.rotulo.localeCompare(b.rotulo, 'pt-BR'));
  }

  valorAvaria(modeloId: string, avariaId: string): number {
    return this.avariasDo(modeloId).find(item => item.id === avariaId)?.valor ?? 0;
  }

  avisoAvaria(modeloId: string, avariaId: string): string {
    return this.avariasDo(modeloId).find(item => item.id === avariaId)?.aviso?.trim() || '';
  }

  get versaoAtual(): VersaoCatalogo | null {
    return this.iphones.find(item => item.modeloId === this.versaoId) ?? this.versoesDaLinha[0] ?? null;
  }

  get cotacaoVigente(): boolean {
    return this.cotacao.competencia === this.mesAtual && this.cotacao.valor > 0;
  }

  get mesCotacao(): string {
    return nomeDoMes(this.cotacao.competencia || this.mesAtual);
  }

  get baseReais(): number {
    const versao = this.versaoAtual;
    if (!versao) return 0;
    return valorDeCompra(this.valorReais(versao.modeloId), this.valorDolar(versao.modeloId), this.cotacao.valor);
  }

  get explicacaoBase(): string {
    const versao = this.versaoAtual;
    if (!versao || !(this.baseReais > 0)) return '';
    const reais = this.valorReais(versao.modeloId);
    const dolar = this.valorDolar(versao.modeloId);
    const convertido = dolar > 0 && this.cotacao.valor > 0 ? this.arredondar(dolar * this.cotacao.valor) : 0;
    if (reais > 0 && convertido > 0) {
      return `Menor entre ${this.dinheiro(reais)} e US$ ${this.dolar(dolar)} × ${this.textoCotacao()} (${this.dinheiro(convertido)})`;
    }
    if (reais > 0) return this.dinheiro(reais);
    return `US$ ${this.dolar(dolar)} × ${this.textoCotacao()}`;
  }

  get descontoAvarias(): number {
    const versao = this.versaoAtual;
    if (!versao) return 0;
    return this.avariasPadrao
      .filter(item => this.avariasMarcadas.has(item.id))
      .reduce((soma, item) => soma + this.valorAvaria(versao.modeloId, item.id), 0);
  }

  get podePagar(): number {
    return Math.max(0, this.arredondar(this.baseReais - this.descontoAvarias));
  }

  get linhasConferencia(): { rotulo: string; detalhe: string; aviso: string; menos: boolean }[] {
    const versao = this.versaoAtual;
    if (!versao || !(this.valorDolar(versao.modeloId) > 0) || !(this.cotacao.valor > 0)) return [];
    const linhas = [
      { rotulo: 'Custo em dólar', detalhe: `US$ ${this.dolar(this.valorDolar(versao.modeloId))}`, aviso: '', menos: false },
      { rotulo: `Cotação de ${this.mesCotacao}`, detalhe: this.dinheiro(this.cotacao.valor), aviso: '', menos: false },
      { rotulo: 'Em reais', detalhe: this.dinheiro(this.baseReais), aviso: '', menos: false },
    ];
    for (const avaria of this.avariasPadrao) {
      if (!this.avariasMarcadas.has(avaria.id)) continue;
      const valor = this.valorAvaria(versao.modeloId, avaria.id);
      linhas.push({
        rotulo: avaria.nome,
        detalhe: valor > 0 ? `− ${this.dinheiro(valor)}` : 'Sem valor',
        aviso: avaria.id === 'camera' ? (this.avisoAvaria(versao.modeloId, avaria.id) || avaria.aviso) : '',
        menos: true,
      });
    }
    return linhas;
  }

  get cameraMarcada(): boolean {
    return this.avariasMarcadas.has('camera');
  }

  get aparelhosFiltrados(): AparelhoLojaItem[] {
    const termo = this.normalizar(this.buscaDesejado);
    const lista = this.estoque.filter(item => Number(item.valorVenda) > 0);
    const achados = !termo
      ? lista
      : lista.filter(item => this.normalizar(`${item.marca} ${item.modelo} ${item.configuracao} ${item.cor} ${item.codigo}`).includes(termo));
    return achados.slice(0, 8);
  }

  get desejado(): AparelhoLojaItem | null {
    return this.estoque.find(item => item.id === this.desejadoId) ?? null;
  }

  get pagoDesejado(): number {
    const item = this.desejado;
    if (!item) return 0;
    return Number(item.valorPago) > 0 ? Number(item.valorPago) : Number(item.custo) || 0;
  }

  get pisoDesejado(): number | null {
    return precoMargemLimite(this.pagoDesejado);
  }

  get margemDesejado(): number | null {
    const venda = Number(this.desejado?.valorVenda);
    if (!(venda > 0) || !(this.pagoDesejado > 0)) return null;
    return this.arredondar(venda - this.pagoDesejado);
  }

  get folgaDesejado(): number | null {
    const venda = Number(this.desejado?.valorVenda);
    const piso = this.pisoDesejado;
    if (!(venda > 0) || piso == null) return null;
    return Math.max(0, this.arredondar(venda - piso));
  }

  get podePagarComMargem(): number {
    return this.arredondar(this.podePagar + (this.folgaDesejado ?? 0));
  }

  get clientePagaTabela(): number | null {
    const venda = Number(this.desejado?.valorVenda);
    if (!(venda > 0)) return null;
    return this.arredondar(venda - this.podePagar);
  }

  get clientePagaComMargem(): number | null {
    const venda = Number(this.desejado?.valorVenda);
    if (!(venda > 0)) return null;
    return this.arredondar(venda - this.podePagarComMargem);
  }

  escolherLinha(linha: string): void {
    this.linhaAtual = linha;
    const primeira = this.versoesDaLinha[0];
    this.versaoId = primeira?.modeloId ?? '';
    this.avariasMarcadas = new Set();
  }

  escolherVersao(modeloId: string): void {
    this.versaoId = modeloId;
    this.avariasMarcadas = new Set();
  }

  alternarAvaria(id: string): void {
    const proximo = new Set(this.avariasMarcadas);
    if (proximo.has(id)) proximo.delete(id);
    else proximo.add(id);
    this.avariasMarcadas = proximo;
  }

  escolherDesejado(item: AparelhoLojaItem): void {
    this.desejadoId = item.id || '';
    this.buscaDesejado = '';
  }

  nomeVersao(versao: VersaoCatalogo): string {
    return nomeDaVersao(versao);
  }

  valorDolar(modeloId: string): number {
    return depreciacaoDoModelo(this.depreciacoes, modeloId)?.valorDolar ?? 0;
  }

  valorReais(modeloId: string): number {
    return depreciacaoDoModelo(this.depreciacoes, modeloId)?.valorReais ?? 0;
  }

  paramsCompra(usarMargem: boolean): Record<string, string> {
    const pagar = usarMargem ? this.podePagarComMargem : this.podePagar;
    const params: Record<string, string> = {};
    if (pagar > 0) params['pagar'] = String(pagar);
    const versao = this.versaoAtual;
    if (versao) params['modelo'] = nomeDaVersao(versao);
    if (this.cameraMarcada) params['assistencia'] = '1';
    return params;
  }

  paramsTroca(usarMargem: boolean): Record<string, string> {
    return {
      ...this.paramsCompra(usarMargem),
      codigo: this.desejado?.codigo || '',
    };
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

  dolar(valor: number): string {
    return valor.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 4 });
  }

  dinheiro(valor: number): string {
    return valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  }

  textoCotacao(): string {
    return this.cotacao.valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 4, maximumFractionDigits: 4 });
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
    this.cotacao = cadastro.cotacao;
    this.carregando = false;
  }

  private avariasDo(modeloId: string): AvariaPreco[] {
    return mesclarAvarias(depreciacaoDoModelo(this.depreciacoes, modeloId)?.avarias);
  }

  private ordemLinha(linha: string): number {
    return this.iphones.find(item => item.linha === linha)?.linhaOrdem ?? 9999;
  }

  private carregarIphones(marcaId: string): void {
    this.aparelhos.listarModelos({
      marcaId,
      tipoDispositivo: 'Celular',
      limite: MODELO_LIMITE_LISTA,
    }).subscribe({
      next: lista => {
        this.iphones = agruparIphones(lista ?? [], marcaId);
        if (!this.linhasIphone.includes(this.linhaAtual)) this.linhaAtual = this.linhasIphone[0] || '';
        if (!this.versoesDaLinha.some(item => item.modeloId === this.versaoId)) {
          this.versaoId = this.versoesDaLinha[0]?.modeloId ?? '';
        }
      },
    });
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

  private arredondar(valor: number): number {
    return Math.round(valor * 100) / 100;
  }

  private normalizar(valor: string): string {
    return valor.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  }

  private tokens(termo: string): string[] {
    return this.normalizar(termo).split(/\s+/).filter(parte => parte.length > 0);
  }
}
