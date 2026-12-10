using MundoSmart.BlingAssistencia.API.Models;
using MundoSmart.BlingAssistencia.API.Models.Bling;
using MundoSmart.BlingAssistencia.API.Models.Mongo;
using MundoSmart.BlingAssistencia.API.Repositories;
using MundoSmart.BlingAssistencia.API.Config;
using JustificativaAtrasoLocalItem = MundoSmart.BlingAssistencia.API.Models.Mongo.JustificativaAtrasoItem;

namespace MundoSmart.BlingAssistencia.API.Services;

/// <summary>
/// Bypass local — persiste tudo no MongoDB sem chamar a API do Bling (produção).
/// </summary>
public class BlingAuthServiceLocalBypass : IBlingAuthService
{
    private BlingTokenResponse? _token;

    private static BlingTokenResponse TokenLocal() => new()
    {
        AccessToken = "local-bypass-token",
        RefreshToken = "local-bypass-refresh",
        ExpiresIn = 86400,
        TokenType = "Bearer",
        ExpiresAt = DateTime.UtcNow.AddDays(1)
    };

    public string GetAuthorizationUrl() =>
        "http://localhost:4200?modo=local-bypass";

    public Task<BlingTokenResponse> ExchangeCodeAsync(string code) =>
        Task.FromResult(_token ??= TokenLocal());

    public Task<BlingTokenResponse> RefreshTokenAsync(string refreshToken) =>
        Task.FromResult(_token ??= TokenLocal());

    public BlingTokenResponse? GetCurrentToken() => _token;

    public Task GarantirTokenAsync(CancellationToken cancellationToken = default) => Task.CompletedTask;

    public void SetToken(BlingTokenResponse token) => _token = token;
}

public class BlingClienteServiceLocalBypass : IBlingClienteService
{
    private readonly IClienteLocalRepository _localRepo;
    private readonly IDevSequenceRepository _sequences;
    private readonly IClienteConsultaService _consulta;

    public BlingClienteServiceLocalBypass(
        IClienteLocalRepository localRepo,
        IDevSequenceRepository sequences,
        IClienteConsultaService consulta)
    {
        _localRepo = localRepo;
        _sequences = sequences;
        _consulta = consulta;
    }

    public Task<List<BlingContato>> ListarAsync(string? nome = null) =>
        _consulta.ListarAsync(nome);

    public async Task<BlingContato> ObterAsync(long id)
    {
        var local = await _localRepo.ObterPorBlingIdAsync(id)
            ?? throw new KeyNotFoundException($"Contato {id} não encontrado.");
        return BlingLocalMappings.ParaContato(local);
    }

    public async Task<BlingContato> CriarAsync(BlingContato contato)
    {
        await ValidarDuplicidadesAsync(contato);

        var id = await _sequences.ProximoAsync("cliente");
        var local = BlingLocalMappings.DeContato(contato, id);
        await _localRepo.SalvarAsync(local);
        return BlingLocalMappings.ParaContato(local);
    }

    public async Task<BlingContato> AtualizarAsync(long id, BlingContato contato)
    {
        await ValidarDuplicidadesAsync(contato, excluirId: id);

        var existente = await _localRepo.ObterPorBlingIdAsync(id)
            ?? throw new KeyNotFoundException($"Contato {id} não encontrado.");

        var local = BlingLocalMappings.DeContato(contato, id, existente);
        await _localRepo.SalvarAsync(local);
        return BlingLocalMappings.ParaContato(local);
    }

    public async Task<bool> CpfCnpjExisteAsync(string cpfCnpj, long? excluirId = null)
    {
        var r = await VerificarCpfCnpjAsync(cpfCnpj, excluirId);
        return r.Existe;
    }

    public async Task<ClienteDuplicadoVerificacao> VerificarCpfCnpjAsync(string cpfCnpj, long? excluirId = null)
    {
        var encontrado = await _localRepo.ObterPorCpfCnpjAsync(cpfCnpj, excluirId);
        return ClienteDuplicidadeHelper.Para(encontrado);
    }

    public async Task<ClienteDuplicadoVerificacao> VerificarTelefoneAsync(string telefone, long? excluirId = null)
    {
        var encontrado = await _localRepo.ObterPorTelefoneAsync(telefone, excluirId);
        return ClienteDuplicidadeHelper.Para(encontrado);
    }

    public async Task<ContatoAltSugestao> SugerirContatoAltAsync(string telefone)
    {
        var hit = await _localRepo.SugerirContatoAltPorTelefoneAsync(telefone);
        if (hit is null) return ClienteDuplicidadeHelper.SugestaoVazia;
        var (nome, clienteId, eCliente) = hit.Value;
        return ClienteDuplicidadeHelper.ParaSugestaoAlt(nome, clienteId, eCliente);
    }

