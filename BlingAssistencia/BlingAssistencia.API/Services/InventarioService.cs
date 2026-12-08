using MongoDB.Bson;
using MongoDB.Driver;
using MundoSmart.BlingAssistencia.API.Config;
using MundoSmart.BlingAssistencia.API.Infrastructure;
using MundoSmart.BlingAssistencia.API.Models.Bling;
using MundoSmart.BlingAssistencia.API.Models.Mongo;
using MundoSmart.BlingAssistencia.API.Repositories;

namespace MundoSmart.BlingAssistencia.API.Services;

public interface IInventarioService
{
    Task<InventarioPainel> PainelAsync(string usuarioId, bool admin);
    Task<InventarioPainel> ConsultarAsync(string inventarioId, string usuarioId, bool admin);
    Task<InventarioPainel> AbrirAsync(string nome, string usuarioId, string usuarioNome, bool admin);
    Task<InventarioPainel> FinalizarAsync(string inventarioId, string usuarioId, string usuarioNome);
    Task<InventarioPainel> ComecarAsync(string inventarioId, string etapaId, string usuarioId, string usuarioNome, bool admin);
    Task<InventarioPainel> DevolverAsync(string inventarioId, string etapaId, string usuarioId, bool admin);
    Task<InventarioPainel> SairAsync(string inventarioId, string etapaId, string usuarioId, bool admin);
    Task<InventarioPainel> ReabrirAsync(string inventarioId, string etapaId, string usuarioId, bool admin);
    Task<InventarioContarResposta> ContarAsync(string inventarioId, string itemId, int quantidade, bool? ajustar, string origem, string usuarioId, string usuarioNome, bool admin, int? sistemaAntes = null);
    Task<InventarioLotesResposta> ListarLotesItemAsync(string inventarioId, string itemId, string usuarioId);
    Task<List<InventarioOsOpcao>> ListarOsRetiradaAsync(string inventarioId, string itemId, string loteId, string usuarioId);
    Task<InventarioLotesResposta> IncluirNoLoteAsync(string inventarioId, string itemId, string loteId, string usuarioId, string usuarioNome);
    Task<InventarioLotesResposta> DiminuirLoteAsync(string inventarioId, string itemId, string loteId, string usuarioId, string usuarioNome);
    Task<InventarioPainel> ValidarLoteAsync(string inventarioId, string itemId, string loteId, string usuarioId, string usuarioNome, bool admin);
    Task<InventarioPainel> ValidarZeradasAsync(string inventarioId, string etapaId, string usuarioId, string usuarioNome, bool admin);
    Task<InventarioLotesResposta> RetirarDoLoteAsync(string inventarioId, string itemId, string loteId, string osId, string usuarioId, string usuarioNome);
    Task<InventarioPainel> ConfirmarZeradosAsync(string inventarioId, string etapaId, string usuarioId, string usuarioNome, bool admin);
    Task<InventarioPainel> AlterarForaAsync(string modeloId, bool fora, string usuarioId, bool admin);
    Task<List<InventarioModeloOpcao>> BuscarModelosAsync(string? termo);
    Task<InventarioEtapaDetalhe> DetalheEtapaAsync(string inventarioId, string etapaId);
}

public class InventarioService : IInventarioService
{
    public const string PrefixoAjuste = "Ajuste do inventário";

    private readonly IMongoCollection<InventarioData> _inventarios;
    private readonly IMongoCollection<InventarioEtapaData> _etapas;
    private readonly IMongoCollection<InventarioModeloFora> _fora;
    private readonly IMongoCollection<PecaEstoque> _pecas;
    private readonly IMongoCollection<ModeloAparelho> _modelos;
    private readonly IMongoCollection<LoteEstoque> _lotes;
    private readonly IMongoCollection<MovimentacaoEstoque> _movimentos;
    private readonly IMongoCollection<OsLocalData> _os;
    private readonly IUsuarioRepository _usuarios;
    private readonly IEstoqueLoteService _estoque;

    public InventarioService(
        MongoDbService mongo,
        IUsuarioRepository usuarios,
        IEstoqueLoteService estoque)
    {
        _inventarios = mongo.GetCollection<InventarioData>("inventarios");
        _etapas = mongo.GetCollection<InventarioEtapaData>("inventario_etapas");
        _fora = mongo.GetCollection<InventarioModeloFora>("inventario_modelos_fora");
        _pecas = mongo.GetCollection<PecaEstoque>("pecas_estoque");
        _modelos = mongo.GetCollection<ModeloAparelho>("modelos_aparelho");
        _lotes = mongo.GetCollection<LoteEstoque>("estoque_lotes");
        _movimentos = mongo.GetCollection<MovimentacaoEstoque>("estoque_movimentacoes");
        _os = mongo.GetCollection<OsLocalData>("os_local_data");
        _usuarios = usuarios;
        _estoque = estoque;
    }

    public async Task<InventarioPainel> PainelAsync(string usuarioId, bool admin)
    {
        var aberto = await _inventarios.Find(x => x.Status == "aberto").FirstOrDefaultAsync();
        var finalizados = await _inventarios.Find(x => x.Status == "finalizado")
            .SortByDescending(x => x.FinalizadoEm)
            .Limit(30)
            .ToListAsync();
        var pessoas = await PessoasAsync();
        if (aberto is null)
        {
            return new InventarioPainel
            {
                Admin = admin,
                Pessoas = pessoas,
                Finalizados = finalizados.Select(Resumo).ToList(),
            };
        }
        return await MontarPainelAsync(aberto, usuarioId, admin, pessoas, finalizados);
    }

    public async Task<InventarioPainel> ConsultarAsync(string inventarioId, string usuarioId, bool admin)
    {
        var inv = await ObterAsync(inventarioId);
        var pessoas = await PessoasAsync();
        var finalizados = await _inventarios.Find(x => x.Status == "finalizado")
            .SortByDescending(x => x.FinalizadoEm)
            .Limit(30)
            .ToListAsync();
        return await MontarPainelAsync(inv, usuarioId, admin, pessoas, finalizados);
    }

    public async Task<InventarioPainel> AbrirAsync(string nome, string usuarioId, string usuarioNome, bool admin)
    {
        if (await _inventarios.Find(x => x.Status == "aberto").AnyAsync())
            throw new ArgumentException("Já existe um inventário aberto.");
        var titulo = string.IsNullOrWhiteSpace(nome) ? $"Inventário de {HorarioBrasil.Agora:dd/MM/yyyy}" : nome.Trim();

        var agora = HorarioBrasil.Agora;
        var inv = new InventarioData
        {
            Nome = titulo,
            Status = "aberto",
            AbertoEm = agora,
            AbertoPorId = usuarioId,
            AbertoPorNome = usuarioNome,
        };
        await _inventarios.InsertOneAsync(inv);
        var etapas = await MontarEtapasAsync(inv.Id!);
        if (etapas.Count == 0)
        {
            await _inventarios.DeleteOneAsync(x => x.Id == inv.Id);
            throw new ArgumentException("Nenhuma peça com modelo participante para contar.");
        }
        await _etapas.InsertManyAsync(etapas);
        return await PainelAsync(usuarioId, admin);
    }

    public async Task<InventarioPainel> FinalizarAsync(string inventarioId, string usuarioId, string usuarioNome)
    {
        var inv = await ObterAbertoAsync(inventarioId);
        var etapas = await ListarEtapasAsync(inv.Id!);
        if (etapas.Any(e => e.Status != "fechada"))
            throw new ArgumentException("Ainda há etapa pendente ou em andamento.");
        inv.Status = "finalizado";
        inv.FinalizadoEm = HorarioBrasil.Agora;
        inv.FinalizadoPorNome = usuarioNome;
        await _inventarios.ReplaceOneAsync(x => x.Id == inv.Id, inv);
        return await PainelAsync(usuarioId, true);
    }

    public async Task<InventarioPainel> ComecarAsync(string inventarioId, string etapaId, string usuarioId, string usuarioNome, bool admin)
    {
        var inv = await ObterAbertoAsync(inventarioId);
        var etapas = await ListarEtapasAsync(inv.Id!);
        var etapa = etapas.FirstOrDefault(e => e.Id == etapaId)
            ?? throw new ArgumentException("Etapa não encontrada.");
        if (etapa.Status == "fechada")
            throw new ArgumentException("Essa etapa já foi fechada.");

        var minha = etapas.FirstOrDefault(e => e.Status == "em_andamento" && EstaContando(e, usuarioId));
        if (minha is not null && minha.Id != etapa.Id)
            throw new ArgumentException("Termine a etapa aberta antes de começar outra.");
        if (minha is not null)
            return await PainelAsync(usuarioId, admin);
        if (PessoasContando(etapas) >= LimiteContadores)
            throw new ArgumentException("Já há 3 pessoas contando. Espere alguém sair.");

        etapa.Contadores = ContadoresDe(etapa);
        etapa.Contadores.Add(new InventarioPessoa { Id = usuarioId, Nome = usuarioNome });
        if (etapa.Status != "em_andamento")
        {
            etapa.Status = "em_andamento";
            etapa.IniciadaEm = HorarioBrasil.Agora;
        }
        if (string.IsNullOrWhiteSpace(etapa.ResponsavelId))
        {
            etapa.ResponsavelId = usuarioId;
            etapa.ResponsavelNome = usuarioNome;
        }
        await _etapas.ReplaceOneAsync(x => x.Id == etapa.Id, etapa);
        return await PainelAsync(usuarioId, admin);
    }

    public async Task<InventarioPainel> DevolverAsync(string inventarioId, string etapaId, string usuarioId, bool admin)
    {
        var inv = await ObterAbertoAsync(inventarioId);
        var etapa = await ObterEtapaAsync(inv.Id!, etapaId);
        if (etapa.Status != "em_andamento")
            throw new ArgumentException("Só dá para devolver uma etapa em andamento.");
        etapa.Status = "pendente";
        etapa.ResponsavelId = null;
        etapa.ResponsavelNome = null;
        etapa.Contadores = [];
        etapa.IniciadaEm = null;
        await _etapas.ReplaceOneAsync(x => x.Id == etapa.Id, etapa);
        return await PainelAsync(usuarioId, admin);
    }

