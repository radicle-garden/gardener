import { DataSource } from "typeorm";

export default new DataSource({
    type: "sqlite",
    database: "./garden_app.sqlite",
    synchronize: false,
    migrations: ['src/db/migrations/*{.ts,.js}'],
    migrationsTableName: "migrations",
    entities: ['src/entity/*{.ts,.js}'],
});