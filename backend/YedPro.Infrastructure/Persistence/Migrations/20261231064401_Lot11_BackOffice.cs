using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace YedPro.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class Lot11_BackOffice : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<bool>(
                name: "IsArchived",
                table: "Trades",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<string>(
                name: "NameAr",
                table: "Trades",
                type: "nvarchar(60)",
                maxLength: 60,
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "EndsAt",
                table: "Suspensions",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AlterColumn<Guid>(
                name: "ReporterId",
                table: "Reports",
                type: "uniqueidentifier",
                nullable: true,
                oldClrType: typeof(Guid),
                oldType: "uniqueidentifier");

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "SuspendedUntil",
                table: "AspNetUsers",
                type: "datetimeoffset",
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "FeaturedUntil",
                table: "ArtisanProfiles",
                type: "datetime2",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "BannedWords",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    Text = table.Column<string>(type: "nvarchar(60)", maxLength: 60, nullable: false),
                    Plain = table.Column<string>(type: "nvarchar(60)", maxLength: 60, nullable: false),
                    Kind = table.Column<int>(type: "int", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_BannedWords", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "Broadcasts",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    AdminId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Title = table.Column<string>(type: "nvarchar(80)", maxLength: 80, nullable: false),
                    Body = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: false),
                    TitleAr = table.Column<string>(type: "nvarchar(80)", maxLength: 80, nullable: true),
                    BodyAr = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    Role = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: true),
                    TradeId = table.Column<int>(type: "int", nullable: true),
                    Governorate = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: true),
                    Recipients = table.Column<int>(type: "int", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Broadcasts", x => x.Id);
                    table.ForeignKey(
                        name: "FK_Broadcasts_AspNetUsers_AdminId",
                        column: x => x.AdminId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id");
                    table.ForeignKey(
                        name: "FK_Broadcasts_Trades_TradeId",
                        column: x => x.TradeId,
                        principalTable: "Trades",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.SetNull);
                });

            migrationBuilder.CreateTable(
                name: "ListingCategories",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false),
                    Name = table.Column<string>(type: "nvarchar(60)", maxLength: 60, nullable: false),
                    NameAr = table.Column<string>(type: "nvarchar(60)", maxLength: 60, nullable: true),
                    Icon = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    IsArchived = table.Column<bool>(type: "bit", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ListingCategories", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "SupportRequests",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    ContactName = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    ContactEmail = table.Column<string>(type: "nvarchar(256)", maxLength: 256, nullable: false),
                    Topic = table.Column<int>(type: "int", nullable: false),
                    Status = table.Column<int>(type: "int", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_SupportRequests", x => x.Id);
                    table.ForeignKey(
                        name: "FK_SupportRequests_AspNetUsers_UserId",
                        column: x => x.UserId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "SupportMessages",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    RequestId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    AuthorId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    FromStaff = table.Column<bool>(type: "bit", nullable: false),
                    Body = table.Column<string>(type: "nvarchar(2000)", maxLength: 2000, nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_SupportMessages", x => x.Id);
                    table.ForeignKey(
                        name: "FK_SupportMessages_AspNetUsers_AuthorId",
                        column: x => x.AuthorId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id");
                    table.ForeignKey(
                        name: "FK_SupportMessages_SupportRequests_RequestId",
                        column: x => x.RequestId,
                        principalTable: "SupportRequests",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_Listings_Category",
                table: "Listings",
                column: "Category");

            migrationBuilder.CreateIndex(
                name: "IX_BannedWords_Plain",
                table: "BannedWords",
                column: "Plain",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_Broadcasts_AdminId",
                table: "Broadcasts",
                column: "AdminId");

            migrationBuilder.CreateIndex(
                name: "IX_Broadcasts_CreatedAt",
                table: "Broadcasts",
                column: "CreatedAt");

            migrationBuilder.CreateIndex(
                name: "IX_Broadcasts_TradeId",
                table: "Broadcasts",
                column: "TradeId");

            migrationBuilder.CreateIndex(
                name: "IX_ListingCategories_Name",
                table: "ListingCategories",
                column: "Name",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_SupportMessages_AuthorId",
                table: "SupportMessages",
                column: "AuthorId");

            migrationBuilder.CreateIndex(
                name: "IX_SupportMessages_RequestId",
                table: "SupportMessages",
                column: "RequestId");

            migrationBuilder.CreateIndex(
                name: "IX_SupportRequests_Status_UpdatedAt",
                table: "SupportRequests",
                columns: new[] { "Status", "UpdatedAt" });

            migrationBuilder.CreateIndex(
                name: "IX_SupportRequests_UserId_UpdatedAt",
                table: "SupportRequests",
                columns: new[] { "UserId", "UpdatedAt" });
            // Rayons livrés avec l'application : mêmes numéros qu'avant, les annonces existantes ne changent pas.
            migrationBuilder.Sql("""
                INSERT INTO ListingCategories (Id, Name, Icon, IsArchived) VALUES
                (0, N'Outils et machines', N'toolbox', 0), (1, N'Matériaux de construction', N'layers', 0),
                (2, N'Carrelage et faïence', N'grid', 0), (3, N'Peinture et enduits', N'brush', 0),
                (4, N'Plomberie et sanitaires', N'drop', 0), (5, N'Électricité et éclairage', N'bulb', 0),
                (6, N'Bois et panneaux', N'tree', 0), (7, N'Portes et fenêtres', N'window', 0),
                (8, N'Fer forgé et métal', N'fire', 0), (9, N'Meubles et créations d’artisans', N'couch', 0),
                (10, N'Matériel de chantier', N'truck', 0), (11, N'Autres', N'box', 0);
                """);

            // Liste de départ, courte ; Plain = PlainWords.Of(Text). 0 = insulte, 1 = arnaque.
            migrationBuilder.Sql("""
                INSERT INTO BannedWords (Text, Plain, Kind, CreatedAt) VALUES
                (N'connard', N'connard', 0, SYSUTCDATETIME()), (N'salaud', N'salaud', 0, SYSUTCDATETIME()),
                (N'imbécile', N'imbecile', 0, SYSUTCDATETIME()), (N'voleur', N'voleur', 0, SYSUTCDATETIME()),
                (N'سارق', N'سارق', 0, SYSUTCDATETIME()), (N'حمار', N'حمار', 0, SYSUTCDATETIME()),
                (N'Western Union', N'western union', 1, SYSUTCDATETIME()), (N'MoneyGram', N'moneygram', 1, SYSUTCDATETIME()),
                (N'argent facile', N'argent facile', 1, SYSUTCDATETIME()), (N'code de carte', N'code de carte', 1, SYSUTCDATETIME()),
                (N'vous avez gagné', N'vous avez gagne', 1, SYSUTCDATETIME()), (N'ربح سريع', N'ربح سريع', 1, SYSUTCDATETIME());
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "BannedWords");

            migrationBuilder.DropTable(
                name: "Broadcasts");

            migrationBuilder.DropTable(
                name: "ListingCategories");

            migrationBuilder.DropTable(
                name: "SupportMessages");

            migrationBuilder.DropTable(
                name: "SupportRequests");

            migrationBuilder.DropIndex(
                name: "IX_Listings_Category",
                table: "Listings");

            migrationBuilder.DropColumn(
                name: "IsArchived",
                table: "Trades");

            migrationBuilder.DropColumn(
                name: "NameAr",
                table: "Trades");

            migrationBuilder.DropColumn(
                name: "EndsAt",
                table: "Suspensions");

            migrationBuilder.DropColumn(
                name: "SuspendedUntil",
                table: "AspNetUsers");

            migrationBuilder.DropColumn(
                name: "FeaturedUntil",
                table: "ArtisanProfiles");

            migrationBuilder.Sql("DELETE FROM Reports WHERE ReporterId IS NULL");

            migrationBuilder.AlterColumn<Guid>(
                name: "ReporterId",
                table: "Reports",
                type: "uniqueidentifier",
                nullable: false,
                defaultValue: new Guid("00000000-0000-0000-0000-000000000000"),
                oldClrType: typeof(Guid),
                oldType: "uniqueidentifier",
                oldNullable: true);
        }
    }
}
