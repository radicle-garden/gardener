import { DataSource } from "typeorm";

import { Node } from "@entity/Node";
import { SeededRadicleRepository } from "@entity/SeededRadicleRepository";
import { User } from "@entity/User";
import Config from "@providers/Config";

export const AppDataSource = new DataSource({
  type: "sqlite",
  database: Config.config().databaseStoragePath + "/garden_app.sqlite",
  entities: [Node, SeededRadicleRepository, User],
  migrations: ["src/db/app/migrations/*{.ts,.js}"],
  migrationsTableName: "migrations",
});
