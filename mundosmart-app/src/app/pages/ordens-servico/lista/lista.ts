import { Component, HostListener, OnDestroy, OnInit } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { EMPTY, Observable, Subscription, expand, finalize, forkJoin, reduce } from 'rxjs';
import { map } from 'rxjs/operators';
import { OrdensServicoService, OsFiltros } from '../../../services/ordens-servico';
import { BlingOrdemServico } from '../../../models/bling.models';
import {
  osSituacaoConcluida,
  osSituacaoCancelada,
  osSituacaoFinalizada,
  osSituacaoAguardandoCliente,
  osSituacaoAguardandoPeca,
  osSituacaoEmTeste,
  osSituacaoAguardandoRetornoLoja,
  osSituacaoRetiradoAguardandoPagamento,
  osSituacaoReparoAvancadoPlaca,
  osSituacaoCelularDaLoja,
  osSituacaoNaoArrumarAgora,
  clienteEhLojaMundoSmart,
  osEhLojaMundoSmart,
  osSituacaoForaFiltroPadrao,
  osSituacaoForaFiltroSemRetirada,
  osPrecisaEscolherTecnico,
  osSituacaoExigeTecnico,
  resolverTecnicoFixo,
  situacoesDisponiveisParaCliente,
  ajustarSituacaoParaLoja,
} from '../os-situacao.util';
import {
  SITUACOES_OS_FILTRO,
  SITUACAO_OS_FILTRO_EXCETO_CONCLUIDO,
  SITUACAO_OS_FILTRO_EXCETO_RETIRADA,
  SITUACAO_OS_REPARO_AVANCADO_PLACA,
  SITUACAO_OS_CELULAR_DA_LOJA,
  situacaoPadraoPorLoja,
} from '../../../config/os-situacao.config';
import { GridPaginator } from '../../../components/grid-paginator/grid-paginator';
import { GridAcoesOs } from '../../../components/grid-acoes-os/grid-acoes-os';
import { JustificativaAtrasoModal } from '../../../components/justificativa-atraso-modal/justificativa-atraso-modal';
import { AutocompleteCriavel, AutocompleteItem } from '../../../components/autocomplete-criavel/autocomplete-criavel';
import { modeloParaAutocomplete } from '../../../utils/modelo-autocomplete.util';
import { GridPaginationState } from '../../../utils/grid-pagination.state';
import { posicionarPopoverFixo } from '../../../utils/popover-posicao.util';
import {
  OS_ORDENACAO_PADRAO,
  OsOrdenacao,
  OsOrdenacaoCampo,
} from '../../../config/os-lista.config';
import {
  LOJAS_OS_FILTRO,
  labelLojaOs,
  siglaLojaOs,
} from '../../../config/os-loja.config';
import { equipamentoGridLabel } from '../../../utils/os-grid-display.util';
import { OS_PAINEL_TV_FAIXAS, OsPainelTvNivel } from '../../../config/os-painel-tv.config';
import { TecnicosService, Tecnico } from '../../../services/tecnicos';
import { TecnicoSelectDialogService } from '../../../services/tecnico-select-dialog';
import { OsSituacaoDialogService } from '../../../services/os-situacao-dialog';
import { AparelhosService } from '../../../services/aparelhos';
import { AppAuthService } from '../../../services/app-auth';
import {
  formatarTempoDecorrido,
  formatarPrazoPecaRestante,
  minutosDesdeEntrada,
  nivelUrgenciaDaOs,
  dataBaseUrgenciaOs,
  ordemUrgenciaNivel,
  OsUrgenciaNivel,
  labelUrgenciaNivel,
  osTemJustificativaAtraso,
  resumirProblemaOs,
} from '../../../utils/os-painel-tv.util';
import { agoraDataBrasil } from '../../../utils/horario-brasil.util';
import { abrirJanelaOsGridPdf, montarHtmlOsGridPdf } from '../../../utils/os-grid-pdf.util';
import { avisarErroUsuario } from '../../../services/user-feedback.service';
import { PendenciaCadastroCliente } from '../../../components/pendencia-cadastro-cliente/pendencia-cadastro-cliente';
import { AtalhoCobrancaPaymobi } from '../../../components/atalho-cobranca-paymobi/atalho-cobranca-paymobi';
import { FiltroOrigemAparelho } from '../../../components/filtro-origem-aparelho/filtro-origem-aparelho';