    private async Task ValidarDuplicidadesAsync(BlingContato contato, long? excluirId = null)
    {
        if (!string.IsNullOrWhiteSpace(contato.CpfCnpj))
        {
            var cpf = await VerificarCpfCnpjAsync(contato.CpfCnpj, excluirId);
            if (cpf.Existe)
            {
                var quem = string.IsNullOrWhiteSpace(cpf.ClienteNome) ? "" : $" ({cpf.ClienteNome})";
                throw new InvalidOperationException($"Já existe um cliente cadastrado com o CPF/CNPJ informado{quem}.");
            }
        }

        foreach (var tel in ClienteDuplicidadeHelper.ColetarTelefones(contato).Distinct())
        {
            var dup = await VerificarTelefoneAsync(tel, excluirId);
            if (dup.Existe)
            {
                var quem = string.IsNullOrWhiteSpace(dup.ClienteNome) ? "outro cliente" : dup.ClienteNome;
                throw new InvalidOperationException($"Telefone já cadastrado para {quem}.");
            }
        }
    }
}

public class BlingOrdemServicoServiceLocalBypass : IBlingOrdemServicoService
{
    private readonly IOsLocalRepository _localRepo;
    private readonly IDevSequenceRepository _sequences;
    private readonly IOsEstoqueBaixaService _osEstoque;
    private readonly IOsHistoricoService _historico;

    public BlingOrdemServicoServiceLocalBypass(
        IOsLocalRepository localRepo,
        IDevSequenceRepository sequences,
        IOsEstoqueBaixaService osEstoque,
        IOsHistoricoService historico)
    {
        _localRepo = localRepo;
        _sequences = sequences;
        _osEstoque = osEstoque;
        _historico = historico;
    }

    public async Task<OsListaPaginada<BlingOrdemServico>> ListarAsync(OsListarFiltros? filtros = null)
    {
        var paginado = await _localRepo.ListarParaListaAsync(filtros);
        var itens = paginado.Itens.Select(BlingLocalMappings.ParaOrdemServicoLista).ToList();

        var total = paginado.Total;
        // Rede de segurança: filtro padrão nunca devolve Concluído, Cancelado, placa ou celular da loja.
        if (OsSituacaoHelper.EhFiltroExcetoRetirada(filtros?.Situacao)
            || OsSituacaoHelper.EhFiltroExcetoFinalizadas(filtros?.Situacao))
        {
            var antes = itens.Count;
            itens = OsSituacaoHelper.EhFiltroExcetoRetirada(filtros?.Situacao)
                ? itens.Where(o => !OsSituacaoHelper.EhForaFiltroSemRetirada(o.Situacao)).ToList()
                : itens.Where(o => !OsSituacaoHelper.EhForaFiltroPadrao(o.Situacao)).ToList();
            var removidos = antes - itens.Count;
            if (removidos > 0)
                total = Math.Max(0, total - removidos);
        }

        return new OsListaPaginada<BlingOrdemServico>
        {
            Itens = itens,
            Total = total,
            Pagina = paginado.Pagina,
            TamanhoPagina = paginado.TamanhoPagina,
        };
    }

    public async Task<BlingOrdemServico> ObterAsync(long id)
    {
        var local = await _localRepo.ObterPorBlingIdAsync(id)
            ?? throw new KeyNotFoundException($"Ordem de Serviço {id} não encontrada.");

        if (local.ExcluidoEm.HasValue)
            throw new KeyNotFoundException($"Ordem de Serviço {id} foi excluída.");

        if (OsSituacaoHelper.EhConcluida(local.Situacao)
            && (!OsSituacaoHelper.DataUtilValida(local.DataSaida) || !OsSituacaoHelper.DataUtilValida(local.DataConclusao)))
        {
            OsSituacaoHelper.AplicarDatasPorSituacao(local, local.Situacao);
            await _localRepo.SalvarAsync(local);
        }

        return BlingLocalMappings.ParaOrdemServico(local);
    }

    public async Task<BlingOrdemServico> CriarAsync(BlingOrdemServico os)
    {
        ValidarRetorno(os);
        var id = await _sequences.ProximoAsync("os", 1);
        var local = BlingLocalMappings.DeOrdemServico(os);
        local.BlingId = id;
        local.OsNumero ??= id.ToString();
        if (string.IsNullOrWhiteSpace(local.Situacao))
            local.Situacao = OsSituacaoHelper.SituacaoPadraoPorLoja(local.LojaOrigem);
        if (OsSituacaoHelper.EhReparoAvancadoPlaca(local.Situacao))
            local.TecnicoNome = OsSituacaoHelper.ResolverTecnico(local.Situacao, local.TecnicoNome);
        local.DataEntrada ??= HorarioBrasil.Agora;
        local.Data ??= local.DataEntrada;
        OsSituacaoHelper.AplicarDatasPorSituacao(local, null);
        await _osEstoque.AplicarBaixasAsync(local);
        await _localRepo.SalvarAsync(local);
        await _historico.RegistrarAsync(local, OsHistoricoAcoes.Criar);
        return BlingLocalMappings.ParaOrdemServico(local);
    }

