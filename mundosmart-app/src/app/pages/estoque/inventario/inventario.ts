import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { GridPaginator } from '../../../components/grid-paginator/grid-paginator';
import { ItemPedidoLoteModal } from '../../../components/item-pedido-lote-modal/item-pedido-lote-modal';
import { GridPaginationState } from '../../../utils/grid-pagination.state';
import {
  InventarioContagem,
  InventarioEtapaDetalhe,
  InventarioGradeTipo,
  InventarioLinha,
  InventarioLoteLinha,
  InventarioMudanca,
  InventarioOsOpcao,
  InventarioPainel,
  InventarioService,
} from '../../../services/inventario';

@Component({
  selector: 'app-inventario',
  standalone: true,
  imports: [CommonModule, FormsModule, ItemPedidoLoteModal, GridPaginator],
  templateUrl: './inventario.html',
  styleUrl: './inventario.scss',
})
export class InventarioPage implements OnInit {
  painel: InventarioPainel | null = null;
  aba: 'contar' | 'acompanhamento' = 'contar';
  consulta = false;
  lista = true;
  formAbrir = false;
  carregando = true;
  salvando = false;
  erroGeral = '';
  erroSalvar = '';
  aviso = '';
  escolhendo = false;
  filaAberta = false;
  quantidade = '';
  decisao: { itemId: string; sistema: number; encontrada: number; origem: string } | null = null;
  editandoId = '';
  editQtd = '';
  buscaZero = '';
  filtroModelo = '';
  filtroTipo = '';
  filtroMarca = '';
  filtroTipoMudanca = '';
  filtroMudancaTexto = '';
  soNaoAjustados = false;
  readonly gridMudanca = new GridPaginationState();
  ordenacaoMudanca: 'peca' | 'lote' | 'marca' | 'tipo' | 'diferenca' = 'peca';
  ordenacaoMudancaDir: 'asc' | 'desc' = 'asc';
  detalhe: InventarioEtapaDetalhe | null = null;
  buscaFora = '';
  achados: { modeloId: string; nome: string; marca: string }[] = [];
  nomeNovo = '';
  etapaEncerrada: string | null = null;
  lotes: InventarioLoteLinha[] = [];
  saldoLotes: number | null = null;
  sistemaAntes: number | null = null;
  lotesAlterados = false;
  lotesAbertos = false;
  loteAberto = '';
  loteEditando = '';
  osSelecionada = '';
  osModal = false;
  itemRetirada = '';
  qtdLote: Record<string, string> = {};
  qtdGrade: Record<string, string> = {};
  gradeModelos: { modelo: string; tipos: InventarioGradeTipo[] }[] = [];
  modelosGrade: string[] = [];
  readonly gridGrade = new GridPaginationState();
  readonly gridFeitas = new GridPaginationState();
  filtroGradeTexto = '';
  filtroGradeModelo = '';
  ordenacaoGrade: 'peca' | 'fornecedor' | 'modelo' | 'estoque' = 'peca';
  ordenacaoGradeDir: 'asc' | 'desc' = 'asc';
  linhaAberta = '';
  tipoAberto: InventarioGradeTipo | null = null;
  private reverAoAtualizar = false;
  private recarregarOs = false;
  osLista: InventarioOsOpcao[] = [];
  osCarregando = false;
  querDiminuir = false;
  gradeOsVisivel = false;
  readonly gridOs = new GridPaginationState();
  filtroOsTexto = '';
  filtroOsSituacao = '';
  filtroOsTecnico = '';
  filtroOsPecas = '';
  situacoesOs: string[] = [];
  tecnicosOs: string[] = [];
  ordenacaoOs: 'numero' | 'cliente' | 'modelo' | 'pecas' | 'situacao' | 'tecnico' | 'entrada' = 'pecas';
  ordenacaoOsDir: 'asc' | 'desc' = 'asc';

  constructor(private inventario: InventarioService) {}


  ngOnInit(): void {
    this.nomeNovo = `Inventário de ${new Date().toLocaleDateString('pt-BR')}`;
    this.carregar();
  }

  get contagem(): InventarioContagem | null {
    return this.painel?.contagem ?? null;
  }

  get mostrandoAcompanhamento(): boolean {
    const inv = this.painel?.aberto;
    return !!this.painel?.admin && !this.naLista && (this.aba === 'acompanhamento' || inv?.status === 'finalizado');
  }

  get naLista(): boolean {
    return this.lista && !this.consulta;
  }

  textoFaltam(n: number): string {
    return n === 1 ? 'Falta 1 peça' : `Faltam ${n} peças`;
  }

  carregar(): void {
    this.carregando = true;
    this.erroGeral = '';
    this.consulta = false;
    this.lista = true;
    this.formAbrir = false;
    this.inventario.painel().subscribe({
      next: p => this.aplicar(p, false),
      error: () => {
        this.carregando = false;
        this.erroGeral = 'Não foi possível carregar o inventário.';
      },
    });
  }

  abrir(): void {
    this.salvando = true;
    this.erroGeral = '';
    this.inventario.abrir(this.nomeNovo).subscribe({
      next: p => {
        this.salvando = false;
        this.formAbrir = false;
        this.lista = false;
        this.aba = 'contar';
        this.aplicar(p, false);
      },
      error: err => {
        this.salvando = false;
        this.erroGeral = this.mensagem(err, 'Não foi possível abrir o inventário.');
      },
    });
  }

