// Not imported by the app: the @nativescript-community/l build hook reads it for the app name,
// and it loads only .js and .json files
const baseLocale = require('./en.default.json');

const result = { ...baseLocale };
result['app.name'] = baseLocale.app.name[process.env.BUILD_TYPE] || baseLocale.app.name.debug;
delete result.app;

module.exports = result;
