/** @type {import('next').NextConfig} */
const serviceDistDirs = {
  user: ".next-user",
  admin: ".next-admin"
};

const service = process.env.AURAART_SERVICE === "admin" ? "admin" : "user";

const nextConfig = {
  distDir: serviceDistDirs[service],
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "**"
      }
    ]
  }
};

export default nextConfig;
