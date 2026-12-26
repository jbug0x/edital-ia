const porta = Number(process.env["PORTA_E2E"] ?? 3300);
if (!Number.isInteger(porta) || porta < 1 || porta > 65_532) {
  throw new Error("PORTA_E2E deve ser uma porta. As três seguintes também são usadas.");
}

export const APP = `http://127.0.0.1:${porta}`;
/** O mesmo servidor de APP. As contas só valem neste endereço: a origem é conferida, e o cookie exige localhost ou https. */
export const APP_COM_CONTAS = `http://localhost:${porta}`;
/** O mesmo build, com as contas desligadas e um banco que não existe. */
export const APP_SEM_BANCO = `http://127.0.0.1:${porta + 1}`;
/** Portas para os testes em que o app não deve subir. Com 0, o Next usaria a 3000. */
export const PORTAS_DE_SUBIDA = [porta + 2, porta + 3] as const;
