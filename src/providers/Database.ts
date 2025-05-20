import {open} from 'sqlite';
import sqlite3 from "sqlite3";
import {Database} from 'sqlite';
import Config from "./Config.ts";

let db: Database;

export default async function dbInstance() {
    const databaseStoragePath = Config.config().databaseStoragePath;

    db = await open({
        filename: databaseStoragePath + "/gardener_app.sqlite",
        driver: sqlite3.Database
    });

    await db.run(
        "PRAGMA foreign_keys = ON"
    );
    await db.run(
        `
            CREATE TABLE IF NOT EXISTS github_app_installations
            (
                id         INTEGER PRIMARY KEY,
                app_id     INTEGER,
                client_id  INTEGER,
                account_id INTEGER,
                raw_json   TEXT,
                FOREIGN KEY (account_id) REFERENCES github_accounts (id)
            )
        `);

    await db.run(
        `
            CREATE TABLE IF NOT EXISTS github_accounts
            (
                login                     TEXT,
                id                        INTEGER PRIMARY KEY,
                node_id                   TEXT,
                avatar_url                TEXT,
                gravatar_id               TEXT,
                url                       TEXT,
                html_url                  TEXT,
                followers_url             TEXT,
                following_url             TEXT,
                gists_url                 TEXT,
                starred_url               TEXT,
                subscriptions_url         TEXT,
                organizations_url         TEXT,
                repos_url                 TEXT,
                events_url                TEXT,
                received_events_url       TEXT,
                type                      TEXT,
                user_view_type            TEXT,
                site_admin                BOOLEAN,
                radicle_identity_id       INTEGER,
                radicle_identity_verified BOOLEAN
            )
        `);
    await db.run(
        `
            CREATE TABLE IF NOT EXISTS nodes
            (
                id             INTEGER PRIMARY KEY AUTOINCREMENT,
                did            TEXT,
                node_id        TEXT UNIQUE,
                ssh_public_key TEXT,
                alias          TEXT UNIQUE,
                user_id        INTEGER,
                deleted        BOOLEAN,
                FOREIGN KEY (user_id) REFERENCES users (id)
            )
        `);

    await db.run(
        `
            CREATE TABLE IF NOT EXISTS external_nodes
            (
                id             INTEGER PRIMARY KEY AUTOINCREMENT,
                did            TEXT,
                node_id        TEXT,
                ssh_public_key TEXT,
                alias          TEXT,
                user_id        INTEGER,
                deleted        BOOLEAN,
                FOREIGN KEY (user_id) REFERENCES users (id),
                UNIQUE (node_id, alias, deleted)
            )
        `);

    await db.run(
        `
            CREATE TABLE IF NOT EXISTS users
            (
                id                INTEGER PRIMARY KEY AUTOINCREMENT,
                email             TEXT,
                password_hash     TEXT,
                github_account_id INTEGER,
                deleted           BOOLEAN,
                FOREIGN KEY (github_account_id) REFERENCES github_accounts (id)
            )
        `);

    await db.run(
        `
            CREATE TABLE IF NOT EXISTS github_repositories
            (
                id                            INTEGER PRIMARY KEY AUTOINCREMENT,
                github_id                     INTEGER,
                github_name                   TEXT,
                github_owner_login            TEXT,
                github_owner_id               INTEGER,
                github_html_url               TEXT,
                github_git_url                TEXT,
                github_ssh_url                TEXT,
                github_default_branch         TEXT,
                github_description            TEXT,
                github_visibility             TEXT,
                radicle_repository_id         TEXT,
                radicle_mirroring_identity_id INTEGER,
                is_stale                      BOOLEAN,
                last_updated_at               TIMESTAMP,
                FOREIGN KEY (radicle_mirroring_identity_id) REFERENCES nodes (id)
            )
        `);

    await db.run(
        `
            CREATE TABLE IF NOT EXISTS seeded_repositories
            (
                id            INTEGER PRIMARY KEY AUTOINCREMENT,
                repository_id TEXT,
                node_id       TEXT REFERENCES nodes (node_id),
                seeding       BOOLEAN,
                seeding_start TIMESTAMP,
                seeding_end   TIMESTAMP
            )
        `);
    return db;
}