    public async Task<InventarioPainel> SairAsync(string inventarioId, string etapaId, string usuarioId, bool admin)
    {
        var inv = await ObterAbertoAsync(inventarioId);
        var etapa = await ObterEtapaAsync(inv.Id!, etapaId);
        if (!EstaContando(etapa, usuarioId))
            throw new ArgumentException("Você não está nesta contagem.");
        etapa.Contadores = ContadoresDe(etapa)
            .Where(p => !string.Equals(p.Id, usuarioId, StringComparison.OrdinalIgnoreCase))
            .ToList();
        if (etapa.Contadores.Count == 0)
        {
            etapa.Status = "pendente";
            etapa.ResponsavelId = null;
            etapa.ResponsavelNome = null;
            etapa.IniciadaEm = null;
        }
        else if (string.Equals(etapa.ResponsavelId, usuarioId, StringComparison.OrdinalIgnoreCase))
        {
            etapa.ResponsavelId = etapa.Contadores[0].Id;
            etapa.ResponsavelNome = etapa.Contadores[0].Nome;
        }
        await _etapas.ReplaceOneAsync(x => x.Id == etapa.Id, etapa);
        return await PainelAsync(usuarioId, admin);
    }

    public async Task<InventarioPainel> ReabrirAsync(string inventarioId, string etapaId, string usuarioId, bool admin)
    {
        var inv = await ObterAbertoAsync(inventarioId);
        var etapa = await ObterEtapaAsync(inv.Id!, etapaId);
        if (etapa.Status != "fechada")
            throw new ArgumentException("Só dá para reabrir uma etapa fechada.");
        if (string.IsNullOrWhiteSpace(etapa.ResponsavelId))
            throw new ArgumentException("Essa etapa não tem pessoa para voltar.");
        var etapas = await ListarEtapasAsync(inv.Id!);
        var ocupada = etapas.Any(e =>
            e.Id != etapa.Id && e.Status == "em_andamento" && EstaContando(e, etapa.ResponsavelId!));
        if (ocupada)
            throw new ArgumentException("Essa pessoa já está em outra etapa. Devolva a outra à fila antes.");
        if (PessoasContando(etapas.Where(e => e.Id != etapa.Id)) >= LimiteContadores)
            throw new ArgumentException("Já há 3 pessoas contando. Espere alguém sair.");
        etapa.Status = "em_andamento";
        etapa.Contadores = [new InventarioPessoa { Id = etapa.ResponsavelId, Nome = etapa.ResponsavelNome ?? "" }];
        etapa.Rodada += 1;
        etapa.FechadaEm = null;
        etapa.IniciadaEm = HorarioBrasil.Agora;
        await _etapas.ReplaceOneAsync(x => x.Id == etapa.Id, etapa);
        return await PainelAsync(usuarioId, admin);
    }

    public async Task<InventarioContarResposta> ContarAsync(
        string inventarioId, string itemId, int quantidade, bool? ajustar, string origem, string usuarioId, string usuarioNome, bool admin, int? sistemaAntes = null)
    {
        if (quantidade < 0) throw new ArgumentException("Quantidade não pode ser negativa.");
        var inv = await ObterAbertoAsync(inventarioId);
        var saldo = await SaldosAsync();
        var etapa = await EtapaEmAndamentoDoUsuarioAsync(inv.Id!, usuarioId);
        if (etapa is null)
        {
            var todas = await ListarEtapasAsync(inv.Id!);
            if (todas.Any(e => TemPendencia(e, saldo)))
                throw new ArgumentException("Você não tem etapa aberta.");
            etapa = todas.FirstOrDefault(e => e.Itens.Any(i => i.Id == itemId && i.Modelos.Count > 0))
                ?? throw new ArgumentException("Peça não está nesta etapa.");
        }
        var item = etapa.Itens.FirstOrDefault(i => i.Id == itemId && i.Modelos.Count > 0)
            ?? throw new ArgumentException("Peça não está nesta etapa.");
        var sistema = saldo.Quantidade(item);
        if (saldo.TemLote(item))
            throw new ArgumentException("Confira cada lote desta peça.");
        var edicao = string.Equals(origem, "edicao", StringComparison.OrdinalIgnoreCase);
        if (!edicao && sistema <= 0 && TemPendenteComEstoque(etapa, saldo))
            throw new ArgumentException("Peça com estoque não entra na lista de zerados.");

        if (edicao && quantidade == 0 && sistema == 0)
        {
            item.Contagens.RemoveAll(c => c.Rodada == etapa.Rodada);
            await _etapas.ReplaceOneAsync(x => x.Id == etapa.Id, etapa);
            return new InventarioContarResposta { Painel = await PainelAsync(usuarioId, admin) };
        }

        var sistemaRegistrado = sistema;
        var ajustado = false;
        var lotesJaAjustados = sistemaAntes is int antes && antes != quantidade && sistema == quantidade;
        if (lotesJaAjustados)
        {
            sistemaRegistrado = sistemaAntes!.Value;
            ajustado = true;
        }
        else if (quantidade != sistema && ajustar is null)
        {
            return new InventarioContarResposta
            {
                PrecisaDecisao = true,
                Sistema = sistema,
                Encontrada = quantidade,
            };
        }
        else
        {
            ajustado = quantidade != sistema && ajustar == true;
            if (ajustado)
            {
                await _estoque.AjustarSaldoInventarioAsync(
                    item.PecaId,
                    item.Cor,
                    quantidade,
                    $"{PrefixoAjuste} · {usuarioNome}");
            }
        }

        item.Contagens.Add(new InventarioContagem
        {
            UsuarioId = usuarioId,
            UsuarioNome = usuarioNome,
            Em = HorarioBrasil.Agora,
            Rodada = etapa.Rodada,
            QuantidadeSistema = sistemaRegistrado,
            QuantidadeEncontrada = quantidade,
            Diferenca = quantidade - sistemaRegistrado,
            Ajustado = ajustado,
            Origem = edicao ? "edicao" : "individual",
        });
        FecharSeCompleta(etapa, saldo);
        await _etapas.ReplaceOneAsync(x => x.Id == etapa.Id, etapa);
        return new InventarioContarResposta { Painel = await PainelAsync(usuarioId, admin) };
    }

    public async Task<InventarioPainel> ConfirmarZeradosAsync(string inventarioId, string etapaId, string usuarioId, string usuarioNome, bool admin)
    {
        var inv = await ObterAbertoAsync(inventarioId);
        var etapas = await ListarEtapasAsync(inv.Id!);
        var saldo = await SaldosAsync();
        if (etapas.Any(e => TemPendenteComEstoque(e, saldo)))
            throw new ArgumentException("Ainda há peça com estoque.");
        if (etapas.Any(e => e.Itens.Any(i => LotePendente(e, i, saldo))))
            throw new ArgumentException("Ainda há lote para conferir.");

        var agora = HorarioBrasil.Agora;
        foreach (var etapa in etapas)
        {
            var mudou = false;
            foreach (var item in etapa.Itens.Where(i => i.Modelos.Count > 0 && Pendente(i, etapa.Rodada)))
            {
                if (saldo.Quantidade(item) != 0 || LotePendente(etapa, item, saldo)) continue;
                item.Contagens.Add(new InventarioContagem
                {
                    UsuarioId = usuarioId,
                    UsuarioNome = usuarioNome,
                    Em = agora,
                    Rodada = etapa.Rodada,
                    QuantidadeSistema = 0,
                    QuantidadeEncontrada = 0,
                    Diferenca = 0,
                    Ajustado = false,
                    Origem = "grupo",
                });
                mudou = true;
            }
            if (!TemPendenteComEstoque(etapa, saldo) && etapa.Itens.All(i => i.Modelos.Count == 0 || !Pendente(i, etapa.Rodada)))
            {
                if (etapa.Status != "fechada")
                {
                    etapa.Status = "fechada";
                    etapa.FechadaEm = agora;
                    mudou = true;
                }
            }
            if (mudou)
                await _etapas.ReplaceOneAsync(x => x.Id == etapa.Id, etapa);
        }
        return await PainelAsync(usuarioId, admin);
    }

    public async Task<InventarioLotesResposta> ListarLotesItemAsync(string inventarioId, string itemId, string usuarioId)
    {
        var (_, item) = await EtapaDoItemAsync(inventarioId, itemId, usuarioId);
        return await MontarLotesAsync(item);
    }

    public async Task<List<InventarioOsOpcao>> ListarOsRetiradaAsync(string inventarioId, string itemId, string loteId, string usuarioId)
    {
        var (_, item) = await EtapaDoItemAsync(inventarioId, itemId, usuarioId);
        var lote = await _lotes.Find(x => x.Id == loteId && x.PecaId == item.PecaId).FirstOrDefaultAsync()
            ?? throw new ArgumentException("Lote não encontrado.");
        var modelos = item.Modelos.Select(m => m.ModeloId).Where(id => !string.IsNullOrWhiteSpace(id)).ToList();
        if (!string.IsNullOrWhiteSpace(lote.ModeloId) && !modelos.Contains(lote.ModeloId))
            modelos.Add(lote.ModeloId);

        var filtros = new List<FilterDefinition<OsLocalData>>();
        if (modelos.Count > 0)
            filtros.Add(Builders<OsLocalData>.Filter.In(x => x.ModeloId, modelos));
        foreach (var modelo in item.Modelos.Where(m => !string.IsNullOrWhiteSpace(m.Nome) && !string.IsNullOrWhiteSpace(m.Marca)))
        {
            filtros.Add(
                Builders<OsLocalData>.Filter.Eq(x => x.ModeloNome, modelo.Nome.Trim())
                & Builders<OsLocalData>.Filter.Eq(x => x.MarcaNome, modelo.Marca.Trim()));
        }
        if (filtros.Count == 0) return [];

        var lista = await _os.Find(Builders<OsLocalData>.Filter.Or(filtros)).Limit(200).ToListAsync();
        return lista
            .Where(os => !OsSituacaoHelper.EhForaFiltroPadrao(os.Situacao))
            .Where(os => !(os.Itens ?? []).Any(i =>
                string.Equals(i.PecaId, item.PecaId, StringComparison.OrdinalIgnoreCase)
                && (string.IsNullOrWhiteSpace(item.Cor) || string.Equals(i.Cor, item.Cor, StringComparison.OrdinalIgnoreCase))))
            .Select(os =>
            {
                var pecas = (os.Itens ?? []).Where(EhPecaUsada).ToList();
                var usadas = pecas.Sum(i => Math.Max(1, (int)Math.Round(i.Quantidade, MidpointRounding.AwayFromZero)));
                return (Os: os, Usadas: usadas, Nomes: pecas
                    .Select(i => string.IsNullOrWhiteSpace(i.Descricao) ? "Peça" : i.Descricao.Trim())
                    .ToList());
            })
            .OrderBy(x => x.Usadas)
            .ThenByDescending(x => string.Equals(x.Os.ModeloId, lote.ModeloId, StringComparison.OrdinalIgnoreCase))
            .ThenByDescending(x => x.Os.DataEntrada)
            .Select(x => new InventarioOsOpcao
            {
                Id = x.Os.MongoId ?? "",
                Numero = string.IsNullOrWhiteSpace(x.Os.OsNumero) ? x.Os.BlingId.ToString() : x.Os.OsNumero,
                Modelo = x.Os.ModeloNome ?? "",
                Cliente = x.Os.ContatoNome ?? "",
                Situacao = x.Os.Situacao ?? "",
                Imei = x.Os.Imei ?? "",
                Tecnico = x.Os.TecnicoNome ?? "",
                Entrada = x.Os.DataEntrada is DateTime entrada && entrada.Year >= 2000
                    ? entrada.ToString("dd/MM/yyyy")
                    : "",
                PecasUsadas = x.Usadas,
                Pecas = x.Nomes.Count == 0 ? "" : string.Join(" · ", x.Nomes),
            })
            .Where(os => !string.IsNullOrWhiteSpace(os.Id))
            .ToList();
    }