    public async Task<BlingOrdemServico> AtualizarAsync(long id, BlingOrdemServico os)
    {
        ValidarRetorno(os);
        var existente = await _localRepo.ObterPorBlingIdAsync(id)
            ?? throw new KeyNotFoundException($"Ordem de Serviço {id} não encontrada.");
        if (existente.ExcluidoEm.HasValue)
            throw new KeyNotFoundException($"Ordem de Serviço {id} foi excluída.");

        // DeOrdemServico reutiliza `existente` e sobrescreve Itens — snapshot antes do mapeamento
        // para o estorno conseguir comparar peça removida/reduzida.
        var osAnterior = ClonarOsParaComparacaoEstoque(existente);
        var situacaoAnterior = existente.Situacao;
        var local = BlingLocalMappings.DeOrdemServico(os, existente);
        local.BlingId = id;
        local.MongoId = existente.MongoId;
        local.CriadoEm = existente.CriadoEm;
        if (OsSituacaoHelper.EhReparoAvancadoPlaca(local.Situacao))
            local.TecnicoNome = OsSituacaoHelper.ResolverTecnico(local.Situacao, local.TecnicoNome);
        // Mobile pode ter anexado fotos enquanto a OS era editada no balcão.
        var fresco = await _localRepo.ObterPorBlingIdAsync(id);
        local.FotosAparelho = fresco?.FotosAparelho?.ToList()
            ?? existente.FotosAparelho?.ToList()
            ?? [];
        local.IntakeToken = fresco?.IntakeToken ?? existente.IntakeToken;
        local.IntakeTokenExpiraEm = fresco?.IntakeTokenExpiraEm ?? existente.IntakeTokenExpiraEm;
        OsSituacaoHelper.AplicarDatasPorSituacao(local, situacaoAnterior);
        await _osEstoque.AplicarBaixasAsync(local, osAnterior);
        // Último merge antes do ReplaceOne: foto/token do celular podem ter entrado durante baixas.
        var frescoFinal = await _localRepo.ObterPorBlingIdAsync(id);
        if (frescoFinal is not null)
        {
            local.FotosAparelho = frescoFinal.FotosAparelho?.ToList() ?? [];
            local.IntakeToken = frescoFinal.IntakeToken;
            local.IntakeTokenExpiraEm = frescoFinal.IntakeTokenExpiraEm;
            // Senha preenchida no celular prevalece se o balcão não enviou valor.
            if (string.IsNullOrWhiteSpace(local.SenhaDispositivo)
                && !string.IsNullOrWhiteSpace(frescoFinal.SenhaDispositivo))
            {
                local.SenhaDispositivo = frescoFinal.SenhaDispositivo;
                local.SenhaDispositivoTipo = frescoFinal.SenhaDispositivoTipo;
            }
        }
        local.ExcluidoEm = existente.ExcluidoEm;
        local.ExcluidoPor = existente.ExcluidoPor;
        await _localRepo.SalvarAsync(local);
        await _historico.RegistrarAsync(
            local,
            OsHistoricoAcoes.Atualizar,
            $"Atualização — situação {local.Situacao}");
        return BlingLocalMappings.ParaOrdemServico(local);
    }

    /// <summary>
    /// Cópia leve da OS anterior (itens/baixa) — evita perder o estado ao mapear o PUT em cima do mesmo objeto.
    /// </summary>
    private static OsLocalData ClonarOsParaComparacaoEstoque(OsLocalData origem) => new()
    {
        BlingId = origem.BlingId,
        OsNumero = origem.OsNumero,
        Situacao = origem.Situacao,
        ModeloId = origem.ModeloId,
        ModeloNome = origem.ModeloNome,
        Itens = (origem.Itens ?? []).Select(i => new BlingOrdemServicoItem
        {
            Id = i.Id,
            Descricao = i.Descricao,
            Quantidade = i.Quantidade,
            TipoItem = i.TipoItem,
            PecaId = i.PecaId,
            QuantidadeEstoqueBaixada = i.QuantidadeEstoqueBaixada,
            Cor = i.Cor,
            CustoPeca = i.CustoPeca,
            OrigemPeca = i.OrigemPeca,
            EstoqueInsuficiente = i.EstoqueInsuficiente,
        }).ToList(),
    };

