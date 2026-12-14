using IrisStudio.Api.Data;
using IrisStudio.Api.Services;

namespace IrisStudio.Api.Contracts;

// JSON shapes the API sends/receives (camelCase). Mirrors client/src/lib/types.ts.
// Entities are never serialized directly: that would leak PasswordHash and allow mass assignment.

public record MeDto(Guid Id, string Name, string Role, string Status, string? Email, string? Phone, string? LineId, bool LineLinked,
    string? VoiceType, string? Goal, string? Grade, string? AvatarUrl, int Credits, int Booked, int Attended, int PackageSize, int UnreadAlerts,
    string ClassType, bool TrialAvailable, bool EmailVerified, bool EmailUpdates, bool EmailReminders, FixedSlotDto? FixedSlot = null,
    string? Praise = null, DateTime? PraiseAt = null);
/// <summary>固定時間: Weekday 0 = Sunday, like JavaScript.</summary>
public record FixedSlotDto(int Weekday, string Time, string Since);

public record ChangeInfoDto(Guid Id, string ToDate, string ToTime, string Reason, string By);
public record LessonDto(Guid Id, string Date, string Time, string Status, string Type, int Minutes, string Room, Guid StudentId, string StudentName, ChangeInfoDto? Change, bool CancelledByReport, ReportInfoDto? Report,
    string? NoteKind = null, bool Fixed = false);
/// <summary>課堂筆記 (teacher-only). Text → Html; Image → ImageUrl (+ blurred Lqip while it loads).</summary>
public record LessonNoteDto(Guid LessonId, Guid StudentId, string Kind, string? Html, string? ImageUrl, string? FileName, string? Lqip, int? Width, int? Height, DateTime UpdatedAt);
public record DayDto(string Date, string State);
public record SlotDto(string Time, string State);
public record AlertDto(Guid Id, string Kind, string Title, string Body, DateTime CreatedAt, bool Read);
public record PaymentDto(Guid Id, Guid StudentId, string StudentName, int PackageSize, int Amount, string Status, DateTime UploadedAt,
    string? Note, string? RejectReason, string ReceiptUrl, string? Lqip, bool Trial, int FeeAmount, int PackageAmount);
public record NextLessonDto(string Date, string Time);
public record StudentSummaryDto(Guid Id, string Name, string Status, string ClassType, int Credits, int Booked, NextLessonDto? NextLesson, bool PaymentPending, string? LineId, string? VoiceType);
public record StudentDetailDto(Guid Id, string Name, string Status, string ClassType, int Credits, int Booked, NextLessonDto? NextLesson, bool PaymentPending, string? LineId, string? VoiceType,
    string? Email, string? Phone, string? Grade, string? Goal, int Attended, int PackageSize, LessonDto[] Upcoming, LessonDto[] Past, PaymentDto[] Payments,
    string? RemindChannel, DateTime? LastRemindedAt, StudentConsentDto Consent, bool ConsultationCompleted,
    string? Praise = null, DateTime? PraiseAt = null);
public record RemindRequest(string Message);
public record RemindResult(Guid Id, string Channel);
public record ChangeRequestDto(Guid Id, Guid LessonId, Guid StudentId, string StudentName, string FromDate, string FromTime, string ToDate, string ToTime, string Reason, bool SlotFree, DateTime CreatedAt);
public record ApplicationDto(Guid Id, string Name, string? Email, DateTime CreatedAt);
public record RequestsDto(ChangeRequestDto[] Changes, ApplicationDto[] Applications, ProposalDto[] Proposals, LessonReportDto[] Reports);
/// <summary>A time change Iris proposed: open ones wait for the student, answered ones stay visible for 7 days.</summary>
public record ProposalDto(Guid Id, Guid LessonId, Guid StudentId, string StudentName, string FromDate, string FromTime, string ToDate, string ToTime,
    string Message, string Status, DateTime CreatedAt, DateTime? DecidedAt);
public record ProposeRequest(string Date, string Time, string? Message);
public record CountsDto(int Receipts, int ReceiptsAmount, int Changes, int Applications, int Consults, int Reports);
public record OverviewDto(LessonDto[] Today, CountsDto Counts, StudentSummaryDto[] OutOfQuota);
public record ConsultDto(Guid Id, string Name, string ContactType, string Contact, string PreferredTime, string Topic, DateTime CreatedAt, bool Contacted,
    string? ScheduledDate, string? ScheduledTime, string? ScheduleNote);
