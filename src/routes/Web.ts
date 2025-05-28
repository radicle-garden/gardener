import {Router, Request, Response } from "express";

import Passport from './../providers/Passport';

// import AccountController from '../controllers/Account';
// import LoginController from '../controllers/Auth/Login';
// import LogoutController from '../controllers/Auth/Logout';
// import SocialController from '../controllers/Auth/Social';
// import RegisterController from '../controllers/Auth/Register';

const router = Router();

// router.get('/', HomeController.index);

router.get('/signup', function(req, res, next) {
    res.render('signup');
});

router.get('/login', function(req, res, next) {
    if(req.user){
        return res.redirect('/profile');
    }
    res.render('login');
});
router.get('/profile', Passport.isAuthenticated, function(req, res, next) {
    res.render('profile', {user: req.user})
});

// Serve index.ejs at root route
// router.get("/", (_req, res) => {
//   res.render("index");
// });





// router.get('/account', Passport.isAuthenticated, AccountController.index);

export default router;