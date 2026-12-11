using System.Net;
using System.Net.Http.Json;
using System.Text.Json.Nodes;
using IrisStudio.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace IrisStudio.Api.Tests;

/// <summary>
/// 固定時間 (fixed weekly slot). The test clock starts Monday 2026-11-09 08:00 Taipei; Iris is open Mon–Sat
/// 09:30–12:30 and 14:00–20:30 (60-minute lessons, 30-minute break), closed on Sunday.
/// </summary>
public class FixedScheduleTests(StudioFactory app) : IClassFixture<StudioFactory>, IAsyncLifetime
{
    public Task InitializeAsync() => app.ResetAsync();
    public Task DisposeAsync() => Task.CompletedTask;

    private static async Task<JsonObject> Ok(HttpResponseMessage r)
    {
        Assert.True(r.IsSuccessStatusCode, $"{(int)r.StatusCode}: {await r.Content.ReadAsStringAsync()}");
        return (await r.Content.ReadFromJsonAsync<JsonObject>())!;
    }
    private static Task<HttpResponseMessage> Put(HttpClient c, int weekday, string time) => c.PutAsJsonAsync("/api/student/fixed", new { weekday, time });
    private Task<List<Lesson>> Lessons(Guid studentId) =>
        app.Db(db => db.Lessons.Where(l => l.StudentId == studentId && l.Status == LessonStatus.Booked).OrderBy(l => l.Date).ToListAsync());
    private static string[] Dates(IEnumerable<Lesson> ls) => ls.Select(l => l.Date.ToString("yyyy-MM-dd")).ToArray();
    private Task<int> Credits(Guid id) => app.Db(db => db.Users.Where(u => u.Id == id).Select(u => u.Credits).SingleAsync());

    [Fact]
    public async Task Options_preview_and_set_book_every_credit_weekly_and_skip_taken_weeks()
    {
        var (id, student) = await app.Student(credits: 4);
        var (_, other) = await app.Student(credits: 1);
        (await other.PostAsJsonAsync("/api/student/lessons", new { date = "2026-11-18", time = "14:00" })).EnsureSuccessStatusCode();

        var options = (await student.GetFromJsonAsync<JsonArray>("/api/student/fixed/options"))!;
        Assert.Empty(options[0]!["times"]!.AsArray()); // Sunday: closed
        var wed1400 = options[3]!["times"]!.AsArray().Single(t => t!["time"]!.GetValue<string>() == "14:00")!;
        Assert.Equal(8, wed1400["weeks"]!.GetValue<int>());
        Assert.Equal(7, wed1400["freeWeeks"]!.GetValue<int>());

        var preview = await Ok(await student.PostAsJsonAsync("/api/student/fixed/preview", new { weekday = 3, time = "14:00" }));
        Assert.Equal(["2026-11-11", "2026-11-25", "2026-12-02", "2026-12-09"], preview["lessons"]!.AsArray().Select(l => l!["date"]!.GetValue<string>()));
        Assert.Equal("taken", preview["skipped"]![0]!["reason"]!.GetValue<string>());
        Assert.Equal(0, await Lessons(id).ContinueWith(t => t.Result.Count)); // preview books nothing

        var set = await Ok(await Put(student, 3, "14:00"));
        Assert.Equal(4, set["booked"]!.GetValue<int>());
        Assert.Equal(0, set["creditsLeft"]!.GetValue<int>());
        var lessons = await Lessons(id);
        Assert.Equal(["2026-11-11", "2026-11-25", "2026-12-02", "2026-12-09"], Dates(lessons));
        Assert.All(lessons, l => Assert.True(l.Fixed));

        var me = (await student.GetFromJsonAsync<JsonObject>("/api/me"))!;
        Assert.Equal(3, me["fixedSlot"]!["weekday"]!.GetValue<int>());
        Assert.Equal("14:00", me["fixedSlot"]!["time"]!.GetValue<string>());
        var listed = (await student.GetFromJsonAsync<JsonArray>("/api/student/lessons?from=2026-11-01&to=2026-12-31"))!;
        Assert.All(listed, l => Assert.True(l!["fixed"]!.GetValue<bool>()));
    }

    [Fact]
    public async Task A_slot_iris_does_not_open_is_rejected()
    {
        var (_, student) = await app.Student(credits: 2);
        var r = await Put(student, 0, "14:00");
        Assert.Equal(HttpStatusCode.BadRequest, r.StatusCode);
        Assert.Contains("invalid_slot", await r.Content.ReadAsStringAsync());
        Assert.Equal(HttpStatusCode.BadRequest, (await Put(student, 3, "13:00")).StatusCode);
    }

    [Fact]
    public async Task Changing_the_slot_moves_only_lessons_far_enough_away_and_keeps_noted_ones()
    {
        var (id, student) = await app.Student(credits: 4);
        await Ok(await Put(student, 3, "14:00")); // 11-11, 11-18, 11-25, 12-02
        var teacherId = await app.Db(db => db.Users.Where(u => u.Role == Role.Teacher).Select(u => u.Id).SingleAsync());
        await app.Db(async db =>
        {
            var noted = await db.Lessons.SingleAsync(l => l.StudentId == id && l.Date == new DateOnly(2026, 11, 25));
            db.LessonNotes.Add(new LessonNote { LessonId = noted.Id, StudentId = id, Kind = LessonNoteKind.Text, Html = "<p>暖身</p>", ByUserId = teacherId });
            return await db.SaveChangesAsync();
        });
        app.Clock.Advance(TimeSpan.FromHours(40)); // Wednesday 11-11 00:00: today's 14:00 lesson is now within 24 hours

        var preview = await Ok(await student.PostAsJsonAsync("/api/student/fixed/preview", new { weekday = 4, time = "15:30" }));
        Assert.Equal(["2026-11-11", "2026-11-25"], preview["kept"]!.AsArray().Select(k => k!["date"]!.GetValue<string>()));
        Assert.Equal(2, preview["credits"]!.GetValue<int>());

        await Ok(await Put(student, 4, "15:30"));
        var lessons = await Lessons(id);
        Assert.Equal(["2026-11-11", "2026-11-12", "2026-11-19", "2026-11-25"], Dates(lessons));
        Assert.Equal(0, await Credits(id));
    }