    private static bool EhPecaUsada(BlingOrdemServicoItem item)
    {
        if (string.Equals(item.TipoItem, "servico", StringComparison.OrdinalIgnoreCase)) return false;
        return !string.IsNullOrWhiteSpace(item.PecaId)
            || string.Equals(item.TipoItem, "peca", StringComparison.OrdinalIgnoreCase)
            || item.QuantidadeEstoqueBaixada > 0
            || !string.IsNullOrWhiteSpace(item.OrigemPeca)
            || !string.IsNullOrWhiteSpace(item.Descricao);
    }

    public async Task<InventarioLotesResposta> IncluirNoLoteAsync(string inventarioId, string itemId, string loteId, string usuarioId, string usuarioNome)
    {
        var (etapa, item) = await EtapaDoItemAsync(inventarioId, itemId, usuarioId);
        await ExigirLoteDaPecaAsync(loteId, item);
        await _estoque.IncluirUnidadeLoteAsync(loteId, $"{PrefixoAjuste} · incluir · {usuarioNome}");
        await InvalidarLoteAsync(etapa, item, loteId);
        return await MontarLotesAsync(item);
    }

    public async Task<InventarioLotesResposta> DiminuirLoteAsync(string inventarioId, string itemId, string loteId, string usuarioId, string usuarioNome)
    {
        var (etapa, item) = await EtapaDoItemAsync(inventarioId, itemId, usuarioId);
        var lote = await ExigirLoteDaPecaAsync(loteId, item);
        if (lote.QuantidadeRestante <= 0)
            throw new ArgumentException("Esse lote já está zerado.");
        await _estoque.ConsumirUnidadeLoteAsync(
            loteId,
            $"{PrefixoAjuste} · diminuir · {usuarioNome}",
            null,
            null);
        await InvalidarLoteAsync(etapa, item, loteId);
        return await MontarLotesAsync(item);
    }

    public async Task<InventarioPainel> ValidarLoteAsync(string inventarioId, string itemId, string loteId, string usuarioId, string usuarioNome, bool admin)
    {
        var (etapa, item) = await EtapaDoItemAsync(inventarioId, itemId, usuarioId);
        var lote = await ExigirLoteDaPecaAsync(loteId, item);
        var agora = HorarioBrasil.Agora;
        item.LotesOk ??= [];
        if (item.LotesOk.Any(x => x.LoteId == loteId && x.Quantidade == lote.QuantidadeRestante))
            return await PainelAsync(usuarioId, admin);
        item.LotesOk.RemoveAll(x => x.LoteId == loteId);
        item.LotesOk.Add(new InventarioLoteOk
        {
            LoteId = loteId,
            Quantidade = lote.QuantidadeRestante,
            UsuarioId = usuarioId,
            UsuarioNome = usuarioNome,
            Em = agora,
        });

        var montado = await MontarLotesAsync(item);
        if (montado.Lotes.Count > 0 && montado.Lotes.All(l => l.Validado) && Pendente(item, etapa.Rodada))
        {
            item.Contagens.Add(new InventarioContagem
            {
                UsuarioId = usuarioId,
                UsuarioNome = usuarioNome,
                Em = agora,
                Rodada = etapa.Rodada,
                QuantidadeSistema = montado.Saldo,
                QuantidadeEncontrada = montado.Saldo,
                Diferenca = 0,
                Ajustado = false,
                Origem = "lotes",
            });
            FecharSeCompleta(etapa, await SaldosAsync());
        }

        await _etapas.ReplaceOneAsync(x => x.Id == etapa.Id, etapa);
        return await PainelAsync(usuarioId, admin);
    }

    public async Task<InventarioPainel> ValidarZeradasAsync(string inventarioId, string etapaId, string usuarioId, string usuarioNome, bool admin)
    {
        var inv = await ObterAbertoAsync(inventarioId);
        var etapa = await EtapaEmAndamentoDoUsuarioAsync(inv.Id!, usuarioId)
            ?? throw new ArgumentException("Você não tem etapa aberta.");
        if (!string.Equals(etapa.Id, etapaId, StringComparison.OrdinalIgnoreCase))
            throw new ArgumentException("Essa etapa não é a sua contagem.");

        var saldo = await SaldosAsync();
        var agora = HorarioBrasil.Agora;
        var marcou = 0;
        foreach (var item in etapa.Itens.Where(i => i.Modelos.Count > 0 && Pendente(i, etapa.Rodada) && saldo.Quantidade(i) <= 0))
        {
            var visiveis = LotesVisiveis(saldo.Lotes(item));
            item.LotesOk ??= [];
            foreach (var lote in visiveis.Where(l => l.QuantidadeRestante <= 0 && !string.IsNullOrWhiteSpace(l.Id)))
            {
                if (item.LotesOk.Any(x => x.LoteId == lote.Id && x.Quantidade == lote.QuantidadeRestante)) continue;
                item.LotesOk.RemoveAll(x => x.LoteId == lote.Id);
                item.LotesOk.Add(new InventarioLoteOk
                {
                    LoteId = lote.Id!,
                    Quantidade = lote.QuantidadeRestante,
                    UsuarioId = usuarioId,
                    UsuarioNome = usuarioNome,
                    Em = agora,
                });
                marcou++;
            }

            var todosOk = visiveis.Count > 0 && visiveis.All(l =>
                item.LotesOk.Any(x => x.LoteId == l.Id && x.Quantidade == l.QuantidadeRestante));
            if (visiveis.Count == 0 || todosOk)
            {
                item.Contagens.Add(new InventarioContagem
                {
                    UsuarioId = usuarioId,
                    UsuarioNome = usuarioNome,
                    Em = agora,
                    Rodada = etapa.Rodada,
                    QuantidadeSistema = 0,
                    QuantidadeEncontrada = 0,
                    Diferenca = 0,
                    Ajustado = false,
                    Origem = visiveis.Count == 0 ? "grupo" : "lotes",
                });
                marcou++;
            }
        }

        if (marcou == 0)
            throw new ArgumentException("Não há peça zerada para validar.");

        FecharSeCompleta(etapa, saldo);
        await _etapas.ReplaceOneAsync(x => x.Id == etapa.Id, etapa);
        return await PainelAsync(usuarioId, admin);
    }

    public async Task<InventarioLotesResposta> RetirarDoLoteAsync(string inventarioId, string itemId, string loteId, string osId, string usuarioId, string usuarioNome)
    {
        var (etapa, item) = await EtapaDoItemAsync(inventarioId, itemId, usuarioId);
        var lote = await ExigirLoteDaPecaAsync(loteId, item);
        if (lote.QuantidadeRestante <= 0)
            throw new ArgumentException("Esse lote já está zerado.");
        if (string.IsNullOrWhiteSpace(osId))
            throw new ArgumentException("Escolha a OS para atrelar a peça.");

        var os = await _os.Find(x => x.MongoId == osId).FirstOrDefaultAsync()
            ?? throw new ArgumentException("OS não encontrada.");
        if (OsSituacaoHelper.EhForaFiltroPadrao(os.Situacao))
            throw new ArgumentException("Essa OS não está aberta.");
        if ((os.Itens ?? []).Any(i => string.Equals(i.PecaId, item.PecaId, StringComparison.OrdinalIgnoreCase)))
            throw new ArgumentException("Essa OS já tem essa peça.");

        var peca = await _pecas.Find(x => x.Id == item.PecaId).FirstOrDefaultAsync()
            ?? throw new ArgumentException("Peça não encontrada.");
        os.Itens ??= [];
        os.Itens.Add(new BlingOrdemServicoItem
        {
            Descricao = string.IsNullOrWhiteSpace(item.Cor) ? peca.Nome : $"{peca.Nome} · {item.Cor}",
            Quantidade = 1,
            ValorUnitario = peca.ValorSugeridoTroca ?? 0,
            ValorSugeridoTroca = peca.ValorSugeridoTroca,
            TipoItem = "peca",
            PecaId = peca.Id,
            MarcaPeca = peca.MarcaPeca,
            Cor = item.Cor,
            QuantidadeEstoqueBaixada = 1,
            CustoPeca = lote.CustoUnitario,
            OrigemPeca = "estoque",
        });
        await _os.ReplaceOneAsync(x => x.MongoId == os.MongoId, os);

        var numero = string.IsNullOrWhiteSpace(os.OsNumero) ? os.BlingId.ToString() : os.OsNumero;
        try
        {
            await _estoque.ConsumirUnidadeLoteAsync(
                loteId,
                $"{PrefixoAjuste} · OS {numero} · {usuarioNome}",
                os.BlingId > 0 ? os.BlingId : null,
                numero);
        }
        catch
        {
            os.Itens.RemoveAt(os.Itens.Count - 1);
            await _os.ReplaceOneAsync(x => x.MongoId == os.MongoId, os);
            throw;
        }
        await InvalidarLoteAsync(etapa, item, loteId);
        return await MontarLotesAsync(item);
    }

    private async Task InvalidarLoteAsync(InventarioEtapaData etapa, InventarioItemData item, string loteId)
    {
        item.LotesOk ??= [];
        item.LotesOk.RemoveAll(x => x.LoteId == loteId);
        var tirouContagem = item.Contagens.RemoveAll(c => c.Rodada == etapa.Rodada) > 0;
        if (tirouContagem && etapa.Status == "fechada")
        {
            etapa.Status = "em_andamento";
            etapa.FechadaEm = null;
        }
        await _etapas.ReplaceOneAsync(x => x.Id == etapa.Id, etapa);
    }

    private async Task<(InventarioEtapaData Etapa, InventarioItemData Item)> EtapaDoItemAsync(string inventarioId, string itemId, string usuarioId)
    {
        var inv = await ObterAbertoAsync(inventarioId);
        var etapa = await EtapaEmAndamentoDoUsuarioAsync(inv.Id!, usuarioId)
            ?? throw new ArgumentException("Você não tem etapa aberta.");
        var item = etapa.Itens.FirstOrDefault(i => i.Id == itemId && i.Modelos.Count > 0)
            ?? throw new ArgumentException("Peça não está nesta etapa.");
        return (etapa, item);
    }

