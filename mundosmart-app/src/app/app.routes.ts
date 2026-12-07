import { Routes } from '@angular/router';
import { AppShell } from './layouts/app-shell/app-shell';
import { MobileShell } from './layouts/mobile-shell/mobile-shell';
import { Callback } from './pages/auth/callback/callback';
import { ClientesLista } from './pages/clientes/lista/lista';
import { ClientesForm } from './pages/clientes/form/form';
import { OrdensServicoLista } from './pages/ordens-servico/lista/lista';
import { OrdensServicoForm } from './pages/ordens-servico/form/form';
import { OrcamentosLista } from './pages/orcamentos/lista/lista';
import { OrcamentosForm } from './pages/orcamentos/form/form';
import { ModelosLista } from './pages/modelos/lista/lista';
import { ModelosForm } from './pages/modelos/form/form';
import { TecnicosLista } from './pages/tecnicos/lista/lista';
import { PecasLista } from './pages/pecas/lista/lista';
import { PecasForm } from './pages/pecas/form/form';
import { OsIntakeMobile } from './pages/ordens-servico/intake/intake';
import { AparelhoFotosCelularPage } from './pages/vendas-celulares/fotos-celular/fotos-celular';
import { OsHistoricoPage } from './pages/ordens-servico/historico/historico';
import { HistoricoAlteracoesPage } from './pages/historico-alteracoes/historico-alteracoes';
import { EstoquePage } from './pages/estoque/estoque';
import { LotesRetornoPage } from './pages/estoque/lotes-retorno/lotes-retorno';
import { AnaliseRetornoPage } from './pages/estoque/analise-retorno/analise-retorno';
import { LotesVencendoPage } from './pages/estoque/lotes-vencendo/lotes-vencendo';
import { RelatoriosEstoquePage } from './pages/estoque/relatorios/relatorios';
import { ComissoesPage } from './pages/comissoes/comissoes';
import { LoginPage } from './pages/login/login';
import { AlterarSenhaPage } from './pages/conta/alterar-senha';
import { UsuariosLista } from './pages/usuarios/lista';
import { CategoriasPecaLista } from './pages/categorias-peca/lista/lista';
import { ConsultaProdutosPage } from './pages/consulta-produtos/consulta-produtos';
import { ConsultaTelasPage } from './pages/consulta-telas/consulta-telas';
import { adminGuard, authGuard, guestGuard } from './guards/auth.guard';

