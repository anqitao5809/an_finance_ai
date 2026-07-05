/** @type {import('next').NextConfig} */
const nextConfig = {
  webpack: (config, { isServer }) => {
    // Force Webpack to completely ignore the native binary package
    config.resolve.alias = {
      ...config.resolve.alias,
      'onnxruntime-node': 'onnxruntime-web',
    };

    if (!isServer) {
      // Prevent client bundles from panicking over missing server packages
      config.resolve.fallback = {
        ...config.resolve.fallback,
        fs: false,
        path: false,
        crypto: false,
        module: false,
        perf_hooks: false,
        os: false,
      };
    }

    return config;
  },
};

module.exports = nextConfig;