@Component({
  selector: 'app-ordens-servico-lista',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, GridPaginator, GridAcoesOs, JustificativaAtrasoModal, AutocompleteCriavel, PendenciaCadastroCliente, AtalhoCobrancaPaymobi, FiltroOrigemAparelho],
  templateUrl: './lista.html',
  styles: [`
    :host {
      display: block;
      width: 100%;
      max-width: 100%;
      min-width: 0;
    }

    :host .page {
      max-width: none;
      width: 100%;
    }

    .os-grid-scroll {
      width: 100%;
      max-width: 100%;
      overflow-x: auto;
      overflow-y: visible;
      -webkit-overflow-scrolling: touch;
      padding-bottom: 4px;
    }

    /* Larguras fixas em px: a grade rola na horizontal em vez de esmagar/sobrepor colunas. */
    .os-grid {
      table-layout: fixed;
      width: 1326px;
      min-width: 1326px;
      max-width: none;
      border-collapse: separate;
      border-spacing: 0;
    }

    :host ::ng-deep table.os-grid tbody,
    :host ::ng-deep table.os-grid tr {
      overflow: visible;
    }

    .os-grid th,
    .os-grid td {
      box-sizing: border-box;
      vertical-align: middle;
    }

    .os-grid .col-urgencia { width: 36px; min-width: 36px; max-width: 36px; text-align: center; padding-left: 4px; padding-right: 4px; }
    .os-grid .col-num { width: 56px; min-width: 56px; max-width: 56px; }
    .os-grid .col-cliente { width: 240px; min-width: 220px; max-width: 260px; }
    .os-grid .col-aviso { width: 72px; min-width: 72px; max-width: 72px; text-align: center; }
    .os-grid .col-equip { width: 130px; min-width: 120px; max-width: 140px; }
    .os-grid .col-imei { width: 140px; min-width: 140px; max-width: 140px; font-variant-numeric: tabular-nums; font-size: 12px; }
    .os-grid .col-sit { width: 132px; min-width: 132px; max-width: 132px; }
    .os-grid .col-tecnico {
      width: 148px;
      min-width: 148px;
      max-width: 148px;
      font-size: 12px;
      overflow: visible;
    }
    .os-grid .col-ret { width: 48px; min-width: 48px; max-width: 48px; text-align: center; }
    .os-grid .col-loja { width: 52px; min-width: 52px; max-width: 52px; text-align: center; font-size: 11px; font-weight: 700; letter-spacing: 0.02em; }
    .os-grid .col-data { width: 78px; min-width: 78px; max-width: 78px; white-space: nowrap; font-size: 12px; line-height: 1.05; text-align: center; }
    .os-grid .col-data-hora {
      display: block;
      margin-top: 0;
      font-size: 10px;
      font-weight: 500;
      color: #64748b;
      font-variant-numeric: tabular-nums;
      letter-spacing: 0.02em;
      line-height: 1;
      text-align: center;
    }
    .os-grid .col-valor { width: 90px; min-width: 90px; max-width: 90px; text-align: right; white-space: nowrap; font-size: 11px; font-variant-numeric: tabular-nums; padding-right: 6px; }
    .os-grid .col-custo-peca {
      width: 64px;
      min-width: 64px;
      max-width: 64px;
      text-align: right;
      white-space: nowrap;
      font-size: 11px;
      font-variant-numeric: tabular-nums;
      padding-right: 6px;
    }
    .os-grid th.col-custo-peca {
      white-space: normal;
      font-size: 10px;
      line-height: 1.15;
      font-weight: 700;
    }
    .os-grid .col-custo-peca.zerado { color: #dc2626; font-weight: 700; }
    .os-grid .col-acoes { width: 100px; min-width: 100px; max-width: 100px; padding-left: 4px; padding-right: 4px; }

    .os-grid .col-cliente-nome {
      display: -webkit-box;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 2;
      line-clamp: 2;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: normal;
      word-break: break-word;
      line-height: 1.25;
      max-height: 2.5em;
    }

    .os-grid .col-equip,
    .os-grid .col-imei {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .os-grid .col-sit,
    .os-grid .col-acoes,
    .os-grid .col-aviso {
      overflow: visible;
    }

    .comissao-resumo {
      margin: 0 0 12px;
      padding: 10px 14px;
      border-radius: 8px;
      background: #f0f9ff;
      border: 1px solid #bae6fd;
      color: #0c4a6e;
      font-size: 13px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px 10px;
    }
    .comissao-resumo .comissao-total { font-weight: 700; color: #075985; }
    .comissao-resumo .campo-hint {
      flex: 1 1 100%;
      margin: 2px 0 0;
      color: #0369a1;
      font-size: 12px;
    }
    .page-header-acoes {
      display: flex;
      gap: 8px;
      align-items: center;
    }
    .btn-exportar-pdf {
      background: #fff;
      color: #1e40af;
      border: 1px solid #93c5fd;
    }
    .btn-exportar-pdf:hover:not(:disabled) {
      background: #eff6ff;
    }
    .btn-atalho {
      padding: 4px 8px;
      font-size: 11px;
      font-weight: 600;
      line-height: 1.2;
      border-radius: 5px;
      background: #fff;
      border: 1px solid #cbd5e1;
      color: #334155;
    }
    .btn-atalho:hover {
      background: #f8fafc;
    }
    .btn-atalho.ativa-placa {
      background: #e0e7ff;
      border-color: #6366f1;
      color: #312e81;
    }

    .os-grid tbody tr.os-linha-loja-mundo-smart > td {
      background: #d8b4fe;
    }
    .os-grid tbody tr.os-linha-loja-mundo-smart:hover > td {
      background: #c4b5fd;
    }

    .grid-situacao-select {
      width: 100%;
      max-width: 100%;
      min-width: 0;
      box-sizing: border-box;
      padding: 3px 4px;
      font-size: 10px;
      font-weight: 600;
      border: 1px solid #cbd5e1;
      border-radius: 5px;
      background: #fff;
      color: #1e40af;
      cursor: pointer;
    }
    .grid-tecnico-select {
      width: 100%;
      max-width: 100%;
      min-width: 0;
      box-sizing: border-box;
      padding: 3px 2px;
      font-size: 11px;
      font-weight: 600;
      border: 1px solid #cbd5e1;
      border-radius: 5px;
      background: #fff;
      color: #0f172a;
      cursor: pointer;
    }
    .grid-situacao-select:disabled,
    .grid-tecnico-select:disabled,
    .grid-situacao-badge {
      opacity: 0.85;
      cursor: default;
    }
    .grid-situacao-badge {
      display: inline-block;
      width: 100%;
      max-width: 100%;
      box-sizing: border-box;
      padding: 3px 4px;
      font-size: 10px;
      font-weight: 700;
      border-radius: 5px;
      text-align: center;
      line-height: 1.2;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .grid-situacao-badge--concluida {
      background: #dcfce7;
      color: #166534;
    }
    .grid-situacao-badge--cancelada {
      background: #fee2e2;
      color: #991b1b;
    }
    .grid-situacao-badge--aguardando-cliente,
    .grid-situacao-select--aguardando-cliente {
      background: #fef9c3;
      border-color: #fde047;
      color: #854d0e;
    }
    .grid-situacao-badge--em-teste,
    .grid-situacao-select--em-teste {
      background: #ede9fe;
      border-color: #c4b5fd;
      color: #5b21b6;
    }
    .grid-situacao-badge--retorno-loja,
    .grid-situacao-select--retorno-loja {
      background: #e0f2fe;
      border-color: #7dd3fc;
      color: #075985;
    }
    .grid-situacao-badge--aguardando-peca,
    .grid-situacao-select--aguardando-peca {
      background: #ffedd5;
      border-color: #fdba74;
      color: #9a3412;
    }
    .grid-situacao-badge--retirado-pagamento,
    .grid-situacao-select--retirado-pagamento {
      background: #ccfbf1;
      border-color: #5eead4;
      color: #115e59;
    }
    .grid-situacao-badge--reparo-placa,
    .grid-situacao-select--reparo-placa {
      background: #e0e7ff;
      border-color: #a5b4fc;
      color: #3730a3;
    }
    .grid-situacao-badge--celular-loja,
    .grid-situacao-select--celular-loja {
      background: #c4b5fd;
      border-color: #9333ea;
      color: #4c1d95;
    }
    .grid-situacao-select--prazo-vencido {
      background: #fee2e2;
      border-color: #f87171;
      color: #991b1b;
    }
    .grid-prazo-peca {
      display: block;
      margin-top: 2px;
      font-size: 9px;
      font-weight: 700;
      color: #9a3412;
      line-height: 1.1;
      white-space: nowrap;
    }
    .grid-prazo-peca--vencido { color: #b91c1c; }
    .grid-situacao-select:focus {
      outline: none;
      border-color: #2563eb;
      box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.15);
    }

    .grid-retorno-badge {
      display: inline-block;
      padding: 2px 6px;
      font-size: 10px;
      line-height: 1.2;
    }

    .grid-aviso-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 28px;
      height: 28px;
      padding: 0 !important;
      border: 1px solid #e2e8f0 !important;
      border-radius: 6px !important;
      background: #fff !important;
      color: #2563eb !important;
      cursor: pointer;
      min-width: unset;
    }
    .grid-aviso-btn:hover,
    .grid-aviso-btn.ativo {
      background: #eff6ff !important;
      border-color: #93c5fd !important;
    }
    .grid-aviso-btn svg { width: 15px; height: 15px; }

    .grid-aviso-wrap { position: relative; display: inline-flex; justify-content: center; }

    .grid-aviso-pop {
      position: fixed;
      z-index: 10050;
      min-width: 180px;
      max-width: 260px;
      padding: 10px 12px;
      background: #0f172a;
      color: #f8fafc;
      border-radius: 8px;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.22);
      font-size: 12px;
      line-height: 1.45;
      text-align: left;
      white-space: normal;
      pointer-events: auto;
    }
    .grid-aviso-pop.abre-cima::before {
      top: auto;
      bottom: -5px;
      border-bottom: none;
      border-top: 6px solid #0f172a;
    }
    .grid-aviso-pop::before {
      content: '';
      position: absolute;
      top: -5px;
      left: 50%;
      transform: translateX(-50%);
      border-left: 6px solid transparent;
      border-right: 6px solid transparent;
      border-bottom: 6px solid #0f172a;
    }
    .grid-aviso-pop strong { display: block; margin-bottom: 4px; font-size: 13px; }
    .grid-aviso-pop span { display: block; color: #cbd5e1; }
    .grid-aviso-pop .grid-aviso-pref {
      margin-top: 6px;
      padding-top: 6px;
      border-top: 1px solid #334155;
      color: #fde68a;
      font-weight: 600;
    }
    .grid-aviso-vazio { color: #94a3b8; }

    .urgencia-dot {
      display: inline-block;
      width: 9px;
      height: 9px;
      border-radius: 50%;
      vertical-align: middle;
      box-shadow: inset 0 0 0 1px rgba(15, 23, 42, 0.12);
    }
    .urgencia-dot-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 22px;
      height: 22px;
      padding: 0;
      border: none;
      background: transparent;
      cursor: pointer;
      border-radius: 999px;
    }
    .urgencia-dot-btn:disabled {
      cursor: default;
      opacity: 0.7;
    }
    .urgencia-dot-btn:not(:disabled):hover {
      background: #f1f5f9;
    }
    .urgencia-dot--branco { background: #f8fafc; box-shadow: inset 0 0 0 1px #cbd5e1; }
    .urgencia-dot--amarelo { background: #facc15; }
    .urgencia-dot--laranja { background: #fb923c; }
    .urgencia-dot--vermelho { background: #ef4444; }
    .urgencia-dot--vermelho.urgencia-dot--avisar {
      box-shadow: 0 0 0 2px #fecaca, inset 0 0 0 1px rgba(15, 23, 42, 0.12);
      animation: urgencia-avisar-pulse 1.6s ease-in-out infinite;
    }
    @keyframes urgencia-avisar-pulse {
      0%, 100% { transform: scale(1); }
      50% { transform: scale(1.25); }
    }
    .urgencia-dot--finalizada { background: #cbd5e1; }
    .urgencia-dot--pre {
      background: transparent;
      box-shadow: inset 0 0 0 1.5px #94a3b8;
      border-style: dashed;
    }

    .filtro-urgencia {
      min-width: 128px;
      max-width: 150px;
    }
    .filtro-numero {
      width: 110px;
      min-width: 90px;
      max-width: 130px;
    }
    .filtro-modelo {
      position: relative;
      z-index: 4;
      min-width: 0;
    }
    .filtro-loja {
      min-width: 110px;
      max-width: 140px;
    }
    .grid-loja-sigla {
      display: inline-block;
      padding: 2px 5px;
      border-radius: 4px;
      background: #f1f5f9;
      color: #334155;
      font-size: 10px;
      font-weight: 700;
      line-height: 1.2;
    }
  `],
})
export class OrdensServicoLista implements OnInit, OnDestroy {
  /** Datas operacionais da OS: horário de Brasília gravado como UTC. */
  readonly tz = 'UTC';
  ordens: BlingOrdemServico[] = [];
  totalRegistros = 0;
  carregando = false;
  exportandoPdf = false;
  erro = '';
  filtrosAbertos = false;
  alterandoSituacaoId?: number;
  alterandoTecnicoId?: number;
  osJustificativaAtraso: BlingOrdemServico | null = null;
  salvandoJustificativaAtraso = false;
  erroJustificativaAtraso: string | null = null;
  avisoAbertoId?: number;
  avisoAbertoOs?: BlingOrdemServico;
  avisoPopStyle: Record<string, string> = {};
  avisoPopAbreCima = false;
  private avisoIgnorarProximoClick = false;
  readonly grid = new GridPaginationState();
  ordenacao: OsOrdenacao = { ...OS_ORDENACAO_PADRAO };
  private loadSub?: Subscription;
  /** Datas de cadastro guardadas enquanto um atalho (placa ou loja) está ligado. */
  private datasAntesAtalho: { inicio: string; fim: string } | null = null;
  private readonly onScrollAviso = () => this.fecharContatoAviso();
  /** Filtro local por bolinha de urgência (baseado na data de entrada). */
  filtroUrgencia: '' | OsPainelTvNivel = '';
  /** De quem é a ordem: loja, cliente, ou as duas. */
  origemAparelho: 'todos' | 'loja' | 'cliente' = 'todos';
  contagemOrigem: { todos: number | null; loja: number | null; cliente: number | null } = {
    todos: null,
    loja: null,
    cliente: null,
  };
  private contagemSub?: Subscription;

