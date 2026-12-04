import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AparelhosService } from '../../../services/aparelhos';
import { PrecificacaoService } from '../../../services/precificacao.service';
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
  competenciaBrasil,
  depreciacaoDoModelo,
  mesclarAvarias,
  nomeDaVersao,
  nomeDoMes,
  normalizarCadastro,
  numeroDe,
  regrasPadrao,
} from '../../../config/precificacao.config';

@Component({
  selector: 'app-custos-compra',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './custos.html',
  styleUrl: './custos.scss',
})
export class CustosCompraPage implements OnInit {
  readonly avariasPadrao = AVARIAS_PADRAO;
  readonly mesAtual = competenciaBrasil();

  cotacao: CotacaoDolar = { valor: 0, competencia: '' };
  cotacaoTexto = '';
  regras: RegrasPrecificacao = regrasPadrao();
  depreciacoes: DepreciacaoModelo[] = [];
  iphones: VersaoCatalogo[] = [];
  linhaAtual = '';
  carregando = true;
  salvandoCotacao = false;

  constructor(
    private aparelhos: AparelhosService,
    private precificacao: PrecificacaoService,
  ) {}

  ngOnInit(): void {
    this.precificacao.obter().subscribe({
      next: doc => this.aplicar(doc),
      error: () => {
        this.carregando = false;
        avisarErroUsuario('Não foi possível carregar os custos.');
      },
    });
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

  get cotacaoDesteMes(): boolean {
    return this.cotacao.competencia === this.mesAtual && this.cotacao.valor > 0;
  }

  get mesExibido(): string {
    return nomeDoMes(this.cotacao.competencia || this.mesAtual);
  }

  reaisDaVersao(modeloId: string): number {
    const dolar = this.valorDolar(modeloId);
    if (!(dolar > 0) || !(this.cotacao.valor > 0)) return 0;
    return this.arredondar(dolar * this.cotacao.valor);
  }

  valorDolar(modeloId: string): number {
    return depreciacaoDoModelo(this.depreciacoes, modeloId)?.valorDolar ?? 0;
  }

  valorAvaria(modeloId: string, avariaId: string): number {
    return this.avariasDe(modeloId).find(item => item.id === avariaId)?.valor ?? 0;
  }

  nomeVersao(versao: VersaoCatalogo): string {
    return nomeDaVersao(versao);
  }

  salvarCotacao(): void {
    const valor = numeroDe(this.cotacaoTexto);
    if (!(valor > 0)) {
      avisarErroUsuario('Informe quantos reais vale um dólar.');
      return;
    }
    if (valor > 100) {
      avisarErroUsuario('A cotação informada é alta demais.');
      return;
    }
    this.salvandoCotacao = true;
    this.precificacao.salvarCotacao(valor).subscribe({
      next: doc => {
        this.aplicar(doc);
        this.salvandoCotacao = false;
        avisarSucessoUsuario(`Dólar de ${nomeDoMes(this.mesAtual)} salvo.`);
      },
      error: () => {
        this.salvandoCotacao = false;
        avisarErroUsuario('Não foi possível salvar a cotação.');
      },
    });
  }

  definirDolar(versao: VersaoCatalogo, texto: string): void {
    const valor = this.arredondar(numeroDe(String(texto)));
    if (valor === this.valorDolar(versao.modeloId)) return;
    this.salvarVersao(versao, valor, this.avariasDe(versao.modeloId));
  }

  definirAvaria(versao: VersaoCatalogo, avariaId: string, texto: string): void {
    const valor = this.arredondar(numeroDe(String(texto)));
    if (valor === this.valorAvaria(versao.modeloId, avariaId)) return;
    const avarias = this.avariasDe(versao.modeloId).map(item => item.id === avariaId ? { ...item, valor } : item);
    this.salvarVersao(versao, this.valorDolar(versao.modeloId), avarias);
  }

  dinheiro(valor: number): string {
    return valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  }

  private salvarVersao(versao: VersaoCatalogo, valorDolar: number, avarias: AvariaPreco[]): void {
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
      avarias,
    }).subscribe({
      next: doc => {
        this.aplicar(doc);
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
    this.cotacaoTexto = cadastro.cotacao.valor > 0 ? String(cadastro.cotacao.valor).replace('.', ',') : '';
    this.carregando = false;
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
