import { lazy } from 'react';
import type { ToolDefinition } from '../types';

export const SECURITY_TOOLS: ToolDefinition[] = [
  {
    id: 'password-generator',
    name: 'Gerador de Senhas & Passphrases',
    description:
      'Crie senhas aleatórias (CSPRNG sem viés) e passphrases offline com cálculo de entropia.',
    category: 'security',
    keywords: ['senha', 'password', 'passphrase', 'entropia', 'csprng', 'seguranca'],
    component: lazy(() => import('../../tools/security/password-generator')),
  },
  {
    id: 'text-redactor',
    name: 'Redator / Anonimizador de PII',
    description:
      'Detecte e mascare CPF, CNPJ, e-mails, telefones, cartões (Luhn), IPs e termos customizados.',
    category: 'security',
    keywords: ['pii', 'lgpd', 'redigir', 'anonimizar', 'cpf', 'cnpj', 'mascarar'],
    component: lazy(() => import('../../tools/security/text-redactor')),
  },
  {
    id: 'file-encryption',
    name: 'Criptografia AES-256-GCM',
    description:
      'Criptografe e descriptografe arquivos (.ltke) e textos localmente com PBKDF2-SHA256.',
    category: 'security',
    keywords: ['criptografia', 'aes', 'gcm', 'pbkdf2', 'arquivo', 'senha', 'ltke'],
    component: lazy(() => import('../../tools/security/file-encryption')),
  },
  {
    id: 'secret-generator',
    name: 'Gerador de Segredos, Chaves & TOTP',
    description:
      'Gere API keys, UUID v4/v7, pares ECDSA/RSA/Ed25519 (PEM/JWK) e códigos TOTP 2FA.',
    category: 'security',
    keywords: ['secret', 'token', 'api key', 'totp', '2fa', 'ecdsa', 'rsa', 'ed25519', 'pem', 'jwk'],
    component: lazy(() => import('../../tools/security/secret-generator')),
  },
  {
    id: 'pin-generator',
    name: 'Gerador de PIN',
    description: 'Gere PINs aleatórios evitando sequências e números populares, e teste se o seu PIN é previsível.',
    category: 'security',
    keywords: ['pin', 'senha numérica', 'código', 'cartão', 'aleatório', 'segurança'],
    component: lazy(() => import('../../tools/security/pin-generator')),
  },
  {
    id: 'ssh-key-generator',
    name: 'Gerador de Chaves SSH',
    description: 'Gere pares de chaves SSH Ed25519 ou RSA no formato do OpenSSH, com impressão digital, prontos para GitHub, GitLab e servidores.',
    category: 'security',
    keywords: ['ssh', 'chave ssh', 'ssh-keygen', 'ed25519', 'rsa', 'openssh', 'github', 'authorized_keys', 'id_rsa'],
    component: lazy(() => import('../../tools/security/ssh-key-generator')),
  },
  {
    id: 'cert-inspector',
    name: 'Inspetor de Certificados SSL / PEM',
    description: 'Decodifique certificados X.509 (.pem/.crt) e CSRs localmente: emissor, titular, SANs, validade e impressão digital SHA-256.',
    category: 'security',
    keywords: ['ssl', 'tls', 'certificado', 'x509', 'pem', 'crt', 'csr', 'asn1', 'sha256', 'san'],
    component: lazy(() => import('../../tools/security/cert-inspector')),
  },
  {
    id: 'image-steganography',
    name: 'Esteganografia em Imagem (LSB)',
    description: 'Oculte e extraia mensagens secretas (com senha opcional AES-256-GCM) dentro de imagens PNG sem alterar a aparência.',
    category: 'security',
    keywords: ['esteganografia', 'steganography', 'lsb', 'png', 'ocultar texto', 'segredo', 'aes'],
    component: lazy(() => import('../../tools/security/image-steganography')),
  },
  {
    id: 'eml-viewer',
    name: 'Visualizador de .eml & Cabeçalhos (SPF/DKIM)',
    description: 'Abra arquivos .eml localmente, leia o corpo HTML sanitizado, baixe anexos e analise SPF, DKIM, DMARC e saltos Received.',
    category: 'security',
    keywords: ['eml', 'email', 'cabeçalhos', 'spf', 'dkim', 'dmarc', 'phishing', 'anexos', 'mime'],
    component: lazy(() => import('../../tools/security/eml-viewer')),
  },
];
