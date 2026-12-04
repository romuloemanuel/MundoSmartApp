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

    /// <summary>Quantos reais vale um dólar no mês da competência.</summary>
    [BsonElement("cotacao")]
    public PrecificacaoCotacaoData Cotacao { get; set; } = new();

    [BsonElement("atualizadoEm")]
    public DateTime AtualizadoEm { get; set; } = DateTime.UtcNow;
}

public class PrecificacaoCotacaoData
{
    [BsonElement("valor")]
    public decimal Valor { get; set; }

    /// <summary>Mês em que esta cotação está valendo, no formato aaaa-mm.</summary>
    [BsonElement("competencia")]
    public string Competencia { get; set; } = string.Empty;

    /// <summary>Origem do valor. A consulta automática usa o PTAX do Banco Central.</summary>
    [BsonElement("fonte")]
    public string Fonte { get; set; } = string.Empty;

    /// <summary>Quando a cotação foi consultada, no relógio de Brasília (dd/MM/aaaa HH:mm).</summary>
    [BsonElement("consultadoEm")]
    public string ConsultadoEm { get; set; } = string.Empty;

    /// <summary>Data da cotação publicada pela fonte (dd/MM/aaaa HH:mm).</summary>
    [BsonElement("dataReferencia")]
    public string DataReferencia { get; set; } = string.Empty;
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

    /// <summary>Preço do fornecedor convertido em dólar na cotação do dia em que foi cadastrado.</summary>
    [BsonElement("valorDolar")]
    public decimal ValorDolar { get; set; }

    /// <summary>Preço do fornecedor em reais. Não muda quando o dólar muda.</summary>
    [BsonElement("valorReais")]
    public decimal ValorReais { get; set; }

    /// <summary>Quanto tirar, em reais, por avaria desta versão.</summary>
    [BsonElement("avarias")]
    public List<PrecificacaoAvariaData> Avarias { get; set; } = PrecificacaoPadrao.Avarias();
}

public class PrecificacaoAvariaData
{
    [BsonElement("id")]
    public string Id { get; set; } = string.Empty;

    [BsonElement("nome")]
    public string Nome { get; set; } = string.Empty;

    [BsonElement("valor")]
    public decimal Valor { get; set; }

    [BsonElement("aviso")]
    public string Aviso { get; set; } = string.Empty;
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
    public decimal ValorDolar { get; set; }
    public decimal ValorReais { get; set; }
    public List<PrecificacaoAvariaData> Avarias { get; set; } = [];
}

public class PrecificacaoCotacaoPedido
{
    public decimal Valor { get; set; }
}

public static class PrecificacaoPadrao
{
    public static readonly string[] Configuracoes =
    [
        "16 GB", "32 GB", "64 GB", "128 GB", "256 GB", "512 GB", "1 TB", "2 TB",
    ];

    public static List<PrecificacaoAvariaData> Avarias() =>
    [
        new() { Id = "bateria", Nome = "Trocar bateria" },
        new() { Id = "camera", Nome = "Câmera com problema", Aviso = "Precisa passar pela assistência" },
        new() { Id = "tela", Nome = "Tela" },
    ];

    public static List<PrecificacaoAvariaData> MesclarAvarias(IEnumerable<PrecificacaoAvariaData>? recebidos)
    {
        var lista = recebidos?.ToList();
        return Avarias().Select(padrao =>
        {
            var salvo = lista?.FirstOrDefault(item => item.Id == padrao.Id);
            var aviso = salvo == null
                ? padrao.Aviso
                : (salvo.Aviso ?? string.Empty).Trim();
            if (aviso.Length > 160) aviso = aviso[..160];
            return new PrecificacaoAvariaData
            {
                Id = padrao.Id,
                Nome = padrao.Nome,
                Valor = Limitar(salvo?.Valor ?? 0m, 100_000m),
                Aviso = aviso,
            };
        }).ToList();
    }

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

    /// <summary>PTAX publica quatro casas. O arredondamento de centavos esconderia a cotação.</summary>
    public static decimal LimitarDolar(decimal valor)
    {
        if (valor < 0) return 0;
        if (valor > 100_000m) return 100_000m;
        return Math.Round(valor, 4, MidpointRounding.AwayFromZero);
    }

    public static decimal LimitarCotacao(decimal valor)
    {
        if (valor < 0) return 0;
        if (valor > 100m) return 100m;
        return Math.Round(valor, 4, MidpointRounding.AwayFromZero);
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
