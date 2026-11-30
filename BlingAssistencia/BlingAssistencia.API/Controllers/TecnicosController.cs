using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using MundoSmart.BlingAssistencia.API.Models.Mongo;
using MundoSmart.BlingAssistencia.API.Repositories;

namespace MundoSmart.BlingAssistencia.API.Controllers;

[ApiController]
[Route("api/tecnicos")]
public class TecnicosController : ControllerBase
{
    private readonly ITecnicoRepository _repo;
    private readonly IOsLocalRepository _os;
    private readonly ITarefaRepository _tarefas;
    private readonly IUsuarioRepository _usuarios;

    public TecnicosController(
        ITecnicoRepository repo,
        IOsLocalRepository os,
        ITarefaRepository tarefas,
        IUsuarioRepository usuarios)
    {
        _repo = repo;
        _os = os;
        _tarefas = tarefas;
        _usuarios = usuarios;
    }

    [HttpGet]
    public async Task<IActionResult> Listar([FromQuery] bool? ativos)
        => Ok(await _repo.ListarAsync(ativos));

    [HttpGet("{id}")]
    public async Task<IActionResult> Obter(string id)
    {
        var tecnico = await _repo.ObterAsync(id);
        return tecnico is null ? NotFound() : Ok(tecnico);
    }

    [Authorize(Roles = AppRoles.AdminOuRoot)]
    [HttpPost]
    public async Task<IActionResult> Criar([FromBody] TecnicoRequest req)
    {
        try
        {
            var criado = await _repo.CriarAsync(req.Nome ?? "");
            return Ok(criado);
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

    [Authorize(Roles = AppRoles.AdminOuRoot)]
    [HttpPut("{id}")]
    public async Task<IActionResult> Atualizar(string id, [FromBody] TecnicoRequest req)
    {
        try
        {
            var anterior = await _repo.ObterAsync(id);
            var atualizado = await _repo.AtualizarAsync(id, req.Nome ?? "", req.Ativo ?? true);
            if (atualizado is null) return NotFound();
            if (anterior is not null
                && !string.Equals(anterior.Nome, atualizado.Nome, StringComparison.Ordinal))
            {
                await _os.RenomearTecnicoAsync(anterior.Nome, atualizado.Nome);
                await _tarefas.RenomearDonoAsync(id, anterior.Nome, atualizado.Nome);
            }
            return Ok(atualizado);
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

    [Authorize(Roles = AppRoles.AdminOuRoot)]
    [HttpDelete("{id}")]
    public async Task<IActionResult> Excluir(string id)
    {
        var ok = await _repo.ExcluirAsync(id);
        if (!ok) return NotFound();
        await _usuarios.LiberarTecnicoAsync(id, null);
        return NoContent();
    }
}

public record TecnicoRequest(string? Nome, bool? Ativo = true);
