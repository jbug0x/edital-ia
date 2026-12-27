/* Página do edital desenhada em HTML, no lugar da imagem que o leitor vai gerar. FICTÍCIA. */
import type { Edital, Materia, PaginaCitada } from "../tipos";

const FRASE_DA_DATA = "A prova objetiva será aplicada em 25 de abril de 2027, no turno da tarde.";

function FolhaDaData({ inteira }: { inteira: boolean }) {
  return (
    <div className="folha">
      <p className="tit">5. DAS PROVAS</p>
      {inteira && <p>5.1. As provas objetivas terão duração de quatro horas e serão aplicadas nos locais informados no cartão de convocação.</p>}
      <p>5.2. <span className="m">{FRASE_DA_DATA}</span></p>
      <p>5.3. O candidato deverá chegar com antecedência, com documento de identidade original.</p>
      {inteira && <p>5.4. Não será permitido o uso de aparelhos eletrônicos.</p>}
    </div>
  );
}

function FolhaDasMaterias({ materias, marcada, inteira }: { materias: Materia[]; marcada: string; inteira: boolean }) {
  const indice = materias.findIndex((m) => m.id === marcada);
  const de = Math.min(Math.max(0, indice - 1), Math.max(0, materias.length - 3));
  const comNumeros = materias.some((m) => m.questoes !== null);
  return (
    <div className="folha">
      <p className="tit">ANEXO II. PROVA OBJETIVA</p>
      <table>
        <tbody>
          <tr>
            <th scope="col">Disciplina</th>
            {comNumeros && <th scope="col">Questões</th>}
            {comNumeros && <th scope="col">Peso</th>}
          </tr>
          {(inteira ? materias : materias.slice(de, de + 3)).map((m) => (
            <tr key={m.id} className={m.id === marcada ? "m" : undefined}>
              <td>{m.nome}</td>
              {comNumeros && <td>{m.questoes}</td>}
              {comNumeros && <td>{m.peso}</td>}
            </tr>
          ))}
        </tbody>
      </table>
      {inteira && <p>A nota final será a soma dos pontos obtidos em cada disciplina.</p>}
    </div>
  );
}

/** `comImagem` falso: passaram 7 dias (D1). */
export function paginaDoExemplo(edital: Edital, dado: string, comImagem: boolean): PaginaCitada | null {
  if (dado === "prova") {
    if (!edital.prova || !edital.paginas.data) return null;
    return {
      numero: edital.paginas.data,
      trecho: FRASE_DA_DATA,
      imagem: comImagem ? { recorte: <FolhaDaData inteira={false} />, inteira: <FolhaDaData inteira /> } : null,
    };
  }
  const materia = edital.materias.find((m) => m.id === dado);
  if (!materia?.pagina) return null;
  const folha = (inteira: boolean) => <FolhaDasMaterias materias={edital.materias} marcada={dado} inteira={inteira} />;
  return {
    numero: materia.pagina,
    trecho: [materia.nome, materia.questoes, materia.peso].filter((x) => x !== null).join(" "),
    imagem: comImagem ? { recorte: folha(false), inteira: folha(true) } : null,
  };
}