  filtros: OsFiltros = {
    situacao: SITUACAO_OS_FILTRO_EXCETO_CONCLUIDO,
    nome: '',
    numero: '',
    telefone: '',
    imei: '',
    cpfCnpj: '',
    dataCadastroInicio: '',
    dataCadastroFim: '',
    dataAtualizacaoInicio: '',
    dataAtualizacaoFim: '',
    dataConclusaoInicio: '',
    dataConclusaoFim: '',
    retorno: null,
    lojaOrigem: '',
    tecnicoNome: '',
    modeloId: '',
    modeloNome: '',
  };

  readonly situacoesFiltro = SITUACOES_OS_FILTRO;
  readonly faixasUrgencia = OS_PAINEL_TV_FAIXAS;
  readonly lojasFiltro = LOJAS_OS_FILTRO;

  readonly retornoOpcoes = [
    { value: null, label: 'Todos' },
    { value: true, label: 'Sim' },
    { value: false, label: 'Não' },
  ];

  private tecnicosAtivos: Tecnico[] = [];
  tecnicosFiltro: Tecnico[] = [];
  modeloFiltroKey = 0;

  buscarModelosFn = (termo: string): Observable<AutocompleteItem[]> =>
    this.aparelhosService.buscarModelos(termo).pipe(
      map(ms => ms.map(modeloParaAutocomplete)),
    );

  onModeloFiltroChange(item: AutocompleteItem | null): void {
    this.filtros.modeloId = item?.id || '';
    this.filtros.modeloNome = item?.nome || '';
    this.buscarComFiltros();
  }

  get ehRoot(): boolean {
    return this.appAuth.isRoot();
  }

  get ehAdmin(): boolean {
    return this.appAuth.isAdmin();
  }

  /**
   * Lista é aberta (ver fila da assistência / outras lojas).
   * Criação continua restrita à loja do usuário.
   */
  get lojaFiltroTravada(): boolean {
    return false;
  }

  constructor(
    private service: OrdensServicoService,
    private tecnicosService: TecnicosService,
    private tecnicoDialog: TecnicoSelectDialogService,
    private situacaoDialog: OsSituacaoDialogService,
    private aparelhosService: AparelhosService,
    private appAuth: AppAuthService,
    private router: Router,
  ) {
    document.addEventListener('scroll', this.onScrollAviso, true);
  }

  ngOnInit(): void {
    // Operador: foco no movimento do dia; ainda pode filtrar qualquer loja (ex.: Mococa).
    if (this.appAuth.restringeCriacaoPorLoja()) {
      const hoje = agoraDataBrasil();
      this.filtros.dataCadastroInicio = hoje;
      this.filtros.dataCadastroFim = hoje;
    }
    this.carregarTecnicos();
    this.carregar();
  }

  private carregarTecnicos(): void {
    this.tecnicosService.listar().subscribe({
      next: (lista) => {
        this.tecnicosFiltro = lista;
        this.tecnicosAtivos = lista.filter(t => t.ativo && !t.apenasTarefas);
      },
      error: () => {
        this.tecnicosFiltro = [];
        this.tecnicosAtivos = [];
      },
    });
  }

  ngOnDestroy(): void {
    this.loadSub?.unsubscribe();
    this.contagemSub?.unsubscribe();
    document.removeEventListener('scroll', this.onScrollAviso, true);
  }

