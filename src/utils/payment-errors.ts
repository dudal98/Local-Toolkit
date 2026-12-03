/**
 * Catálogo de códigos de erro, recusa de cartão e status de Mercado Pago e PagBank / PagSeguro.
 */

export type GatewayProvider = 'mercado-pago' | 'pagbank';
export type ErrorCategory = 'recusa' | 'dados' | 'antifraude' | 'recorrencia' | 'api';

export interface PaymentErrorEntry {
  code: string;
  provider: GatewayProvider;
  category: ErrorCategory;
  title: string;
  meaning: string;
  userMessage: string;
}

export const PAYMENT_ERRORS: readonly PaymentErrorEntry[] = [
  // ======================== MERCADO PAGO ========================
  {
    code: 'accredited',
    provider: 'mercado-pago',
    category: 'recorrencia',
    title: 'Pagamento aprovado',
    meaning: 'Transação aprovada e creditada.',
    userMessage: 'Pagamento aprovado com sucesso!',
  },
  {
    code: 'pending_contingency',
    provider: 'mercado-pago',
    category: 'recorrencia',
    title: 'Pagamento em processamento',
    meaning: 'O pagamento está sendo processado; a confirmação pode levar até 2 dias úteis.',
    userMessage: 'Estamos processando seu pagamento. Você receberá a confirmação por e-mail.',
  },
  {
    code: 'pending_review_manual',
    provider: 'mercado-pago',
    category: 'antifraude',
    title: 'Em revisão manual',
    meaning: 'Em análise antifraude manual antes da aprovação final.',
    userMessage: 'Seu pagamento está em análise e será confirmado em breve.',
  },
  {
    code: 'cc_rejected_insufficient_amount',
    provider: 'mercado-pago',
    category: 'recusa',
    title: 'Saldo ou limite insuficiente',
    meaning: 'O cartão não possui limite (crédito) ou saldo (débito) suficiente para o valor total com juros.',
    userMessage: 'Seu cartão não possui limite ou saldo suficiente. Tente outro cartão ou pague via Pix.',
  },
  {
    code: 'cc_rejected_bad_filled_card_number',
    provider: 'mercado-pago',
    category: 'dados',
    title: 'Número do cartão incorreto',
    meaning: 'O número do cartão digitado está incorreto ou não passou na validação.',
    userMessage: 'Confira o número do cartão digitado e tente novamente.',
  },
  {
    code: 'cc_rejected_bad_filled_date',
    provider: 'mercado-pago',
    category: 'dados',
    title: 'Data de validade incorreta',
    meaning: 'Mês ou ano de vencimento inválido ou cartão vencido.',
    userMessage: 'Verifique a data de validade do cartão e tente novamente.',
  },
  {
    code: 'cc_rejected_bad_filled_security_code',
    provider: 'mercado-pago',
    category: 'dados',
    title: 'Código de segurança (CVV) incorreto',
    meaning: 'O CVV informado não confere com o cartão.',
    userMessage: 'Verifique o código de segurança (CVV) no verso do cartão.',
  },
  {
    code: 'cc_rejected_bad_filled_other',
    provider: 'mercado-pago',
    category: 'dados',
    title: 'Dados do cartão inconsistentes',
    meaning: 'Algum campo do formulário (nome, CPF do titular, etc.) está incorreto.',
    userMessage: 'Revise os dados do cartão e do titular antes de tentar novamente.',
  },
  {
    code: 'cc_rejected_call_for_authorize',
    provider: 'mercado-pago',
    category: 'recusa',
    title: 'Autorização exigida pelo banco',
    meaning: 'O banco emissor bloqueou preventivamente e exige que o titular autorize a compra.',
    userMessage: 'Ligue para o banco do seu cartão para autorizar esta compra e tente novamente.',
  },
  {
    code: 'cc_rejected_card_disabled',
    provider: 'mercado-pago',
    category: 'recusa',
    title: 'Cartão desativado ou bloqueado',
    meaning: 'O cartão ainda não foi desbloqueado ou está bloqueado temporária/definitivamente.',
    userMessage: 'Seu cartão está bloqueado ou inativo. Contate o banco ou use outro cartão.',
  },
  {
    code: 'cc_rejected_duplicated_payment',
    provider: 'mercado-pago',
    category: 'antifraude',
    title: 'Pagamento duplicado',
    meaning: 'Já existe uma transação idêntica recente com o mesmo valor e cartão.',
    userMessage: 'Identificamos um pagamento idêntico recente. Caso queira pagar novamente, use outro cartão ou Pix.',
  },
  {
    code: 'cc_rejected_high_risk',
    provider: 'mercado-pago',
    category: 'antifraude',
    title: 'Recusado pelo antifraude (alto risco)',
    meaning: 'Rejeitado pelas regras de prevenção a fraudes (dados divergentes, padrão atípico ou device fingerprint ausente).',
    userMessage: 'Não foi possível concluir com este cartão. Tente outra forma de pagamento (ex.: Pix).',
  },
  {
    code: 'cc_rejected_max_attempts',
    provider: 'mercado-pago',
    category: 'antifraude',
    title: 'Limite de tentativas excedido',
    meaning: 'O comprador atingiu o máximo de tentativas seguidas permitidas para este cartão.',
    userMessage: 'Você atingiu o limite de tentativas com este cartão. Use outro cartão ou pague via Pix.',
  },
  {
    code: 'cc_rejected_blacklist',
    provider: 'mercado-pago',
    category: 'antifraude',
    title: 'Cartão em lista de restrição',
    meaning: 'O cartão ou conta possui restrição de segurança no gateway.',
    userMessage: 'Não pudemos processar este cartão. Utilize outra forma de pagamento.',
  },
  {
    code: 'cc_rejected_invalid_installments',
    provider: 'mercado-pago',
    category: 'dados',
    title: 'Parcelamento não permitido',
    meaning: 'O cartão ou banco emissor não aceita o número de parcelas escolhido.',
    userMessage: 'Este cartão não processa o número de parcelas selecionado. Escolha outra opção.',
  },
  {
    code: 'cc_rejected_card_error',
    provider: 'mercado-pago',
    category: 'recusa',
    title: 'Erro ao processar o cartão',
    meaning: 'Falha de comunicação ou resposta inválida da bandeira/emissor.',
    userMessage: 'Não conseguimos processar seu cartão agora. Tente novamente em instantes.',
  },
  {
    code: 'cc_rejected_other_reason',
    provider: 'mercado-pago',
    category: 'recusa',
    title: 'Recusado pelo banco emissor',
    meaning: 'Recusa genérica enviada pelo banco sem detalhamento específico.',
    userMessage: 'O banco emissor não autorizou o pagamento. Tente outro cartão ou Pix.',
  },

  // ======================== PAGBANK / PAGSEGURO ========================
  {
    code: '20000',
    provider: 'pagbank',
    category: 'recorrencia',
    title: 'SUCESSO (Transação aprovada)',
    meaning: 'Código padrão de êxito no PagBank para transações autorizadas ou pagas (AUTHORIZED / PAID).',
    userMessage: 'Pagamento aprovado com sucesso!',
  },
  {
    code: '20001',
    provider: 'pagbank',
    category: 'recusa',
    title: 'CONTATE A CENTRAL DO SEU CARTÃO',
    meaning: 'Recusa enviada pelo banco emissor (padrão ABECS). O portador precisa autorizar junto ao banco.',
    userMessage: 'Compra não autorizada. Entre em contato com a central do seu cartão ou use outro meio de pagamento.',
  },
  {
    code: '10000',
    provider: 'pagbank',
    category: 'dados',
    title: 'Bandeira do cartão inválida (invalid creditcard brand)',
    meaning: 'Bandeira não reconhecida ou não suportada pelo PagBank.',
    userMessage: 'Bandeira do cartão não reconhecida. Confira o número digitado.',
  },
  {
    code: '10001',
    provider: 'pagbank',
    category: 'dados',
    title: 'Número do cartão com tamanho inválido (invalid length)',
    meaning: 'Quantidade de dígitos do cartão fora do padrão esperado.',
    userMessage: 'Número do cartão incompleto ou inválido. Confira os dígitos.',
  },
  {
    code: '10002',
    provider: 'pagbank',
    category: 'dados',
    title: 'Formato de data inválido (invalid date format)',
    meaning: 'Mês ou ano de validade fora do formato esperado (MM/AAAA).',
    userMessage: 'Data de validade inválida. Verifique mês e ano do cartão.',
  },
  {
    code: '10003',
    provider: 'pagbank',
    category: 'dados',
    title: 'Código de segurança inválido (invalid security field)',
    meaning: 'Campo CVV ausente ou com quantidade incorreta de dígitos.',
    userMessage: 'Código de segurança (CVV) inválido. Confira os 3 ou 4 dígitos do cartão.',
  },
  {
    code: 'INITIATED',
    provider: 'pagbank',
    category: 'recorrencia',
    title: 'Recorrência iniciada (não concluída)',
    meaning: 'O comprador iniciou a adesão à assinatura, mas abandonou o checkout antes de concluir.',
    userMessage: 'Sua assinatura ainda não foi concluída. Finalize o pagamento para ativar.',
  },
  {
    code: 'PENDING',
    provider: 'pagbank',
    category: 'recorrencia',
    title: 'Recorrência pendente / em análise',
    meaning: 'Aguardando confirmação da operadora ou análise antifraude.',
    userMessage: 'Seu pagamento está em análise e a assinatura será ativada após a confirmação.',
  },
  {
    code: 'ACTIVE',
    provider: 'pagbank',
    category: 'recorrencia',
    title: 'Recorrência ativa',
    meaning: 'Adesão ou cobrança recorrente aprovada.',
    userMessage: 'Assinatura ativa!',
  },
  {
    code: 'PAYMENT_METHOD_CHANGE',
    provider: 'pagbank',
    category: 'recusa',
    title: 'Troca de cartão necessária',
    meaning: 'Cobrança recorrente retornou cartão expirado, cancelado ou bloqueado; o cliente precisa atualizar o cartão.',
    userMessage: 'Seu cartão venceu ou foi bloqueado. Atualize o método de pagamento para manter a assinatura.',
  },
  {
    code: 'SUSPENDED',
    provider: 'pagbank',
    category: 'recorrencia',
    title: 'Recorrência suspensa',
    meaning: 'Assinatura suspensa temporariamente pelo vendedor.',
    userMessage: 'Sua assinatura está temporariamente suspensa.',
  },
  {
    code: 'CANCELLED / CANCELLED_BY_RECEIVER / CANCELLED_BY_SENDER',
    provider: 'pagbank',
    category: 'recorrencia',
    title: 'Recorrência cancelada',
    meaning: 'Cancelada pelo PagBank, pelo vendedor (RECEIVER) ou pelo comprador (SENDER).',
    userMessage: 'Esta assinatura foi cancelada.',
  },
  {
    code: 'EXPIRED',
    provider: 'pagbank',
    category: 'recorrencia',
    title: 'Recorrência expirada',
    meaning: 'Atingiu a data limite de vigência ou o valor máximo estipulado no plano.',
    userMessage: 'O prazo desta assinatura expirou.',
  },
  {
    code: 'invalid_authorization_header',
    provider: 'pagbank',
    category: 'api',
    title: 'Cabeçalho Authorization inválido',
    meaning: 'Token ou formato do header Authorization não segue o padrão da API PagBank.',
    userMessage: 'Erro interno de autenticação com o meio de pagamento.',
  },
  {
    code: 'allowlist_access_required',
    provider: 'pagbank',
    category: 'api',
    title: 'Homologação / Allowlist necessária',
    meaning: 'Conta do vendedor ainda não foi liberada em produção pelo PagBank para este recurso.',
    userMessage: 'Serviço de pagamento em processo de habilitação.',
  },
  {
    code: 'access_denied',
    provider: 'pagbank',
    category: 'api',
    title: 'Acesso negado',
    meaning: 'Credencial sem permissão para o endpoint ou funcionalidade solicitada.',
    userMessage: 'Erro de permissão no meio de pagamento.',
  },
  {
    code: 'invalid_request_body',
    provider: 'pagbank',
    category: 'api',
    title: 'Corpo da requisição inválido',
    meaning: 'JSON malformado ou campos fora do formato esperado no payload enviado.',
    userMessage: 'Dados da requisição inválidos. Revise as informações enviadas.',
  },
  {
    code: 'field_cannot_be_empty',
    provider: 'pagbank',
    category: 'api',
    title: 'Campo obrigatório vazio',
    meaning: 'Um campo obrigatório no payload foi enviado vazio ou nulo.',
    userMessage: 'Preencha todos os campos obrigatórios antes de continuar.',
  },
];

export function filterPaymentErrors(
  query: string,
  provider: 'all' | GatewayProvider,
  category: 'all' | ErrorCategory,
): PaymentErrorEntry[] {
  const q = query.trim().toLowerCase();
  return PAYMENT_ERRORS.filter((e) => {
    if (provider !== 'all' && e.provider !== provider) return false;
    if (category !== 'all' && e.category !== category) return false;
    if (!q) return true;
    return (
      e.code.toLowerCase().includes(q) ||
      e.title.toLowerCase().includes(q) ||
      e.meaning.toLowerCase().includes(q) ||
      e.userMessage.toLowerCase().includes(q)
    );
  });
}
