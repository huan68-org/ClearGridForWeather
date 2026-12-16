using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ClearGrid.API.Migrations
{
    /// <inheritdoc />
    public partial class AddUsersAndGridLogs : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "GridTrafficLogs",
                columns: table => new
                {
                    Id = table.Column<long>(type: "bigint", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    GridCellId = table.Column<int>(type: "int", nullable: false),
                    Timestamp = table.Column<DateTime>(type: "datetime2", nullable: false),
                    InterpolatedRain = table.Column<double>(type: "float", nullable: false),
                    FloodDepthMm = table.Column<double>(type: "float", nullable: false),
                    WtiiScore = table.Column<double>(type: "float", nullable: false),
                    AlertLevel = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Recommendation = table.Column<string>(type: "nvarchar(max)", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_GridTrafficLogs", x => x.Id);
                    table.ForeignKey(
                        name: "FK_GridTrafficLogs_GridCells_GridCellId",
                        column: x => x.GridCellId,
                        principalTable: "GridCells",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "Users",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    Username = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    PasswordHash = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    FullName = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Role = table.Column<string>(type: "nvarchar(max)", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Users", x => x.Id);
                });

            migrationBuilder.CreateIndex(
                name: "IX_GridTrafficLogs_GridCellId",
                table: "GridTrafficLogs",
                column: "GridCellId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "GridTrafficLogs");

            migrationBuilder.DropTable(
                name: "Users");
        }
    }
}
