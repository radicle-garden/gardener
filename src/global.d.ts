import "express-session";

import { User } from "@entity/User";

declare module "express-session" {
  interface SessionData {
    token?: string;
    userId: Number;
  }
}

declare global {
  namespace Express {
    interface User extends User {}
  }
}
