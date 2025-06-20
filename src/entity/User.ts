import {BaseEntity, Column, Entity, OneToMany, PrimaryGeneratedColumn} from "typeorm"
import {IsBoolean, IsDate, IsDateString, IsEmail, IsFQDN, IsInt, IsOptional, IsString, IsUrl,} from "class-validator"
import type {Node} from "./Node";
import bcrypt from "bcrypt";
import crypto from 'crypto';

const EMAIL_VERIFICATION_CODE_LENGTH = 6;

export interface IUser {
    id: number
    email: string
    handle: string
    nodes: Node[]
    created_at: Date
    github_account_id: number
    deleted: boolean
    description: string
    avatar_img: string
    banner_img: string
}

@Entity()
export class User extends BaseEntity implements IUser{
    @PrimaryGeneratedColumn()
    id: number

    @Column("text", {unique: true})
    @IsEmail()
    email: string

    @Column("boolean", {default: false})
    email_verified: boolean;

    @Column("text")
    @IsString()
    password_hash: string

    @OneToMany("Node", "user", {
        cascade: true,
    })
    nodes: Node[]

    @Column("date", { default: () => "datetime('now')"})
    // FIXME: enable the below validation
    // @IsDate()
    created_at: Date;

    @Column("integer", {nullable: true})
    @IsInt()
    @IsOptional()
    github_account_id: number

    @Column("boolean", {default: false})
    @IsBoolean()
    deleted: boolean

    @Column("text", {unique: true})
    handle: string;

    @Column("text", {nullable: true})
    description: string;

    @Column("text", {nullable: true})
    @IsUrl()
    @IsOptional()
    avatar_img: string;

    @Column("text", {nullable: true})
    @IsUrl()
    @IsOptional()
    banner_img: string;

    setPassword(password: string) {
        this.password_hash = bcrypt.hashSync(password, 10);
    }

    verifyPassword(password: string) {
        return bcrypt.compareSync(password, this.password_hash);
    }

    public static profileFromUser(user: User): IUser{

        return {
            id: user.id,
            handle: user.handle,
            email: user.email,
            nodes: user.nodes,
            github_account_id: user.github_account_id,
            description: user.description,
            avatar_img: user.avatar_img,
            banner_img: user.banner_img,
            created_at: user.created_at,
            deleted: user.deleted,
        }

    }

    setEmail(email: string) {
        this.email = email;
        this.email_verified = false;
    }
}
