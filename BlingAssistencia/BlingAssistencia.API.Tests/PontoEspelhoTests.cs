using MundoSmart.BlingAssistencia.API.Models.Mongo;
using MundoSmart.BlingAssistencia.API.Services;
using Xunit;

namespace MundoSmart.BlingAssistencia.API.Tests;

public class PontoEspelhoTests
{
    [Theory]
    [InlineData(2024, 3, 31)]
    [InlineData(2025, 4, 20)]
    [InlineData(2026, 4, 5)]
    [InlineData(2027, 3, 28)]
    public void Pascoa_cai_na_data_conhecida(int ano, int mes, int dia)
    {
        Assert.Equal(new DateOnly(ano, mes, dia), FeriadosMococa.Pascoa(ano));
    }

    [Fact]
    public void Calendario_2026_separa_nacional_estadual_e_municipal()
    {
        var ano = FeriadosMococa.DoAno(2026).ToDictionary(f => f.Data);

        Assert.Equal(FeriadoEsfera.Nacional, ano[new DateOnly(2026, 1, 1)].Esfera);
        Assert.Equal("Sexta-feira Santa", ano[new DateOnly(2026, 4, 3)].Nome);
        Assert.Equal(FeriadoEsfera.Nacional, ano[new DateOnly(2026, 4, 3)].Esfera);
        Assert.Equal("Corpus Christi", ano[new DateOnly(2026, 6, 4)].Nome);
        Assert.Equal(FeriadoEsfera.Municipal, ano[new DateOnly(2026, 6, 4)].Esfera);
        Assert.Equal(FeriadoEsfera.Estadual, ano[new DateOnly(2026, 7, 9)].Esfera);
        Assert.Equal("Santos Reis", ano[new DateOnly(2026, 1, 6)].Nome);
        Assert.Equal("Padroeiro de Mococa", ano[new DateOnly(2026, 1, 20)].Nome);
        Assert.Equal("Aniversário de Mococa", ano[new DateOnly(2026, 4, 5)].Nome);
        Assert.Equal(FeriadoEsfera.Nacional, ano[new DateOnly(2026, 11, 20)].Esfera);
        Assert.Equal("Natal", ano[new DateOnly(2026, 12, 25)].Nome);

        Assert.Null(FeriadosMococa.DoDia(new DateOnly(2026, 2, 16)));
        Assert.Null(FeriadosMococa.DoDia(new DateOnly(2026, 2, 17)));
    }

    [Fact]
    public void Dia_comum_fecha_8h_e_feriado_nao_gera_falta()
    {
        var ana = new PontoColaboradorRef("a", "Ana");
        var hoje = new DateOnly(2026, 12, 3);
        var batidas = new List<PontoBatidaData>
        {
            Batida("a", new DateOnly(2026, 12, 2), 8, 0, PontoTipos.Entrada),
            Batida("a", new DateOnly(2026, 12, 2), 12, 0, PontoTipos.Almoco),
            Batida("a", new DateOnly(2026, 12, 2), 13, 0, PontoTipos.Volta),
            Batida("a", new DateOnly(2026, 12, 2), 17, 0, PontoTipos.Saida),
            Batida("a", new DateOnly(2026, 12, 5), 8, 0, PontoTipos.Entrada),
            Batida("a", new DateOnly(2026, 12, 5), 12, 0, PontoTipos.Saida),
        };

        var mes = PontoEspelhoCalculo.Montar(2026, 12, hoje, [ana], batidas);
        var pessoa = Assert.Single(mes.Colaboradores);

        var dia2 = Dia(pessoa, 2);
        Assert.Equal(480, dia2.MinutosTrabalhados);
        Assert.Equal(0, dia2.MinutosSaldo);
        Assert.Equal("08:00–12:00 + 13:00–17:00", dia2.Conta);

        var dia1 = Dia(pessoa, 1);
        Assert.Equal(-480, dia1.MinutosSaldo);
        Assert.Contains("Sem batida", dia1.Observacao);

        var hojeLinha = Dia(pessoa, 3);
        Assert.True(hojeLinha.EmAberto);
        Assert.Null(hojeLinha.MinutosSaldo);

        var sabado = Dia(pessoa, 5);
        Assert.Equal("fimDeSemana", sabado.TipoDia);
        Assert.Equal(240, sabado.MinutosTrabalhados);
        Assert.Null(sabado.MinutosSaldo);
        Assert.Contains("Sem almoço", sabado.Observacao);

        var natal = Dia(pessoa, 25);
        Assert.Equal("Natal", natal.FeriadoNome);
        Assert.Equal(0, natal.MinutosPrevistos);
        Assert.Null(natal.MinutosSaldo);

        Assert.Equal(240, pessoa.MinutosFimDeSemana);
        Assert.Equal(480, pessoa.MinutosDiaUtil);
        Assert.Equal(-480, pessoa.MinutosSaldo);
        Assert.Equal(960, pessoa.MinutosPrevistos);
    }