    public async Task AlterarSituacaoAsync(long id, string situacao, string? motivoCancelamento = null, DateTime? dataPrazoPeca = null, string? tecnicoNome = null, bool permitirOsFinalizada = false, string? categoriaCancelamento = null, string? categoriaRetorno = null, string? motivoRetorno = null, bool? retornoDaPecaTrocada = null, decimal? valorCobrado = null, string? meioPagamento = null)
    {
        var local = await _localRepo.ObterPorBlingIdAsync(id)
            ?? throw new KeyNotFoundException($"Ordem de Serviço {id} não encontrada.");
        if (local.ExcluidoEm.HasValue)
            throw new KeyNotFoundException($"Ordem de Serviço {id} foi excluída.");

        situacao = OsSituacaoHelper.AjustarParaLoja(situacao, local.LojaOrigem);
        var categoria = OsSituacaoHelper.ExigirCategoriaCancelamento(situacao, categoriaCancelamento, motivoCancelamento);
        OsSituacaoHelper.ValidarSituacaoPorLoja(situacao, local.LojaOrigem);
        OsSituacaoHelper.ValidarCelularDaLoja(situacao, local.ContatoNome, local.ContatoId);
        OsSituacaoHelper.ValidarNaoArrumarAgora(situacao, local.ContatoNome, local.ContatoId);

        var situacaoAnterior = local.Situacao;

        if (OsSituacaoHelper.EhFinalizada(situacaoAnterior) && !permitirOsFinalizada)
            throw new InvalidOperationException("Não é possível alterar a situação de uma OS concluída ou cancelada.");

        local.Situacao = situacao;
        if (OsSituacaoHelper.EhReparoAvancadoPlaca(situacao))
            local.TecnicoNome = OsSituacaoHelper.ResolverTecnico(situacao, tecnicoNome ?? local.TecnicoNome);
        else if (!string.IsNullOrWhiteSpace(tecnicoNome))
            local.TecnicoNome = tecnicoNome.Trim();
        local.CategoriaCancelamento = categoria;
        local.MotivoCancelamento = categoria is null
            ? null
            : motivoCancelamento?.Trim();
        if (local.Retorno && OsSituacaoHelper.EhConcluida(situacao) && !OsSituacaoHelper.EhConcluida(situacaoAnterior))
            OsRetornoCategorias.AplicarConclusao(local, retornoDaPecaTrocada, valorCobrado, categoriaRetorno, motivoRetorno);
        if (OsSituacaoHelper.EhConcluida(situacao) && !OsSituacaoHelper.EhConcluida(situacaoAnterior))
        {
            var meio = OsSituacaoHelper.ExigirMeioPagamentoRetirada(
                situacao, situacaoAnterior, local.ContatoNome, local.ContatoId, meioPagamento);
            if (meio is not null)
                local.MeioPagamento = meio;
        }

        if (OsSituacaoHelper.EhAguardandoPeca(situacao))
        {
            if (OsSituacaoHelper.DataUtilValida(dataPrazoPeca))
                local.DataPrazoPeca = dataPrazoPeca;
        }

        OsSituacaoHelper.AplicarDatasPorSituacao(local, situacaoAnterior);
        OsSituacaoHelper.ValidarPrazoPeca(local.Situacao, local.DataPrazoPeca);

        if (OsSituacaoHelper.EhCancelada(situacao) && !OsSituacaoHelper.EhCancelada(situacaoAnterior))
            await _osEstoque.EstornarBaixasAsync(local);

        await _localRepo.SalvarAsync(local);
        var detalheSituacao = $"Situação: {situacaoAnterior} → {local.Situacao}";
        var meioLabel = OsSituacaoHelper.LabelMeioPagamentoRetirada(local.MeioPagamento);
        if (OsSituacaoHelper.EhConcluida(local.Situacao)
            && !OsSituacaoHelper.EhConcluida(situacaoAnterior)
            && meioLabel.Length > 0)
            detalheSituacao += $" · Pago em {meioLabel}";
        if (!string.IsNullOrWhiteSpace(local.CategoriaCancelamento))
            detalheSituacao += $" · {OsCancelamentoCategorias.Nome(local.CategoriaCancelamento)}";
        await _historico.RegistrarAsync(
            local,
            OsHistoricoAcoes.Situacao,
            detalheSituacao);
    }

    public async Task AlterarTecnicoAsync(long id, string? tecnicoNome)
    {
        var local = await _localRepo.ObterPorBlingIdAsync(id)
            ?? throw new KeyNotFoundException($"Ordem de Serviço {id} não encontrada.");
        if (local.ExcluidoEm.HasValue)
            throw new KeyNotFoundException($"Ordem de Serviço {id} foi excluída.");

        var anterior = string.IsNullOrWhiteSpace(local.TecnicoNome) ? null : local.TecnicoNome.Trim();
        if (!BlingOrdemServicoService.AplicarTrocaTecnico(local, tecnicoNome))
            return;

        var novo = string.IsNullOrWhiteSpace(local.TecnicoNome) ? null : local.TecnicoNome.Trim();
        await _localRepo.SalvarAsync(local);
        await _historico.RegistrarAsync(
            local,
            OsHistoricoAcoes.Atualizar,
            $"Técnico: {anterior ?? "—"} → {novo ?? "—"}");
    }

    public async Task ExcluirAsync(long id)
    {
        var local = await _localRepo.ObterPorBlingIdAsync(id)
            ?? throw new KeyNotFoundException($"Ordem de Serviço {id} não encontrada.");

        if (local.ExcluidoEm.HasValue)
            throw new InvalidOperationException("Esta OS já está excluída.");

        // Devolve peças baixadas antes de soft-delete (evita fantasma na reposição).
        if (!OsSituacaoHelper.EhCancelada(local.Situacao))
            await _osEstoque.EstornarBaixasAsync(local);

        local.ExcluidoEm = DateTime.UtcNow;
        local.ExcluidoPor = "usuario";
        await _localRepo.SalvarAsync(local);
        await _historico.RegistrarAsync(local, OsHistoricoAcoes.Excluir);
    }

