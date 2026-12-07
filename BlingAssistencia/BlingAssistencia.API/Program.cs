using System.Reflection;
using System.Security.Claims;
using System.Text;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Authorization;
using Microsoft.IdentityModel.Tokens;
using MundoSmart.BlingAssistencia.API.Infrastructure;
using MundoSmart.BlingAssistencia.API.Models.Mongo;
using MundoSmart.BlingAssistencia.API.Repositories;
using MundoSmart.BlingAssistencia.API.Services;
using MundoSmart.BlingAssistencia.API.Settings;

var builder = WebApplication.CreateBuilder(args);
builder.WebHost.ConfigureKestrel(options =>
{
    options.Limits.MaxRequestBodySize = 130L * 1024 * 1024;
});

builder.Services.AddControllers();
builder.Services.AddOpenApi();

builder.Services.Configure<BlingSettings>(builder.Configuration.GetSection("Bling"));
builder.Services.Configure<AuthSettings>(builder.Configuration.GetSection(AuthSettings.SectionName));
var authSettings = builder.Configuration.GetSection(AuthSettings.SectionName).Get<AuthSettings>() ?? new AuthSettings();

// OAuth Bling só para consulta de produtos/capinhas.
// Clientes, OS e orçamentos permanecem 100% no Mongo (LocalBypass) — sem sync com Bling.
builder.Services.AddHttpClient("BlingAuth");
builder.Services.AddSingleton<IBlingAuthService, BlingAuthService>();

// Domínio local — nunca chama API Bling de contatos/OS/orçamentos
builder.Services.AddScoped<IClienteConsultaService, ClienteConsultaService>();
builder.Services.AddScoped<IBlingClienteService, BlingClienteServiceLocalBypass>();
builder.Services.AddScoped<IBlingOrdemServicoService, BlingOrdemServicoServiceLocalBypass>();
builder.Services.AddScoped<IBlingOrcamentoService, BlingOrcamentoServiceLocalBypass>();

// MongoDB
builder.Services.Configure<MongoSettings>(builder.Configuration.GetSection("MongoDB"));
builder.Services.Configure<EstoqueSettings>(builder.Configuration.GetSection("Estoque"));
builder.Services.Configure<AssistenciaSettings>(builder.Configuration.GetSection("Assistencia"));
builder.Services.Configure<IntakeSettings>(builder.Configuration.GetSection(IntakeSettings.SectionName));
builder.Services.AddSingleton<MongoDbService>();
builder.Services.AddSingleton<IDevSequenceRepository, DevSequenceRepository>();
builder.Services.AddSingleton<IOsLocalRepository, OsLocalRepository>();
builder.Services.AddSingleton<IClienteLocalRepository, ClienteLocalRepository>();
builder.Services.AddSingleton<IOrcamentoLocalRepository, OrcamentoLocalRepository>();
builder.Services.AddSingleton<IAparelhoRepository, AparelhoRepository>();
builder.Services.AddSingleton<IPecaEstoqueRepository, PecaEstoqueRepository>();
builder.Services.AddSingleton<ICategoriaPecaRepository, CategoriaPecaRepository>();
builder.Services.AddSingleton<IDocumentoModeloRepository, DocumentoModeloRepository>();
    builder.Services.AddSingleton<IPaymobiVendaRepository, PaymobiVendaRepository>();
