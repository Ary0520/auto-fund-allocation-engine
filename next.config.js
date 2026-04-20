/** @type {import('next').NextConfig} */
const nextConfig = {
  // Turbopack config (used when running with --turbopack flag)
  turbopack: {
    resolveAlias: {
      '@react-native-async-storage/async-storage': './src/lib/stubs/async-storage.js',
    },
  },

  // Webpack config (used for production builds — turbopack is dev-only)
  webpack: (config) => {
    config.externals.push('pino-pretty', 'lokijs', 'encoding');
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
