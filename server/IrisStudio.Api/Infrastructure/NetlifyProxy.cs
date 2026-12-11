using System.Text;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;

namespace IrisStudio.Api.Infrastructure;

/// <summary>
/// In production Netlify forwards /api/* here and signs every forwarded request: header x-nf-sign, an HS256 JWT keyed
/// with the shared secret (netlify.toml `signed = "API_PROXY_SECRET"`, here Server:ProxySecret).
/// With the secret set, requests without a valid signature are refused, so nobody can reach the API directly on its
/// *.onrender.com address and skip the site's headers, or forge the client-IP header the rate limits rely on.
/// Without the secret (development, tests, single-server deploys) nothing changes.
/// </summary>
public static class NetlifyProxy
{
    private const string Verified = "iris.netlify-verified";
    private const string HealthCheck = "/api/public/studio"; // render.yaml healthCheckPath: Render calls it directly.

    public static void UseNetlifyProxyCheck(this WebApplication app, string? secret)
    {
        if (string.IsNullOrWhiteSpace(secret)) return;
        if (Encoding.UTF8.GetByteCount(secret) < 32)
            throw new InvalidOperationException("Server:ProxySecret must be at least 32 characters.");

        var handler = new JsonWebTokenHandler();
        var parameters = new TokenValidationParameters
        {
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(secret)),
            ValidAlgorithms = [SecurityAlgorithms.HmacSha256],
            ValidIssuer = "netlify",
            ValidateAudience = false,
            RequireExpirationTime = true,
            ClockSkew = TimeSpan.FromMinutes(1),
        };

        app.Use(async (ctx, next) =>
        {
            var token = ctx.Request.Headers["x-nf-sign"].ToString();
            if (token.Length > 0 && (await handler.ValidateTokenAsync(token, parameters)).IsValid)
            {
                ctx.Items[Verified] = true;
                await next(ctx);
                return;
            }
            if (HttpMethods.IsGet(ctx.Request.Method) && ctx.Request.Path.Equals(HealthCheck, StringComparison.OrdinalIgnoreCase))
            {
                await next(ctx);
                return;
            }
            await Problems.Of(403, "forbidden", "請從網站使用此服務。").ExecuteAsync(ctx);
        });
    }

    /// <summary>
    /// The rate-limit key. Behind Netlify the connection comes from Netlify/Render, so every visitor would share one
    /// bucket; on a signed request the visitor's address is Netlify's x-nf-client-connection-ip header instead.
    /// </summary>
    public static string ClientIp(HttpContext ctx) =>
        ctx.Items.ContainsKey(Verified) && ctx.Request.Headers["x-nf-client-connection-ip"].ToString() is { Length: > 0 } ip
            ? ip
            : ctx.Connection.RemoteIpAddress?.ToString() ?? "?";
}
