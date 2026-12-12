using MongoDB.Driver;
using MundoSmart.BlingAssistencia.API.Config;
using MundoSmart.BlingAssistencia.API.Infrastructure;
using MundoSmart.BlingAssistencia.API.Models.Mongo;

namespace MundoSmart.BlingAssistencia.API.Repositories;

public interface IPrecificacaoRepository
{
    Task<PrecificacaoData> ObterAsync(CancellationToken cancellationToken = default);
    Task<PrecificacaoData> SalvarRegrasAsync(PrecificacaoRegrasPedido pedido, CancellationToken cancellationToken = default);
    Task<PrecificacaoData> SalvarPrecoAsync(PrecificacaoPrecoData preco, CancellationToken cancellationToken = default);
    Task<PrecificacaoData?> ExcluirPrecoAsync(string id, CancellationToken cancellationToken = default);
    Task<PrecificacaoData> SalvarDepreciacaoAsync(PrecificacaoDepreciacaoData depreciacao, CancellationToken cancellationToken = default);
    Task<PrecificacaoData> SalvarCotacaoAsync(decimal valor, CancellationToken cancellationToken = default);
    Task<PrecificacaoData> SalvarCotacaoOficialAsync(decimal valor, string dataReferencia, CancellationToken cancellationToken = default);
    Task<PrecificacaoData?> ExcluirDepreciacaoAsync(string modeloId, CancellationToken cancellationToken = default);
}

public class PrecificacaoRepository : IPrecificacaoRepository
{
    private const string DocumentoId = "loja";
    private readonly IMongoCollection<PrecificacaoData> _collection;

    public PrecificacaoRepository(MongoDbService mongo)
    {
        _collection = mongo.GetCollection<PrecificacaoData>("precificacao");
    }

    public async Task<PrecificacaoData> ObterAsync(CancellationToken cancellationToken = default)
    {
        var doc = await _collection
            .Find(x => x.Id == DocumentoId)
            .FirstOrDefaultAsync(cancellationToken);

        return Normalizar(doc ?? new PrecificacaoData { Id = DocumentoId });
    }

    public async Task<PrecificacaoData> SalvarRegrasAsync(
        PrecificacaoRegrasPedido pedido,
        CancellationToken cancellationToken = default)
    {
        var doc = await ObterAsync(cancellationToken);
        doc.PercentualPorPonto = PrecificacaoPadrao.Limitar(pedido.PercentualPorPonto, 5m);
        doc.AdicionalNaoOriginal = PrecificacaoPadrao.Limitar(pedido.AdicionalNaoOriginal, 80m);
        doc.Itens = PrecificacaoPadrao.Mesclar(pedido.Itens);
        await SalvarAsync(doc, cancellationToken);
        return doc;
    }

    public async Task<PrecificacaoData> SalvarPrecoAsync(
        PrecificacaoPrecoData preco,
        CancellationToken cancellationToken = default)
    {
        var doc = await ObterAsync(cancellationToken);
        doc.Precos.RemoveAll(item => item.Id == preco.Id);
        doc.Precos.Add(preco);
        doc.Precos = doc.Precos
            .OrderBy(item => item.Marca, StringComparer.OrdinalIgnoreCase)
            .ThenBy(item => item.Modelo, StringComparer.OrdinalIgnoreCase)
            .ThenBy(item => item.Configuracao, StringComparer.OrdinalIgnoreCase)
            .ToList();
        await SalvarAsync(doc, cancellationToken);
        return doc;
    }

    public async Task<PrecificacaoData?> ExcluirPrecoAsync(string id, CancellationToken cancellationToken = default)
    {
        var doc = await ObterAsync(cancellationToken);
        var removidos = doc.Precos.RemoveAll(item => item.Id == id);
        if (removidos == 0) return null;
        await SalvarAsync(doc, cancellationToken);
        return doc;
    }

    public async Task<PrecificacaoData> SalvarDepreciacaoAsync(
        PrecificacaoDepreciacaoData depreciacao,
        CancellationToken cancellationToken = default)
    {
        var doc = await ObterAsync(cancellationToken);
        var anterior = doc.Depreciacoes.FirstOrDefault(item => item.Id == depreciacao.Id);
        if (depreciacao.Checklist == null)
            depreciacao.Checklist = PrecificacaoPadrao.AplicarAvarias(
                PrecificacaoPadrao.MesclarChecklist(anterior?.Checklist, null),
                depreciacao.Avarias);
        else
            depreciacao.Avarias = PrecificacaoPadrao.EspelharAvarias(depreciacao.Checklist, depreciacao.Avarias);
        depreciacao.Cores = depreciacao.Cores == null
            ? PrecificacaoPadrao.MesclarCores(anterior?.Cores)
            : depreciacao.Cores;
        doc.Depreciacoes.RemoveAll(item => item.Id == depreciacao.Id);
        doc.Depreciacoes.Add(depreciacao);
        doc.Depreciacoes = OrdenarDepreciacoes(doc.Depreciacoes);
        await SalvarAsync(doc, cancellationToken);
        return doc;
    }

    public async Task<PrecificacaoData> SalvarCotacaoAsync(decimal valor, CancellationToken cancellationToken = default)
    {
        var doc = await ObterAsync(cancellationToken);
        doc.Cotacao = new PrecificacaoCotacaoData
        {
            Valor = PrecificacaoPadrao.Limitar(valor, 100m),
            Competencia = HorarioBrasil.Agora.ToString("yyyy-MM"),
            Fonte = "Informada na loja",
            ConsultadoEm = HorarioBrasil.Agora.ToString("dd/MM/yyyy HH:mm"),
        };
        await SalvarAsync(doc, cancellationToken);
        return doc;
    }

