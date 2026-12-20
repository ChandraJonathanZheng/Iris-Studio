using IrisStudio.Api.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Microsoft.Extensions.DependencyInjection;

namespace IrisStudio.Api.Tests;

/// <summary>
/// Migration TrialStudentsToPrivate: 單堂課 is no longer sold, so students still on that class type become 一對一.
/// The factory's database is already migrated; stepping back to StudentPraise (its Down changes nothing) and up
/// again replays the data fix over rows written in the old state.
/// </summary>
public class ClassTypeMigrationTests(StudioFactory app) : IClassFixture<StudioFactory>
{
    [Fact]
    public async Task Trial_students_become_private_and_past_single_lessons_keep_their_label()
    {
        using var scope = app.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var migrator = db.GetService<IMigrator>();
        await migrator.MigrateAsync("StudentPraise");

        var trial = new User { Name = "舊單堂", Email = "old-trial@test.local", Status = UserStatus.Active, ClassType = LessonType.Trial };
        var group = new User { Name = "團體", Email = "group@test.local", Status = UserStatus.Active, ClassType = LessonType.Group };
        var pastLesson = new Lesson { Student = trial, Date = new DateOnly(2026, 11, 20), Time = new TimeOnly(10, 0), Type = LessonType.Trial, Status = LessonStatus.Attended };
        db.AddRange(trial, group, pastLesson);
        await db.SaveChangesAsync();

        await migrator.MigrateAsync();

        db.ChangeTracker.Clear();
        Assert.Equal(LessonType.Private, (await db.Users.SingleAsync(u => u.Id == trial.Id)).ClassType);
        Assert.Equal(LessonType.Group, (await db.Users.SingleAsync(u => u.Id == group.Id)).ClassType);
        Assert.Equal(LessonType.Trial, (await db.Lessons.SingleAsync(l => l.Id == pastLesson.Id)).Type);
        Assert.False(await db.Users.AnyAsync(u => u.ClassType == LessonType.Trial));
    }
}
