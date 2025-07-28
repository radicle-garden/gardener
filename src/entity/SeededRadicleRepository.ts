import {Entity, PrimaryGeneratedColumn, Column, BaseEntity, ManyToOne, Timestamp, CreateDateColumn} from "typeorm"
import type { Node } from "./Node"
import {IsDate, IsString} from "class-validator";

@Entity()
export class SeededRadicleRepository extends BaseEntity {
    @PrimaryGeneratedColumn()
    id: number

    @Column("text")
    @IsString()
    repository_id: string

    @ManyToOne("Node", "seededRepositories", {createForeignKeyConstraints:true})
    node: Node

    @Column("boolean")
    seeding: boolean

    @Column("date")
    @IsDate()
    seeding_start: Date

    @Column("date", { nullable: true })
    @IsDate()
    seeding_end: Date
}