    public async Task JustificarAtrasoAsync(long id, string justificativaAtraso)
    {
        OsSituacaoHelper.ValidarJustificativaAtraso(justificativaAtraso);

        var local = await _localRepo.ObterPorBlingIdAsync(id)
            ?? throw new KeyNotFoundException($"Ordem de Serviço {id} não encontrada.");

        if (OsSituacaoHelper.EhFinalizada(local.Situacao))
            throw new InvalidOperationException("Não é possível justificar atraso em OS concluída ou cancelada.");

        local.JustificativasAtraso ??= [];
        if (local.JustificativasAtraso.Count == 0 && !string.IsNullOrWhiteSpace(local.JustificativaAtrasoLegado))
        {
            local.JustificativasAtraso.Add(new JustificativaAtrasoLocalItem
            {
                Texto = local.JustificativaAtrasoLegado.Trim(),
                CriadoEm = local.DataAtualizacao ?? HorarioBrasil.Agora
            });
            local.JustificativaAtrasoLegado = null;
        }

        local.JustificativasAtraso.Add(new JustificativaAtrasoLocalItem
        {
            Texto = justificativaAtraso.Trim(),
            CriadoEm = HorarioBrasil.Agora
        });
        local.JustificativaAtrasoLegado = null;
        local.DataAtualizacao = HorarioBrasil.Agora;
        await _localRepo.SalvarAsync(local);
    }

    private static void ValidarRetorno(BlingOrdemServico os)
    {
        if (os.Retorno != true) return;

        os.CategoriaRetorno = OsRetornoCategorias.Exigir(true, os.CategoriaRetorno, os.MotivoRetorno);
        os.MotivoRetorno = os.MotivoRetorno?.Trim();

        if (!os.OsOriginalBlingId.HasValue && string.IsNullOrWhiteSpace(os.OsOriginalNumero))
            throw new ArgumentException("Selecione a OS original do retorno.");
    }
}

public class BlingOrcamentoServiceLocalBypass : IBlingOrcamentoService
{
    public const int ValidadeDiasUteisPadrao = 7;

    private readonly IOrcamentoLocalRepository _localRepo;
    private readonly IDevSequenceRepository _sequences;
    private readonly IBlingOrdemServicoService _osService;
    private readonly IPecaEstoqueRepository _pecas;

    public BlingOrcamentoServiceLocalBypass(
        IOrcamentoLocalRepository localRepo,
        IDevSequenceRepository sequences,
        IBlingOrdemServicoService osService,
        IPecaEstoqueRepository pecas)
    {
        _localRepo = localRepo;
        _sequences = sequences;
        _osService = osService;
        _pecas = pecas;
    }

    public async Task<List<BlingOrcamento>> ListarAsync(string? situacao = null)
    {
        var locais = await _localRepo.ListarAsync(situacao);
        return locais.Select(BlingLocalMappings.ParaOrcamento).ToList();
    }

    public async Task<BlingOrcamento> ObterAsync(long id)
    {
        var local = await _localRepo.ObterPorBlingIdAsync(id)
            ?? throw new KeyNotFoundException($"Orçamento {id} não encontrado.");
        return BlingLocalMappings.ParaOrcamento(local);
    }

    public async Task<BlingOrcamento> CriarAsync(BlingOrcamento orcamento)
    {
        AplicarPadroes(orcamento);
        var id = await _sequences.ProximoAsync("orcamento");
        var local = BlingLocalMappings.DeOrcamento(orcamento);
        local.BlingId = id;
        local.Numero ??= $"O{id}";
        local.Situacao ??= "Em aberto";
        local.Data ??= HorarioBrasil.Agora;
        local.Validade ??= HorarioBrasil.AdicionarDiasUteis(ValidadeDiasUteisPadrao, local.Data);
        await _localRepo.SalvarAsync(local);
        return BlingLocalMappings.ParaOrcamento(local);
    }

    public async Task<BlingOrcamento> AtualizarAsync(long id, BlingOrcamento orcamento)
    {
        var existente = await _localRepo.ObterPorBlingIdAsync(id)
            ?? throw new KeyNotFoundException($"Orçamento {id} não encontrado.");

        if (existente.OsGeradaBlingId.HasValue)
            throw new InvalidOperationException("Orçamento já convertido em OS — não pode ser editado.");

        AplicarPadroes(orcamento);
        var local = BlingLocalMappings.DeOrcamento(orcamento, existente);
        local.BlingId = id;
        local.MongoId = existente.MongoId;
        local.CriadoEm = existente.CriadoEm;
        local.Validade ??= HorarioBrasil.AdicionarDiasUteis(ValidadeDiasUteisPadrao, local.Data);
        await _localRepo.SalvarAsync(local);
        return BlingLocalMappings.ParaOrcamento(local);
    }

