using MundoSmart.BlingAssistencia.API.Config;
using MundoSmart.BlingAssistencia.API.Models.Bling;
using MundoSmart.BlingAssistencia.API.Models.Mongo;

namespace MundoSmart.BlingAssistencia.API.Services;

/// <summary>
/// Tempo acumulado em Na bancada, Aguardando peça e Aguardando aprovação,
/// e o tempo ocioso até o técnico começar a mexer no aparelho.
/// </summary>
public static class OsTempoEtapas
{
    public const string Bancada = "na_bancada";
    public const string Peca = "aguardando_peca";
    public const string Aprovacao = "aguardando_aprovacao";

    public static string? EtapaDe(string? situacao)
    {
        if (OsSituacaoHelper.EhNaBancada(situacao)) return Bancada;
        if (OsSituacaoHelper.EhAguardandoPeca(situacao)) return Peca;
        if (OsSituacaoHelper.EhAguardandoAprovacao(situacao)) return Aprovacao;
        return null;
    }

    public static void Registrar(OsLocalData local, string? situacaoAnterior, DateTime agora)
    {
        var anterior = EtapaDe(situacaoAnterior);
        var atual = EtapaDe(local.Situacao);
        if (string.Equals(anterior, atual, StringComparison.Ordinal)) return;

        local.TemposEtapa ??= [];
        foreach (var item in local.TemposEtapa)
        {
            if (item.Fim is null)
                item.Fim = agora;
        }

        if (atual is not null)
        {
            local.TemposEtapa.Add(new OsTempoEtapa
            {
                Etapa = atual,
                Inicio = agora,
            });
        }

        if (atual == Bancada && !OsSituacaoHelper.DataUtilValida(local.DataInicioBancada))
            local.DataInicioBancada = agora;
    }

    public static void Preencher(BlingOrdemServico os, OsLocalData local)
    {
        var agora = HorarioBrasil.Agora;
        var soma = new Dictionary<string, long>(StringComparer.Ordinal);
        var aberta = false;
        foreach (var item in local.TemposEtapa ?? [])
        {
            if (string.IsNullOrWhiteSpace(item.Etapa) || !OsSituacaoHelper.DataUtilValida(item.Inicio))
                continue;
            var fim = OsSituacaoHelper.DataUtilValida(item.Fim) ? item.Fim!.Value : agora;
            var segundos = (long)Math.Max(0, (fim - item.Inicio).TotalSeconds);
            soma[item.Etapa] = soma.GetValueOrDefault(item.Etapa) + segundos;
            if (item.Fim is null)
                aberta = true;
        }

        var etapaAtual = EtapaDe(local.Situacao);
        if (etapaAtual is not null && !aberta && OsSituacaoHelper.DataUtilValida(local.DataUltimaAlteracaoSituacao))
        {
            var segundos = (long)Math.Max(0, (agora - local.DataUltimaAlteracaoSituacao!.Value).TotalSeconds);
            soma[etapaAtual] = soma.GetValueOrDefault(etapaAtual) + segundos;
        }

        os.SegundosNaBancada = soma.GetValueOrDefault(Bancada);
        os.SegundosAguardandoPeca = soma.GetValueOrDefault(Peca);
        os.SegundosAguardandoAprovacao = soma.GetValueOrDefault(Aprovacao);

        if (OsSituacaoHelper.DataUtilValida(local.DataInicioBancada)
            && OsSituacaoHelper.DataUtilValida(local.DataInicioAssistencia))
        {
            os.SegundosOcioso = (long)Math.Max(0, (local.DataInicioBancada!.Value - local.DataInicioAssistencia!.Value).TotalSeconds);
            os.OciosoEmAndamento = false;
        }
        else if (OsSituacaoHelper.EhNaAssistencia(local.Situacao)
            && OsSituacaoHelper.DataUtilValida(local.DataInicioAssistencia))
        {
            os.SegundosOcioso = (long)Math.Max(0, (agora - local.DataInicioAssistencia!.Value).TotalSeconds);
            os.OciosoEmAndamento = true;
        }
    }
}
