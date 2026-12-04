using Microsoft.AspNetCore.Mvc;
using MundoSmart.BlingAssistencia.API.Models.Mongo;
using MundoSmart.BlingAssistencia.API.Repositories;

namespace MundoSmart.BlingAssistencia.API.Controllers;

[ApiController]
[Route("api/quadro")]
public class QuadroController : ControllerBase
{
    private readonly IQuadroColunaRepository _colunas;
    private readonly IOsQuadroRepository _osQuadro;
    private readonly ITarefaRepository _tarefas;

    public QuadroController(
        IQuadroColunaRepository colunas,
        IOsQuadroRepository osQuadro,
        ITarefaRepository tarefas)
    {
        _colunas = colunas;
        _osQuadro = osQuadro;
        _tarefas = tarefas;
    }

    [HttpGet("colunas")]
    public async Task<IActionResult> ListarColunas([FromQuery] string? quadro)
        => Ok(await _colunas.ListarAsync(string.IsNullOrWhiteSpace(quadro) ? null : QuadroTipos.Normalizar(quadro)));

    [HttpPost("colunas")]
    public async Task<IActionResult> CriarColuna([FromBody] QuadroColunaSalvarRequest req)
    {
        if (!EhAdmin()) return StatusCode(StatusCodes.Status403Forbidden, new { erro = "Só administrador altera as etapas." });
        try
        {
            var criada = await _colunas.CriarAsync(req.Nome ?? "", req.Cor ?? "", req.Quadro);
            return Ok(criada);
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { erro = ex.Message });
        }
        catch (InvalidOperationException ex)
        {
            return Conflict(new { erro = ex.Message });
        }
    }

    [HttpPut("colunas/{id}")]
    public async Task<IActionResult> AtualizarColuna(string id, [FromBody] QuadroColunaSalvarRequest req)
    {
        if (!EhAdmin()) return StatusCode(StatusCodes.Status403Forbidden, new { erro = "Só administrador altera as etapas." });
        try
        {
            var salva = await _colunas.AtualizarAsync(id, req.Nome ?? "", req.Cor ?? "");
            return salva is null ? NotFound() : Ok(salva);
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { erro = ex.Message });
        }
        catch (InvalidOperationException ex)
        {
            return Conflict(new { erro = ex.Message });
        }
    }

    [HttpPost("colunas/reordenar")]
    public async Task<IActionResult> ReordenarColunas([FromBody] QuadroColunasOrdemRequest req)
    {
        if (!EhAdmin()) return StatusCode(StatusCodes.Status403Forbidden, new { erro = "Só administrador altera as etapas." });
        try
        {
            var ids = (req.Ids ?? []).Where(x => !string.IsNullOrWhiteSpace(x)).Select(x => x.Trim()).ToList();
            if (ids.Count == 0) return BadRequest(new { erro = "Nenhuma etapa para ordenar." });
            await _colunas.ReordenarAsync(ids);
            return NoContent();
        }
        catch (InvalidOperationException ex)
        {
            return NotFound(new { erro = ex.Message });
        }
    }

    [HttpDelete("colunas/{id}")]
    public async Task<IActionResult> ExcluirColuna(string id)
    {
        if (!EhAdmin()) return StatusCode(StatusCodes.Status403Forbidden, new { erro = "Só administrador altera as etapas." });
        var alvo = await _colunas.ObterAsync(id);
        if (alvo is null) return NotFound();
        var tipo = QuadroTipos.Normalizar(alvo.Quadro);
        var colunas = await _colunas.ListarAsync(tipo);
        if (colunas.Count <= 1)
            return BadRequest(new { erro = "Mantenha ao menos uma etapa." });

        var destino = colunas.First(c => c.Id != id);
        if (tipo == QuadroTipos.Os)
        {
            await _osQuadro.MoverColunaAsync(id, destino.Id!);
        }
        else
        {
            await _tarefas.MoverColunaAsync(id, destino.Id!);
            if (!string.IsNullOrWhiteSpace(alvo.Chave))
                await _tarefas.MoverColunaAsync(alvo.Chave, destino.Id!);
        }
        await _colunas.ExcluirAsync(id);
        return NoContent();
    }

    [HttpGet("os")]
    public async Task<IActionResult> ListarOs()
        => Ok(await _osQuadro.ListarAsync());

    [HttpPost("os/reordenar")]
    public async Task<IActionResult> ReordenarOs([FromBody] OsQuadroReordenarRequest req)
    {
        try
        {
            var colunas = await _colunas.ListarAsync(QuadroTipos.Os);
            var itens = (req.Itens ?? [])
                .Where(x => x.OsId > 0)
                .Select(x =>
                {
                    var coluna = colunas.FirstOrDefault(c => c.Id == x.ColunaId || c.Chave == x.ColunaId);
                    return new OsQuadroData
                    {
                        OsId = x.OsId,
                        ColunaId = coluna?.Id ?? "",
                        Ordem = x.Ordem,
                        Puxada = x.Puxada,
                    };
                })
                .Where(x => !string.IsNullOrEmpty(x.ColunaId))
                .ToList();

            if (itens.Count == 0)
                return BadRequest(new { erro = "Nenhuma ordem de serviço para mover." });

            await _osQuadro.SalvarVariasAsync(itens);
            return NoContent();
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { erro = ex.Message });
        }
    }

    private bool EhAdmin() =>
        User.IsInRole(AppRoles.Admin) || User.IsInRole(AppRoles.Root);
}

public record QuadroColunaSalvarRequest(string? Nome, string? Cor, string? Quadro);
public record QuadroColunasOrdemRequest(List<string>? Ids);
public record OsQuadroMoverItem(long OsId, string? ColunaId, int Ordem, bool Puxada = false);
public record OsQuadroReordenarRequest(List<OsQuadroMoverItem>? Itens);
