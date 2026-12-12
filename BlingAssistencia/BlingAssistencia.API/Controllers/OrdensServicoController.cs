using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using MundoSmart.BlingAssistencia.API.Config;
using MundoSmart.BlingAssistencia.API.Models;
using MundoSmart.BlingAssistencia.API.Models.Bling;
using MundoSmart.BlingAssistencia.API.Models.Mongo;
using MundoSmart.BlingAssistencia.API.Repositories;
using MundoSmart.BlingAssistencia.API.Services;

namespace MundoSmart.BlingAssistencia.API.Controllers;

[ApiController]
[Route("api/ordens-servico")]
public class OrdensServicoController : ControllerBase
{
    private readonly IBlingOrdemServicoService _service;
    private readonly IOsLocalRepository _localRepo;
    private readonly ITecnicoRepository _tecnicos;
    private readonly IOsHistoricoService _historico;
    private readonly IEstoqueLoteService _estoqueLote;
    private readonly IAparelhoLojaService _aparelhosLoja;
    private readonly IWebHostEnvironment _env;

    public OrdensServicoController(
        IBlingOrdemServicoService service,
        IOsLocalRepository localRepo,
        ITecnicoRepository tecnicos,
        IOsHistoricoService historico,
        IEstoqueLoteService estoqueLote,
        IAparelhoLojaService aparelhosLoja,
        IWebHostEnvironment env)
    {
        _service = service;
        _localRepo = localRepo;
        _tecnicos = tecnicos;
        _historico = historico;
        _estoqueLote = estoqueLote;
        _aparelhosLoja = aparelhosLoja;
        _env = env;
    }

    [HttpGet]
    public async Task<IActionResult> Listar([FromQuery] OsListarFiltros filtros)
    {
        // Leitura aberta: qualquer loja pode ver a fila (incl. Mococa) para combinar prazo.
        // Criação/edição segue restrição por loja do usuário.
        var ordens = await _service.ListarAsync(filtros);
        return Ok(ordens);
    }

