import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { CommonModule } from '@angular/common';
import { OrdensServicoService } from '../../../services/ordens-servico';
import { BlingOrdemServico, BlingOrdemServicoItem } from '../../../models/bling.models';
import { SenhaDispositivoField } from '../../../components/senha-dispositivo-field/senha-dispositivo-field';
import { OsFotosPanel } from '../../../components/os-fotos-panel/os-fotos-panel';
import { labelTipoServicoOs } from '../../../config/os-servico.config';
import { formatarDuracaoOs, labelCategoriaCancelamento, labelCategoriaRetorno } from '../../../config/os-situacao.config';
import { labelMeioPagamentoRetirada, labelPagamentoAcordadoOs } from '../../../config/os-pagamento.config';
import { labelOrigemPeca } from '../../../config/os-peca-origem.config';
import {
  osSituacaoConcluida,
  osSituacaoCelularDaLoja,
  osEhLojaMundoSmart,
  osSituacaoFinalizada,
  osSituacaoCancelada,
  osSituacaoAguardandoPeca,
  osPrecisaEscolherTecnico,
  resolverTecnicoFixo,
  situacoesDisponiveisParaCliente,
  ajustarSituacaoParaLoja,
} from '../os-situacao.util';
import { TecnicosService, Tecnico } from '../../../services/tecnicos';
import { TecnicoSelectDialogService } from '../../../services/tecnico-select-dialog';
import { OsSituacaoDialogService } from '../../../services/os-situacao-dialog';

@Component({
  selector: 'app-ordens-servico-detalhe',
  standalone: true,
  imports: [CommonModule, SenhaDispositivoField, OsFotosPanel],
  templateUrl: './detalhe.html',
  styles: ``,
})
export class OrdensServicoDetalhe implements OnInit {
  os: BlingOrdemServico | null = null;
  carregando = false;
  erro = '';
  alterandoSituacao = false;
  private tecnicosAtivos: Tecnico[] = [];

  get situacoes(): string[] {
    return situacoesDisponiveisParaCliente(
      this.os?.lojaOrigem,
      this.os?.contato?.nome,
      this.os?.situacao,
      this.os?.contato?.id,
    );
  }
  readonly labelTipoServico = labelTipoServicoOs;
  readonly labelCategoriaCancelamento = labelCategoriaCancelamento;
  readonly labelCategoriaRetorno = labelCategoriaRetorno;
  readonly duracao = formatarDuracaoOs;
  readonly labelPagamentoAcordado = labelPagamentoAcordadoOs;
  readonly labelMeioPagamento = labelMeioPagamentoRetirada;
  readonly labelOrigemPeca = labelOrigemPeca;

  isItemPeca(item: { tipoItem?: string; pecaId?: string }): boolean {
    return item.tipoItem === 'peca' || !!item.pecaId;
  }