    public async Task<BlingOrdemServico> ConverterEmOsAsync(long id, string? lojaOrigem = null)
    {
        var local = await _localRepo.ObterPorBlingIdAsync(id)
            ?? throw new KeyNotFoundException($"Orçamento {id} não encontrado.");

        if (local.OsGeradaBlingId.HasValue)
            throw new InvalidOperationException(
                $"Orçamento já convertido na OS #{local.OsGeradaNumero ?? local.OsGeradaBlingId.ToString()}.");

        if (EhDesistencia(local.Situacao))
            throw new InvalidOperationException("Orçamento encerrado por desistência do cliente.");

        if (EhNaoRealizado(local.Situacao))
            throw new InvalidOperationException("Orçamento já concluído como Não realizado.");

        if (local.Contato is null || local.Contato.Id <= 0)
            throw new ArgumentException("Orçamento sem cliente — informe o cliente antes de converter.");

        if (string.IsNullOrWhiteSpace(local.ModeloId))
            throw new ArgumentException("Informe o modelo do aparelho no orçamento antes de converter.");

        if (local.Validade is { } validade && validade.Date < HorarioBrasil.Agora.Date)
            throw new InvalidOperationException("Orçamento vencido. Renove a validade antes de converter em OS.");

        // Catálogo do modelo: se houver estoque, vira peça e a criação da OS debita.
        var catalogo = await _pecas.ConsultarServicosValoresAsync(local.ModeloId!);
        var pecasPorId = catalogo.Pecas
            .Where(p => !string.IsNullOrWhiteSpace(p.PecaId))
            .GroupBy(p => p.PecaId, StringComparer.OrdinalIgnoreCase)
            .ToDictionary(g => g.Key, g => g.First(), StringComparer.OrdinalIgnoreCase);

        var itens = new List<BlingOrdemServicoItem>();
        foreach (var i in local.Itens ?? [])
        {
            if (string.IsNullOrWhiteSpace(i.Descricao) && (i.ValorAcontado ?? i.ValorUnitario) <= 0)
                continue;

            var valor = i.ValorAcontado ?? i.ValorUnitario;
            var qtd = i.Quantidade <= 0 ? 1 : i.Quantidade;
            var qtdNecessaria = (int)Math.Max(1, Math.Ceiling(qtd));

            var item = new BlingOrdemServicoItem
            {
                Descricao = string.IsNullOrWhiteSpace(i.Descricao) ? "Serviço" : i.Descricao.Trim(),
                Quantidade = qtd,
                ValorUnitario = valor,
                ValorAcontado = valor,
                TipoItem = "servico",
                PecaId = i.PecaId,
                VariacaoRotulo = i.VariacaoRotulo,
                ValorSugeridoMinimo = i.ValorSugeridoMinimo,
                ValorSugeridoTroca = i.ValorSugeridoTroca,
                ValorOutraAssistencia = i.ValorOutraAssistencia,
                AcrescimoOutraAssistenciaTipo = i.AcrescimoOutraAssistenciaTipo,
                AcrescimoOutraAssistenciaValor = i.AcrescimoOutraAssistenciaValor,
            };

            if (!string.IsNullOrWhiteSpace(i.PecaId)
                && pecasPorId.TryGetValue(i.PecaId, out var peca)
                && peca.QuantidadeEstoque >= qtdNecessaria)
            {
                item.TipoItem = "peca";
                item.OrigemPeca = "estoque";
                item.MarcaPeca = peca.MarcaPeca;
                item.Parcelamento = peca.Parcelamento;

                var coresComEstoque = (peca.Cores ?? [])
                    .Where(c => !string.IsNullOrWhiteSpace(c.Cor) && c.Quantidade > 0)
                    .ToList();
                if (coresComEstoque.Count == 1)
                    item.Cor = coresComEstoque[0].Cor.Trim();

                if (string.IsNullOrWhiteSpace(item.Descricao) || item.Descricao == "Serviço")
                {
                    item.Descricao = string.IsNullOrWhiteSpace(i.VariacaoRotulo)
                        ? peca.Nome
                        : $"{peca.Nome} — {i.VariacaoRotulo}";
                    if (!string.IsNullOrWhiteSpace(item.Cor))
                        item.Descricao += $" ({item.Cor})";
                }
            }

            itens.Add(item);
        }

        if (itens.Count == 0)
            throw new ArgumentException("Inclua ao menos um serviço/valor no orçamento antes de converter.");

        var valorAVista = local.ValorAVista
            ?? local.ValorTotalAcordado
            ?? local.ValorTotal
            ?? itens.Sum(i => (i.ValorAcontado ?? i.ValorUnitario) * i.Quantidade);
        var valorAPrazo = local.ValorAPrazo ?? valorAVista;
        var garantiaMeses = local.GarantiaMeses is > 0 ? local.GarantiaMeses : 3;

        var os = new BlingOrdemServico
        {
            Contato = local.Contato,
            Situacao = OsSituacaoHelper.SituacaoPadraoPorLoja(
                !string.IsNullOrWhiteSpace(lojaOrigem) ? lojaOrigem : local.LojaOrigem),
            LojaOrigem = OsLojaHelper.Normalizar(
                !string.IsNullOrWhiteSpace(lojaOrigem) ? lojaOrigem : local.LojaOrigem),
            TipoServico = "orcamento",
            MarcaId = local.MarcaId,
            MarcaNome = local.MarcaNome,
            ModeloId = local.ModeloId,
            ModeloNome = local.ModeloNome,
            Equipamento = local.Equipamento
                ?? string.Join(' ', new[] { local.MarcaNome, local.ModeloNome }.Where(s => !string.IsNullOrWhiteSpace(s))),
            EstadoTela = "A avaliar",
            CondicoesAparelho = "Conforme orçamento",
            Defeito = string.IsNullOrWhiteSpace(local.Observacoes)
                ? $"Serviço conforme orçamento {local.Numero}"
                : local.Observacoes.Trim(),
            Observacoes = $"Convertido do orçamento {local.Numero}",
            ObservacoesInternas = $"Origem: orçamento {local.Numero} (id {local.BlingId})",
            ValorAVista = valorAVista,
            ValorAPrazo = valorAPrazo,
            ValorTotalAcordado = valorAVista,
            ValorTotal = valorAVista,
            FormaPagamento = null,
            ParcelasPagamento = local.ParcelasPagamento is >= 2 ? local.ParcelasPagamento : 2,
            GarantiaMeses = garantiaMeses,
            GarantiaDias = garantiaMeses * 30,
            Itens = itens,
            DataEntrada = HorarioBrasil.Agora,
            Data = HorarioBrasil.Agora,
        };

        OsOrdemValidacao.Validar(os);
        var criada = await _osService.CriarAsync(os);

        local.OsGeradaBlingId = criada.Id;
        local.OsGeradaNumero = criada.Numero;
        local.Situacao = "Convertido";
        local.AtualizadoEm = DateTime.UtcNow;
        await _localRepo.SalvarAsync(local);

        return criada;
    }

