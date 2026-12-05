import { Component, HostListener, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { EMPTY, forkJoin } from 'rxjs';
import { expand, map, reduce } from 'rxjs/operators';
import { AppAuthService } from '../../services/app-auth';
import { PrioridadeTarefa, Tarefa, TarefaSalvar, TarefasService } from '../../services/tarefas';
import { OsQuadroPosicao, QuadroColuna, QuadroService, QuadroTipo } from '../../services/quadro';
import { Tecnico, TecnicosService } from '../../services/tecnicos';
import { OrdensServicoService } from '../../services/ordens-servico';
import { BlingOrdemServico } from '../../models/bling.models';
import { equipamentoGridLabel } from '../../utils/os-grid-display.util';
import { resumirProblemaOs } from '../../utils/os-painel-tv.util';
import { agoraDataBrasil, formatarDatetimeLocalBrasil } from '../../utils/horario-brasil.util';
import { siglaLojaOs } from '../../config/os-loja.config';
import {
  formatarDuracaoOs,
  normalizarSituacaoOs,
  SITUACAO_OS_AGUARDANDO_APROVACAO,
  SITUACAO_OS_AGUARDANDO_PECA,
  SITUACAO_OS_CONCLUIDO,
  SITUACAO_OS_FILTRO_EXCETO_CONCLUIDO,
  SITUACAO_OS_NA_ASSISTENCIA,
  SITUACAO_OS_NAO_ARRUMAR_AGORA,
  SITUACAO_OS_NA_BANCADA,
  SITUACAO_OS_REPARO_AVANCADO_PLACA,
  osEhLojaMundoSmart,
  osSituacaoForaFiltroSemRetirada,
} from '../../config/os-situacao.config';
import { OsSituacaoDialogService } from '../../services/os-situacao-dialog';
import { osSituacaoCancelada, osSituacaoConcluida } from '../ordens-servico/os-situacao.util';

interface CartaoQuadro {
  chave: string;
  tipo: 'tarefa' | 'os';
  colunaId: string;
  ordem: number;
  tarefa?: Tarefa;
  os?: BlingOrdemServico;
}

interface RascunhoTarefa {
  id?: string;
  titulo: string;
  descricao: string;
  donoId: string;
  coluna: string;
  prioridade: PrioridadeTarefa;
  prazo: string;
  sobreOs: boolean;
}

const CORES_ETAPA = ['#64748b', '#2563eb', '#d97706', '#15803d', '#7c3aed', '#be123c', '#0f766e', '#0369a1'];

@Component({
  selector: 'app-tarefas',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './tarefas.html',
  styleUrl: './tarefas.scss',
})
export class TarefasPage implements OnInit {
  quadro: QuadroTipo = 'tarefas';
  private colunasTarefas: QuadroColuna[] = [];
  private colunasOs: QuadroColuna[] = [];
  tarefas: Tarefa[] = [];
  ordens: BlingOrdemServico[] = [];
  tecnicos: Tecnico[] = [];
  posicoes = new Map<number, { colunaId: string; ordem: number; puxada: boolean }>();

  carregando = false;
  tecnicosProntos = false;
  salvando = false;
  salvandoDono = false;
  salvandoEtapa = false;
  erro = '';
  erroForm = '';

  busca = '';
  pessoaId = '';
  mostrarAparelhosLoja = false;
  pausandoOsId: number | null = null;
  tituloRapido = '';

  modalAberto = false;
  donosAberto = false;
  etapasAberto = false;
  rascunho: RascunhoTarefa = this.rascunhoVazio();

  novoDono = '';
  editDonoId = '';
  editDonoNome = '';
  novaEtapaNome = '';
  novaEtapaCor = CORES_ETAPA[1];
  editEtapaId = '';
  editEtapaNome = '';
  editEtapaCor = CORES_ETAPA[0];

  colunaSobre = '';
  private readonly colunasOcultasKey = 'ms_tarefas_colunas_ocultas';
  colunasOcultasIds = new Set<string>(this.lerColunasOcultas());
  arraste: CartaoQuadro | null = null;
  private suprimirClique = false;
  private ordemTicket = 0;
  private osPedido = false;

  get colunas(): QuadroColuna[] {
    return this.quadro === 'os' ? this.colunasOs : this.colunasTarefas;
  }

  get colunasVisiveis(): QuadroColuna[] {
    return this.colunas.filter(c => !c.id || !this.colunasOcultasIds.has(c.id));
  }

  get colunasEscondidas(): QuadroColuna[] {
    return this.colunas.filter(c => !!c.id && this.colunasOcultasIds.has(c.id));
  }

  set colunas(valor: QuadroColuna[]) {
    if (this.quadro === 'os') this.colunasOs = valor;
    else this.colunasTarefas = valor;
  }

  get podeVerQuadroOs(): boolean {
    return this.appAuth.isAdmin() || (!!this.meuTecnico && !this.meuTecnico.apenasTarefas);
  }

  get pessoasDoQuadro(): Tecnico[] {
    return this.quadro === 'os' ? this.tecnicosDaOs : this.tecnicosAtivos;
  }

  readonly osConcluida = osSituacaoConcluida;
  readonly cores = CORES_ETAPA;
  readonly hoje = agoraDataBrasil();
  diaPronto = this.hoje;

  constructor(
    private tarefasService: TarefasService,
    private quadroService: QuadroService,
    private tecnicosService: TecnicosService,
    private osService: OrdensServicoService,
    private situacaoDialog: OsSituacaoDialogService,
    public appAuth: AppAuthService,
  ) {}

  ngOnInit(): void {
    this.carregarTecnicos();
    this.carregarQuadro();
  }

  @HostListener('document:keydown.escape')
  fecharPorEsc(): void {
    if (this.salvando || this.salvandoDono || this.salvandoEtapa) return;
    if (this.modalAberto) this.fecharModal();
    else if (this.donosAberto) this.donosAberto = false;
    else if (this.etapasAberto) this.etapasAberto = false;
  }

  get tecnicosAtivos(): Tecnico[] {
    return this.tecnicos.filter(t => t.ativo);
  }

  get tecnicosDaOs(): Tecnico[] {
    return this.tecnicosAtivos.filter(t => !t.apenasTarefas);
  }

  donosPara(sobreOs: boolean): Tecnico[] {
    return sobreOs ? this.tecnicosDaOs : this.tecnicosAtivos;
  }

  aoTrocarDono(id: string): void {
    this.rascunho.donoId = id;
    if (this.tecnicos.find(t => t.id === id)?.apenasTarefas) this.rascunho.sobreOs = false;
  }

  estadoDono(tecnico: Tecnico): string {
    if (!tecnico.ativo) return 'Inativo';
    return tecnico.apenasTarefas ? 'Só tarefa comum' : 'Técnico';
  }

  donoSoDeTarefaComum(): boolean {
    const id = this.appAuth.isAdmin() ? this.rascunho.donoId : this.meuTecnico?.id;
    return !!this.tecnicos.find(t => t.id === id)?.apenasTarefas;
  }

  get meuTecnico(): Tecnico | undefined {
    const ativos = this.tecnicos.filter(t => t.ativo);
    const id = this.appAuth.usuario()?.tecnicoId?.trim();
    const porId = id ? ativos.find(t => t.id === id) : undefined;
    if (porId) return porId;
    const nome = this.semAcento(this.appAuth.usuario()?.nome);
    if (!nome) return undefined;
    const exato = ativos.find(t => this.semAcento(t.nome) === nome);
    if (exato) return exato;
    const primeiro = nome.split(/\s+/)[0];
    const porPrimeiro = ativos.filter(t => this.semAcento(t.nome) === primeiro);
    return porPrimeiro.length === 1 ? porPrimeiro[0] : undefined;
  }

  get podeCriarTarefa(): boolean {
    return this.colunas.length > 0 && (this.appAuth.isAdmin() || !!this.meuTecnico);
  }

  get pessoaAtualNome(): string {
    if (!this.appAuth.isAdmin()) return this.meuTecnico?.nome || this.appAuth.usuario()?.nome || 'você';
    if (!this.pessoaId) return 'toda a equipe';
    return this.tecnicos.find(t => t.id === this.pessoaId)?.nome || 'pessoa';
  }

  verPessoa(id: string): void {
    this.pessoaId = id;
    this.carregarTarefas();
  }

  verQuadro(quadro: QuadroTipo): void {
    if (quadro === 'os' && !this.podeVerQuadroOs) return;
    if (quadro === 'os' && this.tecnicos.find(t => t.id === this.pessoaId)?.apenasTarefas) {
      this.pessoaId = '';
    }
    this.quadro = quadro;
    this.colunaSobre = '';
    if (quadro === 'os' && !this.osPedido) this.carregarQuadroOs();
  }

  alternarColunaOculta(coluna: QuadroColuna): void {
    if (!coluna.id) return;
    const proximo = new Set(this.colunasOcultasIds);
    if (proximo.has(coluna.id)) proximo.delete(coluna.id);
    else if (this.colunasVisiveis.length > 1) proximo.add(coluna.id);
    else return;
    this.colunasOcultasIds = proximo;
    localStorage.setItem(this.colunasOcultasKey, JSON.stringify([...proximo]));
  }

  private lerColunasOcultas(): string[] {
    try {
      const salvo = JSON.parse(localStorage.getItem(this.colunasOcultasKey) || '[]');
      return Array.isArray(salvo) ? salvo.filter((id): id is string => typeof id === 'string') : [];
    } catch {
      return [];
    }
  }

  cartoesDaColuna(colunaId: string): CartaoQuadro[] {
    const cartoes = this.cartoesColuna(colunaId, true);
    if (!this.colunaEhBacklogId(colunaId) || this.aparelhosLojaVisiveis()) return cartoes;
    return cartoes.filter(c => !this.osDaLoja(c.os));
  }

  aparelhosLojaNoBacklog(): number {
    const id = this.colunaBacklog()?.id;
    if (!id) return 0;
    return this.cartoesColuna(id, true).filter(c => this.osDaLoja(c.os)).length;
  }

  aparelhosLojaVisiveis(): boolean {
    return this.appAuth.isAdmin() && this.mostrarAparelhosLoja;
  }

  alternarAparelhosLoja(): void {
    this.mostrarAparelhosLoja = !this.mostrarAparelhosLoja;
  }

  abrirNova(colunaId?: string): void {
    this.erroForm = '';
    this.rascunho = {
      ...this.rascunhoVazio(),
      coluna: colunaId || this.colunas[0]?.id || '',
      donoId: this.donoPadrao(),
    };
    this.modalAberto = true;
  }

  abrirEdicao(tarefa: Tarefa): void {
    if (this.suprimirClique) {
      this.suprimirClique = false;
      return;
    }
    this.erroForm = '';
    this.rascunho = {
      id: tarefa.id,
      titulo: tarefa.titulo,
      descricao: tarefa.descricao || '',
      donoId: tarefa.donoId || '',
      coluna: this.colunaIdDaTarefa(tarefa),
      prioridade: this.normalizarPrioridade(tarefa.prioridade),
      prazo: tarefa.prazo?.slice(0, 10) || '',
      sobreOs: !!tarefa.sobreOs,
    };
    this.modalAberto = true;
  }

  fecharModal(): void {
    if (this.salvando) return;
    this.modalAberto = false;
  }

  criarRapida(): void {
    const titulo = this.tituloRapido.trim();
    if (!titulo || this.salvando || !this.podeCriarTarefa) return;
    const dono = this.tecnicos.find(t => t.id === this.donoPadrao());
    this.salvando = true;
    this.tarefasService.criar({
      titulo,
      coluna: this.colunas[0].id || '',
      prioridade: 'normal',
      donoId: dono?.id ?? null,
      donoNome: dono?.nome ?? null,
      sobreOs: false,
      ordem: this.proximaOrdem(this.colunas[0].id || ''),
    }).subscribe({
      next: salva => {
        this.salvando = false;
        this.tituloRapido = '';
        this.aplicarSalva(salva);
      },
      error: () => { this.salvando = false; },
    });
  }

  salvarModal(): void {
    const titulo = this.rascunho.titulo.trim();
    if (!titulo) {
      this.erroForm = 'Informe o título da tarefa.';
      return;
    }
    const dono = this.tecnicos.find(t => t.id === (this.appAuth.isAdmin() ? this.rascunho.donoId : this.donoPadrao()));
    if (this.rascunho.sobreOs && dono?.apenasTarefas) {
      this.erroForm = 'Essa pessoa só executa tarefa comum, no quadro de tarefas.';
      return;
    }
    const atual = this.rascunho.id ? this.tarefas.find(t => t.id === this.rascunho.id) : undefined;
    const coluna = this.rascunho.coluna || this.colunas[0]?.id || '';
    const body: TarefaSalvar = {
      titulo,
      descricao: this.rascunho.descricao.trim(),
      donoId: dono?.id ?? null,
      donoNome: dono?.nome ?? null,
      sobreOs: !!this.meuTecnico || this.appAuth.isAdmin() ? this.rascunho.sobreOs : false,
      coluna,
      prioridade: this.rascunho.prioridade,
      prazo: this.rascunho.prazo || null,
      ordem: atual && this.colunaIdDaTarefa(atual) === coluna ? atual.ordem : this.proximaOrdem(coluna),
    };
    this.salvando = true;
    const req = this.rascunho.id
      ? this.tarefasService.atualizar(this.rascunho.id, body)
      : this.tarefasService.criar(body);
    req.subscribe({
      next: salva => {
        this.salvando = false;
        this.aplicarSalva(salva);
        this.modalAberto = false;
      },
      error: () => { this.salvando = false; },
    });
  }

  excluirEditando(): void {
    const id = this.rascunho.id;
    if (!id || !confirm(`Excluir a tarefa "${this.rascunho.titulo.trim() || 'sem título'}"?`)) return;
    this.salvando = true;
    this.tarefasService.excluir(id).subscribe({
      next: () => {
        this.salvando = false;
        this.tarefas = this.tarefas.filter(t => t.id !== id);
        this.modalAberto = false;
      },
      error: () => { this.salvando = false; },
    });
  }

  trocarDonoTarefa(tarefa: Tarefa, donoId: string): void {
    if (!tarefa.id || !this.appAuth.isAdmin() || (tarefa.donoId || '') === donoId) return;
    const dono = this.tecnicos.find(t => t.id === donoId);
    const anteriorId = tarefa.donoId;
    const anteriorNome = tarefa.donoNome;
    tarefa.donoId = dono?.id ?? null;
    tarefa.donoNome = dono?.nome ?? null;
    this.tarefasService.atualizar(tarefa.id, {
      titulo: tarefa.titulo,
      descricao: tarefa.descricao,
      donoId: tarefa.donoId,
      donoNome: tarefa.donoNome,
      sobreOs: tarefa.sobreOs,
      coluna: tarefa.coluna,
      prioridade: tarefa.prioridade,
      prazo: tarefa.prazo,
      ordem: tarefa.ordem,
    }).subscribe({
      next: salva => this.aplicarSalva(salva),
      error: () => {
        tarefa.donoId = anteriorId;
        tarefa.donoNome = anteriorNome;
      },
    });
  }

  trocarDonoOs(os: BlingOrdemServico, nome: string): void {
    if (!os.id || !this.appAuth.isAdmin() || (os.tecnicoNome || '') === (nome || '')) return;
    const anterior = os.tecnicoNome || '';
    os.tecnicoNome = nome || undefined;
    this.osService.alterarTecnico(os.id, nome).subscribe({
      error: () => { os.tecnicoNome = anterior || undefined; },
    });
  }

  aoArrastar(event: DragEvent, cartao: CartaoQuadro): void {
    const alvo = event.target as HTMLElement | null;
    if (alvo?.closest('select, option, a, button, input, textarea, label')) {
      event.preventDefault();
      return;
    }
    this.suprimirClique = true;
    this.arraste = cartao;
    event.dataTransfer?.setData('text/plain', cartao.chave);
    if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
  }

  permitirSoltar(event: DragEvent, colunaId: string): void {
    if (!this.arraste) return;
    if (this.arraste.os && (this.osConcluida(this.arraste.os.situacao) || this.colunaEhProntoId(colunaId))) return;
    if (this.arraste.os && !this.movimentoPermitido(this.arraste, colunaId)) return;
    event.preventDefault();
    this.colunaSobre = colunaId;
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
  }

  soltar(event: DragEvent, colunaId: string, antesChave: string | null): void {
    event.preventDefault();
    event.stopPropagation();
    const arraste = this.arraste;
    this.arraste = null;
    this.colunaSobre = '';
    if (!arraste || arraste.chave === antesChave) return;
    if (arraste.os && (this.osConcluida(arraste.os.situacao) || this.colunaEhProntoId(colunaId))) return;
    if (arraste.os && !this.movimentoPermitido(arraste, colunaId)) return;

    if (arraste.os && this.colunaEhBacklogId(colunaId) && !this.colunaEhBacklogId(arraste.colunaId)) {
      this.devolverAoBacklog(arraste, colunaId, antesChave);
      return;
    }
    if (arraste.os && this.colunaEhBacklogId(arraste.colunaId) && !this.colunaEhBacklogId(colunaId)) {
      const nome = this.nomeAoPuxar();
      if (nome && !this.mesmoNome(arraste.os.tecnicoNome, nome)) {
        this.puxarParaPessoa(arraste, colunaId, antesChave, nome);
        return;
      }
    }

    this.seguirSoltar(arraste, colunaId, antesChave);
  }

  private seguirSoltar(arraste: CartaoQuadro, colunaId: string, antesChave: string | null): void {
    if (arraste.os && this.quadro === 'os') {
      const nova = this.situacaoAoSoltar(colunaId, arraste.os.situacao);
      if (nova && normalizarSituacaoOs(nova) !== normalizarSituacaoOs(arraste.os.situacao)) {
        this.soltarOsComStatus(arraste, colunaId, antesChave, nova);
        return;
      }
    }
    this.concluirSoltar(arraste, colunaId, antesChave);
  }

  private devolverAoBacklog(arraste: CartaoQuadro, colunaId: string, antesChave: string | null): void {
    const os = arraste.os;
    if (!os?.id || !(os.tecnicoNome || '').trim()) {
      this.seguirSoltar(arraste, colunaId, antesChave);
      return;
    }
    const anterior = os.tecnicoNome || '';
    os.tecnicoNome = undefined;
    this.osService.alterarTecnico(os.id, '').subscribe({
      next: () => this.seguirSoltar(arraste, colunaId, antesChave),
      error: () => { os.tecnicoNome = anterior; },
    });
  }

  private puxarParaPessoa(arraste: CartaoQuadro, colunaId: string, antesChave: string | null, nome: string): void {
    const os = arraste.os;
    if (!os?.id) return;
    const anterior = os.tecnicoNome || '';
    os.tecnicoNome = nome;
    this.osService.alterarTecnico(os.id, nome).subscribe({
      next: () => this.seguirSoltar(arraste, colunaId, antesChave),
      error: () => { os.tecnicoNome = anterior || undefined; },
    });
  }

  private soltarOsComStatus(arraste: CartaoQuadro, colunaId: string, antesChave: string | null, situacao: string): void {
    const os = arraste.os;
    if (!os?.id) return;
    const mover = (prazo?: string) => {
      this.osService.alterarSituacao(os.id!, situacao, undefined, prazo, os.tecnicoNome).subscribe({
        next: () => {
          os.situacao = situacao;
          if (situacao === SITUACAO_OS_NA_BANCADA) os.ociosoEmAndamento = false;
          this.concluirSoltar(arraste, colunaId, antesChave, () => {
            this.osPedido = false;
            this.carregarQuadroOs();
          });
        },
      });
    };
    if (situacao === SITUACAO_OS_AGUARDANDO_PECA) {
      this.situacaoDialog.openPrazo({ osLabel: this.rotuloOs(os) }).then(prazo => {
        if (prazo) mover(prazo);
      });
      return;
    }
    mover();
  }

  private situacaoAoSoltar(colunaId: string, situacaoAtual?: string | null): string | null {
    const coluna = this.colunasOs.find(c => c.id === colunaId);
    const destino = this.situacaoDaColuna(coluna?.nome);
    if (destino) return destino;
    const atual = this.situacaoDaColuna(situacaoAtual);
    return atual ? SITUACAO_OS_NA_ASSISTENCIA : null;
  }

  private situacaoDaColuna(nome?: string | null): string | null {
    const texto = this.semAcento(nome);
    if (!texto) return null;
    if (texto === 'na bancada' || texto === this.semAcento(SITUACAO_OS_NA_BANCADA)) return SITUACAO_OS_NA_BANCADA;
    if (texto.startsWith('aguardando peca')) return SITUACAO_OS_AGUARDANDO_PECA;
    if (texto.startsWith('aguardando aprovacao')) return SITUACAO_OS_AGUARDANDO_APROVACAO;
    return null;
  }

  private concluirSoltar(arraste: CartaoQuadro, colunaId: string, antesChave: string | null, aoConcluir?: () => void): void {
    const origemId = arraste.colunaId;
    const escopo = this.escopoDaColuna(colunaId);
    if (origemId === colunaId
      && this.indiceSoltura(colunaId, arraste, antesChave, escopo) === this.indiceNaFila(colunaId, arraste.chave, escopo)) {
      aoConcluir?.();
      return;
    }
    this.enfileirar(colunaId, arraste, antesChave, escopo);
    if (origemId !== colunaId) this.enfileirar(origemId, null, null, null, arraste.chave);
    this.persistirOrdem([origemId, colunaId], aoConcluir);
  }

  private enfileirar(
    colunaId: string,
    arraste: CartaoQuadro | null,
    antesChave: string | null,
    escopo: string | null,
    removerChave?: string,
  ): void {
    const chaveRemover = removerChave || arraste?.chave;
    const base = this.cartoesColuna(colunaId, false).filter(c => c.chave !== chaveRemover);
    if (!arraste) {
      this.gravarOrdem(colunaId, base);
      return;
    }
    if (!escopo) {
      if (this.colunaEhBacklogId(colunaId)) {
        const clientes = base.filter(c => !this.osDaLoja(c.os));
        const lojas = base.filter(c => this.osDaLoja(c.os));
        const grupo = this.osDaLoja(arraste.os) ? lojas : clientes;
        let index = grupo.length;
        if (antesChave) {
          const pos = grupo.findIndex(c => c.chave === antesChave);
          if (pos >= 0) index = pos;
        }
        grupo.splice(index, 0, { ...arraste, colunaId });
        this.gravarOrdem(colunaId, [...clientes, ...lojas]);
        return;
      }
      let index = base.length;
      if (antesChave) {
        const pos = base.findIndex(c => c.chave === antesChave);
        if (pos >= 0) index = pos;
      }
      base.splice(index, 0, { ...arraste, colunaId });
      this.gravarOrdem(colunaId, base);
      return;
    }
    const daPessoa = (c: CartaoQuadro) => !!c.os && this.mesmoNome(c.os.tecnicoNome, escopo);
    const pessoa = base.filter(daPessoa);
    let index = pessoa.length;
    if (antesChave) {
      const pos = pessoa.findIndex(c => c.chave === antesChave);
      if (pos >= 0) index = pos;
    }
    const movido = { ...arraste, colunaId };
    pessoa.splice(index, 0, movido);
    const slots = base.filter(daPessoa).map(c => c.ordem).sort((a, b) => a - b);
    const max = base.reduce((m, c) => Math.max(m, c.ordem), -1);
    slots.push(max + 1);
    pessoa.forEach((c, i) => { c.ordem = slots[i]; });
    const porChave = new Map(pessoa.map(c => [c.chave, c]));
    const full = [...base.map(c => porChave.get(c.chave) ?? c), movido];
    full.sort((a, b) => a.ordem - b.ordem || a.chave.localeCompare(b.chave));
    this.gravarOrdem(colunaId, full);
  }

  private indiceNaFila(colunaId: string, chave: string, escopo: string | null): number {
    return this.filaEscopo(colunaId, escopo).findIndex(c => c.chave === chave);
  }

  private indiceSoltura(colunaId: string, arraste: CartaoQuadro, antesChave: string | null, escopo: string | null): number {
    const lista = this.filaEscopo(colunaId, escopo).filter(c => c.chave !== arraste.chave);
    if (!antesChave) return lista.length;
    const pos = lista.findIndex(c => c.chave === antesChave);
    return pos >= 0 ? pos : lista.length;
  }

  private filaEscopo(colunaId: string, escopo: string | null): CartaoQuadro[] {
    const lista = this.cartoesColuna(colunaId, false);
    if (!escopo) return lista;
    return lista.filter(c => !!c.os && this.mesmoNome(c.os.tecnicoNome, escopo));
  }

  private escopoDaColuna(colunaId: string): string | null {
    if (this.quadro !== 'os' || this.colunaEhBacklogId(colunaId)) return null;
    return this.nomeEscopoOs();
  }

  private nomeEscopoOs(): string | null {
    if (this.appAuth.isAdmin()) {
      if (!this.pessoaId) return null;
      return this.tecnicos.find(t => t.id === this.pessoaId)?.nome || null;
    }
    return this.meuTecnico?.nome || null;
  }

  private nomeAoPuxar(): string | null {
    if (!this.appAuth.isAdmin()) return this.meuTecnico?.nome || null;
    if (!this.pessoaId) return null;
    return this.tecnicos.find(t => t.id === this.pessoaId)?.nome || null;
  }

  podeArrastar(cartao: CartaoQuadro): boolean {
    if (cartao.tarefa) return true;
    if (!cartao.os) return false;
    if (this.osConcluida(cartao.os.situacao)) return false;
    if (this.colunaEhBacklogId(cartao.colunaId)) return this.podePuxarDoBacklog(cartao.os);
    if (!this.appAuth.isAdmin() && !this.mesmoNome(cartao.os.tecnicoNome, this.meuTecnico?.nome)) return false;
    return true;
  }

  private podePuxarDoBacklog(os: BlingOrdemServico): boolean {
    if (this.osDaLoja(os) && !this.appAuth.isAdmin()) return false;
    if (this.appAuth.isAdmin()) return true;
    if (!this.entradaDaPessoaVazia(this.meuTecnico?.nome)) return false;
    return this.mesmoNome(os.tecnicoNome, this.meuTecnico?.nome);
  }

  private movimentoPermitido(arraste: CartaoQuadro, colunaId: string): boolean {
    const os = arraste.os;
    if (!os) return true;
    if (this.osDaLoja(os) && this.colunaEhEntradaId(colunaId)) return false;
    const origemBacklog = this.colunaEhBacklogId(arraste.colunaId);
    if (!this.appAuth.isAdmin()) {
      if (this.colunaEhBacklogId(colunaId)) return false;
      if (origemBacklog) return this.podePuxarDoBacklog(os) && this.colunaEhEntradaId(colunaId);
      return this.mesmoNome(os.tecnicoNome, this.meuTecnico?.nome);
    }
    return true;
  }

  private entradaDaPessoaVazia(nome?: string | null): boolean {
    if (!nome) return false;
    const entrada = this.colunaEntrada();
    if (!entrada?.id) return true;
    return !this.ordens.some(os =>
      this.colunaIdDaOs(os) === entrada.id
      && this.mesmoNome(os.tecnicoNome, nome)
      && !osSituacaoConcluida(os.situacao));
  }

  textoBacklog(): string {
    if (this.appAuth.isAdmin()) {
      return 'Escolha o técnico no cartão. A OS fica aqui para ele puxar no dia.';
    }
    return this.entradaDaPessoaVazia(this.meuTecnico?.nome)
      ? 'Sua entrada está vazia. Puxe uma OS atribuída a você.'
      : 'Quando a sua entrada esvaziar, puxe a próxima OS atribuída a você.';
  }

  limparArraste(): void {
    this.arraste = null;
    this.colunaSobre = '';
  }

  abrirDonos(): void {
    this.novoDono = '';
    this.editDonoId = '';
    this.donosAberto = true;
  }

  cadastrarDono(): void {
    const nome = this.novoDono.trim();
    if (nome.length < 2 || this.salvandoDono) return;
    this.salvandoDono = true;
    this.tecnicosService.criar(nome).subscribe({
      next: () => {
        this.salvandoDono = false;
        this.novoDono = '';
        this.carregarTecnicos();
      },
      error: () => { this.salvandoDono = false; },
    });
  }

  iniciarEdicaoDono(tecnico: Tecnico): void {
    this.editDonoId = tecnico.id || '';
    this.editDonoNome = tecnico.nome;
  }

  salvarDono(): void {
    const nome = this.editDonoNome.trim();
    const atual = this.tecnicos.find(t => t.id === this.editDonoId);
    if (!atual?.id || nome.length < 2) return;
    this.salvandoDono = true;
    const nomeAnterior = atual.nome;
    this.tecnicosService.atualizar(atual.id, nome, atual.ativo).subscribe({
      next: () => {
        this.salvandoDono = false;
        this.editDonoId = '';
        this.aplicarNomeTecnico(atual.id!, nomeAnterior, nome);
        this.carregarTecnicos();
      },
      error: () => { this.salvandoDono = false; },
    });
  }

  private aplicarNomeTecnico(id: string, nomeAnterior: string, nomeNovo: string): void {
    for (const os of this.ordens) {
      if (this.mesmoNome(os.tecnicoNome, nomeAnterior)) os.tecnicoNome = nomeNovo;
    }
    for (const tarefa of this.tarefas) {
      if (tarefa.donoId === id || this.mesmoNome(tarefa.donoNome, nomeAnterior)) tarefa.donoNome = nomeNovo;
    }
  }

  alternarDono(tecnico: Tecnico): void {
    if (!tecnico.id) return;
    this.salvandoDono = true;
    this.tecnicosService.atualizar(tecnico.id, tecnico.nome, !tecnico.ativo).subscribe({
      next: () => {
        this.salvandoDono = false;
        this.carregarTecnicos();
      },
      error: () => { this.salvandoDono = false; },
    });
  }

  abrirEtapas(): void {
    this.novaEtapaNome = '';
    this.editEtapaId = '';
    this.etapasAberto = true;
  }

  cadastrarEtapa(): void {
    const nome = this.novaEtapaNome.trim();
    if (nome.length < 2 || this.salvandoEtapa) return;
    this.salvandoEtapa = true;
    this.quadroService.criarColuna(nome, this.novaEtapaCor, this.quadro).subscribe({
      next: coluna => {
        this.salvandoEtapa = false;
        this.novaEtapaNome = '';
        this.colunas = [...this.colunas, coluna].sort((a, b) => a.ordem - b.ordem);
      },
      error: () => { this.salvandoEtapa = false; },
    });
  }

  iniciarEdicaoEtapa(coluna: QuadroColuna): void {
    this.editEtapaId = coluna.id || '';
    this.editEtapaNome = coluna.nome;
    this.editEtapaCor = coluna.cor;
  }

  salvarEtapa(): void {
    const nome = this.editEtapaNome.trim();
    if (!this.editEtapaId || nome.length < 2) return;
    this.salvandoEtapa = true;
    this.quadroService.atualizarColuna(this.editEtapaId, nome, this.editEtapaCor).subscribe({
      next: salva => {
        this.salvandoEtapa = false;
        this.editEtapaId = '';
        this.colunas = this.colunas.map(c => c.id === salva.id ? salva : c);
      },
      error: () => { this.salvandoEtapa = false; },
    });
  }

  moverEtapa(coluna: QuadroColuna, direcao: -1 | 1): void {
    const ids = this.colunas.map(c => c.id || '').filter(Boolean);
    const index = ids.indexOf(coluna.id || '');
    const destino = index + direcao;
    if (index < 0 || destino < 0 || destino >= ids.length) return;
    const [item] = ids.splice(index, 1);
    ids.splice(destino, 0, item);
    this.colunas = ids.map((id, ordem) => ({ ...this.colunas.find(c => c.id === id)!, ordem }));
    this.quadroService.reordenarColunas(ids).subscribe({
      error: () => this.carregarColunas(),
    });
  }

  excluirEtapa(coluna: QuadroColuna): void {
    if (!coluna.id || this.colunas.length <= 1) return;
    if (!confirm(`Excluir a etapa "${coluna.nome}"? Os cartões vão para a etapa ao lado.`)) return;
    this.salvandoEtapa = true;
    this.quadroService.excluirColuna(coluna.id).subscribe({
      next: () => {
        this.salvandoEtapa = false;
        this.carregarQuadro();
      },
      error: () => { this.salvandoEtapa = false; },
    });
  }

  nomeDono(tarefa: Tarefa): string {
    return this.tecnicos.find(t => t.id === tarefa.donoId)?.nome || tarefa.donoNome || '';
  }

  rotuloPrioridade(prioridade: PrioridadeTarefa): string {
    if (prioridade === 'emergencia') return 'Emergência';
    if (prioridade === 'critico') return 'Crítico';
    return 'Normal';
  }

  private normalizarPrioridade(prioridade?: string | null): PrioridadeTarefa {
    const valor = (prioridade || '').trim().toLowerCase();
    if (valor === 'emergencia' || valor === 'emergencial') return 'emergencia';
    if (valor === 'critico' || valor === 'crítico' || valor === 'alta') return 'critico';
    return 'normal';
  }

  formatarPrazo(iso?: string | null): string {
    if (!iso) return '';
    const [ano, mes, dia] = iso.slice(0, 10).split('-');
    if (!ano || !mes || !dia) return iso;
    return `${dia}/${mes}`;
  }

  atrasada(tarefa: Tarefa): boolean {
    const ultima = this.colunas[this.colunas.length - 1]?.id;
    return !!tarefa.prazo && tarefa.coluna !== ultima && tarefa.prazo < this.hoje;
  }

  equipamento(os: BlingOrdemServico): string {
    return equipamentoGridLabel(os);
  }

  problema(os: BlingOrdemServico): string {
    return resumirProblemaOs(os, 80);
  }

  loja(os: BlingOrdemServico): string {
    return siglaLojaOs(os.lojaOrigem);
  }

  rotuloOs(os: BlingOrdemServico): string {
    return os.numero ? `OS ${os.numero}` : `OS ${os.id}`;
  }

  linhasTempo(os: BlingOrdemServico): string[] {
    const linhas: string[] = [];
    if (os.ociosoEmAndamento) linhas.push(`Ocioso há ${formatarDuracaoOs(os.segundosOcioso)}`);
    else if ((os.segundosOcioso ?? 0) > 0) linhas.push(`Ocioso ${formatarDuracaoOs(os.segundosOcioso)}`);
    if ((os.segundosNaBancada ?? 0) > 0) linhas.push(`Bancada ${formatarDuracaoOs(os.segundosNaBancada)}`);
    if ((os.segundosAguardandoPeca ?? 0) > 0) linhas.push(`Peça ${formatarDuracaoOs(os.segundosAguardandoPeca)}`);
    if ((os.segundosAguardandoAprovacao ?? 0) > 0) linhas.push(`Aprovação ${formatarDuracaoOs(os.segundosAguardandoAprovacao)}`);
    return linhas;
  }

  trackCartao(_i: number, cartao: CartaoQuadro): string {
    return cartao.chave;
  }

  carregarQuadro(): void {
    this.carregando = true;
    this.erro = '';
    this.osPedido = false;
    this.quadroService.listarColunas('tarefas').subscribe({
      next: colunas => {
        this.colunasTarefas = this.ordenarColunas(colunas);
        this.carregarTarefas();
        if (this.podeVerQuadroOs) this.carregarQuadroOs();
      },
      error: () => {
        this.carregando = false;
        this.erro = 'Não foi possível carregar o quadro.';
      },
    });
  }

  private carregarQuadroOs(): void {
    if (!this.podeVerQuadroOs || this.osPedido) return;
    this.osPedido = true;
    forkJoin({
      colunas: this.quadroService.listarColunas('os'),
      posicoes: this.quadroService.listarOs(),
      fila: this.listarFilaOs(SITUACAO_OS_FILTRO_EXCETO_CONCLUIDO),
      placa: this.listarFilaOs(SITUACAO_OS_REPARO_AVANCADO_PLACA),
      prontas: this.listarConcluidasDoDia(),
    }).subscribe({
      next: ({ colunas, posicoes, fila, placa, prontas }) => {
        this.colunasOs = this.ordenarColunas(colunas);
        this.posicoes = new Map((posicoes ?? []).filter(p => p.osId).map(p => [p.osId, { colunaId: p.colunaId, ordem: p.ordem, puxada: !!p.puxada }] as const));
        const mapa = new Map<number, BlingOrdemServico>();
        for (const os of [...fila, ...placa]) {
          if (os.id == null) continue;
          if (osSituacaoConcluida(os.situacao) || osSituacaoCancelada(os.situacao)) continue;
          mapa.set(os.id, os);
        }
        for (const os of prontas) {
          if (os.id == null || !this.concluidaNoDia(os)) continue;
          mapa.set(os.id, os);
        }
        this.ordens = [...mapa.values()];
      },
      error: () => {
        this.osPedido = false;
        this.erro = 'Não foi possível carregar as ordens de serviço.';
      },
    });
  }

  private carregarColunas(): void {
    const quadro = this.quadro;
    this.quadroService.listarColunas(quadro).subscribe({
      next: lista => {
        const ordenadas = this.ordenarColunas(lista);
        if (quadro === 'os') this.colunasOs = ordenadas;
        else this.colunasTarefas = ordenadas;
      },
    });
  }

  private ordenarColunas(lista?: QuadroColuna[] | null): QuadroColuna[] {
    return [...(lista ?? [])].sort((a, b) => a.ordem - b.ordem);
  }

  private carregarTarefas(): void {
    const donoId = this.appAuth.isAdmin() && this.pessoaId ? this.pessoaId : undefined;
    this.tarefasService.listar(donoId).subscribe({
      next: lista => {
        this.carregando = false;
        this.tarefas = lista ?? [];
      },
      error: () => {
        this.carregando = false;
        this.erro = 'Não foi possível carregar as tarefas.';
      },
    });
  }

  private carregarTecnicos(): void {
    this.tecnicosService.listar().subscribe({
      next: lista => {
        this.tecnicos = lista ?? [];
        this.tecnicosProntos = true;
        if (this.podeVerQuadroOs) this.carregarQuadroOs();
      },
      error: () => {
        this.tecnicos = [];
        this.tecnicosProntos = true;
      },
    });
  }

  mudarDiaPronto(dia: string): void {
    const valor = /^\d{4}-\d{2}-\d{2}$/.test(dia) ? dia : this.hoje;
    if (valor === this.diaPronto) return;
    this.diaPronto = valor;
    this.listarConcluidasDoDia().subscribe({
      next: prontas => {
        const abertas = this.ordens.filter(os => !osSituacaoConcluida(os.situacao));
        const doDia = prontas.filter(os => os.id != null && this.concluidaNoDia(os));
        this.ordens = [...abertas, ...doDia];
      },
      error: () => {
        this.erro = 'Não foi possível carregar as OS concluídas desse dia.';
      },
    });
  }

  private listarConcluidasDoDia() {
    return this.listarPaginasOs({
      situacao: SITUACAO_OS_CONCLUIDO,
      dataConclusaoInicio: this.diaPronto,
      dataConclusaoFim: this.diaPronto,
    });
  }

  private listarFilaOs(situacao: string) {
    return this.listarPaginasOs({ situacao });
  }

  private listarPaginasOs(filtros: { situacao: string; dataConclusaoInicio?: string; dataConclusaoFim?: string }) {
    const tamanho = 100;
    const buscar = (pagina: number) => this.osService.listar({ ...filtros, pagina, tamanhoPagina: tamanho });
    return buscar(1).pipe(
      expand(res => {
        const pagina = res.pagina || 1;
        const qtd = res.itens?.length ?? 0;
        const total = res.total ?? 0;
        if (qtd === 0 || qtd < tamanho || pagina * tamanho >= total || pagina >= 40) return EMPTY;
        return buscar(pagina + 1);
      }),
      map(res => res.itens ?? []),
      reduce((acc, itens) => acc.concat(itens), [] as BlingOrdemServico[]),
    );
  }

  ordemExecucao(tarefa: Tarefa): number {
    const index = this.tarefasDaMesmaFila(tarefa).findIndex(t => t.id === tarefa.id);
    return index >= 0 ? index + 1 : 1;
  }

  posicoesDaTarefa(tarefa: Tarefa): number[] {
    const total = Math.max(this.tarefasDaMesmaFila(tarefa).length, 1);
    return Array.from({ length: total }, (_, i) => i + 1);
  }

  podeOrdenarTarefa(tarefa: Tarefa): boolean {
    if (this.appAuth.isAdmin()) return true;
    return (tarefa.donoId || '') === (this.meuTecnico?.id || '');
  }

  definirOrdemExecucao(tarefa: Tarefa, posicao: number | string): void {
    const destino = Number(posicao);
    if (!Number.isInteger(destino) || destino < 1) return;
    const colunaId = this.colunaIdDaTarefa(tarefa);
    const todos = this.cartoesColuna(colunaId, false);
    const daPessoa = (c: CartaoQuadro) => !!c.tarefa && this.mesmoDono(c.tarefa, tarefa);
    const atuais = todos.filter(daPessoa);
    const atualIndex = atuais.findIndex(c => c.tarefa?.id === tarefa.id);
    if (atualIndex < 0) return;
    const index = Math.min(destino, atuais.length) - 1;
    if (index === atualIndex) return;
    const movido = atuais[atualIndex];
    const fila = atuais.filter(c => c.chave !== movido.chave);
    fila.splice(index, 0, movido);
    const slots = atuais.map(c => c.ordem).sort((a, b) => a - b);
    fila.forEach((c, i) => { c.ordem = slots[i]; });
    const porChave = new Map(fila.map(c => [c.chave, c]));
    const full = todos.map(c => porChave.get(c.chave) ?? c)
      .sort((a, b) => a.ordem - b.ordem || a.chave.localeCompare(b.chave));
    this.gravarOrdem(colunaId, full);
    this.persistirOrdem([colunaId]);
  }

  private tarefasDaMesmaFila(tarefa: Tarefa): Tarefa[] {
    return this.cartoesColuna(this.colunaIdDaTarefa(tarefa), false)
      .map(c => c.tarefa)
      .filter((t): t is Tarefa => !!t && this.mesmoDono(t, tarefa));
  }

  private mesmoDono(a: Tarefa, b: Tarefa): boolean {
    if ((a.donoId || '') && a.donoId === b.donoId) return true;
    if (a.donoId || b.donoId) return false;
    return this.mesmoNome(a.donoNome, b.donoNome) || (!(a.donoNome || '') && !(b.donoNome || ''));
  }

  private cartoesColuna(colunaId: string, filtrar: boolean): CartaoQuadro[] {
    const tarefas = this.quadro === 'tarefas' ? this.tarefas
      .filter(t => this.colunaIdDaTarefa(t) === colunaId && (!filtrar || this.tarefaVisivel(t)))
      .map(t => ({
        chave: `tarefa:${t.id}`,
        tipo: 'tarefa' as const,
        colunaId,
        ordem: t.ordem ?? 0,
        tarefa: t,
      }))
      : [];
    const ordens = this.quadro === 'os' ? this.ordens
      .filter(os => this.colunaIdDaOs(os) === colunaId && (!filtrar || this.osVisivel(os, colunaId)))
      .map(os => ({
        chave: `os:${os.id}`,
        tipo: 'os' as const,
        colunaId,
        ordem: this.posicoes.get(os.id!)?.ordem ?? 1000 + (os.id || 0),
        os,
      }))
      : [];
    const lista: CartaoQuadro[] = [...tarefas, ...ordens].sort((a, b) => a.ordem - b.ordem || a.chave.localeCompare(b.chave));
    if (this.quadro === 'os' && this.colunaEhBacklogId(colunaId)) {
      return [
        ...lista.filter(c => !this.osDaLoja(c.os)),
        ...lista.filter(c => this.osDaLoja(c.os)),
      ];
    }
    return lista;
  }

  aparelhoDaLoja(os?: BlingOrdemServico): boolean {
    return this.osDaLoja(os);
  }

  deixarSemArrumar(os: BlingOrdemServico): void {
    if (!os.id || this.pausandoOsId != null) return;
    const id = os.id;
    this.pausandoOsId = id;
    this.erro = '';
    this.osService.alterarSituacao(id, SITUACAO_OS_NAO_ARRUMAR_AGORA).subscribe({
      next: () => {
        os.situacao = SITUACAO_OS_NAO_ARRUMAR_AGORA;
        if (this.pausandoOsId === id) this.pausandoOsId = null;
      },
      error: () => {
        if (this.pausandoOsId === id) this.pausandoOsId = null;
        this.erro = 'Não foi possível tirar o aparelho da fila.';
      },
    });
  }

  private osDaLoja(os?: BlingOrdemServico): boolean {
    return !!os && osEhLojaMundoSmart(os);
  }

  private gravarOrdem(colunaId: string, cartoes: CartaoQuadro[]): void {
    cartoes.forEach((cartao, ordem) => {
      cartao.colunaId = colunaId;
      cartao.ordem = ordem;
      if (cartao.tipo === 'tarefa' && cartao.tarefa) {
        cartao.tarefa.coluna = colunaId;
        cartao.tarefa.ordem = ordem;
      } else if (cartao.os?.id) {
        this.posicoes.set(cartao.os.id, { colunaId, ordem, puxada: this.colunaEhEntradaId(colunaId) });
      }
    });
  }

  private persistirOrdem(colunaIds: string[], aoConcluir?: () => void): void {
    const ticket = ++this.ordemTicket;
    const ids = new Set(colunaIds);
    const tarefas = this.tarefas.filter(t => t.id && ids.has(this.colunaIdDaTarefa(t)));
    if (tarefas.length) {
      this.tarefasService.reordenar(tarefas.map(t => ({
        id: t.id as string,
        coluna: this.colunaIdDaTarefa(t),
        ordem: t.ordem,
      }))).subscribe({
        error: () => { if (ticket === this.ordemTicket) this.carregarTarefas(); },
      });
    }
    const osItens: OsQuadroPosicao[] = [];
    for (const os of this.ordens) {
      if (!os.id) continue;
      const pos = this.posicoes.get(os.id);
      if (pos && ids.has(pos.colunaId)) osItens.push({ osId: os.id, colunaId: pos.colunaId, ordem: pos.ordem, puxada: pos.puxada });
    }
    if (osItens.length) {
      this.quadroService.reordenarOs(osItens).subscribe({
        next: () => aoConcluir?.(),
        error: () => { if (ticket === this.ordemTicket) this.carregarQuadro(); },
      });
    } else {
      aoConcluir?.();
    }
  }

  private colunaIdDaTarefa(tarefa: Tarefa): string {
    const achou = this.colunasTarefas.find(c => c.id === tarefa.coluna || c.chave === tarefa.coluna);
    return achou?.id || this.colunasTarefas[0]?.id || '';
  }

  colunaEhPronto(coluna: { id?: string; nome?: string }): boolean {
    return this.semAcento(coluna.nome) === 'pronto';
  }

  textoColunaVazia(coluna: { nome?: string }): string {
    if (this.colunaEhBacklog(coluna)) return 'Nenhuma OS no backlog';
    if (!this.colunaEhPronto(coluna)) return 'Solte aqui';
    return this.diaPronto === this.hoje ? 'Nenhuma OS concluída hoje' : 'Nenhuma OS concluída neste dia';
  }

  colunaEhBacklog(coluna: { nome?: string }): boolean {
    return this.semAcento(coluna.nome) === 'backlog';
  }

  private colunaEhBacklogId(colunaId: string): boolean {
    return this.colunasOs.some(c => c.id === colunaId && this.colunaEhBacklog(c));
  }

  private colunaEhEntrada(coluna: { nome?: string }): boolean {
    return this.semAcento(coluna.nome) === 'entrada';
  }

  private colunaEhEntradaId(colunaId: string): boolean {
    return this.colunasOs.some(c => c.id === colunaId && this.colunaEhEntrada(c));
  }

  private colunaBacklog(): QuadroColuna | undefined {
    return this.colunasOs.find(c => this.colunaEhBacklog(c));
  }

  private colunaEntrada(): QuadroColuna | undefined {
    return this.colunasOs.find(c => this.colunaEhEntrada(c));
  }

  private colunaEhProntoId(colunaId: string): boolean {
    return this.colunasOs.some(c => c.id === colunaId && this.colunaEhPronto(c));
  }

  private colunaPronto(): QuadroColuna | undefined {
    return this.colunasOs.find(c => this.colunaEhPronto(c));
  }

  private concluidaNoDia(os: BlingOrdemServico): boolean {
    if (!osSituacaoConcluida(os.situacao)) return false;
    const dia = formatarDatetimeLocalBrasil(os.dataConclusao)?.slice(0, 10) || os.dataConclusao?.slice(0, 10);
    return dia === this.diaPronto;
  }

  private osEmFila(os: BlingOrdemServico): boolean {
    return !osSituacaoForaFiltroSemRetirada(os.situacao);
  }

  private colunaIdDaOs(os: BlingOrdemServico): string {
    if (osSituacaoConcluida(os.situacao)) return this.colunaPronto()?.id || '';
    const peloStatus = this.colunaDoStatus(os.situacao);
    if (peloStatus) return peloStatus;
    if (!this.osEmFila(os)) return '';
    if (this.osDaLoja(os)) return this.colunaBacklog()?.id || '';
    const salva = os.id != null ? this.posicoes.get(os.id) : undefined;
    if (salva?.puxada && this.colunaEhEntradaId(salva.colunaId)) return this.colunaEntrada()?.id || '';
    return this.colunaBacklog()?.id || '';
  }

  private colunaDoStatus(situacao?: string | null): string | null {
    const alvo = this.situacaoDaColuna(normalizarSituacaoOs(situacao || ''));
    if (!alvo) return null;
    return this.colunasOs.find(c => this.situacaoDaColuna(c.nome) === alvo)?.id || null;
  }

  private tarefaVisivel(tarefa: Tarefa): boolean {
    const termo = this.busca.trim().toLowerCase();
    if (!termo) return true;
    return [tarefa.titulo, tarefa.descricao, this.nomeDono(tarefa)].join(' ').toLowerCase().includes(termo);
  }

  private osVisivel(os: BlingOrdemServico, colunaId?: string): boolean {
    if (!(colunaId && this.colunaEhBacklogId(colunaId)) && !this.osDaPessoa(os)) return false;
    const termo = this.busca.trim().toLowerCase();
    if (!termo) return true;
    return [os.numero, os.contato?.nome, this.equipamento(os), os.defeito, os.tecnicoNome, os.situacao]
      .join(' ')
      .toLowerCase()
      .includes(termo);
  }

  private osDaPessoa(os: BlingOrdemServico): boolean {
    if (!this.appAuth.isAdmin() || !this.pessoaId) return true;
    const pessoa = this.tecnicos.find(t => t.id === this.pessoaId);
    return this.mesmoNome(os.tecnicoNome, pessoa?.nome);
  }

  private mesmoNome(a?: string | null, b?: string | null): boolean {
    const esquerda = this.semAcento(a);
    const direita = this.semAcento(b);
    return !!esquerda && esquerda === direita;
  }

  private donoPadrao(): string {
    if (!this.appAuth.isAdmin()) return this.meuTecnico?.id || '';
    return this.pessoaId || '';
  }

  private proximaOrdem(colunaId: string): number {
    const lista = this.cartoesColuna(colunaId, false);
    if (!lista.length) return 0;
    return Math.max(...lista.map(c => c.ordem)) + 1;
  }

  private aplicarSalva(salva: Tarefa): void {
    const index = this.tarefas.findIndex(t => t.id === salva.id);
    if (index >= 0) this.tarefas[index] = salva;
    else this.tarefas = [...this.tarefas, salva];
  }

  private semAcento(valor?: string | null): string {
    return (valor || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
  }

  private rascunhoVazio(): RascunhoTarefa {
    return {
      titulo: '',
      descricao: '',
      donoId: '',
      coluna: '',
      prioridade: 'normal',
      prazo: '',
      sobreOs: false,
    };
  }

  tarefaAlheia(tarefa?: { donoId?: string | null; sobreOs?: boolean } | null): boolean {
    if (this.appAuth.isAdmin() || !tarefa?.sobreOs) return false;
    return (tarefa.donoId || '') !== (this.meuTecnico?.id || '');
  }
}
