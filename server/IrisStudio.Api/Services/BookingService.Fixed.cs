using IrisStudio.Api.Contracts;
using IrisStudio.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace IrisStudio.Api.Services;

/// <summary>
/// 固定時間: the student picks one weekly slot and their credits are booked into it, week after week.
/// Rules (same as the 7 Dec demo, docs/reference/iris-studio-demo-2026-12-07.html):
///   • a run starts at the first matching weekday that is still at least CancelHours away;
///   • it looks at most <see cref="FixedPlanWeeks"/> weeks ahead (半年); a week is skipped when Iris is closed
///     at that time ("closed") or the slot is already booked ("taken");
///   • changing or releasing the slot only moves future fixed lessons at least CancelHours away. Closer ones stay
///     ("kept"), and so does any lesson Iris already wrote a 課堂筆記 for, so no note is ever lost;
///   • new credits (payment confirmed, refunded cancellation) are booked after the last fixed lesson.
/// </summary>
public partial class BookingService
{
    public const int FixedPlanWeeks = 26;
    /// <summary>How many weeks the options screen counts when it says "8 週有 6 週可以".</summary>
    public const int FixedOptionWeeks = 8;

    private sealed record FixedPlan(List<DateOnly> Dates, List<FixedSkipDto> Skipped, int Short, int Minutes);

    private bool FarEnough(DateOnly d, TimeOnly t) => clock.ToUtc(d, t) - clock.UtcNow >= TimeSpan.FromHours(_o.CancelHours);

    private DateOnly FirstFixedDate(int weekday, TimeOnly time, DateOnly? after)
    {
        var d = after?.AddDays(1) ?? clock.Today;
        while ((int)d.DayOfWeek != weekday || !FarEnough(d, time)) d = d.AddDays(1);
        return d;
    }

    /// <summary>The student's upcoming fixed lessons, and the ones among them that may be moved or released.</summary>
    private async Task<(List<Lesson> Mine, List<Lesson> Movable)> FixedLessonsAsync(Guid studentId, CancellationToken ct)
    {
        var today = clock.Today;
        var mine = (await db.Lessons.Where(l => l.StudentId == studentId && l.Fixed && l.Status == LessonStatus.Booked && l.Date >= today).ToListAsync(ct))
            .Where(l => !clock.IsPast(l.Date, l.Time)).OrderBy(l => l.Date).ThenBy(l => l.Time).ToList();
        var ids = mine.Select(l => l.Id).ToList();
        var noted = (await db.LessonNotes.Where(n => ids.Contains(n.LessonId)).Select(n => n.LessonId).ToListAsync(ct)).ToHashSet();
        return (mine, mine.Where(l => FarEnough(l.Date, l.Time) && !noted.Contains(l.Id)).ToList());
    }

    /// <summary>One read of the booked lessons in a range, for screens that only look (no locks).</summary>
    private async Task<Func<DateOnly, TimeOnly, bool>> TakenLookupAsync(DateOnly from, DateOnly to, IReadOnlySet<Guid> ignore, CancellationToken ct)
    {
        var s = (await availability.GetAsync(ct)).Settings;
        var booked = await db.Lessons.Where(l => l.Status == LessonStatus.Booked && l.Date >= from && l.Date <= to)
            .Select(l => new { l.Id, l.Date, l.Time, l.DurationMinutes }).ToListAsync(ct);
        return (d, t) => booked.Any(b => b.Date == d && !ignore.Contains(b.Id) && AvailabilityService.Overlaps(t, s.LessonMinutes, b.Time, b.DurationMinutes, s.GapMinutes));
    }

    private async Task<FixedPlan> PlanFixedAsync(int weekday, TimeOnly time, int count, DateOnly? after, Func<DateOnly, Task<bool>> taken, CancellationToken ct)
    {
        var av = await availability.GetAsync(ct);
        List<DateOnly> dates = [];
        List<FixedSkipDto> skipped = [];
        var d = FirstFixedDate(weekday, time, after);
        for (var w = 0; w < FixedPlanWeeks && dates.Count < count; w++, d = d.AddDays(7))
        {
            if (!av.SlotTimesFor(d).Contains(time)) skipped.Add(new(Map.D(d), "closed"));
            else if (await taken(d)) skipped.Add(new(Map.D(d), "taken"));
            else dates.Add(d);
        }
        return new FixedPlan(dates, skipped, Math.Max(0, count - dates.Count), av.Settings.LessonMinutes);
    }

    public async Task<FixedDayDto[]> FixedOptionsAsync(Guid studentId, CancellationToken ct)
    {
        var av = await availability.GetAsync(ct);
        var (_, movable) = await FixedLessonsAsync(studentId, ct);
        var taken = await TakenLookupAsync(clock.Today, clock.Today.AddDays(7 * (FixedOptionWeeks + 1)), movable.Select(l => l.Id).ToHashSet(), ct);
        return Enumerable.Range(0, 7).Select(wd =>
        {
            var first = FirstFixedDate(wd, TimeOnly.MinValue, null);
            var weeks = Enumerable.Range(0, FixedOptionWeeks).Select(i => first.AddDays(7 * i)).ToArray();
            var times = weeks.SelectMany(av.SlotTimesFor).Distinct().Order().Select(t =>
            {
                var open = weeks.Where(w => av.SlotTimesFor(w).Contains(t) && FarEnough(w, t)).ToArray();
                return new FixedTimeDto(Map.T(t), open.Count(w => !taken(w, t)), open.Length);
            }).Where(x => x.Weeks > 0).ToArray();
            return new FixedDayDto(wd, times);
        }).ToArray();
    }