    /// <summary>
    /// Relatório de comissão: OS concluídas de todas as lojas (assistência Mococa).
    /// Filtro opcional por loja de origem. Somente Admin/Root.
    /// Líquido = valor total − juros − custo das peças.
    /// </summary>
    [Authorize(Roles = AppRoles.AdminOuRoot)]
    [HttpGet("relatorio-comissao")]
    public async Task<IActionResult> RelatorioComissao(
        [FromQuery] DateTime? dataConclusaoInicio,
        [FromQuery] DateTime? dataConclusaoFim,
        [FromQuery] List<string>? tecnicos,
        [FromQuery] bool incluirSemTecnico = true,
        [FromQuery] string? lojaOrigem = null)
    {
        // Comissão é paga em Mococa sobre o serviço executado — padrão: todas as lojas.
        // Filtro por loja só se o admin escolher no relatório.
        var lojaFiltro = string.IsNullOrWhiteSpace(lojaOrigem)
            ? null
            : OsLojaHelper.Normalizar(lojaOrigem);

        var locais = await _localRepo.ListarParaComissaoAsync(
            dataConclusaoInicio?.Date,
            dataConclusaoFim?.Date,
            tecnicos,
            incluirSemTecnico,
            lojaFiltro);

        List<OsLocalData> canceladasLocais;
        try
        {
            canceladasLocais = await _localRepo.ListarCanceladasParaComissaoAsync(
                dataConclusaoInicio?.Date,
                dataConclusaoFim?.Date,
                tecnicos,
                incluirSemTecnico,
                lojaFiltro);
        }
        catch (Exception ex)
        {
            Console.WriteLine($"[MundoSmart API] Comissão: canceladas falhou, relatório concluído segue. {ex.Message}");
            canceladasLocais = [];
        }

        List<OsLocalData> previsaoLocais;
        try
        {
            previsaoLocais = await _localRepo.ListarPrevisaoComissaoAsync(
                tecnicos,
                incluirSemTecnico,
                lojaFiltro);
        }
        catch (Exception ex)
        {
            Console.WriteLine($"[MundoSmart API] Comissão: previsão falhou, relatório concluído segue. {ex.Message}");
            previsaoLocais = [];
        }

        var custosRef = await _estoqueLote.ObterCustosReferenciaPecasAsync(
            locais.Concat(previsaoLocais).Concat(canceladasLocais)
                .SelectMany(os => os.Itens ?? [])
                .Where(ItemEhPecaComissao)
                .Where(i => i.CustoPeca is not > 0 && !string.IsNullOrWhiteSpace(i.PecaId))
                .Select(i => i.PecaId!));

        var ordens = locais.Select(os => MapearComissaoItem(os, custosRef)).ToList();
        var canceladas = canceladasLocais.Select(os => MapearComissaoItem(os, custosRef)).ToList();
        var previsao = previsaoLocais.Select(os => MapearComissaoItem(os, custosRef)).ToList();
        var retornos = ordens.Where(o => o.Retorno).ToList();

        var aguardandoCliente = previsao
            .Where(o => string.Equals(
                OsSituacaoHelper.Normalizar(o.Situacao),
                OsSituacaoHelper.AguardandoCliente,
                StringComparison.OrdinalIgnoreCase))
            .ToList();

        var andamentoComPreco = previsao
            .Where(o =>
            {
                var sit = OsSituacaoHelper.Normalizar(o.Situacao);
                var emCurso = string.Equals(sit, OsSituacaoHelper.Aberto, StringComparison.OrdinalIgnoreCase)
                    || string.Equals(sit, OsSituacaoHelper.EmTeste, StringComparison.OrdinalIgnoreCase);
                return emCurso && o.ValorTotal > 0;
            })
            .ToList();

        var porTecnico = MontarPorTecnico(ordens, aguardandoCliente, andamentoComPreco, canceladas);

        return Ok(new ComissaoRelatorioResponse
        {
            DataConclusaoInicio = dataConclusaoInicio?.Date,
            DataConclusaoFim = dataConclusaoFim?.Date,
            LojaOrigemFiltro = lojaFiltro,
            TecnicosFiltro = (tecnicos ?? [])
                .Select(t => t?.Trim())
                .Where(t => !string.IsNullOrWhiteSpace(t))
                .Cast<string>()
                .Distinct(StringComparer.OrdinalIgnoreCase)
                .ToList(),
            QuantidadeOs = ordens.Count,
            TotalValor = ordens.Sum(x => x.ValorTotal),
            TotalJuros = ordens.Sum(x => x.Juros),
            TotalPecas = ordens.Sum(x => x.ValorPecas),
            TotalLiquido = ordens.Sum(x => x.ValorLiquido),
            QuantidadeRetorno = retornos.Count,
            TotalValorRetorno = retornos.Sum(x => x.ValorTotal),
            QuantidadeCanceladas = canceladas.Count,
            TotalValorCanceladas = canceladas.Sum(x => x.ValorTotal),
            QuantidadeAguardandoCliente = aguardandoCliente.Count,
            TotalLiquidoAguardandoCliente = aguardandoCliente.Sum(x => x.ValorLiquido),
            QuantidadeAndamentoComPreco = andamentoComPreco.Count,
            TotalLiquidoAndamentoComPreco = andamentoComPreco.Sum(x => x.ValorLiquido),
            TotalLiquidoPrevisaoMes = aguardandoCliente.Sum(x => x.ValorLiquido)
                + andamentoComPreco.Sum(x => x.ValorLiquido),
            PorTecnico = porTecnico,
            Ordens = ordens,
            AguardandoCliente = aguardandoCliente,
            AndamentoComPreco = andamentoComPreco,
        });
    }

