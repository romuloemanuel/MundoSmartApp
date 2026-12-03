namespace MundoSmart.BlingAssistencia.API.Services;

public static class FeriadoEsfera
{
    public const string Nacional = "nacional";
    public const string Estadual = "estadual";
    public const string Municipal = "municipal";
}

/// <summary>Um feriado que vale em Mococa-SP: nacional, estadual ou municipal.</summary>
public sealed record FeriadoDia(DateOnly Data, string Nome, string Esfera);

/// <summary>
/// Calendário de Mococa.
/// Nacionais pela lei federal. 9 de julho pela lei estadual de São Paulo.
/// Municipais pela lista da Câmara de Mococa (leis 566/1967, 3239/2001, 3446/2004 e 4430/2014).
/// Sexta-feira Santa, Finados e Consciência Negra também aparecem em lei municipal, mas já são nacionais: entram uma vez.
/// Carnaval não está nessa lista.
/// </summary>
public static class FeriadosMococa
{
    public static IReadOnlyList<FeriadoDia> DoAno(int ano)
    {
        var pascoa = Pascoa(ano);
        var lista = new List<FeriadoDia>
        {
            Fixo(ano, 1, 1, "Confraternização Universal", FeriadoEsfera.Nacional),
            Movel(pascoa.AddDays(-2), "Sexta-feira Santa", FeriadoEsfera.Nacional),
            Fixo(ano, 4, 21, "Tiradentes", FeriadoEsfera.Nacional),
            Fixo(ano, 5, 1, "Dia do Trabalho", FeriadoEsfera.Nacional),
            Fixo(ano, 9, 7, "Independência do Brasil", FeriadoEsfera.Nacional),
            Fixo(ano, 10, 12, "Nossa Senhora Aparecida", FeriadoEsfera.Nacional),
            Fixo(ano, 11, 2, "Finados", FeriadoEsfera.Nacional),
            Fixo(ano, 11, 15, "Proclamação da República", FeriadoEsfera.Nacional),
            Fixo(ano, 11, 20, "Consciência Negra", FeriadoEsfera.Nacional),
            Fixo(ano, 12, 25, "Natal", FeriadoEsfera.Nacional),

            Fixo(ano, 7, 9, "Revolução Constitucionalista", FeriadoEsfera.Estadual),

            Fixo(ano, 1, 6, "Santos Reis", FeriadoEsfera.Municipal),
            Fixo(ano, 1, 20, "Padroeiro de Mococa", FeriadoEsfera.Municipal),
            Fixo(ano, 4, 5, "Aniversário de Mococa", FeriadoEsfera.Municipal),
            Movel(pascoa.AddDays(60), "Corpus Christi", FeriadoEsfera.Municipal),
        };

        return lista
            .GroupBy(f => f.Data)
            .Select(g => g.Count() == 1
                ? g.First()
                : new FeriadoDia(
                    g.Key,
                    string.Join(" · ", g.Select(f => f.Nome)),
                    EsferaMaisLocal(g)))
            .OrderBy(f => f.Data)
            .ToList();
    }

    public static IReadOnlyList<FeriadoDia> DoMes(int ano, int mes) =>
        DoAno(ano).Where(f => f.Data.Month == mes).ToList();

    public static FeriadoDia? DoDia(DateOnly data) =>
        DoAno(data.Year).FirstOrDefault(f => f.Data == data);

    /// <summary>Páscoa no calendário gregoriano (algoritmo anônimo).</summary>
    public static DateOnly Pascoa(int ano)
    {
        var a = ano % 19;
        var b = ano / 100;
        var c = ano % 100;
        var d = b / 4;
        var e = b % 4;
        var f = (b + 8) / 25;
        var g = (b - f + 1) / 3;
        var h = (19 * a + b - d - g + 15) % 30;
        var i = c / 4;
        var k = c % 4;
        var l = (32 + 2 * e + 2 * i - h - k) % 7;
        var m = (a + 11 * h + 22 * l) / 451;
        var mes = (h + l - 7 * m + 114) / 31;
        var dia = ((h + l - 7 * m + 114) % 31) + 1;
        return new DateOnly(ano, mes, dia);
    }

    private static FeriadoDia Fixo(int ano, int mes, int dia, string nome, string esfera) =>
        new(new DateOnly(ano, mes, dia), nome, esfera);

    private static FeriadoDia Movel(DateOnly data, string nome, string esfera) =>
        new(data, nome, esfera);

    private static string EsferaMaisLocal(IEnumerable<FeriadoDia> grupo)
    {
        var esferas = grupo.Select(f => f.Esfera).ToHashSet();
        if (esferas.Contains(FeriadoEsfera.Municipal)) return FeriadoEsfera.Municipal;
        if (esferas.Contains(FeriadoEsfera.Estadual)) return FeriadoEsfera.Estadual;
        return FeriadoEsfera.Nacional;
    }
}
