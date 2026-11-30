namespace MundoSmart.BlingAssistencia.API.Services;

/// <summary>Categorias obrigatórias ao cancelar uma OS. O id é o valor gravado.</summary>
public static class OsCancelamentoCategorias
{
    public const string ProblemaPlaca = "problema_placa";
    public const string ClienteDesistiu = "cliente_desistiu";
    public const string OsDuplicada = "os_duplicada";
    public const string DefeitoNaoConfirmou = "defeito_nao_confirmou";
    public const string GarantiaNaoConcedida = "garantia_nao_concedida";
    public const string FaltaPeca = "falta_peca";

    private static readonly (string Id, string Nome)[] Todas =
    [
        (ProblemaPlaca, "Problema de placa"),
        (ClienteDesistiu, "Cliente desistiu"),
        (OsDuplicada, "OS duplicada"),
        (DefeitoNaoConfirmou, "Defeito não se confirmou"),
        (GarantiaNaoConcedida, "Garantia não concedida e cliente desistiu"),
        (FaltaPeca, "Falta de peça nos fornecedores"),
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
}
