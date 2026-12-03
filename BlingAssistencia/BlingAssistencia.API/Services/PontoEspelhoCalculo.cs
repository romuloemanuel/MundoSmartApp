using MundoSmart.BlingAssistencia.API.Models.Mongo;

namespace MundoSmart.BlingAssistencia.API.Services;

public record PontoColaboradorRef(string Id, string Nome);

public record PontoEspelhoBatidaDto(
    string Tipo,
    DateTime Horario,
    bool SemGps,
    bool ForaDaLoja,
    string? FotoUrl);

public record PontoEspelhoDiaDto(
    DateTime Dia,
    string Semana,
    string TipoDia,
    string? FeriadoNome,
    string? FeriadoEsfera,
    int MinutosTrabalhados,
    int MinutosPrevistos,
    int? MinutosSaldo,
    bool Incompleto,
    bool EmAberto,
    string Conta,
    string? Observacao,
    IReadOnlyList<PontoEspelhoBatidaDto> Batidas);

public record PontoEspelhoColaboradorDto(
    string UsuarioId,
    string Nome,
    int MinutosTrabalhados,
    int MinutosDiaUtil,
    int MinutosPrevistos,
    int MinutosSaldo,
    int MinutosFeriado,
    int MinutosFimDeSemana,
    IReadOnlyList<PontoEspelhoDiaDto> Dias);

public record PontoEspelhoFeriadoDto(DateTime Dia, string Nome, string Esfera);

public record PontoEspelhoDto(
    int Ano,
    int Mes,
    int JornadaDiaUtilMinutos,
    string Regra,
    IReadOnlyList<PontoEspelhoFeriadoDto> Feriados,
    IReadOnlyList<PontoEspelhoColaboradorDto> Colaboradores);

/// <summary>
/// Fecha as horas do mês a partir das batidas.
/// Dia útil (seg–sex, sem feriado): 8h previstas.
/// Sábado, domingo e feriado: 0h. O saldo só usa dia útil já encerrado.
/// Hora batida em feriado ou no fim de semana fica fora desse saldo.
/// </summary>
public static class PontoEspelhoCalculo
{
    public const int JornadaDiaUtilMinutos = 8 * 60;

    public const string Regra =
        "Segunda a sexta, fora de feriado, a jornada é de 8h. Sábado, domingo e feriado entram com 0h: quem não trabalha nesses dias não fica devendo. O saldo olha só os dias úteis já encerrados (horas batidas nesses dias, menos 8h). Hora em feriado e hora no fim de semana aparecem à parte e não abatem falta.";

    public static PontoEspelhoDto Montar(
        int ano,
        int mes,
        DateOnly hoje,
        IReadOnlyList<PontoColaboradorRef> colaboradores,
        IReadOnlyList<PontoBatidaData> batidas)
    {
        var pessoas = colaboradores
            .Where(c => !string.IsNullOrWhiteSpace(c.Id))
            .GroupBy(c => c.Id)
            .Select(g => g.First())
            .ToList();
        var ids = pessoas.Select(p => p.Id).ToHashSet();
        foreach (var grupo in batidas.GroupBy(b => b.UsuarioId))
        {
            if (string.IsNullOrWhiteSpace(grupo.Key) || ids.Contains(grupo.Key))
                continue;
            var nome = grupo.Select(b => b.UsuarioNome).FirstOrDefault(n => !string.IsNullOrWhiteSpace(n)) ?? "Colaborador";
            pessoas.Add(new PontoColaboradorRef(grupo.Key, nome));
        }

        pessoas.Sort((a, b) => string.Compare(a.Nome, b.Nome, StringComparison.CurrentCultureIgnoreCase));

        var feriados = FeriadosMococa.DoMes(ano, mes)
            .Select(f => new PontoEspelhoFeriadoDto(Parede(f.Data), f.Nome, f.Esfera))
            .ToList();

        var espelhos = pessoas.Select(p => MontarPessoa(ano, mes, hoje, p, batidas)).ToList();

        return new PontoEspelhoDto(
            ano,
            mes,
            JornadaDiaUtilMinutos,
            Regra,
            feriados,
            espelhos);
    }

    private static PontoEspelhoColaboradorDto MontarPessoa(
        int ano,
        int mes,
        DateOnly hoje,
        PontoColaboradorRef pessoa,
        IReadOnlyList<PontoBatidaData> batidas)
    {
        var dias = new List<PontoEspelhoDiaDto>();
        var trabalhados = 0;
        var diaUtil = 0;
        var previstos = 0;
        var saldo = 0;
        var feriado = 0;
        var fim = 0;
        var ultimo = DateTime.DaysInMonth(ano, mes);

        for (var d = 1; d <= ultimo; d++)
        {
            var data = new DateOnly(ano, mes, d);
            var dia = Parede(data);
            var doDia = batidas
                .Where(b => b.UsuarioId == pessoa.Id && DateOnly.FromDateTime(b.Dia) == data)
                .OrderBy(b => b.Horario)
                .ToList();
            var linha = FecharDia(dia, data, hoje, doDia);
            dias.Add(linha);

            trabalhados += linha.MinutosTrabalhados;
            if (linha.TipoDia == "feriado") feriado += linha.MinutosTrabalhados;
            else if (linha.TipoDia == "fimDeSemana") fim += linha.MinutosTrabalhados;
            else diaUtil += linha.MinutosTrabalhados;

            if (linha.MinutosSaldo is int s)
            {
                previstos += linha.MinutosPrevistos;
                saldo += s;
            }
        }

        return new PontoEspelhoColaboradorDto(
            pessoa.Id,
            pessoa.Nome,
            trabalhados,
            diaUtil,
            previstos,
            saldo,
            feriado,
            fim,
            dias);
    }

