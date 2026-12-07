import { defineConfig } from "vitest/config";                                                                                                         
import tsconfigPaths from "vite-tsconfig-paths"; // faz o alias "@/lib/..." funcionar                                                                 
                                                                                                                                                        
export default defineConfig({                                                                                                                         
    plugins: [tsconfigPaths()],                                                                                                                         
    test: {                                                                                                                                             
    environment: "node",                                                                                                                              
    include: ["tests/unit/**/*.test.ts"],                                                                                                             
    env: { JWT_SECRET: "a".repeat(32) }, // sessao.ts exige pelo menos 32 caracteres                                                                  
    },                                                                                                                                                  
});    