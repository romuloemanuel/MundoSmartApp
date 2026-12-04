using System.Globalization;
using System.Text;
using MongoDB.Driver;
using MundoSmart.BlingAssistencia.API.Infrastructure;
using MundoSmart.BlingAssistencia.API.Models.Mongo;

namespace MundoSmart.BlingAssistencia.API.Repositories;

public interface IQuadroColunaRepository
{
    Task EnsureIndexesAsync(CancellationToken cancellationToken = default);
    Task<IReadOnlyList<QuadroColunaData>> ListarAsync(string? quadro = null, CancellationToken cancellationToken = default);
    Task<QuadroColunaData?> ObterAsync(string id, CancellationToken cancellationToken = default);
    Task GarantirPadraoAsync(CancellationToken cancellationToken = default);
    Task GarantirEtapasOsAsync(CancellationToken cancellationToken = default);
    Task<QuadroColunaData> CriarAsync(string nome, string cor, string? quadro = null, CancellationToken cancellationToken = default);
    Task<QuadroColunaData?> AtualizarAsync(string id, string nome, string cor, CancellationToken cancellationToken = default);
    Task ReordenarAsync(IReadOnlyList<string> ids, CancellationToken cancellationToken = default);
    Task<bool> ExcluirAsync(string id, CancellationToken cancellationToken = default);
}

public interface IOsQuadroRepository
{
    Task EnsureIndexesAsync(CancellationToken cancellationToken = default);
    Task<IReadOnlyList<OsQuadroData>> ListarAsync(CancellationToken cancellationToken = default);
    Task SalvarVariasAsync(IReadOnlyList<OsQuadroData> itens, CancellationToken cancellationToken = default);
    Task MoverColunaAsync(string colunaOrigemId, string colunaDestinoId, CancellationToken cancellationToken = default);
}

public class QuadroColunaRepository : IQuadroColunaRepository
{
    private static readonly (string? Chave, string Nome, string Cor)[] PadraoTarefas =
    [
        ("a_fazer", "A fazer", "#64748b"),
        ("em_andamento", "Em andamento", "#2563eb"),
        ("aguardando", "Aguardando", "#d97706"),
        ("concluida", "Concluída", "#15803d"),
    ];

    private static readonly (string? Chave, string Nome, string Cor)[] PadraoOs =
    [
        (null, "Backlog", "#475569"),
        (null, "Entrada", "#64748b"),
        (null, "Na bancada", "#2563eb"),
        (null, "Aguardando peça", "#b45309"),
        (null, "Aguardando aprovação", "#7c3aed"),
        (null, "Aguardando", "#d97706"),
        (null, "Pronto", "#15803d"),
    ];

    private readonly IMongoCollection<QuadroColunaData> _collection;

    public QuadroColunaRepository(MongoDbService mongo)
    {
        _collection = mongo.GetCollection<QuadroColunaData>("quadro_colunas");
    }

    public async Task EnsureIndexesAsync(CancellationToken cancellationToken = default)
    {
        var idx = new CreateIndexModel<QuadroColunaData>(
            Builders<QuadroColunaData>.IndexKeys.Ascending(x => x.Ordem));
        await _collection.Indexes.CreateOneAsync(idx, cancellationToken: cancellationToken);
    }

    public async Task<IReadOnlyList<QuadroColunaData>> ListarAsync(string? quadro = null, CancellationToken cancellationToken = default)
    {
        var filtro = string.IsNullOrWhiteSpace(quadro)
            ? FilterDefinition<QuadroColunaData>.Empty
            : FiltroQuadro(QuadroTipos.Normalizar(quadro));
        return await _collection.Find(filtro)
            .SortBy(x => x.Ordem)
            .ToListAsync(cancellationToken);
    }

