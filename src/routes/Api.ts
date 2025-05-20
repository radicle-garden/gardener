import { Router } from 'express';
// import * as expressJwt from 'express-jwt';

import UsersController from '../controllers/UsersController';
import NodesController from '../controllers/NodesController';
// import RegisterController from '../controllers/Api/Auth/Register';
// import RefreshTokenController from '../controllers/Api/Auth/RefreshToken';

const router = Router();

router.post("/users", UsersController.createUser)
router.get("/users/:userId/nodes", UsersController.retrieveUserNodes)
router.get("/users/:userId/alsoKnownAs", UsersController.retrieveAlsoKnownAs)
router.post("/users/:userId/alsoKnownAs", UsersController.addUserAlias)
router.delete("/users/:userId/alsoKnownAs", UsersController.removeUserAlias)
// router.post("/me", UsersController.getGitHubUser) // fixme: not the right path.
router.post("/logout", UsersController.logoutUser)

// router.post('/auth/login', LoginController.perform);
// router.post('/auth/register', RegisterController.perform);
// router.post('/auth/refresh-token', expressJwt({ secret: Locals.config().appSecret }), RefreshTokenController.perform);


router.post("/nodes", NodesController.createNode)
router.delete(`/nodes/:nodeId`, NodesController.deleteNode);
router.get(`/nodes/:nodeId/config`, NodesController.getNodeConfig);
router.put(`/nodes/:nodeId/config`, NodesController.updateNodeConfig);

router.post("/nodes/:nodeId/seeding/:repositoryId",NodesController.seedRepo);
router.delete("/nodes/:nodeId/seeding/:repositoryId",NodesController.unseedRepo);



export default router;