    public async Task VincularOsAsync(long id, long osBlingId, string? osNumero = null)
    {
        if (osBlingId <= 0)
            throw new ArgumentException("Informe a OS gerada.");

        var local = await _localRepo.ObterPorBlingIdAsync(id)
            ?? throw new KeyNotFoundException($"Orçamento {id} não encontrado.");

        if (local.OsGeradaBlingId is long ja && ja > 0 && ja != osBlingId)
            throw new InvalidOperationException(
                $"Orçamento já vinculado à OS #{local.OsGeradaNumero ?? local.OsGeradaBlingId.ToString()}.");

        local.OsGeradaBlingId = osBlingId;
        local.OsGeradaNumero = string.IsNullOrWhiteSpace(osNumero) ? local.OsGeradaNumero : osNumero.Trim();
        local.Situacao = "Convertido";
        local.AtualizadoEm = DateTime.UtcNow;
        await _localRepo.SalvarAsync(local);
    }

    public async Task<BlingOrcamento> RegistrarFollowUpAsync(long id, RegistrarFollowUpOrcamentoRequest request)
    {
        if (request is null)
            throw new ArgumentException("Dados do follow-up são obrigatórios.");

        var anotacao = (request.Anotacao ?? string.Empty).Trim();
        if (string.IsNullOrWhiteSpace(anotacao))
            throw new ArgumentException("Informe a anotação do follow-up.");

        var local = await _localRepo.ObterPorBlingIdAsync(id)
            ?? throw new KeyNotFoundException($"Orçamento {id} não encontrado.");

        if (string.Equals(local.Situacao, "Convertido", StringComparison.OrdinalIgnoreCase)
            || local.OsGeradaBlingId.HasValue)
            throw new InvalidOperationException("Orçamento já convertido — follow-up não se aplica.");

        if (EhNaoRealizado(local.Situacao))
            throw new InvalidOperationException("Orçamento já concluído como Não realizado.");

        if (EhDesistencia(local.Situacao))
            throw new InvalidOperationException("Orçamento encerrado por desistência do cliente.");

        local.FollowUps ??= [];
        if (local.FollowUps.Count >= 3)
            throw new InvalidOperationException("Limite de 3 follow-ups atingido — orçamento deve ser Não realizado.");

        var responsavel = string.IsNullOrWhiteSpace(request.Responsavel)
            ? local.ResponsavelOrcamento
            : request.Responsavel.Trim();

        local.FollowUps.Add(new OrcamentoFollowUpItem
        {
            Data = HorarioBrasil.Agora.Date,
            Anotacao = anotacao,
            Responsavel = responsavel,
            CriadoEm = HorarioBrasil.Agora,
        });
        local.VezesContato = local.FollowUps.Count;

        // Ao completar o 3º follow-up, encerra como Não realizado (histórico preservado).
        if (local.VezesContato >= 3)
        {
            local.Situacao = "Não realizado";
            local.DataFollowUp = null;
        }
        else
        {
            var sugerida = SugerirDataFollowUp(local.VezesContato);
            local.DataFollowUp = request.DataFollowUpProxima?.Date ?? sugerida;
            if (string.IsNullOrWhiteSpace(local.Situacao)
                || string.Equals(local.Situacao, "Não realizado", StringComparison.OrdinalIgnoreCase))
                local.Situacao = "Em aberto";
        }

        local.AtualizadoEm = DateTime.UtcNow;

        await _localRepo.SalvarAsync(local);
        return BlingLocalMappings.ParaOrcamento(local);
    }

