// global.d.ts
import 'express-session';

declare module 'express-session' {
    interface SessionData {
        token?: string;
        githubAccountId: string;
        githubLogin: string;
        githubName: string;
        githubEmail: string;
        userId: Number;
    }
}