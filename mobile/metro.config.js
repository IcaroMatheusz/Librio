const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
config.resolver.assetExts = [...config.resolver.assetExts, 'txt', 'onnx', 'wasm'];
config.watchFolders = ['../src/assets/mobile', '../src/reader/balloons'].map((folder) => path.resolve(__dirname, folder));
config.resolver.nodeModulesPaths = [
  path.resolve(__dirname, 'node_modules'),
  path.resolve(__dirname, '../node_modules'),
];

module.exports = config;