builder.Services.AddSingleton<IPaymobiConfigRepository, PaymobiConfigRepository>();
builder.Services.AddSingleton<IPaymobiSyncService, PaymobiSyncService>();
builder.Services.AddSingleton<IPaymobiCobrancaGestaoService, PaymobiCobrancaGestaoService>();
builder.Services.AddHttpClient("PaymobiFin", client =>
{
    client.BaseAddress = new Uri("https://api-v2.paymobi.com.br/");
    client.Timeout = TimeSpan.FromMinutes(10);
    client.DefaultRequestHeaders.Accept.ParseAdd("application/json");
});
builder.Services.AddSingleton<IAssistenciaConfigRepository, AssistenciaConfigRepository>();
builder.Services.AddSingleton<IPrecificacaoRepository, PrecificacaoRepository>();
builder.Services.AddHttpClient("BancoCentral", client =>
{
    client.BaseAddress = new Uri("https://olinda.bcb.gov.br/");
    client.Timeout = TimeSpan.FromSeconds(20);
    client.DefaultRequestHeaders.UserAgent.ParseAdd("MundoSmart/1.0");
});
builder.Services.AddSingleton<ICotacaoDolarService, CotacaoDolarService>();
builder.Services.AddHostedService<CotacaoDolarHostedService>();
builder.Services.AddSingleton<IAssistenciaConfigService, AssistenciaConfigService>();
builder.Services.AddSingleton<IBlingConfigRepository, BlingConfigRepository>();
builder.Services.AddSingleton<IBlingEffectiveSettings, BlingEffectiveSettings>();
builder.Services.AddSingleton<ITecnicoRepository, TecnicoRepository>();
builder.Services.AddSingleton<ITarefaRepository, TarefaRepository>();
builder.Services.AddSingleton<IQuadroColunaRepository, QuadroColunaRepository>();
builder.Services.AddSingleton<IOsQuadroRepository, OsQuadroRepository>();
builder.Services.AddSingleton<IUsuarioRepository, UsuarioRepository>();
builder.Services.AddSingleton<IPontoRepository, PontoRepository>();
builder.Services.AddSingleton<IPontoService, PontoService>();
builder.Services.AddSingleton<IRefreshTokenRepository, RefreshTokenRepository>();
builder.Services.AddSingleton<IQrSessaoHandoffRepository, QrSessaoHandoffRepository>();
builder.Services.AddSingleton<IAppAuthService, AppAuthService>();
builder.Services.AddSingleton<IEstoqueLoteService, EstoqueLoteService>();
builder.Services.AddSingleton<IInventarioService, InventarioService>();
builder.Services.AddSingleton<IEstoqueNivelService, EstoqueNivelService>();
builder.Services.AddSingleton<IOsEstoqueBaixaService, OsEstoqueBaixaService>();
builder.Services.AddTransient<BlingRitmoHandler>();
builder.Services.AddHttpClient("BlingProdutos", client =>
{
    // Host oficial da API v3 (www.bling.com.br retorna 403 em /produtos).
    client.BaseAddress = new Uri("https://api.bling.com.br/Api/v3/");
    client.Timeout = TimeSpan.FromSeconds(90);
}).AddHttpMessageHandler<BlingRitmoHandler>();
builder.Services.AddSingleton<IBlingProdutoAcessorioRepository, BlingProdutoAcessorioRepository>();
builder.Services.AddSingleton<IBlingProdutoConsultaService, BlingProdutoConsultaService>();
builder.Services.AddSingleton<IBlingVendaCelularRepository, BlingVendaCelularRepository>();
builder.Services.AddSingleton<IAparelhoLojaRepository, AparelhoLojaRepository>();
builder.Services.AddSingleton<IAparelhoCodigoEstoque, AparelhoCodigoEstoque>();
builder.Services.AddSingleton<IAparelhoLojaService, AparelhoLojaService>();
builder.Services.AddSingleton<IFollowUpCelularRepository, FollowUpCelularRepository>();
builder.Services.AddSingleton<IFollowUpCelularService, FollowUpCelularService>();
builder.Services.AddSingleton<IReceitaBlingVendaRepository, ReceitaBlingVendaRepository>();
builder.Services.AddSingleton<IReceitaService, ReceitaService>();
builder.Services.AddSingleton<IControleCustoRepository, ControleCustoRepository>();
builder.Services.AddSingleton<IControleCustoService, ControleCustoService>();
builder.Services.AddSingleton<IBlingVendaExclusaoRepository, BlingVendaExclusaoRepository>();
builder.Services.AddSingleton<IBlingComissaoLojaRepository, BlingComissaoLojaRepository>();
builder.Services.AddSingleton<IComissaoOrigemService, ComissaoOrigemService>();
builder.Services.AddSingleton<IClienteAparelhoCompradoService, ClienteAparelhoCompradoService>();
builder.Services.AddSingleton<IBlingVendaCelularSyncService, BlingVendaCelularSyncService>();
builder.Services.AddSingleton<IBlingEstoqueCelularImportService, BlingEstoqueCelularImportService>();
builder.Services.AddHostedService<BlingProdutoSyncHostedService>();
builder.Services.AddHostedService<BlingVendaCelularSyncHostedService>();
builder.Services.AddHostedService<BlingComissaoLojaSyncHostedService>();
builder.Services.AddHostedService<PaymobiSyncHostedService>();
builder.Services.AddHostedService<PaymobiCobrancaHostedService>();
builder.Services.AddScoped<IOsIntakeService, OsIntakeService>();
builder.Services.AddHttpContextAccessor();
builder.Services.AddSingleton<IOsHistoricoRepository, OsHistoricoRepository>();
builder.Services.AddScoped<IOsHistoricoService, OsHistoricoService>();

