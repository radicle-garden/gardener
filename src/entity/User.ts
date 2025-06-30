import {BaseEntity, Column, Entity, OneToMany, PrimaryGeneratedColumn} from "typeorm"
import {
    IsBoolean,
    IsDate,
    IsDateString,
    IsEmail,
    IsFQDN,
    IsInt,
    IsOptional,
    IsString,
    IsUrl,
    Matches,
} from "class-validator"
import type {INode, Node} from "./Node";
import bcrypt from "bcrypt";

export interface IUser {
    handle: string
    nodes: INode[]
    created_at: Date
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
    @Matches(/^[a-zA-Z]+[a-zA-Z0-9_-]+$/, {message: "Username must start with a letter and can only contain letters, numbers, dashes and underscores"})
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
            handle: user.handle,
            nodes: (user.nodes) ? user.nodes.map(node => node.publicNodeInfo()) : [],
            description: user.description,
            avatar_img: user.avatar_img,
            banner_img: user.banner_img,
            created_at: user.created_at
        }

    }

    setEmail(email: string) {
        this.email = email;
        this.email_verified = false;
    }
}