    private static ComissaoOsItem MapearComissaoItem(
        OsLocalData local,
        IReadOnlyDictionary<string, decimal>? custosRef = null)
    {
        var valorTotal = PrimeiroValorPositivo(local.ValorTotalAcordado, local.ValorTotal, local.ValorAVista);
        var juros = local.Juros is > 0 ? local.Juros.Value : 0m;
        var valorPecas = CalcularCustoPecas(local.Itens, custosRef);
        return new ComissaoOsItem
        {
            Id = local.BlingId,
            Numero = local.OsNumero,
            LojaOrigem = OsLojaHelper.Normalizar(local.LojaOrigem),
            TecnicoNome = string.IsNullOrWhiteSpace(local.TecnicoNome) ? "(sem técnico)" : local.TecnicoNome.Trim(),
            ClienteNome = local.ContatoNome,
            Equipamento = local.Equipamento ?? local.ModeloNome,
            Situacao = OsSituacaoHelper.Normalizar(local.Situacao),
            DataConclusao = local.DataConclusao
                ?? local.DataAtualizacao
                ?? local.DataUltimaAlteracaoSituacao,
            ValorTotal = valorTotal,
            Juros = juros,
            ValorPecas = valorPecas,
            ValorLiquido = valorTotal - juros - valorPecas,
            Retorno = local.Retorno,
        };
    }

    private static List<ComissaoPorTecnico> MontarPorTecnico(
        List<ComissaoOsItem> concluidas,
        List<ComissaoOsItem> aguardandoCliente,
        List<ComissaoOsItem> andamentoComPreco,
        List<ComissaoOsItem> canceladas)
    {
        var nomes = concluidas.Select(o => o.TecnicoNome)
            .Where(n => !string.IsNullOrWhiteSpace(n))
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .OrderBy(n => n, StringComparer.OrdinalIgnoreCase)
            .ToList();
        foreach (var nome in aguardandoCliente.Select(o => o.TecnicoNome)
                     .Concat(andamentoComPreco.Select(o => o.TecnicoNome))
                     .Concat(canceladas.Select(o => o.TecnicoNome)))
        {
            if (string.IsNullOrWhiteSpace(nome)) continue;
            if (nomes.Any(n => string.Equals(n, nome, StringComparison.OrdinalIgnoreCase))) continue;
            nomes.Add(nome);
        }

        ComissaoOsItem[] DoTecnico(IEnumerable<ComissaoOsItem> lista, string nome) =>
            lista.Where(o => string.Equals(o.TecnicoNome, nome, StringComparison.OrdinalIgnoreCase)).ToArray();

        return nomes.Select(nome =>
        {
            var chave = nome ?? "(sem técnico)";
            var ok = DoTecnico(concluidas, chave);
            var loja = DoTecnico(aguardandoCliente, chave);
            var andamento = DoTecnico(andamentoComPreco, chave);
            var retornos = ok.Where(o => o.Retorno).ToArray();
            var cans = DoTecnico(canceladas, chave);
            return new ComissaoPorTecnico
            {
                TecnicoNome = chave,
                QuantidadeOs = ok.Length,
                TotalValor = ok.Sum(x => x.ValorTotal),
                TotalJuros = ok.Sum(x => x.Juros),
                TotalPecas = ok.Sum(x => x.ValorPecas),
                TotalLiquido = ok.Sum(x => x.ValorLiquido),
                QuantidadeRetorno = retornos.Length,
                TotalValorRetorno = retornos.Sum(x => x.ValorTotal),
                QuantidadeCanceladas = cans.Length,
                TotalValorCanceladas = cans.Sum(x => x.ValorTotal),
                QuantidadeAguardandoCliente = loja.Length,
                TotalLiquidoAguardandoCliente = loja.Sum(x => x.ValorLiquido),
                QuantidadeAndamentoComPreco = andamento.Length,
                TotalLiquidoAndamentoComPreco = andamento.Sum(x => x.ValorLiquido),
            };
        }).ToList();
    }