var jwtKey = authSettings.Jwt.Key;
if (string.IsNullOrWhiteSpace(jwtKey) || jwtKey.Length < 32)
    throw new InvalidOperationException("Auth:Jwt:Key deve ter ao menos 32 caracteres.");

builder.Services
    .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidateAudience = true,
            ValidateLifetime = true,
            ValidateIssuerSigningKey = true,
            ValidIssuer = authSettings.Jwt.Issuer,
            ValidAudience = authSettings.Jwt.Audience,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtKey)),
            ClockSkew = TimeSpan.FromMinutes(1),
            RoleClaimType = System.Security.Claims.ClaimTypes.Role,
            NameClaimType = System.Security.Claims.ClaimTypes.Name,
        };
    });

builder.Services.AddAuthorization(options =>
{
    if (authSettings.Enabled)
    {
        options.FallbackPolicy = new AuthorizationPolicyBuilder()
            .RequireAuthenticatedUser()
            .Build();
    }
});

var loginPorMinuto = Math.Max(3, authSettings.Security.LoginRateLimitPorMinuto);
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.AddPolicy("login", httpContext =>
        RateLimitPartition.GetFixedWindowLimiter(
            partitionKey: httpContext.Connection.RemoteIpAddress?.ToString() ?? "anon",
            factory: _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = loginPorMinuto,
                Window = TimeSpan.FromMinutes(1),
                QueueLimit = 0,
            }));
});

var origins = authSettings.AllowedOrigins?
    .Where(o => !string.IsNullOrWhiteSpace(o))
    .Select(o => o.Trim().TrimEnd('/'))
    .Distinct(StringComparer.OrdinalIgnoreCase)
    .ToArray() ?? [];

builder.Services.Configure<Microsoft.AspNetCore.Http.Features.FormOptions>(options =>
{
    options.MultipartBodyLengthLimit = 130L * 1024 * 1024;
    options.ValueLengthLimit = 130 * 1024 * 1024;
    options.MemoryBufferThreshold = 2 * 1024 * 1024;
});

builder.Services.AddCors(options =>
{
    options.AddDefaultPolicy(policy =>
    {
        // Dev: celular na LAN pode vir de qualquer IP; produção usa AllowedOrigins.
        if (builder.Environment.IsDevelopment() || origins.Length == 0)
        {
            policy.SetIsOriginAllowed(_ => true).AllowAnyHeader().AllowAnyMethod();
            return;
        }

        policy.WithOrigins(origins)
            .AllowAnyHeader()
            .AllowAnyMethod();
    });
});

var app = builder.Build();

var versao = Assembly.GetExecutingAssembly()
    .GetCustomAttribute<AssemblyInformationalVersionAttribute>()?.InformationalVersion ?? "?";
