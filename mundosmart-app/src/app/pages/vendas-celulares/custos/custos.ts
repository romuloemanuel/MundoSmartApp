import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AparelhosService } from '../../../services/aparelhos';
import { AppAuthService } from '../../../services/app-auth';
import { PrecificacaoService } from '../../../services/precificacao.service';
import { PrecificarAparelhoPage } from '../precificar/precificar';
import { MODELO_LIMITE_LISTA } from '../../../config/aparelhos.config';
import { avisarErroUsuario, avisarSucessoUsuario } from '../../../services/user-feedback.service';
import {
  AVARIAS_PADRAO,
  AvariaPreco,
  CotacaoDolar,
  DepreciacaoModelo,
  RegrasPrecificacao,
  VersaoCatalogo,
  agruparIphones,
  depreciacaoDoModelo,
  mesclarAvarias,
  nomeDaVersao,
  normalizarCadastro,
  numeroDe,
  regrasPadrao,
  dolarDoFornecedor,
  valorDeCompra,
} from '../../../config/precificacao.config';

@Component({
  selector: 'app-custos-compra',
  standalone: true,
  imports: [CommonModule, FormsModule, PrecificarAparelhoPage],
  templateUrl: './custos.html',
  styleUrl: './custos.scss',
})
export class CustosCompraPage implements OnInit, OnDestroy {
  readonly avariasPadrao = AVARIAS_PADRAO;
  private readonly atualizacaoMs = 30 * 60 * 1000;
  private relogio?: ReturnType<typeof setInterval>;

  cotacao: CotacaoDolar = { valor: 0, competencia: '', fonte: '', consultadoEm: '', dataReferencia: '' };
  regras: RegrasPrecificacao = regrasPadrao();
  depreciacoes: DepreciacaoModelo[] = [];
  iphones: VersaoCatalogo[] = [];
  linhaAtual = '';
  carregando = true;
  atualizandoCotacao = false;

  constructor(
    private aparelhos: AparelhosService,
    private precificacao: PrecificacaoService,
    public appAuth: AppAuthService,
  ) {}

  ngOnInit(): void {
    this.carregar();
    this.relogio = setInterval(() => this.carregar(), this.atualizacaoMs);
    this.aparelhos.listarMarcas(undefined, 'Celular').subscribe({
      next: lista => {
        const iphone = (lista ?? []).find(marca => this.normalizar(marca.nome) === 'iphone');
        if (iphone?.id) this.carregarIphones(iphone.id);
      },
      error: () => avisarErroUsuario('Não foi possível carregar as linhas do iPhone.'),
    });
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

  reaisDaVersao(modeloId: string): number {
    return valorDeCompra(this.valorReais(modeloId), this.valorDolar(modeloId), this.cotacao.valor);
  }

  valorDolar(modeloId: string): number {
    return depreciacaoDoModelo(this.depreciacoes, modeloId)?.valorDolar ?? 0;
  }

  valorReais(modeloId: string): number {
    return depreciacaoDoModelo(this.depreciacoes, modeloId)?.valorReais ?? 0;
  }

  valorAvaria(modeloId: string, avariaId: string): number {
    return this.avariasDe(modeloId).find(item => item.id === avariaId)?.valor ?? 0;
  }

  nomeVersao(versao: VersaoCatalogo): string {
    return nomeDaVersao(versao);
  }

  avisoAvaria(modeloId: string): string {
    return this.avariasDe(modeloId).find(item => item.id === 'camera')?.aviso?.trim() || '';
  }

  dolar(valor: number): string {
    return valor.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 4 });
  }

  ngOnDestroy(): void {
    clearInterval(this.relogio);
  }

  atualizarCotacao(): void {
    this.atualizandoCotacao = true;
    this.precificacao.atualizarCotacao().subscribe({
      next: doc => {
        this.aplicar(doc);
        this.precificacao.avisar(doc);
        this.atualizandoCotacao = false;
        avisarSucessoUsuario('Cotação do Banco Central atualizada.');
      },
      error: () => {
        this.atualizandoCotacao = false;
        avisarErroUsuario('O Banco Central não devolveu a cotação agora.');
      },
    });
  }

  definirFornecedor(versao: VersaoCatalogo, texto: string): void {
    const reais = this.arredondar(numeroDe(String(texto)));
    if (reais === this.valorReais(versao.modeloId)) return;
    if (reais > 0 && !(this.cotacao.valor > 0)) {
      avisarErroUsuario('A cotação do Banco Central ainda não chegou. Sem ela o preço não vira dólar.');
      return;
    }
    const dolar = dolarDoFornecedor(reais, this.cotacao.valor);
    this.salvarVersao(versao, dolar, reais, this.avariasDe(versao.modeloId));
  }

  definirAvaria(versao: VersaoCatalogo, avariaId: string, texto: string): void {
    const valor = this.arredondar(numeroDe(String(texto)));
    if (valor === this.valorAvaria(versao.modeloId, avariaId)) return;
    const avarias = this.avariasDe(versao.modeloId).map(item => item.id === avariaId ? { ...item, valor } : item);
    this.salvarVersao(versao, this.valorDolar(versao.modeloId), this.valorReais(versao.modeloId), avarias);
  }

  dinheiro(valor: number): string {
    return valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  }

  textoCotacao(): string {
    return this.cotacao.valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 4, maximumFractionDigits: 4 });
  }

  private salvarVersao(versao: VersaoCatalogo, valorDolar: number, valorReais: number, avarias: AvariaPreco[]): void {
    const atual = depreciacaoDoModelo(this.depreciacoes, versao.modeloId);
    const regras = atual ?? this.regras;
    this.precificacao.salvarDepreciacao({
      marcaId: versao.marcaId,
      marca: versao.marca || 'iPhone',
      modeloId: versao.modeloId,
      modelo: versao.nome,
      percentualPorPonto: regras.percentualPorPonto,
      adicionalNaoOriginal: regras.adicionalNaoOriginal,
      itens: regras.itens,
      valorDolar,
      valorReais,
      avarias,
    }).subscribe({
      next: doc => {
        this.aplicar(doc);
        this.precificacao.avisar(doc);
        avisarSucessoUsuario(`Custo salvo para ${nomeDaVersao(versao)}.`);
      },
      error: () => avisarErroUsuario('Não foi possível salvar o custo desta versão.'),
    });
  }

  private aplicar(doc: Parameters<typeof normalizarCadastro>[0]): void {
    const cadastro = normalizarCadastro(doc);
    this.regras = {
      percentualPorPonto: cadastro.percentualPorPonto,
      adicionalNaoOriginal: cadastro.adicionalNaoOriginal,
      itens: cadastro.itens,
    };
    this.depreciacoes = cadastro.depreciacoes;
    this.cotacao = cadastro.cotacao;
    this.carregando = false;
  }

  private carregar(): void {
    this.precificacao.obter().subscribe({
      next: doc => {
        this.aplicar(doc);
        this.precificacao.avisar(doc);
      },
      error: () => {
        if (this.carregando) avisarErroUsuario('Não foi possível carregar os custos.');
        this.carregando = false;
      },
    });
  }

  private avariasDe(modeloId: string): AvariaPreco[] {
    return mesclarAvarias(depreciacaoDoModelo(this.depreciacoes, modeloId)?.avarias);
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
      },
    });
  }

  private ordemLinha(linha: string): number {
    return this.iphones.find(item => item.linha === linha)?.linhaOrdem ?? 9999;
  }

  private arredondar(valor: number): number {
    return Math.max(0, Math.round(valor * 100) / 100);
  }

  private normalizar(valor: string): string {
    return valor.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  }
}
