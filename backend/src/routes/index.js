import authenticationRoute from './authentication.js';

const route = (app) => {
    app.use('/api/authentication', authenticationRoute);
}

export default route;