Console.WriteLine($"[MundoSmart API] v{versao} — MODO LOCAL (sem Bling/produção)");
if (!authSettings.Enabled)
    Console.WriteLine("[MundoSmart API] Auth DESATIVADO (Auth:Enabled=false) — acesso livre (dev).");

app.Use(async (context, next) =>
{
    context.Response.Headers["X-Content-Type-Options"] = "nosniff";
    context.Response.Headers["X-Frame-Options"] = "DENY";
    context.Response.Headers["Referrer-Policy"] = "no-referrer";
    context.Response.Headers["Permissions-Policy"] = "camera=(self), microphone=(), geolocation=()";
    context.Response.Headers["X-XSS-Protection"] = "0";
    await next();
});

app.Use(async (context, next) =>
{
    try
    {
        await next();
    }
    catch (UnauthorizedAccessException ex)
    {
        if (!context.Response.HasStarted)
        {
            context.Response.StatusCode = StatusCodes.Status401Unauthorized;
            context.Response.ContentType = "application/json";
            await context.Response.WriteAsJsonAsync(new { erro = ex.Message });
        }
    }
    catch (BlingDesabilitadoException ex)
    {
        if (!context.Response.HasStarted)
        {
            context.Response.StatusCode = StatusCodes.Status503ServiceUnavailable;
            context.Response.ContentType = "application/json";
            await context.Response.WriteAsJsonAsync(new { erro = ex.Message });
        }
    }
});

app.UseCors();
app.UseRateLimiter();

var uploadsPath = Path.Combine(app.Environment.ContentRootPath, "uploads");
Directory.CreateDirectory(uploadsPath);
var tiposUpload = new Microsoft.AspNetCore.StaticFiles.FileExtensionContentTypeProvider();
tiposUpload.Mappings[".mov"] = "video/quicktime";
tiposUpload.Mappings[".m4v"] = "video/mp4";
tiposUpload.Mappings[".3gp"] = "video/3gpp";
tiposUpload.Mappings[".heic"] = "image/heic";
app.UseStaticFiles(new StaticFileOptions
{
    FileProvider = new Microsoft.Extensions.FileProviders.PhysicalFileProvider(uploadsPath),
    RequestPath = "/uploads",
    ContentTypeProvider = tiposUpload,
});

if (app.Environment.IsDevelopment())
{
    app.Use(async (context, next) =>
    {
        await next();
        if (context.Response.StatusCode >= 400)
        {
            var path = context.Request.Path + context.Request.QueryString;
            Console.WriteLine($"[API {context.Response.StatusCode}] {context.Request.Method} {path}");
        }
    });

    app.MapOpenApi().AllowAnonymous();
}

app.UseAuthentication();

if (!authSettings.Enabled)
{
    // Depois do JWT: identidade fake Root para [Authorize(Roles=…)] sem token.
    app.Use(async (context, next) =>
    {
        var identity = new ClaimsIdentity(
            [
                new Claim(ClaimTypes.NameIdentifier, "dev"),
                new Claim(ClaimTypes.Name, "dev"),
                new Claim(ClaimTypes.Role, AppRoles.Root),
                new Claim("loja_origem", ""),
            ],
            authenticationType: "DevBypass");
        context.User = new ClaimsPrincipal(identity);
        await next();
    });
}

app.UseAuthorization();
app.MapControllers();

