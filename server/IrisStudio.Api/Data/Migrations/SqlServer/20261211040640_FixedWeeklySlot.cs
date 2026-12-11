using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace IrisStudio.Api.Data.Migrations.SqlServer
{
    /// <inheritdoc />
    public partial class FixedWeeklySlot : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateOnly>(
                name: "FixedSince",
                table: "Users",
                type: "date",
                nullable: true);

            migrationBuilder.AddColumn<TimeOnly>(
                name: "FixedTime",
                table: "Users",
                type: "time",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "FixedWeekday",
                table: "Users",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "Fixed",
                table: "Lessons",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<Guid>(
                name: "FromPaymentId",
                table: "Lessons",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "ReplacedById",
                table: "Lessons",
                type: "uniqueidentifier",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "FixedSince",
                table: "Users");

            migrationBuilder.DropColumn(
                name: "FixedTime",
                table: "Users");

            migrationBuilder.DropColumn(
                name: "FixedWeekday",
                table: "Users");

            migrationBuilder.DropColumn(
                name: "Fixed",
                table: "Lessons");

            migrationBuilder.DropColumn(
                name: "FromPaymentId",
                table: "Lessons");

            migrationBuilder.DropColumn(
                name: "ReplacedById",
                table: "Lessons");
        }
    }
}