    private async Task<LoteEstoque> ExigirLoteDaPecaAsync(string loteId, InventarioItemData item)
    {
        var lote = await _lotes.Find(x => x.Id == loteId && x.PecaId == item.PecaId).FirstOrDefaultAsync()
            ?? throw new ArgumentException("Lote não encontrado.");
        if (!string.IsNullOrWhiteSpace(item.Cor)
            && !string.Equals(lote.Cor?.Trim(), item.Cor.Trim(), StringComparison.OrdinalIgnoreCase))
            throw new ArgumentException("Esse lote é de outra cor.");
        return lote;
    }

    private static bool PedidoDeCompra(string? numero)
    {
        if (string.IsNullOrWhiteSpace(numero)) return false;
        var n = numero.Trim();
        if (n.Equals("ESTOQUE-INICIAL", StringComparison.OrdinalIgnoreCase)) return false;
        if (n.Equals("INVENTARIO", StringComparison.OrdinalIgnoreCase)) return false;
        if (n.StartsWith("ESTORNO", StringComparison.OrdinalIgnoreCase)) return false;
        return true;
    }

    private async Task<InventarioLotesResposta> MontarLotesAsync(InventarioItemData item)
    {
        var filtro = Builders<LoteEstoque>.Filter.Eq(x => x.PecaId, item.PecaId);
        var lotes = await _lotes.Find(filtro).ToListAsync();
        if (!string.IsNullOrWhiteSpace(item.Cor))
        {
            lotes = lotes.Where(l => string.Equals(l.Cor?.Trim(), item.Cor.Trim(), StringComparison.OrdinalIgnoreCase)).ToList();
        }
        var visiveis = LotesVisiveis(lotes);
        item.LotesOk ??= [];
        return new InventarioLotesResposta
        {
            Saldo = lotes.Sum(l => Math.Max(0, l.QuantidadeRestante)),
            Lotes = visiveis.Select(l =>
            {
                var ok = item.LotesOk.FirstOrDefault(o => o.LoteId == l.Id && o.Quantidade == l.QuantidadeRestante);
                return new InventarioLoteLinha
                {
                    Id = l.Id ?? "",
                    Pedido = l.NumeroPedido?.Trim() ?? "",
                    Fornecedor = l.Fornecedor,
                    Marca = l.MarcaPeca?.Trim() ?? "",
                    Modelo = l.ModeloNome ?? "",
                    Cor = l.Cor,
                    GarantiaMeses = l.GarantiaMeses,
                    GarantiaAte = l.DataVencimentoGarantia.Year >= 2000
                        ? l.DataVencimentoGarantia.ToString("dd/MM/yyyy")
                        : "",
                    Entrada = l.DataEntrada.ToString("dd/MM/yyyy"),
                    Restante = l.QuantidadeRestante,
                    Inicial = l.QuantidadeInicial,
                    Custo = l.CustoUnitario,
                    Fechado = l.QuantidadeRestante <= 0,
                    Validado = ok is not null,
                    ValidadoPor = ok?.UsuarioNome ?? "",
                };
            }).ToList(),
        };
    }

    public async Task<InventarioPainel> AlterarForaAsync(string modeloId, bool fora, string usuarioId, bool admin)
    {
        if (string.IsNullOrWhiteSpace(modeloId))
            throw new ArgumentException("Modelo é obrigatório.");
        var modelo = await _modelos.Find(x => x.Id == modeloId).FirstOrDefaultAsync()
            ?? throw new ArgumentException("Modelo não encontrado.");
        if (fora)
        {
            var ja = await _fora.Find(x => x.ModeloId == modeloId).AnyAsync();
            if (!ja)
            {
                await _fora.InsertOneAsync(new InventarioModeloFora
                {
                    ModeloId = modeloId,
                    Nome = modelo.Nome,
                    Marca = modelo.MarcaNome ?? "",
                });
            }
        }
        else
        {
            await _fora.DeleteManyAsync(x => x.ModeloId == modeloId);
        }

        var aberto = await _inventarios.Find(x => x.Status == "aberto").FirstOrDefaultAsync();
        if (aberto is not null)
            await ReposicionarAsync(aberto.Id!);
        return await PainelAsync(usuarioId, admin);
    }

    public async Task<List<InventarioModeloOpcao>> BuscarModelosAsync(string? termo)
    {
        var n = InventarioOrdem.Normalizar(termo);
        if (n.Length < 2) return [];
        var todos = await _modelos.Find(FilterDefinition<ModeloAparelho>.Empty).ToListAsync();
        var fora = (await _fora.Find(FilterDefinition<InventarioModeloFora>.Empty).ToListAsync())
            .Select(x => x.ModeloId).ToHashSet();
        return todos
            .Where(m => !string.IsNullOrWhiteSpace(m.Id) && !fora.Contains(m.Id))
            .Where(m => InventarioOrdem.Normalizar($"{m.MarcaNome} {m.Nome}").Contains(n))
            .OrderBy(m => m.MarcaNome).ThenBy(m => m.Nome)
            .Take(20)
            .Select(m => new InventarioModeloOpcao { ModeloId = m.Id!, Nome = m.Nome, Marca = m.MarcaNome ?? "" })
            .ToList();
    }

    public async Task<InventarioEtapaDetalhe> DetalheEtapaAsync(string inventarioId, string etapaId)
    {
        var etapa = await ObterEtapaAsync(inventarioId, etapaId);
        var saldo = await SaldosAsync();
        return new InventarioEtapaDetalhe
        {
            Id = etapa.Id!,
            Titulo = etapa.Titulo,
            Status = etapa.Status,
            Itens = etapa.Itens
                .Where(i => i.Modelos.Count > 0)
                .OrderBy(i => i.Ordem)
                .Select(i =>
                {
                    var ultima = i.Contagens.OrderBy(c => c.Em).LastOrDefault();
                    return new InventarioItemDetalhe
                    {
                        PecaNome = i.PecaNome,
                        Cor = i.Cor,
                        Modelos = JuntarModelos(i),
                        SistemaAtual = saldo.Quantidade(i),
                        Ultima = ultima is null ? null : MapContagem(ultima),
                        Historico = i.Contagens.OrderByDescending(c => c.Em).Skip(1).Select(MapContagem).ToList(),
                    };
                }).ToList(),
        };
    }

    private async Task<InventarioPainel> MontarPainelAsync(
        InventarioData inv,
        string usuarioId,
        bool admin,
        List<InventarioPessoa> pessoas,
        List<InventarioData> finalizados)
    {
        var etapas = await ListarEtapasAsync(inv.Id!);
        var saldo = await SaldosAsync();
        var participante = inv.Status == "aberto";
        var minha = etapas.FirstOrDefault(e => e.Status == "em_andamento" && EstaContando(e, usuarioId));
        if (minha is not null && !TemPendencia(minha, saldo))
        {
            minha.Status = "fechada";
            minha.FechadaEm = HorarioBrasil.Agora;
            await _etapas.ReplaceOneAsync(x => x.Id == minha.Id, minha);
            minha = null;
        }
        var fechadas = etapas.Count(e => e.Status == "fechada");
        var abertas = etapas.Count(e => e.Status != "fechada");
        var emCurso = etapas
            .Where(e => e.Status == "em_andamento" && TemPendencia(e, saldo))
            .OrderBy(e => e.Ordem)
            .FirstOrDefault();
        var sugestao = minha is null && inv.Status == "aberto" && participante
            ? emCurso ?? Sugerir(etapas, usuarioId, saldo)
            : null;
        var estoquePendente = etapas.Any(e => TemPendencia(e, saldo));
        var zerosFinais = !estoquePendente
            ? etapas
                .OrderBy(e => e.Ordem)
                .SelectMany(e => e.Itens
                    .Where(i => i.Modelos.Count > 0 && Pendente(i, e.Rodada) && saldo.Quantidade(i) == 0 && !LotePendente(e, i, saldo))
                    .OrderBy(i => i.Ordem)
                    .Select(i => MapLinha(i, saldo, null)))
                .ToList()
            : [];
        string? mensagem = null;
        var contandoAgora = PessoasContando(etapas);
        if (inv.Status == "aberto" && participante && minha is null && contandoAgora >= LimiteContadores)
            mensagem = "Já há 3 pessoas contando. Espere alguém sair para entrar.";
        else if (inv.Status == "aberto" && participante && minha is null && sugestao is null && zerosFinais.Count == 0)
        {
            mensagem = etapas.Any(e => e.Status == "em_andamento")
                ? "Você terminou o que estava livre. O inventário segue com outra pessoa."
                : "Tudo contado. Aguardando o admin finalizar.";
        }

        var livres = etapas
            .Where(e => (e.Status == "pendente" || e.Status == "em_andamento") && (!estoquePendente || TemPendencia(e, saldo)))
            .OrderBy(e => e.Status == "em_andamento" ? 0 : 1)
            .ThenBy(e => e.Ordem)
            .ToList();
        if (sugestao is not null)
        {
            livres = livres
                .OrderBy(e => e.Marca == sugestao.Marca && e.Grupo == sugestao.Grupo ? 0 : e.Marca == sugestao.Marca ? 1 : 2)
                .ThenBy(e => e.Ordem)
                .ToList();
        }

        var mudancas = await MudancasAsync(etapas);
        return new InventarioPainel
        {
            Admin = admin,
            Participante = participante,
            Pessoas = pessoas,
            Aberto = MapAberto(inv),
            Finalizados = finalizados.Select(Resumo).ToList(),
            Mensagem = mensagem,
            ContandoAgora = contandoAgora,
            LimiteContando = LimiteContadores,
            Sugestao = sugestao is null ? null : MapCard(sugestao, saldo),
            Livres = livres.Select(e => MapCard(e, saldo)).ToList(),
            Concluidas = etapas
                .Where(e => e.Status == "fechada")
                .OrderByDescending(e => e.FechadaEm)
                .Select(MapConcluida)
                .ToList(),
            Contagem = minha is not null
                ? await MapContagemAsync(minha, saldo)
                : zerosFinais.Count == 0 || etapas.Any(e => e.Status == "em_andamento")
                    ? null
                    : new InventarioContagemView
                    {
                        EtapaId = "final",
                        Titulo = "Peças com estoque zero",
                        Fase = "zerados",
                        Zerados = zerosFinais,
                        TotalZerados = zerosFinais.Count,
                    },
            Progresso = new InventarioProgresso
            {
                Fechadas = fechadas,
                Total = etapas.Count,
                Faltam = abertas + (abertas == 0 && zerosFinais.Count > 0 ? 1 : 0),
                PodeFinalizar = inv.Status == "aberto" && abertas == 0 && zerosFinais.Count == 0 && etapas.Count > 0,
                Motivo = abertas == 0
                    ? zerosFinais.Count == 0 ? null : "Faltam as peças com estoque zero."
                    : abertas == 1 ? "Falta 1 etapa." : $"Faltam {abertas} etapas.",
            },
            Mapa = admin ? MapMapa(etapas) : [],
            Mudancas = admin ? mudancas : [],
            Fora = admin ? await ForaAsync() : [],
        };
    }

