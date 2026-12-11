using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace IrisStudio.Api.Data.Migrations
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
                type: "time without time zone",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "FixedWeekday",
                table: "Users",
                type: "integer",
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "Fixed",
                table: "Lessons",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<Guid>(
                name: "FromPaymentId",
                table: "Lessons",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "ReplacedById",
                table: "Lessons",
                type: "uuid",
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