public record StudioDto(int LessonMinutes, int CancelHours, int MoveHours, PackageOption[] Packages, BankOption Bank, TeacherPublicDto Teacher, int ReportDays, int CancelFee);
/// <summary>What students may see about Iris. LineId only when she chose to show it.</summary>
public record TeacherPublicDto(string Name, string? AvatarUrl, string Status, string? StatusLabel, string? StatusMessage, string? LineId);
public record TeacherProfileDto(string Name, string? Email, bool EmailVerified, bool LineLinked, bool HasPassword, string? LineId, bool LineIdPublic,
    string? AvatarUrl, string Status, string? StatusLabel, string? StatusMessage);
public record TeacherProfileRequest(string Name, string? LineId, bool LineIdPublic, string Status, string? StatusLabel, string? StatusMessage);
public record ChangeEmailRequest(string Email, string Password);
public record BookResultDto(LessonDto Lesson, int CreditsLeft);
/// <summary>Rebooked: the 固定時間 lesson added at the end of the run because the cancelled one gave its credit back.</summary>
public record CancelResultDto(bool Refunded, int CreditsLeft, DateTime UndoUntil, NextLessonDto? Rebooked = null);

// 固定時間
public record FixedRequest(int Weekday, string Time);
public record FixedTimeDto(string Time, int FreeWeeks, int Weeks);
public record FixedDayDto(int Weekday, FixedTimeDto[] Times);
public record FixedSkipDto(string Date, string Reason);
public record FixedPreviewDto(NextLessonDto[] Lessons, FixedSkipDto[] Skipped, int Short, NextLessonDto[] Kept, int Credits);
public record FixedResultDto(int Booked, FixedSkipDto[] Skipped, int CreditsLeft, FixedSlotDto FixedSlot);
public record FixedReleaseDto(int Released, int CreditsLeft);
public record CreditsDto(int Credits);
public record CreditAdjustmentDto(int Credits, Guid Id, DateTime UndoUntil);

// requests
public record LoginRequest(string Email, string Password);
public record RegisterRequest(string Name, string Email, string? Phone, string Password, ConsentInput? Consents);
public record GuardianInput(string Name, string Relation, string Contact, bool Agreed);
public record ConsentInput(string Version, bool Terms, bool Media, bool Marketing, bool Minor, GuardianInput? Guardian);
public record ConsentStateDto(bool Granted, DateTime? At);
public record ConsentRecordDto(string Kind, bool Granted, string Version, DateTime At, string Source);
public record MyConsentsDto(ConsentStateDto Media, ConsentStateDto Marketing, bool Minor, string? GuardianName, ConsentRecordDto[] History);
public record StudentConsentDto(bool Media, DateTime? MediaAt, bool MediaWithdrawn, bool Marketing, bool Minor);
public record PrivacyRequestInput(string Name, string Contact, string Type, string? Detail);
public record PrivacyRequestDto(Guid Id, string Name, string Contact, string Type, string Detail, string Status, DateTime CreatedAt, DateTime DueAt, DateTime? HandledAt, string? Note);
public record NoteRequest(string Note);
public record BookRequest(string Date, string Time);
public record MoveRequest(string Date, string Time, string? Reason);
public record ReadRequest(Guid[] Ids, bool Read);
public record ProfileRequest(string? Name, string? Email, string? Phone, string? LineId, string? VoiceType, string? Goal);
public record ConsultRequest(string Name, string ContactType, string Contact, string PreferredTime, string? Topic);
public record MessageRequest(string? Message);
public record ReasonRequest(string? Reason);
public record ApproveReportRequest(bool WaiveFee);
public record ReportInfoDto(Guid Id, string Status, string? Reason, string? DeclineReason, bool FeeWaived, int FeeAmount);
public record LessonReportDto(Guid Id, Guid LessonId, Guid StudentId, string StudentName, string Date, string Time, int Minutes, string? Reason, string Status, DateTime CreatedAt);
public record FeeDto(Guid Id, Guid LessonId, int Amount, string Status, Guid? PaymentId);