    private static decimal PrimeiroValorPositivo(params decimal?[] valores)
    {
        foreach (var v in valores)
        {
            if (v is > 0) return v.Value;
        }
        return 0m;
    }

    private static bool ItemEhPecaComissao(BlingOrdemServicoItem item)
    {
        if (string.Equals(item.TipoItem, "servico", StringComparison.OrdinalIgnoreCase))
            return false;
        return string.Equals(item.TipoItem, "peca", StringComparison.OrdinalIgnoreCase)
            || !string.IsNullOrWhiteSpace(item.PecaId);
    }

    private static decimal CalcularCustoPecas(
        List<BlingOrdemServicoItem>? itens,
        IReadOnlyDictionary<string, decimal>? custosRef = null)
    {
        if (itens is null || itens.Count == 0) return 0m;

        decimal total = 0m;
        foreach (var item in itens)
        {
            var qtd = item.Quantidade <= 0 ? 1m : item.Quantidade;
            if (string.Equals(item.TipoItem, "servico", StringComparison.OrdinalIgnoreCase))
            {
                if (item.CustoPeca is > 0)
                    total += item.CustoPeca.Value * qtd;
                continue;
            }

            if (!ItemEhPecaComissao(item)) continue;

            var custoUnit = item.CustoPeca is > 0 ? item.CustoPeca.Value : 0m;
            if (custoUnit <= 0
                && !string.IsNullOrWhiteSpace(item.PecaId)
                && custosRef is not null
                && custosRef.TryGetValue(item.PecaId.Trim(), out var refCusto))
            {
                custoUnit = refCusto;
            }

            total += custoUnit * qtd;
        }

        return total;
    }

    [HttpGet("{id:long}")]
    public async Task<IActionResult> Obter(long id)
    {
        // Visualização liberada (acompanhar fila da assistência / prazos).
        var os = await _service.ObterAsync(id);
        return Ok(os);
    }

    /// <summary>Consulta geral de históricos — somente Admin/Root.</summary>
    [Authorize(Roles = AppRoles.AdminOuRoot)]
    [HttpGet("historico")]
    public async Task<IActionResult> ConsultarHistorico(
        [FromQuery] long? osBlingId,
        [FromQuery] string? osNumero,
        [FromQuery] string? acao,
        [FromQuery] string? usuario,
        [FromQuery] string? lojaOrigem,
        [FromQuery] DateTime? dataInicio,
        [FromQuery] DateTime? dataFim,
        [FromQuery] int pagina = 1,
        [FromQuery] int tamanhoPagina = 30)
    {
        var resultado = await _historico.ConsultarAsync(new Repositories.OsHistoricoConsultaFiltros
        {
            OsBlingId = osBlingId,
            OsNumero = osNumero,
            Acao = acao,
            Usuario = usuario,
            LojaOrigem = LojaAcessoHelper.ForcarFiltroLista(User, lojaOrigem),
            DataInicio = dataInicio,
            DataFim = dataFim,
            Pagina = pagina,
            TamanhoPagina = tamanhoPagina,
        });
        return Ok(resultado);
    }

    /// <summary>Lista versões históricas da OS (leitura aberta).</summary>
    [HttpGet("{id:long}/historico")]
    public async Task<IActionResult> ListarHistorico(long id)
    {
        var lista = await _historico.ListarAsync(id);
        return Ok(lista);
    }

    /// <summary>Detalhe de uma versão (leitura aberta).</summary>
    [HttpGet("{id:long}/historico/{versao:int}")]
    public async Task<IActionResult> ObterHistoricoVersao(long id, int versao)
    {
        var detalhe = await _historico.ObterVersaoAsync(id, versao);
        return detalhe is null
            ? NotFound(new { erro = "Versão não encontrada." })
            : Ok(detalhe);
    }

