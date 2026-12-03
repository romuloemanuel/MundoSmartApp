using MundoSmart.BlingAssistencia.API.Models.Mongo;
using MundoSmart.BlingAssistencia.API.Services;
using Xunit;

namespace MundoSmart.BlingAssistencia.API.Tests;

public class TecnicoDaContaTests
{
    private static TecnicoData Pessoa(string nome) => new() { Id = nome, Nome = nome, Ativo = true };

    [Fact]
    public void Acha_pelo_primeiro_nome_quando_a_conta_tem_sobrenome()
    {
        var pessoas = new[] { Pessoa("Gabriela"), Pessoa("Wesley"), Pessoa("Rômulo") };

        var achou = TecnicoDaConta.Achar(pessoas, "Gabriela Souza");

        Assert.Equal("Gabriela", achou?.Nome);
    }

    [Fact]
    public void Acha_romulo_sem_acento()
    {
        var pessoas = new[] { Pessoa("Rômulo"), Pessoa("Liniker") };

        var achou = TecnicoDaConta.Achar(pessoas, "Romulo");

        Assert.Equal("Rômulo", achou?.Nome);
    }

    [Fact]
    public void Nao_chuta_quando_o_primeiro_nome_aparece_em_duas_pessoas()
    {
        var pessoas = new[]
        {
            new TecnicoData { Id = "1", Nome = "Ana", Ativo = true },
            new TecnicoData { Id = "2", Nome = "Ana", Ativo = true },
        };

        Assert.Null(TecnicoDaConta.Achar(pessoas, "Ana Lima"));
    }
}
