import mysql from "mysql2/promise";

// Um unico pool para todo o processo. Em desenvolvimento o Next recarrega os
// modulos a cada alteracao, o que criaria um pool novo por recarga ate estourar
// o limite de conexoes do MySQL; guardar no globalThis evita isso.
const globalParaPool = globalThis as typeof globalThis & {
  poolMySql?: mysql.Pool;
};

function criarPool(): mysql.Pool {
  const { DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD } = process.env;

  if (!DB_HOST || !DB_NAME || !DB_USER || !DB_PASSWORD) {
    throw new Error(
      "Variaveis de banco ausentes. Confira DB_HOST, DB_NAME, DB_USER e DB_PASSWORD.",
    );
  }

  return mysql.createPool({
    host: DB_HOST,
    port: Number(DB_PORT ?? 3306),
    database: DB_NAME,
    user: DB_USER,
    password: DB_PASSWORD,
    waitForConnections: true,
    connectionLimit: 10,
    // Impede que varias instrucoes sejam enviadas numa mesma chamada,
    // reduzindo o estrago possivel caso alguma query seja mal construida.
    multipleStatements: false,
  });
}

// Cria o pool so no primeiro uso (lazy). Importar este arquivo nao conecta em
// nada: durante o `next build` (dentro do docker build) nao existe banco nem
// variaveis de ambiente, e criar o pool na importacao quebraria o build.
export function obterPool(): mysql.Pool {
  if (!globalParaPool.poolMySql) {
    globalParaPool.poolMySql = criarPool();
  }
  return globalParaPool.poolMySql;
}

// Mantem a interface antiga: as rotas continuam chamando `pool.execute(...)`,
// mas o pool de verdade so e criado na primeira consulta.
export const pool = {
  execute: ((...args: unknown[]) => {
    const real = obterPool();
    return (real.execute as (...a: unknown[]) => unknown).apply(real, args);
  }) as mysql.Pool["execute"],
};
