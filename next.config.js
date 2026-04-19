/** @type {import('next').NextConfig} */
const nextConfig = {
  webpack: (config) => {
    // Required for pino and some web3 packages
    config.externals.push('pino-pretty', 'lokijs', 'encoding');

    // Stub out React Native async storage (pulled in by @metamask/sdk)
    config.resolve.alias = {
      ...config.resolve.alias,
      '@react-native-async-storage/async-storage': require('path').resolve(
        __dirname,
        'src/lib/stubs/async-storage.js'
      ),
    };

    return config;
  },
};

module.exports = nextConfig;
