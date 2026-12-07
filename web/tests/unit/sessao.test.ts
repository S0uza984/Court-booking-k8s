import { describe, it, expect, vi } from "vitest";  
                                                                                                  
vi.mock("next/headers", () => ({ cookies: vi.fn() })); // sessao.ts importa isso                                                                      
import { assinarToken, verificarToken } from "@/lib/sessao";                                                                                          
                                                                                                                                                        
describe("verificarToken", () => {                                                                                                                    
    it("aceita token válido", async () => {                                                                                                             
    const token = await assinarToken(1, "cliente");                                                                                                   
    expect(await verificarToken(token)).toEqual({ id: 1, papel: "cliente" });                                                                         
    });                                                                                                                                                 

    it("rejeita token adulterado", async () => {
    const token = await assinarToken(1, "cliente");
    expect(await verificarToken(token.slice(0, -2) + "xx")).toBeNull();
    });
});