/// <summary>Manual credit change. Reason is required by the UI (補課 / 贈送 / 修正錯誤 / 其他 + note) and kept in the audit log.</summary>
public record DeltaRequest(int Delta, string? Reason = null);
public record ContactedRequest(bool Contacted);
public record ScheduleConsultRequest(string Date, string Time, string? Note);
public record EmailOnlyRequest(string? Email);
public record TokenRequest(string? Token);
public record ResetPasswordRequest(string? Token, string? Password);
/// <summary>Email preferences. Account, security and payment emails can't be turned off.</summary>
public record NotificationPrefsDto(bool EmailUpdates, bool EmailReminders);
public record ClassTypeRequest(string ClassType);
public record ConsultationCompletedRequest(bool ConsultationCompleted);
public record GradeRequest(string? Grade);
/// <summary>給學生的鼓勵. Empty or null removes it.</summary>
public record PraiseRequest(string? Text);

public static class Map
{
    public static string D(DateOnly d) => d.ToString("yyyy-MM-dd");
    public static string T(TimeOnly t) => t.ToString("HH:mm");
    public static string Camel(this Enum e) { var s = e.ToString(); return char.ToLowerInvariant(s[0]) + s[1..]; }

    /// <param name="noteKind">teacher views only: "text" / "image" when the lesson has a 課堂筆記</param>
    public static LessonDto Lesson(Lesson l, string room, ChangeRequest? open, string? noteKind = null) => new(
        l.Id, D(l.Date), T(l.Time), l.Status.ToString(), l.Type.Camel(), l.DurationMinutes, room, l.StudentId, l.Student?.Name ?? "",
        open is null ? null : new ChangeInfoDto(open.Id, D(open.ToDate), T(open.ToTime), open.Reason, open.ProposedBy.Camel()), l.CancelledByReport,
        l.Reports.Where(r => r.Status != ReportStatus.Withdrawn).Select(r => new ReportInfoDto(r.Id, r.Status.ToString(), r.Reason, r.DeclineReason, r.FeeWaived, r.Fee?.Amount ?? 0)).FirstOrDefault(), noteKind, l.Fixed);

    public static PaymentDto Payment(Payment p) => new(p.Id, p.StudentId, p.Student?.Name ?? "", p.PackageSize, p.Amount, p.Status.ToString(),
        DateTime.SpecifyKind(p.UploadedAtUtc, DateTimeKind.Utc), p.Note, p.RejectReason, $"/api/receipts/{p.Id}", p.Lqip, p.IsTrial, p.FeeAmount, p.Amount - p.FeeAmount);

    public static ConsultDto Consult(Consult c) => new(c.Id, c.Name, c.ContactType, c.Contact, c.PreferredTime, c.Topic,
        DateTime.SpecifyKind(c.CreatedAtUtc, DateTimeKind.Utc), c.Contacted,
        c.ScheduledDate is { } d ? D(d) : null, c.ScheduledTime is { } t ? T(t) : null, c.ScheduleNote);
    public static AlertDto Alert(Alert a) => new(a.Id, a.Kind.Camel(), a.Title, a.Body, DateTime.SpecifyKind(a.CreatedAtUtc, DateTimeKind.Utc), a.Read);

    public static bool TryParseSlot(string date, string time, out DateOnly d, out TimeOnly t)
    {
        t = default;
        return DateOnly.TryParseExact(date, "yyyy-MM-dd", out d) & TimeOnly.TryParseExact(time, "HH:mm", out t);
    }
}

// ---------- 可預約時段 ----------
public record TimeRangeDto(string Start, string End);
public record BookingSettingsDto(int LessonMinutes, int GapMinutes, int AdvanceDays);
public record WeeklyDayDto(int Weekday, bool Enabled, TimeRangeDto[] Ranges);
public record DateOverrideDto(string Date, bool Closed, TimeRangeDto[] Ranges, string Note);
public record AvailabilityDto(BookingSettingsDto Settings, WeeklyDayDto[] Weekly, DateOverrideDto[] Overrides);
public record OverrideRequest(bool Closed, TimeRangeDto[]? Ranges, string? Note);

// ---------- 精彩片段 (Instagram Reels) ----------
public record ReelDto(Guid Id, string Url, string Shortcode, string ThumbnailUrl, string? Lqip, int SortOrder, DateTime UpdatedAt);
/// <summary>What the website needs: no ids of internal state, just what to draw.</summary>
public record PublicReelDto(Guid Id, string Url, string ThumbnailUrl, string? Lqip);
/// <summary>All visible reel ids, first card first.</summary>
public record ReelOrderRequest(Guid[]? Ids);