  get filtroPlacaAtivo(): boolean {
    return this.filtros.situacao === SITUACAO_OS_REPARO_AVANCADO_PLACA;
  }

  onSituacaoFiltroChange(): void {
    if (!this.filtroPlacaAtivo) this.restaurarDatasAtalho();
    this.buscarComFiltros();
  }

  /** Só de quem é a ordem. Não mexe em situação, data nem nos outros filtros. */
  escolherOrigemAparelho(qual: 'todos' | 'loja' | 'cliente'): void {
    if (qual === this.origemAparelho) return;
    this.origemAparelho = qual;
    if (clienteEhLojaMundoSmart(this.filtros.nome)) this.filtros.nome = '';
    this.buscarComFiltros();
  }

  /** Atalho da lista: só reparo avançado em placa. O segundo clique volta ao filtro padrão. */
  alternarAtalho(qual: 'placa'): void {
    if (this.filtroPlacaAtivo) {
      this.filtros.situacao = SITUACAO_OS_FILTRO_EXCETO_CONCLUIDO;
      this.restaurarDatasAtalho();
      this.buscarComFiltros();
      return;
    }
    this.datasAntesAtalho = {
      inicio: this.filtros.dataCadastroInicio ?? '',
      fim: this.filtros.dataCadastroFim ?? '',
    };
    this.filtros.situacao = SITUACAO_OS_REPARO_AVANCADO_PLACA;
    this.filtros.dataCadastroInicio = '';
    this.filtros.dataCadastroFim = '';
    this.buscarComFiltros();
  }

  private restaurarDatasAtalho(): void {
    if (!this.datasAntesAtalho) return;
    this.filtros.dataCadastroInicio = this.datasAntesAtalho.inicio;
    this.filtros.dataCadastroFim = this.datasAntesAtalho.fim;
    this.datasAntesAtalho = null;
  }

  buscarComFiltros(): void {
    this.grid.reset();
    this.carregar();
  }

  onUrgenciaFiltroChange(): void {
    this.grid.reset();
    this.carregar();
  }

  onPaginaChange(pagina: number): void {
    this.grid.onPageChange(pagina);
    this.carregar();
  }

  onTamanhoPaginaChange(tamanho: number): void {
    this.grid.onPageSizeChange(tamanho);
    this.carregar();
  }

  ordenar(campo: OsOrdenacaoCampo): void {
    if (this.ordenacao.campo === campo) {
      this.ordenacao = {
        campo,
        direcao: this.ordenacao.direcao === 'asc' ? 'desc' : 'asc',
      };
    } else {
      this.ordenacao = {
        campo,
        direcao: campo === 'data' ? 'desc' : 'asc',
      };
    }
    this.grid.reset();
    this.carregar();
  }

  iconeOrdenacao(campo: OsOrdenacaoCampo): string {
    if (this.ordenacao.campo !== campo) return '↕';
    return this.ordenacao.direcao === 'asc' ? '↑' : '↓';
  }

  colunaOrdenada(campo: OsOrdenacaoCampo): boolean {
    return this.ordenacao.campo === campo;
  }

  carregar(): void {
    this.loadSub?.unsubscribe();
    this.erro = '';
    const f = this.montarFiltrosRequest();

    const emCache = this.service.peekLista(f);
    if (emCache) {
      this.aplicarResposta(emCache);
      this.carregando = false;
    } else {
      this.carregando = true;
    }

    this.carregarContagensOrigem();
    this.loadSub = this.service.listar(f).pipe(
      finalize(() => { this.carregando = false; }),
    ).subscribe({
      next: (dados) => this.aplicarResposta(dados),
      error: (err) => {
        const timeout = err?.name === 'TimeoutError';
        const msg = err?.error?.erro;
        this.erro = timeout
          ? 'A API não respondeu a tempo. Verifique se está rodando em http://localhost:5276'
          : msg
            ? `Erro ao carregar ordens de serviço: ${msg}`
            : 'Erro ao carregar ordens de serviço. Verifique se a API está rodando.';
      },
    });
  }

  private montarFiltrosRequest(): OsFiltros {
    const ordenarPor = this.ordenacao.campo === 'urgencia' ? 'urgencia' : this.ordenacao.campo;
    const direcao = this.ordenacao.campo === 'urgencia'
      ? (this.ordenacao.direcao === 'asc' ? 'asc' : 'desc')
      : this.ordenacao.direcao;

    // Com filtro de urgência, busca um lote maior e filtra/pagina no cliente.
    const filtrandoUrgencia = !!this.filtroUrgencia;
    const numero = this.somenteDigitos(this.filtros.numero) || undefined;
    const situacaoRecorte =
      this.filtros.situacao === SITUACAO_OS_FILTRO_EXCETO_CONCLUIDO
      || this.filtros.situacao === SITUACAO_OS_FILTRO_EXCETO_RETIRADA;
    return {
      situacao: numero && situacaoRecorte
        ? undefined
        : (this.filtros.situacao || undefined),
      nome: this.filtros.nome || undefined,
      numero,
      telefone: this.filtros.telefone || undefined,
      imei: this.filtros.imei || undefined,
      cpfCnpj: this.filtros.cpfCnpj || undefined,
      dataCadastroInicio: this.filtros.dataCadastroInicio || undefined,
      dataCadastroFim: this.filtros.dataCadastroFim || undefined,
      dataAtualizacaoInicio: this.filtros.dataAtualizacaoInicio || undefined,
      dataAtualizacaoFim: this.filtros.dataAtualizacaoFim || undefined,
      dataConclusaoInicio: this.filtros.dataConclusaoInicio || undefined,
      dataConclusaoFim: this.filtros.dataConclusaoFim || undefined,
      retorno: this.filtros.retorno !== null && this.filtros.retorno !== undefined ? this.filtros.retorno : undefined,
      lojaOrigem: this.filtros.lojaOrigem || undefined,
      tecnicoNome: this.filtros.tecnicoNome || undefined,
      modeloId: this.filtros.modeloId || undefined,
      modeloNome: this.filtros.modeloNome || undefined,
      origemAparelho: this.origemAparelho === 'todos' ? undefined : this.origemAparelho,
      pagina: filtrandoUrgencia ? 1 : this.grid.page,
      tamanhoPagina: filtrandoUrgencia ? 100 : this.grid.pageSize,
      ordenarPor,
      direcao,
    };
  }

  /** Contagem de cada atalho, com o recorte que o clique aplica. */
  private carregarContagensOrigem(): void {
    this.contagemSub?.unsubscribe();
    const ativo = this.origemAparelho;
    const atual = this.totalRegistros;
    this.contagemOrigem = { todos: null, loja: null, cliente: null };
    if (!this.carregando) this.contagemOrigem[ativo] = atual;
    const quais = ['loja', 'todos', 'cliente'] as const;
    this.contagemSub = forkJoin(
      quais.map(qual => this.service.listar(this.filtrosDaOrigem(qual)).pipe(
        map(dados => ({ qual, total: dados.total })),
      )),
    ).subscribe({
      next: lista => {
        for (const item of lista) {
          if (item.qual !== this.origemAparelho) this.contagemOrigem[item.qual] = item.total;
        }
      },
    });
  }

  private filtrosDaOrigem(qual: 'todos' | 'loja' | 'cliente'): OsFiltros {
    const f = this.montarFiltrosRequest();
    f.pagina = 1;
    f.tamanhoPagina = 1;
    f.origemAparelho = qual === 'todos' ? undefined : qual;
    return f;
  }

