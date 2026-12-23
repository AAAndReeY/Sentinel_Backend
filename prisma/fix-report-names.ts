/**
 * Corrige nombres mal escritos en los destinatarios (`to`) y con copia (`cc`) de los informes que ya existen.
 *
 * Cada informe guarda una COPIA del nombre del destinatario en `Report.header` en el momento de crearlo,
 * así que corregir un nombre en Personal no cambia los informes anteriores. Este script los corrige
 * a mano, solo los nombres que se indiquen en CORRECTIONS:
 *
 *   npm run fix:report-names            -> solo muestra qué cambiaría (no escribe nada)
 *   npm run fix:report-names -- --apply -> aplica los cambios
 *
 * Es seguro repetirlo: lo que ya está corregido no se vuelve a tocar. No cambia `updated_at`.
 * No es una sincronización con Personal: si una persona dejó el cargo y entró otra, los informes
 * viejos deben seguir dirigidos a quien era en su momento. Por eso solo corrige lo que se liste aquí.
 */
import { PrismaClient } from '@prisma/client';

/** Nombre mal escrito -> nombre correcto (sin importar mayúsculas, tildes ni espacios sobrantes) */
const CORRECTIONS: { from: string; to: string }[] = [
  { from: 'RONALD JHON JAYO ALANYA', to: 'ROLAND JHON JAYO ALANYA' },
  { from: 'ANTHONY WILLIANS SICCHA YUPAMQUI', to: 'ANTHONY WILLIANS SICCHA YUPANQUI' },
];

interface Recipient {
  name: string;
  job: string;
}
interface Header {
  to?: Recipient;
  cc?: Recipient[];
}

const normalize = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();

/** Devuelve el nombre corregido, o null si ese nombre no hay que tocarlo */
function corrected(name: unknown): string | null {
  if (typeof name !== 'string') return null;
  const found = CORRECTIONS.find((c) => normalize(c.from) === normalize(name));
  return found ? found.to : null;
}

async function main() {
  const apply = process.argv.includes('--apply');
  const prisma = new PrismaClient();
  try {
    // Aviso si el nombre correcto no existe en Personal (probablemente un error de tipeo en CORRECTIONS)
    const leads = await prisma.$queryRaw<{ full: string }[]>`
      SELECT name || ' ' || lastname AS full FROM "Lead" WHERE deleted_at IS NULL`;
    for (const { to } of CORRECTIONS)
      if (!leads.some((lead) => normalize(lead.full) === normalize(to)))
        console.warn(`ATENCIÓN: "${to}" no existe en Personal (revisa que esté bien escrito)`);

    const reports = await prisma.$queryRaw<{ id: string; code: string | null; header: Header }[]>`
      SELECT id, code, header FROM "Report"`;

    const changes = new Map<string, number>();
    let touched = 0;
    for (const report of reports) {
      const header = report.header;
      if (!header) continue;
      let changed = false;
      const note = (from: string, to: string) => {
        const key = `${from}  ->  ${to}`;
        changes.set(key, (changes.get(key) ?? 0) + 1);
      };
      const fixTo = corrected(header.to?.name);
      if (fixTo && header.to) {
        note(header.to.name, fixTo);
        header.to.name = fixTo;
        changed = true;
      }
      for (const person of header.cc ?? []) {
        const fixCc = corrected(person?.name);
        if (!fixCc) continue;
        note(person.name, fixCc);
        person.name = fixCc;
        changed = true;
      }
      if (!changed) continue;
      touched++;
      if (apply)
        await prisma.$executeRaw`
          UPDATE "Report" SET header = ${JSON.stringify(header)}::jsonb WHERE id = ${report.id}`;
    }

    console.log(`Informes revisados: ${reports.length}`);
    for (const [change, total] of changes) console.log(`  ${change}   (${total})`);
    console.log(
      apply
        ? `Listo. Informes corregidos: ${touched}`
        : `Informes que se corregirían: ${touched}. Para aplicarlo: npm run fix:report-names -- --apply`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