  entrarAberto(): void {
    this.lista = false;
    this.aba = 'contar';
    this.formAbrir = false;
  }

  comecar(etapaId: string): void {
    const id = this.painel?.aberto?.id;
    if (!id) return;
    this.salvando = true;
    this.erroGeral = '';
    this.inventario.comecar(id, etapaId).subscribe({
      next: p => {
        this.salvando = false;
        this.escolhendo = false;
        this.aplicar(p, true);
      },
      error: err => {
        this.salvando = false;
        this.erroGeral = this.mensagem(err, 'Não foi possível começar a etapa.');
      },
    });
  }

  get saldoVisivel(): number {
    return this.sistemaAntes ?? this.contagem?.atual?.sistema ?? 0;
  }

  confirmarPecaGrade(tipo: InventarioGradeTipo): void {
    if (!tipo.itemId || tipo.feito || tipo.lotes.length) return;
    this.enviar(tipo.itemId, this.qtdGrade[tipo.itemId] ?? '', 'individual');
  }

  confirmarAtual(): void {
    const item = this.contagem?.atual;
    if (!item) return;
    if (this.contagem && !this.contagem.telas) {
      const qtd = this.quantidadeInformada();
      if (qtd === null) return;
      if (!this.lotesAbertos) {
        if (qtd === this.saldoVisivel) {
          this.enviar(item.id, this.quantidade, 'individual');
          return;
        }
        this.erroSalvar = 'A quantidade não bate. Confira cada lote, do mais novo ao mais antigo.';
        this.abrirLotes();
        return;
      }
      if (this.saldoLotes === null || qtd !== this.saldoLotes) {
        this.erroSalvar = 'Os lotes não batem com a contagem. Retire de um lote disponível ou inclua em um lote, mesmo fechado.';
        return;
      }
      if (this.lotesAlterados && this.sistemaAntes !== null && this.sistemaAntes !== qtd) {
        this.enviar(item.id, this.quantidade, 'individual', true, this.sistemaAntes);
        return;
      }
    }
    this.enviar(item.id, this.quantidade, 'individual');
  }

  lotesNaoBatem(): void {
    const item = this.contagem?.atual;
    if (!item || this.contagem?.telas) return;
    if (this.quantidadeInformada() === null) return;
    this.erroSalvar = 'Confira a quantidade de cada lote disponível. Se o mais antigo fechou no sistema, inclua a unidade nele.';
    this.abrirLotes();
  }

  modeloGrade(_indice: number, grupo: { modelo: string }): string {
    return grupo.modelo;
  }

  tipoGrade(_indice: number, tipo: InventarioGradeTipo): string {
    return tipo.itemId || `${tipo.modelo}:${tipo.tipo}:${tipo.rotulo}`;
  }

  linhaGrade(_indice: number, linha: { modelo: string; tipo: InventarioGradeTipo }): string {
    return linha.tipo.itemId || `${linha.modelo}:${linha.tipo.rotulo}`;
  }

  limparFiltroGrade(): void {
    this.filtroGradeTexto = '';
    this.filtroGradeModelo = '';
    this.resetGrade();
  }

  resetGrade(): void {
    this.gridGrade.reset();
    this.gridFeitas.reset();
  }

  get filtrosGradeAtivos(): number {
    return [this.filtroGradeTexto, this.filtroGradeModelo].filter(v => v.trim()).length;
  }

  get pecasFiltradas(): { modelo: string; tipo: InventarioGradeTipo }[] {
    const q = this.filtroGradeTexto.trim().toLowerCase();
    const dir = this.ordenacaoGradeDir === 'asc' ? 1 : -1;
    const linhas = this.gradeModelos.flatMap(grupo => grupo.tipos.map(tipo => ({ modelo: grupo.modelo, tipo })));
    return linhas
      .filter(linha => {
        if (this.filtroGradeModelo && linha.modelo !== this.filtroGradeModelo) return false;
        if (!q) return true;
        const lote = linha.tipo.lotes[0];
        const blob = [linha.tipo.rotulo, linha.modelo, lote?.marca, lote?.fornecedor].join(' ').toLowerCase();
        return blob.includes(q);
      })
      .sort((a, b) => dir * this.compararGrade(a, b));
  }

  get pecasAConferir(): { modelo: string; tipo: InventarioGradeTipo }[] {
    return this.pecasFiltradas.filter(linha => !linha.tipo.feito && linha.tipo.total > 0);
  }

  get pecasZeradas(): { modelo: string; tipo: InventarioGradeTipo }[] {
    return this.pecasFiltradas.filter(linha => !linha.tipo.feito && linha.tipo.total <= 0);
  }

  get pecasFeitas(): { modelo: string; tipo: InventarioGradeTipo }[] {
    return this.pecasFiltradas.filter(linha => linha.tipo.feito);
  }

  get pecasFeitasPagina(): { modelo: string; tipo: InventarioGradeTipo }[] {
    return this.gridFeitas.paginate(this.pecasFeitas);
  }

  get pecasPagina(): { modelo: string; tipo: InventarioGradeTipo }[] {
    return this.gridGrade.paginate(this.pecasFiltradas);
  }

