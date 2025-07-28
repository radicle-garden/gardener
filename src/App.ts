#!/usr/bin/ts-node
import "reflect-metadata";

import logger from "@middleware/Log";
import Config from "@providers/Config";
import { AppDataSource } from "@providers/Database";
import Express from "@providers/Express";

function loadConfiguration(): void {
  logger.info("Configuration Loading...");
  Config.init(Express.express);
}

function loadServer(): void {
  logger.info("Server Starting...");
  Express.init();
}

async function loadDatabase(): Promise<void> {
  logger.info("Database Loading...");
  try {
    await AppDataSource.initialize();
    logger.info("Data Source has been initialized!");
    await AppDataSource.synchronize(false);
    logger.info("Data Source has been synchronised!");
  } catch (err) {
    logger.error("Error during Data Source initialization", err);
    process.exit(1);
  }
}

async function main(): Promise<void> {
  loadConfiguration();
  await loadDatabase();
  loadServer();
}

main();
