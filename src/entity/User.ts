import {Entity, PrimaryGeneratedColumn, Column, BaseEntity, OneToMany} from "typeorm"
import {
    IsEmail,
    IsFQDN,
    IsDate,
    Min,
    Max, IsString, IsInt, IsBoolean,
} from "class-validator"
import {Node} from "./Node";

@Entity()
export class User extends BaseEntity {
    @PrimaryGeneratedColumn()
    id: number

    @Column("text")
    @IsEmail()
    email: string

    @Column("text")
    @IsString()
    password_hash: string

    @OneToMany(()=>Node, (node) => node.user )
    nodes: Node[]

    @Column("date", { default: () => "datetime('now')"})
    @IsDate()
    created_at: Date;

    @Column("integer", {nullable: true})
    @IsInt()
    github_account_id: number

    @Column("boolean", {default: false})
    @IsBoolean()
    deleted: boolean
}