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
  AjusteCor,
  ChecklistGrupo,
  ChecklistValor,
  CotacaoDolar,
  DepreciacaoModelo,
  RegrasPrecificacao,
  VersaoCatalogo,
  agruparIphones,
  depreciacaoDoModelo,
  mesclarChecklist,
  mesclarCores,
  iphoneDoExemplo,
  nomeDaLinha,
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
  private readonly atualizacaoMs = 30 * 60 * 1000;
  private relogio?: ReturnType<typeof setInterval>;

  cotacao: CotacaoDolar = { valor: 0, competencia: '', fonte: '', consultadoEm: '', dataReferencia: '' };
  regras: RegrasPrecificacao = regrasPadrao();
  depreciacoes: DepreciacaoModelo[] = [];
  grupos: ChecklistGrupo[] = [];
  iphones: VersaoCatalogo[] = [];
  linhaAtual = '';
  versaoId = '';
  corNova = '';
  valorCorNova = '';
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

  nomeLinha(linha: string): string {
    return nomeDaLinha(linha, this.iphones);
  }

  get versoesDaLinha(): VersaoCatalogo[] {
    return this.iphones
      .filter(item => item.linha === this.linhaAtual)
      .sort((a, b) => a.versaoOrdem - b.versaoOrdem || a.rotulo.localeCompare(b.rotulo, 'pt-BR'));
  }

  get versaoSelecionada(): VersaoCatalogo | null {
    return this.versoesDaLinha.find(item => item.modeloId === this.versaoId) ?? this.versoesDaLinha[0] ?? null;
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

  checklistDe(modeloId: string): ChecklistValor[] {
    const atual = depreciacaoDoModelo(this.depreciacoes, modeloId);
    return mesclarChecklist(atual?.checklist, atual?.avarias, this.grupos);
  }

  valorOpcao(modeloId: string, grupoId: string, opcaoId: string): number {
    return this.checklistDe(modeloId).find(item => item.grupoId === grupoId && item.opcaoId === opcaoId)?.valor ?? 0;
  }

  avisoOpcao(modeloId: string, grupoId: string, opcaoId: string): string {
    return this.checklistDe(modeloId).find(item => item.grupoId === grupoId && item.opcaoId === opcaoId)?.aviso?.trim() || '';
  }

  coresDe(modeloId: string): AjusteCor[] {
    return mesclarCores(depreciacaoDoModelo(this.depreciacoes, modeloId)?.cores);
  }

  nomeVersao(versao: VersaoCatalogo): string {
    return nomeDaVersao(versao);
  }

  escolherLinha(linha: string): void {
    this.linhaAtual = linha;
    this.versaoId = this.versoesDaLinha[0]?.modeloId ?? '';
    this.corNova = '';
    this.valorCorNova = '';
  }

  escolherVersao(modeloId: string): void {
    this.versaoId = modeloId;
    this.corNova = '';
    this.valorCorNova = '';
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
    this.salvarVersao(versao, dolar, reais);
  }

  definirOpcao(versao: VersaoCatalogo, grupoId: string, opcaoId: string, texto: string, aviso?: string): void {
    const valor = this.arredondar(numeroDe(String(texto)));
    const checklist = this.checklistDe(versao.modeloId).map(item => {
      if (item.grupoId !== grupoId || item.opcaoId !== opcaoId) return item;
      return { ...item, valor, aviso: aviso == null ? item.aviso : aviso.trim().slice(0, 160) };
    });
    const atual = this.checklistDe(versao.modeloId).find(item => item.grupoId === grupoId && item.opcaoId === opcaoId);
    const avisoFinal = aviso == null ? atual?.aviso ?? '' : aviso.trim().slice(0, 160);
    if (atual && atual.valor === valor && atual.aviso === avisoFinal) return;
    this.salvarVersao(versao, this.valorDolar(versao.modeloId), this.valorReais(versao.modeloId), checklist);
  }

  dinheiro(valor: number): string {
    return valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  }

  textoCotacao(): string {
    return this.cotacao.valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 4, maximumFractionDigits: 4 });
  }

  definirAviso(versao: VersaoCatalogo, grupoId: string, opcaoId: string, aviso: string): void {
    const valor = this.valorOpcao(versao.modeloId, grupoId, opcaoId);
    this.definirOpcao(versao, grupoId, opcaoId, valor ? String(valor) : '', aviso);
  }

  definirCor(versao: VersaoCatalogo, indice: number, nome: string, valorTexto: string | number): void {
    const cores = this.coresDe(versao.modeloId).map(item => ({ ...item }));
    const atual = cores[indice];
    if (!atual) return;
    const cor = nome.trim().slice(0, 40);
    const valor = this.arredondarAssinado(numeroDe(String(valorTexto)));
    if (!cor) {
      cores.splice(indice, 1);
    } else if (cor === atual.cor && valor === atual.valor) {
      return;
    } else {
      cores[indice] = { cor, valor };
    }
    this.salvarVersao(versao, this.valorDolar(versao.modeloId), this.valorReais(versao.modeloId), undefined, cores);
  }

  incluirCor(versao: VersaoCatalogo): void {
    const cor = this.corNova.trim().slice(0, 40);
    if (!cor) return;
    const valor = this.arredondarAssinado(numeroDe(this.valorCorNova));
    const cores = [...this.coresDe(versao.modeloId).filter(item => item.cor.toLowerCase() !== cor.toLowerCase()), { cor, valor }];
    this.corNova = '';
    this.valorCorNova = '';
    this.salvarVersao(versao, this.valorDolar(versao.modeloId), this.valorReais(versao.modeloId), undefined, cores);
  }

  removerCor(versao: VersaoCatalogo, indice: number): void {
    const cores = this.coresDe(versao.modeloId).filter((_, i) => i !== indice);
    this.salvarVersao(versao, this.valorDolar(versao.modeloId), this.valorReais(versao.modeloId), undefined, cores);
  }

  private salvarVersao(
    versao: VersaoCatalogo,
    valorDolar: number,
    valorReais: number,
    checklist?: ChecklistValor[],
    cores?: AjusteCor[],
  ): void {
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
      avarias: atual?.avarias ?? [],
      checklist: checklist ?? this.checklistDe(versao.modeloId),
      cores: cores ?? this.coresDe(versao.modeloId),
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
    this.grupos = cadastro.grupos;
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

  private carregarIphones(marcaId: string): void {
    this.aparelhos.listarModelos({
      marcaId,
      tipoDispositivo: 'Celular',
      limite: MODELO_LIMITE_LISTA,
    }).subscribe({
      next: lista => {
        this.iphones = agruparIphones(lista ?? [], marcaId).filter(iphoneDoExemplo);
        if (!this.linhasIphone.includes(this.linhaAtual)) this.linhaAtual = this.linhasIphone[0] || '';
        if (!this.versoesDaLinha.some(item => item.modeloId === this.versaoId)) {
          this.versaoId = this.versoesDaLinha[0]?.modeloId ?? '';
        }
      },
    });
  }

  private ordemLinha(linha: string): number {
    return this.iphones.find(item => item.linha === linha)?.linhaOrdem ?? 9999;
  }

  private arredondar(valor: number): number {
    return Math.max(0, Math.round(valor * 100) / 100);
  }

  private arredondarAssinado(valor: number): number {
    const limitado = Math.min(100_000, Math.max(-100_000, valor));
    return Math.round(limitado * 100) / 100;
  }

  private normalizar(valor: string): string {
    return valor.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  }
}
