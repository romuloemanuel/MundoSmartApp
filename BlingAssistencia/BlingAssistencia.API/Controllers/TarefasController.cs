using System.Globalization;
using System.Security.Claims;
using System.Text;
using Microsoft.AspNetCore.Mvc;
using MundoSmart.BlingAssistencia.API.Models.Mongo;
using MundoSmart.BlingAssistencia.API.Repositories;
using MundoSmart.BlingAssistencia.API.Services;

namespace MundoSmart.BlingAssistencia.API.Controllers;

[ApiController]
[Route("api/tarefas")]
public class TarefasController : ControllerBase
{
    private readonly ITarefaRepository _repo;
    private readonly ITecnicoRepository _tecnicos;
    private readonly IUsuarioRepository _usuarios;
    private readonly IQuadroColunaRepository _colunas;

    public TarefasController(
        ITarefaRepository repo,
        ITecnicoRepository tecnicos,
        IUsuarioRepository usuarios,
        IQuadroColunaRepository colunas)
    {
        _repo = repo;
        _tecnicos = tecnicos;
        _usuarios = usuarios;
        _colunas = colunas;
    }

    [HttpGet]
    public async Task<IActionResult> Listar([FromQuery] string? donoId)
    {
        IEnumerable<TarefaData> lista = await _repo.ListarAsync();
        var escopo = await EscopoAtualAsync();
        if (escopo.Restrito)
            lista = lista.Where(t => PodeVerTarefa(t, escopo));
        else if (!string.IsNullOrWhiteSpace(donoId))
            lista = lista.Where(t => t.DonoId == donoId.Trim());
        return Ok(lista);
    }

