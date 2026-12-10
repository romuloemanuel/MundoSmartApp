import { Component, HostListener, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import {
  OsSituacaoDialogService,
  OsSituacaoDialogRequest,
} from '../../services/os-situacao-dialog';
import {
  CATEGORIAS_CANCELAMENTO_OS,
  CATEGORIAS_RETORNO_OS,
  DESCRICAO_RETORNO_MAX,
  PRAZO_AGUARDANDO_PECA_DIAS_PADRAO,
  prazoPecaPadraoDatetimeLocal,
} from '../../config/os-situacao.config';
import { avisarErroUsuario } from '../../services/user-feedback.service';
import { MEIOS_PAGAMENTO_RETIRADA, MeioPagamentoRetirada } from '../../config/os-pagamento.config';

@Component({
  selector: 'app-os-situacao-modal',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="modal-backdrop" *ngIf="aberto" (click)="cancelar()">
      <div
        class="modal-box"
        [class.modal-box--cancelar]="kind === 'cancelar'"
        [class.modal-box--concluir]="kind === 'concluir'"
        role="dialog"
        aria-modal="true"
        [attr.aria-labelledby]="'os-sit-modal-titulo'"
        (click)="$event.stopPropagation()"
      >
        <div class="modal-header" [ngClass]="'modal-header--' + kind">
          <h3 id="os-sit-modal-titulo">{{ titulo }}</h3>
          <button type="button" class="modal-close" (click)="cancelar()" aria-label="Fechar">✕</button>
        </div>

        <div class="modal-body">
          <p class="modal-hint" *ngIf="osLabel || situacao">
            <span *ngIf="osLabel">{{ osLabel }}</span>
            <span *ngIf="osLabel && situacao"> · </span>
            <span *ngIf="situacao">Situação: <strong>{{ situacao }}</strong></span>
          </p>

          <ng-container [ngSwitch]="kind">
            <ng-container *ngSwitchCase="'cancelar'">
              <p class="modal-hint">
                Escolha a categoria e descreva o que ocorreu. As duas informações ficam registradas na OS.
              </p>
              <div class="form-group">
                <label for="os-sit-categoria">
                  Categoria <span class="campo-obrigatorio" aria-hidden="true">*</span>
                </label>
                <select id="os-sit-categoria" name="categoriaCancelamento" [(ngModel)]="categoria">
                  <option value="">Selecione</option>
                  <option *ngFor="let item of categorias" [value]="item.id">{{ item.nome }}</option>
                </select>
              </div>
              <div class="form-group">
                <label for="os-sit-motivo">
                  O que ocorreu <span class="campo-obrigatorio" aria-hidden="true">*</span>
                </label>
                <textarea
                  id="os-sit-motivo"
                  name="motivoCancelamento"
                  rows="4"
                  [(ngModel)]="motivo"
                  placeholder="Descreva o que aconteceu nesta OS"
                ></textarea>
                <p class="campo-erro" *ngIf="erro">{{ erro }}</p>
              </div>
            </ng-container>

            <ng-container *ngSwitchCase="'concluir'">
              <div class="modal-destaque modal-destaque--ok">
                <p>
                  Ao confirmar, a OS será marcada como <strong>Concluído</strong>
                  e a <strong>data de saída</strong> será registrada automaticamente.
                </p>
              </div>
              <p class="modal-hint">
                Confira se o serviço, as peças e o pagamento estão corretos antes de continuar.
              </p>
              <div class="form-group" *ngIf="!celularDaLoja">
                <label>
                  Como o cliente pagou na retirada
                  <span class="campo-obrigatorio" aria-hidden="true">*</span>
                </label>
                <label class="escolha" *ngFor="let meio of meiosPagamento">
                  <input type="radio" name="meioPagamento" [value]="meio.id" [(ngModel)]="meioPagamento" />
                  {{ meio.label }}
                </label>
              </div>
              <ng-container *ngIf="retornoAtivo">
                <div class="form-group">
                  <label>
                    O defeito era da peça que já tinha sido trocada?
                    <span class="campo-obrigatorio" aria-hidden="true">*</span>
                  </label>
                  <label class="escolha">
                    <input type="radio" name="pecaTrocada" value="sim" [(ngModel)]="pecaTrocada" />
                    Sim, é retorno dessa peça
                  </label>
                  <label class="escolha">
                    <input type="radio" name="pecaTrocada" value="nao" [(ngModel)]="pecaTrocada" />
                    Não, foi outra peça
                  </label>
                  <p class="campo-hint-inline" *ngIf="pecaTrocada === 'nao'">
                    A OS deixa de contar como retorno e o valor abaixo será cobrado.
                  </p>
                  <label for="os-sit-valor-retorno" *ngIf="pecaTrocada === 'nao'">
                    Novo valor a cobrar <span class="campo-obrigatorio" aria-hidden="true">*</span>
                  </label>
                  <input
                    *ngIf="pecaTrocada === 'nao'"
                    id="os-sit-valor-retorno"
                    type="number"
                    name="valorCobrado"
                    min="0.01"
                    step="0.01"
                    [(ngModel)]="valorCobrado"
                    placeholder="0,00"
                  />
                </div>
                <p class="modal-hint">
                  Revise o retorno. Altere a descrição ou confirme que ela está correta.
                </p>
                <div class="form-group">
                  <label for="os-sit-cat-retorno">
                    Categoria do retorno <span class="campo-obrigatorio" aria-hidden="true">*</span>
                  </label>
                  <select id="os-sit-cat-retorno" name="categoriaRetorno" [(ngModel)]="categoriaRetorno">
                    <option value="">Selecione</option>
                    <option *ngFor="let item of categoriasRetorno" [value]="item.id">{{ item.nome }}</option>
                  </select>
                </div>
                <div class="form-group">
                  <label for="os-sit-desc-retorno">
                    Descrição curta <span class="campo-obrigatorio" aria-hidden="true">*</span>
                  </label>
                  <textarea
                    id="os-sit-desc-retorno"
                    name="motivoRetorno"
                    rows="3"
                    [maxlength]="descricaoRetornoMax"
                    [(ngModel)]="motivoRetorno"
                    placeholder="Em poucas palavras, o que voltou"
                  ></textarea>
                  <p class="campo-hint-inline">{{ motivoRetorno.length }}/{{ descricaoRetornoMax }}</p>
                  <label class="escolha">
                    <input type="checkbox" name="descricaoRetornoConfirmada" [(ngModel)]="descricaoRetornoConfirmada" />
                    A descrição está correta
                  </label>
                </div>
              </ng-container>
              <div class="form-group" *ngIf="celularDaLoja">
                <label>
                  Este celular da loja ficou com problema permanente?
                  <span class="campo-obrigatorio" aria-hidden="true">*</span>
                </label>
                <label class="escolha">
                  <input type="radio" name="problemaPermanente" value="nao" [(ngModel)]="teveProblema" />
                  Não
                </label>
                <label class="escolha">
                  <input type="radio" name="problemaPermanente" value="sim" [(ngModel)]="teveProblema" />
                  Sim
                </label>
                <textarea
                  *ngIf="teveProblema === 'sim'"
                  name="alertaPermanente"
                  rows="3"
                  maxlength="400"
                  [(ngModel)]="alertaTexto"
                  placeholder="Ex.: Face ID sem conserto"
                ></textarea>
                <p class="campo-hint-inline" *ngIf="teveProblema === 'sim'">
                  Esse texto fica em destaque no estoque do aparelho.
                </p>
                <label for="os-sit-valor">
                  Valor da assistência técnica
                  <span class="campo-obrigatorio" aria-hidden="true">*</span>
                </label>
                <input
                  id="os-sit-valor"
                  type="number"
                  name="valorAssistencia"
                  min="0"
                  step="0.01"
                  [(ngModel)]="valorAssistencia"
                  placeholder="0,00"
                />
                <p class="campo-hint-inline">
                  Mão de obra da assistência. Não entra no custo de compra do aparelho.
                </p>
              </div>
              <p class="campo-erro" *ngIf="erro">{{ erro }}</p>
            </ng-container>

            <ng-container *ngSwitchCase="'prazo'">
              <p class="modal-hint">
                Informe em quantos dias a peça deve chegar. O prazo será calculado a partir de hoje.
              </p>
              <div class="form-group">
                <label for="os-sit-prazo">
                  Prazo (dias) <span class="campo-obrigatorio" aria-hidden="true">*</span>
                </label>
                <input
                  id="os-sit-prazo"
                  type="number"
                  name="prazoDias"
                  min="1"
                  step="1"
                  [(ngModel)]="prazoDias"
                  autofocus
                />
                <p class="campo-hint-inline">Sugestão padrão: {{ prazoDiasPadrao }} dias.</p>
                <p class="campo-erro" *ngIf="erro">{{ erro }}</p>
              </div>
            </ng-container>
          </ng-container>
        </div>

        <div class="modal-footer">
          <button type="button" (click)="cancelar()">Voltar</button>
          <button
            type="button"
            [class.btn-salvar]="kind !== 'cancelar'"
            [class.btn-perigo]="kind === 'cancelar'"
            (click)="confirmar()"
          >
            {{ textoConfirmar }}
          </button>
        </div>
      </div>
    </div>
  `,
  styles: `
    .modal-backdrop {
      position: fixed;
      inset: 0;
      background: rgba(15, 23, 42, 0.55);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 1210;
      padding: 16px;
    }
    .modal-box {
      width: 100%;
      max-width: 460px;
      background: #fff;
      border-radius: 12px;
      box-shadow: 0 20px 50px rgba(15, 23, 42, 0.28);
      overflow: hidden;
    }
    .modal-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 16px 20px;
      border-bottom: 1px solid #f1f5f9;
      background: #0d0d0d;
    }
    .modal-header--cancelar { background: #7f1d1d; }
    .modal-header--concluir { background: #14532d; }
    .modal-header--prazo { background: #0d0d0d; }
    .modal-header h3 {
      margin: 0;
      font-size: 15px;
      font-weight: 700;
      color: #fff;
    }
    .modal-close {
      background: transparent;
      border: none;
      color: rgba(255, 255, 255, 0.7);
      font-size: 18px;
      cursor: pointer;
      padding: 0 4px;
    }
    .modal-close:hover { color: #fff; }
    .modal-body { padding: 18px 20px; }
    .modal-hint {
      font-size: 13px;
      color: #64748b;
      margin: 0 0 14px;
      line-height: 1.45;
    }
    .modal-hint strong { color: #0f172a; font-weight: 600; }
    .modal-destaque {
      border-radius: 10px;
      padding: 12px 14px;
      margin: 0 0 14px;
      font-size: 13px;
      line-height: 1.5;
      color: #14532d;
      background: #f0fdf4;
      border: 1px solid #bbf7d0;
    }
    .modal-destaque p { margin: 0; }
    .form-group { margin: 0 0 14px; }
    .form-group:last-child { margin-bottom: 0; }
    .form-group label {
      display: block;
      font-size: 13px;
      font-weight: 600;
      color: #334155;
      margin-bottom: 6px;
    }
    .escolha {
      display: flex;
      align-items: center;
      gap: 8px;
      font-weight: 500;
      margin-bottom: 8px;
    }
    .campo-obrigatorio { color: #dc2626; }
    label[for="os-sit-valor"] { margin-top: 12px; }
    textarea, select, input[type="number"] {
      width: 100%;
      padding: 10px 12px;
      font-size: 14px;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      background: #fff;
      color: #0f172a;
      box-sizing: border-box;
      font-family: inherit;
      resize: vertical;
    }
    textarea:focus, select:focus, input[type="number"]:focus {
      outline: none;
      border-color: #2563eb;
      box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.15);
    }
    .campo-hint-inline {
      margin: 6px 0 0;
      font-size: 12px;
      color: #64748b;
    }
    .campo-erro {
      display: block;
      margin-top: 6px;
      font-size: 12px;
      color: #dc2626;
    }
    .modal-footer {
      padding: 12px 20px 16px;
      border-top: 1px solid #f1f5f9;
      display: flex;
      gap: 10px;
      justify-content: flex-end;
    }
    .modal-footer button {
      padding: 8px 18px;
      font-size: 13px;
      border-radius: 8px;
      border: 1px solid #e2e8f0;
      background: #f8fafc;
      color: #334155;
      cursor: pointer;
    }
    .modal-footer button:hover { background: #f1f5f9; }
    .btn-salvar {
      background: #16a34a !important;
      border-color: #16a34a !important;
      color: #fff !important;
    }
    .btn-salvar:hover { background: #15803d !important; }
    .btn-perigo {
      background: #dc2626 !important;
      border-color: #dc2626 !important;
      color: #fff !important;
    }
    .btn-perigo:hover { background: #b91c1c !important; }
  `,
})
export class OsSituacaoModal implements OnInit, OnDestroy {
  aberto = false;
  kind: 'cancelar' | 'concluir' | 'prazo' = 'concluir';
  osLabel = '';
  situacao = '';
  readonly categorias = CATEGORIAS_CANCELAMENTO_OS;
  readonly categoriasRetorno = CATEGORIAS_RETORNO_OS;
  readonly descricaoRetornoMax = DESCRICAO_RETORNO_MAX;
  categoria = '';
  motivo = '';
  retornoAtivo = false;
  categoriaRetorno = '';
  motivoRetorno = '';
  descricaoRetornoOriginal = '';
  descricaoRetornoConfirmada = false;
  pecaTrocada: '' | 'sim' | 'nao' = '';
  valorCobrado: number | null = null;
  celularDaLoja = false;
  readonly meiosPagamento = MEIOS_PAGAMENTO_RETIRADA;
  meioPagamento: MeioPagamentoRetirada | '' = '';
  teveProblema: '' | 'sim' | 'nao' = '';
  alertaTexto = '';
  valorAssistencia: number | null = null;
  prazoDias = PRAZO_AGUARDANDO_PECA_DIAS_PADRAO;
  prazoDiasPadrao = PRAZO_AGUARDANDO_PECA_DIAS_PADRAO;
  erro = '';

  private sub?: Subscription;

  constructor(private dialog: OsSituacaoDialogService) {}

  get titulo(): string {
    switch (this.kind) {
      case 'cancelar': return 'Cancelar ordem de serviço';
      case 'concluir': return 'Concluir ordem de serviço';
      case 'prazo': return 'Prazo da peça';
    }
  }

  get textoConfirmar(): string {
    switch (this.kind) {
      case 'cancelar': return 'Confirmar cancelamento';
      case 'concluir': return 'Concluir OS';
      case 'prazo': return 'Definir prazo';
    }
  }

  ngOnInit(): void {
    this.sub = this.dialog.requests$.subscribe((req) => this.abrir(req));
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.aberto) this.cancelar();
  }

  private abrir(req: OsSituacaoDialogRequest): void {
    this.kind = req.kind;
    this.osLabel = req.osLabel?.trim() || '';
    this.situacao = req.situacao?.trim() || '';
    this.categoria = req.categoriaAtual?.trim() || '';
    this.motivo = req.motivoAtual?.trim() || '';
    this.retornoAtivo = !!req.retorno;
    this.categoriaRetorno = req.retorno?.categoria?.trim() || '';
    this.motivoRetorno = req.retorno?.descricao?.trim() || '';
    this.descricaoRetornoOriginal = this.motivoRetorno;
    this.descricaoRetornoConfirmada = false;
    this.pecaTrocada = '';
    this.valorCobrado = null;
    this.celularDaLoja = !!req.celularDaLoja;
    this.meioPagamento = '';
    this.teveProblema = '';
    this.alertaTexto = '';
    this.valorAssistencia = null;
    this.prazoDiasPadrao = req.prazoDiasPadrao ?? PRAZO_AGUARDANDO_PECA_DIAS_PADRAO;
    this.prazoDias = this.prazoDiasPadrao;
    this.erro = '';
    this.aberto = true;
  }

  confirmar(): void {
    if (this.kind === 'cancelar') {
      const categoria = this.categoria.trim();
      const texto = this.motivo.trim();
      if (!this.categorias.some(item => item.id === categoria)) {
        this.erro = 'Selecione a categoria do cancelamento.';
        avisarErroUsuario(this.erro);
        return;
      }
      if (!texto) {
        this.erro = 'Descreva o que ocorreu no cancelamento.';
        avisarErroUsuario(this.erro);
        return;
      }
      this.aberto = false;
      this.dialog.complete({ kind: 'cancelar', categoria, motivo: texto });
      return;
    }

    if (this.kind === 'prazo') {
      const dias = Number(this.prazoDias);
      if (!Number.isFinite(dias) || dias < 1) {
        this.erro = 'Informe um prazo válido em dias (mínimo 1).';
        avisarErroUsuario(this.erro);
        return;
      }
      this.aberto = false;
      this.dialog.complete({
        kind: 'prazo',
        dataPrazoPeca: prazoPecaPadraoDatetimeLocal(Math.floor(dias)),
      });
      return;
    }

    const revisao = this.revisarRetorno();
    if (revisao === null) return;

    let meioPagamento: MeioPagamentoRetirada | undefined;
    if (!this.celularDaLoja) {
      if (this.meioPagamento !== 'dinheiro' && this.meioPagamento !== 'pix' && this.meioPagamento !== 'cartao') {
        this.erro = 'Informe como o cliente pagou na retirada.';
        avisarErroUsuario(this.erro);
        return;
      }
      meioPagamento = this.meioPagamento;
    }

    if (this.celularDaLoja) {
      if (this.teveProblema !== 'sim' && this.teveProblema !== 'nao') {
        this.erro = 'Informe se o celular ficou com algum problema permanente.';
        avisarErroUsuario(this.erro);
        return;
      }
      const texto = this.alertaTexto.trim();
      if (this.teveProblema === 'sim' && !texto) {
        this.erro = 'Descreva o problema permanente. Ele aparece no estoque.';
        avisarErroUsuario(this.erro);
        return;
      }
      const valor = Number(this.valorAssistencia);
      if (this.valorAssistencia === null || this.valorAssistencia === undefined || !Number.isFinite(valor) || valor < 0) {
        this.erro = 'Informe o valor da assistência técnica.';
        avisarErroUsuario(this.erro);
        return;
      }
      this.aberto = false;
      this.dialog.complete({
        kind: 'concluir',
        alertaPermanente: this.teveProblema === 'sim' ? texto : '',
        valorAssistencia: valor,
        meioPagamento,
        ...revisao,
      });
      return;
    }

    this.aberto = false;
    this.dialog.complete({ kind: 'concluir', meioPagamento, ...revisao });
  }

  private revisarRetorno(): {
    categoriaRetorno: string;
    motivoRetorno: string;
    retornoDaPecaTrocada: boolean;
    valorCobrado?: number;
  } | null | undefined {
    if (!this.retornoAtivo) return undefined;
    if (this.pecaTrocada !== 'sim' && this.pecaTrocada !== 'nao') {
      this.erro = 'Informe se o defeito era da peça que já tinha sido trocada.';
      avisarErroUsuario(this.erro);
      return null;
    }
    let valorCobrado: number | undefined;
    if (this.pecaTrocada === 'nao') {
      const valor = Number(this.valorCobrado);
      if (this.valorCobrado === null || !Number.isFinite(valor) || valor <= 0) {
        this.erro = 'Informe o novo valor a cobrar. Esta OS não será contada como retorno.';
        avisarErroUsuario(this.erro);
        return null;
      }
      valorCobrado = valor;
    }
    const categoria = this.categoriaRetorno.trim();
    const texto = this.motivoRetorno.trim();
    if (!this.categoriasRetorno.some(item => item.id === categoria)) {
      this.erro = 'Selecione a categoria do retorno.';
      avisarErroUsuario(this.erro);
      return null;
    }
    if (!texto) {
      this.erro = 'Descreva o retorno em poucas palavras.';
      avisarErroUsuario(this.erro);
      return null;
    }
    if (texto.length > this.descricaoRetornoMax) {
      this.erro = `A descrição do retorno deve ter no máximo ${this.descricaoRetornoMax} caracteres.`;
      avisarErroUsuario(this.erro);
      return null;
    }
    const mudou = texto !== this.descricaoRetornoOriginal;
    if (!mudou && !this.descricaoRetornoConfirmada) {
      this.erro = 'Edite a descrição do retorno ou confirme que ela está correta.';
      avisarErroUsuario(this.erro);
      return null;
    }
    return {
      categoriaRetorno: categoria,
      motivoRetorno: texto,
      retornoDaPecaTrocada: this.pecaTrocada === 'sim',
      valorCobrado,
    };
  }

  cancelar(): void {
    if (!this.aberto) return;
    this.aberto = false;
    this.dialog.complete(null);
  }
}
