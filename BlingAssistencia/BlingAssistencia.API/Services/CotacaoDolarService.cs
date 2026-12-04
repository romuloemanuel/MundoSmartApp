using System.Globalization;
using System.Net.Http.Json;
using System.Text.Json.Serialization;
using MundoSmart.BlingAssistencia.API.Config;
using MundoSmart.BlingAssistencia.API.Models.Mongo;
using MundoSmart.BlingAssistencia.API.Repositories;

namespace MundoSmart.BlingAssistencia.API.Services;

public interface ICotacaoDolarService
{
    Task<PrecificacaoData?> AtualizarAsync(CancellationToken cancellationToken = default);
}

/// <summary>
/// Busca o dólar de venda do PTAX no Banco Central e grava a cotação da loja.
/// </summary>
public sealed class CotacaoDolarService : ICotacaoDolarService
{
    private readonly IHttpClientFactory _http;
    private readonly IPrecificacaoRepository _precificacao;
    private readonly ILogger<CotacaoDolarService> _log;

    public CotacaoDolarService(
        IHttpClientFactory http,
        IPrecificacaoRepository precificacao,
        ILogger<CotacaoDolarService> log)
    {
        _http = http;
        _precificacao = precificacao;
        _log = log;
    }

    public async Task<PrecificacaoData?> AtualizarAsync(CancellationToken cancellationToken = default)
    {
        var cotacao = await ConsultarBancoCentralAsync(cancellationToken);
        if (cotacao == null)
            return null;

        return await _precificacao.SalvarCotacaoOficialAsync(cotacao.Valor, cotacao.Referencia, cancellationToken);
    }

    private async Task<CotacaoPublicada?> ConsultarBancoCentralAsync(CancellationToken cancellationToken)
    {
        var fim = HorarioBrasil.Agora.Date;
        var inicio = fim.AddDays(-10);
        var url =
            "olinda/servico/PTAX/versao/v1/odata/CotacaoDolarPeriodo(dataInicial=@dataInicial,dataFinalCotacao=@dataFinalCotacao)" +
            $"?@dataInicial='{inicio:MM-dd-yyyy}'&@dataFinalCotacao='{fim:MM-dd-yyyy}'" +
            "&$top=1&$orderby=dataHoraCotacao desc&$format=json&$select=cotacaoVenda,dataHoraCotacao";

        try
        {
            var cliente = _http.CreateClient("BancoCentral");
            var resposta = await cliente.GetFromJsonAsync<RespostaBcb>(url, cancellationToken);
            var item = (resposta?.Value ?? [])
                .Select(entrada => (entrada, data: DataDe(entrada.DataHoraCotacao)))
                .OrderByDescending(entrada => entrada.data)
                .Select(entrada => entrada.entrada)
                .FirstOrDefault();
            if (item == null || item.CotacaoVenda <= 0 || item.CotacaoVenda > 100m)
            {
                _log.LogWarning("O Banco Central não devolveu uma cotação de dólar utilizável.");
                return null;
            }

            return new CotacaoPublicada(item.CotacaoVenda, FormatarReferencia(item.DataHoraCotacao));
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
            throw;
        }
        catch (Exception ex)
        {
            _log.LogWarning(ex, "Falha ao consultar o dólar no Banco Central.");
            return null;
        }
    }

    private static DateTime DataDe(string? publicada)
    {
        return DateTime.TryParse(publicada, CultureInfo.InvariantCulture, DateTimeStyles.None, out var data)
            ? data
            : DateTime.MinValue;
    }

    private static string FormatarReferencia(string? publicada)
    {
        if (DateTime.TryParse(publicada, CultureInfo.InvariantCulture, DateTimeStyles.None, out var data))
            return data.ToString("dd/MM/yyyy HH:mm");
        return (publicada ?? string.Empty).Trim();
    }

    private sealed record CotacaoPublicada(decimal Valor, string Referencia);

    private sealed class RespostaBcb
    {
        [JsonPropertyName("value")]
        public List<ItemBcb>? Value { get; set; }
    }

    private sealed class ItemBcb
    {
        [JsonPropertyName("cotacaoVenda")]
        public decimal CotacaoVenda { get; set; }

        [JsonPropertyName("dataHoraCotacao")]
        public string DataHoraCotacao { get; set; } = string.Empty;
    }
}

public sealed class CotacaoDolarHostedService : BackgroundService
{
    private static readonly TimeSpan Intervalo = TimeSpan.FromMinutes(30);

    private readonly IServiceProvider _servicos;
    private readonly ILogger<CotacaoDolarHostedService> _log;

    public CotacaoDolarHostedService(IServiceProvider servicos, ILogger<CotacaoDolarHostedService> log)
    {
        _servicos = servicos;
        _log = log;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                using var escopo = _servicos.CreateScope();
                var cotacao = escopo.ServiceProvider.GetRequiredService<ICotacaoDolarService>();
                var doc = await cotacao.AtualizarAsync(stoppingToken);
                if (doc != null)
                    _log.LogInformation("Dólar PTAX atualizado: {Valor} ({Referencia}).", doc.Cotacao.Valor, doc.Cotacao.DataReferencia);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                return;
            }
            catch (Exception ex)
            {
                _log.LogWarning(ex, "A consulta periódica do dólar falhou.");
            }

            try
            {
                await Task.Delay(Intervalo, stoppingToken);
            }
            catch (OperationCanceledException)
            {
                return;
            }
        }
    }
}
