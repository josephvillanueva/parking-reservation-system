/* eslint-disable no-undef */
/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // type-graphql and TypeORM derive GraphQL type and table names from class
  // names, so server bundles must keep them unmangled.
  experimental: {
    serverMinification: false,
  },
  webpack: function (config, options) {
    config.experiments = { topLevelAwait: true, layers: true }
    config.watchOptions = {
      poll: 1000,   // Check for changes every second
      aggregateTimeout: 300,   // delay before rebuilding
    };
    return config;
  }
}

module.exports = nextConfig
