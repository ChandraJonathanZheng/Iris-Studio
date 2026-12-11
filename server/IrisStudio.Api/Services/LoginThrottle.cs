using System.Collections.Concurrent;

namespace IrisStudio.Api.Services;

/// <summary>
/// Locks an email out of password login after repeated failures, whichever IP they come from. The IP rate limit
/// alone lets a botnet try a password list against one account (Iris's) from many addresses.
/// Unknown emails are counted the same way, so a lock reveals nothing about which accounts exist.
/// In memory: one API instance, and a restart only shortens a lock.
/// </summary>
public sealed class LoginThrottle(TimeProvider time)
{
    public const int MaxFailures = 5;
    public static readonly TimeSpan Window = TimeSpan.FromMinutes(15);
    private const int PruneAbove = 10_000;

    private readonly ConcurrentDictionary<string, (int Failures, DateTimeOffset Since)> _byEmail = new();

    public bool IsLocked(string email) =>
        _byEmail.TryGetValue(email, out var e) && e.Failures >= MaxFailures && time.GetUtcNow() - e.Since < Window;

    public void Failed(string email)
    {
        var now = time.GetUtcNow();
        if (_byEmail.Count > PruneAbove)
            foreach (var (key, e) in _byEmail)
                if (now - e.Since >= Window) _byEmail.TryRemove(key, out _);
        _byEmail.AddOrUpdate(email, _ => (1, now), (_, e) => now - e.Since >= Window ? (1, now) : (e.Failures + 1, e.Since));
    }

    public void Reset(string email) => _byEmail.TryRemove(email, out _);

    /// <summary>Tests start every case from an empty database, so from no locks either.</summary>
    public void Clear() => _byEmail.Clear();
}
