import dotenv from "dotenv";
import fs from "fs";
import sqlite3 from 'sqlite3';
import { exec } from "child_process";
import util from "util";
import path from "path";
const execAsync = util.promisify(exec);
import logger from "./middleware/Log"

// This reads your `.env` file and adds the variables from that file to the `process.env` object in Node.js.
dotenv.config();

const profileStoragePath = process.env.PROFILE_STORAGE_PATH;
const databaseStoragePath = process.env.DATABASE_STORAGE_PATH;

const db = new sqlite3.Database(databaseStoragePath, sqlite3.OPEN_READWRITE | sqlite3.OPEN_CREATE);

const query = `SELECT * FROM github_repositories where is_stale = 1`;

interface GithubRepository {
  id: number;
  github_name: string;
  github_owner_login: string;
  github_html_url: string;
  github_description: string;
  github_default_branch: string;
  github_visibility: string;
}

db.all(query, async (err, rows: GithubRepository[]) => {
  if (err) {
    logger.error("Error querying repositories:", err);
    return;
  }

  for (const repo of rows as GithubRepository[]) {
    try {
      logger.debug(`Processing repository ${repo.github_name} owned by ${repo.github_owner_login}`);

      // Construct a temporary directory path for this repo
      const workDir = path.join(profileStoragePath, `radicle_${repo.github_owner_login}`, 'working_copies' );

      // Ensure the directory exists
      if (!fs.existsSync(workDir)) {
        fs.mkdirSync(workDir, { recursive: true });
      }

      //clone
      const cloneCommand = `git clone ${repo.github_html_url}`
      const { stdout: clone_stdout, stderr: clone_stderr } = await execAsync(cloneCommand, { cwd: workDir });

      if (clone_stdout) logger.debug(`Clone Output:\n${clone_stdout}`);
      if (clone_stderr) logger.error(`Clone Error:\n${clone_stderr}`);

      // rad init
      const env = {
        ...process.env,
        RAD_PASSPHRASE: "",
        RAD_HOME: profileStoragePath + `/radicle_${repo.github_owner_login}`
      };

      const repoDir = path.join(workDir, repo.github_name);


      const initCommand = `rad init --name ${repo.github_name} --description "${repo.github_description}. ||| Official mirror of ${repo.github_html_url} |||" --default-branch ${repo.github_default_branch} --${repo.github_visibility}`;
      const { stdout: init_stdout, stderr: init_stderr } = await execAsync(initCommand, { cwd: repoDir, env: env });

      if (init_stdout) {
        logger.info(`Successfully initialized: ${repo.github_owner_login}/${repo.github_name}`);
        logger.debug(`Rad Init Output:\n${init_stdout}`);
      }
      if (init_stderr) logger.error(`Rad Init Error:\n${init_stderr}`);

      const { stdout: rid } = await execAsync(`rad . | tr -d '\\n'`, { env });

      db.run(`UPDATE github_repositories set radicle_repository_id = "${rid}", last_updated_at = datetime('now') where id = ${repo.id}`)

    } catch (execErr) {
      logger.error(`Failed to execute command for repo ${repo.github_name}:`, execErr);
    }
  }

  db.close((closeErr) => {
    if (closeErr) {
      logger.error("Error closing database:", closeErr);
    } else {
      logger.debug("Database connection closed.");
    }
  });
});
