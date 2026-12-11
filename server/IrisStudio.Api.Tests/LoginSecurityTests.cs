using System.Net;
using System.Net.Http.Json;
using IrisStudio.Api.Services;

namespace IrisStudio.Api.Tests;

public class LoginSecurityTests(StudioFactory app) : IClassFixture<StudioFactory>, IAsyncLifetime
{
    public Task InitializeAsync() => app.ResetAsync();
    public Task DisposeAsync() => Task.CompletedTask;

    private const string Teacher = "teacher@test.local";
    private const string Password = "test-teacher-Password12!";

    // A fresh client (= a fresh IP) per attempt: the lock must hold even when every try comes from a new address.
    private async Task<HttpResponseMessage> Login(string email, string password) =>
        await app.Anonymous().PostAsJsonAsync("/api/auth/login", new { email, password });

    [Fact]
    public async Task Repeated_wrong_passwords_lock_the_account_from_every_address_until_the_window_passes()
    {
        for (var i = 0; i < LoginThrottle.MaxFailures; i++)
            Assert.Equal(HttpStatusCode.Unauthorized, (await Login(Teacher, "wrong-password")).StatusCode);

        var locked = await Login(Teacher, Password);
        Assert.Equal(HttpStatusCode.TooManyRequests, locked.StatusCode);
        Assert.Contains("account_locked", await locked.Content.ReadAsStringAsync());

        app.Clock.Advance(LoginThrottle.Window);
        Assert.Equal(HttpStatusCode.OK, (await Login(Teacher, Password)).StatusCode);
    }

    [Fact]
    public async Task Unknown_emails_lock_the_same_way_so_a_lock_reveals_nothing()
    {
        for (var i = 0; i < LoginThrottle.MaxFailures; i++)
            Assert.Equal(HttpStatusCode.Unauthorized, (await Login("nobody@test.local", "wrong-password")).StatusCode);
        Assert.Equal(HttpStatusCode.TooManyRequests, (await Login("nobody@test.local", "wrong-password")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await Login(Teacher, Password)).StatusCode); // other accounts are unaffected
    }

    [Fact]
    public async Task A_successful_login_clears_earlier_failures()
    {
        for (var i = 0; i < LoginThrottle.MaxFailures - 1; i++) await Login(Teacher, "wrong-password");
        Assert.Equal(HttpStatusCode.OK, (await Login(Teacher, Password)).StatusCode);
        for (var i = 0; i < LoginThrottle.MaxFailures - 1; i++) await Login(Teacher, "wrong-password");
        Assert.Equal(HttpStatusCode.OK, (await Login(Teacher, Password)).StatusCode);
    }

    [Fact]
    public async Task Logging_out_ends_the_session_on_the_server_not_only_in_the_browser()
    {
        var login = await Login(Teacher, Password);
        var cookie = login.Headers.GetValues("Set-Cookie").Single(c => c.StartsWith(JwtSession.CookieName + "=")).Split(';')[0];

        // A copy of the same cookie, e.g. taken from the browser before logout.
        HttpClient WithCookie() { var c = app.Anonymous(); c.DefaultRequestHeaders.Add("Cookie", cookie); return c; }
        Assert.Contains("teacher", (await WithCookie().GetStringAsync("/api/me")).ToLowerInvariant());

        Assert.Equal(HttpStatusCode.NoContent, (await WithCookie().PostAsync("/api/auth/logout", null)).StatusCode);
        Assert.Equal("null", await WithCookie().GetStringAsync("/api/me"));
    }
}