    private async Task ReposicionarAsync(string inventarioId)
    {
        var atuais = await ListarEtapasAsync(inventarioId);
        var guardados = new Dictionary<string, InventarioItemData>(StringComparer.OrdinalIgnoreCase);
        foreach (var etapa in atuais)
        foreach (var item in etapa.Itens)
            guardados[ChaveItem(item.PecaId, item.Cor)] = item;

        var desejadas = await MontarEtapasAsync(inventarioId);
        var porChave = atuais.ToDictionary(e => ChaveEtapa(e.Marca, e.Linha, e.Grupo), e => e, StringComparer.OrdinalIgnoreCase);

        foreach (var desejada in desejadas)
        {
            foreach (var item in desejada.Itens)
            {
                if (!guardados.TryGetValue(ChaveItem(item.PecaId, item.Cor), out var antigo)) continue;
                item.Id = antigo.Id;
                item.Contagens = antigo.Contagens;
            }
            if (porChave.TryGetValue(ChaveEtapa(desejada.Marca, desejada.Linha, desejada.Grupo), out var existente))
            {
                existente.Itens = desejada.Itens;
                existente.Ordem = desejada.Ordem;
                existente.Titulo = desejada.Titulo;
                if (existente.Itens.All(i => i.Modelos.Count == 0) && existente.Status == "em_andamento")
                    FecharVazia(existente);
                await _etapas.ReplaceOneAsync(x => x.Id == existente.Id, existente);
            }
            else
            {
                await _etapas.InsertOneAsync(desejada);
            }
        }

        var chavesNovas = desejadas.Select(e => ChaveEtapa(e.Marca, e.Linha, e.Grupo)).ToHashSet(StringComparer.OrdinalIgnoreCase);
        foreach (var etapa in atuais)
        {
            if (chavesNovas.Contains(ChaveEtapa(etapa.Marca, etapa.Linha, etapa.Grupo))) continue;
            if (etapa.Status == "pendente")
                await _etapas.DeleteOneAsync(x => x.Id == etapa.Id);
            else
            {
                etapa.Itens = [];
                if (etapa.Status == "em_andamento") FecharVazia(etapa);
                await _etapas.ReplaceOneAsync(x => x.Id == etapa.Id, etapa);
            }
        }
    }

    private static void FecharVazia(InventarioEtapaData etapa)
    {
        etapa.Status = "fechada";
        etapa.FechadaEm = HorarioBrasil.Agora;
    }

    private async Task<List<InventarioEtapaData>> MontarEtapasAsync(string inventarioId)
    {
        var fora = (await _fora.Find(FilterDefinition<InventarioModeloFora>.Empty).ToListAsync())
            .Select(x => x.ModeloId).ToHashSet();
        var pecas = await _pecas.Find(FilterDefinition<PecaEstoque>.Empty).ToListAsync();
        var modelosCatalogo = await _modelos.Find(FilterDefinition<ModeloAparelho>.Empty).ToListAsync();
        var porId = modelosCatalogo.Where(m => !string.IsNullOrWhiteSpace(m.Id)).ToDictionary(m => m.Id!, m => m);

        var grupos = new Dictionary<string, InventarioEtapaData>(StringComparer.OrdinalIgnoreCase);
        foreach (var peca in pecas)
        {
            if (!peca.EstoqueNaLoja || string.IsNullOrWhiteSpace(peca.Id)) continue;
            var ligados = new List<(ModeloCompativel Vinculo, InventarioOrdem.ChaveModelo Chave)>();
            foreach (var vinculo in peca.ModelosCompativeis ?? [])
            {
                if (string.IsNullOrWhiteSpace(vinculo.ModeloId) || fora.Contains(vinculo.ModeloId)) continue;
                porId.TryGetValue(vinculo.ModeloId, out var catalogo);
                var marca = catalogo?.MarcaNome ?? vinculo.MarcaNome ?? "";
                var nome = catalogo?.Nome ?? vinculo.ModeloNome ?? "";
                if (string.IsNullOrWhiteSpace(nome)) continue;
                ligados.Add((vinculo, InventarioOrdem.Classificar(marca, nome)));
            }
            if (ligados.Count == 0) continue;
            ligados.Sort((a, b) => InventarioOrdem.Comparar(a.Chave, b.Chave));
            var primeiro = ligados[0].Chave;
            var grupo = InventarioOrdem.Grupo(peca.Categoria);
            var modelosItem = ligados.Select(x => new InventarioModeloItem
            {
                ModeloId = x.Vinculo.ModeloId,
                Nome = x.Chave.Nome,
                Marca = x.Chave.Marca,
            }).ToList();

            var linhas = new List<InventarioItemData>();
            if (InventarioOrdem.PorCor(grupo))
            {
                var cores = ligados
                    .SelectMany(x => x.Vinculo.Cores ?? [])
                    .Select(c => c.Cor?.Trim())
                    .Where(c => !string.IsNullOrWhiteSpace(c))
                    .Distinct(StringComparer.OrdinalIgnoreCase)
                    .OrderBy(c => c)
                    .ToList();
                if (cores.Count == 0)
                    linhas.Add(NovoItem(peca, null, modelosItem));
                else
                    linhas.AddRange(cores.Select(cor => NovoItem(peca, cor, modelosItem)));
            }
            else
            {
                linhas.Add(NovoItem(peca, null, modelosItem));
            }

            var chave = ChaveEtapa(primeiro.Marca, primeiro.Linha, grupo);
            if (!grupos.TryGetValue(chave, out var etapa))
            {
                etapa = new InventarioEtapaData
                {
                    InventarioId = inventarioId,
                    Marca = primeiro.Marca,
                    Linha = primeiro.Linha,
                    Grupo = grupo,
                    MarcaOrdem = primeiro.MarcaOrdem,
                    LinhaOrdem = primeiro.LinhaOrdem,
                    Titulo = InventarioOrdem.Titulo(grupo, primeiro.Marca, primeiro.Linha),
                };
                grupos[chave] = etapa;
            }
            etapa.Itens.AddRange(linhas);
        }

        var lista = grupos.Values.ToList();
        lista.Sort(CompararEtapa);
        for (var i = 0; i < lista.Count; i++)
        {
            var etapa = lista[i];
            etapa.Ordem = i;
            etapa.Itens.Sort(CompararItem);
            for (var j = 0; j < etapa.Itens.Count; j++)
                etapa.Itens[j].Ordem = j;
        }
        return lista;
    }

    private static InventarioItemData NovoItem(
        PecaEstoque peca, string? cor, List<InventarioModeloItem> modelos) =>
        new()
        {
            PecaId = peca.Id!,
            PecaNome = peca.Nome,
            Categoria = peca.Categoria,
            Cor = cor,
            Modelos = modelos.Select(m => new InventarioModeloItem
            {
                ModeloId = m.ModeloId,
                Nome = m.Nome,
                Marca = m.Marca,
            }).ToList(),
        };

    private static int CompararEtapa(InventarioEtapaData a, InventarioEtapaData b)
    {
        var c = a.MarcaOrdem.CompareTo(b.MarcaOrdem);
        if (c != 0) return c;
        c = string.Compare(a.Marca, b.Marca, StringComparison.OrdinalIgnoreCase);
        if (c != 0) return c;
        c = InventarioOrdem.GrupoOrdem(a.Grupo).CompareTo(InventarioOrdem.GrupoOrdem(b.Grupo));
        if (c != 0) return c;
        c = a.LinhaOrdem.CompareTo(b.LinhaOrdem);
        if (c != 0) return c;
        return string.Compare(a.Linha, b.Linha, StringComparison.OrdinalIgnoreCase);
    }

    private static int CompararItem(InventarioItemData a, InventarioItemData b)
    {
        var pa = a.Modelos.Select(m => InventarioOrdem.Classificar(m.Marca, m.Nome)).OrderBy(x => x, Comparer<InventarioOrdem.ChaveModelo>.Create(InventarioOrdem.Comparar)).FirstOrDefault();
        var pb = b.Modelos.Select(m => InventarioOrdem.Classificar(m.Marca, m.Nome)).OrderBy(x => x, Comparer<InventarioOrdem.ChaveModelo>.Create(InventarioOrdem.Comparar)).FirstOrDefault();
        if (pa is not null && pb is not null)
        {
            var c = InventarioOrdem.Comparar(pa, pb);
            if (c != 0) return c;
        }
        var va = InventarioOrdem.VarianteTela(a.Categoria);
        var vb = InventarioOrdem.VarianteTela(b.Categoria);
        if (va != vb) return va.CompareTo(vb);
        var cor = string.Compare(a.Cor, b.Cor, StringComparison.OrdinalIgnoreCase);
        if (cor != 0) return cor;
        return string.Compare(a.PecaNome, b.PecaNome, StringComparison.OrdinalIgnoreCase);
    }

    private static bool TemPendenteComEstoque(InventarioEtapaData etapa, SaldoCache saldo) =>
        etapa.Itens.Any(i => i.Modelos.Count > 0 && Pendente(i, etapa.Rodada) && saldo.Quantidade(i) > 0);

    private static bool LotePendente(InventarioEtapaData etapa, InventarioItemData item, SaldoCache saldo) =>
        item.Modelos.Count > 0
        && Pendente(item, etapa.Rodada)
        && saldo.TemLote(item);

    private static bool TemPendencia(InventarioEtapaData etapa, SaldoCache saldo) =>
        TemPendenteComEstoque(etapa, saldo) || etapa.Itens.Any(i => LotePendente(etapa, i, saldo));

    private static void FecharSeCompleta(InventarioEtapaData etapa, SaldoCache saldo)
    {
        if (etapa.Status == "fechada" || TemPendencia(etapa, saldo)) return;
        etapa.Status = "fechada";
        etapa.FechadaEm = HorarioBrasil.Agora;
    }

    private static InventarioItemData? PrimeiroComEstoque(InventarioEtapaData etapa, SaldoCache saldo) =>
        etapa.Itens
            .Where(i => i.Modelos.Count > 0 && Pendente(i, etapa.Rodada) && saldo.Quantidade(i) > 0)
            .OrderBy(i => i.Ordem)
            .FirstOrDefault();

    private static bool Pendente(InventarioItemData item, int rodada) =>
        item.Contagens.All(c => c.Rodada != rodada);

