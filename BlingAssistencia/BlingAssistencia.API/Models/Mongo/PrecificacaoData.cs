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

    /// <summary>Itens do checklist e as opções de cada um. O valor fica na depreciação do modelo.</summary>
    [BsonIgnore]
    public List<PrecificacaoChecklistGrupoData> Grupos { get; set; } = PrecificacaoPadrao.Grupos();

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

    /// <summary>Valor de cada opção do checklist nesta versão. Null pede para manter o que já estava salvo.</summary>
    [BsonElement("checklist")]
    public List<PrecificacaoChecklistValorData>? Checklist { get; set; }

    /// <summary>Ajuste por cor. Positivo valoriza, negativo desvaloriza. Null pede para manter o que já estava salvo.</summary>
    [BsonElement("cores")]
    public List<PrecificacaoCorData>? Cores { get; set; }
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
    public List<PrecificacaoChecklistValorData>? Checklist { get; set; }
    public List<PrecificacaoCorData>? Cores { get; set; }
}

public class PrecificacaoChecklistGrupoData
{
    [BsonElement("id")]
    public string Id { get; set; } = string.Empty;

    [BsonElement("nome")]
    public string Nome { get; set; } = string.Empty;

    [BsonElement("opcoes")]
    public List<PrecificacaoChecklistOpcaoData> Opcoes { get; set; } = [];
}

public class PrecificacaoChecklistOpcaoData
{
    [BsonElement("id")]
    public string Id { get; set; } = string.Empty;

    [BsonElement("nome")]
    public string Nome { get; set; } = string.Empty;

    [BsonElement("aviso")]
    public string Aviso { get; set; } = string.Empty;
}

public class PrecificacaoChecklistValorData
{
    [BsonElement("grupoId")]
    public string GrupoId { get; set; } = string.Empty;

    [BsonElement("opcaoId")]
    public string OpcaoId { get; set; } = string.Empty;

    [BsonElement("valor")]
    public decimal Valor { get; set; }

    [BsonElement("aviso")]
    public string Aviso { get; set; } = string.Empty;
}

public class PrecificacaoCorData
{
    [BsonElement("cor")]
    public string Cor { get; set; } = string.Empty;

    /// <summary>Positivo valoriza a cor. Negativo desvaloriza.</summary>
    [BsonElement("valor")]
    public decimal Valor { get; set; }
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

    public static List<PrecificacaoChecklistGrupoData> Grupos() =>
    [
        Grupo("marcas", "Marcas de uso",
            Opcao("leves", "Marcas leves"),
            Opcao("moderadas", "Marcas moderadas"),
            Opcao("severas", "Marcas severas")),
        Grupo("bateria", "Bateria",
            Opcao("abaixo-90", "Abaixo de 90%"),
            Opcao("abaixo-80", "Abaixo de 80%"),
            Opcao("troca", "Troca com mensagem")),
        Grupo("tela", "Tela",
            Opcao("troca", "Troca de tela"),
            Opcao("notificacao", "Notificação de peça")),
        Grupo("traseira", "Traseira",
            Opcao("marcas", "Marcas ou trinca"),
            Opcao("troca", "Troca da traseira")),
        Grupo("face-id", "Face ID",
            Opcao("falha", "Não funciona")),
        Grupo("carga", "Conector de carga",
            Opcao("falha", "Falha na carga")),
        Grupo("camera", "Câmera",
            Opcao("problema", "Câmera com problema", "Precisa passar pela assistência"),
            Opcao("notificacao", "Notificação de peça")),
    ];

    public static List<PrecificacaoChecklistValorData> MesclarChecklist(
        IEnumerable<PrecificacaoChecklistValorData>? salvos,
        IEnumerable<PrecificacaoAvariaData>? avarias)
    {
        var salvosLista = salvos?.ToList() ?? [];
        var avariaLista = avarias?.ToList() ?? [];
        var resultado = new List<PrecificacaoChecklistValorData>();
        foreach (var grupo in Grupos())
        {
            foreach (var opcao in grupo.Opcoes)
            {
                var salvo = salvosLista.FirstOrDefault(item => item.GrupoId == grupo.Id && item.OpcaoId == opcao.Id);
                var legado = AvariaLegada(grupo.Id, opcao.Id, avariaLista);
                var aviso = salvo != null
                    ? salvo.Aviso
                    : PrimeiroTexto(legado?.Aviso, opcao.Aviso);
                resultado.Add(new PrecificacaoChecklistValorData
                {
                    GrupoId = grupo.Id,
                    OpcaoId = opcao.Id,
                    Valor = Limitar(salvo?.Valor ?? legado?.Valor ?? 0m, 100_000m),
                    Aviso = Texto(aviso, 160),
                });
            }
        }
        return resultado;
    }

