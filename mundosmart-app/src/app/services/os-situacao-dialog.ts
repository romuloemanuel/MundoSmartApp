import { Injectable } from '@angular/core';
import { Observable, Subject } from 'rxjs';
import { PRAZO_AGUARDANDO_PECA_DIAS_PADRAO } from '../config/os-situacao.config';

export type OsSituacaoDialogKind = 'cancelar' | 'concluir' | 'prazo';

export interface OsSituacaoDialogRequest {
  kind: OsSituacaoDialogKind;
  osLabel?: string | null;
  situacao?: string | null;
  /** Prefill da categoria (cancelamento). */
  categoriaAtual?: string | null;
  /** Prefill da descrição (cancelamento). */
  motivoAtual?: string | null;
  /** Dias padrão sugeridos no prazo de peça. */
  prazoDiasPadrao?: number;
  /** Celular da loja: a conclusão pergunta o problema permanente. */
  celularDaLoja?: boolean;
  /** Retorno: a conclusão pede revisar a categoria e a descrição curta. */
  retorno?: { categoria?: string | null; descricao?: string | null } | null;
}

export type OsSituacaoDialogResult =
  | { kind: 'cancelar'; categoria: string; motivo: string }
  | {
      kind: 'concluir';
      alertaPermanente?: string;
      valorAssistencia?: number;
      categoriaRetorno?: string;
      motivoRetorno?: string;
      retornoDaPecaTrocada?: boolean;
      valorCobrado?: number;
      meioPagamento?: 'dinheiro' | 'pix' | 'cartao';
    }
  | { kind: 'prazo'; dataPrazoPeca: string }
  | null;

@Injectable({ providedIn: 'root' })
export class OsSituacaoDialogService {
  private readonly requestsSubject = new Subject<OsSituacaoDialogRequest>();
  private resolver?: (result: OsSituacaoDialogResult) => void;

  readonly requests$: Observable<OsSituacaoDialogRequest> = this.requestsSubject.asObservable();

  openCancelar(opts: {
    osLabel?: string | null;
    categoriaAtual?: string | null;
    motivoAtual?: string | null;
  } = {}): Promise<{ categoria: string; motivo: string } | null> {
    return this.open({
      kind: 'cancelar',
      osLabel: opts.osLabel,
      situacao: 'Cancelado',
      categoriaAtual: opts.categoriaAtual,
      motivoAtual: opts.motivoAtual,
    }).then(r => (r?.kind === 'cancelar' ? { categoria: r.categoria, motivo: r.motivo } : null));
  }

  openConcluir(opts: {
    osLabel?: string | null;
    celularDaLoja?: boolean;
    retorno?: { categoria?: string | null; descricao?: string | null } | null;
  } = {}): Promise<{
    alertaPermanente: string;
    valorAssistencia: number;
    categoriaRetorno?: string;
    motivoRetorno?: string;
    retornoDaPecaTrocada?: boolean;
    valorCobrado?: number;
    meioPagamento?: 'dinheiro' | 'pix' | 'cartao';
  } | null> {
    return this.open({
      kind: 'concluir',
      osLabel: opts.osLabel,
      situacao: 'Concluído',
      celularDaLoja: opts.celularDaLoja,
      retorno: opts.retorno,
    }).then(r => (r?.kind === 'concluir'
      ? {
          alertaPermanente: r.alertaPermanente ?? '',
          valorAssistencia: r.valorAssistencia ?? 0,
          categoriaRetorno: r.categoriaRetorno,
          motivoRetorno: r.motivoRetorno,
          retornoDaPecaTrocada: r.retornoDaPecaTrocada,
          valorCobrado: r.valorCobrado,
          meioPagamento: r.meioPagamento,
        }
      : null));
  }

  openPrazo(opts: {
    osLabel?: string | null;
    prazoDiasPadrao?: number;
  } = {}): Promise<string | null> {
    return this.open({
      kind: 'prazo',
      osLabel: opts.osLabel,
      situacao: 'Aguardando Peça',
      prazoDiasPadrao: opts.prazoDiasPadrao ?? PRAZO_AGUARDANDO_PECA_DIAS_PADRAO,
    }).then(r => (r?.kind === 'prazo' ? r.dataPrazoPeca : null));
  }

  open(request: OsSituacaoDialogRequest): Promise<OsSituacaoDialogResult> {
    if (this.resolver) {
      this.resolver(null);
      this.resolver = undefined;
    }

    return new Promise<OsSituacaoDialogResult>((resolve) => {
      this.resolver = resolve;
      this.requestsSubject.next(request);
    });
  }

  complete(result: OsSituacaoDialogResult): void {
    const resolve = this.resolver;
    this.resolver = undefined;
    resolve?.(result);
  }
}
