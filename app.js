// These are the dependencies for this file.
//
// You installed the `dotenv` and `octokit` modules earlier. The `@octokit/webhooks` is a dependency of the `octokit` module, so you don't need to install it separately. The `fs` and `http` dependencies are built-in Node.js modules.
import dotenv from "dotenv";
import {App} from "octokit";
import {createNodeMiddleware} from "@octokit/webhooks";
import fs from "fs";
import http from "http";
import sqlite3 from 'sqlite3';
import { exec } from "child_process";
import util from "util";
const execAsync = util.promisify(exec);
import { readFile, writeFile } from 'fs/promises';

// This reads your `.env` file and adds the variables from that file to the `process.env` object in Node.js.
dotenv.config();

// This assigns the values of your environment variables to local variables.
const appId = process.env.APP_ID;
const webhookSecret = process.env.WEBHOOK_SECRET;
const privateKeyPath = process.env.PRIVATE_KEY_PATH;
const profileStoragePath = process.env.PROFILE_STORAGE_PATH;
const databaseStoragePath = process.env.DATABASE_STORAGE_PATH;
const systemdUnitsPath = process.env.SYSTEMD_UNITS_PATH;


// This reads the contents of your private key file.
const privateKey = fs.readFileSync(privateKeyPath, "utf8");

// This creates a new instance of the Octokit App class.
const app = new App({
  appId: appId,
  privateKey: privateKey,
  webhooks: {
    secret: webhookSecret
  },
});


async function writeTemplateToFile(templatePath, outputPath, data) {
  try {
    let template = await readFile(templatePath, 'utf8');

    for (const key in data) {
      const regex = new RegExp(`\\$\\{${key}\\}`, 'g');
      template = template.replace(regex, data[key]);
    }

    await writeFile(outputPath, template, 'utf8');
    console.log('Quadlet file written successfully!');
  } catch (err) {
    console.error('Error:', err);
  }
}

