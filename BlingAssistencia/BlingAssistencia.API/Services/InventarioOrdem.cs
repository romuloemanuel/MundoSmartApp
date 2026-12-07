using System.Globalization;
using System.Text;

namespace MundoSmart.BlingAssistencia.API.Services;

/// <summary>
/// Ordem da recontagem: marca, linha e tipo de peça.
/// Não usa Família nem Compartilhado.
/// </summary>
public static class InventarioOrdem
{
    public const string LinhaGeral = "Geral";

    public sealed record ChaveModelo(
        int MarcaOrdem,
        string Marca,
        int LinhaOrdem,
        string Linha,
        int Numero,
        int Sufixo,
        string Nome);

    public static string Normalizar(string? texto)
    {
        if (string.IsNullOrWhiteSpace(texto)) return string.Empty;
        var form = texto.Trim().ToLowerInvariant().Normalize(NormalizationForm.FormD);
        var sb = new StringBuilder(form.Length);
        foreach (var c in form)
        {
            if (CharUnicodeInfo.GetUnicodeCategory(c) != UnicodeCategory.NonSpacingMark)
                sb.Append(c);
        }
        return sb.ToString().Normalize(NormalizationForm.FormC);
    }

    public static int MarcaOrdem(string? marca)
    {
        var n = Normalizar(marca);
        if (n is "samsung") return 0;
        if (n is "motorola" or "moto") return 1;
        if (n is "iphone" or "apple") return 2;
        return 10;
    }

    public static ChaveModelo Classificar(string? marca, string? nome)
    {
        var marcaNome = string.IsNullOrWhiteSpace(marca) ? "Sem marca" : marca.Trim();
        var modelo = string.IsNullOrWhiteSpace(nome) ? "" : nome.Trim();
        var n = Normalizar(modelo);
        var m = Normalizar(marcaNome);
        if (n.StartsWith("galaxy ")) n = n["galaxy ".Length..];
        if (m is "samsung") return Samsung(marcaNome, modelo, n);
        if (m is "motorola" or "moto") return Motorola(marcaNome, modelo, n);
        if (m is "iphone" or "apple") return Iphone(marcaNome, modelo, n);
        return new ChaveModelo(10, marcaNome, 0, LinhaGeral, 0, 0, modelo);
    }

    public static int Comparar(ChaveModelo a, ChaveModelo b)
    {
        var c = a.MarcaOrdem.CompareTo(b.MarcaOrdem);
        if (c != 0) return c;
        c = string.Compare(a.Marca, b.Marca, StringComparison.OrdinalIgnoreCase);
        if (c != 0) return c;
        c = a.LinhaOrdem.CompareTo(b.LinhaOrdem);
        if (c != 0) return c;
        c = string.Compare(a.Linha, b.Linha, StringComparison.OrdinalIgnoreCase);
        if (c != 0) return c;
        c = a.Numero.CompareTo(b.Numero);
        if (c != 0) return c;
        c = a.Sufixo.CompareTo(b.Sufixo);
        if (c != 0) return c;
        return string.Compare(a.Nome, b.Nome, StringComparison.OrdinalIgnoreCase);
    }

    public static string Grupo(string? categoria)
    {
        var n = Normalizar(categoria);
        if (n.Contains("vidro") && n.Contains("display")) return "Vidro para Display";
        if (n.Contains("tela") || n.Contains("incell") || n.Contains("oled") || n.Contains("lcd"))
            return "telas";
        if (n.Contains("bateria")) return "baterias";
        if (n.Contains("conector") && !n.Contains("placa")) return "conector";
        if (n.Contains("camera")) return "cameras";
        if (n.Contains("tampa")) return "Tampa traseira";
        if (n.Contains("vidro")) return "Vidro Traseiro";
        if (n.Contains("placa")) return "Placa conectora";
        if (n.Contains("lente")) return "Lentes";
        if (n.Contains("flex")) return "Flex";
        if (n.Contains("tag")) return "Tags";
        return string.IsNullOrWhiteSpace(categoria) ? "Outros" : categoria.Trim();
    }

    public static int GrupoOrdem(string grupo)
    {
        return grupo switch
        {
            "telas" => 0,
            "baterias" => 1,
            "conector" => 2,
            "cameras" => 3,
            "Tampa traseira" => 4,
            "Vidro Traseiro" => 5,
            "Vidro para Display" => 6,
            "Placa conectora" => 7,
            "Lentes" => 8,
            "Flex" => 9,
            "Tags" => 10,
            "Outros" => 11,
            _ => 20,
        };
    }

