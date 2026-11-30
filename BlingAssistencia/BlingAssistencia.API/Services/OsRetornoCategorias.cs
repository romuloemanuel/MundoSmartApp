using MundoSmart.BlingAssistencia.API.Models.Mongo;

namespace MundoSmart.BlingAssistencia.API.Services;

/// <summary>Categorias obrigatórias ao abrir um retorno. O id é o valor gravado.</summary>
public static class OsRetornoCategorias
{
    public const int DescricaoMaxima = 180;

    public const string SensorProximidade = "sensor_proximidade";
    public const string TouchFalhando = "touch_falhando";
    public const string TouchFantasma = "touch_fantasma";
    public const string NaoCarrega = "nao_carrega";
    public const string NaoSeguraCarga = "nao_segura_carga";
    public const string Camera = "camera";
    public const string Nfc = "nfc";

    private static readonly (string Id, string Nome)[] Todas =
    [
        (SensorProximidade, "Sensor de proximidade"),
        (TouchFalhando, "Touch falhando"),
        (TouchFantasma, "Touch fantasma"),
        (NaoCarrega, "Não carrega"),
        (NaoSeguraCarga, "Não segura carga"),
        (Camera, "Câmera"),
        (Nfc, "NFC"),
    ];

    public static string? Canonico(string? valor)
    {
        if (string.IsNullOrWhiteSpace(valor)) return null;
        var texto = valor.Trim();
        foreach (var (id, nome) in Todas)
        {
            if (string.Equals(texto, id, StringComparison.OrdinalIgnoreCase)
                || string.Equals(texto, nome, StringComparison.OrdinalIgnoreCase))
                return id;
        }
        return null;
    }

    public static string Nome(string? id)
    {
        var canonico = Canonico(id);
        if (canonico is null) return id?.Trim() ?? "";
        foreach (var (itemId, nome) in Todas)
        {
            if (itemId == canonico) return nome;
        }
        return canonico;
    }

    /// <summary>
    /// Retorno exige categoria da lista e uma descrição curta.
    /// Fora de retorno, devolve null para limpar a categoria.
    /// </summary>
    public static string? Exigir(bool retorno, string? categoria, string? descricao)
    {
        if (!retorno) return null;

        var id = Canonico(categoria);
        if (id is null)
            throw new ArgumentException("Selecione a categoria do retorno.");
        if (string.IsNullOrWhiteSpace(descricao))
            throw new ArgumentException("Descreva o retorno em poucas palavras.");
        if (descricao.Trim().Length > DescricaoMaxima)
            throw new ArgumentException($"A descrição do retorno deve ter no máximo {DescricaoMaxima} caracteres.");
        return id;
    }

    public static (string Categoria, string Descricao) Revisar(string? categoria, string? descricao)
    {
        var id = Exigir(true, categoria, descricao);
        return (id!, descricao!.Trim());
    }

    public static void AplicarConclusao(
        OsLocalData local,
        bool? retornoDaPecaTrocada,
        decimal? valorCobrado,
        string? categoria,
        string? descricao)
    {
        if (retornoDaPecaTrocada is null)
            throw new ArgumentException("Informe se o defeito era da peça que já tinha sido trocada.");

        var revisao = Revisar(categoria, descricao);
        local.CategoriaRetorno = revisao.Categoria;
        local.MotivoRetorno = revisao.Descricao;
        local.RetornoDaPecaTrocada = retornoDaPecaTrocada;

        if (retornoDaPecaTrocada == true)
        {
            local.Retorno = true;
            return;
        }

        if (valorCobrado is not > 0)
            throw new ArgumentException("Informe o novo valor a cobrar. Esta OS não será contada como retorno.");

        local.Retorno = false;
        local.ValorAVista = valorCobrado;
        local.ValorTotal = valorCobrado;
        local.ValorTotalAcordado = valorCobrado;
        local.ValorAPrazo = valorCobrado;
    }
}
