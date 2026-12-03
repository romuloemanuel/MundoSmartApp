import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  PontoEspelho,
  PontoEspelhoColaborador,
  PontoEspelhoDia,
  PontoService,
} from '../../services/ponto.service';

const MESES = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
];

@Component({
  selector: 'app-ponto-espelho',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <section class="card">
      <h2>Horas por colaborador</h2>
      <p class="hint">{{ espelho?.regra || regraPadrao }}</p>
      <p class="hint">
        Com almoço: (almoço − entrada) + (saída − volta). Sem almoço marcado, entra o tempo inteiro entre entrada e saída.
        Exemplo de dia comum: 08:00–12:00 + 13:00–17:00 = 8h00.
        Carnaval não entra: a Câmara de Mococa não o lista como feriado. Corpus Christi entra, é municipal.
      </p>

      <div class="barra">
        <button type="button" (click)="mudarMes(-1)" [disabled]="carregando">Mês anterior</button>
        <strong>{{ rotuloMes }}</strong>
        <button type="button" (click)="mudarMes(1)" [disabled]="carregando">Próximo mês</button>
        <label>
          Colaborador
          <select [(ngModel)]="usuarioId" name="colaborador">
            <option value="">Todos</option>
            <option *ngFor="let c of espelho?.colaboradores" [value]="c.usuarioId">{{ c.nome }}</option>
          </select>
        </label>
      </div>

      <p class="erro" *ngIf="erro">{{ erro }}</p>
      <p class="hint" *ngIf="carregando">Carregando o mês…</p>

      <div class="feriados" *ngIf="espelho">
        <span class="chip vazio" *ngIf="!espelho.feriados.length">Nenhum feriado neste mês.</span>
        <span class="chip" *ngFor="let f of espelho.feriados" [ngClass]="f.esfera">
          {{ f.dia | date:'dd/MM':'UTC' }} · {{ f.nome }} · {{ esfera(f.esfera) }}
        </span>
      </div>

      <table class="grid resumo" *ngIf="espelho?.colaboradores?.length">
        <thead>
          <tr>
            <th>Colaborador</th>
            <th>Batidas</th>
            <th>Em dia útil</th>
            <th>Previstas</th>
            <th>Saldo</th>
            <th>Em feriado</th>
            <th>Fim de semana</th>
          </tr>
        </thead>
        <tbody>
          <tr
            *ngFor="let c of espelho?.colaboradores"
            [class.sel]="c.usuarioId === usuarioId"
            (click)="usuarioId = c.usuarioId"
          >
            <td>{{ c.nome }}</td>
            <td>{{ horas(c.minutosTrabalhados) }}</td>
            <td>{{ horas(c.minutosDiaUtil) }}</td>
            <td>{{ horas(c.minutosPrevistos) }}</td>
            <td [class.neg]="c.minutosSaldo < 0" [class.pos]="c.minutosSaldo > 0">{{ horas(c.minutosSaldo, true) }}</td>
            <td>{{ horas(c.minutosFeriado) }}</td>
            <td>{{ horas(c.minutosFimDeSemana) }}</td>
          </tr>
        </tbody>
      </table>
      <p class="hint" *ngIf="espelho && !espelho.colaboradores.length">Nenhum colaborador ativo.</p>

      <div *ngIf="pessoa as p">
        <h3>{{ p.nome }}</h3>
        <div class="totais">
          <div><span>Batidas</span><strong>{{ horas(p.minutosTrabalhados) }}</strong></div>
          <div><span>Dia útil</span><strong>{{ horas(p.minutosDiaUtil) }}</strong></div>
          <div><span>Previstas</span><strong>{{ horas(p.minutosPrevistos) }}</strong></div>
          <div><span>Saldo</span><strong [class.neg]="p.minutosSaldo < 0" [class.pos]="p.minutosSaldo > 0">{{ horas(p.minutosSaldo, true) }}</strong></div>
          <div><span>Feriado</span><strong>{{ horas(p.minutosFeriado) }}</strong></div>
          <div><span>Fim de semana</span><strong>{{ horas(p.minutosFimDeSemana) }}</strong></div>
        </div>

        <div class="tabela">
          <table class="grid dias">
            <thead>
              <tr>
                <th>Dia</th>
                <th>Batidas</th>
                <th>Conta</th>
                <th>Trabalhadas</th>
                <th>Previstas</th>
                <th>Saldo</th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let d of p.dias" [class]="classeDia(d)">
                <td>
                  {{ d.dia | date:'dd/MM':'UTC' }} {{ d.semana }}
                  <div class="tag" *ngIf="d.feriadoNome">{{ d.feriadoNome }} · {{ esfera(d.feriadoEsfera) }}</div>
                  <div class="tag" *ngIf="d.emAberto">em aberto</div>
                </td>
                <td>
                  <div *ngFor="let b of d.batidas">
                    {{ tipo(b.tipo) }} {{ b.horario | date:'HH:mm':'UTC' }}
                    <em *ngIf="b.semGps">sem GPS</em>
                    <em *ngIf="!b.semGps && b.foraDaLoja">longe</em>
                  </div>
                  <span *ngIf="!d.batidas.length">—</span>
                  <div class="obs" *ngIf="d.observacao">{{ d.observacao }}</div>
                </td>
                <td>{{ d.conta || '—' }}</td>
                <td>{{ horas(d.minutosTrabalhados) }}</td>
                <td>{{ horas(d.minutosPrevistos) }}</td>
                <td [class.neg]="(d.minutosSaldo || 0) < 0" [class.pos]="(d.minutosSaldo || 0) > 0">
                  {{ d.minutosSaldo == null ? '—' : horas(d.minutosSaldo, true) }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
      <p class="hint" *ngIf="espelho && !usuarioId">Escolha um colaborador para ver o dia a dia.</p>
    </section>
  `,
  styles: [`
    .card { background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 16px; margin-top: 16px; }
    h2 { margin: 0 0 8px; font-size: 15px; }
    h3 { margin: 18px 0 8px; font-size: 15px; }
    .hint { font-size: 13px; color: #64748b; margin: 0 0 8px; }
    .erro { color: #b91c1c; }
    .barra { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; margin: 12px 0; }
    .barra label { display: flex; align-items: center; gap: 8px; font-size: 13px; font-weight: 600; }
    .barra select { padding: 8px 10px; border: 1px solid #cbd5e1; border-radius: 8px; }
    button { border: 1px solid #e2e8f0; background: #f8fafc; border-radius: 8px; padding: 8px 12px; cursor: pointer; font-size: 13px; }
    button:disabled { opacity: 0.45; cursor: not-allowed; }
    .feriados { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 12px; }
    .chip { font-size: 12px; border-radius: 999px; padding: 3px 10px; background: #f1f5f9; }
    .chip.nacional { background: #dbeafe; color: #1e3a8a; }
    .chip.estadual { background: #ede9fe; color: #5b21b6; }
    .chip.municipal { background: #fef3c7; color: #92400e; }
    .grid { width: 100%; border-collapse: collapse; }
    th, td { padding: 8px 10px; border-bottom: 1px solid #e2e8f0; text-align: left; font-size: 13px; vertical-align: top; }
    .resumo tbody tr { cursor: pointer; }
    tr.sel { background: #f8fafc; }
    .totais { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 8px; }
    .totais div { border: 1px solid #e2e8f0; border-radius: 10px; padding: 8px 10px; }
    .totais span { display: block; font-size: 11px; color: #64748b; }
    .totais strong { font-size: 16px; }
    .tabela { overflow-x: auto; }
    tr.feriado { background: #fffbeb; }
    tr.fim { background: #f8fafc; }
    tr.falta { background: #fef2f2; }
    tr.aberto { background: #eff6ff; }
    .tag { font-size: 11px; color: #92400e; margin-top: 2px; }
    .obs { font-size: 11px; color: #64748b; margin-top: 4px; }
    em { font-style: normal; font-size: 11px; color: #b45309; margin-left: 4px; }
    .neg { color: #b91c1c; }
    .pos { color: #047857; }
    @media (max-width: 800px) {
      .totais { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }
  `],
})
export class PontoEspelhoPainel implements OnInit {
  readonly regraPadrao =
    'Segunda a sexta, fora de feriado, a jornada é de 8h. Sábado, domingo e feriado entram com 0h.';

  espelho: PontoEspelho | null = null;
  usuarioId = '';
  ano = new Date().getFullYear();
  mes = new Date().getMonth() + 1;
  carregando = false;
  erro = '';
  private pedido = 0;

  constructor(private ponto: PontoService) {}

  ngOnInit(): void {
    this.carregar();
  }

  get rotuloMes(): string {
    return `${MESES[this.mes - 1]} de ${this.ano}`;
  }

  get pessoa(): PontoEspelhoColaborador | null {
    return this.espelho?.colaboradores.find(c => c.usuarioId === this.usuarioId) ?? null;
  }

  mudarMes(delta: number): void {
    const data = new Date(this.ano, this.mes - 1 + delta, 1);
    this.ano = data.getFullYear();
    this.mes = data.getMonth() + 1;
    this.carregar();
  }

  carregar(): void {
    const pedido = ++this.pedido;
    this.carregando = true;
    this.erro = '';
    this.ponto.espelho(this.ano, this.mes).subscribe({
      next: e => {
        if (pedido !== this.pedido) return;
        this.espelho = e;
        this.carregando = false;
        if (this.usuarioId && !e.colaboradores.some(c => c.usuarioId === this.usuarioId)) {
          this.usuarioId = '';
        }
      },
      error: err => {
        if (pedido !== this.pedido) return;
        this.carregando = false;
        this.erro = err?.error?.erro || 'Não foi possível calcular as horas.';
      },
    });
  }

  horas(minutos: number, sinal = false): string {
    const neg = minutos < 0;
    const abs = Math.abs(minutos);
    const h = Math.floor(abs / 60);
    const m = abs % 60;
    const texto = `${h}h${m.toString().padStart(2, '0')}`;
    if (!sinal || minutos === 0) return neg ? `-${texto}` : texto;
    return `${neg ? '-' : '+'}${texto}`;
  }

  esfera(esfera?: string | null): string {
    if (esfera === 'nacional') return 'nacional';
    if (esfera === 'estadual') return 'São Paulo';
    if (esfera === 'municipal') return 'Mococa';
    return esfera || '';
  }

  tipo(tipo: string): string {
    switch (tipo) {
      case 'entrada': return 'Entrada';
      case 'almoco': return 'Almoço';
      case 'volta': return 'Volta';
      case 'saida': return 'Saída';
      default: return tipo;
    }
  }

  classeDia(d: PontoEspelhoDia): string {
    if (d.emAberto) return 'aberto';
    if (d.tipoDia === 'feriado') return 'feriado';
    if (d.tipoDia === 'fimDeSemana') return 'fim';
    if ((d.minutosSaldo ?? 0) < 0 && d.minutosTrabalhados === 0) return 'falta';
    return '';
  }
}
