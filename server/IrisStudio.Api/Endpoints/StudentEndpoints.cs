using IrisStudio.Api.Contracts;
using IrisStudio.Api.Data;
using IrisStudio.Api.Infrastructure;
using IrisStudio.Api.Services;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace IrisStudio.Api.Endpoints;

public static class StudentEndpoints
{
    public static void MapSlotsAndStudent(this IEndpointRouteBuilder app)
    {
        // ---------- slots (any signed-in user) ----------
        var slots = app.MapGroup("/api/slots").RequireAuthorization().AddEndpointFilter<ActiveUserFilter>();

        // Days and slots are generated from Iris's 可預約時段 (AvailabilityService), minus anything already booked.
        slots.MapGet("/days", async (string from, int? count, AppDbContext db, StudioClock clock, AvailabilityService availability, CancellationToken ct) =>
        {
            if (!DateOnly.TryParseExact(from, "yyyy-MM-dd", out var start) || start > DateOnly.MaxValue.AddDays(-62)) return Problems.Of(400, "validation", "日期格式不正確。");
            var n = Math.Clamp(count ?? 15, 1, 62);
            var end = start.AddDays(n - 1);
            var av = await availability.GetAsync(ct);
            var booked = await db.Lessons.Where(l => l.Status == LessonStatus.Booked && l.Date >= start && l.Date <= end)
                .Select(l => new { l.Date, l.Time, l.DurationMinutes }).ToListAsync(ct);
            bool Taken(DateOnly d, TimeOnly t) => booked.Any(b => b.Date == d && AvailabilityService.Overlaps(t, av.Settings.LessonMinutes, b.Time, b.DurationMinutes, av.Settings.GapMinutes));
            var lastDay = clock.Today.AddDays(av.Settings.AdvanceDays);
            var days = Enumerable.Range(0, n).Select(i =>
            {
                var d = start.AddDays(i);
                if (d < clock.Today) return new DayDto(Map.D(d), "past");
                if (d > lastDay) return new DayDto(Map.D(d), "later");
                var times = av.SlotTimesFor(d);
                if (times.Count == 0) return new DayDto(Map.D(d), "closed");
                var open = times.Where(t => !clock.IsPast(d, t)).ToArray();
                if (open.Length == 0) return new DayDto(Map.D(d), "past");
                return new DayDto(Map.D(d), open.All(t => Taken(d, t)) ? "full" : "open");
            }).ToArray();
            return TypedResults.Ok(days);
        });

        // Students only see free/taken, never who booked (PRD §9 Q6).
        slots.MapGet("", async (string date, AppDbContext db, StudioClock clock, AvailabilityService availability, CancellationToken ct) =>
        {
            if (!DateOnly.TryParseExact(date, "yyyy-MM-dd", out var d)) return Problems.Of(400, "validation", "日期格式不正確。");
            var av = await availability.GetAsync(ct);
            if (d > clock.Today.AddDays(av.Settings.AdvanceDays)) return TypedResults.Ok(Array.Empty<SlotDto>());
            var booked = await db.Lessons.Where(l => l.Status == LessonStatus.Booked && l.Date == d).Select(l => new { l.Time, l.DurationMinutes }).ToListAsync(ct);
            return TypedResults.Ok(av.SlotTimesFor(d).Select(t => new SlotDto(Map.T(t),
                clock.IsPast(d, t) ? "past"
                : booked.Any(b => AvailabilityService.Overlaps(t, av.Settings.LessonMinutes, b.Time, b.DurationMinutes, av.Settings.GapMinutes)) ? "full"
                : "free")).ToArray());
        });

        // ---------- student ----------
        var s = app.MapGroup("/api/student").RequireAuthorization("Student").AddEndpointFilter<StudioMutationFilter>().AddEndpointFilter<ActiveStudentFilter>();

        s.MapGet("/lessons", async (string from, string to, HttpContext http, AppDbContext db, IOptions<StudioOptions> o, CancellationToken ct) =>
        {
            var id = http.User.UserId();
            if (!DateOnly.TryParse(from, out var f) || !DateOnly.TryParse(to, out var t)) return Problems.Of(400, "validation", "日期格式不正確。");
            var lessons = await db.Lessons.AsNoTracking().Include(l => l.Student).Where(l => l.StudentId == id && l.Date >= f && l.Date <= t)
                .OrderBy(l => l.Date).ThenBy(l => l.Time).ToListAsync(ct);
            var ids = lessons.Select(l => l.Id).ToList();
            var open = await db.ChangeRequests.AsNoTracking().Where(c => ids.Contains(c.LessonId) && c.Status == ChangeStatus.Open).ToListAsync(ct);
            return TypedResults.Ok(lessons.Select(l => Map.Lesson(l, o.Value.Room, open.FirstOrDefault(c => c.LessonId == l.Id))).ToArray());
        });

        s.MapPost("/lessons/{id:guid}/reports", async (Guid id, ReasonRequest r, HttpContext http, BookingService booking, CancellationToken ct) =>
        {
            var report = await booking.ReportAsync(http.User.UserId(), id, r.Reason, ct);
            return Results.Created($"/api/student/reports/{report.Id}", new { report.Id });
        }).AddEndpointFilter<IdempotencyFilter>();
        s.MapPost("/reports/{id:guid}/withdraw", async (Guid id, HttpContext http, BookingService booking, CancellationToken ct) =>
        {
            await booking.WithdrawReportAsync(http.User.UserId(), id, ct);
            return Results.NoContent();
        });
        s.MapGet("/fees", async (HttpContext http, AppDbContext db, CancellationToken ct) =>
        {
            var studentId = http.User.UserId();
            return Results.Ok(await db.CancellationFees.AsNoTracking().Where(f => f.StudentId == studentId && f.Status != FeeStatus.Paid)
                .Select(f => new FeeDto(f.Id, f.LessonId, f.Amount, f.Status.ToString(), f.PaymentId)).ToArrayAsync(ct));
        });

        s.MapPost("/lessons", async (BookRequest r, HttpContext http, BookingService booking, AppDbContext db, IOptions<StudioOptions> o, CancellationToken ct) =>
        {
            if (!Map.TryParseSlot(r.Date, r.Time, out var d, out var t)) return Problems.Of(400, "validation", "日期或時間格式不正確。");
            var id = http.User.UserId();
            var lesson = await booking.BookAsync(id, d, t, byTeacher: false, ct);
            var left = await db.Users.Where(u => u.Id == id).Select(u => u.Credits).FirstAsync(ct);
            lesson.Student = await db.Users.FirstAsync(u => u.Id == id, ct);
            return Results.Created($"/api/student/lessons/{lesson.Id}", new BookResultDto(Map.Lesson(lesson, o.Value.Room, null), left));
        }).AddEndpointFilter<IdempotencyFilter>();

        s.MapPost("/lessons/{id:guid}/cancel", async (Guid id, HttpContext http, BookingService booking, StudioClock clock, IOptions<StudioOptions> o, CancellationToken ct) =>
        {
            var (refunded, left, rebooked) = await booking.CancelAsync(id, http.User.UserId(), ct);
            return TypedResults.Ok(new CancelResultDto(refunded, left, clock.UtcNow.Add(o.Value.UndoWindow),
                rebooked is null ? null : new NextLessonDto(Map.D(rebooked.Date), Map.T(rebooked.Time))));
        });

        // ---------- 固定時間 (fixed weekly slot) ----------
        s.MapGet("/fixed/options", async (HttpContext http, BookingService booking, CancellationToken ct) =>
            TypedResults.Ok(await booking.FixedOptionsAsync(http.User.UserId(), ct)));

        s.MapPost("/fixed/preview", async (FixedRequest r, HttpContext http, BookingService booking, CancellationToken ct) =>
        {
            if (r.Weekday is < 0 or > 6 || !TimeOnly.TryParseExact(r.Time, "HH:mm", out var t)) return Problems.Of(400, "validation", "請選擇星期和時間");
            return Results.Ok(await booking.FixedPreviewAsync(http.User.UserId(), r.Weekday, t, ct));
        });

        s.MapPut("/fixed", async (FixedRequest r, HttpContext http, BookingService booking, CancellationToken ct) =>
        {
            if (r.Weekday is < 0 or > 6 || !TimeOnly.TryParseExact(r.Time, "HH:mm", out var t)) return Problems.Of(400, "validation", "請選擇星期和時間");
            return Results.Ok(await booking.SetFixedAsync(http.User.UserId(), r.Weekday, t, ct));
        }).AddEndpointFilter<IdempotencyFilter>();

        s.MapDelete("/fixed", async (bool? release, HttpContext http, BookingService booking, CancellationToken ct) =>
            TypedResults.Ok(await booking.ClearFixedAsync(http.User.UserId(), release == true, ct)));

        s.MapPost("/lessons/{id:guid}/undo-cancel", async (Guid id, HttpContext http, BookingService booking, CancellationToken ct) =>
        {
            await booking.UndoCancelAsync(id, http.User.UserId(), ct);
            return Results.NoContent();
        });

        s.MapPost("/lessons/{id:guid}/change-requests", async (Guid id, MoveRequest r, HttpContext http, BookingService booking, CancellationToken ct) =>
        {
            if (!Map.TryParseSlot(r.Date, r.Time, out var d, out var t)) return Problems.Of(400, "validation", "日期或時間格式不正確。");
            var c = await booking.AskMoveAsync(http.User.UserId(), id, d, t, r.Reason, ct);
            return Results.Created($"/api/student/change-requests/{c.Id}", new { c.Id });
        });

        s.MapPost("/change-requests/{id:guid}/withdraw", async (Guid id, HttpContext http, AppDbContext db, CancellationToken ct) =>
        {
            var me = http.User.UserId();
            var n = await db.ChangeRequests.Where(c => c.Id == id && c.Status == ChangeStatus.Open && c.ProposedBy == ChangeBy.Student && c.Lesson.StudentId == me)
                .ExecuteUpdateAsync(x => x.SetProperty(c => c.Status, ChangeStatus.Withdrawn), ct);
            return n == 0 ? Problems.Of(404, "not_found", "找不到申請。") : Results.NoContent();
        });

        // answer to Iris's proposal (老師提議改時間)
        s.MapPost("/change-requests/{id:guid}/accept", async (Guid id, HttpContext http, BookingService b, CancellationToken ct) => { await b.AnswerProposalAsync(http.User.UserId(), id, true, ct); return Results.NoContent(); });
        s.MapPost("/change-requests/{id:guid}/decline", async (Guid id, HttpContext http, BookingService b, CancellationToken ct) => { await b.AnswerProposalAsync(http.User.UserId(), id, false, ct); return Results.NoContent(); });

        s.MapGet("/alerts", async (HttpContext http, AlertService alerts, CancellationToken ct) =>
            TypedResults.Ok((await alerts.Visible(http.User.UserId()).AsNoTracking().OrderByDescending(a => a.CreatedAtUtc).Take(100).ToListAsync(ct)).Select(Map.Alert).ToArray()));

        s.MapPost("/alerts/read", async (ReadRequest r, HttpContext http, AppDbContext db, CancellationToken ct) =>
        {
            var me = http.User.UserId();
            if (r.Ids is null || r.Ids.Length > 100) return Problems.Of(400, "validation", "通知資料不正確。");
            await db.Alerts.Where(a => a.UserId == me && r.Ids.Contains(a.Id)).ExecuteUpdateAsync(x => x.SetProperty(a => a.Read, r.Read), ct);
            return Results.NoContent();
        });

        s.MapPut("/profile", async (ProfileRequest r, HttpContext http, AppDbContext db, AccountTokens tokens, CancellationToken ct) =>
        {
            // Only safe fields. Credits, status, grade and role can never be set here (mass assignment).
            var u = await db.Users.FirstAsync(x => x.Id == http.User.UserId(), ct);
            if (r.Name is { } n) { if (string.IsNullOrWhiteSpace(n) || n.Trim().Length > 80) return Problems.Of(400, "validation", "姓名不能是空的。"); u.Name = n.Trim(); }
            if (r.Email is not null)
            {
                var e = r.Email.Trim().ToLowerInvariant();
                if (e.Length > 200 || (e.Length > 0 && !Input.IsEmail(e))) return Problems.Of(400, "validation", "請填寫正確的 Email。");
                if (e.Length == 0 && u.PasswordHash is not null) return Problems.Of(400, "validation", "Email 登入帳號需要保留 Email。");
                if (e.Length > 0 && await db.Users.AnyAsync(x => x.Email == e && x.Id != u.Id, ct)) return Problems.Of(409, "email_taken", "這個 Email 已經被使用。");
                var changed = (e.Length == 0 ? null : e) != u.Email;
                u.Email = e.Length == 0 ? null : e;
                // a new address must be confirmed again (older verification links stop working: they name the old address)
                if (changed) { u.EmailVerified = false; await tokens.SendVerificationAsync(u, ct); }
            }
            if (r.Phone?.Trim().Length > 30 || r.LineId?.Trim().Length > 80 || r.VoiceType?.Trim().Length > 80 || r.Goal?.Trim().Length > 300)
                return Problems.Of(400, "validation", "個人資料超過長度限制。");
            if (r.Phone is not null) u.Phone = r.Phone.Trim();
            if (r.LineId is not null) u.LineId = r.LineId.Trim();
            if (r.VoiceType is not null) u.VoiceType = r.VoiceType.Trim();
            if (r.Goal is not null) u.Goal = r.Goal.Trim()[..Math.Min(300, r.Goal.Trim().Length)];
            await db.SaveChangesAsync(ct);
            return Results.Ok(new { u.Id });
        });

        s.MapGet("/payments", async (HttpContext http, AppDbContext db, CancellationToken ct) =>
        {
            var me = http.User.UserId();
            var list = await db.Payments.AsNoTracking().Include(p => p.Student).Where(p => p.StudentId == me).OrderByDescending(p => p.UploadedAtUtc).ToListAsync(ct);
            return TypedResults.Ok(list.Select(Map.Payment).ToArray());
        });

        s.MapPost("/payments", async (IFormCollection form, HttpContext http, AppDbContext db, IOptions<StudioOptions> o, ReceiptStorage receipts, StudioClock clock, AlertService alerts, CancellationToken ct) =>
        {
            var me = http.User.UserId();
            var u = await db.Users.FirstAsync(x => x.Id == me, ct);
            // Buy any time (decided 8 Nov): credits are simply added on confirmation.
            // Still one receipt waiting at a time, so a double upload can't make the student pay twice.
            if (await db.Payments.AnyAsync(p => p.StudentId == me && p.Status == PaymentStatus.Pending, ct)) return Problems.Of(409, "pending_exists", "已經有一張收據在等老師確認。");
            if (!int.TryParse(form["packageSize"], out var size) || o.Value.Packages.FirstOrDefault(p => p.Size == size) is not { } pkg) return Problems.Of(400, "validation", "請選擇方案。");
            if (pkg.Trial && (!u.ConsultationCompleted || await db.Payments.AnyAsync(p => p.StudentId == me && p.IsTrial && p.Status != PaymentStatus.Rejected, ct)))
                return Problems.Of(409, "trial_not_available", "單堂課限已完成諮詢或面談的學生購買一次。");
            var file = form.Files["receipt"];
            if (file is null || file.Length == 0) return Problems.Of(400, "validation", "請上傳收據圖片。");
            if (file.Length > ImageService.MaxBytes) return Problems.Of(400, "too_large", "圖片不能超過 5 MB。");

            await using var mem = new MemoryStream();
            await file.CopyToAsync(mem, ct);
            var type = await ImageService.DetectAsync(mem, ct);
            if (type is null) return Problems.Of(400, "bad_image", "只接受 JPG、PNG 或 WEBP 圖片。");
            var lqip = await ImageService.MakeLqipAsync(mem, ct);

            var name = await receipts.SaveAsync(mem.ToArray(), type, ct);

            var note = form["note"].ToString().Trim();
            var p = new Payment { UploadedAtUtc = clock.UtcNow, StudentId = me, PackageSize = pkg.Size, Amount = pkg.Price, IsTrial = pkg.Trial, ReceiptPath = name, ContentType = type, Lqip = lqip, Note = note.Length == 0 ? null : note[..Math.Min(200, note.Length)] };
            var fees = await db.CancellationFees.Where(f => f.StudentId == me && f.Status == FeeStatus.Unpaid).ToListAsync(ct);
            p.FeeAmount = fees.Sum(f => f.Amount);
            p.FeeIds = string.Join(',', fees.Select(f => f.Id));
            p.Amount += p.FeeAmount;
            foreach (var fee in fees) { fee.PaymentId = p.Id; fee.Status = FeeStatus.Billed; }
            db.Payments.Add(p);
            Dictionary<string, string> Receipt() => new()
            {
                ["studentName"] = u.Name, ["packageName"] = EmailFormat.Package(p), ["amount"] = EmailFormat.Money(p.Amount), ["uploadedAt"] = EmailFormat.Local(clock.LocalNow),
            };
            await alerts.EmailAsync(u, "receipt-uploaded", Receipt(), $"receipt:{p.Id}", delay: false, ct: ct);
            await alerts.EmailTeacherAsync("teacher-payment-pending", Receipt(), $"teacher-receipt:{p.Id}", ct);
            await db.SaveChangesAsync(ct);
            p.Student = u;
            return Results.Created($"/api/receipts/{p.Id}", Map.Payment(p));
        }).AddEndpointFilter<IdempotencyFilter>().DisableAntiforgery().RequireRateLimiting("uploads");

        // Receipt images: only the uploader or Iris (bank details are private).
        app.MapGet("/api/receipts/{id:guid}", async (Guid id, HttpContext http, AppDbContext db, ReceiptStorage receipts, CancellationToken ct) =>
        {
            var p = await db.Payments.AsNoTracking().FirstOrDefaultAsync(x => x.Id == id, ct);
            var me = http.User.UserId();
            if (p is null || (!http.User.IsInRole("Teacher") && p.StudentId != me)) return Results.NotFound();
            var path = receipts.PathFor(p.ReceiptPath);
            http.Response.Headers.CacheControl = "private, max-age=3600";
            return File.Exists(path) ? Results.File(path, p.ContentType) : Results.NotFound();
        }).RequireAuthorization().AddEndpointFilter<ActiveUserFilter>();
    }
}