    public async Task<FixedPreviewDto> FixedPreviewAsync(Guid studentId, int weekday, TimeOnly time, CancellationToken ct)
    {
        var credits = await db.Users.Where(u => u.Id == studentId).Select(u => u.Credits).FirstAsync(ct);
        var (mine, movable) = await FixedLessonsAsync(studentId, ct);
        var taken = await TakenLookupAsync(clock.Today, clock.Today.AddDays(7 * (FixedPlanWeeks + 1)), movable.Select(l => l.Id).ToHashSet(), ct);
        var total = credits + movable.Count;
        var plan = await PlanFixedAsync(weekday, time, total, null, d => Task.FromResult(taken(d, time)), ct);
        return new FixedPreviewDto(plan.Dates.Select(d => new NextLessonDto(Map.D(d), Map.T(time))).ToArray(), [.. plan.Skipped], plan.Short,
            mine.Except(movable).Select(l => new NextLessonDto(Map.D(l.Date), Map.T(l.Time))).ToArray(), total);
    }

    public Task<FixedResultDto> SetFixedAsync(Guid studentId, int weekday, TimeOnly time, CancellationToken ct) => InTx(async () =>
    {
        var options = await FixedOptionsAsync(studentId, ct);
        if (weekday is < 0 or > 6 || !options[weekday].Times.Any(t => t.Time == Map.T(time)))
            throw new BizException(400, "invalid_slot", "這不是 Iris 開放的時段。");
        var u = await db.Users.FirstAsync(x => x.Id == studentId, ct);
        var (_, movable) = await FixedLessonsAsync(studentId, ct);
        ReleaseFixed(u, movable);
        u.FixedWeekday = weekday;
        u.FixedTime = time;
        u.FixedSince = clock.Today;
        await db.SaveChangesAsync(ct); // the released slots are free again before the new run is checked
        var plan = await PlanFixedAsync(weekday, time, u.Credits, null, d => IsTakenAsync(d, time, null, ct), ct);
        BookFixed(u, plan, time, paymentId: null);
        await SaveFixedAsync(ct);
        return new FixedResultDto(plan.Dates.Count, [.. plan.Skipped], u.Credits, new FixedSlotDto(weekday, Map.T(time), Map.D(u.FixedSince.Value)));
    }, ct);

    /// <summary>改回自由預約. release = also cancel the movable fixed lessons and give their credits back; otherwise they stay as ordinary bookings.</summary>
    public Task<FixedReleaseDto> ClearFixedAsync(Guid studentId, bool release, CancellationToken ct) => InTx(async () =>
    {
        var u = await db.Users.FirstAsync(x => x.Id == studentId, ct);
        var (mine, movable) = await FixedLessonsAsync(studentId, ct);
        if (release) ReleaseFixed(u, movable);
        foreach (var l in release ? mine.Except(movable) : mine) l.Fixed = false;
        u.FixedWeekday = null;
        u.FixedTime = null;
        u.FixedSince = null;
        await db.SaveChangesAsync(ct);
        return new FixedReleaseDto(release ? movable.Count : 0, u.Credits);
    }, ct);

    /// <summary>Books the student's spare credits into their 固定時間 after the last fixed lesson. No-op without a fixed slot.</summary>
    private async Task<List<Lesson>> ExtendFixedAsync(User u, Guid? paymentId, DateOnly? notBefore, CancellationToken ct)
    {
        if (u.FixedWeekday is not { } wd || u.FixedTime is not { } time || u.Credits <= 0) return [];
        var (mine, _) = await FixedLessonsAsync(u.Id, ct);
        var after = mine.Select(l => (DateOnly?)l.Date).Append(notBefore).Max();
        var plan = await PlanFixedAsync(wd, time, u.Credits, after, d => IsTakenAsync(d, time, null, ct), ct);
        return BookFixed(u, plan, time, paymentId);
    }

    private void ReleaseFixed(User u, List<Lesson> lessons)
    {
        foreach (var l in lessons)
        {
            db.Lessons.Remove(l); // never happened: no history to keep (open change requests go with it)
            db.CreditLogs.Add(new CreditLog { StudentId = u.Id, Delta = 1, Reason = $"release-fixed:{l.Id}", CreatedAtUtc = clock.UtcNow });
        }
        u.Credits += lessons.Count;
    }

    private List<Lesson> BookFixed(User u, FixedPlan plan, TimeOnly time, Guid? paymentId)
    {
        var lessons = plan.Dates.Select(d => new Lesson
        {
            StudentId = u.Id, Date = d, Time = time, Type = u.ClassType, DurationMinutes = plan.Minutes, Fixed = true, FromPaymentId = paymentId, CreatedAtUtc = clock.UtcNow,
        }).ToList();
        foreach (var l in lessons)
        {
            db.Lessons.Add(l);
            db.CreditLogs.Add(new CreditLog { StudentId = u.Id, Delta = -1, Reason = $"booking:{l.Id}", CreatedAtUtc = clock.UtcNow });
        }
        u.Credits -= lessons.Count;
        return lessons;
    }

    private async Task SaveFixedAsync(CancellationToken ct)
    {
        try { await db.SaveChangesAsync(ct); }
        catch (DbUpdateException ex) when (IsSlotConflict(ex))
        {
            throw new BizException(409, "slot_taken", "有一堂課的時段剛被別人預約了，請再試一次。");
        }
    }
}
