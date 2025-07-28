import { Router } from 'express';

import Passport from "../providers/Passport.ts";
import passport from "passport";
import NodesRouter from "./NodesRouter.ts";
import UsersRouter from "./UsersRouter.ts";
import {body, param, query} from "express-validator";
import RepositoriesRouter from "./RepositoriesRouter.ts";


// import RegisterController from '../controllers/Api/Auth/Register';
// import RefreshTokenController from '../controllers/Api/Auth/RefreshToken';

const router = Router();

router.get('/csrf-token', (req, res) => {
    res.json({ csrfToken: req.csrfToken() });
});

router.get('/profile', Passport.isAuthenticated, UsersRouter.getProfile);
router.put('/profile',
    Passport.isAuthenticated,
    body('description', `The description is optional.`).optional().escape(),
    UsersRouter.updateProfile
);

// Get presigned URL for avatar upload
router.post('/profile/avatar/presigned',
    Passport.isAuthenticated,
    body('contentType', 'Content type is required').notEmpty(),
    UsersRouter.getAvatarPresignedUrl
);

// Update avatar URL after direct upload to S3
router.put('/profile/avatar',
    Passport.isAuthenticated,
    body('fileUrl', 'File URL is required').notEmpty(),
    UsersRouter.updateAvatar
);

// Get presigned URL for banner upload
router.post('/profile/banner/presigned',
    Passport.isAuthenticated,
    body('contentType', 'Content type is required').notEmpty(),
    UsersRouter.getBannerPresignedUrl
);

// Update banner URL after direct upload to S3
router.put('/profile/banner',
    Passport.isAuthenticated,
    body('fileUrl', 'File URL is required').notEmpty(),
    UsersRouter.updateBanner
);
router.post("/profile/externalNodes/:nodeId", Passport.isAuthenticated, UsersRouter.addUserAlias)
router.delete("/profile/externalNodes/:nodeId", Passport.isAuthenticated, UsersRouter.removeUserAlias)


/** POST /login/password
 *
 * This route authenticates the user by verifying a username and password.
 *
 * A username and password are submitted to this route via an HTML form, which
 * was rendered by the `GET /login` route.  The username and password is
 * authenticated using the `local` strategy.  The strategy will parse the
 * username and password from the request and call the `verify` function.
 *
 * Upon successful authentication, a login session will be established.  As the
 * user interacts with the app, by clicking links and submitting forms, the
 * subsequent requests will be authenticated by verifying the session.
 *
 * When authentication fails, the user will be re-prompted to login and shown
 * a message informing them of what went wrong.
 */
router.post('/login/password', (req, res, next) => {
    passport.authenticate(
    'local',
    (err, user, info) => {
        if (err) return next(err);
        if (!user) return res.status(401).json({ message: info?.message }).end();
        req.logIn(user, (err) => {
            if (err) return next(err);
            return res.json({ success: true, content: user }).end();
        })
    })(req, res, next);
});

/* POST /signup
 *
 * This route creates a new user account.
 *
 * A desired username and password are submitted to this route via an HTML form,
 * which was rendered by the `GET /signup` route.  The password is hashed and
 * then a new user record is inserted into the database.  If the record is
 * successfully created, the user is logged in.
 */
router.post('/signup',
    body('handle', `The user's handle field is required.`).notEmpty().escape(),
    body('email', 'The E-mail field is required.').notEmpty().escape(),
    body('email', 'This E-mail is not valid').isEmail(),
    body('password', 'The password cannot be blank.').notEmpty().escape(),
    body('password', 'Password length must be at least 12 characters').isLength({ min: 4 }),
    // body('confirmPassword', 'Confirmation Password cannot be blank').notEmpty();
    // body('confirmPassword', 'Password & Confirmation password do not match').equals(req.query.password as string);
    UsersRouter.createUser
);


router.get('/signup/verify-email',
    query('token', `A token query parameter is expected to correctly verify an email`).notEmpty().escape(),
    UsersRouter.verifyUserEmail
);

/* POST /logout
 *
 * This route logs the user out.
 */
router.post("/logout", UsersRouter.logoutUser)

router.get("/:userName",
    param('userName', 'A user handle is required').notEmpty().escape(),
    UsersRouter.retrieveUser
);
//todo: router.post("/profile/github", UsersRouter.getGitHubUser)

/************************* REPOSITORIES *****************************************/
router.get("/repositories/:repositoryId/webhooks",
    Passport.isAuthenticated,
    param('repositoryId', 'A repository ID is required').notEmpty().escape(),
    RepositoriesRouter.retrieveWebhooks
)

router.post("/repositories/:repositoryId/webhooks",
    Passport.isAuthenticated,
    param('repositoryId', 'A repository ID is required').notEmpty().escape(),
    RepositoriesRouter.createWebhooks
)

router.delete("/repositories/:repositoryId/webhooks/:webhookId",
    Passport.isAuthenticated,
    param('repositoryId', 'A repository ID is required').notEmpty().escape(),
    RepositoriesRouter.deleteWebhook
)



/************************* NODES *****************************************/

router.get(`/nodes/:nodeId`,
    Passport.isAuthenticated,
    param('nodeId', 'A Node ID is required').notEmpty().escape(),
    NodesRouter.getNode
);
router.get(`/nodes/:nodeId/status`,
    Passport.isAuthenticated,
    param('nodeId', 'A Node ID is required').notEmpty().escape(),
    NodesRouter.getNodeStatus
);
//router.delete(`/nodes/:nodeId`, Passport.isAuthenticated, NodesRouter.deleteNode);
router.get(`/nodes/:nodeId/config`,
    Passport.isAuthenticated,
    param('nodeId', 'A Node ID is required').notEmpty().escape(),
    NodesRouter.getNodeConfig
);

router.get(`/nodes/:nodeId/delegated`,
    Passport.isAuthenticated,
    param('nodeId', 'A Node ID is required').notEmpty().escape(),
    NodesRouter.getReposWhereDelegate
);
router.get(`/nodes/:nodeId/pinned`,
    param('nodeId', 'A Node ID is required').notEmpty().escape(),
    NodesRouter.getPinnedRepos
);

router.post(`/nodes/:nodeId/pinned/:repositoryId`,
    Passport.isAuthenticated,
    param('nodeId', 'A Node ID is required').notEmpty().escape(),
    param('repositoryId', 'A Repository ID is required').notEmpty().escape(),
    NodesRouter.pinRepo
);

router.delete(`/nodes/:nodeId/pinned/:repositoryId`,
    Passport.isAuthenticated,
    param('nodeId', 'A Node ID is required').notEmpty().escape(),
    param('repositoryId', 'A Repository ID is required').notEmpty().escape(),
    NodesRouter.unpinRepo
);

router.get("/nodes/:nodeId/seeded", NodesRouter.getSeededRepos);

router.post("/nodes/:nodeId/seeded/:repositoryId",
    Passport.isAuthenticated,
    param('nodeId', 'A Node ID is required').notEmpty().escape(),
    param('repositoryId', 'A Repository ID is required').notEmpty().escape(),
    NodesRouter.seedRepo
);
router.delete("/nodes/:nodeId/seeded/:repositoryId",
    Passport.isAuthenticated,
    param('nodeId', 'A Node ID is required').notEmpty().escape(),
    param('repositoryId', 'A Repository ID is required').notEmpty().escape(),
    NodesRouter.unseedRepo
);



export default router;
