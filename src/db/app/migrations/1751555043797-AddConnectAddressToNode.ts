import { MigrationInterface, QueryRunner } from "typeorm";

export class AddConnectAddressToNode1751555043797 implements MigrationInterface {
  name = "AddConnectAddressToNode1751555043797";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "temporary_node" ("id" integer PRIMARY KEY AUTOINCREMENT NOT NULL, "did" text NOT NULL, "alias" text NOT NULL, "ssh_public_key" text NOT NULL, "node_id" text NOT NULL, "created_at" date NOT NULL DEFAULT (datetime('now')), "deleted" boolean NOT NULL DEFAULT (0), "external" boolean NOT NULL DEFAULT (0), "userId" integer, "connect_address" text, CONSTRAINT "UQ_e6523793483b172e422dc225ad9" UNIQUE ("node_id"), CONSTRAINT "FK_49e3f89e68914252136980d77ac" FOREIGN KEY ("userId") REFERENCES "user" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION)`,
    );
    await queryRunner.query(
      `INSERT INTO "temporary_node"("id", "did", "alias", "ssh_public_key", "node_id", "created_at", "deleted", "external", "userId") SELECT "id", "did", "alias", "ssh_public_key", "node_id", "created_at", "deleted", "external", "userId" FROM "node"`,
    );
    await queryRunner.query(`DROP TABLE "node"`);
    await queryRunner.query(`ALTER TABLE "temporary_node" RENAME TO "node"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "node" RENAME TO "temporary_node"`);
    await queryRunner.query(
      `CREATE TABLE "node" ("id" integer PRIMARY KEY AUTOINCREMENT NOT NULL, "did" text NOT NULL, "alias" text NOT NULL, "ssh_public_key" text NOT NULL, "node_id" text NOT NULL, "created_at" date NOT NULL DEFAULT (datetime('now')), "deleted" boolean NOT NULL DEFAULT (0), "external" boolean NOT NULL DEFAULT (0), "userId" integer, CONSTRAINT "UQ_e6523793483b172e422dc225ad9" UNIQUE ("node_id"), CONSTRAINT "FK_49e3f89e68914252136980d77ac" FOREIGN KEY ("userId") REFERENCES "user" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION)`,
    );
    await queryRunner.query(
      `INSERT INTO "node"("id", "did", "alias", "ssh_public_key", "node_id", "created_at", "deleted", "external", "userId") SELECT "id", "did", "alias", "ssh_public_key", "node_id", "created_at", "deleted", "external", "userId" FROM "temporary_node"`,
    );
    await queryRunner.query(`DROP TABLE "temporary_node"`);
  }
}
