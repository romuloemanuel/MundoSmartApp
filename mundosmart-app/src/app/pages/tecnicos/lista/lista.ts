import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { forkJoin, Observable, of } from 'rxjs';
import { TecnicosService, Tecnico } from '../../../services/tecnicos';
import { UsuariosService } from '../../../services/usuarios';
import { AppUsuario } from '../../../services/app-auth';
import { GridAcao } from '../../../components/grid-acao/grid-acao';
import { avisarErroUsuario } from '../../../services/user-feedback.service';

@Component({
  selector: 'app-tecnicos-lista',
  standalone: true,
  imports: [CommonModule, FormsModule, GridAcao],
  templateUrl: './lista.html',
})
export class TecnicosLista implements OnInit {
  tecnicos: Tecnico[] = [];
  usuarios: AppUsuario[] = [];
  carregando = false;
  salvando = false;
  erro = '';
  novoNome = '';
  novoUsuarioId = '';
  editandoId?: string;
  editNome = '';
  editAtivo = true;
  editUsuarioId = '';

  constructor(
    private service: TecnicosService,
    private usuariosService: UsuariosService,
  ) {}

  ngOnInit(): void {
    this.carregar();
  }

  carregar(): void {
    this.carregando = true;
    this.erro = '';
    forkJoin({
      tecnicos: this.service.listar(),
      usuarios: this.usuariosService.listar(),
    }).subscribe({
      next: ({ tecnicos, usuarios }) => {
        this.tecnicos = tecnicos.filter(t => !t.apenasTarefas);
        this.usuarios = usuarios ?? [];
        this.carregando = false;
      },
      error: () => {
        this.erro = 'Erro ao carregar técnicos.';
        this.carregando = false;
      },
    });
  }

  usuarioDoTecnico(tecnicoId?: string): AppUsuario | undefined {
    if (!tecnicoId) return undefined;
    return this.usuarios.find(u => u.tecnicoId === tecnicoId);
  }

  rotuloUsuario(usuario?: AppUsuario | null, tecnicoId?: string): string {
    if (!usuario) return '—';
    const base = `${usuario.nome} (${usuario.usuario})`;
    if (!usuario.tecnicoId || usuario.tecnicoId === tecnicoId) return base;
    const outro = this.tecnicos.find(t => t.id === usuario.tecnicoId)?.nome;
    return outro ? `${base} — hoje é ${outro}` : base;
  }

  adicionar(): void {
    const nome = this.novoNome.trim();
    if (!nome) {
      this.erro = 'Informe o nome do técnico.';
      avisarErroUsuario(this.erro);
      return;
    }
    this.salvando = true;
    this.erro = '';
    this.service.criar(nome).subscribe({
      next: criado => {
        const seguir: Observable<unknown> = criado.id && this.novoUsuarioId
          ? this.vincular(criado.id, this.novoUsuarioId)
          : of(null);
        seguir.subscribe({
          next: () => {
            this.novoNome = '';
            this.novoUsuarioId = '';
            this.salvando = false;
            this.carregar();
          },
          error: () => {
            this.erro = 'Técnico criado, mas o usuário não foi atrelado.';
            this.salvando = false;
            this.carregar();
          },
        });
      },
      error: (err) => {
        this.erro = err?.error?.erro ?? 'Erro ao cadastrar técnico.';
        this.salvando = false;
      },
    });
  }

  iniciarEdicao(t: Tecnico): void {
    this.editandoId = t.id;
    this.editNome = t.nome;
    this.editAtivo = t.ativo;
    this.editUsuarioId = this.usuarioDoTecnico(t.id)?.id || '';
  }

  cancelarEdicao(): void {
    this.editandoId = undefined;
  }

  salvarEdicao(): void {
    if (!this.editandoId) return;
    const nome = this.editNome.trim();
    if (!nome) {
      this.erro = 'Informe o nome do técnico.';
      avisarErroUsuario(this.erro);
      return;
    }
    this.salvando = true;
    this.erro = '';
    const tecnicoId = this.editandoId;
    const usuarioId = this.editUsuarioId;
    this.service.atualizar(tecnicoId, nome, this.editAtivo).subscribe({
      next: () => {
        this.vincular(tecnicoId, usuarioId).subscribe({
          next: () => {
            this.editandoId = undefined;
            this.salvando = false;
            this.carregar();
          },
          error: () => {
            this.erro = 'O nome foi salvo, mas o usuário não foi atrelado.';
            this.salvando = false;
          },
        });
      },
      error: (err) => {
        this.erro = err?.error?.erro ?? 'Erro ao atualizar técnico.';
        this.salvando = false;
      },
    });
  }

  private vincular(tecnicoId: string, usuarioId: string): Observable<unknown> {
    const atual = this.usuarioDoTecnico(tecnicoId);
    const escolhido = this.usuarios.find(u => u.id === usuarioId);
    const pedidos = [];
    if (atual && atual.id !== usuarioId) pedidos.push(this.gravarVinculo(atual, null));
    if (escolhido && escolhido.tecnicoId !== tecnicoId) pedidos.push(this.gravarVinculo(escolhido, tecnicoId));
    return pedidos.length ? forkJoin(pedidos) : of(null);
  }

  private gravarVinculo(usuario: AppUsuario, tecnicoId: string | null) {
    return this.usuariosService.atualizar(usuario.id, {
      nome: usuario.nome,
      role: usuario.role,
      tecnicoId,
      lojaOrigem: usuario.lojaOrigem ?? null,
      ativo: usuario.ativo,
    });
  }

  excluir(t: Tecnico): void {
    if (!t.id) return;
    if (!confirm(`Excluir o técnico "${t.nome}"?`)) return;
    this.service.excluir(t.id).subscribe({
      next: () => this.carregar(),
      error: () => (this.erro = 'Erro ao excluir técnico.'),
    });
  }
}
