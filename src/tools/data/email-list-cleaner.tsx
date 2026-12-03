import { useMemo, useState } from 'react';
import { DropZone } from '../../components/DropZone';
import { CheckboxField, CodeBlock, CopyButton, DownloadButton, Panel, TextField, downloadTextFile } from '../../components/ui';
import { cleanEmailList } from '../../utils/email-list';

const SAMPLE = `Ana.Silva@gmial.com
contato@empresa.com.br
ana.silva@gmail.com
joao@outlok.com
invalido@
suporte@empresa.com.br`;

export default function EmailListCleaner() {
  const [raw, setRaw] = useState(SAMPLE);
  const [fixTypos, setFixTypos] = useState(true);

  const report = useMemo(() => cleanEmailList(raw, fixTypos), [raw, fixTypos]);
  const cleanText = report.uniqueValid.join('\n');
  const cleanCsv = ['email,tipo', ...report.items.filter((i) => i.valid && !i.duplicate).map((i) => `${i.normalized},${i.isFreeProvider ? 'gratuito' : 'corporativo'}`)].join('\n');

  return (
    <div className="space-y-4">
      <DropZone accept=".txt,.csv" multiple={false} label="Arraste um .txt ou .csv com e-mails ou cole abaixo" onFiles={async (f) => f[0] && setRaw(await f[0].text())} />

      <Panel title="Lista de entrada">
        <div className="space-y-3">
          <TextField label="Cole e-mails separados por linha, vírgula ou ponto e vírgula" value={raw} onChange={setRaw} multiline rows={6} />
          <CheckboxField label="Corrigir erros comuns de domínio automaticamente (@gmial → @gmail, @outlok → @outlook…)" checked={fixTypos} onChange={setFixTypos} />
        </div>
      </Panel>

      <Panel title="Resumo da higienização">
        <div className="grid gap-3 text-sm sm:grid-cols-4">
          <div className="rounded-lg border border-slate-200 p-2.5 dark:border-slate-800">
            <span className="block text-xs text-slate-500">Válidos únicos</span>
            <span className="font-semibold tabular-nums text-emerald-600">{report.uniqueValid.length}</span>
          </div>
          <div className="rounded-lg border border-slate-200 p-2.5 dark:border-slate-800">
            <span className="block text-xs text-slate-500">Corporativos / Gratuitos</span>
            <span className="font-semibold tabular-nums">
              {report.corpCount} / {report.freeCount}
            </span>
          </div>
          <div className="rounded-lg border border-slate-200 p-2.5 dark:border-slate-800">
            <span className="block text-xs text-slate-500">Erros de digitação</span>
            <span className="font-semibold tabular-nums text-amber-600">{report.typos.length}</span>
          </div>
          <div className="rounded-lg border border-slate-200 p-2.5 dark:border-slate-800">
            <span className="block text-xs text-slate-500">Inválidos</span>
            <span className="font-semibold tabular-nums text-red-600">{report.invalid.length}</span>
          </div>
        </div>
      </Panel>

      <Panel title={`Lista limpa (${report.uniqueValid.length})`}>
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <CopyButton text={cleanText} label="Copiar lista" />
            <DownloadButton onClick={() => downloadTextFile(cleanCsv, 'emails-limpos.csv', 'text/csv')}>Baixar CSV</DownloadButton>
            <DownloadButton onClick={() => downloadTextFile(cleanText, 'emails-limpos.txt', 'text/plain')}>Baixar TXT</DownloadButton>
          </div>
          <CodeBlock code={cleanText} label="E-mails válidos únicos" />
        </div>
      </Panel>
    </div>
  );
}