  ordenarGrade(campo: typeof this.ordenacaoGrade): void {
    if (this.ordenacaoGrade === campo) {
      this.ordenacaoGradeDir = this.ordenacaoGradeDir === 'asc' ? 'desc' : 'asc';
    } else {
      this.ordenacaoGrade = campo;
      this.ordenacaoGradeDir = 'asc';
    }
    this.resetGrade();
  }

  colunaOrdenadaGrade(campo: typeof this.ordenacaoGrade): boolean {
    return this.ordenacaoGrade === campo;
  }

  iconeOrdenacaoGrade(campo: typeof this.ordenacaoGrade): string {
    if (this.ordenacaoGrade !== campo) return '↕';
    return this.ordenacaoGradeDir === 'asc' ? '↑' : '↓';
  }

  private compararGrade(
    a: { modelo: string; tipo: InventarioGradeTipo },
    b: { modelo: string; tipo: InventarioGradeTipo },
  ): number {
    switch (this.ordenacaoGrade) {
      case 'fornecedor':
        return this.fornecedorGrade(a.tipo).localeCompare(this.fornecedorGrade(b.tipo), 'pt-BR');
      case 'modelo':
        return a.modelo.localeCompare(b.modelo, 'pt-BR');
      case 'estoque':
        return a.tipo.total - b.tipo.total;
      default:
        return (a.tipo.rotulo || '').localeCompare(b.tipo.rotulo || '', 'pt-BR');
    }
  }

  fornecedorGrade(tipo: InventarioGradeTipo): string {
    return tipo.lotes[0]?.marca || tipo.lotes[0]?.fornecedor || '';
  }

  validarZeradas(): void {
    const id = this.painel?.aberto?.id;
    const etapaId = this.contagem?.etapaId;
    if (!id || !etapaId || etapaId === 'final' || !this.pecasZeradas.length) return;
    this.salvando = true;
    this.erroSalvar = '';
    this.inventario.validarZeradas(id, etapaId).subscribe({
      next: p => {
        this.salvando = false;
        this.aviso = 'Zeradas validadas';
        this.aplicar(p, false);
      },
      error: err => {
        this.salvando = false;
        this.erroSalvar = this.mensagem(err, 'Não foi possível validar as zeradas.');
      },
    });
  }

  lotesConferidosDa(tipo: InventarioGradeTipo): number {
    return tipo.lotes.filter(l => l.validado).length;
  }

  validadores(tipo: InventarioGradeTipo): string {
    const nomes = [...new Set(tipo.lotes.map(l => l.validadoPor).filter((nome): nome is string => !!nome))];
    return nomes.length ? `Validado por ${nomes.join(', ')}` : '';
  }

  nomes(lista: string[] | undefined): string {
    return (lista ?? []).filter(nome => !!nome).join(', ');
  }

  lotesPendentes(etapa: { lotes?: { validadoPor?: string }[] } | null | undefined): number {
    return (etapa?.lotes ?? []).filter(l => !l.validadoPor).length;
  }

  loteZeradoSeguinte(lotes: InventarioLoteLinha[], indice: number): boolean {
    const lote = lotes[indice];
    if (!lote || lote.restante > 0 || indice === 0) return false;
    return lotes[indice - 1].restante > 0;
  }

  private agruparGrade(grade: InventarioGradeTipo[]): { modelo: string; tipos: InventarioGradeTipo[] }[] {
    const ordem: string[] = [];
    const mapa = new Map<string, InventarioGradeTipo[]>();
    for (const tipo of grade) {
      if (!tipo.itemId) continue;
      const modelo = tipo.modelo || '';
      if (!mapa.has(modelo)) {
        mapa.set(modelo, []);
        ordem.push(modelo);
      }
      mapa.get(modelo)!.push(tipo);
    }
    return ordem.map(modelo => ({ modelo, tipos: mapa.get(modelo)! }));
  }

  get tituloLotes(): string {
    const nome = this.tipoAberto?.rotulo?.trim();
    return nome ? `Lotes · ${nome}` : 'Lotes';
  }

  get tiposNaModal(): InventarioGradeTipo[] {
    const aberto = this.tipoAberto;
    if (!aberto?.itemId || !aberto.lotes.length) return [];
    return [aberto];
  }

  get lotesDaPeca(): InventarioLoteLinha[] {
    return this.tipoAberto?.lotes ?? [];
  }

  get lotesConferidos(): number {
    return this.lotesDaPeca.filter(lote => lote.validado).length;
  }

  get podeAvancar(): boolean {
    const todos = this.lotesDaPeca;
    return todos.length > 0 && todos.every(lote => lote.validado);
  }

  avancar(): void {
    if (!this.podeAvancar || this.salvando) return;
    this.fecharLotes();
  }

  fecharLotes(): void {
    this.linhaAberta = '';
    this.tipoAberto = null;
    this.loteEditando = '';
    this.fecharOs();
  }

  edicaoDoTipo(tipo: InventarioGradeTipo): InventarioLoteLinha | null {
    if (!this.loteEditando) return null;
    return tipo.lotes.find(l => l.id === this.loteEditando) ?? null;
  }

  get loteEmEdicao(): InventarioLoteLinha | null {
    if (!this.loteEditando) return null;
    for (const tipo of this.tiposNaModal) {
      const lote = tipo.lotes.find(l => l.id === this.loteEditando);
      if (lote) return lote;
    }
    return null;
  }