    [HttpPost]
    public async Task<IActionResult> Criar([FromBody] TarefaSalvarRequest req)
    {
        try
        {
            var doc = await MontarAsync(req, null);
            await AplicarDonoDoUsuarioAsync(doc);
            doc.CriadoPor = User.Identity?.Name;
            var criada = await _repo.CriarAsync(doc);
            return Ok(criada);
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { erro = ex.Message });
        }
    }

    [HttpPut("{id}")]
    public async Task<IActionResult> Atualizar(string id, [FromBody] TarefaSalvarRequest req)
    {
        try
        {
            var atual = await _repo.ObterAsync(id);
            if (atual is null) return NotFound();
            if (!await PodeVerAsync(atual)) return NotFound();

            var doc = await MontarAsync(req, atual);
            doc.Id = id;
            var escopo = await EscopoAtualAsync();
            if (escopo.Restrito && !EhDonoDireto(atual, escopo))
            {
                doc.DonoId = atual.DonoId;
                doc.DonoNome = atual.DonoNome;
                doc.SobreOs = true;
            }
            else
            {
                await AplicarDonoDoUsuarioAsync(doc);
            }
            var salva = await _repo.AtualizarAsync(doc);
            return salva is null ? NotFound() : Ok(salva);
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { erro = ex.Message });
        }
    }

    [HttpPost("reordenar")]
    public async Task<IActionResult> Reordenar([FromBody] TarefaReordenarRequest req)
    {
        try
        {
            var itens = (req.Itens ?? [])
                .Where(x => !string.IsNullOrWhiteSpace(x.Id))
                .Select(x => new TarefaOrdemItem(x.Id!.Trim(), (x.Coluna ?? "").Trim(), x.Ordem))
                .ToList();

            if (itens.Count == 0)
                return BadRequest(new { erro = "Nenhuma tarefa para reordenar." });

            var escopo = await EscopoAtualAsync();
            var colunas = await _colunas.ListarAsync(QuadroTipos.Tarefas);
            if (itens.Any(item => !colunas.Any(c => c.Id == item.Coluna || c.Chave == item.Coluna)))
                return BadRequest(new { erro = "Etapa inválida." });
            for (var i = 0; i < itens.Count; i++)
            {
                var colunaId = colunas.First(c => c.Id == itens[i].Coluna || c.Chave == itens[i].Coluna).Id!;
                itens[i] = itens[i] with { Coluna = colunaId };
            }

            if (escopo.Restrito)
            {
                foreach (var item in itens)
                {
                    var tarefa = await _repo.ObterAsync(item.Id);
                    if (tarefa is null || !PodeVerTarefa(tarefa, escopo))
                        return NotFound(new { erro = "Tarefa não encontrada." });
                }
            }

            await _repo.ReordenarAsync(itens);
            return NoContent();
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { erro = ex.Message });
        }
        catch (InvalidOperationException ex)
        {
            return NotFound(new { erro = ex.Message });
        }
    }

    [HttpDelete("{id}")]
    public async Task<IActionResult> Excluir(string id)
    {
        var atual = await _repo.ObterAsync(id);
        if (atual is null || !await PodeVerAsync(atual)) return NotFound();
        var escopo = await EscopoAtualAsync();
        if (escopo.Restrito && !EhDonoDireto(atual, escopo))
            return BadRequest(new { erro = "Só o dono pode excluir esta tarefa." });
        var ok = await _repo.ExcluirAsync(id);
        return ok ? NoContent() : NotFound();
    }

    /// <summary>Admin e Root veem todas. Os demais ficam nas tarefas do técnico vinculado ao usuário.</summary>
    private async Task<EscopoDono> EscopoAtualAsync()
    {
        if (User.IsInRole(AppRoles.Admin) || User.IsInRole(AppRoles.Root))
            return new EscopoDono(false, false, null, null);

        var userId = User.FindFirst("uid")?.Value
            ?? User.FindFirst(ClaimTypes.NameIdentifier)?.Value;
        if (string.IsNullOrWhiteSpace(userId))
            return new EscopoDono(true, false, null, null);

        var usuario = await _usuarios.ObterPorIdAsync(userId);
        if (usuario is null)
            return new EscopoDono(true, false, null, null);

        TecnicoData? tecnico = null;
        if (!string.IsNullOrWhiteSpace(usuario.TecnicoId))
            tecnico = await _tecnicos.ObterAsync(usuario.TecnicoId);
        if (tecnico is null || !tecnico.Ativo)
            tecnico = TecnicoDaConta.Achar(await _tecnicos.ListarAsync(apenasAtivos: true), usuario.Nome);

        return tecnico is null
            ? new EscopoDono(true, false, null, usuario.Nome)
            : new EscopoDono(true, !tecnico.ApenasTarefas, tecnico.Id, tecnico.Nome);
    }

    private async Task<bool> PodeVerAsync(TarefaData tarefa) =>
        PodeVerTarefa(tarefa, await EscopoAtualAsync());

    /// <summary>Tarefa comum: só o dono. Tarefa de ordem de serviço: qualquer técnico.</summary>
    private static bool PodeVerTarefa(TarefaData tarefa, EscopoDono escopo)
    {
        if (!escopo.Restrito) return true;
        if (tarefa.SobreOs && escopo.EhTecnico) return true;
        return EhDonoDireto(tarefa, escopo);
    }

    private static bool EhDonoDireto(TarefaData tarefa, EscopoDono escopo)
    {
        if (!string.IsNullOrEmpty(escopo.DonoId)
            && !string.IsNullOrEmpty(tarefa.DonoId)
            && string.Equals(tarefa.DonoId, escopo.DonoId, StringComparison.Ordinal))
            return true;
        return NomesIguais(tarefa.DonoNome, escopo.DonoNome);
    }

    /// <summary>Quem não é admin não escolhe outro dono: a tarefa fica com ele.</summary>
    private async Task AplicarDonoDoUsuarioAsync(TarefaData doc)
    {
        var escopo = await EscopoAtualAsync();
        if (!escopo.Restrito) return;
        if (string.IsNullOrEmpty(escopo.DonoId))
            throw new ArgumentException("Seu usuário precisa estar vinculado a um técnico para usar as tarefas.");
        doc.DonoId = escopo.DonoId;
        doc.DonoNome = escopo.DonoNome;
    }

    private static bool NomesIguais(string? a, string? b) =>
        string.Equals(SemAcento(a), SemAcento(b), StringComparison.OrdinalIgnoreCase);

    private static string SemAcento(string? valor)
    {
        if (string.IsNullOrWhiteSpace(valor)) return "";
        var form = valor.Trim().Normalize(NormalizationForm.FormD);
        var sb = new System.Text.StringBuilder(form.Length);
        foreach (var c in form)
        {
            if (CharUnicodeInfo.GetUnicodeCategory(c) != UnicodeCategory.NonSpacingMark)
                sb.Append(c);
        }
        return sb.ToString().Normalize(NormalizationForm.FormC);
    }

    private async Task<TarefaData> MontarAsync(TarefaSalvarRequest req, TarefaData? atual)
    {
        var titulo = (req.Titulo ?? "").Trim();
        if (titulo.Length == 0)
            throw new ArgumentException("Informe o título da tarefa.");
        if (titulo.Length > 160)
            throw new ArgumentException("O título pode ter no máximo 160 caracteres.");

        var descricao = (req.Descricao ?? "").Trim();
        if (descricao.Length > 4000)
            throw new ArgumentException("A descrição pode ter no máximo 4000 caracteres.");

        var coluna = await ResolverColunaAsync(req.Coluna);

        var prioridade = TarefaPrioridades.Normalizar(req.Prioridade);

        var prazo = (req.Prazo ?? "").Trim();
        if (prazo.Length > 0 && !DateTime.TryParseExact(prazo, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out _))
            throw new ArgumentException("Prazo inválido.");

        var (donoId, donoNome) = await ResolverDonoAsync(req.DonoId, req.DonoNome);
        var escopo = await EscopoAtualAsync();
        var sobreOs = req.SobreOs == true && (!escopo.Restrito || escopo.EhTecnico);
        if (sobreOs && await DonoSoDeTarefaComumAsync(donoId))
            throw new ArgumentException("Essa pessoa só executa tarefa comum, no quadro de tarefas.");

        return new TarefaData
        {
            Titulo = titulo,
            Descricao = descricao,
            DonoId = donoId,
            DonoNome = donoNome,
            SobreOs = sobreOs,
            Coluna = coluna,
            Prioridade = prioridade,
            Prazo = prazo.Length == 0 ? null : prazo,
            Ordem = req.Ordem ?? atual?.Ordem ?? -1,
        };
    }

    private async Task<string> ResolverColunaAsync(string? coluna)
    {
        var colunas = await _colunas.ListarAsync(QuadroTipos.Tarefas);
        if (colunas.Count == 0)
            throw new ArgumentException("Nenhuma etapa cadastrada.");

        var id = coluna?.Trim();
        if (string.IsNullOrEmpty(id))
            return colunas[0].Id!;

        var encontrada = colunas.FirstOrDefault(c =>
            string.Equals(c.Id, id, StringComparison.Ordinal)
            || string.Equals(c.Chave, id, StringComparison.Ordinal));
        if (encontrada?.Id is null)
            throw new ArgumentException("Etapa inválida.");
        return encontrada.Id;
    }

    private async Task<(string? Id, string? Nome)> ResolverDonoAsync(string? donoId, string? donoNome)
    {
        var id = donoId?.Trim();
        var nome = donoNome?.Trim();
        if (string.IsNullOrEmpty(id) && string.IsNullOrEmpty(nome))
            return (null, null);

        if (!string.IsNullOrEmpty(id))
        {
            var tecnico = await _tecnicos.ObterAsync(id);
            if (tecnico is null)
                throw new ArgumentException("Dono não encontrado.");
            return (tecnico.Id, tecnico.Nome);
        }

        var porNome = await _tecnicos.ObterPorNomeAtivoAsync(nome!);
        if (porNome is null)
            throw new ArgumentException("Escolha um responsável cadastrado.");
        return (porNome.Id, porNome.Nome);
    }

    private async Task<bool> DonoSoDeTarefaComumAsync(string? donoId)
    {
        if (string.IsNullOrWhiteSpace(donoId)) return false;
        var dono = await _tecnicos.ObterAsync(donoId);
        return dono?.ApenasTarefas == true;
    }
}

public record TarefaSalvarRequest(
    string? Titulo,
    string? Descricao,
    string? DonoId,
    string? DonoNome,
    string? Coluna,
    string? Prioridade,
    string? Prazo,
    int? Ordem,
    bool? SobreOs);

public record TarefaMoverItem(string? Id, string? Coluna, int Ordem);

public record TarefaReordenarRequest(List<TarefaMoverItem>? Itens);

readonly record struct EscopoDono(bool Restrito, bool EhTecnico, string? DonoId, string? DonoNome);