    [Fact]
    public void Hora_em_feriado_fica_fora_do_saldo()
    {
        var ana = new PontoColaboradorRef("a", "Ana");
        var hoje = new DateOnly(2026, 12, 3);
        var batidas = new List<PontoBatidaData>
        {
            Batida("a", new DateOnly(2026, 4, 3), 8, 0, PontoTipos.Entrada),
            Batida("a", new DateOnly(2026, 4, 3), 12, 0, PontoTipos.Almoco),
            Batida("a", new DateOnly(2026, 4, 3), 13, 0, PontoTipos.Volta),
            Batida("a", new DateOnly(2026, 4, 3), 17, 0, PontoTipos.Saida),
            Batida("a", new DateOnly(2026, 7, 9), 9, 0, PontoTipos.Entrada),
            Batida("a", new DateOnly(2026, 7, 9), 12, 0, PontoTipos.Saida),
        };

        var abril = PontoEspelhoCalculo.Montar(2026, 4, hoje, [ana], batidas);
        var anaAbril = Assert.Single(abril.Colaboradores);
        var santa = Dia(anaAbril, 3);
        Assert.Equal("feriado", santa.TipoDia);
        Assert.Equal(FeriadoEsfera.Nacional, santa.FeriadoEsfera);
        Assert.Equal(480, santa.MinutosTrabalhados);
        Assert.Equal(0, santa.MinutosPrevistos);
        Assert.Null(santa.MinutosSaldo);
        Assert.Equal(480, anaAbril.MinutosFeriado);

        var aniversario = Dia(anaAbril, 5);
        Assert.Equal("Aniversário de Mococa", aniversario.FeriadoNome);
        Assert.Equal(FeriadoEsfera.Municipal, aniversario.FeriadoEsfera);

        var julho = PontoEspelhoCalculo.Montar(2026, 7, hoje, [ana], batidas);
        var pessoaJulho = Assert.Single(julho.Colaboradores);
        var revolucao = Dia(pessoaJulho, 9);
        Assert.Equal(FeriadoEsfera.Estadual, revolucao.FeriadoEsfera);
        Assert.Equal(180, revolucao.MinutosTrabalhados);
        Assert.Null(revolucao.MinutosSaldo);
        Assert.Equal(180, pessoaJulho.MinutosFeriado);
        Assert.Equal(
            pessoaJulho.Dias.Where(d => d.TipoDia == "util").Sum(d => d.MinutosSaldo ?? 0),
            pessoaJulho.MinutosSaldo);
    }

    [Fact]
    public void Corpus_Christi_e_municipal_e_nao_gera_jornada()
    {
        var ana = new PontoColaboradorRef("a", "Ana");
        var mes = PontoEspelhoCalculo.Montar(2026, 6, new DateOnly(2026, 12, 3), [ana], []);
        var dia = Dia(Assert.Single(mes.Colaboradores), 4);
        Assert.Equal("Corpus Christi", dia.FeriadoNome);
        Assert.Equal(FeriadoEsfera.Municipal, dia.FeriadoEsfera);
        Assert.Equal(0, dia.MinutosPrevistos);
        Assert.Null(dia.MinutosSaldo);
    }

    private static PontoEspelhoDiaDto Dia(PontoEspelhoColaboradorDto pessoa, int dia) =>
        pessoa.Dias.Single(d => d.Dia.Day == dia);

    private static PontoBatidaData Batida(string usuario, DateOnly dia, int hora, int minuto, string tipo) => new()
    {
        UsuarioId = usuario,
        UsuarioNome = "Ana",
        Dia = DateTime.SpecifyKind(dia.ToDateTime(TimeOnly.MinValue), DateTimeKind.Utc),
        Horario = DateTime.SpecifyKind(dia.ToDateTime(new TimeOnly(hora, minuto)), DateTimeKind.Utc),
        Tipo = tipo,
    };
}
