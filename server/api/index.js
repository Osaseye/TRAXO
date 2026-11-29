process.env.TRAXO_NO_LISTEN = 'true';
const { createApp } = require('../dist/src/index');

const app = createApp();

module.exports = app;
