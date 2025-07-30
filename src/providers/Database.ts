import Config from "./Config.ts";
import { DataSource } from "typeorm"
import {Webhook} from "../entity/RepositoryWebhook.ts";
import {User} from "../entity/User.ts";
import {Node} from "../entity/Node.ts";
import {SeededRadicleRepository} from "../entity/SeededRadicleRepository.ts";
import {PinnedRadicleRepository} from "../entity/PinnedRadicleRepository.ts";

export const AppDataSource = new DataSource({
    type: "sqlite",
    database: Config.config().databaseStoragePath + "/garden_app.sqlite",
    entities: [
        Node,
        SeededRadicleRepository,
        PinnedRadicleRepository,
        User
    ],
    migrations: ['src/db/app/migrations/*{.ts,.js}'],
    migrationsTableName: "migrations",
});

export const WebhooksDataSource = new DataSource({
    type: "sqlite",
    database: Config.config().databaseStoragePath + "/webhooks.sqlite",
    entities: [
        Webhook,
    ],
    migrations: ['src/db/webhooks/migrations/*{.ts,.js}'],
    migrationsTableName: "migrations",
});


// export default async function dbInstance() {
//
//    await db.run(
//        "PRAGMA foreign_keys = ON"
//    );
//    await db.run(
//        `
//            CREATE TABLE IF NOT EXISTS github_app_installations
//            (
//                id         INTEGER PRIMARY KEY,
//                app_id     INTEGER,
//                client_id  INTEGER,
//                account_id INTEGER,
//                raw_json   TEXT,
//                FOREIGN KEY (account_id) REFERENCES github_accounts (id)
//            )
//        `);
//
//    await db.run(
//        `
//            CREATE TABLE IF NOT EXISTS github_accounts
//            (
//                login                     TEXT,
//                id                        INTEGER PRIMARY KEY,
//                node_id                   TEXT,
//                avatar_url                TEXT,
//                gravatar_id               TEXT,
//                url                       TEXT,
//                html_url                  TEXT,
//                followers_url             TEXT,
//                following_url             TEXT,
//                gists_url                 TEXT,
//                starred_url               TEXT,
//                subscriptions_url         TEXT,
//                organizations_url         TEXT,
//                repos_url                 TEXT,
//                events_url                TEXT,
//                received_events_url       TEXT,
//                type                      TEXT,
//                user_view_type            TEXT,
//                site_admin                BOOLEAN,
//                radicle_identity_id       INTEGER,
//                radicle_identity_verified BOOLEAN
//            )
//        `);
//    await db.run(
//        `
//            CREATE TABLE IF NOT EXISTS github_repositories
//            (
//                id                            INTEGER PRIMARY KEY AUTOINCREMENT,
//                github_id                     INTEGER,
//                github_name                   TEXT,
//                github_owner_login            TEXT,
//                github_owner_id               INTEGER,
//                github_html_url               TEXT,
//                github_git_url                TEXT,
//                github_ssh_url                TEXT,
//                github_default_branch         TEXT,
//                github_description            TEXT,
//                github_visibility             TEXT,
//                radicle_repository_id         TEXT,
//                radicle_mirroring_identity_id INTEGER,
//                is_stale                      BOOLEAN,
//                last_updated_at               TIMESTAMP,
//                FOREIGN KEY (radicle_mirroring_identity_id) REFERENCES nodes (id)
//            )
//        `);
//
//     await db.run(
//         `
//             CREATE TABLE IF NOT EXISTS external_nodes
//             (
//                 id             INTEGER PRIMARY KEY AUTOINCREMENT,
//                 did            TEXT,
//                 node_id        TEXT,
//                 ssh_public_key TEXT,
//                 alias          TEXT,
//                 user_id        INTEGER,
//                 deleted        BOOLEAN,
//                 FOREIGN KEY (user_id) REFERENCES users (id),
//                 UNIQUE (node_id, alias, deleted)
//             )
//         `);
//
//
//     await db.run(
//         `
//             CREATE TABLE IF NOT EXISTS seeded_repositories
//             (
//                 id            INTEGER PRIMARY KEY AUTOINCREMENT,
//                 repository_id TEXT,
//                 node_id       TEXT REFERENCES nodes (node_id),
//                 seeding       BOOLEAN,
//                 seeding_start TIMESTAMP,
//                 seeding_end   TIMESTAMP
//             )
//         `);
//     return db;
// }
