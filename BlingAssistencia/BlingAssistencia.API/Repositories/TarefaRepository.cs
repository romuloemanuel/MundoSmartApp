using MongoDB.Driver;
using MundoSmart.BlingAssistencia.API.Infrastructure;
using MundoSmart.BlingAssistencia.API.Models.Mongo;

namespace MundoSmart.BlingAssistencia.API.Repositories;

public interface ITarefaRepository
{
    Task EnsureIndexesAsync(CancellationToken cancellationToken = default);
    Task<IReadOnlyList<TarefaData>> ListarAsync(CancellationToken cancellationToken = default);
    Task<TarefaData?> ObterAsync(string id, CancellationToken cancellationToken = default);
    Task<TarefaData> CriarAsync(TarefaData doc, CancellationToken cancellationToken = default);
    Task<TarefaData?> AtualizarAsync(TarefaData doc, CancellationToken cancellationToken = default);
    Task ReordenarAsync(IReadOnlyList<TarefaOrdemItem> itens, CancellationToken cancellationToken = default);
    Task MoverColunaAsync(string colunaOrigemId, string colunaDestinoId, CancellationToken cancellationToken = default);
    Task MigrarColunaAsync(string colunaAntiga, string colunaNovaId, CancellationToken cancellationToken = default);
    Task<bool> ExcluirAsync(string id, CancellationToken cancellationToken = default);
    /// <summary>Atualiza o nome do dono nas tarefas quando o técnico é renomeado.</summary>
    Task RenomearDonoAsync(string donoId, string nomeAntigo, string nomeNovo, CancellationToken cancellationToken = default);
}

public readonly record struct TarefaOrdemItem(string Id, string Coluna, int Ordem);

public class TarefaRepository : ITarefaRepository
{
    private readonly IMongoCollection<TarefaData> _collection;

    public TarefaRepository(MongoDbService mongo)
    {
        _collection = mongo.GetCollection<TarefaData>("tarefas");
    }

    public async Task EnsureIndexesAsync(CancellationToken cancellationToken = default)
    {
        var idx = new CreateIndexModel<TarefaData>(
            Builders<TarefaData>.IndexKeys
                .Ascending(x => x.Coluna)
                .Ascending(x => x.Ordem));
        await _collection.Indexes.CreateOneAsync(idx, cancellationToken: cancellationToken);
    }

    public async Task<IReadOnlyList<TarefaData>> ListarAsync(CancellationToken cancellationToken = default)
    {
        return await _collection.Find(FilterDefinition<TarefaData>.Empty)
            .SortBy(x => x.Coluna)
            .ThenBy(x => x.Ordem)
            .ThenBy(x => x.CriadoEm)
            .ToListAsync(cancellationToken);
    }

    public async Task<TarefaData?> ObterAsync(string id, CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(id)) return null;
        return await _collection.Find(x => x.Id == id).FirstOrDefaultAsync(cancellationToken);
    }

    public async Task<TarefaData> CriarAsync(TarefaData doc, CancellationToken cancellationToken = default)
    {
        doc.Id = null;
        doc.CriadoEm = DateTime.UtcNow;
        doc.AtualizadoEm = null;
        if (doc.Ordem < 0)
            doc.Ordem = await ProximaOrdemAsync(doc.Coluna, cancellationToken);
        await _collection.InsertOneAsync(doc, cancellationToken: cancellationToken);
        return doc;
    }

    public async Task<TarefaData?> AtualizarAsync(TarefaData doc, CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(doc.Id)) return null;
        var atual = await ObterAsync(doc.Id, cancellationToken);
        if (atual is null) return null;

        doc.CriadoEm = atual.CriadoEm;
        doc.CriadoPor = atual.CriadoPor;
        doc.AtualizadoEm = DateTime.UtcNow;
        await _collection.ReplaceOneAsync(x => x.Id == doc.Id, doc, cancellationToken: cancellationToken);
        return doc;
    }

    public async Task ReordenarAsync(IReadOnlyList<TarefaOrdemItem> itens, CancellationToken cancellationToken = default)
    {
        foreach (var item in itens)
        {
            if (string.IsNullOrWhiteSpace(item.Coluna))
                throw new ArgumentException("Etapa inválida.");

            var doc = await ObterAsync(item.Id, cancellationToken);
            if (doc is null)
                throw new InvalidOperationException("Tarefa não encontrada.");

            doc.Coluna = item.Coluna.Trim();
            doc.Ordem = item.Ordem;
            doc.AtualizadoEm = DateTime.UtcNow;
            await _collection.ReplaceOneAsync(x => x.Id == item.Id, doc, cancellationToken: cancellationToken);
        }
    }

    public async Task MoverColunaAsync(string colunaOrigemId, string colunaDestinoId, CancellationToken cancellationToken = default)
    {
        var update = Builders<TarefaData>.Update
            .Set(x => x.Coluna, colunaDestinoId)
            .Set(x => x.AtualizadoEm, DateTime.UtcNow);
        await _collection.UpdateManyAsync(x => x.Coluna == colunaOrigemId, update, cancellationToken: cancellationToken);
    }

    public async Task MigrarColunaAsync(string colunaAntiga, string colunaNovaId, CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(colunaAntiga) || colunaAntiga == colunaNovaId) return;
        await MoverColunaAsync(colunaAntiga, colunaNovaId, cancellationToken);
    }

    public async Task RenomearDonoAsync(
        string donoId,
        string nomeAntigo,
        string nomeNovo,
        CancellationToken cancellationToken = default)
    {
        var novo = (nomeNovo ?? "").Trim();
        if (novo.Length == 0) return;
        var update = Builders<TarefaData>.Update
            .Set(x => x.DonoNome, novo)
            .Set(x => x.AtualizadoEm, DateTime.UtcNow);
        if (!string.IsNullOrWhiteSpace(donoId))
            await _collection.UpdateManyAsync(x => x.DonoId == donoId, update, cancellationToken: cancellationToken);

        var antigo = (nomeAntigo ?? "").Trim();
        if (antigo.Length == 0 || string.Equals(antigo, novo, StringComparison.OrdinalIgnoreCase)) return;
        var peloNome = await _collection.Find(x => x.DonoNome != null && x.DonoNome != "")
            .Project(x => new { x.Id, x.DonoNome })
            .ToListAsync(cancellationToken);
        var ids = peloNome
            .Where(x => string.Equals(x.DonoNome, antigo, StringComparison.OrdinalIgnoreCase))
            .Select(x => x.Id)
            .Where(id => !string.IsNullOrWhiteSpace(id))
            .ToList();
        if (ids.Count == 0) return;
        await _collection.UpdateManyAsync(x => ids.Contains(x.Id), update, cancellationToken: cancellationToken);
    }

    public async Task<bool> ExcluirAsync(string id, CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(id)) return false;
        var result = await _collection.DeleteOneAsync(x => x.Id == id, cancellationToken);
        return result.DeletedCount > 0;
    }

    private async Task<int> ProximaOrdemAsync(string coluna, CancellationToken cancellationToken)
    {
        var ultima = await _collection.Find(x => x.Coluna == coluna)
            .SortByDescending(x => x.Ordem)
            .Limit(1)
            .FirstOrDefaultAsync(cancellationToken);
        return ultima is null ? 0 : ultima.Ordem + 1;
    }
}