  private aplicarResposta(dados: { itens?: BlingOrdemServico[]; total?: number }): void {
    const local = this.aplicarFiltrosLocais(dados.itens ?? []);
    let total = dados.total;

    if (local.removidosPadrao > 0 && typeof total === 'number') {
      total = Math.max(0, total - local.removidosPadrao);
    }

    if (this.filtroUrgencia) {
      this.totalRegistros = local.itens.length;
      const start = (this.grid.page - 1) * this.grid.pageSize;
      this.ordens = local.itens.slice(start, start + this.grid.pageSize);
      this.contagemOrigem[this.origemAparelho] = this.totalRegistros;
      return;
    }

    this.ordens = local.itens;
    this.totalRegistros = total ?? this.ordens.length;
    this.contagemOrigem[this.origemAparelho] = this.totalRegistros;
  }

  /** Mesmo recorte da grid: situação padrão, urgência e ordenação local. */
  private aplicarFiltrosLocais(itens: BlingOrdemServico[]): { itens: BlingOrdemServico[]; removidosPadrao: number } {
    let lista = [...itens];
    let removidosPadrao = 0;

    // Filtro padrão: não exibir Concluído, Cancelado nem Reparo avançado em placa.
    // Busca por número ignora esse recorte — a OS específica deve aparecer.
    if (!this.filtros.numero?.trim() && (
      this.filtros.situacao === SITUACAO_OS_FILTRO_EXCETO_CONCLUIDO
      || this.filtros.situacao === SITUACAO_OS_FILTRO_EXCETO_RETIRADA
    )) {
      const antes = lista.length;
      const fora = this.filtros.situacao === SITUACAO_OS_FILTRO_EXCETO_RETIRADA
        ? osSituacaoForaFiltroSemRetirada
        : osSituacaoForaFiltroPadrao;
      lista = lista.filter(os => !fora(os.situacao));
      removidosPadrao = antes - lista.length;
    } else if (!this.filtros.numero?.trim() && !this.filtros.situacao) {
      const antes = lista.length;
      lista = lista.filter(os => !osSituacaoNaoArrumarAgora(os.situacao));
      removidosPadrao = antes - lista.length;
    }

    if (this.filtroUrgencia) {
      lista = lista.filter(os => this.nivelUrgencia(os) === this.filtroUrgencia);
    }

    if (this.ordenacao.campo === 'urgencia') {
      const asc = this.ordenacao.direcao === 'asc';
      lista.sort((a, b) => {
        const da = ordemUrgenciaNivel(this.nivelUrgencia(a));
        const db = ordemUrgenciaNivel(this.nivelUrgencia(b));
        if (da !== db) return asc ? da - db : db - da;
        const ta = new Date(this.dataEntradaLabel(a) || 0).getTime();
        const tb = new Date(this.dataEntradaLabel(b) || 0).getTime();
        return asc ? ta - tb : tb - ta;
      });
    }

    return { itens: lista, removidosPadrao };
  }

  /** Relatório da lista já filtrada, em todas as páginas, não só a página visível. */
  exportarPdf(): void {
    if (this.exportandoPdf || this.carregando || this.totalRegistros === 0) return;
    this.exportandoPdf = true;
    const tamanho = 100;
    const base = this.montarFiltrosRequest();
    const buscar = (pagina: number) =>
      this.service.listar({ ...base, pagina, tamanhoPagina: tamanho });

    buscar(1).pipe(
      expand(res => {
        const pagina = res.pagina || 1;
        const qtd = res.itens?.length ?? 0;
        const total = res.total ?? 0;
        if (qtd === 0 || qtd < tamanho || pagina * tamanho >= total || pagina >= 30) {
          return EMPTY;
        }
        return buscar(pagina + 1);
      }),
      map(res => res.itens ?? []),
      reduce((acc, itens) => acc.concat(itens), [] as BlingOrdemServico[]),
      finalize(() => { this.exportandoPdf = false; }),
    ).subscribe({
      next: itens => this.abrirPdf(itens),
      error: () => avisarErroUsuario('Não foi possível gerar o relatório da lista.'),
    });
  }

  private abrirPdf(itens: BlingOrdemServico[]): void {
    const linhas = this.aplicarFiltrosLocais(itens).itens;
    if (!linhas.length) {
      avisarErroUsuario('Não há ordens de serviço para exportar com os filtros atuais.');
      return;
    }

    const moeda = (valor: number) =>
      valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
    const total = linhas.reduce((soma, os) => soma + this.valorAVistaOs(os), 0);

    const html = montarHtmlOsGridPdf(
      linhas.map(os => {
        const prazo = this.prazoPecaLabel(os);
        return {
          urgencia: labelUrgenciaNivel(this.nivelUrgencia(os)),
          numero: os.numero || '—',
          cliente: os.contato?.nome || '—',
          retirar: os.contatoAviso?.nome?.trim() || '—',
          modelo: this.equipamentoLabel(os) || '—',
          servico: resumirProblemaOs(os),
          imei: os.imei || '—',
          situacao: prazo ? `${os.situacao || '—'} · até ${prazo}` : (os.situacao || '—'),
          tecnico: os.tecnicoNome || '—',
          retorno: os.retorno ? 'S' : 'N',
          loja: this.siglaLoja(os) || '—',
          entrada: this.formatarDataRelatorio(this.dataEntradaLabel(os)),
          custoPeca: moeda(this.custoPecaOs(os)),
          custoPecaZerado: this.custoPecaZerado(os),
          valor: moeda(this.valorAVistaOs(os)),
        };
      }),
      {
        resumo: this.resumoFiltrosPdf(linhas.length),
        totalValor: moeda(total),
      },
    );
    abrirJanelaOsGridPdf(html);
  }

  private resumoFiltrosPdf(qtd: number): string {
    const partes = [`${qtd} OS`];
    const situacao = this.situacoesFiltro.find(s => s.value === this.filtros.situacao);
    if (situacao) partes.push(situacao.label);
    if (this.filtros.numero?.trim()) partes.push(`Nº ${this.filtros.numero.trim()}`);
    if (this.filtros.nome?.trim()) partes.push(`Nome: ${this.filtros.nome.trim()}`);
    if (this.origemAparelho === 'loja') partes.push('Ordem da loja');
    if (this.origemAparelho === 'cliente') partes.push('Ordem de cliente');
    if (this.filtros.telefone?.trim()) partes.push(`Tel: ${this.filtros.telefone.trim()}`);
    if (this.filtroUrgencia) {
      const faixa = this.faixasUrgencia.find(f => f.id === this.filtroUrgencia);
      if (faixa) partes.push(`${faixa.label} · ${faixa.descricao}`);
    }
    if (this.filtros.lojaOrigem) partes.push(labelLojaOs(this.filtros.lojaOrigem));
    if (this.filtros.tecnicoNome) partes.push(`Técnico: ${this.filtros.tecnicoNome}`);
    if (this.filtros.modeloNome?.trim()) partes.push(`Modelo: ${this.filtros.modeloNome.trim()}`);
    if (this.filtros.imei?.trim()) partes.push(`IMEI: ${this.filtros.imei.trim()}`);
    if (this.filtros.cpfCnpj?.trim()) partes.push(`CPF/CNPJ: ${this.filtros.cpfCnpj.trim()}`);
    this.faixaDataPdf(partes, 'Cadastro', this.filtros.dataCadastroInicio, this.filtros.dataCadastroFim);
    this.faixaDataPdf(partes, 'Atualização', this.filtros.dataAtualizacaoInicio, this.filtros.dataAtualizacaoFim);
    this.faixaDataPdf(partes, 'Conclusão', this.filtros.dataConclusaoInicio, this.filtros.dataConclusaoFim);
    if (this.filtros.retorno === true) partes.push('Retorno: Sim');
    if (this.filtros.retorno === false) partes.push('Retorno: Não');
    return partes.join(' · ');
  }