    private static InventarioEtapaData? Sugerir(List<InventarioEtapaData> etapas, string usuarioId, SaldoCache saldo)
    {
        var livres = etapas.Where(e => e.Status == "pendente" && TemPendencia(e, saldo)).OrderBy(e => e.Ordem).ToList();
        if (livres.Count == 0) return null;
        var ultima = etapas
            .Where(e => e.ResponsavelId == usuarioId && e.Status == "fechada")
            .OrderByDescending(e => e.FechadaEm)
            .FirstOrDefault();
        if (ultima is null) return livres[0];
        return livres.FirstOrDefault(e => e.Marca == ultima.Marca && e.Grupo == ultima.Grupo && e.Ordem > ultima.Ordem)
            ?? livres.FirstOrDefault(e => e.Marca == ultima.Marca && e.Ordem > ultima.Ordem)
            ?? livres.FirstOrDefault(e => e.Ordem > ultima.Ordem)
            ?? livres[0];
    }

    private async Task<InventarioContagemView> MapContagemAsync(InventarioEtapaData etapa, SaldoCache saldo)
    {
        var view = MapContagemView(etapa, saldo);
        view.Grade = etapa.Grupo == "baterias"
            ? await MontarGradeBateriaAsync(etapa, saldo)
            : await MontarGradePecasAsync(etapa, saldo);
        var abertos = view.Grade.Count(g => !string.IsNullOrEmpty(g.ItemId) && !g.Feito);
        if (abertos > 0)
        {
            view.Fase = "contando";
            view.Faltam = abertos;
        }
        return view;
    }

    private async Task<List<InventarioGradeTipo>> MontarGradeBateriaAsync(InventarioEtapaData etapa, SaldoCache saldo)
    {
        var visiveis = etapa.Itens.Where(i => i.Modelos.Count > 0).OrderBy(i => i.Ordem).ToList();
        var grupos = visiveis
            .GroupBy(i => ModelosDaLinha(i, etapa))
            .Select(g => (Rotulo: g.Key, Itens: g.ToList(), Chave: ChaveDoGrupo(g.First(), etapa)))
            .OrderBy(g => g.Chave, Comparer<InventarioOrdem.ChaveModelo>.Create(InventarioOrdem.Comparar))
            .ToList();
        if (grupos.Count == 0)
        {
            var aparelho = etapa.Linha == InventarioOrdem.LinhaGeral ? etapa.Marca : etapa.Linha;
            grupos.Add((aparelho, [], new InventarioOrdem.ChaveModelo(0, etapa.Marca, 0, etapa.Linha, 0, 0, aparelho)));
        }

        var grade = new List<InventarioGradeTipo>();
        foreach (var grupo in grupos)
        {
            foreach (var tipo in new[] { "normal", "original", "calibrada" })
            {
                var itens = grupo.Itens.Where(i => TipoBateria(i.PecaNome) == tipo).ToList();
                if (itens.Count == 0)
                {
                    grade.Add(new InventarioGradeTipo
                    {
                        Tipo = tipo,
                        Modelo = grupo.Rotulo,
                        Rotulo = RotuloTipoBateria(tipo),
                    });
                    continue;
                }
                foreach (var item in itens)
                {
                    var lotes = await MontarLotesAsync(item);
                    if (saldo.Quantidade(item) <= 0 && lotes.Lotes.Count == 0) continue;
                    var ultima = UltimaRodada(item, etapa.Rodada);
                    var feito = ultima is not null;
                    grade.Add(new InventarioGradeTipo
                    {
                        Tipo = tipo,
                        Modelo = grupo.Rotulo,
                        Rotulo = string.IsNullOrWhiteSpace(item.PecaNome) ? RotuloTipoBateria(tipo) : item.PecaNome.Trim(),
                        Total = saldo.Quantidade(item),
                        ItemId = item.Id,
                        Feito = feito,
                        Encontrada = feito ? ultima!.QuantidadeEncontrada : null,
                        Diferenca = feito ? ultima!.Diferenca : null,
                        Lotes = lotes.Lotes,
                    });
                }
            }
        }
        return grade;
    }

    private async Task<List<InventarioGradeTipo>> MontarGradePecasAsync(InventarioEtapaData etapa, SaldoCache saldo)
    {
        var grade = new List<InventarioGradeTipo>();
        foreach (var item in etapa.Itens.Where(i => i.Modelos.Count > 0).OrderBy(i => i.Ordem))
        {
            var lotes = await MontarLotesAsync(item);
            if (saldo.Quantidade(item) <= 0 && lotes.Lotes.Count == 0) continue;
            var ultima = UltimaRodada(item, etapa.Rodada);
            var feito = ultima is not null;
            grade.Add(new InventarioGradeTipo
            {
                Modelo = ModelosDaLinha(item, etapa),
                Rotulo = NomePeca(item),
                Total = saldo.Quantidade(item),
                ItemId = item.Id,
                Feito = feito,
                Encontrada = feito ? ultima!.QuantidadeEncontrada : null,
                Diferenca = feito ? ultima!.Diferenca : null,
                Lotes = lotes.Lotes,
            });
        }
        return grade;
    }

    private static string ModelosDaLinha(InventarioItemData item, InventarioEtapaData etapa)
    {
        var nomes = item.Modelos
            .Select(m => InventarioOrdem.Classificar(m.Marca, m.Nome))
            .Where(c => string.Equals(c.Marca, etapa.Marca, StringComparison.OrdinalIgnoreCase)
                && string.Equals(c.Linha, etapa.Linha, StringComparison.OrdinalIgnoreCase))
            .OrderBy(c => c, Comparer<InventarioOrdem.ChaveModelo>.Create(InventarioOrdem.Comparar))
            .Select(c => c.Nome)
            .Where(n => !string.IsNullOrWhiteSpace(n))
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList();
        if (nomes.Count == 0)
        {
            nomes = item.Modelos
                .Select(m => m.Nome)
                .Where(n => !string.IsNullOrWhiteSpace(n))
                .Distinct(StringComparer.OrdinalIgnoreCase)
                .OrderBy(n => n)
                .ToList();
        }
        return string.Join(", ", nomes);
    }

    private static InventarioOrdem.ChaveModelo ChaveDoGrupo(InventarioItemData item, InventarioEtapaData etapa)
    {
        var chaves = item.Modelos
            .Select(m => InventarioOrdem.Classificar(m.Marca, m.Nome))
            .Where(c => string.Equals(c.Marca, etapa.Marca, StringComparison.OrdinalIgnoreCase)
                && string.Equals(c.Linha, etapa.Linha, StringComparison.OrdinalIgnoreCase))
            .OrderBy(c => c, Comparer<InventarioOrdem.ChaveModelo>.Create(InventarioOrdem.Comparar))
            .ToList();
        if (chaves.Count > 0) return chaves[0];
        var primeiro = item.Modelos.FirstOrDefault();
        return InventarioOrdem.Classificar(primeiro?.Marca ?? etapa.Marca, primeiro?.Nome ?? etapa.Linha);
    }

    private static string TipoBateria(string nome)
    {
        var n = nome.ToLowerInvariant();
        if (n.Contains("calibr")) return "calibrada";
        if (n.Contains("original")) return "original";
        return "normal";
    }

    private static string RotuloTipoBateria(string tipo) => tipo switch
    {
        "original" => "Originais",
        "calibrada" => "Calibradas",
        _ => "Baterias",
    };

    private InventarioContagemView MapContagemView(InventarioEtapaData etapa, SaldoCache saldo)
    {
        var visiveis = etapa.Itens.Where(i => i.Modelos.Count > 0).OrderBy(i => i.Ordem).ToList();
        var pendentes = visiveis.Where(i => Pendente(i, etapa.Rodada)).ToList();
        var comEstoque = pendentes.Where(i => saldo.Quantidade(i) > 0).ToList();
        var atual = comEstoque.FirstOrDefault();
        var editadas = visiveis
            .Select(i => (Item: i, Ultima: UltimaRodada(i, etapa.Rodada)))
            .Where(x => x.Ultima is { Origem: "edicao" })
            .Select(x => MapLinha(x.Item, saldo, x.Ultima))
            .ToList();
        var zerados = pendentes.Where(i => saldo.Quantidade(i) == 0).Select(i => MapLinha(i, saldo, null)).ToList();
        return new InventarioContagemView
        {
            EtapaId = etapa.Id!,
            Titulo = etapa.Titulo,
            Telas = etapa.Grupo == "telas",
            Baterias = etapa.Grupo == "baterias",
            Contando = ContadoresDe(etapa).Select(p => p.Nome).Where(n => !string.IsNullOrWhiteSpace(n)).ToList(),
            Fase = atual is null ? "zerados" : "contando",
            Faltam = comEstoque.Count,
            Atual = atual is null ? null : MapLinha(atual, saldo, null),
            Fila = visiveis
                .Where(i => saldo.Quantidade(i) > 0 || !Pendente(i, etapa.Rodada))
                .Select(i => new InventarioFilaItem
                {
                    Id = i.Id,
                    Nome = NomePeca(i),
                    Modelos = JuntarModelos(i),
                    Feito = !Pendente(i, etapa.Rodada),
                }).ToList(),
            Zerados = zerados,
            Editadas = editadas,
            TotalZerados = zerados.Count,
        };
    }

    private static InventarioLinhaContagem MapLinha(InventarioItemData item, SaldoCache saldo, InventarioContagem? ultima) =>
        new()
        {
            Id = item.Id,
            Nome = NomePeca(item),
            Modelos = JuntarModelos(item),
            Sistema = saldo.Quantidade(item),
            Encontrada = ultima?.QuantidadeEncontrada,
            Categoria = item.Categoria,
            TipoTela = InventarioOrdem.TipoTelaFiltro(item.Categoria),
            Cor = item.Cor,
        };

    private async Task<List<InventarioMudanca>> MudancasAsync(List<InventarioEtapaData> etapas)
    {
        var linhas = new List<(InventarioEtapaData Etapa, InventarioItemData Item, InventarioContagem Ultima)>();
        foreach (var etapa in etapas)
        foreach (var item in etapa.Itens)
        {
            var ultima = item.Contagens.OrderBy(c => c.Em).LastOrDefault();
            if (ultima is null || ultima.Diferenca == 0) continue;
            linhas.Add((etapa, item, ultima));
        }
        if (linhas.Count == 0) return [];

        var ids = linhas.Select(x => x.Item.PecaId).Distinct().ToList();
        var desde = linhas.Min(x => x.Ultima.Em);
        var filtro = Builders<MovimentacaoEstoque>.Filter.In(x => x.PecaId, ids)
            & Builders<MovimentacaoEstoque>.Filter.Gt(x => x.Data, desde);
        var movimentos = await _movimentos.Find(filtro).ToListAsync();
        var lotes = await _lotes.Find(Builders<LoteEstoque>.Filter.In(x => x.PecaId, ids)).ToListAsync();
        return linhas.Select(x => new InventarioMudanca
        {
            PecaNome = NomePeca(x.Item),
            Cor = x.Item.Cor,
            Modelos = JuntarModelos(x.Item),
            Marca = x.Etapa.Marca,
            Tipo = InventarioOrdem.RotuloGrupo(x.Etapa.Grupo),
            Lote = TextoLotes(x.Item, x.Ultima, movimentos, lotes),
            Sistema = x.Ultima.QuantidadeSistema,
            Contado = x.Ultima.QuantidadeEncontrada,
            Diferenca = x.Ultima.Diferenca,
            Quem = x.Ultima.UsuarioNome,
            Ajustado = x.Ultima.Ajustado,
            MovimentoDepois = movimentos.Any(m =>
                m.PecaId == x.Item.PecaId
                && m.Data > x.Ultima.Em
                && !(m.Observacao ?? "").StartsWith(PrefixoAjuste, StringComparison.OrdinalIgnoreCase)),
        }).ToList();
    }