  diferencaPecaServico(item: BlingOrdemServicoItem): number | null {
    const total = item.valorAcontado ?? item.valorUnitario;
    if (total == null || item.custoPeca == null) return null;
    return total - item.custoPeca;
  }

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private service: OrdensServicoService,
    private tecnicosService: TecnicosService,
    private tecnicoDialog: TecnicoSelectDialogService,
    private situacaoDialog: OsSituacaoDialogService,
  ) {}

  ngOnInit(): void {
    this.tecnicosService.listar(true).subscribe({
      next: (lista) => (this.tecnicosAtivos = lista.filter(t => !t.apenasTarefas)),
      error: () => (this.tecnicosAtivos = []),
    });
    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      this.carregando = true;
      this.service.obter(+id).subscribe({
        next: (os) => {
          this.os = os;
          this.carregando = false;
        },
        error: () => {
          this.erro = 'Erro ao carregar OS.';
          this.carregando = false;
        },
      });
    }
  }

  async alterarSituacao(situacao: string): Promise<void> {
    if (!this.os?.id || this.osConcluida()) return;
    const situacaoAjustada = ajustarSituacaoParaLoja(situacao, this.os.lojaOrigem);
    const osLabel = this.os.numero ? `OS #${this.os.numero}` : `OS #${this.os.id}`;

    let alertaPermanente: { informado: boolean; texto: string; valorInformado?: boolean; valor?: number } | undefined;
    let revisaoRetorno: { categoria: string; motivo: string; daPecaTrocada: boolean; valorCobrado?: number } | undefined;
    let meioPagamento: string | undefined;
    if (osSituacaoConcluida(situacaoAjustada) && !osSituacaoConcluida(this.os.situacao)) {
      const celular = osSituacaoCelularDaLoja(this.os.situacao)
        || osEhLojaMundoSmart(this.os);
      const conclusao = await this.situacaoDialog.openConcluir({
        osLabel,
        celularDaLoja: celular,
        retorno: this.os.retorno
          ? { categoria: this.os.categoriaRetorno, descricao: this.os.motivoRetorno }
          : undefined,
      });
      if (!conclusao) return;
      meioPagamento = conclusao.meioPagamento;
      if (this.os.retorno && conclusao.motivoRetorno && conclusao.categoriaRetorno && conclusao.retornoDaPecaTrocada != null) {
        revisaoRetorno = {
          categoria: conclusao.categoriaRetorno,
          motivo: conclusao.motivoRetorno,
          daPecaTrocada: conclusao.retornoDaPecaTrocada,
          valorCobrado: conclusao.valorCobrado,
        };
        this.os.categoriaRetorno = conclusao.categoriaRetorno;
        this.os.motivoRetorno = conclusao.motivoRetorno;
        this.os.retornoDaPecaTrocada = conclusao.retornoDaPecaTrocada;
        if (!conclusao.retornoDaPecaTrocada) {
          this.os.retorno = false;
          this.os.valorAVista = conclusao.valorCobrado;
          this.os.valorTotal = conclusao.valorCobrado;
          this.os.valorTotalAcordado = conclusao.valorCobrado;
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
    }

    let motivoCancelamento: string | undefined;
    let categoriaCancelamento: string | undefined;
    if (osSituacaoCancelada(situacaoAjustada) && !osSituacaoCancelada(this.os.situacao)) {
      const cancelamento = await this.situacaoDialog.openCancelar({ osLabel });
      if (!cancelamento) return;
      motivoCancelamento = cancelamento.motivo;
      categoriaCancelamento = cancelamento.categoria;
    }

    let dataPrazoPeca: string | undefined;
    if (osSituacaoAguardandoPeca(situacaoAjustada) && !osSituacaoAguardandoPeca(this.os.situacao)) {
      const prazo = await this.situacaoDialog.openPrazo({ osLabel });
      if (!prazo) return;
      dataPrazoPeca = prazo;
    }

    let tecnicoNome: string | undefined;
    const tecnicoFixo = resolverTecnicoFixo(situacaoAjustada, this.tecnicosAtivos);
    if (tecnicoFixo) {
      tecnicoNome = tecnicoFixo;
    } else if (osPrecisaEscolherTecnico(situacaoAjustada, this.os.tecnicoNome, this.tecnicosAtivos)) {
      const escolhido = await this.tecnicoDialog.open({
        tecnicos: this.tecnicosAtivos,
        tecnicoAtual: this.os.tecnicoNome,
        situacao: situacaoAjustada,
        osLabel,
      });
      if (!escolhido) return;
      tecnicoNome = escolhido;
    }

    this.alterandoSituacao = true;
    this.service.alterarSituacao(
      this.os.id,
      situacaoAjustada,
      motivoCancelamento,
      dataPrazoPeca,
      tecnicoNome,
      alertaPermanente,
      categoriaCancelamento,
      revisaoRetorno,
      meioPagamento,
    ).subscribe({
      next: () => {
        this.os!.situacao = situacaoAjustada;
        if (motivoCancelamento) this.os!.motivoCancelamento = motivoCancelamento;
        if (categoriaCancelamento) this.os!.categoriaCancelamento = categoriaCancelamento;
        if (dataPrazoPeca) this.os!.dataPrazoPeca = dataPrazoPeca;
        if (tecnicoNome) this.os!.tecnicoNome = tecnicoNome;
        this.alterandoSituacao = false;
        // Recarrega a OS para o estado ficar sincronizado e permitir nova alteração sem “travar”.
        this.service.obter(this.os!.id!).subscribe({
          next: (os) => (this.os = os),
        });
      },
      error: () => (this.alterandoSituacao = false),
    });
  }

  editar(): void {
    this.router.navigate(['/ordens-servico', this.os!.id, 'editar']);
  }

  /** Atualização leve só das fotos (poll do painel). */
  recarregarFotos(): void {
    if (!this.os?.id) return;
    this.service.obter(this.os.id).subscribe({
      next: os => {
        if (!this.os) return;
        const novas = [...(os.fotosAparelho ?? [])];
        const antigas = this.os.fotosAparelho ?? [];
        if (
          novas.length === antigas.length
          && novas.every((f, i) => f.id === antigas[i]?.id && f.categoria === antigas[i]?.categoria)
        ) {
          return;
        }
        this.os = { ...this.os, fotosAparelho: novas };
      },
    });
  }

  recarregar(): void {
    if (!this.os?.id) return;
    this.service.obter(this.os.id).subscribe({
      next: (os) => (this.os = os),
    });
  }

  osConcluida(): boolean {
    return osSituacaoFinalizada(this.os?.situacao);
  }

  voltar(): void {
    this.router.navigate(['/ordens-servico']);
  }
}
