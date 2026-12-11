using System.Net;
using System.Net.Http.Json;
using System.Text;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;

namespace IrisStudio.Api.Tests;

public sealed class ProxyFactory : StudioFactory
{
    public const string Secret = "netlify-proxy-test-secret-at-least-32-chars";
    protected override string? ProxySecret => Secret;
}

public class NetlifyProxyTests(ProxyFactory app) : IClassFixture<ProxyFactory>, IAsyncLifetime
{
    public Task InitializeAsync() => app.ResetAsync();
    public Task DisposeAsync() => Task.CompletedTask;

    /// <summary>What Netlify sends with a signed proxy rule: an HS256 JWT from issuer "netlify" in x-nf-sign.</summary>
    private static string Sign(string secret = ProxyFactory.Secret, string issuer = "netlify", TimeSpan? lifetime = null) =>
        new JsonWebTokenHandler().CreateToken(new SecurityTokenDescriptor
        {
            Issuer = issuer,
            NotBefore = DateTime.UtcNow.AddMinutes(-10),
            Expires = DateTime.UtcNow + (lifetime ?? TimeSpan.FromMinutes(5)),
            SigningCredentials = new SigningCredentials(new SymmetricSecurityKey(Encoding.UTF8.GetBytes(secret)), SecurityAlgorithms.HmacSha256),
        });

    private HttpClient Via(string? signature, string? visitorIp = null)
    {
        var client = app.Anonymous();
        if (signature is not null) client.DefaultRequestHeaders.Add("x-nf-sign", signature);
        if (visitorIp is not null) client.DefaultRequestHeaders.Add("x-nf-client-connection-ip", visitorIp);
        return client;
    }

    [Fact]
    public async Task Requests_that_did_not_come_through_netlify_are_refused()
    {
        Assert.Equal(HttpStatusCode.Forbidden, (await Via(null).GetAsync("/api/me")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await Via(Sign(secret: "another-secret-that-is-also-32-characters")).GetAsync("/api/me")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await Via(Sign(issuer: "someone-else")).GetAsync("/api/me")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await Via(Sign(lifetime: TimeSpan.FromMinutes(-5))).GetAsync("/api/me")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await Via("not-a-token").PostAsJsonAsync("/api/auth/login", new { email = "teacher@test.local", password = "x" })).StatusCode);
    }

    [Fact]
    public async Task Signed_requests_pass_and_render_can_still_reach_the_health_check()
    {
        Assert.Equal(HttpStatusCode.OK, (await Via(Sign()).GetAsync("/api/me")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await Via(null).GetAsync("/api/public/studio")).StatusCode);
    }

    [Fact]
    public async Task Rate_limits_count_each_visitor_separately_behind_the_proxy()
    {
        // Every request arrives from the same connection (the proxy); only Netlify's client-IP header differs.
        // A different email each time, so the per-account lock (LoginThrottle) stays out of the way.
        var attempt = 0;
        async Task<HttpStatusCode> Login(string ip) =>
            (await Via(Sign(), ip).PostAsJsonAsync("/api/auth/login", new { email = $"nobody{++attempt}@test.local", password = "wrong-password" })).StatusCode;

        for (var i = 0; i < 10; i++) Assert.Equal(HttpStatusCode.Unauthorized, await Login("203.0.113.7"));
        Assert.Equal(HttpStatusCode.TooManyRequests, await Login("203.0.113.7"));
        Assert.Equal(HttpStatusCode.Unauthorized, await Login("198.51.100.20"));
    }

    [Fact]
    public async Task Api_responses_carry_security_headers()
    {
        var response = await Via(Sign()).GetAsync("/api/public/studio");
        Assert.Equal("nosniff", response.Headers.GetValues("X-Content-Type-Options").Single());
        Assert.Equal("DENY", response.Headers.GetValues("X-Frame-Options").Single());
        Assert.Contains("sandbox", response.Headers.GetValues("Content-Security-Policy").Single());
    }
}
