import { MigrationInterface, QueryRunner } from "typeorm";

export class AddWebhooks1753458839114 implements MigrationInterface {
    name = 'AddWebhooks1753458839114'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "webhook" ("id" integer PRIMARY KEY AUTOINCREMENT NOT NULL, "repo_id" text NOT NULL, "url" text NOT NULL, "content_type" text, "secret" text, "triggers" text, "created_at" date NOT NULL DEFAULT (datetime('now')), "deleted" boolean NOT NULL DEFAULT (0))`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE "webhook"`);
    }

}