    public async Task<QuadroColunaData?> ObterAsync(string id, CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(id)) return null;
        return await _collection.Find(x => x.Id == id).FirstOrDefaultAsync(cancellationToken);
    }

    public async Task GarantirPadraoAsync(CancellationToken cancellationToken = default)
    {
        await GarantirQuadroAsync(QuadroTipos.Tarefas, PadraoTarefas, cancellationToken);
        await GarantirQuadroAsync(QuadroTipos.Os, PadraoOs, cancellationToken);
    }

    public async Task GarantirEtapasOsAsync(CancellationToken cancellationToken = default)
    {
        var lista = (await ListarAsync(QuadroTipos.Os, cancellationToken)).OrderBy(x => x.Ordem).ToList();
        if (lista.Count == 0) return;

        var faltando = new (string Nome, string Cor)[]
        {
            ("Aguardando peça", "#b45309"),
            ("Aguardando aprovação", "#7c3aed"),
        };

        var alterou = false;
        if (!lista.Any(x => NomeIgual(x.Nome, "Backlog")))
        {
            var entrada = lista.FindIndex(x => NomeIgual(x.Nome, "Entrada"));
            var indice = entrada >= 0 ? entrada : 0;
            var doc = new QuadroColunaData
            {
                Nome = "Backlog",
                Cor = "#475569",
                Ordem = indice,
                Quadro = QuadroTipos.Os,
            };
            await _collection.InsertOneAsync(doc, cancellationToken: cancellationToken);
            lista.Insert(indice, doc);
            alterou = true;
        }
        foreach (var item in faltando)
        {
            if (lista.Any(x => NomeIgual(x.Nome, item.Nome))) continue;
            var peca = lista.FindIndex(x => NomeIgual(x.Nome, "Aguardando peça"));
            var bancada = lista.FindIndex(x => NomeIgual(x.Nome, "Na bancada"));
            var indice = peca >= 0 ? peca + 1 : bancada >= 0 ? bancada + 1 : lista.Count;
            var doc = new QuadroColunaData
            {
                Nome = item.Nome,
                Cor = item.Cor,
                Ordem = indice,
                Quadro = QuadroTipos.Os,
            };
            await _collection.InsertOneAsync(doc, cancellationToken: cancellationToken);
            lista.Insert(indice, doc);
            alterou = true;
        }

        if (!alterou) return;
        for (var i = 0; i < lista.Count; i++)
        {
            lista[i].Ordem = i;
            await _collection.ReplaceOneAsync(x => x.Id == lista[i].Id, lista[i], cancellationToken: cancellationToken);
        }
    }

    private async Task GarantirQuadroAsync(
        string quadro,
        (string? Chave, string Nome, string Cor)[] padrao,
        CancellationToken cancellationToken)
    {
        var existentes = await ListarAsync(quadro, cancellationToken);
        if (existentes.Count > 0) return;

        var agora = 0;
        foreach (var item in padrao)
        {
            await _collection.InsertOneAsync(new QuadroColunaData
            {
                Nome = item.Nome,
                Cor = item.Cor,
                Ordem = agora++,
                Chave = item.Chave,
                Quadro = quadro,
            }, cancellationToken: cancellationToken);
        }
    }

    public async Task<QuadroColunaData> CriarAsync(string nome, string cor, string? quadro = null, CancellationToken cancellationToken = default)
    {
        var n = nome.Trim();
        if (n.Length < 2) throw new ArgumentException("Informe o nome da etapa.");
        if (n.Length > 40) throw new ArgumentException("O nome da etapa pode ter no máximo 40 caracteres.");

        var tipo = QuadroTipos.Normalizar(quadro);
        var lista = await ListarAsync(tipo, cancellationToken);
        if (lista.Any(x => string.Equals(x.Nome, n, StringComparison.OrdinalIgnoreCase)))
            throw new InvalidOperationException("Já existe uma etapa com este nome.");

        var doc = new QuadroColunaData
        {
            Nome = n,
            Cor = CorValida(cor),
            Ordem = lista.Count == 0 ? 0 : lista.Max(x => x.Ordem) + 1,
            Quadro = tipo,
        };
        await _collection.InsertOneAsync(doc, cancellationToken: cancellationToken);
        return doc;
    }

    public async Task<QuadroColunaData?> AtualizarAsync(
        string id, string nome, string cor, CancellationToken cancellationToken = default)
    {
        var doc = await ObterAsync(id, cancellationToken);
        if (doc is null) return null;

        var n = nome.Trim();
        if (n.Length < 2) throw new ArgumentException("Informe o nome da etapa.");
        if (n.Length > 40) throw new ArgumentException("O nome da etapa pode ter no máximo 40 caracteres.");

        var lista = await ListarAsync(QuadroTipos.Normalizar(doc.Quadro), cancellationToken);
        if (lista.Any(x => x.Id != id && string.Equals(x.Nome, n, StringComparison.OrdinalIgnoreCase)))
            throw new InvalidOperationException("Já existe uma etapa com este nome.");

        doc.Nome = n;
        doc.Cor = CorValida(cor);
        await _collection.ReplaceOneAsync(x => x.Id == id, doc, cancellationToken: cancellationToken);
        return doc;
    }

    public async Task ReordenarAsync(IReadOnlyList<string> ids, CancellationToken cancellationToken = default)
    {
        for (var i = 0; i < ids.Count; i++)
        {
            var doc = await ObterAsync(ids[i], cancellationToken);
            if (doc is null) throw new InvalidOperationException("Etapa não encontrada.");
            doc.Ordem = i;
            await _collection.ReplaceOneAsync(x => x.Id == doc.Id, doc, cancellationToken: cancellationToken);
        }
    }

    public async Task<bool> ExcluirAsync(string id, CancellationToken cancellationToken = default)
    {
        var result = await _collection.DeleteOneAsync(x => x.Id == id, cancellationToken);
        return result.DeletedCount > 0;
    }

    public static string CorValida(string? cor)
    {
        var c = (cor ?? "").Trim();
        if (c.Length == 7 && c[0] == '#' && c.Skip(1).All(Uri.IsHexDigit))
            return c.ToLowerInvariant();
        return "#64748b";
    }

    private static bool NomeIgual(string? esquerda, string? direita) =>
        SemAcento(esquerda) == SemAcento(direita);

    private static string SemAcento(string? valor)
    {
        var texto = (valor ?? "").Trim().ToLowerInvariant().Normalize(NormalizationForm.FormD);
        var sb = new StringBuilder(texto.Length);
        foreach (var c in texto)
        {
            if (CharUnicodeInfo.GetUnicodeCategory(c) != UnicodeCategory.NonSpacingMark)
                sb.Append(c);
        }
        return sb.ToString();
    }

    private static FilterDefinition<QuadroColunaData> FiltroQuadro(string quadro)
    {
        var filtro = Builders<QuadroColunaData>.Filter;
        return quadro == QuadroTipos.Os
            ? filtro.Eq(x => x.Quadro, QuadroTipos.Os)
            : filtro.Ne(x => x.Quadro, QuadroTipos.Os);
    }
}