  private faixaDataPdf(partes: string[], rotulo: string, inicio?: string, fim?: string): void {
    if (!inicio && !fim) return;
    const ini = this.formatarDiaFiltro(inicio);
    const ate = this.formatarDiaFiltro(fim);
    if (ini && ate) partes.push(`${rotulo} ${ini}–${ate}`);
    else if (ini) partes.push(`${rotulo} a partir de ${ini}`);
    else partes.push(`${rotulo} até ${ate}`);
  }

  private formatarDiaFiltro(iso?: string): string {
    const raw = (iso ?? '').slice(0, 10);
    const [ano, mes, dia] = raw.split('-');
    if (!ano || !mes || !dia) return '';
    return `${dia}/${mes}/${ano}`;
  }

  /** Mesmo relógio da grid: horário de Brasília gravado como UTC. */
  private formatarDataRelatorio(iso?: string | null): string {
    if (!iso) return '—';
    const data = new Date(iso);
    if (Number.isNaN(data.getTime())) return '—';
    const p = (n: number) => String(n).padStart(2, '0');
    const ano = String(data.getUTCFullYear()).slice(-2);
    return `${p(data.getUTCDate())}/${p(data.getUTCMonth() + 1)}/${ano} ${p(data.getUTCHours())}:${p(data.getUTCMinutes())}`;
  }

  onNumeroFiltroInput(valor: string): void {
    this.filtros.numero = this.somenteDigitos(valor);
  }

  private somenteDigitos(valor?: string | null): string {
    return (valor ?? '').replace(/\D/g, '');
  }

  limparFiltros(): void {
    this.datasAntesAtalho = null;
    this.origemAparelho = 'todos';
    this.filtros = {
      situacao: SITUACAO_OS_FILTRO_EXCETO_CONCLUIDO,
      nome: '',
      numero: '',
      telefone: '',
      imei: '',
      cpfCnpj: '',
      dataCadastroInicio: '',
      dataCadastroFim: '',
      dataAtualizacaoInicio: '',
      dataAtualizacaoFim: '',
      dataConclusaoInicio: '',
      dataConclusaoFim: '',
      retorno: null,
      lojaOrigem: '',
      tecnicoNome: '',
      modeloId: '',
      modeloNome: '',
    };
    this.filtroUrgencia = '';
    this.modeloFiltroKey += 1;
    this.grid.reset();
    this.carregar();
  }

  get filtrosAtivos(): number {
    let count = 0;
    if (this.filtros.situacao && this.filtros.situacao !== SITUACAO_OS_FILTRO_EXCETO_CONCLUIDO) count++;
    if (this.filtros.numero) count++;
    if (this.filtros.nome) count++;
    if (this.filtros.telefone) count++;
    if (this.filtros.imei) count++;
    if (this.filtros.cpfCnpj) count++;
    if (this.filtros.dataCadastroInicio || this.filtros.dataCadastroFim) count++;
    if (this.filtros.dataAtualizacaoInicio || this.filtros.dataAtualizacaoFim) count++;
    if (this.filtros.dataConclusaoInicio || this.filtros.dataConclusaoFim) count++;
    if (this.filtros.retorno !== null && this.filtros.retorno !== undefined) count++;
    if (this.filtros.lojaOrigem) count++;
    if (this.filtros.tecnicoNome) count++;
    if (this.filtros.modeloId || this.filtros.modeloNome) count++;
    if (this.filtroUrgencia) count++;
    return count;
  }

  get totalValorPagina(): number {
    return this.ordens.reduce(
      (acc, os) => acc + (this.valorAVistaOs(os) ?? 0),
      0,
    );
  }

  get periodoConclusaoLabel(): string {
    const ini = this.filtros.dataConclusaoInicio;
    const fim = this.filtros.dataConclusaoFim;
    if (!ini && !fim) return '';
    if (ini && fim) return `conclusão ${ini} → ${fim}`;
    if (ini) return `conclusão a partir de ${ini}`;
    return `conclusão até ${fim}`;
  }

  nivelUrgencia(os: BlingOrdemServico): OsUrgenciaNivel {
    return nivelUrgenciaDaOs(os);
  }

  tituloUrgencia(os: BlingOrdemServico): string {
    if (osTemJustificativaAtraso(os)) {
      const textos = (os.justificativasAtraso ?? [])
        .map(j => (j.texto ?? '').trim())
        .filter(Boolean);
      return `Avisar cliente · ${textos.join(' · ')}`;
    }
    const nivel = this.nivelUrgencia(os);
    if (nivel === 'finalizada') return 'Finalizada';
    if (nivel === 'pre') return 'Tempo ainda não iniciado (só conta em Na assistência)';
    if (osSituacaoAguardandoPeca(os.situacao)) {
      return `Aguardando peça · ${formatarPrazoPecaRestante(os.dataPrazoPeca)}`;
    }
    const base = dataBaseUrgenciaOs(os);
    const mins = minutosDesdeEntrada(base);
    return `${labelUrgenciaNivel(nivel)} · ${formatarTempoDecorrido(mins)} na assistência`;
  }

  temJustificativaAtraso(os: BlingOrdemServico): boolean {
    return osTemJustificativaAtraso(os);
  }

  justificarAtraso(os: BlingOrdemServico, event?: Event): void {
    event?.stopPropagation();
    if (!os.id || this.osSituacaoFinalizada(os) || !this.podeEditarOs(os)) return;
    this.erroJustificativaAtraso = null;
    this.salvandoJustificativaAtraso = false;
    this.osJustificativaAtraso = os;
  }

  fecharJustificativaAtraso(): void {
    if (this.salvandoJustificativaAtraso) return;
    this.osJustificativaAtraso = null;
    this.erroJustificativaAtraso = null;
  }

  confirmarJustificativaAtraso(texto: string): void {
    const os = this.osJustificativaAtraso;
    if (!os?.id || !texto) return;

    const anterior = os.justificativasAtraso ? [...os.justificativasAtraso] : [];
    os.justificativasAtraso = [
      ...anterior,
      { texto, criadoEm: new Date().toISOString() },
    ];
    this.salvandoJustificativaAtraso = true;
    this.erroJustificativaAtraso = null;

    this.service.justificarAtraso(os.id, texto).subscribe({
      next: () => {
        this.salvandoJustificativaAtraso = false;
        this.osJustificativaAtraso = null;
        this.service.invalidarListaCache();
      },
      error: (err) => {
        os.justificativasAtraso = anterior;
        this.salvandoJustificativaAtraso = false;
        this.erroJustificativaAtraso =
          err?.error?.erro ?? 'Erro ao salvar justificativa de atraso.';
      },
    });
  }

  situacoesParaOs(os: BlingOrdemServico): string[] {
    return situacoesDisponiveisParaCliente(
      os.lojaOrigem,
      os.contato?.nome,
      os.situacao,
      os.contato?.id,
    );
  }

  situacaoExibida(os: BlingOrdemServico): string {
    return os.situacao || situacaoPadraoPorLoja(os.lojaOrigem);
  }

