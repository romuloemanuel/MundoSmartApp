using MongoDB.Bson;
using MongoDB.Bson.Serialization.Attributes;

namespace MundoSmart.BlingAssistencia.API.Models.Mongo;

public class QuadroColunaData
{
    [BsonId]
    [BsonRepresentation(BsonType.ObjectId)]
    public string? Id { get; set; }

    [BsonElement("nome")]
    public string Nome { get; set; } = string.Empty;

    [BsonElement("cor")]
    public string Cor { get; set; } = "#64748b";

    [BsonElement("ordem")]
    public int Ordem { get; set; }

    /// <summary>Chave antiga (a_fazer, em_andamento…) para migrar tarefas já gravadas.</summary>
    [BsonElement("chave")]
    public string? Chave { get; set; }

    /// <summary>tarefas | os. Vazio conta como o quadro de tarefas.</summary>
    [BsonElement("quadro")]
    public string? Quadro { get; set; }
}

public static class QuadroTipos
{
    public const string Tarefas = "tarefas";
    public const string Os = "os";

    public static string Normalizar(string? quadro) =>
        string.Equals(quadro?.Trim(), Os, StringComparison.OrdinalIgnoreCase) ? Os : Tarefas;
}

public class OsQuadroData
{
    [BsonId]
    [BsonRepresentation(BsonType.ObjectId)]
    public string? Id { get; set; }

    [BsonElement("osId")]
    public long OsId { get; set; }

    [BsonElement("colunaId")]
    public string ColunaId { get; set; } = string.Empty;

    [BsonElement("ordem")]
    public int Ordem { get; set; }

    /// <summary>A OS foi puxada para a Entrada. Sem isso, em fila fica no backlog mesmo com técnico.</summary>
    [BsonElement("puxada")]
    public bool Puxada { get; set; }
}
