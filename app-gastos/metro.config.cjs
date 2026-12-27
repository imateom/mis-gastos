const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const config = getDefaultConfig(__dirname);
// El lector de avisos vive en la carpeta de al lado y lo comparten la app y el servidor.
config.watchFolders = [...(config.watchFolders ?? []), path.resolve(__dirname, '../lector-avisos')];
module.exports = config;
