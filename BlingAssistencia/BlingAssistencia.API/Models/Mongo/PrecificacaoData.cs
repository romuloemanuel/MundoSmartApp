using MongoDB.Bson.Serialization.Attributes;

namespace MundoSmart.BlingAssistencia.API.Models.Mongo;

public class PrecificacaoData
{
    [BsonId]
    public string Id { get; set; } = "loja";

    /// <summary>Percentual do valor de um aparelho bom, tirado a cada 1% de saúde abaixo de 100.</summary>
    [BsonElement("percentualPorPonto")]
    public decimal PercentualPorPonto { get; set; } = 0.5m;

    /// <summary>Percentual extra quando a bateria não é original.</summary>
    [BsonElement("adicionalNaoOriginal")]
    public decimal AdicionalNaoOriginal { get; set; } = 10m;

    [BsonElement("itens")]
    public List<PrecificacaoItemData> Itens { get; set; } = PrecificacaoPadrao.Itens();

    /// <summary>Depreciação própria de cada modelo. Se o modelo não estiver aqui, vale o padrão da loja.</summary>
    [BsonElement("depreciacoes")]
    public List<PrecificacaoDepreciacaoData> Depreciacoes { get; set; } = [];

    [BsonElement("precos")]
    public List<PrecificacaoPrecoData> Precos { get; set; } = [];

    [BsonElement("atualizadoEm")]
    public DateTime AtualizadoEm { get; set; } = DateTime.UtcNow;
}

public class PrecificacaoItemData
{
    [BsonElement("id")]
    public string Id { get; set; } = string.Empty;

    [BsonElement("nome")]
    public string Nome { get; set; } = string.Empty;

    [BsonElement("detalhe")]
    public string Detalhe { get; set; } = string.Empty;

    [BsonElement("faixa")]
    public string Faixa { get; set; } = string.Empty;

    [BsonElement("percentual")]
    public decimal Percentual { get; set; }
}

public class PrecificacaoPrecoData
{
    [BsonElement("id")]
    public string Id { get; set; } = string.Empty;

    [BsonElement("marcaId")]
    public string MarcaId { get; set; } = string.Empty;

    [BsonElement("marca")]
    public string Marca { get; set; } = string.Empty;

    [BsonElement("modeloId")]
    public string ModeloId { get; set; } = string.Empty;

    [BsonElement("modelo")]
    public string Modelo { get; set; } = string.Empty;

    [BsonElement("configuracao")]
    public string Configuracao { get; set; } = string.Empty;

    [BsonElement("valorBom")]
    public decimal ValorBom { get; set; }
}

public class PrecificacaoDepreciacaoData
{
    [BsonElement("id")]
    public string Id { get; set; } = string.Empty;

    [BsonElement("marcaId")]
    public string MarcaId { get; set; } = string.Empty;

    [BsonElement("marca")]
    public string Marca { get; set; } = string.Empty;

    [BsonElement("modeloId")]
    public string ModeloId { get; set; } = string.Empty;

    [BsonElement("modelo")]
    public string Modelo { get; set; } = string.Empty;

    [BsonElement("percentualPorPonto")]
    public decimal PercentualPorPonto { get; set; } = 0.5m;

    [BsonElement("adicionalNaoOriginal")]
    public decimal AdicionalNaoOriginal { get; set; } = 10m;

    [BsonElement("itens")]
    public List<PrecificacaoItemData> Itens { get; set; } = PrecificacaoPadrao.Itens();
}

public class PrecificacaoRegrasPedido
{
    public decimal PercentualPorPonto { get; set; }
    public decimal AdicionalNaoOriginal { get; set; }
    public List<PrecificacaoItemData> Itens { get; set; } = [];
}

public class PrecificacaoDepreciacaoPedido : PrecificacaoRegrasPedido
{
    public string MarcaId { get; set; } = string.Empty;
    public string Marca { get; set; } = string.Empty;
    public string ModeloId { get; set; } = string.Empty;
    public string Modelo { get; set; } = string.Empty;
}

public static class PrecificacaoPadrao
{
    public static readonly string[] Configuracoes =
    [
        "16 GB", "32 GB", "64 GB", "128 GB", "256 GB", "512 GB", "1 TB", "2 TB",
    ];

    public static List<PrecificacaoItemData> Itens() =>
    [
        new()
        {
            Id = "tampa",
            Nome = "Tampa trincada",
            Detalhe = "Traseira rachada ou quebrada",
            Faixa = "mais",
            Percentual = 15,
        },
        new()
        {
            Id = "tela-nao-original",
            Nome = "Tela não original",
            Detalhe = "Display paralelo",
            Faixa = "mais-ainda",
            Percentual = 25,
        },
        new()
        {
            Id = "tela-trincada",
            Nome = "Tela trincada",
            Detalhe = "Vidro ou display rachado",
            Faixa = "mais-ainda",
            Percentual = 32,
        },
    ];

    public static List<PrecificacaoItemData> Mesclar(IEnumerable<PrecificacaoItemData>? recebidos)
    {
        var lista = recebidos?.ToList() ?? [];
        return Itens().Select(padrao =>
        {
            var salvo = lista.FirstOrDefault(item => item.Id == padrao.Id);
            return new PrecificacaoItemData
            {
                Id = padrao.Id,
                Nome = padrao.Nome,
                Detalhe = padrao.Detalhe,
                Faixa = padrao.Faixa,
                Percentual = Limitar(salvo?.Percentual ?? padrao.Percentual, 80m),
            };
        }).ToList();
    }

    public static decimal Limitar(decimal valor, decimal maximo)
    {
        if (valor < 0) return 0;
        if (valor > maximo) return maximo;
        return Math.Round(valor, 2, MidpointRounding.AwayFromZero);
    }

    public static string ChaveConfig(string valor) =>
        new string(valor.Where(c => !char.IsWhiteSpace(c)).ToArray()).ToUpperInvariant();

    public static string? ConfiguracaoCanonica(string? valor)
    {
        if (string.IsNullOrWhiteSpace(valor)) return null;
        var chave = ChaveConfig(valor);
        return Configuracoes.FirstOrDefault(item => ChaveConfig(item) == chave);
    }

    public static string ChavePreco(string modeloId, string configuracao) =>
        $"{modeloId.Trim()}|{ChaveConfig(configuracao)}";
}