export const routes: Routes = [
  {
    path: 'login',
    canActivate: [guestGuard],
    component: LoginPage,
  },
  {
    path: 'intake',
    component: MobileShell,
    children: [
      { path: ':token', component: OsIntakeMobile },
    ],
  },
  {
    path: 'aparelho-fotos',
    component: MobileShell,
    children: [
      { path: ':token', component: AparelhoFotosCelularPage },
    ],
  },
  {
    path: 'painel-tv',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./pages/ordens-servico/painel-tv/painel-tv').then(m => m.OrdensServicoPainelTv),
  },
  {
    path: '',
    component: AppShell,
    canActivate: [authGuard],
    children: [
      { path: '', redirectTo: 'ordens-servico', pathMatch: 'full' },
      { path: 'auth/callback', component: Callback },
      { path: 'conta/senha', component: AlterarSenhaPage },
      { path: 'usuarios', canActivate: [adminGuard], component: UsuariosLista },
      {
        path: 'ponto',
        canActivate: [adminGuard],
        loadComponent: () => import('./pages/ponto/ponto').then(m => m.PontoPage),
      },
      { path: 'clientes', component: ClientesLista },
      { path: 'clientes/novo', component: ClientesForm },
      { path: 'clientes/:id', component: ClientesForm },
      { path: 'modelos', component: ModelosLista },
      { path: 'modelos/novo', component: ModelosForm },
      { path: 'modelos/:id', component: ModelosForm },
      { path: 'tecnicos', canActivate: [adminGuard], component: TecnicosLista },
      { path: 'pecas', component: PecasLista },
      { path: 'pecas/novo', component: PecasForm },
      { path: 'pecas/:id', component: PecasForm },
      { path: 'categorias-peca', component: CategoriasPecaLista },
      /**
       * Rotas de OS aninhadas: evita que `ordens-servico` (prefix) ou `:id`
       * capturem `de-orcamento` / `nova`.
       */
      {
        path: 'ordens-servico',
        children: [
          { path: '', pathMatch: 'full', component: OrdensServicoLista },
          { path: 'nova', component: OrdensServicoForm },
          {
            path: 'de-orcamento/:orcamentoId',
            component: OrdensServicoForm,
            data: { deOrcamento: true },
          },
          { path: ':id/historico', component: OsHistoricoPage },
          { path: ':id/editar', component: OrdensServicoForm, data: { somenteLeitura: false } },
          { path: ':id', component: OrdensServicoForm, data: { somenteLeitura: true } },
        ],
      },
      {
        path: 'tarefas',
        loadComponent: () => import('./pages/tarefas/tarefas').then(m => m.TarefasPage),
        title: 'Tarefas',
      },
      { path: 'historico-alteracoes', canActivate: [adminGuard], component: HistoricoAlteracoesPage },
      { path: 'comissoes', pathMatch: 'full', redirectTo: 'comissoes/assistencia' },
      { path: 'comissoes/assistencia', canActivate: [adminGuard], component: ComissoesPage, title: 'Comissão da assistência' },
      {
        path: 'comissoes/loja',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./pages/comissoes/origem/origem').then(m => m.ComissaoOrigemPage),
        data: { origem: 'loja' },
        title: 'Comissão da loja',
      },
      {
        path: 'comissoes/smartphones',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./pages/comissoes/origem/origem').then(m => m.ComissaoOrigemPage),
        data: { origem: 'smartphones' },
        title: 'Comissão de smartphones',
      },
      {
        path: 'receitas',
        canActivate: [adminGuard],
        loadComponent: () => import('./pages/receitas/receitas').then(m => m.ReceitasPage),
        title: 'Receitas',
      },
      {
        path: 'custos-reinvestimento',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./pages/controle-custo/controle-custo').then(m => m.ControleCustoPage),
        title: 'Custos e reinvestimento',
      },
      { path: 'orcamentos', component: OrcamentosLista },
      { path: 'orcamentos/novo', component: OrcamentosForm },
      { path: 'orcamentos/:id', component: OrcamentosForm },
      { path: 'consulta-produtos', component: ConsultaProdutosPage },
      { path: 'consulta-telas', component: ConsultaTelasPage },
      {
        path: 'calculo-juros',
        loadComponent: () =>
          import('./pages/calculo-juros/calculo-juros').then(m => m.CalculoJurosPage),
      },
      {
        path: 'contratos',
        loadComponent: () =>
          import('./pages/contratos/contratos').then(m => m.ContratosPage),
      },
      {
        path: 'paymobi/cobranca',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./pages/paymobi/cobranca/cobranca').then(m => m.PaymobiCobrancaPage),
        title: 'Gerenciamento de cobrança',
      },
      {
        path: 'paymobi',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./pages/paymobi/paymobi').then(m => m.PaymobiPage),
      },
      {
        path: 'vendas-celulares/payjoy',
        loadComponent: () =>
          import('./pages/vendas-celulares/payjoy/payjoy').then(m => m.VendasPayjoyPage),
        title: 'Vendas Payjoy',
      },
      {
        path: 'vendas-celulares/iniciar-paymobi',
        loadComponent: () =>
          import('./pages/vendas-celulares/iniciar-paymobi/iniciar-paymobi').then(
            m => m.IniciarVendaPaymobiPage,
          ),
      },
      {
        path: 'vendas-celulares/precificar',
        redirectTo: 'vendas-celulares/custos',
        pathMatch: 'full',
      },
      {
        path: 'vendas-celulares/precos',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./pages/vendas-celulares/precos/precos').then(m => m.PrecosAparelhoPage),
        title: 'Cadastro de preço',
      },
      {
        path: 'vendas-celulares/custos',
        loadComponent: () =>
          import('./pages/vendas-celulares/custos/custos').then(m => m.CustosCompraPage),
        title: 'Custos da compra',
      },
      {
        path: 'vendas-celulares/compra',
        loadComponent: () =>
          import('./pages/vendas-celulares/loja/loja').then(m => m.AparelhosLojaPage),
        title: 'Compra',
        data: { tela: 'compra' },
      },
      {
        path: 'vendas-celulares/venda',
        loadComponent: () =>
          import('./pages/vendas-celulares/loja/loja').then(m => m.AparelhosLojaPage),
        title: 'Venda',
        data: { tela: 'venda' },
      },
      {
        path: 'vendas-celulares/troca',
        loadComponent: () =>
          import('./pages/vendas-celulares/loja/loja').then(m => m.AparelhosLojaPage),
        title: 'Troca',
        data: { tela: 'troca' },
      },
      {
        path: 'vendas-celulares/follow-up',
        loadComponent: () =>
          import('./pages/vendas-celulares/follow-up/follow-up').then(m => m.FollowUpCelularesPage),
        title: 'Follow-up de celulares',
      },
      {
        path: 'vendas-celulares/estoque',
        loadComponent: () =>
          import('./pages/vendas-celulares/loja/loja').then(m => m.AparelhosLojaPage),
        title: 'Estoque',
        data: { tela: 'estoque' },
      },
      {
        path: 'vendas-celulares/transacoes',
        loadComponent: () =>
          import('./pages/vendas-celulares/loja/loja').then(m => m.AparelhosLojaPage),
        title: 'Transações',
        data: { tela: 'transacoes' },
      },
      { path: 'vendas-celulares/movimentos', redirectTo: '/vendas-celulares/transacoes', pathMatch: 'full' },
      { path: 'vendas-celulares/cadeia', redirectTo: '/vendas-celulares/transacoes', pathMatch: 'full' },
      {
        path: 'vendas-celulares/loja/financeiro',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./pages/vendas-celulares/loja/loja').then(m => m.AparelhosLojaPage),
        title: 'Caixa e estoque',
        data: { financeiro: true },
      },
      {
        path: 'vendas-celulares/loja',
        redirectTo: '/vendas-celulares/estoque',
        pathMatch: 'full',
      },
      {
        path: 'vendas-celulares/consultar-desconto',
        loadComponent: () =>
          import('./pages/vendas-celulares/consultar-desconto/consultar-desconto').then(
            m => m.ConsultarClienteDescontoPage,
          ),
        title: 'Consultar Cliente Desconto',
      },
      {
        path: 'estoque/inventario',
        loadComponent: () =>
          import('./pages/estoque/inventario/inventario').then(m => m.InventarioPage),
        title: 'Inventário',
      },
      { path: 'estoque', component: EstoquePage },
      { path: 'estoque/lotes-retorno', component: LotesRetornoPage },
      { path: 'estoque/analise-retorno', component: AnaliseRetornoPage },
      { path: 'estoque/relatorios', component: RelatoriosEstoquePage, title: 'Relatórios de estoque' },
      { path: 'estoque/lotes-vencendo', component: LotesVencendoPage },
      {
        path: 'configuracoes/impressao-os',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./pages/configuracoes/impressao-os/impressao-os').then(m => m.ConfigImpressaoOsPage),
      },
      {
        path: 'configuracoes/acrescimo-estoque',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./pages/configuracoes/acrescimo-estoque/acrescimo-estoque').then(m => m.ConfigAcrescimoEstoquePage),
      },
      {
        path: 'configuracoes/paymobi',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./pages/configuracoes/paymobi/paymobi').then(m => m.ConfigPaymobiPage),
      },
      {
        path: 'configuracoes/bling',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./pages/configuracoes/bling/bling').then(m => m.ConfigBlingPage),
      },
    ],
  },
];
