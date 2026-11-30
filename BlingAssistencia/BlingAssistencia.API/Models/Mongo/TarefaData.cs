using MongoDB.Bson;
using MongoDB.Bson.Serialization.Attributes;

namespace MundoSmart.BlingAssistencia.API.Models.Mongo;

public static class TarefaColunas
{
    public const string AFazer = "a_fazer";
    public const string EmAndamento = "em_andamento";
    public const string Aguardando = "aguardando";
    public const string Concluida = "concluida";

    public static readonly string[] Todas = [AFazer, EmAndamento, Aguardando, Concluida];

    public static bool Valida(string? coluna) =>
        !string.IsNullOrWhiteSpace(coluna) && Todas.Contains(coluna.Trim());
}

public static class TarefaPrioridades
{
    public const string Emergencia = "emergencia";
    public const string Critico = "critico";
    public const string Normal = "normal";

    public static readonly string[] Todas = [Emergencia, Critico, Normal];

    public static string Normalizar(string? prioridade)
    {
        var valor = (prioridade ?? "").Trim().ToLowerInvariant();
        return valor switch
        {
            "emergencia" or "emergencial" or "emergência" => Emergencia,
            "critico" or "crítico" or "alta" => Critico,
            _ => Normal,
        };
    }
}

public class TarefaData
{
    [BsonId]
    [BsonRepresentation(BsonType.ObjectId)]
    public string? Id { get; set; }

    [BsonElement("titulo")]
    public string Titulo { get; set; } = string.Empty;

    [BsonElement("descricao")]
    public string Descricao { get; set; } = string.Empty;

    [BsonElement("donoId")]
    public string? DonoId { get; set; }

    [BsonElement("donoNome")]
    public string? DonoNome { get; set; }

    /// <summary>Tarefa da rotina de ordem de serviço: visível para todos os técnicos.</summary>
    [BsonElement("sobreOs")]
    public bool SobreOs { get; set; }

    [BsonElement("coluna")]
    public string Coluna { get; set; } = TarefaColunas.AFazer;

    [BsonElement("prioridade")]
    public string Prioridade { get; set; } = TarefaPrioridades.Normal;

    /// <summary>Data limite no formato yyyy-MM-dd. Vazio = sem prazo.</summary>
    [BsonElement("prazo")]
    public string? Prazo { get; set; }

    [BsonElement("ordem")]
    public int Ordem { get; set; }

    [BsonElement("criadoEm")]
    public DateTime CriadoEm { get; set; } = DateTime.UtcNow;

    [BsonElement("atualizadoEm")]
    public DateTime? AtualizadoEm { get; set; }

    [BsonElement("criadoPor")]
    public string? CriadoPor { get; set; }
}
