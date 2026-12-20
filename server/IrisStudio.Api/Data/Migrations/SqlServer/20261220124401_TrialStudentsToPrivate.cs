using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace IrisStudio.Api.Data.Migrations.SqlServer
{
    /// <summary>
    /// 單堂課 is no longer sold: students still on that class type become 一對一 (Iris can switch them to 團體課).
    /// Past 單堂課 lessons and payments keep their label. Down changes nothing: which students were 單堂課 is not kept.
    /// </summary>
    public partial class TrialStudentsToPrivate : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("UPDATE [Users] SET [ClassType] = N'Private' WHERE [ClassType] = N'Trial';");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
        }
    }
}