    /// <summary>Soft-delete: remove da lista e grava versão de exclusão no histórico.</summary>
    [HttpDelete("{id:long}")]
    public async Task<IActionResult> Excluir(long id)
    {
        try
        {
            await GarantirAcessoOsAsync(id);
            await _service.ExcluirAsync(id);
            return NoContent();
        }
        catch (UnauthorizedAccessException ex)
        {
            return StatusCode(StatusCodes.Status403Forbidden, new { erro = ex.Message });
        }
        catch (KeyNotFoundException)
        {
            return NotFound(new { erro = "Ordem de serviço não encontrada." });
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { erro = ex.Message });
        }
    }

    [HttpPost]
    public async Task<IActionResult> Criar([FromBody] BlingOrdemServico os)
    {
        try
        {
            os.LojaOrigem = LojaAcessoHelper.AplicarNaCriacao(User, os.LojaOrigem);
            OsOrdemValidacao.Validar(os);
            os.TecnicoNome = await TecnicoDaSituacaoAsync(os.Situacao, os.TecnicoNome);
            await OsOrdemValidacao.ValidarTecnicoAsync(os.Situacao, os.TecnicoNome, _tecnicos);
            var criado = await _service.CriarAsync(os);
            await VincularCustoAparelhoAsync(criado, os);
            return CreatedAtAction(nameof(Obter), new { id = criado.Id }, criado);
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { erro = ex.Message });
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { erro = ex.Message });
        }
        catch (UnauthorizedAccessException ex)
        {
            return StatusCode(StatusCodes.Status403Forbidden, new { erro = ex.Message });
        }
    }

    [HttpPut("{id:long}")]
    public async Task<IActionResult> Atualizar(long id, [FromBody] BlingOrdemServico os)
    {
        try
        {
            await GarantirAcessoOsAsync(id);
            var existente = await _localRepo.ObterPorBlingIdAsync(id)
                ?? throw new KeyNotFoundException($"OS {id} não encontrada.");
            if (OsSituacaoHelper.EhConcluida(os.Situacao) && !OsSituacaoHelper.EhConcluida(existente.Situacao))
            {
                await _aparelhosLoja.RegistrarAlertaAoConcluirAsync(
                    id,
                    string.IsNullOrWhiteSpace(os.Imei) ? existente.Imei : os.Imei,
                    os.Contato?.Nome ?? existente.ContatoNome,
                    existente.Situacao,
                    os.AlertaPermanenteInformado,
                    os.AlertaPermanente,
                    os.ValorAssistenciaInformado,
                    os.ValorAssistencia,
                    os.Contato?.Id > 0 ? os.Contato.Id : existente.ContatoId);
            }
            os.LojaOrigem = LojaAcessoHelper.AplicarNaCriacao(User, os.LojaOrigem);
            OsOrdemValidacao.Validar(os);
            os.TecnicoNome = await TecnicoDaSituacaoAsync(os.Situacao, os.TecnicoNome);
            await OsOrdemValidacao.ValidarTecnicoAsync(os.Situacao, os.TecnicoNome, _tecnicos);
            var atualizado = await _service.AtualizarAsync(id, os);
            atualizado.Id ??= id;
            await VincularCustoAparelhoAsync(atualizado, os);
            return Ok(atualizado);
        }
        catch (UnauthorizedAccessException ex)
        {
            return StatusCode(StatusCodes.Status403Forbidden, new { erro = ex.Message });
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { erro = ex.Message });
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { erro = ex.Message });
        }
        catch (KeyNotFoundException)
        {
            return NotFound(new { erro = "Ordem de serviço não encontrada." });
        }
    }

    [HttpPatch("{id:long}/situacao")]
    public async Task<IActionResult> AlterarSituacao(long id, [FromBody] AlterarSituacaoRequest request)
    {
        try
        {
            await GarantirAcessoOsAsync(id);
            var existente = await _localRepo.ObterPorBlingIdAsync(id)
                ?? throw new KeyNotFoundException($"Ordem de Serviço {id} não encontrada.");
            var tecnicoNome = await TecnicoDaSituacaoAsync(
                request.Situacao,
                !string.IsNullOrWhiteSpace(request.TecnicoNome)
                    ? request.TecnicoNome.Trim()
                    : existente.TecnicoNome);
            await OsOrdemValidacao.ValidarTecnicoAsync(request.Situacao, tecnicoNome, _tecnicos);
            if (OsSituacaoHelper.EhConcluida(request.Situacao) && !OsSituacaoHelper.EhConcluida(existente.Situacao))
            {
                await _aparelhosLoja.RegistrarAlertaAoConcluirAsync(
                    id,
                    existente.Imei,
                    existente.ContatoNome,
                    existente.Situacao,
                    request.AlertaPermanenteInformado,
                    request.AlertaPermanente,
                    request.ValorAssistenciaInformado,
                    request.ValorAssistencia,
                    existente.ContatoId);
            }
            await _service.AlterarSituacaoAsync(
                id,
                request.Situacao,
                request.MotivoCancelamento,
                request.DataPrazoPeca,
                tecnicoNome,
                permitirOsFinalizada: UsuarioEhAdminOuRoot(),
                categoriaCancelamento: request.CategoriaCancelamento,
                categoriaRetorno: request.CategoriaRetorno,
                motivoRetorno: request.MotivoRetorno,
                retornoDaPecaTrocada: request.RetornoDaPecaTrocada,
                valorCobrado: request.ValorCobrado,
                meioPagamento: request.MeioPagamento);
            return NoContent();
        }
        catch (UnauthorizedAccessException ex)
        {
            return StatusCode(StatusCodes.Status403Forbidden, new { erro = ex.Message });
        }
        catch (KeyNotFoundException)
        {
            return NotFound(new { erro = "Ordem de serviço não encontrada." });
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { erro = ex.Message });
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { erro = ex.Message });
        }
    }

    [HttpPatch("{id:long}/tecnico")]
    public async Task<IActionResult> AlterarTecnico(long id, [FromBody] AlterarTecnicoRequest request)
    {
        try
        {
            await GarantirAcessoOsAsync(id);
            var existente = await _localRepo.ObterPorBlingIdAsync(id)
                ?? throw new KeyNotFoundException($"Ordem de Serviço {id} não encontrada.");
            if (OsSituacaoHelper.EhFinalizada(existente.Situacao) && !UsuarioEhAdminOuRoot())
                throw new InvalidOperationException("Não é possível trocar o técnico de uma OS concluída ou cancelada.");

            var tecnicoNome = await TecnicoDaSituacaoAsync(existente.Situacao, request?.TecnicoNome);
            await OsOrdemValidacao.ValidarTecnicoAsync(existente.Situacao, tecnicoNome, _tecnicos);
            await _service.AlterarTecnicoAsync(id, tecnicoNome);
            return NoContent();
        }
        catch (UnauthorizedAccessException ex)
        {
            return StatusCode(StatusCodes.Status403Forbidden, new { erro = ex.Message });
        }
        catch (KeyNotFoundException)
        {
            return NotFound(new { erro = "Ordem de serviço não encontrada." });
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { erro = ex.Message });
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { erro = ex.Message });
        }
    }

    [HttpPatch("{id:long}/justificativa-atraso")]
    public async Task<IActionResult> JustificarAtraso(long id, [FromBody] JustificarAtrasoRequest request)
    {
        try
        {
            await GarantirAcessoOsAsync(id);
            await _service.JustificarAtrasoAsync(id, request.JustificativaAtraso);
            return NoContent();
        }
        catch (UnauthorizedAccessException ex)
        {
            return StatusCode(StatusCodes.Status403Forbidden, new { erro = ex.Message });
        }
        catch (KeyNotFoundException)
        {
            return NotFound();
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { erro = ex.Message });
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { erro = ex.Message });
        }
    }

    /// <summary>Retorna apenas os dados locais (MongoDB) de uma OS.</summary>
    [HttpGet("{id:long}/local")]
    public async Task<IActionResult> ObterLocal(long id)
    {
        var local = await _localRepo.ObterPorBlingIdAsync(id);
        if (local is null) return NotFound();
        return Ok(local);
    }

    /// <summary>Salva/atualiza os dados locais (MongoDB) de uma OS sem chamar o Bling.</summary>
    [HttpPut("{id:long}/local")]
    public async Task<IActionResult> SalvarLocal(long id, [FromBody] OsLocalDataDto dto)
    {
        var existente = await _localRepo.ObterPorBlingIdAsync(id);
        var local = existente ?? new OsLocalData { BlingId = id };

        local.ContatoAviso = dto.ContatoAviso;
        local.Imei = dto.Imei;
        local.CpfCnpj = dto.CpfCnpj;
        local.Retorno = dto.Retorno;
        local.DataConclusao = dto.DataConclusao;
        local.ObservacoesInternas = dto.ObservacoesInternas;

        await _localRepo.SalvarAsync(local);
        return Ok(local);
    }

    /// <summary>Gera link/QR de recepção mobile (fotos + senha do aparelho).</summary>
    [HttpPost("{id:long}/intake/token")]
    public async Task<IActionResult> GerarTokenIntake(
        long id,
        [FromQuery] string? appUrl,
        [FromServices] IOsIntakeService intake,
        [FromServices] IAppAuthService auth)
    {
        try
        {
            var resp = await intake.GerarTokenAsync(id, appUrl);
            var uid = User.FindFirstValue("uid")
                ?? User.FindFirstValue(ClaimTypes.NameIdentifier);
            if (!string.IsNullOrWhiteSpace(uid))
            {
                try
                {
                    var handoff = await auth.CriarHandoffQrAsync(uid);
                    var sep = resp.Url.Contains('?', StringComparison.Ordinal) ? '&' : '?';
                    resp.Url = $"{resp.Url}{sep}h={Uri.EscapeDataString(handoff)}";
                }
                catch
                {
                    // QR de intake continua válido sem sessão; só a transferência de login falha.
                }
            }

            return Ok(resp);
        }
        catch (KeyNotFoundException)
        {
            return NotFound(new { erro = "Ordem de serviço não encontrada." });
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { erro = ex.Message });
        }
    }

    /// <summary>Envia foto do aparelho pelo balcão (desktop).</summary>
    [HttpPost("{id:long}/fotos")]
    [RequestSizeLimit(15 * 1024 * 1024)]
    public async Task<IActionResult> EnviarFoto(
        long id,
        IFormFile arquivo,
        [FromForm] string? categoria,
        [FromForm] string? descricaoFoco,
        [FromServices] IOsIntakeService intake)
    {
        if (arquivo is null || arquivo.Length == 0)
            return BadRequest(new { erro = "Nenhuma imagem enviada." });

        try
        {
            var uploadsRoot = Path.Combine(_env.ContentRootPath, "uploads");
            var foto = await intake.AdicionarFotoPorOsIdAsync(id, arquivo, uploadsRoot, categoria, descricaoFoco);
            return Ok(foto);
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { erro = ex.Message });
        }
        catch (Exception ex) when (ex is InvalidOperationException or ArgumentException)
        {
            return BadRequest(new { erro = ex.Message });
        }
    }

    /// <summary>Altera o ângulo/categoria de uma foto já anexada.</summary>
    [HttpPatch("{id:long}/fotos/{fotoId}")]
    public async Task<IActionResult> AtualizarCategoriaFoto(
        long id,
        string fotoId,
        [FromBody] AtualizarCategoriaFotoRequest body,
        [FromServices] IOsIntakeService intake)
    {
        try
        {
            var foto = await intake.AtualizarCategoriaFotoAsync(id, fotoId, body?.Categoria, body?.DescricaoFoco);
            return Ok(foto);
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { erro = ex.Message });
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { erro = ex.Message });
        }
    }

    /// <summary>Remove foto do aparelho da OS.</summary>
    [HttpDelete("{id:long}/fotos/{fotoId}")]
    public async Task<IActionResult> RemoverFoto(long id, string fotoId, [FromServices] IOsIntakeService intake)
    {
        try
        {
            var uploadsRoot = Path.Combine(_env.ContentRootPath, "uploads");
            await intake.RemoverFotoAsync(id, fotoId, uploadsRoot);
            return NoContent();
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { erro = ex.Message });
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { erro = ex.Message });
        }
    }

    private async Task VincularCustoAparelhoAsync(BlingOrdemServico os, BlingOrdemServico enviado)
    {
        try
        {
            if (os.Itens is not { Count: > 0 } && enviado.Itens is { Count: > 0 })
                os.Itens = enviado.Itens;
            if (string.IsNullOrWhiteSpace(os.Imei))
                os.Imei = enviado.Imei;
            if (string.IsNullOrWhiteSpace(os.Numero))
                os.Numero = enviado.Numero;
            os.Id ??= enviado.Id;
            if (string.IsNullOrWhiteSpace(os.Defeito))
                os.Defeito = enviado.Defeito;
            if (OsSituacaoHelper.EhFinalizada(enviado.Situacao) || string.IsNullOrWhiteSpace(os.Situacao))
                os.Situacao = enviado.Situacao;
            os.Contato ??= enviado.Contato;
            os.ValorAssistenciaInformado = enviado.ValorAssistenciaInformado;
            os.ValorAssistencia = enviado.ValorAssistencia;
            await _aparelhosLoja.RegistrarCustoOsAsync(os);
        }
        catch (Exception ex)
        {
            Console.WriteLine($"[aparelhos-loja] custo da OS {os.Id} não vinculado: {ex.Message}");
        }
    }

    private async Task GarantirAcessoOsAsync(long id)
    {
        var local = await _localRepo.ObterPorBlingIdAsync(id)
            ?? throw new KeyNotFoundException($"OS {id} não encontrada.");
        LojaAcessoHelper.GarantirAcesso(User, local.LojaOrigem, "esta OS");
    }

    private bool UsuarioEhAdminOuRoot() =>
        User.IsInRole(AppRoles.Admin) || User.IsInRole(AppRoles.Root);

    /// <summary>
    /// Reparo avançado em placa grava o nome cadastrado do técnico Rômulo.
    /// Nas demais situações o técnico informado segue inalterado.
    /// </summary>
    private async Task<string?> TecnicoDaSituacaoAsync(string? situacao, string? tecnicoNome)
    {
        if (!OsSituacaoHelper.EhReparoAvancadoPlaca(situacao))
            return tecnicoNome;

        var ativos = await _tecnicos.ListarAsync(apenasAtivos: true);
        var cadastrado = ativos.FirstOrDefault(t =>
            OsSituacaoHelper.NomesEquivalentes(t.Nome, OsSituacaoHelper.TecnicoReparoAvancadoPlaca));
        return cadastrado?.Nome ?? OsSituacaoHelper.TecnicoReparoAvancadoPlaca;
    }
}

public record AlterarSituacaoRequest(
    string Situacao,
    string? MotivoCancelamento = null,
    string? CategoriaCancelamento = null,
    DateTime? DataPrazoPeca = null,
    string? TecnicoNome = null,
    bool AlertaPermanenteInformado = false,
    string? AlertaPermanente = null,
    bool ValorAssistenciaInformado = false,
    decimal? ValorAssistencia = null,
    string? CategoriaRetorno = null,
    string? MotivoRetorno = null,
    bool? RetornoDaPecaTrocada = null,
    decimal? ValorCobrado = null,
    string? MeioPagamento = null);
public record AlterarTecnicoRequest(string? TecnicoNome);
public record JustificarAtrasoRequest(string JustificativaAtraso);
public record AtualizarCategoriaFotoRequest(string? Categoria, string? DescricaoFoco = null);
