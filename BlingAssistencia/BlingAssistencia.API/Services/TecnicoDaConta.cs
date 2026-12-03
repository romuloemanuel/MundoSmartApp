using MundoSmart.BlingAssistencia.API.Models.Mongo;

namespace MundoSmart.BlingAssistencia.API.Services;

/// <summary>
/// Acha a pessoa da tarefa a partir do nome da conta, mesmo com acento ou sobrenome.
/// </summary>
public static class TecnicoDaConta
{
    public static TecnicoData? Achar(IEnumerable<TecnicoData> ativos, string? nomeConta)
    {
        var pessoas = ativos.Where(t => t.Ativo && !string.IsNullOrWhiteSpace(t.Nome)).ToList();
        if (pessoas.Count == 0 || string.IsNullOrWhiteSpace(nomeConta)) return null;

        var exato = pessoas.FirstOrDefault(t => OsSituacaoHelper.NomesEquivalentes(t.Nome, nomeConta));
        if (exato is not null) return exato;

        var primeiro = PrimeiroNome(nomeConta);
        if (primeiro.Length == 0) return null;
        var porPrimeiro = pessoas
            .Where(t => OsSituacaoHelper.NomesEquivalentes(t.Nome, primeiro))
            .ToList();
        return porPrimeiro.Count == 1 ? porPrimeiro[0] : null;
    }

    public static string PrimeiroNome(string? nome)
    {
        var sem = OsSituacaoHelper.SemAcento(nome);
        var espaco = sem.IndexOf(' ');
        return espaco < 0 ? sem : sem[..espaco];
    }
}
