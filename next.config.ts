import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // The Level II parser is a Node-only CommonJS package (Buffer + bundled bzip2).
  // Keep it out of the client/edge bundle; it is only ever imported from server code.
  serverExternalPackages: ['nexrad-level-2-data'],
  // A parent-directory lockfile exists; pin the tracing root to this project.
  outputFileTracingRoot: __dirname,
};

export default nextConfig;