    public async Task<PrecificacaoData> SalvarCotacaoOficialAsync(
        decimal valor,
        string dataReferencia,
        CancellationToken cancellationToken = default)
    {
        var doc = await ObterAsync(cancellationToken);
        var agora = HorarioBrasil.Agora;
        doc.Cotacao = new PrecificacaoCotacaoData
        {
            Valor = PrecificacaoPadrao.LimitarCotacao(valor),
            Competencia = agora.ToString("yyyy-MM"),
            Fonte = "Banco Central (PTAX)",
            ConsultadoEm = agora.ToString("dd/MM/yyyy HH:mm"),
            DataReferencia = (dataReferencia ?? string.Empty).Trim(),
        };
        await SalvarAsync(doc, cancellationToken);
        return doc;
    }

    public async Task<PrecificacaoData?> ExcluirDepreciacaoAsync(string modeloId, CancellationToken cancellationToken = default)
    {
        var doc = await ObterAsync(cancellationToken);
        var removidos = doc.Depreciacoes.RemoveAll(item => item.Id == modeloId);
        if (removidos == 0) return null;
        await SalvarAsync(doc, cancellationToken);
        return doc;
    }

    private async Task SalvarAsync(PrecificacaoData dados, CancellationToken cancellationToken)
    {
        dados.Id = DocumentoId;
        dados.AtualizadoEm = DateTime.UtcNow;
        await _collection.ReplaceOneAsync(
            x => x.Id == DocumentoId,
            dados,
            new ReplaceOptions { IsUpsert = true },
            cancellationToken);
    }

    private static PrecificacaoData Normalizar(PrecificacaoData doc)
    {
        doc.Id = DocumentoId;
        doc.PercentualPorPonto = PrecificacaoPadrao.Limitar(doc.PercentualPorPonto, 5m);
        doc.AdicionalNaoOriginal = PrecificacaoPadrao.Limitar(doc.AdicionalNaoOriginal, 80m);
        doc.Itens = PrecificacaoPadrao.Mesclar(doc.Itens);
        doc.Precos ??= [];
        doc.Cotacao ??= new PrecificacaoCotacaoData();
        doc.Cotacao.Valor = PrecificacaoPadrao.LimitarCotacao(doc.Cotacao.Valor);
        doc.Cotacao.Competencia = CompetenciaDe(doc.Cotacao.Competencia);
        doc.Cotacao.Fonte = TextoCurto(doc.Cotacao.Fonte, 80);
        doc.Cotacao.ConsultadoEm = TextoCurto(doc.Cotacao.ConsultadoEm, 32);
        doc.Cotacao.DataReferencia = TextoCurto(doc.Cotacao.DataReferencia, 32);
        doc.Grupos = PrecificacaoPadrao.Grupos();
        doc.Depreciacoes = OrdenarDepreciacoes(doc.Depreciacoes);
        return doc;
    }

    private static List<PrecificacaoDepreciacaoData> OrdenarDepreciacoes(List<PrecificacaoDepreciacaoData>? lista)
    {
        return (lista ?? [])
            .Where(item => !string.IsNullOrWhiteSpace(item.ModeloId))
            .GroupBy(item => item.ModeloId.Trim(), StringComparer.Ordinal)
            .Select(grupo =>
            {
                var item = grupo.Last();
                item.ModeloId = item.ModeloId.Trim();
                item.Id = item.ModeloId;
                item.MarcaId = (item.MarcaId ?? string.Empty).Trim();
                item.Marca = (item.Marca ?? string.Empty).Trim();
                item.Modelo = (item.Modelo ?? string.Empty).Trim();
                item.PercentualPorPonto = PrecificacaoPadrao.Limitar(item.PercentualPorPonto, 5m);
                item.AdicionalNaoOriginal = PrecificacaoPadrao.Limitar(item.AdicionalNaoOriginal, 80m);
                item.Itens = PrecificacaoPadrao.Mesclar(item.Itens);
                item.ValorDolar = PrecificacaoPadrao.LimitarDolar(item.ValorDolar);
                item.ValorReais = PrecificacaoPadrao.Limitar(item.ValorReais, 100_000m);
                item.Checklist = PrecificacaoPadrao.MesclarChecklist(item.Checklist, item.Avarias);
                item.Cores = PrecificacaoPadrao.MesclarCores(item.Cores);
                item.Avarias = PrecificacaoPadrao.EspelharAvarias(item.Checklist, item.Avarias);
                return item;
            })
            .OrderBy(item => item.Marca, StringComparer.OrdinalIgnoreCase)
            .ThenBy(item => item.Modelo, StringComparer.OrdinalIgnoreCase)
            .ToList();
    }

    private static string CompetenciaDe(string? valor)
    {
        var texto = (valor ?? string.Empty).Trim();
        return System.Text.RegularExpressions.Regex.IsMatch(texto, @"^\d{4}-\d{2}$") ? texto : string.Empty;
    }

    private static string TextoCurto(string? valor, int limite)
    {
        var texto = (valor ?? string.Empty).Trim();
        return texto.Length <= limite ? texto : texto[..limite];
    }
}