    [Fact]
    public async Task Cancelling_a_fixed_lesson_rebooks_at_the_end_and_undo_removes_that_lesson_again()
    {
        var (id, student) = await app.Student(credits: 2);
        await Ok(await Put(student, 3, "14:00")); // 11-11, 11-18
        var second = (await Lessons(id))[1];

        var cancel = await Ok(await student.PostAsync($"/api/student/lessons/{second.Id}/cancel", null));
        Assert.True(cancel["refunded"]!.GetValue<bool>());
        Assert.Equal("2026-11-25", cancel["rebooked"]!["date"]!.GetValue<string>());
        Assert.Equal(0, cancel["creditsLeft"]!.GetValue<int>());
        Assert.Equal(["2026-11-11", "2026-11-25"], Dates(await Lessons(id)));

        (await student.PostAsync($"/api/student/lessons/{second.Id}/undo-cancel", null)).EnsureSuccessStatusCode();
        Assert.Equal(["2026-11-11", "2026-11-18"], Dates(await Lessons(id)));
        Assert.Equal(0, await Credits(id));
    }

    [Fact]
    public async Task Cancelling_the_last_fixed_lesson_never_rebooks_the_same_slot()
    {
        var (id, student) = await app.Student(credits: 1);
        await Ok(await Put(student, 3, "14:00"));
        var only = (await Lessons(id)).Single();
        var cancel = await Ok(await student.PostAsync($"/api/student/lessons/{only.Id}/cancel", null));
        Assert.Equal("2026-11-18", cancel["rebooked"]!["date"]!.GetValue<string>());
    }

    [Fact]
    public async Task Releasing_gives_movable_credits_back_and_leaves_the_rest_as_normal_bookings()
    {
        var (id, student) = await app.Student(credits: 3);
        await Ok(await Put(student, 3, "14:00")); // 11-11, 11-18, 11-25
        app.Clock.Advance(TimeSpan.FromHours(40));

        var r = await Ok(await student.DeleteAsync("/api/student/fixed?release=true"));
        Assert.Equal(2, r["released"]!.GetValue<int>());
        Assert.Equal(2, r["creditsLeft"]!.GetValue<int>());
        var left = Assert.Single(await Lessons(id));
        Assert.Equal(new DateOnly(2026, 11, 11), left.Date);
        Assert.False(left.Fixed);
        Assert.Null((await student.GetFromJsonAsync<JsonObject>("/api/me"))!["fixedSlot"]);
    }

    [Fact]
    public async Task Keeping_lessons_when_leaving_fixed_returns_nothing()
    {
        var (id, student) = await app.Student(credits: 2);
        await Ok(await Put(student, 3, "14:00"));
        var r = await Ok(await student.DeleteAsync("/api/student/fixed?release=false"));
        Assert.Equal(0, r["released"]!.GetValue<int>());
        Assert.All(await Lessons(id), l => Assert.False(l.Fixed));
        Assert.Equal(2, (await Lessons(id)).Count);
    }

    [Fact]
    public async Task Confirmed_payment_books_into_the_fixed_slot_and_undo_takes_those_lessons_back()
    {
        var (id, student) = await app.Student(credits: 1);
        await Ok(await Put(student, 3, "14:00")); // 11-11
        var paymentId = await app.Db(async db =>
        {
            var p = new Payment { StudentId = id, PackageSize = 4, Amount = 3200, ReceiptPath = "x.jpg", ContentType = "image/jpeg", UploadedAtUtc = app.Clock.GetUtcNow().UtcDateTime };
            db.Payments.Add(p);
            await db.SaveChangesAsync();
            return p.Id;
        });
        using var teacher = await app.Login();
        (await teacher.PostAsync($"/api/teacher/payments/{paymentId}/confirm", null)).EnsureSuccessStatusCode();
        Assert.Equal(["2026-11-11", "2026-11-18", "2026-11-25", "2026-12-02", "2026-12-09"], Dates(await Lessons(id)));
        Assert.Equal(0, await Credits(id));
        var alert = await app.Db(db => db.Alerts.SingleAsync(a => a.UserId == id && a.Kind == AlertKind.Payment));
        Assert.Contains("自動排在每週三 14:00（11-18 起，共 4 堂）", alert.Body);

        (await teacher.PostAsync($"/api/teacher/payments/{paymentId}/undo", null)).EnsureSuccessStatusCode();
        Assert.Equal(["2026-11-11"], Dates(await Lessons(id)));
        Assert.Equal(0, await Credits(id));
        var logSum = await app.Db(db => db.CreditLogs.Where(c => c.StudentId == id).SumAsync(c => c.Delta));
        Assert.Equal(-1, logSum); // the one 11-11 booking; every other movement balances out
    }
}
