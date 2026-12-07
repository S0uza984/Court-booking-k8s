import os from "node:os";
import { NextResponse } from "next/server";

// Sempre responde na hora da requisicao. Sem isso o Next poderia gerar a
// resposta uma unica vez no build, e o nome do pod ficaria congelado.
export const dynamic = "force-dynamic";

// Usada pelas probes do Kubernetes (o pod esta vivo e pronto?) e para mostrar
// qual dos 3 pods respondeu, provando o balanceamento do Ingress.
// Nao consulta o banco de proposito: se o MySQL cair, os pods do site nao
// devem ser reiniciados por isso, porque reinicia-los nao resolveria nada.
export function GET() {
  return NextResponse.json({
    status: "ok",
    // Dentro do Kubernetes, o hostname do container e o nome do pod.
    pod: os.hostname(),
  });
}
