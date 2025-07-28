import { Router } from "express";
import { body, param, query } from "express-validator";
import passport from "passport";

import { generateCsrfToken } from "@providers/Express";
import Passport from "@providers/Passport";
import NodesRouter from "@routes/NodesRouter";
import UsersRouter from "@routes/UsersRouter";

const router = Router();

router.get("/csrf-token", (req, res) => {
  res.json({ csrfToken: generateCsrfToken(req, res) });
});

router.get("/profile", Passport.isAuthenticated, UsersRouter.getProfile);

router.post("/login/password", (req, res, next) => {
  passport.authenticate(
    "local",
    (
      err: Error | null,
      user: Express.User | false | null,
      info?: { message: string },
    ) => {
      if (err) return next(err);
      if (!user) return res.status(401).json({ message: info?.message }).end();
      req.logIn(user, err => {
        if (err) return next(err);
        return res.json({ success: true, content: user }).end();
      });
    },
  )(req, res, next);
});

router.post(
  "/signup",
  body("handle", `The user's handle field is required.`).notEmpty().escape(),
  body("email", "The E-mail field is required.").notEmpty().escape(),
  body("email", "This E-mail is not valid").isEmail(),
  body("password", "The password cannot be blank.").notEmpty().escape(),
  body("password", "Password length must be at least 12 characters").isLength({
    min: 4,
  }),
  UsersRouter.createUser,
);

router.get(
  "/signup/verify-email",
  query(
    "token",
    `A token query parameter is expected to correctly verify an email`,
  )
    .notEmpty()
    .escape(),
  UsersRouter.verifyUserEmail,
);

router.post("/logout", UsersRouter.logoutUser);

/************************* NODES *****************************************/
router.get(
  `/nodes/:nodeId`,
  Passport.isAuthenticated,
  param("nodeId", "A Node ID is required").notEmpty().escape(),
  NodesRouter.getNode,
);

router.get(
  `/nodes/:nodeId/status`,
  Passport.isAuthenticated,
  param("nodeId", "A Node ID is required").notEmpty().escape(),
  NodesRouter.getNodeStatus,
);

router.get("/nodes/:nodeId/seeded", NodesRouter.getSeededRepos);

router.post(
  "/nodes/:nodeId/seeded/:repositoryId",
  Passport.isAuthenticated,
  param("nodeId", "A Node ID is required").notEmpty().escape(),
  param("repositoryId", "A Repository ID is required").notEmpty().escape(),
  NodesRouter.seedRepo,
);

router.delete(
  "/nodes/:nodeId/seeded/:repositoryId",
  Passport.isAuthenticated,
  param("nodeId", "A Node ID is required").notEmpty().escape(),
  param("repositoryId", "A Repository ID is required").notEmpty().escape(),
  NodesRouter.unseedRepo,
);

export default router;