    public static bool PorCor(string grupo) =>
        grupo is "Tampa traseira" or "Vidro Traseiro";

    public static int VarianteTela(string? categoria)
    {
        var n = Normalizar(categoria);
        var comAro = n.Contains("com aro") || n.Contains("c/ aro") || n.Contains("c aro");
        var oled = n.Contains("oled");
        if (!comAro && !oled) return 0;
        if (!comAro) return 1;
        if (!oled) return 2;
        return 3;
    }

    public static string TipoTelaFiltro(string? categoria)
    {
        var n = Normalizar(categoria);
        if (n.Contains("com aro") || n.Contains("c/ aro") || n.Contains("c aro")) return "com-aro";
        if (n.Contains("oled")) return "oled";
        if (n.Contains("tela") || n.Contains("incell") || n.Contains("lcd")) return "sem-aro";
        return "outra";
    }

    public static string RotuloGrupo(string grupo) => grupo switch
    {
        "telas" => "Telas",
        "baterias" => "Baterias",
        "conector" => "Conector de carga",
        "cameras" => "Câmeras",
        _ => grupo,
    };

    public static string Titulo(string grupo, string marca, string linha)
    {
        var tipo = RotuloGrupo(grupo);
        if (linha == LinhaGeral) return $"{tipo} · {marca}";
        return $"{tipo} · {marca} · Linha {linha}";
    }

    private static ChaveModelo Samsung(string marca, string nome, string n)
    {
        if (n.Length > 0 && n[0] is 'a' or 'm' or 's' && TemNumero(n))
        {
            var linha = n[0] switch { 'a' => "A", 'm' => "M", _ => "S" };
            var ordem = n[0] switch { 'a' => 0, 'm' => 1, _ => 2 };
            var num = PrimeiroNumero(n);
            return new ChaveModelo(0, marca, ordem, linha, num, SufixoSamsung(Resto(n)), nome);
        }
        return new ChaveModelo(0, marca, 9, LinhaGeral, 0, 0, nome);
    }

    private static ChaveModelo Motorola(string marca, string nome, string n)
    {
        var t = n;
        if (t.StartsWith("moto ")) t = t["moto ".Length..];
        if (t.StartsWith("motorola ")) t = t["motorola ".Length..];
        if (t.StartsWith("edge"))
            return new ChaveModelo(1, marca, 2, "Edge", PrimeiroNumero(t), SufixoExtra(t), nome);
        if (t.StartsWith('e'))
            return new ChaveModelo(1, marca, 0, "E", PrimeiroNumero(t), SufixoExtra(t), nome);
        if (t.StartsWith('g'))
            return new ChaveModelo(1, marca, 1, "G", PrimeiroNumero(t), SufixoExtra(t), nome);
        return new ChaveModelo(1, marca, 9, LinhaGeral, 0, 0, nome);
    }

    private static ChaveModelo Iphone(string marca, string nome, string n)
    {
        var t = n.StartsWith("iphone ") ? n["iphone ".Length..] : n;
        var num = PrimeiroNumero(t);
        return new ChaveModelo(2, marca, num, num > 0 ? num.ToString() : LinhaGeral, num, SufixoIphone(t), nome);
    }

    private static int SufixoSamsung(string resto)
    {
        var r = resto.Trim();
        if (r.Length == 0) return 0;
        if (r == "core") return 1;
        if (r == "s") return 2;
        if (r == "fe") return 3;
        if (r is "plus" or "+") return 4;
        if (r == "ultra") return 5;
        return 6;
    }

    private static int SufixoIphone(string texto)
    {
        if (texto.Contains("pro max")) return 4;
        if (texto.Contains("pro")) return 3;
        if (texto.Contains("plus")) return 2;
        if (texto.Contains("mini")) return 1;
        return 0;
    }

    private static int SufixoExtra(string texto)
    {
        var resto = Resto(texto);
        return resto.Length == 0 ? 0 : 1;
    }

    private static string Resto(string texto)
    {
        var i = 0;
        while (i < texto.Length && !char.IsDigit(texto[i])) i++;
        while (i < texto.Length && char.IsDigit(texto[i])) i++;
        return texto[i..].Trim();
    }

    private static int PrimeiroNumero(string texto)
    {
        var i = 0;
        while (i < texto.Length && !char.IsDigit(texto[i])) i++;
        var ini = i;
        while (i < texto.Length && char.IsDigit(texto[i])) i++;
        return i > ini && int.TryParse(texto[ini..i], out var n) ? n : 0;
    }

    private static bool TemNumero(string texto) => texto.Any(char.IsDigit);
}