    private static string TextoLotes(
        InventarioItemData item,
        InventarioContagem contagem,
        List<MovimentacaoEstoque> movimentos,
        List<LoteEstoque> lotes)
    {
        var ajustados = movimentos
            .Where(m => m.PecaId == item.PecaId
                && m.Data >= contagem.Em
                && (m.Observacao ?? "").StartsWith(PrefixoAjuste, StringComparison.OrdinalIgnoreCase))
            .Select(m => (Numero: m.NumeroPedido, Marca: m.MarcaPeca))
            .ToList();
        if (ajustados.Count == 0)
        {
            ajustados = lotes
                .Where(l => l.PecaId == item.PecaId
                    && (string.IsNullOrWhiteSpace(item.Cor)
                        || string.Equals(l.Cor?.Trim(), item.Cor.Trim(), StringComparison.OrdinalIgnoreCase)))
                .Select(l => (Numero: l.NumeroPedido, Marca: l.MarcaPeca))
                .ToList();
        }
        return string.Join(" · ", ajustados
            .Select(l =>
            {
                var numero = (l.Numero ?? "").Trim();
                var marca = (l.Marca ?? "").Trim();
                if (numero.Length == 0) return marca;
                if (marca.Length == 0) return numero;
                return $"{numero} · {marca}";
            })
            .Where(texto => texto.Length > 0)
            .Distinct(StringComparer.OrdinalIgnoreCase));
    }

    private List<InventarioMapaMarca> MapMapa(List<InventarioEtapaData> etapas)
    {
        return etapas
            .GroupBy(e => e.Marca)
            .OrderBy(g => g.Min(e => e.Ordem))
            .Select(g => new InventarioMapaMarca
            {
                Marca = g.Key,
                Tipos = g.GroupBy(e => e.Grupo)
                    .OrderBy(t => t.Min(e => e.Ordem))
                    .Select(t => new InventarioMapaTipo
                    {
                        Tipo = InventarioOrdem.RotuloGrupo(t.Key),
                        Etapas = t.OrderBy(e => e.Ordem).Select(e =>
                        {
                            var diffs = e.Itens.Count(i =>
                            {
                                var u = i.Contagens.OrderBy(c => c.Em).LastOrDefault();
                                return u is not null && u.Diferenca != 0;
                            });
                            return new InventarioMapaEtapa
                            {
                                Id = e.Id!,
                                Titulo = e.Titulo,
                                Status = e.Status,
                                ResponsavelNome = NomesContando(e),
                                Desde = Texto(e.IniciadaEm),
                                FechadaEm = Texto(e.FechadaEm),
                                Diferencas = diffs,
                            };
                        }).ToList(),
                    }).ToList(),
            }).ToList();
    }

    private async Task<SaldoCache> SaldosAsync()
    {
        var pecas = await _pecas.Find(FilterDefinition<PecaEstoque>.Empty).ToListAsync();
        var lotes = await _lotes.Find(FilterDefinition<LoteEstoque>.Empty).ToListAsync();
        return new SaldoCache(pecas, lotes);
    }

    private async Task<List<InventarioPessoa>> PessoasAsync()
    {
        var lista = await _usuarios.ListarAsync();
        return lista.Where(u => u.Ativo && !string.IsNullOrWhiteSpace(u.Id))
            .OrderBy(u => u.Nome)
            .Select(u => new InventarioPessoa { Id = u.Id!, Nome = string.IsNullOrWhiteSpace(u.Nome) ? u.Usuario : u.Nome })
            .ToList();
    }

    private async Task<List<InventarioModeloFora>> ForaAsync() =>
        await _fora.Find(FilterDefinition<InventarioModeloFora>.Empty).SortBy(x => x.Marca).ThenBy(x => x.Nome).ToListAsync();

    private async Task<List<InventarioEtapaData>> ListarEtapasAsync(string inventarioId) =>
        await _etapas.Find(x => x.InventarioId == inventarioId).SortBy(x => x.Ordem).ToListAsync();

    private async Task<InventarioData> ObterAsync(string id) =>
        await _inventarios.Find(x => x.Id == id).FirstOrDefaultAsync()
        ?? throw new ArgumentException("Inventário não encontrado.");

    private async Task<InventarioData> ObterAbertoAsync(string id)
    {
        var inv = await ObterAsync(id);
        if (inv.Status != "aberto") throw new ArgumentException("Esse inventário já foi finalizado.");
        return inv;
    }

    private async Task<InventarioEtapaData> ObterEtapaAsync(string inventarioId, string etapaId) =>
        await _etapas.Find(x => x.Id == etapaId && x.InventarioId == inventarioId).FirstOrDefaultAsync()
        ?? throw new ArgumentException("Etapa não encontrada.");

    private static InventarioContagem? UltimaRodada(InventarioItemData item, int rodada) =>
        item.Contagens.Where(c => c.Rodada == rodada).OrderBy(c => c.Em).LastOrDefault();

    private static string ChaveItem(string pecaId, string? cor) =>
        $"{pecaId}|{InventarioOrdem.Normalizar(cor)}";

    private static string ChaveEtapa(string marca, string linha, string grupo) =>
        $"{marca}|{linha}|{grupo}";

    private static string NomePeca(InventarioItemData item) =>
        string.IsNullOrWhiteSpace(item.Cor) ? item.PecaNome : $"{item.PecaNome} · {item.Cor}";

    private static string JuntarModelos(InventarioItemData item) =>
        string.Join(" · ", item.Modelos.Select(m => m.Nome).Where(n => !string.IsNullOrWhiteSpace(n)).Distinct());

    private static string? Texto(DateTime? data) =>
        data.HasValue ? data.Value.ToString("dd/MM/yyyy HH:mm") : null;

    private static InventarioResumo Resumo(InventarioData inv) => new()
    {
        Id = inv.Id!,
        Nome = inv.Nome,
        Status = inv.Status,
        AbertoEm = Texto(inv.AbertoEm),
        FinalizadoEm = Texto(inv.FinalizadoEm),
        FinalizadoPor = inv.FinalizadoPorNome,
    };

    private static InventarioAberto MapAberto(InventarioData inv) => new()
    {
        Id = inv.Id!,
        Nome = inv.Nome,
        Status = inv.Status,
        AbertoEm = Texto(inv.AbertoEm) ?? "",
        FinalizadoEm = Texto(inv.FinalizadoEm),
        FinalizadoPor = inv.FinalizadoPorNome,
        Participantes = inv.Participantes,
    };

    private static InventarioEtapaCard MapConcluida(InventarioEtapaData etapa) => new()
    {
        Id = etapa.Id!,
        Titulo = etapa.Titulo,
        Marca = etapa.Marca,
        Grupo = InventarioOrdem.RotuloGrupo(etapa.Grupo),
        Contando = ContadoresDe(etapa).Select(p => p.Nome).Where(n => !string.IsNullOrWhiteSpace(n)).ToList(),
        FechadaEm = Texto(etapa.FechadaEm),
    };

    private static InventarioEtapaCard MapCard(InventarioEtapaData etapa, SaldoCache saldo)
    {
        var lotes = new List<InventarioLoteEscolha>();
        foreach (var item in etapa.Itens.Where(i => i.Modelos.Count > 0).OrderBy(i => i.Ordem))
        {
            item.LotesOk ??= [];
            foreach (var lote in LotesVisiveis(saldo.Lotes(item)))
            {
                var ok = item.LotesOk.FirstOrDefault(o => o.LoteId == lote.Id && o.Quantidade == lote.QuantidadeRestante);
                lotes.Add(new InventarioLoteEscolha
                {
                    Peca = NomePeca(item),
                    ItemId = item.Id,
                    Pedido = lote.NumeroPedido?.Trim() ?? "",
                    Entrada = lote.DataEntrada.ToString("dd/MM/yyyy"),
                    Restante = lote.QuantidadeRestante,
                    ValidadoPor = string.IsNullOrWhiteSpace(ok?.UsuarioNome) ? null : ok!.UsuarioNome,
                });
            }
        }
        return new InventarioEtapaCard
        {
            Id = etapa.Id!,
            Titulo = etapa.Titulo,
            Marca = etapa.Marca,
            Grupo = InventarioOrdem.RotuloGrupo(etapa.Grupo),
            EmAndamento = etapa.Status == "em_andamento",
            Contando = ContadoresDe(etapa).Select(p => p.Nome).Where(n => !string.IsNullOrWhiteSpace(n)).ToList(),
            Lotes = lotes,
        };
    }

    private const int LimiteContadores = 3;

    private static List<InventarioPessoa> ContadoresDe(InventarioEtapaData etapa)
    {
        etapa.Contadores ??= [];
        if (etapa.Contadores.Count > 0) return etapa.Contadores;
        if (string.IsNullOrWhiteSpace(etapa.ResponsavelId)) return [];
        return [new InventarioPessoa { Id = etapa.ResponsavelId, Nome = etapa.ResponsavelNome ?? "" }];
    }

    private static bool EstaContando(InventarioEtapaData etapa, string usuarioId) =>
        ContadoresDe(etapa).Any(p => string.Equals(p.Id, usuarioId, StringComparison.OrdinalIgnoreCase));

    private static int PessoasContando(IEnumerable<InventarioEtapaData> etapas) =>
        etapas.Where(e => e.Status == "em_andamento")
            .SelectMany(ContadoresDe)
            .Select(p => p.Id)
            .Where(id => !string.IsNullOrWhiteSpace(id))
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .Count();

    private static string? NomesContando(InventarioEtapaData etapa)
    {
        var nomes = ContadoresDe(etapa).Select(p => p.Nome).Where(n => !string.IsNullOrWhiteSpace(n)).ToList();
        if (nomes.Count > 0) return string.Join(", ", nomes);
        return etapa.ResponsavelNome;
    }

