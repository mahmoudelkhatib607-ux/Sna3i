using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace YedPro.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class Lot8_BeforeAfterMedia : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "MoreAfter",
                table: "PortfolioItems",
                type: "nvarchar(max)",
                nullable: false,
                defaultValue: "[]");

            migrationBuilder.AddColumn<string>(
                name: "MoreBefore",
                table: "PortfolioItems",
                type: "nvarchar(max)",
                nullable: false,
                defaultValue: "[]");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "MoreAfter",
                table: "PortfolioItems");

            migrationBuilder.DropColumn(
                name: "MoreBefore",
                table: "PortfolioItems");
        }
    }
}