  siglaLoja(os: BlingOrdemServico): string {
    return siglaLojaOs(os.lojaOrigem);
  }

  tituloLoja(os: BlingOrdemServico): string {
    return labelLojaOs(os.lojaOrigem);
  }

  nova(): void {
    this.router.navigate(['/ordens-servico/nova']);
  }

  ver(id: number): void {
    const os = this.ordens.find(o => o.id === id);
    if (os) this.service.seedObter(os);
    this.router.navigate(['/ordens-servico', id]);
  }

  editar(os: BlingOrdemServico): void {
    if (!this.podeEditarOs(os)) return;
    if (os.id != null) this.service.seedObter(os);
    this.router.navigate(['/ordens-servico', os.id, 'editar']);
  }

  osSituacaoFinalizada(os: BlingOrdemServico): boolean {
    return osSituacaoFinalizada(os.situacao);
  }

  tecnicoObrigatorio(os: BlingOrdemServico): boolean {
    return osSituacaoExigeTecnico(os.situacao);
  }

  tecnicoFixo(os: BlingOrdemServico): string | null {
    return resolverTecnicoFixo(os.situacao, this.tecnicosAtivos);
  }

  tecnicoExibido(os: BlingOrdemServico): string {
    return this.tecnicoFixo(os) || os.tecnicoNome || '';
  }

  tecnicosDaOs(os: BlingOrdemServico): string[] {
    const fixo = this.tecnicoFixo(os);
    if (fixo) return [fixo];
    const nomes = this.tecnicosAtivos.map(t => t.nome);
    const atual = os.tecnicoNome?.trim();
    if (atual && !nomes.some(nome => nome.toLowerCase() === atual.toLowerCase())) {
      nomes.unshift(atual);
    }
    return nomes;
  }

  podeTrocarTecnico(os: BlingOrdemServico): boolean {
    return this.podeEditarOs(os) && !this.tecnicoFixo(os);
  }

  tituloTecnico(os: BlingOrdemServico): string {
    if (this.tecnicoFixo(os)) return 'Reparo em placa fica com este técnico.';
    if (!this.podeEditarOs(os)) return this.tituloEditarOs(os);
    return 'Trocar o técnico';
  }

  onTecnicoChange(os: BlingOrdemServico, novo: string): void {
    if (!os.id || !this.podeTrocarTecnico(os)) return;
    const anterior = os.tecnicoNome || '';
    if ((novo || '') === anterior) return;

    os.tecnicoNome = novo || undefined;
    this.erro = '';
    this.alterandoTecnicoId = os.id;
    this.service.alterarTecnico(os.id, novo).subscribe({
      next: () => {
        this.alterandoTecnicoId = undefined;
      },
      error: (err) => {
        os.tecnicoNome = anterior || undefined;
        this.alterandoTecnicoId = undefined;
        this.erro = err?.error?.erro ?? 'Erro ao trocar o técnico da OS.';
      },
    });
  }

  /** Ver é livre; editar/situação só na loja permitida. Admin/Root também editam OS finalizadas. */
  podeEditarOs(os: BlingOrdemServico): boolean {
    if (this.osSituacaoFinalizada(os) && !this.appAuth.isAdmin()) return false;
    return this.appAuth.podeAlterarOsDaLoja(os.lojaOrigem);
  }

  tituloEditarOs(os: BlingOrdemServico): string {
    if (this.osSituacaoFinalizada(os) && !this.appAuth.isAdmin()) {
      return 'OS finalizada — apenas administradores podem editar';
    }
    if (!this.appAuth.podeAlterarOsDaLoja(os.lojaOrigem)) {
      return 'Só visualização — OS de outra loja';
    }
    return 'Editar';
  }

  async onSituacaoChange(os: BlingOrdemServico, novaSituacao: string): Promise<void> {
    if (!this.podeEditarOs(os)) return;
    if (!os.id || !novaSituacao || os.situacao === novaSituacao) return;

    const situacaoAnterior = os.situacao;
    const prazoAnterior = os.dataPrazoPeca;
    const tecnicoAnterior = os.tecnicoNome;
    const situacaoNormalizada = ajustarSituacaoParaLoja(novaSituacao, os.lojaOrigem);
    const osLabel = os.numero ? `OS #${os.numero}` : `OS #${os.id}`;
    let motivoCancelamento: string | undefined;
    let categoriaCancelamento: string | undefined;
    let revisaoRetorno: { categoria: string; motivo: string; daPecaTrocada: boolean; valorCobrado?: number } | undefined;
    let dataPrazoPeca: string | undefined;
    let tecnicoNome: string | undefined;

    const reverterERecarregar = (): void => {
      os.situacao = situacaoAnterior;
      os.dataPrazoPeca = prazoAnterior;
      os.tecnicoNome = tecnicoAnterior;
      this.carregar();
    };

    if (osSituacaoCancelada(situacaoNormalizada) && !osSituacaoCancelada(situacaoAnterior)) {
      const cancelamento = await this.situacaoDialog.openCancelar({ osLabel });
      if (!cancelamento) {
        reverterERecarregar();
        return;
      }
      motivoCancelamento = cancelamento.motivo;
      categoriaCancelamento = cancelamento.categoria;
    }

    if (osSituacaoAguardandoPeca(situacaoNormalizada) && !osSituacaoAguardandoPeca(situacaoAnterior)) {
      const prazo = await this.situacaoDialog.openPrazo({ osLabel });
      if (!prazo) {
        reverterERecarregar();
        return;
      }
      dataPrazoPeca = prazo;
      os.dataPrazoPeca = prazo;
    }

    let alertaPermanente: { informado: boolean; texto: string; valorInformado?: boolean; valor?: number } | undefined;
    let meioPagamento: string | undefined;
    if (osSituacaoConcluida(situacaoNormalizada) && !osSituacaoConcluida(situacaoAnterior)) {
      const celular = osSituacaoCelularDaLoja(situacaoAnterior)
        || osEhLojaMundoSmart(os);
      const conclusao = await this.situacaoDialog.openConcluir({
        osLabel,
        celularDaLoja: celular,
        retorno: os.retorno
          ? { categoria: os.categoriaRetorno, descricao: os.motivoRetorno }
          : undefined,
      });
      if (!conclusao) {
        reverterERecarregar();
        return;
      }
      if (os.retorno && conclusao.motivoRetorno && conclusao.categoriaRetorno && conclusao.retornoDaPecaTrocada != null) {
        revisaoRetorno = {
          categoria: conclusao.categoriaRetorno,
          motivo: conclusao.motivoRetorno,
          daPecaTrocada: conclusao.retornoDaPecaTrocada,
          valorCobrado: conclusao.valorCobrado,
        };
        os.categoriaRetorno = conclusao.categoriaRetorno;
        os.motivoRetorno = conclusao.motivoRetorno;
        os.retornoDaPecaTrocada = conclusao.retornoDaPecaTrocada;
        if (!conclusao.retornoDaPecaTrocada) {
          os.retorno = false;
          os.valorAVista = conclusao.valorCobrado;
          os.valorTotal = conclusao.valorCobrado;
          os.valorTotalAcordado = conclusao.valorCobrado;
        }
      }
      if (celular) {
        alertaPermanente = {
          informado: true,
          texto: conclusao.alertaPermanente,
          valorInformado: true,
          valor: conclusao.valorAssistencia,
        };
      }
      meioPagamento = conclusao.meioPagamento;
    }

    const tecnicoFixo = resolverTecnicoFixo(situacaoNormalizada, this.tecnicosAtivos);
    if (tecnicoFixo) {
      tecnicoNome = tecnicoFixo;
      os.tecnicoNome = tecnicoFixo;
    } else if (osPrecisaEscolherTecnico(situacaoNormalizada, os.tecnicoNome, this.tecnicosAtivos)) {
      const escolhido = await this.tecnicoDialog.open({
        tecnicos: this.tecnicosAtivos,
        tecnicoAtual: os.tecnicoNome,
        situacao: situacaoNormalizada,
        osLabel,
      });
      if (!escolhido) {
        reverterERecarregar();
        return;
      }
      tecnicoNome = escolhido;
      os.tecnicoNome = escolhido;
    }

    os.situacao = situacaoNormalizada;
    if (motivoCancelamento) os.motivoCancelamento = motivoCancelamento;
    if (categoriaCancelamento) os.categoriaCancelamento = categoriaCancelamento;
    this.erro = '';
    this.alterandoSituacaoId = os.id;

    this.service.alterarSituacao(
      os.id,
      situacaoNormalizada,
      motivoCancelamento,
      dataPrazoPeca,
      tecnicoNome,
      alertaPermanente,
      categoriaCancelamento,
      revisaoRetorno,
      meioPagamento,
    ).subscribe({
      next: () => {
        this.alterandoSituacaoId = undefined;
        this.service.invalidarListaCache();
        this.aparelhosService.limparCacheReferencia();
        // Refresh para o select/status ficarem sincronizados e permitirem nova alteração.
        this.carregar();
      },
      error: (err) => {
        this.alterandoSituacaoId = undefined;
        this.erro = err?.error?.erro ?? 'Erro ao alterar situação da OS.';
        reverterERecarregar();
      },
    });
  }