    private async Task<InventarioEtapaData?> EtapaEmAndamentoDoUsuarioAsync(string inventarioId, string usuarioId)
    {
        var etapas = await ListarEtapasAsync(inventarioId);
        return etapas.FirstOrDefault(e => e.Status == "em_andamento" && EstaContando(e, usuarioId));
    }

    private static List<LoteEstoque> LotesVisiveis(IEnumerable<LoteEstoque> origem)
    {
        var ordenados = origem
            .OrderByDescending(l => l.DataEntrada)
            .ThenByDescending(l => l.CriadoEm)
            .ToList();
        return ordenados.Where(l => l.QuantidadeRestante > 0)
            .Concat(ordenados.Where(l => l.QuantidadeRestante <= 0).Take(5))
            .ToList();
    }

    private static InventarioContagemResumo MapContagem(InventarioContagem c) => new()
    {
        Quem = c.UsuarioNome,
        Quando = Texto(c.Em) ?? "",
        Sistema = c.QuantidadeSistema,
        Encontrada = c.QuantidadeEncontrada,
        Diferenca = c.Diferenca,
        Ajustado = c.Ajustado,
        Origem = c.Origem,
    };

    private sealed class SaldoCache
    {
        private readonly Dictionary<string, PecaEstoque> _pecas;
        private readonly ILookup<string, LoteEstoque> _lotes;

        public SaldoCache(List<PecaEstoque> pecas, List<LoteEstoque> lotes)
        {
            _pecas = pecas.Where(p => !string.IsNullOrWhiteSpace(p.Id)).ToDictionary(p => p.Id!);
            _lotes = lotes.ToLookup(l => l.PecaId);
        }

        public bool TemLote(InventarioItemData item) => Lotes(item).Count > 0;

        public List<LoteEstoque> Lotes(InventarioItemData item)
        {
            IEnumerable<LoteEstoque> lista = _lotes[item.PecaId];
            if (!string.IsNullOrWhiteSpace(item.Cor))
            {
                lista = lista.Where(l =>
                    string.Equals(l.Cor?.Trim(), item.Cor.Trim(), StringComparison.OrdinalIgnoreCase));
            }
            return lista.ToList();
        }

        public int Quantidade(InventarioItemData item)
        {
            if (!_pecas.TryGetValue(item.PecaId, out var peca)) return 0;
            if (string.IsNullOrWhiteSpace(item.Cor)) return peca.QuantidadeEstoque;
            var daCor = _lotes[item.PecaId]
                .Where(l => string.Equals(l.Cor?.Trim(), item.Cor.Trim(), StringComparison.OrdinalIgnoreCase))
                .ToList();
            if (daCor.Count > 0) return daCor.Sum(l => Math.Max(0, l.QuantidadeRestante));
            var cadastro = (peca.ModelosCompativeis ?? [])
                .SelectMany(m => m.Cores ?? [])
                .Where(c => string.Equals(c.Cor?.Trim(), item.Cor.Trim(), StringComparison.OrdinalIgnoreCase))
                .Select(c => c.Quantidade)
                .ToList();
            return cadastro.Count == 0 ? 0 : cadastro.Max();
        }
    }
}

public class InventarioPainel
{
    public bool Admin { get; set; }
    public bool Participante { get; set; }
    public List<InventarioPessoa> Pessoas { get; set; } = [];
    public InventarioAberto? Aberto { get; set; }
    public List<InventarioResumo> Finalizados { get; set; } = [];
    public string? Mensagem { get; set; }
    public int ContandoAgora { get; set; }
    public int LimiteContando { get; set; } = 3;
    public InventarioEtapaCard? Sugestao { get; set; }
    public List<InventarioEtapaCard> Livres { get; set; } = [];
    public List<InventarioEtapaCard> Concluidas { get; set; } = [];
    public InventarioContagemView? Contagem { get; set; }
    public InventarioProgresso? Progresso { get; set; }
    public List<InventarioMapaMarca> Mapa { get; set; } = [];
    public List<InventarioMudanca> Mudancas { get; set; } = [];
    public List<InventarioModeloFora> Fora { get; set; } = [];
}

public class InventarioAberto
{
    public string Id { get; set; } = "";
    public string Nome { get; set; } = "";
    public string Status { get; set; } = "";
    public string AbertoEm { get; set; } = "";
    public string? FinalizadoEm { get; set; }
    public string? FinalizadoPor { get; set; }
    public List<InventarioPessoa> Participantes { get; set; } = [];
}

public class InventarioResumo
{
    public string Id { get; set; } = "";
    public string Nome { get; set; } = "";
    public string Status { get; set; } = "";
    public string? AbertoEm { get; set; }
    public string? FinalizadoEm { get; set; }
    public string? FinalizadoPor { get; set; }
}

public class InventarioEtapaCard
{
    public string Id { get; set; } = "";
    public string Titulo { get; set; } = "";
    public string Marca { get; set; } = "";
    public string Grupo { get; set; } = "";
    public bool EmAndamento { get; set; }
    public List<string> Contando { get; set; } = [];
    public List<InventarioLoteEscolha> Lotes { get; set; } = [];
    public string? FechadaEm { get; set; }
}

public class InventarioLoteEscolha
{
    public string Peca { get; set; } = "";
    public string ItemId { get; set; } = "";
    public string Pedido { get; set; } = "";
    public string Entrada { get; set; } = "";
    public int Restante { get; set; }
    public string? ValidadoPor { get; set; }
}

public class InventarioProgresso
{
    public int Fechadas { get; set; }
    public int Total { get; set; }
    public int Faltam { get; set; }
    public bool PodeFinalizar { get; set; }
    public string? Motivo { get; set; }
}

public class InventarioContagemView
{
    public string EtapaId { get; set; } = "";
    public string Titulo { get; set; } = "";
    public bool Telas { get; set; }
    public bool Baterias { get; set; }
    public List<string> Contando { get; set; } = [];
    public List<InventarioGradeTipo> Grade { get; set; } = [];
    public string Fase { get; set; } = "contando";
    public int Faltam { get; set; }
    public InventarioLinhaContagem? Atual { get; set; }
    public List<InventarioFilaItem> Fila { get; set; } = [];
    public List<InventarioLinhaContagem> Zerados { get; set; } = [];
    public List<InventarioLinhaContagem> Editadas { get; set; } = [];
    public int TotalZerados { get; set; }
}

public class InventarioLinhaContagem
{
    public string Id { get; set; } = "";
    public string Nome { get; set; } = "";
    public string Modelos { get; set; } = "";
    public int Sistema { get; set; }
    public int? Encontrada { get; set; }
    public string? Categoria { get; set; }
    public string TipoTela { get; set; } = "";
    public string? Cor { get; set; }
}

public class InventarioFilaItem
{
    public string Id { get; set; } = "";
    public string Nome { get; set; } = "";
    public string Modelos { get; set; } = "";
    public bool Feito { get; set; }
}

public class InventarioMapaMarca
{
    public string Marca { get; set; } = "";
    public List<InventarioMapaTipo> Tipos { get; set; } = [];
}

public class InventarioMapaTipo
{
    public string Tipo { get; set; } = "";
    public List<InventarioMapaEtapa> Etapas { get; set; } = [];
}

public class InventarioMapaEtapa
{
    public string Id { get; set; } = "";
    public string Titulo { get; set; } = "";
    public string Status { get; set; } = "";
    public string? ResponsavelNome { get; set; }
    public string? Desde { get; set; }
    public string? FechadaEm { get; set; }
    public int Diferencas { get; set; }
}

public class InventarioMudanca
{
    public string PecaNome { get; set; } = "";
    public string? Cor { get; set; }
    public string Modelos { get; set; } = "";
    public string Marca { get; set; } = "";
    public string Tipo { get; set; } = "";
    public string Lote { get; set; } = "";
    public int Sistema { get; set; }
    public int Contado { get; set; }
    public int Diferenca { get; set; }
    public string Quem { get; set; } = "";
    public bool Ajustado { get; set; }
    public bool MovimentoDepois { get; set; }
}

public class InventarioModeloOpcao
{
    public string ModeloId { get; set; } = "";
    public string Nome { get; set; } = "";
    public string Marca { get; set; } = "";
}

public class InventarioGradeTipo
{
    public string Tipo { get; set; } = "";
    public string Modelo { get; set; } = "";
    public string Rotulo { get; set; } = "";
    public int Total { get; set; }
    public string ItemId { get; set; } = "";
    public bool Feito { get; set; }
    public int? Encontrada { get; set; }
    public int? Diferenca { get; set; }
    public List<InventarioLoteLinha> Lotes { get; set; } = [];
}

public class InventarioLotesResposta
{
    public int Saldo { get; set; }
    public List<InventarioLoteLinha> Lotes { get; set; } = [];
}

public class InventarioLoteLinha
{
    public string Id { get; set; } = "";
    public string Pedido { get; set; } = "";
    public string Fornecedor { get; set; } = "";
    public string Marca { get; set; } = "";
    public string Modelo { get; set; } = "";
    public string? Cor { get; set; }
    public int GarantiaMeses { get; set; }
    public string GarantiaAte { get; set; } = "";
    public string Entrada { get; set; } = "";
    public int Restante { get; set; }
    public int Inicial { get; set; }
    public decimal Custo { get; set; }
    public bool Fechado { get; set; }
    public bool Validado { get; set; }
    public string ValidadoPor { get; set; } = "";
}

public class InventarioOsOpcao
{
    public string Id { get; set; } = "";
    public string Numero { get; set; } = "";
    public string Modelo { get; set; } = "";
    public string Cliente { get; set; } = "";
    public string Situacao { get; set; } = "";
    public string Imei { get; set; } = "";
    public string Tecnico { get; set; } = "";
    public string Entrada { get; set; } = "";
    public int PecasUsadas { get; set; }
    public string Pecas { get; set; } = "";
}

public class InventarioContarResposta
{
    public bool PrecisaDecisao { get; set; }
    public int Sistema { get; set; }
    public int Encontrada { get; set; }
    public InventarioPainel? Painel { get; set; }
}

public class InventarioEtapaDetalhe
{
    public string Id { get; set; } = "";
    public string Titulo { get; set; } = "";
    public string Status { get; set; } = "";
    public List<InventarioItemDetalhe> Itens { get; set; } = [];
}

public class InventarioItemDetalhe
{
    public string PecaNome { get; set; } = "";
    public string? Cor { get; set; }
    public string Modelos { get; set; } = "";
    public int SistemaAtual { get; set; }
    public InventarioContagemResumo? Ultima { get; set; }
    public List<InventarioContagemResumo> Historico { get; set; } = [];
}

public class InventarioContagemResumo
{
    public string Quem { get; set; } = "";
    public string Quando { get; set; } = "";
    public int Sistema { get; set; }
    public int Encontrada { get; set; }
    public int Diferenca { get; set; }
    public bool Ajustado { get; set; }
    public string Origem { get; set; } = "";
}
