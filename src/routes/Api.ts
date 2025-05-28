import express, { Router } from 'express';
// import * as expressJwt from 'express-jwt';

import UsersController from '../controllers/UsersController';
import NodesController from '../controllers/NodesController';
import Passport from "../providers/Passport.ts";
import passport from "passport";
// import RegisterController from '../controllers/Api/Auth/Register';
// import RefreshTokenController from '../controllers/Api/Auth/RefreshToken';

const router = Router();

router.get('/profile', Passport.isAuthenticated, UsersController.getProfile);
router.put('/profile', Passport.isAuthenticated, UsersController.updateProfile);
router.post("/profile/externalNodes/:nodeId", Passport.isAuthenticated, UsersController.addUserAlias)
router.delete("/profile/externalNodes/:nodeId", Passport.isAuthenticated, UsersController.removeUserAlias)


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
router.post('/login/password', passport.authenticate(
    'local',
    {
        successReturnToOrRedirect: '/profile',
        failureRedirect: '/login',
        failureMessage: true
    }));

/* POST /signup
 *
 * This route creates a new user account.
 *
 * A desired username and password are submitted to this route via an HTML form,
 * which was rendered by the `GET /signup` route.  The password is hashed and
 * then a new user record is inserted into the database.  If the record is
 * successfully created, the user is logged in.
 */
router.post('/signup', UsersController.createUser);

/* POST /logout
 *
 * This route logs the user out.
 */
router.post("/logout", UsersController.logoutUser)

router.get("/users/:userId", Passport.isAuthenticated, UsersController.retrieveUser)
//todo: router.post("/profile/github", UsersController.getGitHubUser)


router.get(`/nodes/:nodeId`, Passport.isAuthenticated, NodesController.getNode);
//router.delete(`/nodes/:nodeId`, Passport.isAuthenticated, NodesController.deleteNode);
router.get(`/nodes/:nodeId/config`, Passport.isAuthenticated, NodesController.getNodeConfig);
router.put(`/nodes/:nodeId/config`, Passport.isAuthenticated, NodesController.updateNodeConfig);

router.get(`/nodes/:nodeId/pinned`, Passport.isAuthenticated, NodesController.getPinnedRepos);
router.post(`/nodes/:nodeId/pinned/:repositoryId`, Passport.isAuthenticated, NodesController.pinRepo);
router.delete(`/nodes/:nodeId/pinned/:repositoryId`, Passport.isAuthenticated, NodesController.unpinRepo);

router.get("/nodes/:nodeId/seeded", Passport.isAuthenticated, NodesController.getSeededRepos);
router.post("/nodes/:nodeId/seeded/:repositoryId", Passport.isAuthenticated, NodesController.seedRepo);
router.delete("/nodes/:nodeId/seeded/:repositoryId", Passport.isAuthenticated, NodesController.unseedRepo);



export default router;