public class OsQuadroRepository : IOsQuadroRepository
{
    private readonly IMongoCollection<OsQuadroData> _collection;

    public OsQuadroRepository(MongoDbService mongo)
    {
        _collection = mongo.GetCollection<OsQuadroData>("quadro_os");
    }

    public async Task EnsureIndexesAsync(CancellationToken cancellationToken = default)
    {
        var idx = new CreateIndexModel<OsQuadroData>(
            Builders<OsQuadroData>.IndexKeys.Ascending(x => x.OsId),
            new CreateIndexOptions { Unique = true });
        await _collection.Indexes.CreateOneAsync(idx, cancellationToken: cancellationToken);
    }

    public async Task<IReadOnlyList<OsQuadroData>> ListarAsync(CancellationToken cancellationToken = default)
    {
        return await _collection.Find(FilterDefinition<OsQuadroData>.Empty)
            .SortBy(x => x.Ordem)
            .ToListAsync(cancellationToken);
    }

    public async Task SalvarVariasAsync(IReadOnlyList<OsQuadroData> itens, CancellationToken cancellationToken = default)
    {
        foreach (var item in itens)
        {
            if (item.OsId <= 0 || string.IsNullOrWhiteSpace(item.ColunaId))
                throw new ArgumentException("Posição da OS inválida.");

            var atual = await _collection.Find(x => x.OsId == item.OsId).FirstOrDefaultAsync(cancellationToken);
            if (atual is null)
            {
                await _collection.InsertOneAsync(new OsQuadroData
                {
                    OsId = item.OsId,
                    ColunaId = item.ColunaId.Trim(),
                    Ordem = item.Ordem,
                    Puxada = item.Puxada,
                }, cancellationToken: cancellationToken);
                continue;
            }

            atual.ColunaId = item.ColunaId.Trim();
            atual.Ordem = item.Ordem;
            atual.Puxada = item.Puxada;
            await _collection.ReplaceOneAsync(x => x.Id == atual.Id, atual, cancellationToken: cancellationToken);
        }
    }

    public async Task MoverColunaAsync(string colunaOrigemId, string colunaDestinoId, CancellationToken cancellationToken = default)
    {
        var update = Builders<OsQuadroData>.Update.Set(x => x.ColunaId, colunaDestinoId);
        await _collection.UpdateManyAsync(x => x.ColunaId == colunaOrigemId, update, cancellationToken: cancellationToken);
    }
}