async function handleInstallationCreated({payload}) {
  // Print the payload.installation
  console.log(`Received an installation event`);
  console.log(JSON.stringify(payload.installation, null, 2));

  const installation = payload.installation;


  const acc = installation.account


  const upsertAccount = `
    INSERT INTO github_accounts (
      login, id, node_id, avatar_url, gravatar_id, url, html_url,
      followers_url, following_url, gists_url, starred_url, subscriptions_url,
      organizations_url, repos_url, events_url, received_events_url, type,
      user_view_type, site_admin
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      login = excluded.login,
      node_id = excluded.node_id,
      avatar_url = excluded.avatar_url,
      gravatar_id = excluded.gravatar_id,
      url = excluded.url,
      html_url = excluded.html_url,
      followers_url = excluded.followers_url,
      following_url = excluded.following_url,
      gists_url = excluded.gists_url,
      starred_url = excluded.starred_url,
      subscriptions_url = excluded.subscriptions_url,
      organizations_url = excluded.organizations_url,
      repos_url = excluded.repos_url,
      events_url = excluded.events_url,
      received_events_url = excluded.received_events_url,
      type = excluded.type,
      user_view_type = excluded.user_view_type,
      site_admin = excluded.site_admin
    `;

    db.run(upsertAccount,
        [
          acc.login,
          acc.id,
          acc.node_id,
          acc.avatar_url,
          acc.gravatar_id,
          acc.url,
          acc.html_url,
          acc.followers_url,
          acc.following_url,
          acc.gists_url,
          acc.starred_url,
          acc.subscriptions_url,
          acc.organizations_url,
          acc.repos_url,
          acc.events_url,
          acc.received_events_url,
          acc.type,
          acc.user_view_type,
          acc.site_admin ? 1 : 0

      ],
      async function (accountErr) {
        if (accountErr) {
          console.error("GitHub account insert error:", accountErr.message);
          return;
        }

        console.log(`Stored account for ${acc.login}, rowid=${this.lastID}`);
        const account_id = this.lastID


        // Insert installation row
        const insertInstallation = `
          INSERT INTO github_app_installations (
            id, app_id, client_id, account_id, raw_json
          ) VALUES (?, ?, ?, ?, ?)
        `;

        db.run(insertInstallation,
        [
          installation.id,
          installation.app_id,
          installation.client_id,
          account_id,
          JSON.stringify(acc)

        ],async function (instErr) {
            if (instErr) {
              console.error("Installation insert error:", instErr.message);
              return;
            }

            console.log(`Stored installation for account: ${acc.login} (id=${installation.id})`);
            const installationId = installation.id;


            const rad_home = profileStoragePath + `/radicle_${acc.login}`;
            const env = {
              ...process.env,
              RAD_PASSPHRASE: "",
              RAD_HOME: rad_home
            };

            try {

              console.log(`Creating radicle identity for ${acc.login}`);

              // Step 1: Create profile
              await execAsync(`rad auth --alias ${acc.login}`, { env });

              // Step 2: Read profile properties
              const { stdout: did } = await execAsync(`rad self --did`, { env });
              const { stdout: nid } = await execAsync(`rad self --nid`, { env });
              const { stdout: sshPublicKey } = await execAsync(`rad self --ssh-key`, { env });

              console.log(`Read profile attributes: ${did}, ${sshPublicKey}, ${nid} , for ${installationId}`);


              // Step 3: Save profile in database identity
              db.run(
                `INSERT INTO radicle_identities (did, nid, ssh_public_key, github_account_id)
                 VALUES (?, ?, ?, ?)`,
                [did.trim(), nid.trim(), sshPublicKey.trim(), account_id],
                function (identityErr) {
                  if (identityErr) {
                    console.error("Identity insert error:", identityErr.message);
                    return;
                  }
                  console.info(`Linked radicle identity to github account =${account_id}`);
                  const radicle_identity = this.lastID;


                  // create radicle-node config file
                  writeTemplateToFile('./radicle-node_quadlet.container.template', systemdUnitsPath + `/${acc.login}.container`, {
                    rad_home: rad_home,
                    rad_user: acc.login,
                    rad_port: 7000 + Number(this.lastID)
                  });


                  // get repositories
                  app.eachRepository({ installationId }, async ({ octokit, repository }) => {
                    console.log("Repository details:");
                    console.log(JSON.stringify(repository, null, 2));

                    db.run(
                      `INSERT INTO repositories (
                          github_id,
                          github_name,
                          github_owner_login,
                          github_owner_id,
                          github_html_url,
                          github_git_url,
                          github_ssh_url,
                          github_default_branch,
                          github_description,
                          github_visibility,
                          is_stale,
                          radicle_mirroring_identity_id
                      )
                      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                      [
                        repository.id,
                        repository.name,
                        repository.owner.login,
                        repository.owner.id,
                        repository.html_url,
                        repository.git_url,
                        repository.ssh_url,
                        repository.default_branch,
                        repository.description,
                        repository.visibility,
                        true,
                        radicle_identity
                      ],
                      function (identityErr) {
                        if (identityErr) {
                          console.error("Repository insert error:", identityErr.message);
                          return;
                        }
                        console.log(`Linked github repository ${repository.owner.login}/${repository.name} to radicle identity: ${radicle_identity}`);

                      });

                  });







                }
              );
            } catch (cliError) {
              console.error("Error during CLI steps:", cliError.message || cliError);
            }
        });
      });
}

app.webhooks.on("installation.created", handleInstallationCreated);

// This logs any errors that occur.
app.webhooks.onError((error) => {
  if (error.name === "AggregateError") {
    console.error(`Error processing request: ${error.event}`);
  } else {
    console.error(error);
  }
});

const port = process.env.PORT || 3000;
const host = process.env.NODE_ENV === 'production' ? '0.0.0.0' : 'localhost';
const path = "/api/webhook";
const localWebhookUrl = `http://${host}:${port}${path}`;

const db = new sqlite3.Database(databaseStoragePath, sqlite3.OPEN_READWRITE | sqlite3.OPEN_CREATE);
db.run("PRAGMA foreign_keys = ON");
db.serialize(() => {
  db.run(`
      CREATE TABLE IF NOT EXISTS github_app_installations (
                                                   id INTEGER PRIMARY KEY,
                                                   app_id INTEGER, 
                                                   client_id INTEGER, 
                                                   account_id INTEGER,
                                                   raw_json TEXT,
                                                   FOREIGN KEY (account_id) REFERENCES github_accounts(id)
      )
  `);

  db.run(`
      CREATE TABLE IF NOT EXISTS github_accounts (
                                                     login TEXT,
                                                     id INTEGER PRIMARY KEY,
                                                     node_id TEXT,
                                                     avatar_url TEXT,
                                                     gravatar_id TEXT,
                                                     url TEXT,
                                                     html_url TEXT,
                                                     followers_url TEXT,
                                                     following_url TEXT,
                                                     gists_url TEXT,
                                                     starred_url TEXT,
                                                     subscriptions_url TEXT,
                                                     organizations_url TEXT,
                                                     repos_url TEXT,
                                                     events_url TEXT,
                                                     received_events_url TEXT,
                                                     type TEXT,
                                                     user_view_type TEXT,
                                                     site_admin BOOLEAN,
                                                     radicle_identity_id INTEGER,
                                                     radicle_identity_verified BOOLEAN
      )
  `);
  db.run(`
      CREATE TABLE IF NOT EXISTS radicle_identities (
                                                        id INTEGER PRIMARY KEY AUTOINCREMENT,
                                                        did TEXT,
                                                        nid TEXT,
                                                        ssh_public_key TEXT,
                                                        github_account_id INTEGER,
                                                        FOREIGN KEY (github_account_id) REFERENCES github_accounts(id)
          )
  `);

  db.run(`
      CREATE TABLE IF NOT EXISTS repositories (
                                                        id INTEGER PRIMARY KEY AUTOINCREMENT,
                                                        github_id INTEGER,
                                                        github_name TEXT,
                                                        github_owner_login TEXT,
                                                        github_owner_id INTEGER,
                                                        github_html_url TEXT,
                                                        github_git_url TEXT,
                                                        github_ssh_url TEXT,
                                                        github_default_branch TEXT,
                                                        github_description TEXT,
                                                        github_visibility TEXT,
                                                        radicle_repository_id TEXT,
                                                        radicle_mirroring_identity_id INTEGER,
                                                        is_stale BOOLEAN,
                                                        last_updated_at TIMESTAMP,
                                                        FOREIGN KEY (radicle_mirroring_identity_id) REFERENCES radicle_identities(id)
      )
  `);
});

// This sets up a middleware function to handle incoming webhook events.
const middleware = createNodeMiddleware(app.webhooks, {path});

// This creates a Node.js server that listens for incoming HTTP requests (including webhook payloads from GitHub) on the specified port. When the server receives a request, it executes the `middleware` function that you defined earlier. Once the server is running, it logs messages to the console to indicate that it is listening.
http.createServer(middleware).listen(port, () => {
  console.log(`Server is listening for events at: ${localWebhookUrl}`);
  console.log('Press Ctrl + C to quit.')
});
