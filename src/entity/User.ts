import {Entity, PrimaryGeneratedColumn, Column, BaseEntity, OneToMany} from "typeorm"
import {
    IsEmail,
    IsFQDN,
    IsDate,
    Min,
    Max, IsString, IsInt, IsBoolean,
} from "class-validator"
import {SeededRadicleRepository} from "./SeededRadicleRepository.ts";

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

    @Column("date", { default: () => "CURRENT_TIMESTAMP"})
    @IsDate()
    created_at: Date;

    @Column("integer", {nullable: true})
    @IsInt()
    github_account_id: number

    @Column("boolean", {default: false})
    @IsBoolean()
    deleted: boolean
}