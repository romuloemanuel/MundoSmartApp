using MongoDB.Bson;
using MongoDB.Bson.Serialization.Attributes;

namespace MundoSmart.BlingAssistencia.API.Models.Mongo;

public class InventarioData
{
    [BsonId]
    [BsonRepresentation(BsonType.ObjectId)]
    public string? Id { get; set; }

    [BsonElement("nome")]
    public string Nome { get; set; } = string.Empty;

    [BsonElement("status")]
    public string Status { get; set; } = "aberto";

    [BsonElement("abertoEm")]
    public DateTime AbertoEm { get; set; }

    [BsonElement("abertoPorId")]
    public string AbertoPorId { get; set; } = string.Empty;

    [BsonElement("abertoPorNome")]
    public string AbertoPorNome { get; set; } = string.Empty;

    [BsonElement("finalizadoEm")]
    public DateTime? FinalizadoEm { get; set; }

    [BsonElement("finalizadoPorNome")]
    public string? FinalizadoPorNome { get; set; }

    [BsonElement("participantes")]
    public List<InventarioPessoa> Participantes { get; set; } = [];
}

public class InventarioPessoa
{
    [BsonElement("id")]
    public string Id { get; set; } = string.Empty;

    [BsonElement("nome")]
    public string Nome { get; set; } = string.Empty;
}

public class InventarioEtapaData
{
    [BsonId]
    [BsonRepresentation(BsonType.ObjectId)]
    public string? Id { get; set; }

    [BsonElement("inventarioId")]
    public string InventarioId { get; set; } = string.Empty;

    [BsonElement("marca")]
    public string Marca { get; set; } = string.Empty;

    [BsonElement("linha")]
    public string Linha { get; set; } = string.Empty;

    [BsonElement("grupo")]
    public string Grupo { get; set; } = string.Empty;

    [BsonElement("titulo")]
    public string Titulo { get; set; } = string.Empty;

    [BsonElement("marcaOrdem")]
    public int MarcaOrdem { get; set; }

    [BsonElement("linhaOrdem")]
    public int LinhaOrdem { get; set; }

    [BsonElement("ordem")]
    public int Ordem { get; set; }

    [BsonElement("status")]
    public string Status { get; set; } = "pendente";

    [BsonElement("rodada")]
    public int Rodada { get; set; } = 1;

    [BsonElement("responsavelId")]
    public string? ResponsavelId { get; set; }

    [BsonElement("responsavelNome")]
    public string? ResponsavelNome { get; set; }

    [BsonElement("contadores")]
    public List<InventarioPessoa> Contadores { get; set; } = [];

    [BsonElement("iniciadaEm")]
    public DateTime? IniciadaEm { get; set; }

    [BsonElement("fechadaEm")]
    public DateTime? FechadaEm { get; set; }

    [BsonElement("itens")]
    public List<InventarioItemData> Itens { get; set; } = [];
}

public class InventarioItemData
{
    [BsonElement("id")]
    public string Id { get; set; } = Guid.NewGuid().ToString("N");

    [BsonElement("pecaId")]
    public string PecaId { get; set; } = string.Empty;

    [BsonElement("pecaNome")]
    public string PecaNome { get; set; } = string.Empty;

    [BsonElement("categoria")]
    public string? Categoria { get; set; }

    [BsonElement("cor")]
    public string? Cor { get; set; }

    [BsonElement("ordem")]
    public int Ordem { get; set; }

    [BsonElement("modelos")]
    public List<InventarioModeloItem> Modelos { get; set; } = [];

    [BsonElement("contagens")]
    public List<InventarioContagem> Contagens { get; set; } = [];

    [BsonElement("lotesOk")]
    public List<InventarioLoteOk> LotesOk { get; set; } = [];
}

public class InventarioLoteOk
{
    [BsonElement("loteId")]
    public string LoteId { get; set; } = string.Empty;

    [BsonElement("quantidade")]
    public int Quantidade { get; set; }

    [BsonElement("usuarioId")]
    public string UsuarioId { get; set; } = string.Empty;

    [BsonElement("usuarioNome")]
    public string UsuarioNome { get; set; } = string.Empty;

    [BsonElement("em")]
    public DateTime Em { get; set; }
}

public class InventarioModeloItem
{
    [BsonElement("modeloId")]
    public string ModeloId { get; set; } = string.Empty;

    [BsonElement("nome")]
    public string Nome { get; set; } = string.Empty;

    [BsonElement("marca")]
    public string Marca { get; set; } = string.Empty;
}

public class InventarioContagem
{
    [BsonElement("usuarioId")]
    public string UsuarioId { get; set; } = string.Empty;

    [BsonElement("usuarioNome")]
    public string UsuarioNome { get; set; } = string.Empty;

    [BsonElement("em")]
    public DateTime Em { get; set; }

    [BsonElement("rodada")]
    public int Rodada { get; set; }

    [BsonElement("quantidadeSistema")]
    public int QuantidadeSistema { get; set; }

    [BsonElement("quantidadeEncontrada")]
    public int QuantidadeEncontrada { get; set; }

    [BsonElement("diferenca")]
    public int Diferenca { get; set; }

    [BsonElement("ajustado")]
    public bool Ajustado { get; set; }

    [BsonElement("origem")]
    public string Origem { get; set; } = "individual";
}

public class InventarioModeloFora
{
    [BsonId]
    [BsonRepresentation(BsonType.ObjectId)]
    public string? Id { get; set; }

    [BsonElement("modeloId")]
    public string ModeloId { get; set; } = string.Empty;

    [BsonElement("nome")]
    public string Nome { get; set; } = string.Empty;

    [BsonElement("marca")]
    public string Marca { get; set; } = string.Empty;
}