    public static List<PrecificacaoChecklistValorData> AplicarAvarias(
        List<PrecificacaoChecklistValorData> checklist,
        IEnumerable<PrecificacaoAvariaData>? avarias)
    {
        foreach (var item in checklist)
        {
            var legado = AvariaLegada(item.GrupoId, item.OpcaoId, avarias);
            if (legado == null) continue;
            item.Valor = Limitar(legado.Valor, 100_000m);
            item.Aviso = Texto(legado.Aviso, 160);
        }
        return checklist;
    }

    public static List<PrecificacaoAvariaData> EspelharAvarias(
        IEnumerable<PrecificacaoChecklistValorData>? checklist,
        IEnumerable<PrecificacaoAvariaData>? atuais)
    {
        var lista = MesclarAvarias(atuais);
        var valores = checklist?.ToList() ?? [];
        Copiar("bateria", ValorChecklist(valores, "bateria", "troca"), AvisoChecklist(valores, "bateria", "troca"), lista);
        Copiar("camera", ValorChecklist(valores, "camera", "problema"), AvisoChecklist(valores, "camera", "problema"), lista);
        Copiar("tela", ValorChecklist(valores, "tela", "troca"), AvisoChecklist(valores, "tela", "troca"), lista);
        return lista;
    }

    public static List<PrecificacaoCorData> MesclarCores(IEnumerable<PrecificacaoCorData>? cores)
    {
        var vistos = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var lista = new List<PrecificacaoCorData>();
        foreach (var item in cores ?? [])
        {
            var nome = Texto(item.Cor, 40);
            if (nome.Length == 0 || !vistos.Add(nome) || lista.Count >= 24) continue;
            lista.Add(new PrecificacaoCorData
            {
                Cor = nome,
                Valor = LimitarAssinado(item.Valor, 100_000m),
            });
        }
        return lista;
    }

    public static decimal LimitarAssinado(decimal valor, decimal maximo)
    {
        if (valor < -maximo) return -maximo;
        if (valor > maximo) return maximo;
        return Math.Round(valor, 2, MidpointRounding.AwayFromZero);
    }

    public static string Texto(string? valor, int limite)
    {
        var texto = (valor ?? string.Empty).Trim();
        return texto.Length <= limite ? texto : texto[..limite];
    }

    private static PrecificacaoChecklistGrupoData Grupo(string id, string nome, params PrecificacaoChecklistOpcaoData[] opcoes) =>
        new() { Id = id, Nome = nome, Opcoes = opcoes.ToList() };

    private static PrecificacaoChecklistOpcaoData Opcao(string id, string nome, string aviso = "") =>
        new() { Id = id, Nome = nome, Aviso = aviso };

    private static PrecificacaoAvariaData? AvariaLegada(string grupoId, string opcaoId, IEnumerable<PrecificacaoAvariaData>? avarias)
    {
        var id = grupoId == "bateria" && opcaoId == "troca" ? "bateria"
            : grupoId == "camera" && opcaoId == "problema" ? "camera"
            : grupoId == "tela" && opcaoId == "troca" ? "tela"
            : string.Empty;
        return string.IsNullOrEmpty(id) ? null : avarias?.FirstOrDefault(item => item.Id == id);
    }

    private static decimal? ValorChecklist(List<PrecificacaoChecklistValorData> lista, string grupoId, string opcaoId) =>
        lista.FirstOrDefault(item => item.GrupoId == grupoId && item.OpcaoId == opcaoId)?.Valor;

    private static string AvisoChecklist(List<PrecificacaoChecklistValorData> lista, string grupoId, string opcaoId) =>
        lista.FirstOrDefault(item => item.GrupoId == grupoId && item.OpcaoId == opcaoId)?.Aviso ?? string.Empty;

    private static void Copiar(string id, decimal? valor, string aviso, List<PrecificacaoAvariaData> lista)
    {
        if (valor == null) return;
        var item = lista.FirstOrDefault(entrada => entrada.Id == id);
        if (item == null) return;
        item.Valor = Limitar(valor.Value, 100_000m);
        item.Aviso = Texto(aviso, 160);
    }

    private static string PrimeiroTexto(string? primeiro, string? segundo)
    {
        var texto = (primeiro ?? string.Empty).Trim();
        return texto.Length > 0 ? texto : (segundo ?? string.Empty).Trim();
    }
}
