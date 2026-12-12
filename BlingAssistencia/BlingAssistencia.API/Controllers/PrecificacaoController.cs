using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using MundoSmart.BlingAssistencia.API.Models.Mongo;
using MundoSmart.BlingAssistencia.API.Repositories;
using MundoSmart.BlingAssistencia.API.Services;

namespace MundoSmart.BlingAssistencia.API.Controllers;

[ApiController]
[Route("api/precificacao")]
public class PrecificacaoController : ControllerBase
{
    private readonly IPrecificacaoRepository _precificacao;
    private readonly ICotacaoDolarService _cotacao;

    public PrecificacaoController(IPrecificacaoRepository precificacao, ICotacaoDolarService cotacao)
    {
        _precificacao = precificacao;
        _cotacao = cotacao;
    }

    [HttpGet]
    public async Task<ActionResult<PrecificacaoData>> Obter(CancellationToken cancellationToken)
    {
        return Ok(await _precificacao.ObterAsync(cancellationToken));
    }

    [Authorize(Roles = AppRoles.AdminOuRoot)]
    [HttpPut("regras")]
    public async Task<ActionResult<PrecificacaoData>> SalvarRegras(
        [FromBody] PrecificacaoRegrasPedido? pedido,
        CancellationToken cancellationToken)
    {
        if (pedido == null)
            return BadRequest(new { erro = "Informe a desvalorização." });

        return Ok(await _precificacao.SalvarRegrasAsync(pedido, cancellationToken));
    }

    [Authorize(Roles = AppRoles.AdminOuRoot)]
    [HttpPut("depreciacao")]
    public async Task<IActionResult> SalvarDepreciacao(
        [FromBody] PrecificacaoDepreciacaoPedido? pedido,
        CancellationToken cancellationToken)
    {
        if (pedido == null || string.IsNullOrWhiteSpace(pedido.ModeloId) || string.IsNullOrWhiteSpace(pedido.Modelo))
            return BadRequest(new { erro = "Escolha o modelo." });

        pedido.ModeloId = pedido.ModeloId.Trim();
        pedido.Modelo = pedido.Modelo.Trim();
        pedido.MarcaId = (pedido.MarcaId ?? string.Empty).Trim();
        pedido.Marca = (pedido.Marca ?? string.Empty).Trim();

        if (pedido.ModeloId.Length > 80 || pedido.Modelo.Length > 120 || pedido.Marca.Length > 80)
            return BadRequest(new { erro = "O modelo informado não é válido." });

        var depreciacao = new PrecificacaoDepreciacaoData
        {
            Id = pedido.ModeloId,
            MarcaId = pedido.MarcaId,
            Marca = pedido.Marca,
            ModeloId = pedido.ModeloId,
            Modelo = pedido.Modelo,
            PercentualPorPonto = PrecificacaoPadrao.Limitar(pedido.PercentualPorPonto, 5m),
            AdicionalNaoOriginal = PrecificacaoPadrao.Limitar(pedido.AdicionalNaoOriginal, 80m),
            Itens = PrecificacaoPadrao.Mesclar(pedido.Itens),
            ValorDolar = PrecificacaoPadrao.LimitarDolar(pedido.ValorDolar),
            ValorReais = PrecificacaoPadrao.Limitar(pedido.ValorReais, 100_000m),
            Avarias = PrecificacaoPadrao.MesclarAvarias(pedido.Avarias),
            Checklist = pedido.Checklist == null ? null : PrecificacaoPadrao.MesclarChecklist(pedido.Checklist, null),
            Cores = pedido.Cores == null ? null : PrecificacaoPadrao.MesclarCores(pedido.Cores),
        };

        return Ok(await _precificacao.SalvarDepreciacaoAsync(depreciacao, cancellationToken));
    }

    [Authorize(Roles = AppRoles.AdminOuRoot)]
    [HttpDelete("depreciacao")]
    public async Task<IActionResult> ExcluirDepreciacao([FromQuery] string? id, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(id))
            return BadRequest(new { erro = "Informe o modelo." });

        var doc = await _precificacao.ExcluirDepreciacaoAsync(id.Trim(), cancellationToken);
        if (doc == null)
            return BadRequest(new { erro = "Esse modelo não tem depreciação cadastrada." });

        return Ok(doc);
    }

    [Authorize(Roles = AppRoles.AdminOuRoot)]
    [HttpPut("precos")]
    public async Task<IActionResult> SalvarPreco(
        [FromBody] PrecificacaoPrecoData? pedido,
        CancellationToken cancellationToken)
    {
        if (pedido == null || string.IsNullOrWhiteSpace(pedido.ModeloId) || string.IsNullOrWhiteSpace(pedido.Modelo))
            return BadRequest(new { erro = "Escolha o modelo." });

        var config = PrecificacaoPadrao.ConfiguracaoCanonica(pedido.Configuracao);
        if (config == null)
            return BadRequest(new { erro = "Escolha a configuração." });

        if (pedido.ValorBom <= 0)
            return BadRequest(new { erro = "Informe o valor de um aparelho bom." });

        if (pedido.ValorBom > 1_000_000m)
            return BadRequest(new { erro = "O valor informado é alto demais." });

        pedido.ModeloId = pedido.ModeloId.Trim();
        pedido.Modelo = pedido.Modelo.Trim();
        pedido.MarcaId = (pedido.MarcaId ?? string.Empty).Trim();
        pedido.Marca = (pedido.Marca ?? string.Empty).Trim();
        pedido.Configuracao = config;
        pedido.ValorBom = PrecificacaoPadrao.Limitar(pedido.ValorBom, 1_000_000m);
        pedido.Id = PrecificacaoPadrao.ChavePreco(pedido.ModeloId, config);

        if (pedido.ModeloId.Length > 80 || pedido.Modelo.Length > 120 || pedido.Marca.Length > 80)
            return BadRequest(new { erro = "O modelo informado não é válido." });

        return Ok(await _precificacao.SalvarPrecoAsync(pedido, cancellationToken));
    }

    [Authorize(Roles = AppRoles.AdminOuRoot)]
    [HttpPut("cotacao")]
    public async Task<IActionResult> SalvarCotacao(
        [FromBody] PrecificacaoCotacaoPedido? pedido,
        CancellationToken cancellationToken)
    {
        if (pedido == null || pedido.Valor <= 0)
            return BadRequest(new { erro = "Informe quantos reais vale um dólar." });

        if (pedido.Valor > 100m)
            return BadRequest(new { erro = "A cotação informada é alta demais." });

        return Ok(await _precificacao.SalvarCotacaoAsync(pedido.Valor, cancellationToken));
    }

    [Authorize(Roles = AppRoles.AdminOuRoot)]
    [HttpPost("cotacao/atualizar")]
    public async Task<IActionResult> AtualizarCotacao(CancellationToken cancellationToken)
    {
        var doc = await _cotacao.AtualizarAsync(cancellationToken);
        if (doc == null)
            return BadRequest(new { erro = "O Banco Central não devolveu a cotação agora. A última consulta válida continua valendo." });

        return Ok(doc);
    }

    [Authorize(Roles = AppRoles.AdminOuRoot)]
    [HttpDelete("precos")]
    public async Task<IActionResult> ExcluirPreco([FromQuery] string? id, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(id))
            return BadRequest(new { erro = "Informe o preço." });

        var doc = await _precificacao.ExcluirPrecoAsync(id.Trim(), cancellationToken);
        if (doc == null)
            return BadRequest(new { erro = "Esse preço não está no cadastro." });

        return Ok(doc);
    }
}