  fecharOs(): void {
    this.osModal = false;
    this.loteAberto = '';
    this.osSelecionada = '';
    this.osLista = [];
    this.querDiminuir = false;
    this.gradeOsVisivel = false;
    this.osCarregando = false;
    this.limparFiltroOs();
    this.situacoesOs = [];
    this.tecnicosOs = [];
    this.ordenacaoOs = 'pecas';
    this.ordenacaoOsDir = 'asc';
  }

  abrirEdicaoLote(loteId: string, itemId: string): void {
    this.erroSalvar = '';
    if (this.loteEditando === loteId) {
      this.loteEditando = '';
      this.fecharOs();
      return;
    }
    this.fecharOs();
    this.loteEditando = loteId;
    this.itemRetirada = itemId;
  }

  decidirDiminuir(): void {
    this.querDiminuir = true;
    this.gradeOsVisivel = false;
    this.osSelecionada = '';
    this.erroSalvar = '';
  }

  fecharGradeOs(): void {
    this.gradeOsVisivel = false;
  }

  get osEscolhida(): InventarioOsOpcao | null {
    if (!this.osSelecionada) return null;
    return this.osLista.find(os => os.id === this.osSelecionada) ?? null;
  }

  visualizarOs(loteId: string, itemId: string): void {
    this.gradeOsVisivel = true;
    this.limparFiltroOs();
    this.ordenacaoOs = 'pecas';
    this.ordenacaoOsDir = 'asc';
    this.abrirRetirada(loteId, itemId);
  }

  limparFiltroOs(): void {
    this.filtroOsTexto = '';
    this.filtroOsSituacao = '';
    this.filtroOsTecnico = '';
    this.filtroOsPecas = '';
    this.gridOs.reset();
  }

  get filtrosOsAtivos(): number {
    return [this.filtroOsTexto, this.filtroOsSituacao, this.filtroOsTecnico, this.filtroOsPecas]
      .filter(v => String(v).trim()).length;
  }

  get osFiltradas(): InventarioOsOpcao[] {
    const q = this.filtroOsTexto.trim().toLowerCase();
    const lista = this.osLista.filter(os => {
      if (this.filtroOsSituacao && (os.situacao || '') !== this.filtroOsSituacao) return false;
      if (this.filtroOsTecnico && (os.tecnico || '') !== this.filtroOsTecnico) return false;
      if (this.filtroOsPecas === 'sem' && os.pecasUsadas > 0) return false;
      if (this.filtroOsPecas === 'com' && os.pecasUsadas === 0) return false;
      if (!q) return true;
      const blob = [os.numero, os.cliente, os.modelo, os.pecas, os.imei, os.tecnico, os.situacao]
        .join(' ')
        .toLowerCase();
      return blob.includes(q);
    });
    const dir = this.ordenacaoOsDir === 'asc' ? 1 : -1;
    return [...lista].sort((a, b) => dir * this.compararOs(a, b));
  }

  get osPagina(): InventarioOsOpcao[] {
    return this.gridOs.paginate(this.osFiltradas);
  }

  ordenarOs(campo: typeof this.ordenacaoOs): void {
    if (this.ordenacaoOs === campo) {
      this.ordenacaoOsDir = this.ordenacaoOsDir === 'asc' ? 'desc' : 'asc';
    } else {
      this.ordenacaoOs = campo;
      this.ordenacaoOsDir = 'asc';
    }
    this.gridOs.reset();
  }

  colunaOrdenadaOs(campo: typeof this.ordenacaoOs): boolean {
    return this.ordenacaoOs === campo;
  }

  iconeOrdenacaoOs(campo: typeof this.ordenacaoOs): string {
    if (this.ordenacaoOs !== campo) return '↕';
    return this.ordenacaoOsDir === 'asc' ? '↑' : '↓';
  }

  private compararOs(a: InventarioOsOpcao, b: InventarioOsOpcao): number {
    switch (this.ordenacaoOs) {
      case 'pecas':
        return a.pecasUsadas - b.pecasUsadas || a.pecas.localeCompare(b.pecas, 'pt-BR');
      case 'numero':
        return this.numeroOs(a) - this.numeroOs(b);
      case 'entrada':
        return this.chaveData(a.entrada).localeCompare(this.chaveData(b.entrada));
      case 'cliente':
        return (a.cliente || '').localeCompare(b.cliente || '', 'pt-BR');
      case 'modelo':
        return (a.modelo || '').localeCompare(b.modelo || '', 'pt-BR');
      case 'situacao':
        return (a.situacao || '').localeCompare(b.situacao || '', 'pt-BR');
      default:
        return (a.tecnico || '').localeCompare(b.tecnico || '', 'pt-BR');
    }
  }

  private numeroOs(os: InventarioOsOpcao): number {
    const n = Number(String(os.numero || '').replace(/\D/g, ''));
    return Number.isFinite(n) ? n : 0;
  }

  private chaveData(valor: string): string {
    const partes = String(valor || '').split('/');
    if (partes.length !== 3) return '';
    return `${partes[2]}${partes[1]}${partes[0]}`;
  }