    private static PontoEspelhoDiaDto FecharDia(
        DateTime dia,
        DateOnly data,
        DateOnly hoje,
        List<PontoBatidaData> doDia)
    {
        var feriado = FeriadosMococa.DoDia(data);
        var fimDeSemana = data.DayOfWeek is DayOfWeek.Saturday or DayOfWeek.Sunday;
        var tipoDia = feriado != null ? "feriado" : fimDeSemana ? "fimDeSemana" : "util";
        var prevista = tipoDia == "util" ? JornadaDiaUtilMinutos : 0;

        var entradas = DoTipo(doDia, PontoTipos.Entrada);
        var almocos = DoTipo(doDia, PontoTipos.Almoco);
        var voltas = DoTipo(doDia, PontoTipos.Volta);
        var saidas = DoTipo(doDia, PontoTipos.Saida);

        var avisos = new List<string>();
        if (entradas.Count > 1) avisos.Add("Mais de uma entrada: a conta usa a primeira.");
        if (almocos.Count > 1) avisos.Add("Mais de um almoço: a conta usa o primeiro.");
        if (voltas.Count > 1) avisos.Add("Mais de uma volta: a conta usa a primeira.");
        if (saidas.Count > 1) avisos.Add("Mais de uma saída: a conta usa a última.");

        var entrada = entradas.FirstOrDefault();
        var almoco = almocos.FirstOrDefault();
        var volta = voltas.FirstOrDefault();
        var saida = saidas.LastOrDefault();

        var minutos = 0;
        var conta = "";
        var incompleto = false;
        var semBatida = doDia.Count == 0;

        if (!semBatida)
        {
            if (entrada != null && almoco != null && volta != null && saida != null)
            {
                var manha = Entre(entrada.Horario, almoco.Horario);
                var tarde = Entre(volta.Horario, saida.Horario);
                if (manha < 0 || tarde < 0)
                {
                    incompleto = true;
                    avisos.Add("Horários fora de ordem. A hora não foi fechada.");
                }
                else
                {
                    minutos = manha + tarde;
                    conta = $"{Hora(entrada.Horario)}–{Hora(almoco.Horario)} + {Hora(volta.Horario)}–{Hora(saida.Horario)}";
                }
            }
            else if (entrada != null && saida != null && almoco == null && volta == null)
            {
                var total = Entre(entrada.Horario, saida.Horario);
                if (total < 0)
                {
                    incompleto = true;
                    avisos.Add("A saída está antes da entrada. A hora não foi fechada.");
                }
                else
                {
                    minutos = total;
                    conta = $"{Hora(entrada.Horario)}–{Hora(saida.Horario)}";
                    avisos.Add("Sem almoço marcado. O intervalo entre entrada e saída entrou inteiro.");
                }
            }
            else
            {
                incompleto = true;
                avisos.Add("Batida incompleta. Falta entrada, almoço, volta ou saída.");
            }
        }

        var futuro = data > hoje;
        var emAberto = data == hoje && tipoDia == "util" && (semBatida || incompleto);
        int? saldo = null;
        if (!futuro && !emAberto && tipoDia == "util")
        {
            saldo = minutos - prevista;
            if (semBatida) avisos.Add("Sem batida.");
        }
        else if (data == hoje && semBatida && tipoDia == "util")
        {
            avisos.Add("Ainda não há batida hoje.");
        }

        return new PontoEspelhoDiaDto(
            dia,
            Semana(data),
            tipoDia,
            feriado?.Nome,
            feriado?.Esfera,
            minutos,
            prevista,
            saldo,
            incompleto,
            emAberto,
            conta,
            avisos.Count == 0 ? null : string.Join(" ", avisos),
            doDia.Select(MapearBatida).ToList());
    }

    private static List<PontoBatidaData> DoTipo(List<PontoBatidaData> doDia, string tipo) =>
        doDia.Where(b => string.Equals(b.Tipo, tipo, StringComparison.OrdinalIgnoreCase)).ToList();

    private static PontoEspelhoBatidaDto MapearBatida(PontoBatidaData b) => new(
        b.Tipo,
        b.Horario,
        b.SemGps,
        b.ForaDaLoja,
        string.IsNullOrWhiteSpace(b.FotoUrl) ? null : b.FotoUrl);

    private static int Entre(DateTime inicio, DateTime fim) =>
        (fim.Hour * 60 + fim.Minute) - (inicio.Hour * 60 + inicio.Minute);

    private static string Hora(DateTime horario) => horario.ToString("HH:mm");

    private static string Semana(DateOnly data) => data.DayOfWeek switch
    {
        DayOfWeek.Monday => "seg",
        DayOfWeek.Tuesday => "ter",
        DayOfWeek.Wednesday => "qua",
        DayOfWeek.Thursday => "qui",
        DayOfWeek.Friday => "sex",
        DayOfWeek.Saturday => "sáb",
        _ => "dom",
    };

    private static DateTime Parede(DateOnly data) =>
        DateTime.SpecifyKind(data.ToDateTime(TimeOnly.MinValue), DateTimeKind.Utc);
}
