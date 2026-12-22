/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "standalone",
  experimental: { serverComponentsExternalPackages: ["@prisma/client", "busboy"] },
};
export default nextConfig;