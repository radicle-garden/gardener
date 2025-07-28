import { MigrationInterface, QueryRunner } from "typeorm";

export class Init1751554834368 implements MigrationInterface {
  name = "Init1751554834368";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "user" ("id" integer PRIMARY KEY AUTOINCREMENT NOT NULL, "email" text NOT NULL, "email_verified" boolean NOT NULL DEFAULT (0), "password_hash" text NOT NULL, "created_at" date NOT NULL DEFAULT (datetime('now')), "github_account_id" integer, "deleted" boolean NOT NULL DEFAULT (0), "handle" text NOT NULL, "description" text, "avatar_img" text, "banner_img" text, CONSTRAINT "UQ_e12875dfb3b1d92d7d7c5377e22" UNIQUE ("email"), CONSTRAINT "UQ_53197e5dba5dbaf94d29c8edbd3" UNIQUE ("handle"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "seeded_radicle_repository" ("id" integer PRIMARY KEY AUTOINCREMENT NOT NULL, "repository_id" text NOT NULL, "seeding" boolean NOT NULL, "seeding_start" date NOT NULL, "seeding_end" date, "nodeId" integer)`,
    );
    await queryRunner.query(
      `CREATE TABLE "pinned_radicle_repository" ("id" integer PRIMARY KEY AUTOINCREMENT NOT NULL, "repository_id" text NOT NULL, "nodeId" integer)`,
    );
    await queryRunner.query(
      `CREATE TABLE "node" ("id" integer PRIMARY KEY AUTOINCREMENT NOT NULL, "did" text NOT NULL, "alias" text NOT NULL, "ssh_public_key" text NOT NULL, "node_id" text NOT NULL, "created_at" date NOT NULL DEFAULT (datetime('now')), "deleted" boolean NOT NULL DEFAULT (0), "external" boolean NOT NULL DEFAULT (0), "userId" integer, CONSTRAINT "UQ_e6523793483b172e422dc225ad9" UNIQUE ("node_id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "temporary_seeded_radicle_repository" ("id" integer PRIMARY KEY AUTOINCREMENT NOT NULL, "repository_id" text NOT NULL, "seeding" boolean NOT NULL, "seeding_start" date NOT NULL, "seeding_end" date, "nodeId" integer, CONSTRAINT "FK_37c0dd7fef00fd1bb1c77c396a3" FOREIGN KEY ("nodeId") REFERENCES "node" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION)`,
    );
    await queryRunner.query(
      `INSERT INTO "temporary_seeded_radicle_repository"("id", "repository_id", "seeding", "seeding_start", "seeding_end", "nodeId") SELECT "id", "repository_id", "seeding", "seeding_start", "seeding_end", "nodeId" FROM "seeded_radicle_repository"`,
    );
    await queryRunner.query(`DROP TABLE "seeded_radicle_repository"`);
    await queryRunner.query(
      `ALTER TABLE "temporary_seeded_radicle_repository" RENAME TO "seeded_radicle_repository"`,
    );
    await queryRunner.query(
      `CREATE TABLE "temporary_pinned_radicle_repository" ("id" integer PRIMARY KEY AUTOINCREMENT NOT NULL, "repository_id" text NOT NULL, "nodeId" integer, CONSTRAINT "FK_0435f68107292745489df176b46" FOREIGN KEY ("nodeId") REFERENCES "node" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION)`,
    );
    await queryRunner.query(
      `INSERT INTO "temporary_pinned_radicle_repository"("id", "repository_id", "nodeId") SELECT "id", "repository_id", "nodeId" FROM "pinned_radicle_repository"`,
    );
    await queryRunner.query(`DROP TABLE "pinned_radicle_repository"`);
    await queryRunner.query(
      `ALTER TABLE "temporary_pinned_radicle_repository" RENAME TO "pinned_radicle_repository"`,
    );
    await queryRunner.query(
      `CREATE TABLE "temporary_node" ("id" integer PRIMARY KEY AUTOINCREMENT NOT NULL, "did" text NOT NULL, "alias" text NOT NULL, "ssh_public_key" text NOT NULL, "node_id" text NOT NULL, "created_at" date NOT NULL DEFAULT (datetime('now')), "deleted" boolean NOT NULL DEFAULT (0), "external" boolean NOT NULL DEFAULT (0), "userId" integer, CONSTRAINT "UQ_e6523793483b172e422dc225ad9" UNIQUE ("node_id"), CONSTRAINT "FK_49e3f89e68914252136980d77ac" FOREIGN KEY ("userId") REFERENCES "user" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION)`,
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
      `CREATE TABLE "node" ("id" integer PRIMARY KEY AUTOINCREMENT NOT NULL, "did" text NOT NULL, "alias" text NOT NULL, "ssh_public_key" text NOT NULL, "node_id" text NOT NULL, "created_at" date NOT NULL DEFAULT (datetime('now')), "deleted" boolean NOT NULL DEFAULT (0), "external" boolean NOT NULL DEFAULT (0), "userId" integer, CONSTRAINT "UQ_e6523793483b172e422dc225ad9" UNIQUE ("node_id"))`,
    );
    await queryRunner.query(
      `INSERT INTO "node"("id", "did", "alias", "ssh_public_key", "node_id", "created_at", "deleted", "external", "userId") SELECT "id", "did", "alias", "ssh_public_key", "node_id", "created_at", "deleted", "external", "userId" FROM "temporary_node"`,
    );
    await queryRunner.query(`DROP TABLE "temporary_node"`);
    await queryRunner.query(
      `ALTER TABLE "pinned_radicle_repository" RENAME TO "temporary_pinned_radicle_repository"`,
    );
    await queryRunner.query(
      `CREATE TABLE "pinned_radicle_repository" ("id" integer PRIMARY KEY AUTOINCREMENT NOT NULL, "repository_id" text NOT NULL, "nodeId" integer)`,
    );
    await queryRunner.query(
      `INSERT INTO "pinned_radicle_repository"("id", "repository_id", "nodeId") SELECT "id", "repository_id", "nodeId" FROM "temporary_pinned_radicle_repository"`,
    );
    await queryRunner.query(`DROP TABLE "temporary_pinned_radicle_repository"`);
    await queryRunner.query(
      `ALTER TABLE "seeded_radicle_repository" RENAME TO "temporary_seeded_radicle_repository"`,
    );
    await queryRunner.query(
      `CREATE TABLE "seeded_radicle_repository" ("id" integer PRIMARY KEY AUTOINCREMENT NOT NULL, "repository_id" text NOT NULL, "seeding" boolean NOT NULL, "seeding_start" date NOT NULL, "seeding_end" date, "nodeId" integer)`,
    );
    await queryRunner.query(
      `INSERT INTO "seeded_radicle_repository"("id", "repository_id", "seeding", "seeding_start", "seeding_end", "nodeId") SELECT "id", "repository_id", "seeding", "seeding_start", "seeding_end", "nodeId" FROM "temporary_seeded_radicle_repository"`,
    );
    await queryRunner.query(`DROP TABLE "temporary_seeded_radicle_repository"`);
    await queryRunner.query(`DROP TABLE "node"`);
    await queryRunner.query(`DROP TABLE "pinned_radicle_repository"`);
    await queryRunner.query(`DROP TABLE "seeded_radicle_repository"`);
    await queryRunner.query(`DROP TABLE "user"`);
  }
}
