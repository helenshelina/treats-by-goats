const NOVA_POSHTA_API_URL = 'https://api.novaposhta.ua/v2.0/json/';
const TELEGRAM_API_URL = 'https://api.telegram.org';

export function novaPoshtaApiUrl(): string {
  return process.env.NOVA_POSHTA_API_URL || NOVA_POSHTA_API_URL;
}

export function telegramApiUrl(token: string, method: string): string {
  return `${process.env.TELEGRAM_API_URL || TELEGRAM_API_URL}/bot${token}/${method}`;
}