  equipamentoLabel(os: BlingOrdemServico): string {
    return equipamentoGridLabel(os);
  }

  temContatoAviso(os: BlingOrdemServico): boolean {
    const aviso = os.contatoAviso;
    return !!(aviso?.nome?.trim() || aviso?.celular?.trim() || aviso?.telefone?.trim());
  }

  tooltipContatoAviso(os: BlingOrdemServico): string {
    return this.linhasContatoAviso(os).join('\n');
  }

  linhasContatoAviso(os: BlingOrdemServico): string[] {
    const aviso = os.contatoAviso;
    if (!aviso) return ['Nenhuma pessoa autorizada'];
    const linhas: string[] = [];
    if (aviso.nome?.trim()) linhas.push(aviso.nome.trim());
    const tel = aviso.celular?.trim() || aviso.telefone?.trim();
    if (tel) linhas.push(tel);
    if (aviso.parentesco?.trim()) linhas.push(aviso.parentesco.trim());
    if (aviso.autorizadoRetirada !== false) linhas.push('Autorizado a retirar');
    if (os.preferenciaContatoSelecionado) linhas.push('Aviso só por este número');
    return linhas.length ? linhas : ['Sem dados do contato'];
  }

  toggleContatoAviso(os: BlingOrdemServico, event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    if (!this.temContatoAviso(os) || os.id == null) return;
    if (this.avisoAbertoId === os.id) {
      this.fecharContatoAviso();
      return;
    }
    const btn = event.currentTarget as HTMLElement;
    this.avisoAbertoId = os.id;
    this.avisoAbertoOs = os;
    this.avisoPopStyle = posicionarPopoverFixo(btn, {
      width: 220,
      height: 140,
      align: 'center',
    });
    this.avisoPopAbreCima = this.avisoPopStyle['top'] === 'auto';
    // Evita o mesmo clique no document fechar o pop assim que abre.
    this.avisoIgnorarProximoClick = true;
    setTimeout(() => { this.avisoIgnorarProximoClick = false; }, 0);
  }

  @HostListener('document:click')
  fecharContatoAviso(): void {
    if (this.avisoIgnorarProximoClick) return;
    this.avisoAbertoId = undefined;
    this.avisoAbertoOs = undefined;
    this.avisoPopAbreCima = false;
  }

  valorAVistaOs(os: BlingOrdemServico): number {
    return Number(os.valorAVista ?? os.valorTotalAcordado ?? os.valorTotal ?? 0) || 0;
  }

  custoPecaOs(os: BlingOrdemServico): number {
    return Number(os.custoPecas ?? 0) || 0;
  }

  custoPecaZerado(os: BlingOrdemServico): boolean {
    return this.custoPecaOs(os) <= 0;
  }

  valorCompacto(valor?: number | null): string {
    if (valor == null) return '—';
    return valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 0, maximumFractionDigits: 0 });
  }

  dataEntradaLabel(os: BlingOrdemServico): string | undefined {
    return os.dataEntrada || os.data;
  }

  osEhDaLoja(os: BlingOrdemServico): boolean {
    return osEhLojaMundoSmart(os);
  }

  classeBadgeSituacao(os: BlingOrdemServico): string {
    if (osSituacaoCancelada(os.situacao)) return 'grid-situacao-badge--cancelada';
    if (osSituacaoConcluida(os.situacao)) return 'grid-situacao-badge--concluida';
    if (osSituacaoEmTeste(os.situacao)) return 'grid-situacao-badge--em-teste';
    if (osSituacaoAguardandoRetornoLoja(os.situacao)) return 'grid-situacao-badge--retorno-loja';
    if (osSituacaoAguardandoCliente(os.situacao)) return 'grid-situacao-badge--aguardando-cliente';
    if (osSituacaoRetiradoAguardandoPagamento(os.situacao)) return 'grid-situacao-badge--retirado-pagamento';
    if (osSituacaoReparoAvancadoPlaca(os.situacao)) return 'grid-situacao-badge--reparo-placa';
    if (osSituacaoCelularDaLoja(os.situacao)) return 'grid-situacao-badge--celular-loja';
    if (osSituacaoAguardandoPeca(os.situacao)) return 'grid-situacao-badge--aguardando-peca';
    return '';
  }

  classeSelectSituacao(os: BlingOrdemServico): string {
    if (osSituacaoAguardandoPeca(os.situacao)) {
      return this.prazoPecaVencido(os)
        ? 'grid-situacao-select--prazo-vencido'
        : 'grid-situacao-select--aguardando-peca';
    }
    if (osSituacaoEmTeste(os.situacao)) return 'grid-situacao-select--em-teste';
    if (osSituacaoAguardandoRetornoLoja(os.situacao)) return 'grid-situacao-select--retorno-loja';
    if (osSituacaoAguardandoCliente(os.situacao)) return 'grid-situacao-select--aguardando-cliente';
    if (osSituacaoRetiradoAguardandoPagamento(os.situacao)) return 'grid-situacao-select--retirado-pagamento';
    if (osSituacaoReparoAvancadoPlaca(os.situacao)) return 'grid-situacao-select--reparo-placa';
    if (osSituacaoCelularDaLoja(os.situacao)) return 'grid-situacao-select--celular-loja';
    return '';
  }

  prazoPecaLabel(os: BlingOrdemServico): string {
    if (!osSituacaoAguardandoPeca(os.situacao) || !os.dataPrazoPeca) return '';
    const d = new Date(os.dataPrazoPeca);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  }

  prazoPecaVencido(os: BlingOrdemServico): boolean {
    if (!osSituacaoAguardandoPeca(os.situacao) || !os.dataPrazoPeca) return false;
    const d = new Date(os.dataPrazoPeca);
    if (Number.isNaN(d.getTime())) return false;
    return d.getTime() < Date.now();
  }
}
