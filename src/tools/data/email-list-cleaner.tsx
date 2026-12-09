import { useMemo, useState } from 'react';
import { DropZone } from '../../components/DropZone';
import { CheckboxField, CodeBlock, CopyButton, DownloadButton, Panel, TextField, downloadTextFile } from '../../components/ui';
import { cleanEmailList } from '../../utils/email-list';
import { pick } from '../../i18n';

const SAMPLE = `Ana.Silva@gmial.com
contato@empresa.com.br
12345678900@cpf.com
ana.silva@gmail.com
joao@outlok.com
invalido@
suporte@empresa.com.br`;

const SAMPLE_EN = `Ana.Silva@gmial.com
contact@company.com
12345678900@nomail.com
ana.silva@gmail.com
joao@outlok.com
invalid@
support@company.com`;

export default function EmailListCleaner() {
  const [raw, setRaw] = useState(() => pick(SAMPLE, SAMPLE_EN));
  const [fixTypos, setFixTypos] = useState(true);
  const [excludeText, setExcludeText] = useState(() => pick('@cpf.com', '@nomail.com'));
  const [excludeNumericLocal, setExcludeNumericLocal] = useState(false);

  const report = useMemo(
    () => cleanEmailList(raw, { applyTypoFixes: fixTypos, excludeText, excludeNumericLocal }),
    [raw, fixTypos, excludeText, excludeNumericLocal],
  );
  const cleanText = report.uniqueValid.join('\n');
  // CSV só com a coluna de e-mail (a classificação corporativo/gratuito fica apenas na tela).
  const cleanCsv = ['email', ...report.uniqueValid].join('\n');

  const addExcludeDomain = (domain: string) => {
    const tag = `@${domain}`;
    setExcludeText((prev) => {
      const existing = prev
        .split(/[\s,;]+/)
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
      if (existing.includes(tag.toLowerCase())) return prev;
      return prev.trim() ? `${prev.trim()}, ${tag}` : tag;
    });
  };

  return (
    <div className="space-y-4">
      <DropZone accept=".txt,.csv" multiple={false} label="Arraste um .txt ou .csv com e-mails ou cole abaixo" onFiles={async (f) => f[0] && setRaw(await f[0].text())} />

      <Panel title="Lista de entrada e filtros de remoção">
        <div className="space-y-3">
          <TextField label="Cole e-mails separados por linha, vírgula ou ponto e vírgula" value={raw} onChange={setRaw} multiline rows={6} />
          <TextField
            label="Remover domínios ou trechos (separados por vírgula ou espaço)"
            value={excludeText}
            onChange={setExcludeText}
            placeholder="Ex.: @cpf.com, @teste.com, noreply@, sememail"
          />
          <div className="flex flex-wrap gap-4">
            <CheckboxField label="Corrigir erros comuns de domínio (@gmial → @gmail, @outlok → @outlook…)" checked={fixTypos} onChange={setFixTypos} />
            <CheckboxField label="Remover e-mails onde antes do @ há apenas números (ex.: 18478424881@...)" checked={excludeNumericLocal} onChange={setExcludeNumericLocal} />
          </div>
        </div>
      </Panel>

      <Panel title="Resumo da higienização">
        <div className="grid gap-3 text-sm sm:grid-cols-5">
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
            <span className="block text-xs text-slate-500">Removidos pelo filtro</span>
            <span className="font-semibold tabular-nums text-amber-600">{report.excludedCount}</span>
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

        {report.topDomains.length > 0 && (
          <div className="mt-4 border-t border-slate-200 pt-3 dark:border-slate-800">
            <p className="mb-2 text-xs font-medium text-slate-500">Domínios mais frequentes (clique para remover da lista):</p>
            <div className="flex flex-wrap gap-1.5">
              {report.topDomains.map((d) => (
                <button
                  key={d.domain}
                  type="button"
                  onClick={() => addExcludeDomain(d.domain)}
                  title={`Clique para remover todos os @${d.domain}`}
                  className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs hover:border-red-400 hover:bg-red-50 hover:text-red-700 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-red-950/40 dark:hover:text-red-300"
                >
                  @{d.domain} <span className="tabular-nums opacity-70">({d.count})</span> ✕
                </button>
              ))}
            </div>
          </div>
        )}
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
