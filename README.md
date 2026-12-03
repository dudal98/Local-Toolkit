# Local Toolkit

Suíte com 100 ferramentas que rodam 100% no navegador: imagens, PDF, mídia, dados, desenvolvimento, texto, design, segurança, arquivos, utilitários, negócios e redes sociais. Nada é enviado para servidor, não há telemetria e não há dependência de CDN: depois de instalado, funciona offline.

## Usar direto no navegador

A versão mais recente da branch `main` fica publicada no GitHub Pages:

**https://dudal98.github.io/Local-Toolkit/**

O GitHub só entrega os arquivos do site; os arquivos que você abre nas ferramentas continuam sendo processados no seu navegador e não são enviados para lugar nenhum. A publicação é automática a cada push na `main` (workflow em [.github/workflows/deploy.yml](.github/workflows/deploy.yml)), e só acontece se os testes unitários e o build passarem.

## Rodar localmente

Pré-requisitos: [Git](https://git-scm.com/) e [Node.js](https://nodejs.org/) 20 ou mais recente (inclui o npm).

```powershell
git clone https://github.com/dudal98/Local-Toolkit.git
cd Local-Toolkit
npm install
npm run dev
```

Abra o endereço que aparece no terminal (normalmente http://localhost:5173). Para parar, pressione `Ctrl+C` no terminal.

> No PowerShell, se aparecer um erro dizendo que a execução de scripts está desabilitada, use `npm.cmd` no lugar de `npm` (por exemplo, `npm.cmd install` e `npm.cmd run dev`).

Para atualizar depois de novas versões no GitHub:

```powershell
git pull
npm install
npm run dev
```

## Versão de produção

```powershell
npm run build
npm run preview
```

O `build` gera a pasta `dist/`, que pode ser servida por qualquer servidor de arquivos estáticos.

## Testes

```powershell
npm test
npx vitest run --config vitest.e2e.config.ts
```

O primeiro roda os testes unitários; o segundo, os testes de ponta a ponta (rode `npm run build` antes, porque alguns conferem a pasta `dist/`).

## Documentação

- [ROADMAP.md](ROADMAP.md): fases e status do projeto.
- [JELLYKIT_GAPS.md](JELLYKIT_GAPS.md): comparação com o jellykit.site e plano da Fase 3.
- [TEST_INFRA.md](TEST_INFRA.md): como os testes estão organizados.