  private opcoesOs(): void {
    const unicos = (valores: string[]) =>
      [...new Set(valores.map(v => v.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
    this.situacoesOs = unicos(this.osLista.map(os => os.situacao || ''));
    this.tecnicosOs = unicos(this.osLista.map(os => os.tecnico || ''));
  }

  escolherOs(osId: string): void {
    this.osSelecionada = this.osSelecionada === osId ? '' : osId;
  }

  diminuirUm(): void {
    if (this.osSelecionada) {
      this.atrelarOs(this.osSelecionada);
      return;
    }
    this.diminuirSemOs();
  }

  marcarOk(lote: InventarioLoteLinha, itemId: string): void {
    const id = this.painel?.aberto?.id;
    if (!id || !itemId || lote.validado) return;
    this.salvando = true;
    this.erroSalvar = '';
    this.inventario.validarLote(id, itemId, lote.id).subscribe({
      next: p => {
        this.salvando = false;
        this.aviso = 'Lote validado';
        this.loteEditando = '';
        this.aplicar(p, false);
      },
      error: err => {
        this.salvando = false;
        this.erroSalvar = this.mensagem(err, 'Não foi possível salvar a validação.');
      },
    });
  }

  diminuirSemOs(): void {
    const id = this.painel?.aberto?.id;
    const itemId = this.itemRetirada || this.tipoAberto?.itemId;
    if (!id || !itemId || !this.loteAberto) return;
    this.salvando = true;
    this.erroSalvar = '';
    this.inventario.diminuirLote(id, itemId, this.loteAberto).subscribe({
      next: () => {
        this.aviso = '1 unidade retirada deste lote';
        this.recarregarOs = this.gradeOsVisivel;
        this.atualizarPainel();
      },
      error: err => {
        this.salvando = false;
        this.erroSalvar = this.mensagem(err, 'Não foi possível diminuir o lote.');
      },
    });
  }

  confirmarAberto(): void {
    if (this.tipoAberto) this.confirmarTipo(this.tipoAberto);
  }

  moeda(valor: number): string {
    return (valor ?? 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  }

  nomeLote(lote: InventarioLoteLinha): string {
    const nome = (lote.marca || '').trim();
    if (nome) return nome;
    if (lote.pedido) return `pedido ${lote.pedido}`;
    if (lote.entrada) return `entrada ${lote.entrada}`;
    return 'desta entrada';
  }

  alternarLinha(itemId: string): void {
    if (!itemId) return;
    if (this.linhaAberta === itemId) {
      this.fecharLotes();
      return;
    }
    this.linhaAberta = itemId;
    this.tipoAberto = this.gradeModelos.flatMap(g => g.tipos).find(t => t.itemId === itemId) ?? null;
    this.loteEditando = '';
    this.fecharOs();
    this.erroSalvar = '';
    const tipo = this.tipoAberto;
    for (const lote of tipo?.lotes ?? []) {
      if (String(this.qtdLote[lote.id] ?? '').trim() === '') {
        this.qtdLote[lote.id] = String(Math.max(0, lote.restante));
      }
    }
  }

  aoEditarLote(lote: InventarioLoteLinha, itemId: string): void {
    const bruto = String(this.qtdLote[lote.id] ?? '').trim();
    const quantidade = Number(bruto);
    this.erroSalvar = '';
    if (bruto === '' || !Number.isInteger(quantidade) || quantidade < 0) return;
    if (quantidade < lote.restante) {
      this.abrirRetirada(lote.id, itemId);
      return;
    }
    if (this.loteAberto === lote.id) {
      this.loteAberto = '';
      this.osLista = [];
    }
    if (quantidade > lote.restante) {
      this.erroSalvar = `No lote há ${lote.restante}. Use Incluir para somar a diferença.`;
    }
  }

  confirmarTipo(tipo: InventarioGradeTipo): void {
    if (!tipo.itemId || tipo.feito) return;
    let soma = 0;
    for (const lote of tipo.lotes) {
      const nome = this.nomeLote(lote);
      const bruto = String(this.qtdLote[lote.id] ?? '').trim();
      const quantidade = Number(bruto);
      if (bruto === '' || !Number.isInteger(quantidade) || quantidade < 0) {
        this.erroSalvar = `Informe a quantidade do lote ${nome}.`;
        return;
      }
      if (quantidade !== lote.restante) {
        this.erroSalvar = `O lote ${nome} não bate. No lote: ${lote.restante}.`;
        return;
      }
      soma += quantidade;
    }
    this.enviar(tipo.itemId, soma, 'individual');
  }

  incluirLote(loteId: string, itemId?: string): void {
    const id = this.painel?.aberto?.id;
    const pecaId = itemId || this.contagem?.atual?.id;
    if (!id || !pecaId) return;
    this.salvando = true;
    this.erroSalvar = '';
    this.inventario.incluirLote(id, pecaId, loteId).subscribe({
      next: () => {
        this.aviso = '1 unidade incluída neste lote';
        this.atualizarPainel();
      },
      error: err => {
        this.salvando = false;
        this.erroSalvar = this.mensagem(err, 'Não foi possível incluir no lote.');
      },
    });
  }

  abrirRetirada(loteId: string, itemId?: string): void {
    const id = this.painel?.aberto?.id;
    const pecaItem = itemId || this.contagem?.atual?.id;
    if (!id || !pecaItem) return;
    this.loteAberto = loteId;
    this.itemRetirada = pecaItem;
    this.osLista = [];
    this.osCarregando = true;
    this.erroSalvar = '';
    this.inventario.osRetirada(id, pecaItem, loteId).subscribe({
      next: lista => {
        this.osCarregando = false;
        this.osLista = lista;
        this.opcoesOs();
        this.gridOs.reset();
      },
      error: err => {
        this.osCarregando = false;
        this.erroSalvar = this.mensagem(err, 'Não foi possível abrir as OS.');
      },
    });
  }

  atrelarOs(osId: string): void {
    const id = this.painel?.aberto?.id;
    const itemId = this.itemRetirada || this.contagem?.atual?.id;
    if (!id || !itemId || !this.loteAberto) return;
    this.salvando = true;
    this.erroSalvar = '';
    this.inventario.retirarLote(id, itemId, this.loteAberto, osId).subscribe({
      next: () => {
        this.aviso = 'Peça atrelada na OS';
        this.osSelecionada = '';
        if (this.tipoAberto) {
          this.recarregarOs = true;
          this.atualizarPainel();
          return;
        }
        this.loteAberto = '';
        this.osLista = [];
        this.reverAoAtualizar = true;
        this.atualizarPainel();
      },
      error: err => {
        this.salvando = false;
        this.erroSalvar = this.mensagem(err, 'Não foi possível atrelar na OS.');
      },
    });
  }

  salvarEdicao(linha: InventarioLinha): void {
    this.enviar(linha.id, this.editQtd, 'edicao');
  }

  decidir(ajustar: boolean): void {
    if (!this.decisao) return;
    this.enviar(this.decisao.itemId, String(this.decisao.encontrada), this.decisao.origem, ajustar);
  }

  confirmarZerados(): void {
    const id = this.painel?.aberto?.id;
    const etapaId = this.contagem?.etapaId;
    if (!id || !etapaId) return;
    this.salvando = true;
    this.erroSalvar = '';
    this.inventario.confirmarZerados(id, etapaId).subscribe({
      next: p => {
        this.salvando = false;
        this.aviso = 'Salvo';
        this.aplicar(p, false);
      },
      error: () => {
        this.salvando = false;
        this.erroSalvar = 'Não foi possível salvar. Tente de novo.';
      },
    });
  }

  finalizar(): void {
    const id = this.painel?.aberto?.id;
    if (!id) return;
    this.salvando = true;
    this.inventario.finalizar(id).subscribe({
      next: p => {
        this.salvando = false;
        this.aplicar(p, false);
      },
      error: err => {
        this.salvando = false;
        this.erroGeral = this.mensagem(err, 'Não foi possível finalizar.');
      },
    });
  }

  sair(): void {
    const id = this.painel?.aberto?.id;
    const etapaId = this.contagem?.etapaId;
    if (!id || !etapaId || etapaId === 'final') return;
    this.salvando = true;
    this.erroGeral = '';
    this.inventario.sair(id, etapaId).subscribe({
      next: p => {
        this.salvando = false;
        this.aplicar(p, false);
      },
      error: err => {
        this.salvando = false;
        this.erroGeral = this.mensagem(err, 'Não foi possível sair da contagem.');
      },
    });
  }

  devolver(etapaId: string): void {
    const id = this.painel?.aberto?.id;
    if (!id) return;
    this.salvando = true;
    this.inventario.devolver(id, etapaId).subscribe({
      next: p => {
        this.salvando = false;
        this.detalhe = null;
        this.aplicar(p, false);
      },
      error: err => {
        this.salvando = false;
        this.erroGeral = this.mensagem(err, 'Não foi possível devolver a etapa.');
      },
    });
  }

  reabrir(etapaId: string): void {
    const id = this.painel?.aberto?.id;
    if (!id) return;
    this.salvando = true;
    this.inventario.reabrir(id, etapaId).subscribe({
      next: p => {
        this.salvando = false;
        this.detalhe = null;
        this.aplicar(p, false);
      },
      error: err => {
        this.salvando = false;
        this.erroGeral = this.mensagem(err, 'Não foi possível reabrir a etapa.');
      },
    });
  }

  verEtapa(etapaId: string): void {
    const id = this.painel?.aberto?.id;
    if (!id) return;
    this.inventario.detalhe(id, etapaId).subscribe({
      next: d => { this.detalhe = d; },
      error: () => { this.erroGeral = 'Não foi possível abrir a etapa.'; },
    });
  }

  verFinalizado(id: string): void {
    this.carregando = true;
    this.inventario.consultar(id).subscribe({
      next: p => {
        this.consulta = true;
        this.aba = 'acompanhamento';
        this.aplicar(p, false);
      },
      error: () => {
        this.carregando = false;
        this.erroGeral = 'Não foi possível abrir esse inventário.';
      },
    });
  }

  buscarFora(): void {
    const termo = this.buscaFora.trim();
    if (termo.length < 2) {
      this.achados = [];
      return;
    }
    this.inventario.buscarModelos(termo).subscribe({
      next: lista => { this.achados = lista; },
      error: () => { this.achados = []; },
    });
  }

  porFora(modeloId: string, fora: boolean): void {
    this.inventario.alterarFora(modeloId, fora).subscribe({
      next: p => {
        this.achados = this.achados.filter(a => a.modeloId !== modeloId);
        this.aplicar(p, false);
      },
      error: err => { this.erroGeral = this.mensagem(err, 'Não foi possível atualizar a lista.'); },
    });
  }

  linhasZeradas(): InventarioLinha[] {
    return (this.contagem?.zerados ?? []).filter(l => this.passaFiltro(l));
  }

  linhasEditadas(): InventarioLinha[] {
    return (this.contagem?.editadas ?? []).filter(l => this.passaFiltro(l));
  }

  modelosFiltro(): string[] {
    const nomes = new Set<string>();
    for (const linha of [...(this.contagem?.zerados ?? []), ...(this.contagem?.editadas ?? [])]) {
      for (const nome of (linha.modelos || '').split('·').map(x => x.trim()).filter(Boolean))
        nomes.add(nome);
    }
    return [...nomes].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }

  limparFiltroMudanca(): void {
    this.filtroMudancaTexto = '';
    this.filtroMarca = '';
    this.filtroTipoMudanca = '';
    this.soNaoAjustados = false;
    this.gridMudanca.reset();
  }

  get filtrosMudancaAtivos(): number {
    return [
      this.filtroMudancaTexto,
      this.filtroMarca,
      this.filtroTipoMudanca,
      this.soNaoAjustados ? '1' : '',
    ].filter(v => String(v).trim()).length;
  }

  get pecasAlteradas(): InventarioMudanca[] {
    const q = this.filtroMudancaTexto.trim().toLowerCase();
    const dir = this.ordenacaoMudancaDir === 'asc' ? 1 : -1;
    return (this.painel?.mudancas ?? [])
      .filter(m => {
        if (this.filtroMarca && m.marca !== this.filtroMarca) return false;
        if (this.filtroTipoMudanca && m.tipo !== this.filtroTipoMudanca) return false;
        if (this.soNaoAjustados && m.ajustado) return false;
        if (!q) return true;
        return [m.lote, m.pecaNome, m.modelos, m.marca, m.cor].join(' ').toLowerCase().includes(q);
      })
      .sort((a, b) => dir * this.compararMudanca(a, b));
  }

  get pecasAlteradasPagina(): InventarioMudanca[] {
    return this.gridMudanca.paginate(this.pecasAlteradas);
  }

  ordenarMudanca(campo: typeof this.ordenacaoMudanca): void {
    if (this.ordenacaoMudanca === campo) {
      this.ordenacaoMudancaDir = this.ordenacaoMudancaDir === 'asc' ? 'desc' : 'asc';
    } else {
      this.ordenacaoMudanca = campo;
      this.ordenacaoMudancaDir = 'asc';
    }
    this.gridMudanca.reset();
  }

  colunaOrdenadaMudanca(campo: typeof this.ordenacaoMudanca): boolean {
    return this.ordenacaoMudanca === campo;
  }

  iconeOrdenacaoMudanca(campo: typeof this.ordenacaoMudanca): string {
    if (this.ordenacaoMudanca !== campo) return '↕';
    return this.ordenacaoMudancaDir === 'asc' ? '↑' : '↓';
  }

  private compararMudanca(a: InventarioMudanca, b: InventarioMudanca): number {
    switch (this.ordenacaoMudanca) {
      case 'lote':
        return (a.lote || '').localeCompare(b.lote || '', 'pt-BR');
      case 'marca':
        return (a.marca || '').localeCompare(b.marca || '', 'pt-BR');
      case 'tipo':
        return (a.tipo || '').localeCompare(b.tipo || '', 'pt-BR');
      case 'diferenca':
        return a.diferenca - b.diferenca;
      default:
        return (a.pecaNome || '').localeCompare(b.pecaNome || '', 'pt-BR');
    }
  }

  marcasMudanca(): string[] {
    return [...new Set((this.painel?.mudancas ?? []).map(m => m.marca))].sort();
  }

  tiposMudanca(): string[] {
    return [...new Set((this.painel?.mudancas ?? []).map(m => m.tipo))];
  }

  textoEtapa(status: string, nome?: string, desde?: string, fechada?: string, diferencas = 0): string {
    if (status === 'em_andamento') return `Com ${nome} desde ${desde}`;
    if (status === 'fechada') {
      const diff = diferencas === 1 ? '1 diferença' : `${diferencas} diferenças`;
      return `Fechada por ${nome} em ${fechada}. ${diff}.`;
    }
    return 'Pendente';
  }

  origemTexto(origem: string): string {
    if (origem === 'grupo') return 'Confirmação em grupo';
    if (origem === 'edicao') return 'Edição';
    return 'Contagem';
  }

  private enviar(itemId: string, texto: string | number, origem: string, ajustar?: boolean, sistemaAntes?: number): void {
    const inventarioId = this.painel?.aberto?.id;
    if (!inventarioId) return;
    const bruto = String(texto ?? '').trim();
    const quantidade = Number(bruto);
    if (bruto === '' || !Number.isInteger(quantidade) || quantidade < 0) {
      this.erroSalvar = 'Informe a quantidade encontrada.';
      return;
    }
    this.salvando = true;
    this.erroSalvar = '';
    this.inventario.contar(inventarioId, itemId, quantidade, origem, ajustar, sistemaAntes).subscribe({
      next: res => {
        this.salvando = false;
        if (res.precisaDecisao) {
          this.decisao = { itemId, sistema: res.sistema, encontrada: res.encontrada, origem };
          return;
        }
        this.decisao = null;
        this.editandoId = '';
        this.editQtd = '';
        this.aviso = 'Salvo';
        if (res.painel) this.aplicar(res.painel, true);
      },
      error: () => {
        this.salvando = false;
        this.erroSalvar = 'Não foi possível salvar. Tente de novo.';
      },
    });
  }

  private aplicar(p: InventarioPainel, focar: boolean): void {
    const itemAntes = this.contagem?.atual?.id;
    const tituloAberto = this.contagem?.titulo ?? null;
    const tinhaEtapa = !!this.contagem;
    this.etapaEncerrada = tinhaEtapa && !p.contagem ? tituloAberto : null;
    if (this.etapaEncerrada) this.fecharLotes();
    this.painel = p;
    this.gradeModelos = this.agruparGrade(p.contagem?.grade ?? []);
    this.modelosGrade = this.gradeModelos.map(g => g.modelo).filter(nome => !!nome);
    this.tipoAberto = this.linhaAberta
      ? this.gradeModelos.flatMap(g => g.tipos).find(t => t.itemId === this.linhaAberta) ?? null
      : null;
    if (!this.tipoAberto) this.linhaAberta = '';
    this.carregando = false;
    const itemAgora = p.contagem?.atual?.id;
    if (itemAgora && itemAgora !== itemAntes) {
      this.quantidade = '';
      this.decisao = null;
      this.filaAberta = false;
      this.sistemaAntes = p.contagem?.atual?.sistema ?? null;
      this.lotesAlterados = false;
      this.lotesAbertos = false;
      this.loteAberto = '';
      this.osLista = [];
      this.lotes = [];
      this.saldoLotes = null;
    }
    if (focar && itemAgora && !this.gradeModelos.length) this.focar();
    if (this.aviso) setTimeout(() => { this.aviso = ''; }, 1600);
    if (this.reverAoAtualizar) {
      this.reverAoAtualizar = false;
      this.reverReducao();
    }
  }

  private reverReducao(): void {
    if (!this.linhaAberta) return;
    const tipo = this.gradeModelos.flatMap(g => g.tipos).find(t => t.itemId === this.linhaAberta);
    if (!tipo) {
      this.linhaAberta = '';
      return;
    }
    for (const lote of tipo.lotes) {
      const bruto = String(this.qtdLote[lote.id] ?? '').trim();
      const quantidade = Number(bruto);
      if (bruto !== '' && Number.isInteger(quantidade) && quantidade >= 0 && quantidade < lote.restante) {
        this.abrirRetirada(lote.id, tipo.itemId);
        return;
      }
    }
  }

  private atualizarPainel(): void {
    this.inventario.painel().subscribe({
      next: p => {
        this.salvando = false;
        this.aplicar(p, false);
        if (this.recarregarOs && this.osModal && this.loteAberto && this.tipoAberto) {
          this.recarregarOs = false;
          this.abrirRetirada(this.loteAberto, this.tipoAberto.itemId);
        }
      },
      error: () => {
        this.salvando = false;
        this.recarregarOs = false;
        this.erroSalvar = 'Não foi possível atualizar a lista.';
      },
    });
  }

  private quantidadeInformada(): number | null {
    const bruto = String(this.quantidade ?? '').trim();
    const quantidade = Number(bruto);
    if (bruto === '' || !Number.isInteger(quantidade) || quantidade < 0) {
      this.erroSalvar = 'Informe a quantidade encontrada.';
      return null;
    }
    return quantidade;
  }

  private abrirLotes(): void {
    const inventarioId = this.painel?.aberto?.id;
    const itemId = this.contagem?.atual?.id;
    if (!inventarioId || !itemId) return;
    this.lotesAbertos = true;
    this.carregarLotes(inventarioId, itemId);
  }

  private carregarLotes(inventarioId: string, itemId: string): void {
    this.inventario.lotes(inventarioId, itemId).subscribe({
      next: res => {
        if (this.contagem?.atual?.id !== itemId) return;
        this.aplicarLotes(res.saldo, res.lotes, false);
      },
      error: () => {
        if (this.contagem?.atual?.id === itemId) this.lotes = [];
      },
    });
  }

  private aplicarLotes(saldo: number, lotes: InventarioLoteLinha[], alterou = true): void {
    this.salvando = false;
    this.lotes = lotes;
    this.saldoLotes = saldo;
    if (alterou) this.lotesAlterados = true;
    if (this.sistemaAntes === null) this.sistemaAntes = this.contagem?.atual?.sistema ?? saldo;
  }

  private focar(): void {
    setTimeout(() => document.querySelector<HTMLInputElement>('.qtd-prateleira')?.focus(), 40);
  }

  private passaFiltro(linha: InventarioLinha): boolean {
    const q = this.buscaZero.trim().toLocaleLowerCase('pt-BR');
    if (q) {
      const alvo = `${linha.nome} ${linha.modelos}`.toLocaleLowerCase('pt-BR');
      if (!alvo.includes(q)) return false;
    }
    if (this.filtroModelo && !(linha.modelos || '').split('·').map(x => x.trim()).includes(this.filtroModelo))
      return false;
    if (this.filtroTipo && linha.tipoTela !== this.filtroTipo) return false;
    return true;
  }

  private mensagem(err: { error?: { erro?: string } }, fallback: string): string {
    return err?.error?.erro || fallback;
  }
}
