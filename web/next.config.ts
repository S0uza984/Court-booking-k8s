import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Gera .next/standalone: um server.js e so os arquivos de node_modules que o
  // app realmente usa. A imagem Docker copia apenas essa pasta, sem precisar
  // do node_modules inteiro, e fica bem menor.
  output: "standalone",
};

export default nextConfig;