    public async Task<BlingOrcamento> RegistrarDesistenciaAsync(long id, RegistrarDesistenciaOrcamentoRequest request)
    {
        if (request is null)
            throw new ArgumentException("Dados da desistência são obrigatórios.");

        var motivo = (request.Motivo ?? string.Empty).Trim();
        if (string.IsNullOrWhiteSpace(motivo))
            throw new ArgumentException("Informe o motivo da desistência do cliente.");

        var local = await _localRepo.ObterPorBlingIdAsync(id)
            ?? throw new KeyNotFoundException($"Orçamento {id} não encontrado.");

        if (local.OsGeradaBlingId.HasValue
            || string.Equals(local.Situacao, "Convertido", StringComparison.OrdinalIgnoreCase))
            throw new InvalidOperationException("Orçamento já convertido — desistência não se aplica.");

        if (EhNaoRealizado(local.Situacao))
            throw new InvalidOperationException("Orçamento já concluído como Não realizado.");

        if (EhDesistencia(local.Situacao))
            throw new InvalidOperationException("Orçamento já marcado como Desistência.");

        local.Situacao = "Desistência";
        local.MotivoDesistencia = motivo;
        local.DataFollowUp = null;
        local.AtualizadoEm = DateTime.UtcNow;

        await _localRepo.SalvarAsync(local);
        return BlingLocalMappings.ParaOrcamento(local);
    }

    private static bool EhNaoRealizado(string? situacao) =>
        string.Equals(situacao, "Não realizado", StringComparison.OrdinalIgnoreCase);

    private static bool EhDesistencia(string? situacao) =>
        string.Equals(situacao, "Desistência", StringComparison.OrdinalIgnoreCase);

    /// <summary>1º → +3 úteis; 2º → +5; 3º+ → +7 (ciclo de 3 follow-ups).</summary>
    private static DateTime SugerirDataFollowUp(int vezesAposRegistro)
    {
        var dias = vezesAposRegistro <= 1 ? 3
            : vezesAposRegistro == 2 ? 5
            : 7;
        return HorarioBrasil.AdicionarDiasUteis(dias);
    }

    private static void AplicarPadroes(BlingOrcamento orcamento)
    {
        if (orcamento.Contato is null || orcamento.Contato.Id <= 0)
            throw new ArgumentException("Informe o cliente.");

        orcamento.LojaOrigem = OsLojaHelper.Normalizar(orcamento.LojaOrigem);

        var somaItens = (orcamento.Itens ?? []).Sum(i =>
        {
            var unit = i.ValorAcontado ?? i.ValorUnitario;
            var qtd = i.Quantidade <= 0 ? 1 : i.Quantidade;
            var desc = Math.Clamp(i.Desconto ?? 0, 0, 100);
            return qtd * unit * (1 - desc / 100m);
        });

        // Valor combinado = soma dos valores desejados dos itens inclusos.
        orcamento.ValorTotalAcordado = somaItens;
        orcamento.ValorTotal = somaItens;

        if (orcamento.ValorAVista is null or <= 0)
            orcamento.ValorAVista = somaItens;
        if (orcamento.ValorAPrazo is null or <= 0)
            orcamento.ValorAPrazo = somaItens;

        if (orcamento.ParcelasPagamento is null or < 2)
            orcamento.ParcelasPagamento = 2;

        if (orcamento.GarantiaMeses is null or <= 0)
            orcamento.GarantiaMeses = 3;

        orcamento.TipoContato = string.IsNullOrWhiteSpace(orcamento.TipoContato)
            ? "whatsapp_internet"
            : orcamento.TipoContato.Trim().ToLowerInvariant() switch
            {
                "atendimento_local" or "local" => "atendimento_local",
                _ => "whatsapp_internet",
            };

        orcamento.JustificativaAguardo = string.IsNullOrWhiteSpace(orcamento.JustificativaAguardo)
            ? null
            : orcamento.JustificativaAguardo.Trim();

        // Sem justificativa, não mantém data de retorno.
        if (string.IsNullOrWhiteSpace(orcamento.JustificativaAguardo))
            orcamento.DataRetornoMensagem = null;
        else if (orcamento.DataRetornoMensagem is { } d)
            orcamento.DataRetornoMensagem = d.Date;

        orcamento.ResponsavelOrcamento = string.IsNullOrWhiteSpace(orcamento.ResponsavelOrcamento)
            ? null
            : orcamento.ResponsavelOrcamento.Trim();
        if (orcamento.DataFollowUp is { } df)
            orcamento.DataFollowUp = df.Date;

        orcamento.FollowUps ??= [];
        orcamento.FollowUps = orcamento.FollowUps
            .Where(f => !string.IsNullOrWhiteSpace(f.Anotacao))
            .ToList();
        orcamento.VezesContato = orcamento.FollowUps.Count;
    }
}
