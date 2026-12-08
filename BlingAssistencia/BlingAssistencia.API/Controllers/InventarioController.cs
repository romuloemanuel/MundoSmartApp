using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using MundoSmart.BlingAssistencia.API.Models.Mongo;
using MundoSmart.BlingAssistencia.API.Services;

namespace MundoSmart.BlingAssistencia.API.Controllers;

[ApiController]
[Authorize]
[Route("api/inventario")]
public class InventarioController : ControllerBase
{
    private readonly IInventarioService _svc;

    public InventarioController(IInventarioService svc) => _svc = svc;

    [HttpGet]
    public Task<IActionResult> Painel() =>
        Exec(() => _svc.PainelAsync(UsuarioId(), EhAdmin()));

    [HttpGet("busca-modelos")]
    [Authorize(Roles = AppRoles.AdminOuRoot)]
    public async Task<IActionResult> BuscarModelos([FromQuery] string? termo)
    {
        var lista = await _svc.BuscarModelosAsync(termo);
        return Ok(lista);
    }

    [HttpGet("{id}")]
    [Authorize(Roles = AppRoles.AdminOuRoot)]
    public Task<IActionResult> Consultar(string id) =>
        Exec(() => _svc.ConsultarAsync(id, UsuarioId(), true));

    [HttpPost]
    public Task<IActionResult> Abrir([FromBody] AbrirInventarioRequest body) =>
        Exec(() => _svc.AbrirAsync(body.Nome, UsuarioId(), UsuarioNome(), EhAdmin()));

    [HttpPost("{id}/finalizar")]
    [Authorize(Roles = AppRoles.AdminOuRoot)]
    public Task<IActionResult> Finalizar(string id) =>
        Exec(() => _svc.FinalizarAsync(id, UsuarioId(), UsuarioNome()));

    [HttpPost("{id}/etapas/{etapaId}/comecar")]
    public Task<IActionResult> Comecar(string id, string etapaId) =>
        Exec(() => _svc.ComecarAsync(id, etapaId, UsuarioId(), UsuarioNome(), EhAdmin()));

    [HttpPost("{id}/etapas/{etapaId}/devolver")]
    [Authorize(Roles = AppRoles.AdminOuRoot)]
    public Task<IActionResult> Devolver(string id, string etapaId) =>
        Exec(() => _svc.DevolverAsync(id, etapaId, UsuarioId(), true));

    [HttpPost("{id}/etapas/{etapaId}/sair")]
    public Task<IActionResult> Sair(string id, string etapaId) =>
        Exec(() => _svc.SairAsync(id, etapaId, UsuarioId(), EhAdmin()));

    [HttpPost("{id}/etapas/{etapaId}/reabrir")]
    [Authorize(Roles = AppRoles.AdminOuRoot)]
    public Task<IActionResult> Reabrir(string id, string etapaId) =>
        Exec(() => _svc.ReabrirAsync(id, etapaId, UsuarioId(), true));

    [HttpPost("{id}/itens/{itemId}/contar")]
    public Task<IActionResult> Contar(string id, string itemId, [FromBody] ContarInventarioRequest body) =>
        Exec(() => _svc.ContarAsync(id, itemId, body.Quantidade, body.Ajustar, body.Origem ?? "individual", UsuarioId(), UsuarioNome(), EhAdmin(), body.SistemaAntes));

    [HttpGet("{id}/itens/{itemId}/lotes")]
    public Task<IActionResult> Lotes(string id, string itemId) =>
        Exec(() => _svc.ListarLotesItemAsync(id, itemId, UsuarioId()));

    [HttpGet("{id}/itens/{itemId}/os")]
    public Task<IActionResult> OsRetirada(string id, string itemId, [FromQuery] string loteId) =>
        Exec(() => _svc.ListarOsRetiradaAsync(id, itemId, loteId, UsuarioId()));

    [HttpPost("{id}/itens/{itemId}/lotes/{loteId}/incluir")]
    public Task<IActionResult> IncluirLote(string id, string itemId, string loteId) =>
        Exec(() => _svc.IncluirNoLoteAsync(id, itemId, loteId, UsuarioId(), UsuarioNome()));

    [HttpPost("{id}/itens/{itemId}/lotes/{loteId}/diminuir")]
    public Task<IActionResult> DiminuirLote(string id, string itemId, string loteId) =>
        Exec(() => _svc.DiminuirLoteAsync(id, itemId, loteId, UsuarioId(), UsuarioNome()));

    [HttpPost("{id}/itens/{itemId}/lotes/{loteId}/ok")]
    public Task<IActionResult> OkLote(string id, string itemId, string loteId) =>
        Exec(() => _svc.ValidarLoteAsync(id, itemId, loteId, UsuarioId(), UsuarioNome(), EhAdmin()));

    [HttpPost("{id}/itens/{itemId}/lotes/{loteId}/retirar")]
    public Task<IActionResult> RetirarLote(string id, string itemId, string loteId, [FromBody] RetirarLoteRequest body) =>
        Exec(() => _svc.RetirarDoLoteAsync(id, itemId, loteId, body.OsId, UsuarioId(), UsuarioNome()));

    [HttpPost("{id}/etapas/{etapaId}/zeradas/validar")]
    public Task<IActionResult> ValidarZeradas(string id, string etapaId) =>
        Exec(() => _svc.ValidarZeradasAsync(id, etapaId, UsuarioId(), UsuarioNome(), EhAdmin()));

    [HttpPost("{id}/etapas/{etapaId}/zerados")]
    public Task<IActionResult> Zerados(string id, string etapaId) =>
        Exec(() => _svc.ConfirmarZeradosAsync(id, etapaId, UsuarioId(), UsuarioNome(), EhAdmin()));

    [HttpGet("{id}/etapas/{etapaId}")]
    [Authorize(Roles = AppRoles.AdminOuRoot)]
    public Task<IActionResult> Detalhe(string id, string etapaId) =>
        Exec(() => _svc.DetalheEtapaAsync(id, etapaId));

    [HttpPost("fora")]
    [Authorize(Roles = AppRoles.AdminOuRoot)]
    public Task<IActionResult> Fora([FromBody] ForaInventarioRequest body) =>
        Exec(() => _svc.AlterarForaAsync(body.ModeloId, body.Fora, UsuarioId(), true));

    private async Task<IActionResult> Exec<T>(Func<Task<T>> acao)
    {
        try
        {
            return Ok(await acao());
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { erro = ex.Message });
        }
    }

    private bool EhAdmin() =>
        User.IsInRole(AppRoles.Admin) || User.IsInRole(AppRoles.Root);

    private string UsuarioId() =>
        User.FindFirst("uid")?.Value
        ?? User.FindFirst(ClaimTypes.NameIdentifier)?.Value
        ?? "";

    private string UsuarioNome() =>
        User.FindFirst("nome")?.Value
        ?? User.FindFirst(ClaimTypes.Name)?.Value
        ?? "Usuário";
}

public class AbrirInventarioRequest
{
    public string Nome { get; set; } = "";
    public List<string>? ParticipanteIds { get; set; }
}

public class ContarInventarioRequest
{
    public int Quantidade { get; set; }
    public bool? Ajustar { get; set; }
    public string? Origem { get; set; }
    public int? SistemaAntes { get; set; }
}

public class RetirarLoteRequest
{
    public string OsId { get; set; } = "";
}

public class ForaInventarioRequest
{
    public string ModeloId { get; set; } = "";
    public bool Fora { get; set; }
}