// Aquece MongoDB e índices na subida — primeira busca de cliente fica instantânea
try
{
    var mongo = app.Services.GetRequiredService<MongoDbService>();
    await mongo.WarmupAsync();
    var clientesRepo = app.Services.GetRequiredService<IClienteLocalRepository>();
    await clientesRepo.EnsureIndexesAsync();
    _ = await clientesRepo.ListarAsync();
    var aparelhosRepo = app.Services.GetRequiredService<IAparelhoRepository>();
    await aparelhosRepo.EnsureIndexesAsync();
    var catalogoSeed = await aparelhosRepo.GarantirModelosDoCatalogoAsync();
    Console.WriteLine($"[MundoSmart API] Catálogo modelos: {catalogoSeed.Criados} novos, {catalogoSeed.JaExistentes} já existiam, {catalogoSeed.Renomeados} renomeados.");
    var realmePrune = await aparelhosRepo.RemoverModelosForaDoCatalogoAsync("Realme");
    Console.WriteLine($"[MundoSmart API] Realme fora do catálogo BR: {realmePrune.Removidos} removidos, {realmePrune.Preservados} preservados (em uso).");
    var marcasSeed = await aparelhosRepo.ListarMarcasAsync(limite: 200);
    Console.WriteLine($"[MundoSmart API] Marcas: {string.Join(", ", marcasSeed.Select(m => m.Nome))} ({marcasSeed.Count}).");
    _ = await aparelhosRepo.ListarModelosAsync(limite: 50);
    var pecasRepo = app.Services.GetRequiredService<IPecaEstoqueRepository>();
    await pecasRepo.EnsureIndexesAsync();
    var categoriasPecaRepo = app.Services.GetRequiredService<ICategoriaPecaRepository>();
    await categoriasPecaRepo.EnsureIndexesAsync();
    await categoriasPecaRepo.GarantirSeedAsync();
    Console.WriteLine("[MundoSmart API] Categorias de peça seedadas.");
    var documentosRepo = app.Services.GetRequiredService<IDocumentoModeloRepository>();
    await documentosRepo.EnsureIndexesAsync();
    await documentosRepo.GarantirSeedAsync();
    Console.WriteLine("[MundoSmart API] Modelos de contrato/aviso/termo seedados.");
    var paymobiRepo = app.Services.GetRequiredService<IPaymobiVendaRepository>();
    await paymobiRepo.EnsureIndexesAsync();
    var nomesComerciais = await paymobiRepo.AplicarNomesComerciaisAsync();
    if (nomesComerciais > 0)
        Console.WriteLine($"[MundoSmart API] PayMobi: {nomesComerciais} aparelhos com nome comercial.");
    var cobrancas = await paymobiRepo.AplicarStatusCobrancaPadraoAsync();
    Console.WriteLine($"[MundoSmart API] PayMobi: {cobrancas} cobranças classificadas (Perdido só o que a loja marcou).");
    var custosPadrao = await paymobiRepo.ConcretizarTodasAsync();
    if (custosPadrao > 0)
        Console.WriteLine($"[MundoSmart API] PayMobi: {custosPadrao} aparelhos com custo padrão (R$ 20 + chave).");
    var acessoriosRepo = app.Services.GetRequiredService<IBlingProdutoAcessorioRepository>();
    await acessoriosRepo.EnsureIndexesAsync();
    await app.Services.GetRequiredService<IBlingEffectiveSettings>().EnsureLoadedAsync();
    await acessoriosRepo.GarantirSeedAsync();
    Console.WriteLine("[MundoSmart API] Consulta de acessórios: só Bling (sem catálogo local).");
    var vendasCelRepo = app.Services.GetRequiredService<IBlingVendaCelularRepository>();
    await vendasCelRepo.EnsureIndexesAsync();
    await app.Services.GetRequiredService<IBlingComissaoLojaRepository>().EnsureIndexesAsync();
    await app.Services.GetRequiredService<IBlingVendaExclusaoRepository>().EnsureIndexesAsync();
    var aparelhosLojaRepo = app.Services.GetRequiredService<IAparelhoLojaRepository>();
    await aparelhosLojaRepo.EnsureIndexesAsync();
    await app.Services.GetRequiredService<IFollowUpCelularRepository>().EnsureIndexesAsync();
    var vinculoCel = app.Services.GetRequiredService<IClienteAparelhoCompradoService>();
    await vinculoCel.RecalcularPendenciasAsync();
    var estoqueLote = app.Services.GetRequiredService<IEstoqueLoteService>();
    await estoqueLote.EnsureIndexesAsync();
    await estoqueLote.RecalcularSaldosPorCorAsync();
    Console.WriteLine("[MundoSmart API] Estoque por cor (tampa/vidro) alinhado aos lotes.");
    if (app.Environment.IsDevelopment())
        await pecasRepo.GarantirCatalogoDemonstracaoAsync();
    _ = await pecasRepo.ConsultarServicosValoresAsync("warmup");
    var osRepo = app.Services.GetRequiredService<IOsLocalRepository>();
    await osRepo.EnsureIndexesAsync();
    var osHistoricoRepo = app.Services.GetRequiredService<IOsHistoricoRepository>();
    await osHistoricoRepo.EnsureIndexesAsync();
    var tecnicosRepo = app.Services.GetRequiredService<ITecnicoRepository>();
    await tecnicosRepo.EnsureIndexesAsync();
    await tecnicosRepo.GarantirSeedAsync(["Rômulo", "Liniker", "Wesley"]);
    await tecnicosRepo.GarantirSeedAsync(["Gabriela", "Pedrinho", "Yago"], apenasTarefas: true);
    Console.WriteLine("[MundoSmart API] OS e tarefas: Rômulo, Liniker, Wesley. Só tarefa comum: Gabriela, Pedrinho, Yago.");
    var tarefasRepo = app.Services.GetRequiredService<ITarefaRepository>();
    await tarefasRepo.EnsureIndexesAsync();
    var quadroColunas = app.Services.GetRequiredService<IQuadroColunaRepository>();
    await quadroColunas.EnsureIndexesAsync();
    await quadroColunas.GarantirPadraoAsync();
    await quadroColunas.GarantirEtapasOsAsync();
    foreach (var coluna in await quadroColunas.ListarAsync(QuadroTipos.Tarefas))
    {
        if (!string.IsNullOrWhiteSpace(coluna.Chave) && !string.IsNullOrWhiteSpace(coluna.Id))
            await tarefasRepo.MigrarColunaAsync(coluna.Chave, coluna.Id);
    }
    await app.Services.GetRequiredService<IOsQuadroRepository>().EnsureIndexesAsync();
    await app.Services.GetRequiredService<IReceitaBlingVendaRepository>().EnsureIndexesAsync();
    var controleCustoRepo = app.Services.GetRequiredService<IControleCustoRepository>();
    await controleCustoRepo.EnsureIndexesAsync();
    await controleCustoRepo.GarantirColaboradoresAsync(ControleCustoModeloInicial.Colaboradores);
    var custosIniciais = await controleCustoRepo.GarantirCustosIniciaisAsync(ControleCustoModeloInicial.Custos);
    Console.WriteLine(custosIniciais > 0
        ? $"[MundoSmart API] Custos: modelo inicial carregado ({custosIniciais} lançamentos)."
        : "[MundoSmart API] Custos: modelo inicial já existente.");
    var controleCusto = app.Services.GetRequiredService<IControleCustoService>();
    var trafego = await controleCusto.ReclassificarTrafegoPagoAsync();
    if (trafego > 0)
        Console.WriteLine($"[MundoSmart API] Custos: {trafego} lançamento(s) marcados como tráfego pago.");
    var appAuth = app.Services.GetRequiredService<IAppAuthService>();
    await appAuth.GarantirSeedAsync();
    var ponto = app.Services.GetRequiredService<IPontoService>();
    await ponto.EnsureIndexesAsync();
    await ponto.GarantirColaboradoresAsync();
    Console.WriteLine("[MundoSmart API] Ponto eletrônico: até 3 aparelhos, só Admin/Root. Quem bate: Yago, Wesley e Liniker.");
    var sequences = app.Services.GetRequiredService<IDevSequenceRepository>();
    await osRepo.NormalizarNumeracaoSeNecessarioAsync(sequences, uploadsPath);
    _ = await osRepo.ListarParaListaAsync(null);
    Console.WriteLine("[MundoSmart API] MongoDB pronto.");
}
catch (Exception ex)
{
    Console.WriteLine($"[MundoSmart API] Aviso: MongoDB indisponível na subida — {ex.Message}");
}

app.Run();

public partial class Program;
