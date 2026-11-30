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
import { agoraDataBrasil } from '../../utils/horario-brasil.util';
import { siglaLojaOs } from '../../config/os-loja.config';
import {
  SITUACAO_OS_FILTRO_EXCETO_CONCLUIDO,
  SITUACAO_OS_REPARO_AVANCADO_PLACA,
} from '../../config/os-situacao.config';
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
  posicoes = new Map<number, { colunaId: string; ordem: number }>();

  carregando = false;
  tecnicosProntos = false;
  salvando = false;
  salvandoDono = false;
  salvandoEtapa = false;
  erro = '';
  erroForm = '';

  busca = '';
  pessoaId = '';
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
  arraste: CartaoQuadro | null = null;
  private suprimirClique = false;
  private ordemTicket = 0;
  private osPedido = false;

  get colunas(): QuadroColuna[] {
    return this.quadro === 'os' ? this.colunasOs : this.colunasTarefas;
  }

  set colunas(valor: QuadroColuna[]) {
    if (this.quadro === 'os') this.colunasOs = valor;
    else this.colunasTarefas = valor;
  }

  get podeVerQuadroOs(): boolean {
    return this.appAuth.isAdmin() || !!this.meuTecnico;
  }

  readonly cores = CORES_ETAPA;
  readonly hoje = agoraDataBrasil();

  constructor(
    private tarefasService: TarefasService,
    private quadroService: QuadroService,
    private tecnicosService: TecnicosService,
    private osService: OrdensServicoService,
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

  get meuTecnico(): Tecnico | undefined {
    const id = this.appAuth.usuario()?.tecnicoId?.trim();
    if (id) return this.tecnicos.find(t => t.id === id);
    const nome = this.semAcento(this.appAuth.usuario()?.nome);
    if (!nome) return undefined;
    return this.tecnicos.find(t => this.semAcento(t.nome) === nome);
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
    this.quadro = quadro;
    this.colunaSobre = '';
    if (quadro === 'os' && !this.osPedido) this.carregarQuadroOs();
  }

  cartoesDaColuna(colunaId: string): CartaoQuadro[] {
    return this.cartoesColuna(colunaId, true);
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

    const origemId = arraste.colunaId;
    const destino = this.cartoesColuna(colunaId, false).filter(c => c.chave !== arraste.chave);
    let index = destino.length;
    if (antesChave) {
      const pos = destino.findIndex(c => c.chave === antesChave);
      if (pos >= 0) index = pos;
    }
    if (origemId === colunaId) {
      const atual = this.cartoesColuna(origemId, false).findIndex(c => c.chave === arraste.chave);
      if (index === atual) return;
    }
    destino.splice(index, 0, { ...arraste, colunaId });
    this.gravarOrdem(colunaId, destino);
    if (origemId !== colunaId) {
      this.gravarOrdem(origemId, this.cartoesColuna(origemId, false).filter(c => c.chave !== arraste.chave));
    }
    this.persistirOrdem([origemId, colunaId]);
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
    this.tecnicosService.atualizar(atual.id, nome, atual.ativo).subscribe({
      next: () => {
        this.salvandoDono = false;
        this.editDonoId = '';
        this.carregarTecnicos();
      },
      error: () => { this.salvandoDono = false; },
    });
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
    }).subscribe({
      next: ({ colunas, posicoes, fila, placa }) => {
        this.colunasOs = this.ordenarColunas(colunas);
        this.posicoes = new Map((posicoes ?? []).filter(p => p.osId).map(p => [p.osId, { colunaId: p.colunaId, ordem: p.ordem }] as const));
        const mapa = new Map<number, BlingOrdemServico>();
        for (const os of [...fila, ...placa]) {
          if (os.id == null) continue;
          if (osSituacaoConcluida(os.situacao) || osSituacaoCancelada(os.situacao)) continue;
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

  private listarFilaOs(situacao: string) {
    const tamanho = 100;
    const buscar = (pagina: number) => this.osService.listar({ situacao, pagina, tamanhoPagina: tamanho });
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
      .filter(os => this.colunaIdDaOs(os) === colunaId && (!filtrar || this.osVisivel(os)))
      .map(os => ({
        chave: `os:${os.id}`,
        tipo: 'os' as const,
        colunaId,
        ordem: this.posicoes.get(os.id!)?.ordem ?? 1000 + (os.id || 0),
        os,
      }))
      : [];
    return [...tarefas, ...ordens].sort((a, b) => a.ordem - b.ordem || a.chave.localeCompare(b.chave));
  }

  private gravarOrdem(colunaId: string, cartoes: CartaoQuadro[]): void {
    cartoes.forEach((cartao, ordem) => {
      cartao.colunaId = colunaId;
      cartao.ordem = ordem;
      if (cartao.tipo === 'tarefa' && cartao.tarefa) {
        cartao.tarefa.coluna = colunaId;
        cartao.tarefa.ordem = ordem;
      } else if (cartao.os?.id) {
        this.posicoes.set(cartao.os.id, { colunaId, ordem });
      }
    });
  }

  private persistirOrdem(colunaIds: string[]): void {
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
      if (pos && ids.has(pos.colunaId)) osItens.push({ osId: os.id, colunaId: pos.colunaId, ordem: pos.ordem });
    }
    if (osItens.length) {
      this.quadroService.reordenarOs(osItens).subscribe({
        error: () => { if (ticket === this.ordemTicket) this.carregarQuadro(); },
      });
    }
  }

  private colunaIdDaTarefa(tarefa: Tarefa): string {
    const achou = this.colunasTarefas.find(c => c.id === tarefa.coluna || c.chave === tarefa.coluna);
    return achou?.id || this.colunasTarefas[0]?.id || '';
  }

  private colunaIdDaOs(os: BlingOrdemServico): string {
    const salva = os.id != null ? this.posicoes.get(os.id) : undefined;
    if (salva && this.colunasOs.some(c => c.id === salva.colunaId)) return salva.colunaId;
    return this.colunasOs[0]?.id || '';
  }

  private tarefaVisivel(tarefa: Tarefa): boolean {
    const termo = this.busca.trim().toLowerCase();
    if (!termo) return true;
    return [tarefa.titulo, tarefa.descricao, this.nomeDono(tarefa)].join(' ').toLowerCase().includes(termo);
  }

  private osVisivel(os: BlingOrdemServico): boolean {
    if (!this.osDaPessoa(os)) return false;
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
